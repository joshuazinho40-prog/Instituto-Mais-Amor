# Migração do Instituto Mais Amor para a Hostinger

A aplicação Node.js serve o site público, a Central de Pedidos, o voluntariado, a agenda, as ações, os resultados e o painel da equipe. O Supabase fornece PostgreSQL, autenticação e uma pasta privada para arquivos. O endereço temporário da Hostinger pode ser usado como endereço de publicação.

> Para começar com o banco vazio, sem dados da origem, siga o [checklist de instalação nova](07-checklist-instalacao-nova.md).

## Banco e contas

1. Use um projeto Supabase do Instituto. Desative o cadastro público em Authentication e crie as contas individuais autorizadas. O painel confere a identidade do administrador pelo e-mail confirmado e pelo ID da conta.
2. Crie um bucket privado para os arquivos e uma role PostgreSQL exclusiva para a aplicação, com login, sem privilégios administrativos.
3. Reúna a exportação consistente das tabelas D1, os objetos do R2 e o estatuto que o Sites empacota separadamente. Registre a contagem de cada tabela, o tamanho e o SHA-256 de cada objeto. Guarde a exportação em local de acesso restrito.
4. No GitHub, mantenha a exportação e todas as credenciais fora dos commits. A migração reinicia o vínculo de cada acesso da equipe para que o mesmo e-mail autorizado seja ligado ao usuário correspondente do Supabase. IDs dos registros, permissões e histórico são preservados.

Execute `npm ci`, `npm run build` e `node hostinger/import.cjs /pasta-protegida/inventario.json /pasta-protegida/objetos`. O primeiro argumento contém `version: 1`, `tables` com uma lista por tabela e `files` com `key`, `size` e `sha256`. O segundo contém os objetos nos caminhos do inventário. O estatuto usa `institucional/estatuto-social.pdf`.

Acrescente `--conferir` ao comando para validar as tabelas, o tamanho e o SHA-256 de todos os arquivos localmente. Essa etapa dispensa credenciais, confirma a integridade da cópia e pode ser executada antes de abrir a janela de migração.

O [SQL de instalação](../hostinger/estrutura-inicial.sql) do mesmo commit pode ser executado no SQL Editor. Ele instala o esquema privado sem dados e registra a versão da estrutura. Para atualizar esse arquivo após mudar o esquema, execute `node hostinger/bootstrap.cjs > hostinger/estrutura-inicial.sql`. O importador verifica as cópias dos objetos e importa as linhas em uma transação. Ele cria o esquema quando necessário ou usa a instalação compatível previamente criada, desde que todas as tabelas estejam vazias. O importador recusa versões diferentes e esquemas já preenchidos.

A importação usa `MIGRATION_DATABASE_URL` com a conexão administrativa e `IMA_DB_ROLE` com o nome da role exclusiva da aplicação. Use as demais variáveis de conexão e armazenamento da tabela abaixo. As credenciais administrativas do PostgreSQL são necessárias apenas na importação.

## Publicação

No hPanel, implante a branch `hostinger-producao`. Use Node.js 22, npm, comando `npm run build`, saída `hostinger-dist` e entrada `server.cjs`. Adicione os valores nas variáveis do hPanel.

| Variável | Valor |
| --- | --- |
| `IMA_PUBLIC_ORIGIN` | Endereço HTTPS publicado, sem caminho |
| `DATABASE_URL` | Conexão PostgreSQL da role exclusiva da aplicação |
| `DATABASE_CA_BASE64` | Certificado CA do PostgreSQL em base64, se necessário |
| `SUPABASE_URL` | Endereço HTTPS do projeto |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável de Auth |
| `SUPABASE_STORAGE_SECRET_KEY` | Chave secreta do servidor para Storage |
| `SUPABASE_STORAGE_BUCKET` | Nome do bucket privado |
| `IMA_ADMIN_EMAIL` | E-mail confirmado da conta de administração |
| `IMA_ADMIN_USER_ID` | ID dessa conta em Authentication |
| `VOLUNTEER_CPF_KEY` | Chave de 32 bytes em base64. Se a origem já possui CPFs cifrados, preserve a chave original |
| `IMA_VIDEO_MAX_BYTES` | Limite permitido no bucket. Na ausência da variável, o app aceita até 50 MB |

Confirme `/healthz`, publique uma atualização controlada, confira o formulário, o histórico, o vídeo, o estatuto e o acesso de um integrante com permissões limitadas. Compare os totais e os arquivos com a origem. Transfira os links públicos após decidir a janela da cópia final, garantindo que novos pedidos entrem em um único painel. Guarde a origem para recuperação.

## Tabela dos certificados do Educa (0029)

Antes de publicar esta versão, aplique `drizzle/0029_educa_certificados.sql` no esquema `instituto`, ligue RLS e dê acesso à função do site, como nas outras tabelas. Sem a tabela, os cursos e as cartilhas funcionam e só a emissão do certificado mostra um aviso. Os cursos iniciais e as cartilhas estão em `educa-conteudo.json`; depois da primeira edição em **Cursos do Educa**, os cursos passam a vir do banco (`configuracao_site`, id `educa_cursos`).
