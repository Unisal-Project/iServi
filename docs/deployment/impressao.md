# Impressão de comanda e conta

O sistema imprime dois tipos de ticket em impressora térmica Epson (TM-T20 e compatíveis, ESC/POS).

| Ticket | Para quem | Como sai |
| --- | --- | --- |
| **Comanda** (pedido + mesa) | Cozinha | O backend envia automaticamente a `PRINTER_HOST:PRINTER_PORT` ao salvar um novo pedido. O botão **Imprimir** segue disponível para reimpressão pela ponte (`VITE_PRINT_URL`, porta 9101). |
| **Conta** (consumo + totais) | Cliente | Botão **Imprimir conta**: o backend monta o ticket e o envia por TCP a `PRINTER_HOST:PRINTER_PORT`. |

## Envio pelo backend

```text
Painel --POST /api/v1/attendances/:id/print-bill--> Backend (módulo printing)
Backend --TCP cru, porta 9100, bytes ESC/POS Latin-1--> ESP32 --UART/RS232--> Epson TM-T20
```

O backend lê o atendimento, agrupa itens iguais, calcula a taxa de serviço com a mesma regra do fechamento e grava um `PrintJob` do tipo `BILL` (`SENT` ou `FAILED` com o motivo). Os envios são serializados, para dois tickets não se misturarem no papel.

Pedidos do painel e do QR Code usam o mesmo endereço da impressora da conta. A comanda usa o `PrintJob` do tipo `ORDER` gravado com o pedido. A falha no envio fica registrada no job e o pedido continua salvo. Para uma nova tentativa, use **Imprimir** no painel. Pedidos anteriores não são disparados ao subir o backend.

- **Conta aberta**: imprime subtotal, taxa de serviço (opcional) e total. A API aceita `{"serviceFeeWaived": true}` para imprimir sem a taxa.
- **Conta fechada**: usa a taxa efetivamente cobrada e lista os pagamentos.
- **Permissão**: ADMIN e EMPLOYEE (mesmo grupo de fechar conta). `PLATFORM_ADMIN` não imprime conta.
- **Segurança**: o texto vindo de clientes (nome de produto, observações) tem os bytes de controle removidos, para ninguém embutir comandos de corte ou de gaveta na impressão.

## Configuração do backend

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PRINTER_HOST` | vazio | IP do ESP32 (ou do PC com a ponte CUPS). Vazio: a rota responde 503 |
| `PRINTER_PORT` | `9100` | Porta TCP |
| `PRINTER_TIMEOUT_MS` | `5000` | Tempo para conectar e entregar |
| `PRINTER_COLUMNS` | `48` | 48 = papel 80 mm; 32 = papel 58 mm |

O backend precisa alcançar `PRINTER_HOST`. Em servidor na nuvem (staging, produção atrás de túnel) isso não vale: o IP é da rede do restaurante. Nesse caso é preciso um modelo de consulta (o ESP32 busca os `PrintJob` pendentes), ainda não implementado.

## ESP32

Código em [hardware/esp32-impressora](https://github.com/Unisal-Project/iServi/tree/main/hardware/esp32-impressora). Ele é um servidor TCP que repassa os bytes recebidos à impressora pela UART1 (TX 26, RX 27, conversor RS232).

1. Copie `config.h.example` para `config.h` e preencha Wi-Fi (2,4 GHz), pinos e baud. O `config.h` não vai para o git.
2. Reserve um IP para o ESP32 no roteador e use-o em `PRINTER_HOST`.
3. Grave pela Arduino IDE (placa ESP32). O Serial Monitor (115200) mostra o IP; digite `t` para imprimir um ticket de teste.

O mesmo protocolo (TCP cru na 9100) é aceito pela ponte em TypeScript, então `PRINTER_HOST` também pode apontar para o PC da impressora USB.

## Ponte de impressão em TypeScript (impressora USB)

[tools/ponte-impressora/ponte-impressora.ts](https://github.com/Unisal-Project/iServi/blob/main/tools/ponte-impressora/ponte-impressora.ts) substitui a `PonteImpressora.java` sem exigir Java. Ela roda no computador com a impressora USB e imprime pelo CUPS em modo raw.

- **Porta 9100 (TCP raw):** recebe a conta e a comanda automática enviadas pelo backend.
- **Porta 9101 (HTTP `POST /print`):** recebe a reimpressão manual da comanda pelo painel.

```bash
lpstat -p                        # nome da fila (ex.: TM-T20)
PRINTER_NAME=TM-T20 npm run ponte
```

Com o backend em Docker no mesmo computador, use `PRINTER_HOST=host.docker.internal` e `extra_hosts: host.docker.internal:host-gateway` (já configurado no compose de demonstração). `DRY_RUN_DIR=/tmp/tickets` grava os tickets em arquivos em vez de imprimir.

Diferenças em relação à versão Java: o JSON é lido com `JSON.parse` (a versão Java falhava com `]` dentro do texto), os bytes de controle vindos do cliente são removidos, o tamanho do corpo é limitado e o número do pedido não sai mais como `##27`.

## Ambiente de teste

[demo/](https://github.com/Unisal-Project/iServi/tree/main/demo) sobe um ambiente com dados de exemplo. Preencha as [variáveis de desenvolvimento](development.md) no arquivo de ambiente da raiz e use uma rede privada. No primeiro uso, o script cadastra o usuário de demonstração `admin@example.invalid` com a senha definida pelo operador. Em instalações anteriores, desative ou troque a senha do administrador de demonstração antigo.

```bash
DEMO_FRONTEND_URL=http://<ip-da-maquina>:5173 docker compose --env-file .env -f demo/docker-compose.demo.yml up --build -d
PRINTER_NAME=TM-T20 npm run ponte          # outro terminal
read -rs -p "Senha exclusiva do administrador de demonstração: " DEMO_ADMIN_PASSWORD
export DEMO_ADMIN_PASSWORD
node demo/popular.mjs
unset DEMO_ADMIN_PASSWORD
```

`popular.mjs` cria 30 dias de contas fechadas (dashboard e relatórios), pedidos cancelados e, para hoje, mesas abertas, uma conta pedida, um pedido via QR Code e um chamado de garçom. Sem impressora, use `DEMO_PRINTER_HOST=printer-sim` com `--profile simulador`.
