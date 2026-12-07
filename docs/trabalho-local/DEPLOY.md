# Publicação (deploy)

> Última atualização: 03/12/2026. **Nenhuma publicação em produção sem autorização do usuário.**

## Como está publicado hoje
- Plataforma: **ChatGPT Sites** (Cloudflare Worker + D1 + R2).
- Endereço: https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site
- Fluxo descrito em `site/LEIA-ME.md`: o código vai para o repositório e depois é salvo e publicado pelo plugin Sites do ChatGPT.
- O e-mail do administrador entra no build pela variável `IMA_ADMIN_EMAIL`; a chave do CPF fica no segredo `VOLUNTEER_CPF_KEY`. Nenhum dos dois vai para o Git.

## Preparar o computador (uma vez)
```powershell
winget install --id Git.Git -e
```
```powershell
winget install --id OpenJS.NodeJS.LTS -e
```
```powershell
winget install --id Python.Python.3.12 -e
```
Feche e abra o terminal depois de instalar.

## `site/` como repositório Git (feito em 03/12/2026)
`site/` já está ligado a `origin/main`. Para atualizar com o GitHub:
```powershell
cd site; git pull
```

## Rodar localmente
```powershell
cd site; npm ci; npm run build; npm test
```
Verificação estrutural no Windows (o `npm run check` chama `python3`, que não existe no Windows):
```powershell
cd site; $env:PYTHONUTF8='1'; python scripts/check.py
```
Prévia local:
```powershell
cd site; npm run dev
```
A prévia abre em http://127.0.0.1:8765 com SQLite em memória e um administrador fictício. Não usa dados reais. Ela precisa do build em modo teste (`--test`), e o `npm run dev` já faz esse build.

## Checklist antes de publicar
1. `npm test` e `npm run check` passando.
2. Revisão visual em celular e computador.
3. Formulários testados na prévia.
4. Backup de D1/R2 feito.
5. Aprovação explícita do usuário.

## Caminho para Hostinger + Supabase (planejado)
Segundo `site/README.md`, copiar `dist/` para a Hostinger **não** ativa formulários nem painel: eles dependem do Worker. Para migrar é preciso:
1. Login próprio (ex.: Supabase Auth), rejeitando cabeçalhos de identidade enviados pelo visitante.
2. Reescrever as rotas do Worker para Supabase (cliente JS com RLS e/ou Edge Functions).
3. Mover arquivos do R2 para o Supabase Storage por canal privado.
4. Migrar registros do D1 por canal privado e conferir contagens.
5. Testar acesso de cada papel, formulários, histórico e páginas de projetos antes de mudar o domínio.

Isso é uma mudança estrutural e gera custos possíveis (plano Hostinger/Supabase). **Requer aprovação.**

### Servidor Node.js na Hostinger (D-012) — preparado, ainda não publicado
**Pré-requisito:** plano Hostinger com "Node.js Web App". **Confirmado pelo usuário em 04/12/2026.**

**Pacote:** `PYTHONUTF8=1 python scripts/package-hostinger.py` gera `output/hostinger/instituto-mais-amor-node.zip` (~15 MB, 177 arquivos).
- O pacote leva só o necessário para o app rodar.
- Ficam de fora: testes, documentação, migrações, `node_modules`, `private/` e `.env`.
- Testado em pasta limpa (04/12/2026):
  - `npm ci` e `npm run build` funcionam;
  - sem variáveis, o servidor se recusa a iniciar e lista o que falta;
  - com variáveis fictícias, serve `/entrar`.

**Ordem de publicação (URL provisória):**
1. ✅ Site criado em 04/12/2026: `https://willing-mistyrose-wolverine-33.hostingersite.com` (D-013).
2. Você cola as variáveis de ambiente no hPanel (tabela abaixo). Para testes com dados fictícios, `VOLUNTEER_CPF_KEY` pode ser uma chave nova, gerada no PowerShell:
   `$b=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)`
   Antes de migrar os dados reais, ela precisa ser trocada pela chave de produção.
3. ✅ (04/12/2026) Pacote enviado por TUS para `public_html/instituto-mais-amor-node.zip` (atenção: o `curl` precisa de `-H "Expect:"`, senão o arquivo chega com 0 byte). Build iniciado com:
   - Node 22;
   - script de build `build`;
   - arquivo de entrada `host/server.mjs`.
   Build `01a24182…` **concluído** em 04/12/2026:
   - `npm install` com 0 vulnerabilidades;
   - 113 arquivos compilados;
   - app reiniciado.

   Sem as variáveis, o app recusa iniciar e o site responde 503, como esperado.
   ✅ Variáveis cadastradas e novo build `01a2420a…` concluído em 04/12/2026: site no ar.
   **Cuidado:** `hosting_nodejs_replace-environment-variables` substitui a lista inteira. Liste logo antes de gravar e nunca grave enquanto o usuário edita no hPanel.
   **Endereço do banco:** `postgresql://instituto_api.fkmqqsbnajvjslxnxbkq:<senha>@aws-1-sa-east-1.pooler.supabase.com:5432/postgres` (pooler em modo sessão; o sufixo `.<ref>` no usuário é obrigatório). Testado: o pooler aceita o usuário próprio.
   **Site URL do Auth:** `SITE_ORIGIN/entrar`, para que convites e recuperação caiam na página de login.
   **Envio instável:** se o `curl` cair (erro 52/55), enviar em pedaços de 2 MB pelo TUS (PATCH com `Upload-Offset`, retomando pelo HEAD).
   **Importante:** `IMA_ADMIN_EMAIL` é lido no build. Depois de cadastrar as variáveis, é preciso **compilar de novo** (novo build com o mesmo pacote).
4. Exposição de arquivos, verificada em 04/12/2026 com o app parado:
   - todos os caminhos (`/package.json`, `/worker/crm.js`, `/host/server.mjs`, o `.zip` etc.) caem no app Node;
   - `public_html` contém só `.htaccess`, e o `.zip` enviado foi removido pela Hostinger.

   Repetir com o app no ar. Depois, testar com dados fictícios.

Comandos do app:
- build: `npm ci && npm run build`
- início: `npm start` (arquivo `host/server.mjs`)
- Node 22 ou superior.

Variáveis de ambiente, configuradas no painel da Hostinger e **nunca no Git**:

| Variável | O que é |
|---|---|
| `SITE_ORIGIN` | endereço público, ex.: `https://<domínio provisório>` |
| `DATABASE_URL` | conexão do usuário `instituto_api` pelo **pooler em modo sessão** (porta 5432), copiada do painel do Supabase (Connect) |
| `DATABASE_CA_FILE` | caminho do certificado raiz do Supabase (Database > Settings > SSL), para verificar o servidor do banco |
| `SUPABASE_URL` | `https://fkmqqsbnajvjslxnxbkq.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | chave publicável (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | chave secreta (`sb_secret_...`), usada só para o Storage |
| `VOLUNTEER_CPF_KEY` | a **mesma** chave usada hoje no ChatGPT Sites (sem ela, CPFs migrados não podem ser lidos) |
| `IMA_ADMIN_EMAIL` | e-mail do administrador, lido **no build** (`npm run build`) |

Configuração do Supabase Auth (painel, Authentication):
- desligar "Allow new users to sign up" (só convites);
- confirmar MFA TOTP ligado; senha mínima de 12 caracteres no provedor Email;
- proteção contra senhas vazadas: **só no plano Pro** (documentação do Supabase, Password security). Ligar na troca para o Pro, antes dos dados reais. Enquanto isso, o servidor já exige no mínimo 12 caracteres;
- Site URL e Redirect URLs: ambos `SITE_ORIGIN/entrar`;
- convidar a equipe em Authentication > Users > Invite. O link leva a `/entrar`, onde a pessoa cria a senha e depois o código MFA.

### Banco no projeto novo (São Paulo): passos 1, 2 e 4 executados em 04/12/2026 (ref `fkmqqsbnajvjslxnxbkq`)
1. Criar o projeto em **sa-east-1**, plano Free (D-010). Guardar a senha do banco num gerenciador de senhas, nunca no Git.
2. Aplicar, em ordem, as migrações de `site/supabase/migrations/`:
   `20261203000000_instituto_baseline.sql`, `20261203000100_sqlite_compat.sql`, `20261204000000_acesso_servidor.sql`.
3. Criar o usuário de conexão do servidor **no editor SQL do Supabase, digitando a senha ali** (não em arquivos):
   `CREATE ROLE instituto_api LOGIN PASSWORD '<senha forte>'; GRANT instituto_servidor TO instituto_api; ALTER ROLE instituto_api SET search_path = instituto;`
   A senha vai depois para os segredos da Edge Function (Etapa 3.3). **Não verificado:** se o pooler (Supavisor) aceita esse usuário próprio; testar na Etapa 3.3.
4. Rodar os advisors de segurança e confirmar: nenhuma tabela exposta, `rls_auto_enable` sem execução pela API.
5. No painel Auth (Etapa 3.3): ligar MFA (TOTP), proteção contra senhas vazadas e desligar cadastro público (só convites).
6. Antes de migrar dados reais: trocar para o plano **Pro**.
