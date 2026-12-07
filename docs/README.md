# Documentação do iServi

Consulte a [entrada do portal](index.md) para navegar nos guias públicos e o [README da raiz](../README.md) para instalar o projeto.

## Arquitetura e domínio

- [Visão de arquitetura](architecture/overview.md) — componentes, persistência e integrações externas.
- [Regras de negócio](business/regras-de-negocio.md) — referência central sobre catálogo, estoque, pedidos, atendimento, pagamento e histórico.
- [Mesas, QR Code e atendimentos](business/mesas-e-atendimentos.md) — contrato das rotas, estados da mesa e validação operacional.

## Frontend e backend

- [Frontend](../frontend/README.md) e [backend](../backend/README.md) — comandos específicos de cada módulo.
- [Navegação](frontend/routing.md) — rotas de cliente, painel e prévia.
- [Componentes](frontend/components.md) — organização da UI, pontos de entrada e comportamento responsivo.
- [Design system](frontend/design-system.md) — tokens Sass, tipografia e extensão de temas.
- [Autenticação e permissões](backend/authentication.md) — contratos de sessão, papéis e acesso às rotas.

## Execução e contribuição

- [Desenvolvimento local](deployment/development.md) — ambiente, containers e acesso pelo celular.
- [Impressão de comanda e conta](deployment/impressao.md) — ESP32, ponte USB com CUPS e variáveis `PRINTER_*`.
- [Testes e CI](testing/integration-tests.md) — suítes, banco isolado, cobertura e workflow.
- [Contribuição e GitFlow](contributing.md) — branches, commits e integração.
