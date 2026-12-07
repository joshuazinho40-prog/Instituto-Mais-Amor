# Changelog

## 04/12/2026 — Primeiro login completo no site provisório
- ✅ O administrador entrou com senha + MFA (TOTP) às 18:37–18:38 UTC. O fator TOTP está `verified` e há uma sessão `aal2` (confirmado no banco).
- Problema encontrado: o link de recuperação era aberto duas vezes no mesmo segundo (registros do Auth: "One-time token not found" junto com "Login"). A primeira abertura gastava o link de uso único. Causa provável: verificação automática de links do e-mail ou pré-carregamento do navegador.
- Também estourou o limite de e-mails do SMTP padrão do Supabase (429 "email rate limit exceeded", cerca de 2 por hora).
- Código (`site/host/supabase-auth.mjs`, `app.mjs`, `pages/entrar.js`): suporte ao link `?token_hash=...&type=recovery|invite`, que só é trocado por sessão (`POST /auth/v1/verify`) quando a pessoa salva a senha, e depois segue direto para o MFA. O link antigo (`#access_token`) continua funcionando.
- **Pendente:** esse link novo só entra em uso depois de configurar um SMTP próprio, porque o Supabase não deixa editar os modelos de e-mail com o SMTP padrão.
- Mensagem de "Esqueci minha senha" mais clara: abrir só o e-mail mais recente, clicar uma vez e aguardar 1 hora se não chegar. Não revela se o e-mail está cadastrado.
- Testes: `npm test` passou, incluindo o novo caso de que abrir a página não gasta o link e de que o link é de uso único.

## 04/12/2026 — Correção do QR Code do MFA e do link de convite
- Problema relatado pelo usuário: após criar a senha, o QR Code não aparecia, e a chave digitada à mão não funcionou.
- Causa do QR: o Supabase devolve o QR como SVG puro (ou `data:img/svg+xml;utf-8,` sem codificação), que o navegador não aceita como `src` de imagem.
- `site/host/supabase-auth.mjs`: nova função `qrImage()`, que converte para `data:image/svg+xml;base64,...`. O teste `scripts/test-node-host.mjs` agora usa SVG puro e confere a conversão.
- Causa provável da chave manual: cada recarga da página cria um fator novo e descarta o anterior. Orientação: concluir sem recarregar.
- Supabase Auth: o Site URL passou a ser `SITE_ORIGIN/entrar`, porque o link de convite caía na página inicial.
- Testes: `npm test` passou.

## 04/12/2026 — Site provisório no ar
- O usuário criou `instituto_api` no editor SQL (senha gerada localmente num arquivo temporário, nunca no chat) e cadastrou as variáveis secretas no hPanel. As 4 não secretas foram cadastradas pela API.
- **Incidente:** a API da Hostinger substitui a lista inteira de variáveis. A gravação foi feita sem listar de novo antes, e pode ter apagado variáveis que o usuário acabara de cadastrar. Elas foram cadastradas de novo. Regra: listar imediatamente antes de qualquer substituição.
- `site/host/server.mjs`: remove espaços e quebras de linha das variáveis de chave/URL (o Supabase exibe a chave secreta em duas partes, e copiar com o mouse inseria um espaço).
- Novo build `01a2420a…` concluído. Site responde 200, banco conectado, painel bloqueado sem login, arquivos internos não expostos.
- Testes: `node scripts/test-node-host.mjs` passou.

## 04/12/2026 — Primeiro envio à Hostinger (site provisório)
- Pacote enviado por TUS. O `curl` precisou de `-H "Expect:"`: sem ele o arquivo chegou com 0 byte, e o envio foi repetido.
- Build concluído:
  - Node 22;
  - entrada `host/server.mjs`;
  - 0 vulnerabilidades.
- O app está parado aguardando as variáveis de ambiente, e o site responde 503.
- Verificado que arquivos internos não são servidos diretamente.
- Correção na orientação: a proteção contra senhas vazadas só existe no plano Pro do Supabase.

## 04/12/2026 — Pacote de deploy para a Hostinger
- O usuário confirmou que o plano Hostinger tem Node.js.
- Novo `site/scripts/package-hostinger.py`: gera o `.zip` do app, sem testes, documentação, migrações e segredos.
- Teste em pasta limpa:
  - `npm ci --omit=dev`: 0 vulnerabilidades;
  - `npm run build`: 113 arquivos;
  - sem variáveis, o servidor recusa iniciar;
  - com variáveis fictícias, `/entrar` responde 200 e `/signin-with-chatgpt` redireciona para `/entrar`.
- Nada foi publicado.

## 04/12/2026 — Etapa 3.3: servidor Node.js com Supabase (local)
**Realizado:**
- A Edge Function foi substituída por um app Node.js na Hostinger (DECISOES D-012), porque o Supabase não serve HTML sem domínio pago.
- Criados os adaptadores de banco (`pg`), arquivos (Storage) e login (Auth com MFA obrigatório), mais o servidor HTTP e a tela `/entrar`.
- Bucket privado `instituto-arquivos` criado no projeto de São Paulo.

**Arquivos (em `site/`)**
- Novos:
  - `host/app.mjs`, `host/server.mjs`, `host/pg-executor.mjs`, `host/supabase-storage.mjs`, `host/supabase-auth.mjs`;
  - `host/pages/entrar.html`, `host/pages/entrar.css`, `host/pages/entrar.js`;
  - `scripts/test-node-host.mjs`;
  - `supabase/migrations/20261204010000_storage_bucket.sql`.
- Alterados: `package.json` e `package-lock.json` (dependência `pg`, script `start`, teste novo no `npm test`).
- `worker/` não foi alterado.

**Testes:**
- `npm test`: 10 suítes PASS.
- `npm run test:pg`: sem mudança.
- Prévia de `/entrar` no computador e no celular sem erros.
- Bug encontrado e corrigido no teste: o cache impedia a verificação do MFA logo após o cadastro do autenticador.

**Pendências:**
- confirmar Node.js no plano Hostinger;
- criar o usuário `instituto_api` (senha digitada por você);
- configurar o Auth;
- publicar numa URL provisória (🔒).

## 04/12/2026 — Projeto Supabase de São Paulo criado (Etapa 3.2)
**Realizado (com autorização):**
- Criado o projeto `Instituto-Mais-Amor-SP` (`fkmqqsbnajvjslxnxbkq`, sa-east-1, Free, US$ 0/mês).
- Aplicadas as migrações baseline, sqlite_compat e acesso_servidor.

**Verificado:**
- 40 tabelas com RLS e política; `anon`, `authenticated` e `service_role` sem acesso.
- Advisors de segurança sem avisos.
- Teste com dados fictícios desfeito por ROLLBACK: formulário original protegido e TRUNCATE recusado.

**Arquivos:** só os comentários de cabeçalho das 3 migrações em `site/supabase/migrations/` (registram a versão remota).

**Pendências:** usuário de conexão, Auth (MFA, senhas vazadas, só convites), Edge Function. O projeto antigo (EUA) continua existindo sem uso.

## 04/12/2026 — Etapa 3.0 decidida e migração de acesso (Etapa 3.2, local)
**Realizado**
- Registradas as decisões do usuário: Supabase em São Paulo, Free→Pro antes dos dados reais, login com e-mail + senha + MFA (DECISOES D-010).
- Nova migração de acesso: só o papel `instituto_servidor` acessa o schema; `anon`/`authenticated` bloqueados; RLS com política só para o servidor.
- Testes de acesso no adaptador e espelhamento rodando com o papel restrito.

**Arquivos (em `site/`)**
- Novo: `supabase/migrations/20261204000000_acesso_servidor.sql`.
- Alterados: `scripts/test-pg-adapter.mjs` (papéis simulados e testes de acesso), `scripts/sqlite-harness.mjs` (espelho roda como `instituto_servidor`), `supabase/migrations/20261203000000_instituto_baseline.sql` (só o comentário do cabeçalho).

**Testes:** `npm test` 9 suítes PASS; `npm run test:pg` 3.547 comandos, 3.546 idênticos (diferença esperada de id aleatório).

**Pendências:** criar o projeto em São Paulo e aplicar as migrações (🔒); usuário de conexão; configurações do Auth.

## 03/12/2026 — Etapa 3.1: adaptador D1 → PostgreSQL
**Realizado**
- O SQL do servidor, escrito para SQLite, agora roda no PostgreSQL sem alterar as consultas: tradução em `worker/pg-dialect.js` e interface `env.DB` em `worker/d1-postgres.js` (DECISOES D-009).
- O schema atual do Supabase foi registrado como migração versionada (somente leitura). Também foi criada uma migração de funções de data compatíveis com o SQLite, **não aplicada no Supabase**.
- Os testes podem espelhar cada comando num PostgreSQL em memória (`npm run test:pg`).

**Arquivos (em `site/`)**
- Novos:
  - `worker/pg-dialect.js`
  - `worker/d1-postgres.js`
  - `scripts/sqlite-harness.mjs`
  - `scripts/test-pg-adapter.mjs`
  - `scripts/test-pg-shadow.mjs`
  - `supabase/migrations/20261203000000_instituto_baseline.sql`
  - `supabase/migrations/20261203000100_sqlite_compat.sql`
- Alterados:
  - `package.json`/`package-lock.json`: PGlite como dependência de desenvolvimento, script `test:pg` e o teste do adaptador no `npm test`;
  - os 8 `scripts/test-*.mjs`: só a linha de importação do `DatabaseSync`, que agora vem de `sqlite-harness.mjs`.

**Testes**
- `npm run test:pg`: 8 suítes OK, 3.546 de 3.547 comandos idênticos. A única diferença é um id aleatório gerado pelo banco.
- `scripts/test-pg-adapter.mjs`: PASS.

**Problemas encontrados e corrigidos no tradutor**
- `CAST(... AS TEXT)` recebia aspas indevidas.
- `ON CONFLICT ... DO UPDATE SET x=x+1` ficava ambíguo.
- `changes()`, `WHERE 1`, `UPDATE OR IGNORE` e `SELECT 1` precisavam de tradução.
- O conflito em `crm_servicos(nome)`: no Supabase a unicidade é sobre `lower(nome)`.

**Pendências**
- Adaptadores de arquivos e de login (Etapa 3.3).
- Decisões da Etapa 3.0.
- Backup de produção.
- Nada foi commitado.

## 03/12/2026 — Fase 2: decisão de migrar para o Supabase
- O usuário escolheu migrar. Feita inspeção somente leitura do Supabase (plano, região, colunas, gatilhos, permissões, avisos) e da conta Hostinger.
- Registrados a proposta de arquitetura (DECISOES D-008) e as etapas 3.0 a 3.6 (ROADMAP). Nenhuma alteração no Supabase, na Hostinger ou no código.

## 03/12/2026 — Fase 1: base local verificada
**Realizado**
- Instalados via winget o Node.js LTS 26.14.0 e o Python 3.12.10. O Git 2.56.1 já estava instalado.
- `site/` virou repositório Git (`git init` + `fetch` + `reset` para `origin/main`, sem alterar arquivos). `git status` limpo.
- Executados `npm ci`, build, `npm test` (8 suítes PASS) e `scripts/check.py` (27 páginas OK).
- Prévia local aberta e conferida (início no desktop e no celular, acolhimento no celular, painel).
- Adicionado `.claude/` em `site/.git/info/exclude`, um arquivo local que não é versionado.

**Arquivos do site modificados:** nenhum. O `dist/server/` gerado é ignorado pelo Git.

**Problemas:** `scripts/check.py` falha no Windows sem `PYTHONUTF8=1`; `npm run check` usa `python3`.

**Pendências:** backup de produção; decisão de infraestrutura.

## 03/12/2026 — Análise inicial e documentação
**Realizado**
- Localizado o repositório `joshuazinho40-prog/Instituto-Mais-Amor` (público) pela busca da API pública do GitHub. O plugin do GitHub falhou ao conectar (erro de autorização).
- Código do commit `67385a9` (branch `main`) baixado como ZIP e copiado para `site/` (212 arquivos). Nenhum arquivo existente da pasta foi alterado.
- Consultado (somente leitura) o schema `instituto` do Supabase: 40 tabelas, RLS ligado, vazias.
- Criados `docs/CONTEXTO.md`, `ARQUITETURA.md`, `REGRAS_DE_NEGOCIO.md`, `DECISOES.md`, `STATUS.md`, `ROADMAP.md`, `CHANGELOG.md`, `DESIGN_SYSTEM.md`, `BANCO_DE_DADOS.md`, `DEPLOY.md`.

**Arquivos modificados:** nenhum arquivo do site. Apenas criados `site/` (cópia) e `docs/`.

**Testes executados:** nenhum (Node.js não instalado).

**Pendências:** instalar Git/Node; transformar `site/` em clone Git; rodar testes; decidir infraestrutura.

## Histórico anterior (do repositório)
| Data | Commit | Descrição |
|---|---|---|
| 02/12/2026 | `67385a9` | Atualiza o código do Instituto Mais Amor para análise na Hostinger |
| 24/11/2026 | `02c5a4e` | docs: alinhar repositório ao site existente e à equipe de acolhimento |
| 24/11/2026 | `4704807`, `b374fe6`, `883e938` | docs 01, 02 e 03 |
| 23/11/2026 | `17ca947` | Initial commit |
