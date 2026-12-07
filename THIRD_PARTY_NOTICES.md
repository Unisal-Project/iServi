# Componentes de terceiros

A indicação `UNLICENSED` no pacote raiz refere-se ao código próprio do iServi. Os componentes incorporados conservam suas licenças e seus avisos de autoria. O lockfile registra as versões npm resolvidas. Os textos de referência são os fornecidos com cada versão, inclusive os de componentes incorporados por outras dependências.

| Componente identificado | Onde conferir os avisos na instalação npm |
| --- | --- |
| React e React DOM | `node_modules/react/LICENSE` e `node_modules/react-dom/LICENSE` |
| Ícones Lucide | `node_modules/lucide-react/LICENSE`, inclusive as atribuições dos ícones derivados |
| Fontes Bricolage Grotesque, DM Sans e Manrope | Arquivo `LICENSE` em cada pacote de `node_modules/@fontsource-variable/`, com créditos e texto da SIL Open Font License |

## Revisão por entrega

Antes da distribuição, conferir o conteúdo efetivo do bundle entregue ao navegador, inclusive no SaaS. Se houver entrega de imagens, firmware, ponte de impressão ou portal estático, inventariar também os binários, bibliotecas nativas, fontes, ícones e demais ativos presentes em cada artefato. Incluir dependências transitivas e materiais fora do npm.

Para cada componente, registrar versão, origem, licença e titulares, conferir obrigações de redistribuição e acompanhar a entrega com as cópias integrais de licenças, atribuições e arquivos NOTICE aplicáveis. Este levantamento inicial precisa ser completado para os artefatos aprovados da v1.0.0.
