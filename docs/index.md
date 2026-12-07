# iServi

![Logotipo iServi](assets/iservi.png){ width="120" }

**Gestão inteligente para estabelecimentos gastronômicos.**

O iServi nasceu no Projeto Integrador IV e segue em desenvolvimento como software proprietário da linha de produtos da Nupify Company. O portal reúne a arquitetura, os guias de uso e o processo de desenvolvimento da versão pública. Cada instalação atende um estabelecimento. O cliente abre o cardápio pelo QR da mesa. A equipe recebe os pedidos no painel, acompanha o consumo e registra o pagamento ao encerrar o atendimento.

<div class="grid cards" markdown>

-   :lucide-rocket: **Instalar**

    Prepare o ambiente, configure as origens e abra o cardápio no celular. [Primeiros passos](deployment/development.md)

-   :lucide-utensils: **Operar o salão**

    Acompanhe um atendimento do primeiro pedido ao fechamento. [Guia de utilização](guides/operacao.md)

-   :lucide-code: **Desenvolver**

    Consulte contratos, permissões e exemplos antes de integrar um cliente. [API REST](backend/api.md)

-   :lucide-server: **Integrar uma impressora**

    Conheça o caminho da comanda até a impressora. [ESP32 e ponte USB](deployment/impressao.md)

</div>

## Como as peças se conectam

```mermaid
flowchart LR
  Cliente[Cliente e painel React] --> Nginx
  Nginx --> API[Fastify]
  API --> Prisma --> MariaDB
  API --> Valkey
  API --> Impressora
```

!!! note "Primeira versão oficial"
    A v1.0.0 está em preparação. Consulte as [notas de preparação](project/changelog.md) e as [releases no GitHub](https://github.com/Unisal-Project/iServi/releases).

[Repositório do projeto](https://github.com/Unisal-Project/iServi)
