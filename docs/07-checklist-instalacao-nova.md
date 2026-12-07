# Checklist: publicar na Hostinger com banco novo no Supabase

Os dados do ambiente anterior eram apenas de teste. Esta instalação começa vazia: não há exportação do D1 nem do R2. O importador ainda é usado, com um inventário inicial, porque é ele que libera o acesso da role da aplicação ao esquema `instituto`.

Para manter os projetos, as imagens e o vídeo já publicados, use o [inventário editorial](08-continuar-no-claude.md#levar-o-conteúdo-publicado-para-a-hostinger) no lugar do inventário vazio desta página.

Guarde senhas, chaves e a pasta protegida fora do GitHub. Marque cada item ao concluir.

## 1. Projeto Supabase

- [ ] Crie (ou escolha) o projeto do Instituto e anote o **Project ref** e a região.
- [ ] **Authentication → Sign In / Providers**: desligue *Allow new users to sign up*.
- [ ] **Project Settings → API Keys**: anote a chave publicável (`sb_publishable_…`) e crie uma chave secreta (`sb_secret_…`) só para o servidor. Use as chaves novas: o app envia apenas o cabeçalho `apikey`.
- [ ] Não acrescente o esquema `instituto` aos esquemas expostos da Data API.

## 2. Bucket privado

- [ ] **Storage → New bucket**: nome `instituto-arquivos` (ou outro), **Public desligado**.
- [ ] Defina o limite de tamanho do bucket. Ele deve ser igual ou maior que `IMA_VIDEO_MAX_BYTES` (padrão 50 MB, que é também o limite do plano gratuito).

## 3. Role exclusiva da aplicação

No **SQL Editor**, com uma senha longa gerada por um gerenciador:

```sql
CREATE ROLE ima_app LOGIN PASSWORD 'senha-longa-gerada'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
```

- [ ] A role não pode se chamar `postgres`, `anon`, `authenticated`, `service_role` ou `public`. O importador recusa esses nomes.
- [ ] Não conceda nada manualmente: o importador concede `USAGE` no esquema, acesso às tabelas, as políticas RLS e o `search_path`.

## 4. Conexões e certificado

A Hostinger acessa a internet por IPv4 e a conexão direta do Supabase é IPv6. Use o **Session pooler** (porta 5432) em **Connect → Connection string**.

- [ ] `MIGRATION_DATABASE_URL`: `postgresql://postgres.<ref>:<senha-do-postgres>@<host-do-pooler>:5432/postgres` (usada só na instalação).
- [ ] `DATABASE_URL`: `postgresql://ima_app.<ref>:<senha-da-role>@<host-do-pooler>:5432/postgres`.
- [ ] **Database → Settings → SSL Configuration**: baixe o certificado e gere `DATABASE_CA_BASE64` com `base64 -w0 prod-ca-2021.crt` (no macOS, `base64 -i prod-ca-2021.crt`). O app valida o certificado e o pooler usa a CA do Supabase.

## 5. Contas da equipe

- [ ] **Authentication → Users → Add user → Create new user** para a administração, com **Auto Confirm User** marcado. Anote o e-mail e o **User UID** (`IMA_ADMIN_EMAIL` e `IMA_ADMIN_USER_ID`).
- [ ] Crie da mesma forma uma conta para cada integrante, sempre confirmada. Sem e-mail confirmado o login é recusado.
- [ ] Depois da publicação, cadastre cada integrante em **Equipe** no painel com o mesmo e-mail. No primeiro login a conta é vinculada automaticamente ao acesso.

## 6. Instalar o esquema com o inventário inicial

Em um computador com Node.js 22.13 ou superior, na branch `hostinger-producao`:

```sh
npm ci
npm run build
node hostinger/inventario-inicial.cjs /pasta-protegida "/caminho/Estatuto Social - Instituto Mais Amor.pdf"
node hostinger/import.cjs /pasta-protegida/inventario.json /pasta-protegida/objetos --conferir
```

- [ ] O PDF do estatuto é opcional. Sem ele, o painel apenas não lista o documento.
- [ ] O `--conferir` deve mostrar `38 tabelas, 3 registros e 1 arquivos conferidos localmente` (ou `0 arquivos`, sem o estatuto).
- [ ] O inventário inicial cria o projeto “Ações Mais Amor” (não publicado) e a configuração que o liga aos Resultados, como as migrações D1 faziam, e o registro que o `/healthz` consulta.

Em seguida, com as variáveis no terminal:

```sh
export MIGRATION_DATABASE_URL='…' IMA_DB_ROLE=ima_app DATABASE_CA_BASE64='…'
export SUPABASE_URL='https://<ref>.supabase.co' SUPABASE_STORAGE_SECRET_KEY='sb_secret_…' SUPABASE_STORAGE_BUCKET=instituto-arquivos
node hostinger/import.cjs /pasta-protegida/inventario.json /pasta-protegida/objetos
```

- [ ] Saída esperada: `38 tabelas conferidas e 1 arquivos verificados.`
- [ ] Execute uma única vez. Uma segunda execução é recusada porque o esquema já está instalado. Se falhar no meio, nada é gravado no banco e o comando pode ser repetido.
- [ ] Não rode o `estrutura-inicial.sql` separadamente: o importador cria o esquema. Se já rodou, tudo bem, o importador usa a instalação vazia.
- [ ] Depois disso, apague a variável `MIGRATION_DATABASE_URL` do terminal. A senha do `postgres` não vai para a Hostinger.

## 7. Chave dos CPFs

- [ ] Gere `VOLUNTEER_CPF_KEY` uma vez com `openssl rand -base64 32` e guarde-a no gerenciador de senhas. Sem ela, os CPFs cadastrados ficam ilegíveis; não troque a chave depois.

## 8. Publicar no hPanel

- [ ] Node.js 22.x, npm, build `npm run build`, saída `hostinger-dist`, entrada `server.cjs`, branch `hostinger-producao`.
- [ ] Variáveis: `IMA_PUBLIC_ORIGIN` (por enquanto, o endereço temporário em HTTPS, sem barra final), `DATABASE_URL`, `DATABASE_CA_BASE64`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_STORAGE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `IMA_ADMIN_EMAIL`, `IMA_ADMIN_USER_ID`, `VOLUNTEER_CPF_KEY` e, se quiser outro limite, `IMA_VIDEO_MAX_BYTES`.
- [ ] Se o app não iniciar, o log mostra a variável ausente (`Configure a variável …`).

## 9. Validar no endereço temporário

O login só funciona no endereço igual a `IMA_PUBLIC_ORIGIN`.

- [ ] `/healthz` responde `{"status":"ok"}`. Um `503` indica conexão, certificado ou role sem acesso.
- [ ] Página inicial, vídeo, Projetos, Ações, Resultados, `sitemap.xml` com o endereço certo.
- [ ] Envie um teste por cada formulário público: acolhimento, voluntariado, parcerias e contato. Confira cada um na Central de Pedidos e conclua um deles.
- [ ] Entre como administração em `/entrar`: painel, CRM (prepara as áreas de apoio na primeira abertura), agenda e Equipe.
- [ ] Envie uma capa de projeto e um vídeo pequeno; confirme que abrem e que não ficam acessíveis sem login quando são privados. Abra o estatuto em Documentos.
- [ ] Cadastre um integrante com permissão limitada. Entre com a conta dele, confira que só vê o que foi liberado e que `/admin` é recusado. Desative o acesso e confirme que ele perde a entrada na hora.
- [ ] Clique em **Sair da conta** e confirme que as páginas privadas voltam a pedir login.
- [ ] Apague os registros de teste pelo painel antes de abrir ao público.

## 10. Trocar o domínio

- [ ] Aponte o domínio definitivo para a Hostinger e aguarde o certificado HTTPS.
- [ ] Altere `IMA_PUBLIC_ORIGIN` para o domínio definitivo e reimplante.
- [ ] Repita: `/healthz`, um formulário, login da administração e login de um integrante.
- [ ] Atualize os links públicos (redes sociais, QR codes, assinaturas) e retire os formulários do ambiente antigo para que os pedidos entrem num único painel.
