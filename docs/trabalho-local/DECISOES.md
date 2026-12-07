# Decisões técnicas

Cada decisão registra data, contexto, escolha e justificativa. Decisões herdadas do repositório estão marcadas como **(herdada)**.

---

## D-001 (herdada) — Evoluir o site existente, não criar outro
- **Fonte:** `site/docs/01-integracao-site-existente.md`.
- **Decisão:** alterações sempre sobre o projeto original; sem templates genéricos nem site paralelo.

## D-002 (herdada) — Worker + D1 + R2 no ChatGPT Sites
- **Fonte:** `site/LEIA-ME.md`, `.openai/hosting.json`.
- **Decisão:** o site atual roda como Cloudflare Worker com D1 (`DB`) e R2 (`BUCKET`).
- **Consequência:** o login depende de cabeçalhos do gateway do ChatGPT Sites.

## D-003 (herdada) — Formulário original imutável
- **Fonte:** migração `0017_triagem_simples.sql`.
- **Decisão:** gatilho no banco impede alterar campos enviados pelo solicitante.

## D-004 (herdada) — Backup próprio removido
- **Fonte:** `site/LEIA-ME.md`.
- **Decisão:** a pedido do usuário, não há módulo de backup/restauração. **Risco aberto** (ver STATUS).

---

## D-005 — Código copiado para `site/`, sem sobrescrever a pasta
- **Data:** 03/12/2026.
- **Contexto:** o Git não está instalado; a pasta já tinha documentos e imagens.
- **Decisão:** baixar o ZIP do commit `67385a9` da branch `main` pela API pública do GitHub e copiar para a subpasta `site/`.
- **Justificativa:** não mexer nos arquivos existentes. O plugin do GitHub falhou ao conectar (erro de autorização), e o repositório é público, então a API pública bastou.
- **Atualização (03/12/2026):** como a pasta estava em uso e não podia ser renomeada, `site/` virou repositório com `git init` + `git fetch` + `git reset origin/main`. Esse caminho não altera arquivos, e o `git status` ficou limpo, o que confirma que a cópia era idêntica ao GitHub.

## D-006 — Documentação permanente em `docs/` na raiz
- **Data:** 03/12/2026.
- **Decisão:** os documentos pedidos no `CLAUDE.md` ficam em `docs/` na raiz, ao lado do `CLAUDE.md`. Os documentos originais do repositório (`site/docs/01..03`, `site/README.md`, etc.) foram mantidos intactos.
- **Próximo passo sugerido:** quando o Git estiver instalado, decidir se `CLAUDE.md` e `docs/` passam a ficar dentro do repositório para serem versionados. **Requer aprovação**, porque o repositório é público.

## D-007 — Supabase ainda não está ligado ao site
- **Data:** 03/12/2026.
- **Constatação:** o schema `instituto` no Supabase reproduz as tabelas do D1 (38 tabelas + `cadastro_opcoes` e `projeto_objetivos`), com RLS, mas está vazio e nenhum código o usa.
- **Decisão:** **nenhuma** até o usuário escolher o caminho de migração (ver ROADMAP, Fase 2). Trocar D1 por Supabase é uma mudança estrutural relevante e exige aprovação.
- **Atualização (03/12/2026):** o usuário escolheu **migrar para o Supabase**. Ver D-008.

## D-008 — Arquitetura da migração (SUBSTITUÍDA em parte pela D-012: Edge Function → Node.js na Hostinger)
- **Data:** 03/12/2026.
- **Constatações (verificadas e somente leitura):**
  - Supabase: plano **Free**, região **us-west-2 (EUA)**, Postgres 17, nenhuma migração registrada, nenhuma Edge Function, 1 usuário no Auth, bucket `instituto-arquivos`.
  - O schema `instituto` espelha o SQLite literalmente (datas em `text`, booleanos `integer`), já tem o gatilho `preservar_formulario` e funções de compatibilidade (`json_valid`, `json_tree`).
  - O schema **não é acessível pela API**: `anon`, `authenticated` e `service_role` não têm `USAGE`. RLS está ligado sem políticas, o que nega tudo.
  - Hostinger: um plano `hostinger_unlimited_v6` ativo, sem sites. Não confirmado se ele roda Node.js (a Hostinger anuncia Node.js nos planos Business/Cloud).
  - O servidor usa poucas construções específicas do SQLite: `INSERT OR IGNORE` (4), `strftime` (2), `json_group_array` (1), `json_object` (1), `lower(hex(randomblob))` (1), `COLLATE NOCASE` (5), além dos marcadores `?` e de `batch` (transação).
- **Proposta:** **reaproveitar o código do servidor já testado** em vez de reescrever o site:
  1. Páginas estáticas (`dist/`) na **Hostinger**, o que funciona em qualquer plano.
  2. As rotas `/api/*` rodando numa **Supabase Edge Function**, que usa a mesma interface `fetch(request, env)` do Worker, com três adaptadores:
     - `env.DB` → Postgres (traduz `?`→`$n`, `batch`→transação);
     - `env.BUCKET` → Supabase Storage;
     - identidade → **Supabase Auth** (JWT verificado no servidor), substituindo os cabeçalhos `oai-*`.
  3. RLS: o navegador nunca acessa as tabelas direto. Só a função do servidor acessa, e as permissões e regras continuam no código já testado. As tabelas ficam com RLS "negar tudo" para `anon`/`authenticated`, como defesa extra.
- **Por quê:** as 8 suítes de testes continuam valendo, e regras críticas (formulário imutável, entregas confirmadas, contagem distinta) não são reescritas do zero.
- **Alternativa descartada por ora:** reescrever o frontend com `supabase-js` e RLS por tabela. Exigiria refazer ~250 consultas e as regras em SQL, com alto risco de quebrar regras de negócio.

## D-009 — Adaptador D1 → PostgreSQL por tradução de SQL (Etapa 3.1, 03/12/2026)
- **Contexto:** o código do servidor escreve SQL no dialeto do SQLite, como `?`, `INSERT OR IGNORE`, `strftime`, `changes()`, `WHERE 1` e `LIKE` sem distinção de maiúsculas.
- **Decisão:** em vez de reescrever as ~250 consultas, criamos duas peças pequenas e testadas:
  - `worker/pg-dialect.js` traduz o SQL;
  - `worker/d1-postgres.js` oferece a mesma interface do `env.DB` (`prepare/bind/first/all/run/raw/batch`).
- **Detalhes:**
  - Os erros do Postgres viram as mesmas mensagens do SQLite, por exemplo `UNIQUE constraint failed`, porque `crm.js` responde 409 com base nesse texto.
  - Funções de data do SQLite foram recriadas na migração `20261203000100_sqlite_compat.sql`. **Ela ainda não foi aplicada no Supabase.**
- **Como validar:** com `IMA_PG_SHADOW=1`, cada comando das 8 suítes roda também num PostgreSQL em memória (PGlite) com o schema real. Os resultados são comparados (`npm run test:pg`).
- **Diferenças aceitas:**
  - Ordem de linhas quando a consulta não define ordem completa. Nenhum banco a garante, e o código procura os registros por chave.
  - Ids aleatórios gerados pelo próprio banco.
- **Ainda não feito:** os adaptadores de arquivos (`env.BUCKET` → Storage) e de identidade (Supabase Auth). Ficam para a Etapa 3.3.
## D-010 — Decisões da Etapa 3.0 e modelo de acesso ao banco (04/12/2026)
- **Decidido pelo usuário em 04/12/2026:**
  - **Região:** recriar o projeto Supabase em **São Paulo (sa-east-1)**. O projeto atual (EUA, vazio) deixará de ser usado. Apagá-lo é operação destrutiva e só será feita com nova autorização.
  - **Plano:** **Free** durante o desenvolvimento; trocar para **Pro antes de migrar dados reais** (backups diários e sem pausa por inatividade).
  - **Login da equipe:** **e-mail + senha com MFA** (aplicativo autenticador) no Supabase Auth.
- **Modelo de acesso (migração `20261204000000_acesso_servidor.sql`):**
  - Papel `instituto_servidor` (NOLOGIN): só `SELECT/INSERT/UPDATE/DELETE` nas tabelas, uso das sequências e execução das funções do schema `instituto`. **Sem TRUNCATE e sem criar/alterar tabelas**: estrutura muda só por migração.
  - `PUBLIC`, `anon` e `authenticated` não têm nenhum privilégio no schema. O navegador nunca lê as tabelas.
  - RLS ligado em todas as tabelas com uma única política (`servidor_acesso`) para `instituto_servidor`. Se alguém conceder privilégios por engano a outro papel, o RLS continua devolvendo 0 linhas.
  - O usuário de conexão com senha é criado **fora do Git** e recebe o papel (DEPLOY.md). Nenhuma senha em arquivos.
  - `public.rls_auto_enable()`, se existir no projeto novo, perde a execução pela API (aviso do Supabase).
- **Por quê:** menor privilégio. Mesmo que a senha do servidor vaze, ela não permite apagar tabelas inteiras nem mudar a estrutura; e a chave pública (`anon`) do site não dá acesso a nenhum dado pessoal.
- **Ainda não feito:** proteção contra senhas vazadas e MFA são configurações do painel do Supabase Auth (não SQL). Ficam para a Etapa 3.3.

## D-011 — Projeto Supabase de São Paulo criado (04/12/2026)
- **Autorizado pelo usuário em 04/12/2026** ("Sim, pode criar").
- Projeto `Instituto-Mais-Amor-SP`, ref **`fkmqqsbnajvjslxnxbkq`**, região **sa-east-1**, Postgres 17, plano Free (custo informado pelo Supabase: US$ 0/mês), organização `Instituto_Mais_Amor`.
- Migrações aplicadas. O Supabase registra cada uma com o horário da aplicação, diferente do nome do arquivo local:
  | Arquivo local | Versão remota |
  |---|---|
  | `20261203000000_instituto_baseline.sql` | `20261204114941` |
  | `20261203000100_sqlite_compat.sql` | `20261204114955` |
  | `20261204000000_acesso_servidor.sql` | `20261204115015` |
  | `20261204010000_storage_bucket.sql` | `20261204122300` |
  Se um dia usarmos `supabase db push`, será preciso alinhar esses números (`supabase migration repair`) para ele não tentar reaplicar.
- O projeto antigo (`qeerdpsszbainchuxida`, EUA) **continua existindo, sem uso**. O Free permite 2 projetos ativos. Pausar ou apagar o antigo depende de nova autorização.

## D-012 — Servidor Node.js na Hostinger no lugar da Edge Function (04/12/2026)
- **Constatação (documentação oficial do Supabase, Edge Functions > Limits):** respostas `text/html` são convertidas em `text/plain`, a menos que o projeto tenha domínio personalizado (adicional pago). O nosso servidor gera páginas HTML (projetos, relatórios, `/admin`) e confere se formulário e API estão na **mesma origem** do site. A proposta D-008 (Edge Function) não funcionaria sem custo extra e sem reescrever páginas.
- **Escolhido pelo usuário em 04/12/2026:** o servidor inteiro (páginas + API) roda como **aplicação Node.js na Hostinger**, no mesmo domínio, usando banco, login e arquivos do Supabase.
- **Implementado (local, testado), em `site/host/`:**
  - `pg-executor.mjs`: driver `pg` → adaptador `worker/d1-postgres.js` (D-009). Conecta com o usuário do servidor (papel `instituto_servidor`).
  - `supabase-storage.mjs`: interface do R2 (`put/get/head/delete`, com intervalo de bytes) sobre o Storage. Bucket **privado** `instituto-arquivos`: tudo passa pelo servidor, que já decide o que é público.
  - `supabase-auth.mjs`: Supabase Auth com e-mail + senha + **MFA TOTP obrigatório**. Os cabeçalhos de identidade herdados do ChatGPT Sites (`oai-authenticated-user-*`) são **apagados de toda requisição** e só recriados para sessão válida com nível `aal2`. Tokens em cookies HttpOnly + SameSite=Lax (+ Secure em https).
  - `app.mjs` + `server.mjs`: servidor HTTP; usa a origem oficial `SITE_ORIGIN` (não o cabeçalho Host); descarta `oai-*` e `CF-Connecting-IP` enviados pelo visitante; IP do limite de envios = último endereço do `X-Forwarded-For`.
  - `pages/entrar.*`: tela de entrada (senha, recuperação, definição de senha por convite, cadastro e verificação do MFA), no visual do painel, com CSP própria.
  - As rotas antigas `/signin-with-chatgpt` e `/signout-with-chatgpt` continuam existindo e passam a levar a `/entrar` e à saída. **Nenhum arquivo de `worker/` foi alterado.**
- **Por quê:** reaproveita 100% do servidor já testado; mesma origem (formulários, cookies, CSP continuam válidos); sem limite de 20 MB da Edge Function.
- **Decisões menores:**
  - senha mínima de 12 caracteres;
  - "Esqueci minha senha" sempre dá a mesma resposta, para não revelar quais e-mails existem;
  - o validador de token consulta o próprio Supabase (`/auth/v1/user`), com cache de 60 s, e as etapas do MFA ignoram o cache;
  - dependência nova `pg` (driver oficial de PostgreSQL para Node), 0 vulnerabilidades no `npm install`.
- **Limitação conhecida:** no plano Free do Supabase cada arquivo tem no máximo **50 MB**. O código aceita vídeo da chamada de até 100 MB, então vídeos maiores serão recusados até a troca de plano.
- **Não verificado:**
  - se o plano Hostinger atual (`hostinger_unlimited_v6`) roda Node.js;
  - os endpoints reais do Storage e do Auth, que foram testados só contra um Supabase falso local;
  - o driver `pg` contra o pooler real.

## D-013 — Site provisório criado na Hostinger (04/12/2026)
- **Autorizado pelo usuário em 04/12/2026** ("Sim, pode criar").
- Site `willing-mistyrose-wolverine-33.hostingersite.com` (subdomínio gratuito da Hostinger), conta `u248859853`, pedido `1010476875` (plano `hostinger_unlimited_v6`). Vazio no momento da criação.
- É só para **testes com dados fictícios**. O domínio oficial e o site no ChatGPT Sites não foram alterados.
- As variáveis secretas são coladas pelo usuário no hPanel. O assistente não digita senhas nem chaves secretas.
