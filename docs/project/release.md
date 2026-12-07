# Preparar uma release

O workflow **Prepare draft release** aceita tags estáveis no formato `vMAJOR.MINOR.PATCH` do repositório `Unisal-Project/iServi`. A tag precisa apontar para um commit presente no histórico de main e corresponder à versão dos manifestos.

## Validar a tag v1.0.0 existente

1. Com o workflow atualizado em main, abra **Actions → Prepare draft release → Run workflow**.
2. Selecione a branch **main** e informe **v1.0.0** no campo **tag**. Pela CLI, use `gh workflow run release.yml --repo Unisal-Project/iServi --ref main -f tag=v1.0.0`.
3. Acompanhe os jobs de versão, qualidade e documentação. Todos usam o commit da tag. Para v1.0.0, isso inclui a configuração histórica do Zensical. O site público é compilado separadamente a partir de main.
4. Em **Releases**, abra o rascunho. A automação preserva qualquer release existente da mesma tag, inclusive rascunhos. Confira o changelog, a data, os créditos, as condições de distribuição e a confirmação da rotação das credenciais antes de autorizar a publicação.

A tag v1.0.0 preserva a árvore anterior à revisão pública do portal. Ao revisar o rascunho, confira também o conteúdo do arquivo-fonte dessa tag, inclusive os guias de operação presentes na versão original. O changelog da tag descreve a política de distribuição em vigor quando ela foi criada. Atualize a redação das notas no rascunho conforme a autorização de distribuição.

A publicação exige a ação manual **Publish release** de um responsável autorizado. O GitHub disponibiliza os arquivos de código-fonte da tag. A automação não envia builds ou anexos. [Direitos autorais](https://github.com/Unisal-Project/iServi/blob/main/LICENSE.MD) · [Avisos de terceiros](https://github.com/Unisal-Project/iServi/blob/main/THIRD_PARTY_NOTICES.md)
