# Situação atual do desenvolvimento

> Última atualização: 04/12/2026.

## Resumo
O site está **funcionando em produção no ChatGPT Sites**, com painel administrativo, CRM de acolhimento e banco D1. O código está no GitHub e agora tem uma cópia local em `site/`. A infraestrutura pretendida no `CLAUDE.md` (Supabase + Hostinger) **ainda não está em uso**.

## Verificado nesta sessão
- Repositório GitHub `joshuazinho40-prog/Instituto-Mais-Amor` (público), branch `main`, último commit `67385a9` de 02/12/2026.
- 212 arquivos copiados para `site/`.
- 24 migrações SQLite (`0000` a `0023`).
- Supabase: schema `instituto` com 40 tabelas, RLS ligado, 0 linhas.

## Fase 1 concluída (03/12/2026, tarde)
- Ferramentas: Git 2.56.1 (já existia), Node.js 26.14.0, npm 11.21.3, Python 3.12.10.
- `site/` virou um repositório Git ligado a `origin/main` (commit `67385a9`), com `git status` limpo: a cópia do ZIP era idêntica ao GitHub.
- `npm ci`: 0 vulnerabilidades. `npm run build`: Worker com 113 arquivos.
- `npm test`: **8 suítes, todas PASS** (dados fictícios em memória).
- `scripts/check.py`: **OK, 27 páginas** (links, âncoras, imagens, IDs). No Windows precisa de `PYTHONUTF8=1`.
- Prévia local (http://127.0.0.1:8765): início, acolhimento (celular 375 px) e painel `/admin` carregaram sem erros no console.

## Etapa 3.1 — adaptador do banco concluído (03/12/2026, noite)
- Criados `worker/pg-dialect.js` (tradução do SQL) e `worker/d1-postgres.js` (imita o `env.DB` sobre o PostgreSQL). **Nenhuma consulta do servidor foi alterada.**
- `npm run test:pg` repete as 8 suítes com espelhamento em PostgreSQL (PGlite, em memória, schema do Supabase):
  - **3.547 comandos comparados, 3.546 idênticos**;
  - a única diferença é o id aleatório gerado pelo próprio banco, esperada e sem efeito;
  - 46 consultas devolveram as linhas em ordem diferente, mas são consultas sem ordem completa definida e o código busca os registros por chave. Isso fica registrado como informativo.
- No `test-crm`, só os 2 primeiros bancos são espelhados; 3 bancos extras de cenários de concorrência ficam de fora. Cada PGlite ocupa centenas de MB e o teste esgotava a memória. Esses cenários testam a concorrência em JavaScript, não o SQL.
- Novo teste `scripts/test-pg-adapter.mjs`: tradução, `batch()` atômico, `changes()`, `UPDATE OR IGNORE` e mensagens de erro. **PASS.**
- **Supabase não foi tocado.** Nada foi publicado nem commitado.

## Etapa 3.0 decidida e migração de acesso escrita (04/12/2026)
- Decisões do usuário: Supabase em **São Paulo**, plano **Free agora / Pro antes dos dados reais**, login **e-mail + senha com MFA** (DECISOES D-010).
- Nova migração `site/supabase/migrations/20261204000000_acesso_servidor.sql`: papel `instituto_servidor`, `anon`/`authenticated` sem acesso, RLS com política só para o servidor, sem TRUNCATE/DDL. **Escrita e testada localmente; não aplicada.**
- `test-pg-adapter.mjs` ganhou testes de acesso: `anon` e `authenticated` recebem "permission denied"; com privilégio concedido por engano, o RLS devolve 0 linhas e recusa inserção; todas as tabelas têm RLS e a política. **PASS.**
- O espelhamento (`npm run test:pg`) agora executa os comandos **com o papel `instituto_servidor`**: 3.547 comandos, 3.546 idênticos (a mesma diferença esperada de id aleatório). Isso prova que os privilégios mínimos bastam para todo o código do servidor coberto pelos testes.
- `npm test`: 9 suítes **PASS**.
- **Supabase não foi tocado.** Nada foi publicado nem commitado.

## Projeto Supabase de São Paulo criado e configurado (04/12/2026)
- Projeto `Instituto-Mais-Amor-SP` (ref `fkmqqsbnajvjslxnxbkq`, sa-east-1, Free, US$ 0/mês), criado com autorização (DECISOES D-011).
- As 3 migrações foram aplicadas. Conferido no banco real:
  - 40 tabelas, todas com RLS e com a política `servidor_acesso`;
  - 3 gatilhos;
  - `anon`, `authenticated` e `service_role` sem acesso ao schema;
  - `instituto_servidor` com acesso e sem TRUNCATE;
  - `public.rls_auto_enable` não existe no projeto novo.
- **Advisors de segurança: nenhum aviso.**
- Teste no banco real com **dados fictícios, desfeito por ROLLBACK** (0 registros depois). Resultados como `instituto_servidor`:
  - inserção funciona e o gatilho de opções foi disparado;
  - alteração administrativa (`situacao`) é aceita;
  - alteração do nome enviado é recusada com `formulario_original_somente_leitura`;
  - TRUNCATE é recusado;
  - `sqlite_strftime` funciona.
- Ainda **sem** usuário de conexão do servidor (senha), sem Edge Function e sem configuração do Auth.

## Etapa 3.3 — servidor Node.js com login e arquivos do Supabase (04/12/2026, local)
- **Mudança de rota (D-012):** a Edge Function foi descartada porque o Supabase não serve HTML sem domínio pago. Você escolheu rodar o servidor inteiro como app **Node.js na Hostinger**.
- Criado `site/host/`:
  - conexão com o banco (`pg`), arquivos (Storage) e login com MFA;
  - servidor HTTP;
  - página `/entrar`.
- O código do servidor original (`worker/`) **não foi alterado**.
- `scripts/test-node-host.mjs`: **PASS**. Cobre formulário público gravando no PostgreSQL com papel restrito, cabeçalhos de identidade forjados descartados, `return_to` externo recusado, senha + MFA (aal1 não abre o painel), renovação de sessão, saída com revogação, recuperação e definição de senha, e Storage com intervalos de bytes.
- `npm test`: 10 suítes **PASS**. `npm run test:pg`: mesmos resultados de antes.
- Prévia visual de `/entrar` em 800 px e 375 px: ok, sem erros no console.
- Supabase (São Paulo): criado o bucket **privado** `instituto-arquivos` (50 MB por arquivo). Advisors seguem sem avisos.
- **Nada foi publicado.** A Hostinger não foi alterada.

## Etapa 3.4 — site provisório no ar (04/12/2026)
- Site provisório **no ar**: `https://willing-mistyrose-wolverine-33.hostingersite.com` (build `01a2420a…`).
- Configuração conferida em 04/12/2026:
  - ✅ usuário `instituto_api` criado (login, sem superusuário, sem BYPASSRLS, membro só de `instituto_servidor`, `search_path=instituto`);
  - ✅ 7 variáveis de ambiente no app (valores mascarados, conferidos só os nomes);
  - ✅ Auth: cadastro público desligado, senha mínima 12, TOTP ligado, Site URL e Redirect URL `/entrar`, 1 convite.
- Testes feitos de fora (sem login):
  - `/`, `/entrar` e `/api/entrar/estado` respondem 200;
  - rotas que leem o banco respondem (vazias: nenhum dado migrado), então a conexão com o Supabase funciona;
  - `/admin` redireciona e `/api/admin/*` responde 403 sem login;
  - `/package.json`, `/host/server.mjs`, `/worker/crm.js` e o `.zip` dão 404; `/.env` dá 403.
- ✅ Login completo (senha + MFA) verificado em 04/12/2026 com a conta do administrador.
- **Não verificado ainda:** envio de arquivos ao Storage; uso do painel com dados fictícios.
- **Pendente:** SMTP próprio. O padrão do Supabase manda cerca de 2 e-mails por hora e não permite editar os modelos, então o link à prova de pré-carregamento ainda não está ativo.
- Site URL do Auth alterado para `/entrar` (04/12/2026): convites e recuperação de senha caem na página de login.
- QR Code do MFA corrigido no código (04/12/2026); a publicação está sendo feita.

## Não verificado
- Revisão visual completa de todas as páginas e do fluxo de envio de formulário na prévia.
- Funcionamento visual do site **publicado**.
- Conteúdo real do banco D1 em produção (sem acesso por aqui).
- Políticas RLS do Supabase (só foi confirmado que estão ligadas).

## Problemas e riscos identificados
| # | Problema | Gravidade |
|---|---|---|
| 1 | **Sem backup** do D1 e do R2 (módulo removido). Dados reais de pessoas vulneráveis podem ser perdidos | Alta |
| 2 | **Dependência do ChatGPT Sites** para login: fora dele não há autenticação | Alta (para migração) |
| 3 | Repositório **público**: cuidado redobrado com qualquer dado, e-mail ou segredo enviado | Média |
| 4 | `config.js` e `config.json` divergem (e-mail e Instagram vazios em `config.js`) | Baixa |
| 5 | Paletas divergentes: `config.json` (#064BFF, rosa, laranja, roxo), doc 01 (#1469BD, #FFD447, #EA4E55, #173552) e `CLAUDE.md` (azul-marinho, branco quente, amarelo, vermelho, verde) | Média |
| 6 | Fontes divergentes: o código usa **Outfit + Plus Jakarta Sans**; o `CLAUDE.md` pede **Sora + Inter** | Média (pede decisão) |
| 7 | Build embute todos os arquivos (inclusive vídeo de 8 MB) em base64 no Worker, o que deixa o Worker grande | Baixa |
| 8 | Código JavaScript do Worker muito compactado (linhas longas), difícil de manter | Média |
| 9 | ~~Ferramentas ausentes~~ Resolvido em 03/12/2026 | — |
| 11 | `npm run check` chama `python3`, que no Windows não existe com esse nome; e o Python lê em cp1252 sem `PYTHONUTF8=1` | Baixa |
| 10 | WhatsApp, endereço e horário oficiais vazios | Baixa |

## Pendências
- 🔒 Backup do D1/R2 de produção (Fase 1, item 5): depende do acesso ao ChatGPT Sites.
- Decidir o caminho de infraestrutura (ver ROADMAP, Fase 2).
- Decidir fontes e paleta oficiais (ver DESIGN_SYSTEM).

## Próxima etapa recomendada (atualizada em 04/12/2026)
~~Criar o projeto em São Paulo e aplicar as migrações~~ ✅ feito em 04/12/2026.
**Etapa 3.3:** código pronto e testado localmente (04/12/2026). **Próximo:**
1. ✅ Plano Hostinger com Node.js confirmado pelo usuário (04/12/2026). Pacote de deploy criado e testado em pasta limpa (`scripts/package-hostinger.py`).
2. ✅ Usuário `instituto_api` e configuração do Auth feitos (04/12/2026).
3. ✅ Site provisório no ar e login com MFA funcionando (04/12/2026). **Próximo:** SMTP próprio; testar o painel e o envio de arquivos com dados fictícios.

- Criar o usuário de conexão do servidor. A senha é digitada por você no editor SQL do Supabase (DEPLOY.md).
- Configurar o Auth: MFA, proteção contra senhas vazadas e cadastro só por convite.
- Escrever a Edge Function que roda as rotas `/api/*` com os adaptadores.

### Recomendação anterior (03/12/2026, já resolvida)
A Etapa 3.1 (adaptador do banco) está concluída e testada localmente. Para seguir para a Etapa 3.2, que aplica as migrações no Supabase, o usuário precisa decidir:
- a região (recriar o projeto em São Paulo?);
- o plano (Free ou Pro);
- o método de login (ROADMAP, Etapa 3.0).

Sem essas decisões, o próximo passo possível sem custo é preparar o adaptador de arquivos (R2 → Storage), também testado localmente.

## Avisos do Supabase (03/12/2026, somente leitura)
- 40 tabelas com RLS e **sem políticas** (INFO: hoje nega tudo, o que é seguro, mas incompleto).
- Função `public.rls_auto_enable()` SECURITY DEFINER executável por `anon` e `authenticated` (WARN).
- Proteção contra senhas vazadas desligada (WARN).
