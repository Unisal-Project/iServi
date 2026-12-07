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

Software proprietário. O uso e a distribuição dependem de autorização específica.
[Documentação oficial](https://unisal-project.github.io/iServi/)
""")
