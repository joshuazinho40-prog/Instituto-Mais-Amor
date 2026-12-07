# Roadmap

> Última atualização: 04/12/2026. Itens marcados com 🔒 exigem aprovação do usuário antes de executar.

## Fase 1 — Base segura (sem mudar o site) — itens 1 a 4 concluídos em 03/12/2026
1. Instalar Git, Node.js 22.13+ e Python 3 no computador.
2. Substituir a cópia `site/` por um `git clone` do repositório (mesmo conteúdo, agora com histórico).
3. Rodar `npm ci`, `npm run build`, `npm test`, `npm run check` e registrar o resultado.
4. Rodar a prévia local (`npm run dev`, http://127.0.0.1:8765) e revisar o site no celular e no computador.
5. 🔒 Exportar um backup do D1 e do R2 de produção (procedimento depende do ChatGPT Sites).

## Fase 2 — Decisão de infraestrutura 🔒
Escolher um caminho (detalhes em DEPLOY.md):
- **A. Manter ChatGPT Sites** (D1/R2) e só evoluir funcionalidades. Mais simples; mantém dependência.
- **B. Migrar para Supabase + Hostinger** (meta do `CLAUDE.md`): Supabase para banco, login e arquivos; Hostinger para as páginas estáticas. Exige reescrever as rotas do Worker para usar Supabase (ou Edge Functions), criar login com Supabase Auth e escrever políticas RLS por papel.
- **C. Híbrido temporário:** site estático na Hostinger, painel ainda no ChatGPT Sites.

Recomendação: **B em etapas**, começando pelo módulo de acolhimento, porque o schema no Supabase já existe.

**Escolhido em 03/12/2026: B.** Arquitetura proposta em DECISOES D-008.

## Fase 3 — Migração (B), em etapas
**Etapa 3.0 — Decisões** ✅ decidida em 04/12/2026: São Paulo, Free→Pro antes dos dados reais, e-mail + senha com MFA (DECISOES D-010)
- Região: recriar o projeto em **São Paulo (sa-east-1)**? O projeto atual está nos EUA e ainda está vazio. Mudar agora custa quase nada; depois, exige migrar dados.
- Plano: o **Free pausa o projeto após 7 dias sem uso e não tem backups automáticos**. Para dados reais, recomenda-se o Pro (custo mensal; confira o valor atual em supabase.com/pricing).
- Login da equipe: e-mail + senha com MFA, ou link mágico por e-mail.

**Etapa 3.1 — Adaptador local (sem tocar no Supabase, sem custo)** ✅ parte do banco concluída em 03/12/2026
- ✅ Adaptador do banco: `worker/d1-postgres.js` + `worker/pg-dialect.js` (D-009). As consultas do servidor não precisaram ser alteradas.
- ✅ As 8 suítes rodam também contra Postgres em memória (PGlite) com `npm run test:pg`.
- ✅ Teste próprio do adaptador: `scripts/test-pg-adapter.mjs`, incluído no `npm test`.
- ⏳ Adaptadores de arquivos (`storage.js`) e identidade (`auth.js`): passam para a Etapa 3.3, junto com a Edge Function, porque dependem das APIs do Supabase.

**Etapa 3.2 — Banco Supabase 🔒**
- ✅ Migrações escritas e testadas localmente (04/12/2026): schema, compatibilidade SQLite e acesso só pelo papel `instituto_servidor` (`20261204000000_acesso_servidor.sql`), com correção do aviso `rls_auto_enable`.
- ✅ Projeto novo em São Paulo (Free) criado e 3 migrações aplicadas em 04/12/2026; advisors sem avisos (D-011).
- 🔒 Criar o usuário de conexão do servidor (senha fora do Git): passa para o início da Etapa 3.3.
- Proteção contra senhas vazadas: disponível só no plano Pro. Ligar junto com a troca de plano, antes dos dados reais. MFA: configuração do Auth, na Etapa 3.3.

**Etapa 3.3 — Servidor Node.js + Auth + Storage** (D-012: a Edge Function foi substituída por Node.js na Hostinger)
- ✅ Código e testes locais (04/12/2026): `site/host/`, `scripts/test-node-host.mjs`, bucket privado criado.
- ⏳ Usuário `instituto_api` (senha digitada por você) e configuração do Auth no painel do Supabase.
- 🔒 Confirmar Node.js no plano Hostinger (ou upgrade, se houver custo).

**Etapa 3.4 — Publicar o app Node.js na Hostinger 🔒** (domínio provisório, sem trocar o oficial; teste com dados fictícios)

**Etapa 3.5 — Migrar dados reais do D1/R2 🔒** (canal privado, com conferência de contagens)

**Etapa 3.6 — Trocar o domínio 🔒** e manter o ChatGPT Sites como reserva até a homologação.

## Fase 4 — Módulos novos
- Estoque e bazar social (entrada/saída de itens).
- Doações com prestação de contas.
- Notícias e artigos; Mais Amor Educa; Biblioteca digital.
- Papéis e permissões configuráveis.
- Backups automáticos e teste de recuperação.

## Fase 5 — Qualidade contínua
- Auditoria de acessibilidade (WCAG 2.2 AA).
- SEO e desempenho (tirar vídeo e imagens grandes do Worker).
- Revisão LGPD: aviso de privacidade, retenção e pedidos de exclusão.

## Próximos passos da migração (04/12/2026)
- Configurar SMTP próprio no Supabase Auth (e-mail do Instituto) e trocar os modelos "Reset password" e "Invite user" para `{{ .SiteURL }}?token_hash={{ .TokenHash }}&type=recovery` (convite: `type=invite`).
- Testar o painel e o envio de arquivos (Storage) no site provisório, com dados fictícios.
- Plano Pro e proteção contra senhas vazadas antes dos dados reais; depois, migração dos dados (3.5) e troca de domínio (3.6).
