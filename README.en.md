<div align="center">

[Português](README.md) · [English](README.en.md)

<img src="frontend/src/assets/logotipo/logo_principal.png" alt="iServi" width="144">

# iServi

**Intelligent management for restaurants and food service establishments.**

![React](https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Fastify](https://img.shields.io/badge/Fastify-5-242424?style=flat-square&logo=fastify&logoColor=white) ![MariaDB](https://img.shields.io/badge/MariaDB-11.4-244A3C?style=flat-square&logo=mariadb&logoColor=white)

[![CI](https://img.shields.io/github/actions/workflow/status/Unisal-Project/iServi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/Unisal-Project/iServi/actions/workflows/ci.yml) [![Docs](https://img.shields.io/github/actions/workflow/status/Unisal-Project/iServi/docs.yml?branch=main&style=flat-square&label=docs)](https://github.com/Unisal-Project/iServi/actions/workflows/docs.yml)

<!-- After the first published release, enable the following badge.
[![Release](https://img.shields.io/github/v/release/Unisal-Project/iServi?style=flat-square)](https://github.com/Unisal-Project/iServi/releases)
-->

</div>

iServi is a **Nupify Company** product that connects the menu, dining room, kitchen and checkout. Each installation serves one establishment, from the first table order to the final bill.

📚 **Team documentation** · [Read the internal documentation](docs/index.md).

## Features

- QR-code menu with photos, item notes and orders linked to the table.
- Waiter calls, table bills, checkout and payment confirmation with optional Web Push.
- Role-based workspace for tables, orders, catalog, inventory, promotions and sales reports.
- Thermal kitchen tickets and bills over the network, via ESP32 or a USB bridge with CUPS. [ESP32 / CUPS](docs/deployment/impressao.md)

## Architecture and stack

```mermaid
flowchart LR
  React --> Nginx --> Fastify --> Prisma --> MariaDB
  Fastify --> Valkey
```

In production, Nginx serves the React, TypeScript and Sass SPA and proxies the Fastify API. Prisma accesses MariaDB, Valkey rate-limits authentication attempts and JWT identifies staff sessions. [Architecture](docs/architecture/overview.md)

## Requirements and quick start

Install Git and Docker with Compose. For host development or tests, use Node.js 22 and npm. From the clone root, prepare the local environment and start the services.

```bash
cp -n .env.example .env
chmod 600 .env
```

Fill in the development database passwords, connection URLs and JWT secret using the [configuration table](docs/deployment/development.md). Then start the services.

```bash
docker compose up --build
```

Open the frontend at `http://localhost:5173`. Use development settings only locally. For host live reload or access from a phone, see the [local guide](docs/deployment/development.md). [Staging](docs/deployment/staging.md) · [Production](docs/deployment/production.md)

## Commands and quality checks

| Command | Purpose |
| --- | --- |
| `npm run setup` | Install dependencies and generate Prisma Client |
| `npm run dev` | Run frontend and backend on the host after database setup |
| `npm run lint` / `npm run lint:backend` | Check lint, types and formatting |
| `npm test` / `npm run build` | Run test suites and build the application |
| `npm run ponte` | Start the print bridge |

Integration tests use the isolated database `127.0.0.1:3308/iservi_test`:

```bash
npm run db:test:up
npm run test:integration
npm run db:test:down
```

## Roadmap

For v1.0.0, the priorities are completing credential rotation, validating a staging installation and reviewing the first draft release. [Changelog](CHANGELOG.md) · [Releases](https://github.com/Unisal-Project/iServi/releases)

## Contributing and developers

The team uses GitFlow, Conventional Commits and pull request review. The contributor list and commit history preserve attribution for individual changes. [Contributing](CONTRIBUTING.md) · [Developers](https://github.com/Unisal-Project/iServi/graphs/contributors) · [Security](SECURITY.md)

Git history includes contributions by Pedro Fonseca Martins, Luis Filippe Reis Nogueira, Pedro Monteiro and analycecorreaga.

## Academic history and license

The system originated in Projeto Integrador IV. MesaFlow was a temporary identity for the academic presentation. The product has returned to the iServi name. iServi is proprietary software. Access to the source grants no general permission to use, copy or distribute it. Only authorized collaborators may contribute. Publishing customer guides does not open the source code.

Ownership of the economic rights awaits documentary confirmation before commercialization. [Draft copyright notice](LICENSE.MD) · [Third-party notices](THIRD_PARTY_NOTICES.md)
