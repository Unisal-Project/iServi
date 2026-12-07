# API REST

O Fastify recebe JSON sob `/api/v1`. Em desenvolvimento, abra o Swagger em `http://localhost:3333/docs`. O portal reúne os contratos de uso. O Swagger enumera as rotas registradas. Hoje, operações como login aparecem com resposta genérica e sem esquema do corpo, pois o handler valida o DTO diretamente em Zod. Antes de distribuir o JSON como contrato estático, descreva entradas, respostas e autenticação e compare-as com os testes.

| Método e caminho após o prefixo | Parâmetros e comportamento |
| --- | --- |
| GET `/health` | Público. Devolve 200 e `{"status":"ok"}`. |
| POST `/auth/login` | Recebe `email` e `password`. Devolve `user` e `accessToken`. |
| GET `/products` | Consulta pública do catálogo. |
| GET `/tables/by-token/:token` | Identifica a mesa ativa pelo token opaco do QR. |
| POST `/tables/by-token/:token/orders` | Abre ou usa o atendimento e retorna 201 com `attendanceId`, `order` e `paymentSession`. |
| GET `/tables/by-token/:token/bill` | Consulta itens e estado da conta dessa mesa. |
| POST `/tables/by-token/:token/request-closing` | O corpo opcional com `attendanceId` detecta mudança de atendimento. |
| GET `/reports/sales` | Relatório restrito ao ADMIN do restaurante. |

## Pedido do cliente

Envie o token do QR no caminho. O corpo aceita de 1 a 100 itens. Cada quantidade é inteira entre 1 e 99. O ID do produto é uma string numérica. Preço e disponibilidade são apurados no servidor.

```http
POST /api/v1/tables/by-token/<token-da-mesa>/orders HTTP/1.1
Content-Type: application/json

{"customerName":"Cliente","items":[{"productId":"12","quantity":2,"notes":"Sem cebola"}]}
```

Para consultar a saúde da instalação local:

```sh
curl -fsS http://localhost:3333/api/v1/health
```

```json
{"status":"ok"}
```

## Autorização e erros

Envie o JWT da equipe em `Authorization: Bearer <accessToken>`. O servidor verifica assinatura, sessão e papel antes de executar operações protegidas. O token da mesa e a credencial de confirmação de pagamento têm escopos próprios. [Matriz por perfil](authentication.md)

Erros de domínio retornam `{"message":"…"}`. Falhas de validação Zod retornam 400 com `message` e `issues`. Trate 401 pedindo nova autenticação, 403 como falta de permissão e 404 como recurso ausente. Em uma transição de mesa, 409 indica conflito com o estado atual. Atualize a mesa antes de repetir a ação. O limitador de autenticação pode retornar 429. [Fluxos de atendimento e pagamento](../business/mesas-e-atendimentos.md)
