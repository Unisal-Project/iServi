# Changelog

Mudanças relevantes seguem [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Unreleased]

- Portal técnico público com Zensical e GitHub Pages.
- Validação manual de tags existentes e preparação de releases públicas sob autorização.

## [1.0.0] — Em preparação

### Added

- Cardápio por QR Code, pedidos por mesa, chamados de garçom e fechamento de conta.
- Administração de categorias, fotos, estoque, promoções e relatórios de vendas.
- Impressão térmica, ponte USB via CUPS e suporte ao ESP32.
- Confirmação de pagamento com Web Push opcional, homologação via Cloudflare Tunnel e portal de documentação.

### Changed

- Restauração da identidade iServi utilizada antes da apresentação acadêmica como MesaFlow.
- Identificação do iServi como software proprietário e preservação dos créditos do Projeto Integrador IV.
- Validação interna da documentação e preparação de Draft Release privada, sem anexos e com publicação manual.

### Fixed

- Swagger de desenvolvimento passa a listar os caminhos da API registrados no Fastify.

- Prévia administrativa do produto alinhada ao card do cliente.
- Numeração de pedidos por dia operacional.

### Security

- Autorização por perfil e limitação de tentativas de login, inclusive tentativas simultâneas.
- Remoção de segredos de homologação do exemplo público e da senha fixa do administrador de demonstração. A rotação operacional está pendente.
