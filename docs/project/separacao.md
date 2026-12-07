# Proposta para o iservi-docs

O portal atual é interno. A proposta é manter em um futuro repositório independente apenas material de uso do produto aprovado para publicação. A documentação pública não concede acesso ou licença sobre o código-fonte proprietário.

| Páginas de origem em `docs/` | Destino proposto |
| --- | --- |
| `index.md` | Preparar uma apresentação pública com finalidade, origem acadêmica e identidade visual aprovada. Remover arquitetura, instalação interna e links da equipe. |
| `guides/operacao.md` | Candidata a guia público de cardápio, pedidos e fechamento. Revisar referências à matriz interna de permissões e aos estados de atendimento. Usar exemplos fictícios. |
| `project/changelog.md`, `project/security.md` | Preparar textos públicos independentes com novidades aprovadas e canal de relato confirmado. Os originais incluem arquivos internos por snippet e ficam restritos. |
| `README.md`, `contributing.md`, `project/release.md`, `project/separacao.md` | Índice e procedimentos internos. |
| `architecture/`, `backend/`, `business/`, `frontend/`, `testing/` | Todas as páginas restritas, incluindo regras, contratos, autenticação, componentes e testes. |
| `deployment/`, `archive/` | Todas as páginas restritas, incluindo instalação, impressão, homologação, produção, backups e registros históricos. |

Manter novas páginas restritas até revisão explícita. Na futura separação, iniciar o repositório com histórico próprio e configuração Zensical independente. Selecionar os textos e ativos por arquivo, validar direitos de uso do logotipo, fontes e tema e reproduzir a identidade visual aprovada. Manter snippets, cópias da árvore interna e histórico do produto fora desse processo.

Antes de publicar, revisar páginas, links, anexos, imagens, metadados e índice de busca do site gerado. Conferir ausência de código proprietário, segredos, infraestrutura interna, configurações de produção e dados reais de clientes. Registrar a aprovação da equipe responsável pelo produto e pela segurança. O repositório e o destino de hospedagem propostos dependem de decisão futura.
