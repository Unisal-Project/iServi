# Impressão de comanda e conta

O sistema imprime dois tipos de ticket em impressora térmica Epson (TM-T20 e compatíveis, ESC/POS).

| Ticket | Para quem | Como sai |
| --- | --- | --- |
| **Comanda** (pedido + mesa) | Cozinha | Botão **Imprimir** do pedido: o navegador envia `POST /print` à `PonteImpressora.java` (`VITE_PRINT_URL`, porta 9101). Fluxo anterior, inalterado. |
| **Conta** (consumo + totais) | Cliente | Botão **Imprimir conta**: o backend monta o ticket e o envia por TCP a `PRINTER_HOST:PRINTER_PORT`. |

## Fluxo da conta

```text
Painel --POST /api/v1/attendances/:id/print-bill--> Backend (módulo printing)
Backend --TCP cru, porta 9100, bytes ESC/POS Latin-1--> ESP32 --UART/RS232--> Epson TM-T20
```

O backend lê o atendimento, agrupa itens iguais, calcula a taxa de serviço com a mesma regra do fechamento e grava um `PrintJob` do tipo `BILL` (`SENT` ou `FAILED` com o motivo). Os envios são serializados, para dois tickets não se misturarem no papel.

- **Conta aberta**: imprime subtotal, taxa de serviço (opcional) e total. A API aceita `{"serviceFeeWaived": true}` para imprimir sem a taxa.
- **Conta fechada**: usa a taxa efetivamente cobrada e lista os pagamentos.
- **Permissão**: ADMIN e EMPLOYEE (mesmo grupo de fechar conta). `PLATFORM_ADMIN` não imprime conta.
- **Segurança**: o texto vindo de clientes (nome de produto, observações) tem os bytes de controle removidos, para ninguém embutir comandos de corte ou de gaveta na impressão.

## Configuração do backend

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PRINTER_HOST` | vazio | IP do ESP32 (ou do PC com a ponte Java). Vazio: a rota responde 503 |
| `PRINTER_PORT` | `9100` | Porta TCP |
| `PRINTER_TIMEOUT_MS` | `5000` | Tempo para conectar e entregar |
| `PRINTER_COLUMNS` | `48` | 48 = papel 80 mm; 32 = papel 58 mm |

O backend precisa alcançar `PRINTER_HOST`. Em servidor na nuvem (staging, produção atrás de túnel) isso não vale: o IP é da rede do restaurante. Nesse caso é preciso um modelo de consulta (o ESP32 busca os `PrintJob` pendentes), ainda não implementado.

## ESP32

Código em [hardware/esp32-impressora](../../hardware/esp32-impressora/). Ele é um servidor TCP que repassa os bytes recebidos à impressora pela UART1 (TX 26, RX 27, conversor RS232).

1. Copie `config.h.example` para `config.h` e preencha Wi-Fi (2,4 GHz), pinos e baud. O `config.h` não vai para o git.
2. Reserve um IP para o ESP32 no roteador e use-o em `PRINTER_HOST`.
3. Grave pela Arduino IDE (placa ESP32). O Serial Monitor (115200) mostra o IP; digite `t` para imprimir um ticket de teste.

O mesmo protocolo (TCP cru na 9100) é aceito pela `PonteImpressora.java`, então `PRINTER_HOST` também pode apontar para o PC da impressora USB.
