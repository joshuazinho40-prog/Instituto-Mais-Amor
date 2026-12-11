# Exportação completa de D1 e R2 para Hostinger e Supabase

O GitHub contém código e mídias públicas, não um backup dos cadastros reais. A cópia completa exige um dump consistente do D1, todos os objetos do R2, os metadados e os arquivos institucionais empacotados separadamente.

## Acesso necessário à origem

No Sites, DB e BUCKET são nomes de bindings. Eles não informam o ID real da conta Cloudflare, o ID/nome real do D1 ou o nome real do bucket R2. A conexão usada nesta conferência permite ler tabelas por páginas, mas não fornece uma operação completa de dump nem a listagem de todo o bucket.

Se os recursos pertencerem à infraestrutura gerenciada do Sites, uma conta Cloudflare pessoal não terá acesso a eles automaticamente. Será necessário obter uma exportação do provedor/administrador dessa infraestrutura ou acesso autorizado aos recursos reais. Não é necessário compartilhar tokens no chat.

Solicite: dump SQL com esquema e dados; horário consistente da cópia; contagem e conteúdo de todas as tabelas; listagem paginada completa do R2 com chave, tamanho, ETag, data e metadados HTTP/customizados; bytes de todos os objetos; e o estatuto original que estava empacotado no Worker. Solicite também a preservação segura da chave original VOLUNTEER_CPF_KEY quando existirem CPFs cifrados.

## Dump do D1, quando houver acesso à conta proprietária

Escolha uma pasta nova de backup fora do repositório. No procedimento abaixo, substitua os nomes de exemplo pelos recursos reais; não use o project_id do Sites como se fosse o ID do D1.

~~~sh
npx wrangler d1 export NOME_REAL_D1 --remote --output=/backup/ima-2026-12-11/d1.sql
sqlite3 /backup/ima-2026-12-11/d1.sqlite < /backup/ima-2026-12-11/d1.sql
sqlite3 -json /backup/ima-2026-12-11/d1.sqlite < docs/sincronizacao-2026-12-11/d1-contagens.sql > /backup/ima-2026-12-11/contagens-do-dump.json
~~~

O export completo inclui esquema e dados. Não use as opções no-data ou no-schema para essa finalidade. O export do D1 pode bloquear consultas durante sua execução; combine uma janela de migração quando for executá-lo. O dump SQL original deve ser preservado mesmo depois da conversão.

As contagens obtidas no dia 11/12 estão no CSV desta pasta. Na cópia final, execute novamente as contagens e registre as alterações ocorridas desde esse levantamento. Para uma migração consistente entre banco e arquivos, evite novos envios durante a cópia final ou registre e reconcilie todos os envios posteriores.

## Copiar o R2 inteiro

Configure um perfil S3 da AWS CLI com credenciais R2 autorizadas de leitura e o endpoint da conta proprietária. Utilize o endpoint específico da jurisdição do bucket, se houver. Os valores abaixo são exemplos de variáveis locais, sem credenciais.

~~~sh
aws configure --profile ima-r2
aws --profile ima-r2 --endpoint-url "$IMA_R2_ENDPOINT" s3api list-objects-v2 --bucket "$IMA_R2_BUCKET" --output json > /backup/ima-2026-12-11/r2-listagem-antes.json
aws --profile ima-r2 --endpoint-url "$IMA_R2_ENDPOINT" s3 cp "s3://$IMA_R2_BUCKET/" /backup/ima-2026-12-11/objetos/ --recursive
aws --profile ima-r2 --endpoint-url "$IMA_R2_ENDPOINT" s3api list-objects-v2 --bucket "$IMA_R2_BUCKET" --output json > /backup/ima-2026-12-11/r2-listagem-depois.json
~~~

Não desabilite a paginação da listagem. Confira a igualdade de chave, tamanho e ETag entre as duas listagens, a ausência de páginas pendentes e a correspondência de cada chave com um arquivo local. Copie também os metadados HTTP/customizados com HeadObject se eles forem necessários para uma restauração idêntica. A cópia simples de bytes para uma pasta não preserva esses metadados.

O ETag não deve ser tratado como SHA-256. Calcule SHA-256 lendo os bytes de cada arquivo. Guarde inclusive imagens antigas, arquivos sem vínculo atual e demais objetos encontrados no bucket; onze referências no D1 não provam que existem somente onze objetos.

O estatuto estava em private/documentos/estatuto-social-instituto-mais-amor.pdf no código original do Sites, não necessariamente no R2. Coloque sua cópia original em objetos/institucional/estatuto-social.pdf dentro do backup privado.

## Preparar e conferir o inventário para o importador

Na branch desta sincronização:

~~~sh
npm ci
npm run build
python3 scripts/migracao/manifesto-backup.py --database /backup/ima-2026-12-11/d1.sqlite --objects /backup/ima-2026-12-11/objetos --schema hostinger-dist/hostinger/schema.json --output /backup/ima-2026-12-11/inventarios
node hostinger/import.cjs /backup/ima-2026-12-11/inventarios/inventario.json /backup/ima-2026-12-11/objetos --conferir
~~~

O script abre a cópia SQLite em modo somente leitura, exige esquema compatível, confere arquivos referenciados e gera duas saídas privadas em uma pasta nova:

- inventario.json: todas as tabelas da aplicação e os arquivos referenciados, no formato aceito pelo importador existente.
- inventario-r2-completo.json: contagem, tamanho e SHA-256 de todos os arquivos locais, incluindo os sem referência atual. Compare esse inventário com a listagem real do R2 para comprovar completude.

Ele interrompe a conversão quando há tabelas novas, colunas incompatíveis, arquivos ausentes, links simbólicos, BLOBs ou inteiros que perderiam precisão no importador JavaScript. Nesses casos, preserve o dump e ajuste a conversão explicitamente. A ferramenta não afirma que uma pasta local é um backup completo sem a listagem remota.

## Importar em uma instalação Supabase vazia

Use um projeto/banco vazio compatível e um bucket privado. Siga as variáveis e as permissões de docs/06-migracao-hostinger.md. O importador existente recusa destino já preenchido, importa as tabelas em transação, confere suas contagens e verifica os hashes dos arquivos enviados.

~~~sh
node hostinger/import.cjs /backup/ima-2026-12-11/inventarios/inventario.json /backup/ima-2026-12-11/objetos
~~~

O dump D1 não deve ser executado diretamente no PostgreSQL. O importador da aplicação trata as diferenças de esquema e os relacionamentos. Contas de login do Supabase precisam ser criadas/vinculadas pelos e-mails autorizados; IDs de autenticação do ChatGPT não são contas Supabase. O importador limpa conta_id em equipe_acessos para permitir esse novo vínculo; mantenha o mapeamento original no backup e registre o vínculo novo.

Para preservar também os objetos sem referência atual, copie a pasta completa para um bucket Supabase privado dedicado e vazio, usando as credenciais S3 e o endpoint/region mostrados no painel Supabase. Esses parâmetros são diferentes de uma chave publishable. Não use uma operação com exclusão automática nem sobrescreva um bucket já utilizado.

~~~sh
aws --profile ima-supabase --endpoint-url "$IMA_SUPABASE_S3_ENDPOINT" s3 cp /backup/ima-2026-12-11/objetos/ "s3://$IMA_SUPABASE_BUCKET/" --recursive
~~~

Se o importador já tiver colocado arquivos nesse mesmo bucket, confira antes cada chave existente e seu hash; não execute uma cópia que possa sobrescrever outro conteúdo. A alternativa é fazer a cópia completa primeiro em um bucket novo e apontar o importador para ele.

Depois, confira as contagens de todas as tabelas, os vínculos, os campos e os arquivos. Para comprovar integridade do conteúdo, compare os registros exportados do destino com os da origem, além das contagens, e baixe cada objeto do destino para comparar SHA-256. Ajuste apenas os campos de identidade cuja remarcação foi documentada. Teste login, formulário, encaminhamento, histórico, agenda, permissões e vídeo antes de transferir os links públicos.

O trabalho desta sincronização não executou exportação completa, importação, alteração de credenciais, remoção do .store nem publicação.

## Documentação oficial consultada

- [Exportação de D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
- [AWS CLI com R2](https://developers.cloudflare.com/r2/examples/aws/aws-cli/)
- [Credenciais R2 de leitura](https://developers.cloudflare.com/r2/api/tokens/)
- [S3 no Supabase](https://supabase.com/docs/guides/storage/s3/authentication)
