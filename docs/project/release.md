# Projeto e distribuição

O iServi nasceu no Projeto Integrador IV. MesaFlow foi o nome temporário usado na apresentação acadêmica. O produto segue como iServi, da Nupify Company. A autoria dos desenvolvedores está registrada no histórico do Git. O software é proprietário. A formalização dos direitos patrimoniais e os termos para oferta SaaS aguardam revisão.

Os [milestones acadêmicos](https://github.com/Unisal-Project/iServi/milestones) registram frentes de hardware e comunicação, testes e estabilização e entrega final. O histórico de releases oficiais é acompanhado separadamente no GitHub.

## Roadmap de publicação

1. Confirmar a formalização dos direitos, aprovar o aviso de direitos autorais e os termos de distribuição, conferir avisos de terceiros e registrar a aprovação.
2. Confirmar a rotação das credenciais, o canal privado de segurança e os testes com hardware, QR, PWA e notificações em homologação HTTPS.
3. Revisar o changelog e o commit aprovado em main. Conferir a versão nos manifestos e no Swagger. Confirmar que apenas colaboradores autorizados têm acesso ao repositório privado e revisar permissões para gerenciar releases e tags.
4. Após autorização, a tag estável correspondente ao manifesto aciona a validação no repositório privado do projeto. A CI e a compilação do portal interno devem passar para que o workflow crie uma Draft Release com as notas da versão.
5. Revisar as notas, a data do changelog, a tag e o público com acesso. O GitHub oferece arquivos do código da tag mesmo sem anexos adicionais. Registrar a decisão do responsável e, somente após aprovação, usar **Publish release** manualmente no repositório privado.

O workflow não envia builds, imagens ou o portal como anexos. A entrega comercial a clientes depende da definição de um canal autorizado e dos respectivos termos. Para os futuros guias públicos, consulte a [proposta de separação](separacao.md).
