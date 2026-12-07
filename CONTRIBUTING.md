# Contribuir com o iServi

As contribuições ao iServi, software proprietário, são restritas a colaboradores autorizados. Use os canais internos da equipe e confirme a autorização para incorporar código ou materiais de terceiros.

Use Node.js 22, npm e Docker Compose. Copie o arquivo de ambiente de exemplo com `cp -n .env.example .env`, execute `npm run setup` e siga o [guia local](docs/deployment/development.md) para iniciar banco, API e frontend.

Registre a mudança em uma issue com o comportamento observado, resultado esperado e critérios de aceitação. Para vulnerabilidades, siga a [política de segurança](SECURITY.md). Consulte o [fluxo de branches e Conventional Commits](docs/contributing.md) para preparar a mudança.

Abra o pull request para a base apropriada. Descreva o impacto, vincule a issue e informe os testes executados. Inclua evidência visual para mudanças na interface. Solicite revisão de regras de negócio, permissões, compatibilidade de banco e instruções operacionais afetadas.

Antes de integrar, valide lint, testes de frontend e backend, integração isolada, builds e documentação. O trabalho termina com os critérios da issue atendidos, CI aprovado e comentários de revisão resolvidos.
