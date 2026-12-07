# Segurança do iServi

A v1.0.0 está em preparação. Ainda não foi definida uma série de releases com suporte de segurança.

## Relato responsável

Consulte a aba **Security** do repositório. Quando disponível, use **Report a vulnerability** para enviar um relato privado aos mantenedores com versão ou commit, impacto e passos mínimos de reprodução usando dados fictícios. Se essa opção estiver indisponível, solicite aos mantenedores um canal privado sem descrever a falha em público. A definição do canal oficial e a confirmação do Private Vulnerability Reporting estão pendentes.

Evite publicar tokens, QR de mesas reais, dumps, dados pessoais ou detalhes de vulnerabilidades em issues e pull requests. Remova esses dados também de capturas e logs.

Encaminhe trechos de código proprietário e evidências técnicas apenas pelo canal privado acordado, limitando o material ao necessário para a análise.

## Proteção de credenciais

Restrinja o arquivo privado de ambiente ao operador. Use valores distintos por instalação e HTTPS na origem pública. Mantenha segredos do servidor fora das variáveis Vite, dos builds e das imagens Docker. Proteja as configurações Wi-Fi do firmware e guarde backups fora do repositório.

Antes da primeira publicação, o operador deve revogar o token de staging do Cloudflare, conferir os conectores ativos, substituir o segredo JWT, alterar as senhas MariaDB do usuário e do root e atualizar a URL de conexão. Revogue ou substitua credenciais administrativas de demonstração em instalações que as tenham utilizado. Verifique reutilização em outros ambientes. A aprovação da release depende da confirmação dessa rotação. Retirar valores dos arquivos atuais preserva cópias em commits antigos, clones e forks. Avalie remediação do histórico separadamente com os mantenedores.
