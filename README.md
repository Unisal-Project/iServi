# MesaFlow

Sistema de atendimento por mesa para restaurantes. Clientes consultam o cardápio, fazem pedidos e solicitam a conta pelo QR Code da mesa. A equipe opera mesas, pedidos e pagamentos no painel. Administradores do restaurante gerenciam catálogo, estoque e promoções e acompanham vendas. O perfil Nupify presta suporte com acesso operacional e administrativo sem indicadores financeiros.

- **Frontend** com React, React Router, TypeScript, Vite e Sass.
- **Backend** com Fastify, TypeScript, Zod e Prisma.
- **Dados e execução** com MariaDB, Valkey e Docker Compose. A publicação usa Nginx.

## Começar

Para executar tudo em containers, instale Docker com Compose. Para desenvolvimento no host e testes, use Node.js 22 e npm. Git é usado para obter o repositório. Os comandos abaixo partem da raiz.

```bash
cp -n .env.example .env
chmod 600 .env
docker compose up --build
```

Abra `http://localhost:5173`. A API atende em `http://localhost:3333/api/v1`. Se já houver um volume MariaDB, mantenha as credenciais cadastradas. Consulte [desenvolvimento local](docs/deployment/development.md) para executar no host, configurar o acesso pelo celular ou atualizar o backend em Docker.

## Comandos principais

| Comando | Uso |
| --- | --- |
| `npm run setup` | Instala as dependências do monorepo e gera o Prisma Client |
| `npm run dev` | Inicia frontend e backend no host com o banco já disponível |
| `npm run build` | Compila os dois módulos |
| `npm run lint` | Verifica o frontend com Oxlint |
| `npm run lint:backend` | Verifica a tipagem dos testes e a formatação do backend |
| `npm test` | Executa as suítes convencionais de backend e frontend |
| `npm run ponte` | Inicia a ponte da impressora térmica (veja abaixo) |

Para integração com MariaDB, execute após o setup:

```bash
npm run db:test:up
npm run test:integration
npm run db:test:down
```

O [guia de testes](docs/testing/integration-tests.md) descreve o banco isolado e o CI. Para arquitetura, regras de negócio, permissões e publicação, consulte o [índice da documentação](docs/README.md).

## Impressora térmica

O painel imprime a **comanda** da cozinha (botão **Imprimir** do pedido) e a **conta** do cliente (botão **Imprimir conta**) em uma Epson TM-T20 ou compatível.

| O quê | Onde configurar |
| --- | --- |
| Destino da conta | `.env` → `PRINTER_HOST` e `PRINTER_PORT` (padrão `9100`) |
| Largura do papel | `.env` → `PRINTER_COLUMNS` (`48` = 80 mm, `32` = 58 mm) |
| Destino da comanda | `.env` → `VITE_PRINT_URL` (vazio = IP do painel, porta `9101`) |
| Impressora usada pela ponte | `PRINTER_NAME` ao rodar `npm run ponte` (veja com `lpstat -p`) |
| Wi-Fi, pinos e baud do ESP32 | `hardware/esp32-impressora/config.h` (copie do `config.h.example`) |

**Impressora USB no computador.** Com a impressora instalada no CUPS, inicie a ponte e deixe o terminal aberto:

```bash
PRINTER_NAME=TM-T20 npm run ponte
```

Com o backend em Docker no mesmo computador, use `PRINTER_HOST=host.docker.internal` e abra o painel pelo IP da máquina (por exemplo, `http://192.168.0.13:5173`), igual ao `FRONTEND_URL`.

**Impressora ligada a um ESP32.** Grave o firmware de [hardware/esp32-impressora](hardware/esp32-impressora/) e use o IP do ESP32 em `PRINTER_HOST`. Nesse modo só a conta sai pelo ESP32: a comanda continua precisando da ponte.

Sem `PRINTER_HOST`, o botão **Imprimir conta** responde que a impressora não está configurada. Detalhes, testes e o ambiente de demonstração (`admin@admin.com` / `1234`) estão em [impressão de comanda e conta](docs/deployment/impressao.md).
