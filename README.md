<div align="center">

[Português](README.md) · [English](README.en.md)

<img src="frontend/src/assets/logotipo/logo_principal.png" alt="iServi" width="144">

# iServi

**Gestão inteligente para estabelecimentos gastronômicos.**

![React](https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Fastify](https://img.shields.io/badge/Fastify-5-242424?style=flat-square&logo=fastify&logoColor=white) ![MariaDB](https://img.shields.io/badge/MariaDB-11.4-244A3C?style=flat-square&logo=mariadb&logoColor=white)

[![CI](https://img.shields.io/github/actions/workflow/status/Unisal-Project/iServi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/Unisal-Project/iServi/actions/workflows/ci.yml) [![Docs](https://img.shields.io/github/actions/workflow/status/Unisal-Project/iServi/docs.yml?branch=main&style=flat-square&label=docs)](https://github.com/Unisal-Project/iServi/actions/workflows/docs.yml)

<!-- After the first published release, enable the following badge.
[![Release](https://img.shields.io/github/v/release/Unisal-Project/iServi?style=flat-square)](https://github.com/Unisal-Project/iServi/releases)
-->

</div>

O iServi é um produto da **Nupify Company** para conectar cardápio, salão, cozinha e caixa. Cada instalação atende um estabelecimento, do primeiro pedido da mesa ao fechamento da conta.

📚 [Documentação oficial](https://unisal-project.github.io/iServi/) · [Arquitetura](docs/architecture/overview.md) · [Testes e CI](docs/testing/integration-tests.md)

## Funcionalidades

- Cardápio por QR Code com fotos, observações e pedidos vinculados à mesa.
- Chamados de garçom, consumo, fechamento e confirmação de pagamento com Web Push opcional.
- Painel por perfil para mesas, pedidos, catálogo, estoque, promoções e relatórios de vendas.
- Impressão térmica da comanda e da conta por rede, ESP32 ou ponte USB com CUPS. [ESP32 / CUPS](docs/deployment/impressao.md)

## Arquitetura e stack

```mermaid
flowchart LR
  React --> Nginx --> Fastify --> Prisma --> MariaDB
  Fastify --> Valkey
```

Em produção, Nginx serve a SPA em React, TypeScript e Sass e encaminha a API Fastify. Prisma acessa MariaDB, Valkey limita tentativas de autenticação e JWT identifica sessões da equipe. [Architecture](docs/architecture/overview.md)

## Pré-requisitos e instalação rápida

Instale Git e Docker com Compose. Para executar no host ou rodar testes, use Node.js 22 e npm. Na raiz do clone, prepare o ambiente local e suba os serviços.

```bash
cp -n .env.example .env
chmod 600 .env
```

Preencha as senhas do banco de desenvolvimento, as URLs de conexão e o segredo JWT conforme a [tabela de configuração](docs/deployment/development.md). Em seguida, suba os serviços.

```bash
docker compose up --build
```

Abra o frontend em `http://localhost:5173`. Use os valores de desenvolvimento somente no ambiente local. Para executar com recarga no host ou configurar acesso pelo celular, consulte o [guia local](docs/deployment/development.md).

## Comandos e qualidade

| Comando | Finalidade |
| --- | --- |
| `npm run setup` | Instalar dependências e gerar Prisma Client |
| `npm run dev` | Executar frontend e backend no host após preparar o banco |
| `npm run lint` / `npm run lint:backend` | Verificar lint, tipos e formatação |
| `npm test` / `npm run build` | Executar suítes e compilar a aplicação |
| `npm run ponte` | Iniciar a ponte de impressão |

A integração usa o banco isolado `127.0.0.1:3308/iservi_test`:

```bash
npm run db:test:up
npm run test:integration
npm run db:test:down
```

## Engenharia de software

A CI valida tipos, formatação, lint, testes e builds em pull requests. Testes com Fastify Inject exercitam as rotas e verificam no MariaDB isolado como pedidos, estoque e pagamentos se comportam em transações concorrentes. O frontend tem testes de renderização e estado. Tags estáveis passam pelas mesmas verificações e por auditoria de dependências antes da criação do rascunho. [Processo de release](docs/project/release.md)

## Contribuição e desenvolvedores

A equipe usa GitFlow, Conventional Commits e revisão de pull requests. A lista de contribuidores e o histórico preservam a autoria de cada mudança. [Contributing](CONTRIBUTING.md) · [Desenvolvedores](https://github.com/Unisal-Project/iServi/graphs/contributors) · [Security](SECURITY.md)

O histórico do Git registra contribuições de Pedro Fonseca Martins, Luis Filippe Reis Nogueira, Pedro Monteiro e analycecorreaga.

## Histórico acadêmico e licença

O sistema nasceu durante o Projeto Integrador IV. A identidade MesaFlow foi usada temporariamente na apresentação acadêmica. O produto retomou o nome iServi. O iServi é software proprietário. O acesso ao código não concede autorização geral de uso, cópia ou distribuição. Somente colaboradores autorizados podem contribuir. O repositório público serve de portfólio aos desenvolvedores e permite estudar as decisões do Projeto Integrador IV. A visibilidade pública não concede licença open source. A evolução comercial prevista pela Nupify Company poderá ocorrer em um repositório privado separado.

A titularidade patrimonial aguarda confirmação documental antes da comercialização. [Minuta de direitos autorais](LICENSE.MD) · [Avisos de terceiros](THIRD_PARTY_NOTICES.md)
