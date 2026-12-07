"""Check public files without printing secret values. Run from the repository root."""

import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import tomllib

config = tomllib.loads(Path("zensical.toml").read_text())["project"]
site = Path(config["site_dir"])
base = config["site_url"]
secret = re.compile(
    rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----"
    rb"|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}"
    rb"|AKIA[A-Z0-9]{16}"
    rb"|eyJ[A-Za-z0-9_+/=-]{75,}"
    rb"|mysql://[^:/\s]+:[A-Za-z0-9+/=_-]{24,}@"
    rb"|(?:STAGING_|PRODUCTION_)(?:[A-Z_]*PASSWORD|JWT_SECRET|CLOUDFLARE_TUNNEL_TOKEN)=[A-Za-z0-9/+_=-]{16,}"
    rb"|VAPID_PRIVATE_KEY=[A-Za-z0-9_-]{40,}"
)


def check_file(path):
    private = (
        path.name.startswith(".env") and path.name != ".env.example"
        or path.suffix in {".pem", ".key"}
        or path.name == "config.h"
        or any(part in {".aws", ".cloudflared", "node_modules"} for part in path.parts)
        or path.match("backup-*.sql")
    )
    if private or path.is_symlink() or secret.search(path.read_bytes()):
        raise SystemExit(f"Revisar possível conteúdo privado em {path}")


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.links = []
        self.feed(path.read_text())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.ids.add(attrs.get("id"))
        for key in ("href", "src"):
            if attrs.get(key):
                self.links.append(attrs[key])


def navigation_files(entries):
    for entry in entries:
        for value in entry.values():
            if isinstance(value, list):
                yield from navigation_files(value)
            else:
                yield value


def check_docs_inputs():
    approved = set(navigation_files(config["nav"]))
    approved.update(("assets/iservi.png", "assets/favicon.png", "assets/iservi.css", "README.md"))
    root = Path("docs")
    for path in root.rglob("*"):
        if path.is_symlink() or (path.is_file() and path.relative_to(root).as_posix() not in approved):
            raise SystemExit(f"Arquivo fora da seleção do portal público: {path}")


def check_site():
    check_docs_inputs()
    for required in ("index.html", "search.json", "assets/iservi.png", "assets/favicon.png",
                     "project/changelog/index.html", "project/security/index.html"):
        if not (site / required).is_file():
            raise SystemExit(f"Arquivo ausente em site/: {required}")
    for path in site.rglob("*"):
        if path.is_symlink() or path.is_file():
            check_file(path)
            if {"archive", "superpowers", "divergencias"} & set(path.parts):
                raise SystemExit(f"Conteúdo interno em {path}")
    pages = {p: Page(p) for p in site.rglob("*.html")}
    approved_pages = {"index.html", "404.html"}
    for filename in navigation_files(config["nav"]):
        if filename != "index.md":
            approved_pages.add(f"{Path(filename).with_suffix('')}/index.html")
    unexpected = {p.relative_to(site).as_posix() for p in pages} - approved_pages
    if unexpected:
        raise SystemExit(f"Páginas fora da navegação pública: {sorted(unexpected)}")
    errors = set()
    for path, page in pages.items():
        source = urljoin(base, path.relative_to(site).as_posix())
        for link in page.links:
            url = urlsplit(urljoin(source, link))
            if url.scheme not in ("http", "https") or url.netloc != urlsplit(base).netloc:
                continue
            prefix = urlsplit(base).path
            if not url.path.startswith(prefix):
                errors.add(f"{path}: fora do caminho do projeto: {url.path}")
                continue
            target = site / unquote(url.path[len(prefix):])
            if target.is_dir():
                target /= "index.html"
            if not target.is_file() or (
                url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids
            ):
                errors.add(f"{path}: referência inválida: {link}")
    if errors:
        raise SystemExit("\n".join(sorted(errors)))
    print(f"{len(pages)} páginas verificadas.")


if sys.argv[1:] == ["site"]:
    check_site()
elif len(sys.argv) == 3 and sys.argv[1] == "file":
    check_file(Path(sys.argv[2]))
elif sys.argv[1:] == ["source"]:
    paths = subprocess.check_output(["git", "ls-files", "--cached", "--others",
                                     "--exclude-standard", "-z"]).decode().split("\0")
    for filename in filter(None, paths):
        path = Path(filename)
        if path.is_symlink() or path.is_file():
            check_file(path)
else:
    raise SystemExit("Uso: validate.py source|site|file <arquivo>")
