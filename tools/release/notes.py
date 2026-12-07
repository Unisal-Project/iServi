"""Render only the changelog section matching the already validated tag."""
from pathlib import Path
import re
import sys

version = sys.argv[1].removeprefix("v")
changelog = Path("CHANGELOG.md").read_text()
section = re.search(
    rf"^## \[{re.escape(version)}\][^\n]*\n(.+?)(?=^## |\Z)",
    changelog, re.MULTILINE | re.DOTALL,
)
if not section or not section[1].strip():
    raise SystemExit(f"Changelog ausente para {version}")
print(f"## iServi {version}\n")
print(section[1].strip())
print("""
## Instalação e atualização

Use Docker com Compose para compilar os serviços a partir do código da tag.
Para desenvolvimento no host, use Node.js 22 e npm. Em ambientes existentes,
faça backup do MariaDB e dos uploads e revise os incrementais SQL antes de atualizar.
A impressão requer um dispositivo compatível e conectividade com o backend.
Consulte o guia interno de produção para a versão aprovada.

[Guia de produção](https://github.com/Unisal-Project/iServi/blob/vVERSION/docs/deployment/production.md)
""".replace("vVERSION", f"v{version}"))
