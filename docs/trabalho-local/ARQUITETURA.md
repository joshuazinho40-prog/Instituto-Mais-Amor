# Arquitetura tecnológica

> Última atualização: 03/12/2026. Situação **verificada** lendo o código do repositório `joshuazinho40-prog/Instituto-Mais-Amor` (commit `67385a9`, 02/12/2026), copiado para `site/`.

## Resumo em uma frase

O site é um **Cloudflare Worker** (JavaScript) hospedado no **ChatGPT Sites**, com banco **D1 (SQLite)** e arquivos no **R2**. Ele **não usa Supabase** hoje.

## Onde fica cada coisa

| Item | Local | Situação |
|---|---|---|
| Código-fonte | GitHub `joshuazinho40-prog/Instituto-Mais-Amor`, branch `main` (público) | Verificado |
| Cópia local | `site/` nesta pasta, repositório Git ligado a `origin/main` | Verificado |
| Site publicado | https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site | Verificado |
| Banco em produção | D1 vinculado como `DB` no ChatGPT Sites | Verificado no código; conteúdo não acessível daqui |
| Arquivos enviados | R2 vinculado como `BUCKET` | Verificado no código; conteúdo não acessível daqui |
| Supabase `Instituto-Mais-Amor` (ref `qeerdpsszbainchuxida`) | Schema `instituto` com 40 tabelas, RLS ligado, **todas vazias** | Verificado em 03/12/2026; **não usado pelo site** |
| Hostinger | Nenhum site publicado | Informado pela sessão anterior |

## Camadas

```
Navegador
  │  HTML/CSS/JS estáticos (site/dist/*.html, *.css, *.js)
  ▼
Worker (site/dist/server/index.js, gerado pelo build)
  │  rotas públicas: páginas, /api/projetos, formulários, /impacto
  │  rotas admin: /admin, /equipe, /api/admin/*  (exigem identidade)
  ├──► D1 (env.DB)      → tabelas definidas em site/drizzle/*.sql
  └──► R2 (env.BUCKET)  → capas, fotos de ações, anexos, vídeo
```

### Frontend (`site/dist/`)
- HTML estático escrito à mão, sem framework (sem React/Vue).
- Páginas públicas: `index`, `instituto`, `atuacao`, `projetos` (+ `projeto-1..8`), `como-ajudar`, `voluntariado`, `parcerias`, `acolhimento`, `atendimento`, `contato`, `impacto`, `inclusao`, `finalidades`, `midia`, `privacidade`, `acessibilidade`, `transparencia` (redireciona para o admin).
- Painel: `admin.html` + módulos `admin-center.js`, `crm-admin.js`, `operations-admin.js`, `intake-admin.js`, `projetos-site-admin.js`, `project-updates-admin.js`, `volunteers-admin.js`, `media-admin.js`, etc.
- Área da equipe: `equipe.html` + `equipe.js`.
- Fontes locais: **Outfit** (títulos) e **Plus Jakarta Sans** (texto).

### Backend (`site/worker/`)
| Arquivo | Responsabilidade |
|---|---|
| `index.js` | Entrada do Worker: autenticação, rotas, cabeçalhos de segurança, entrega das páginas |
| `admin-center.js` | Central de cadastros, fichas completas, anexos, auditoria |
| `crm.js` | CRM de acolhimento: pessoas, famílias, serviços, encaminhamentos, realizações, tarefas; cifra de CPF de voluntários |
| `intake.js` | Formulários públicos por perfil (versão `2026-11-25.1`) |
| `operations.js` | Acompanhamento, agenda, voluntários, profissionais |
| `public-projects.js` / `project-updates.js` | Catálogo público de projetos e relatos de ações com fotos |
| `impact-results.js` / `metrics.js` | Indicadores de impacto |
| `team-access.js` | Acesso individual da equipe (`/equipe`) |
| `site-media.js` | Vídeo de chamada (upload direto para o R2) |
| `settings.js` | Contatos e configurações públicas |
| `private-documents.js` | Estatuto e documentos internos |
| `mcp.js` | Capacidade MCP declarada em `.openai/hosting.json` |

### Build (`site/scripts/build-worker.mjs`)
Junta todos os módulos de `worker/` e **embute todos os arquivos de `dist/` em base64** dentro de um único `dist/server/index.js`. O e-mail do administrador é injetado no build pela variável `IMA_ADMIN_EMAIL`.

### Autenticação (verificado em `worker/index.js`)
- Não há login próprio. O **gateway do ChatGPT Sites** autentica e envia os cabeçalhos `oai-authenticated-user-id` e `oai-authenticated-user-email`.
- É administrador quem tiver o e-mail igual a `IMA_ADMIN_EMAIL`.
- Integrantes da equipe recebem acesso por e-mail na tabela `equipe_acessos` e só veem os pedidos atribuídos a eles.
- Requisições que alteram dados exigem mesma origem (`Origin`).
- **Consequência importante:** fora do ChatGPT Sites esses cabeçalhos não existem. Migrar exige um novo sistema de login (ex.: Supabase Auth).

### Segredos usados
| Variável | Uso | Onde fica |
|---|---|---|
| `IMA_ADMIN_EMAIL` | E-mail do administrador, no build | Ambiente de build (fora do Git) |
| `VOLUNTEER_CPF_KEY` | Chave AES-GCM para cifrar o CPF de voluntários | Segredo da hospedagem (fora do Git) |

## Testes e verificação disponíveis
- `npm test` roda as 8 suítes (`scripts/test-*.mjs`) com SQLite em memória e dados fictícios, mais o teste do adaptador PostgreSQL (`scripts/test-pg-adapter.mjs`).
- `npm run test:pg` roda as mesmas 8 suítes com **espelhamento em PostgreSQL** (Etapa 3.1):
  - cada comando executado no SQLite é repetido num Postgres em memória (PGlite), com o schema do Supabase, passando pelo adaptador;
  - as diferenças ficam em `site/output/pg-shadow/<suíte>.json`, pasta ignorada pelo Git;
  - quem faz isso é `scripts/sqlite-harness.mjs`; sem a variável `IMA_PG_SHADOW=1`, ele usa o SQLite normal, sem mudança.
- `npm run check` faz a verificação estrutural. Precisa de Python 3 e, no Windows, de `PYTHONUTF8=1`.

## Adaptador para o Supabase (Etapas 3.1 e 3.3, ainda não usado em produção)
- `worker/pg-dialect.js` traduz o SQL do SQLite para o PostgreSQL. Por exemplo: `?`→`$1`, `LIKE`→`ILIKE`, `INSERT OR IGNORE`, `strftime`, `json_object` e `changes()`.
- `worker/d1-postgres.js` imita o `env.DB` do Cloudflare D1 sobre qualquer conexão Postgres (`query` + `transaction`). O `batch()` vira uma transação: ou tudo é salvo, ou nada.
- Servidor Node.js para a Hostinger em `site/host/` (DECISOES D-012), que roda o mesmo `dist/server/index.js`:

```
Visitante ──https──> Hostinger (Node.js: host/server.mjs)
                       ├─ /entrar, /api/entrar/*  → login Supabase Auth (senha + MFA)
                       └─ resto → servidor original (worker/*), com:
                            env.DB     → PostgreSQL do Supabase (papel instituto_servidor)
                            env.BUCKET → Supabase Storage (bucket privado)
                            identidade → cabeçalhos oai-* recriados só com sessão aal2
```
- `npm start` inicia o servidor (depois de `npm run build`). As variáveis de ambiente estão em `host/server.mjs` e em DEPLOY.md.
- `scripts/test-node-host.mjs` (no `npm test`) testa o conjunto contra um Supabase **falso** local: formulário, identidade forjada, senha + MFA, renovação, saída, convite e arquivos.

## Ferramentas no computador (03/12/2026)
- Git 2.56.1, Node.js 26.14.0, npm 11.21.3, Python 3.12.10, winget.
- `site/` é um clone Git de `origin/main`. Testes executados e aprovados (ver STATUS).
