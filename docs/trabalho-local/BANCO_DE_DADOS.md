# Banco de dados

> Última atualização: 03/12/2026. Modelagem detalhada do CRM (formas normais, exemplos): `site/MODELAGEM-DADOS.md`.

## Bancos existentes

| Banco | Tecnologia | Uso | Situação |
|---|---|---|---|
| D1 `DB` | SQLite (Cloudflare) | **Produção atual** do site | Verificado no código; dados não acessíveis daqui |
| Supabase `instituto` | PostgreSQL | Preparado para migração | 40 tabelas, RLS ligado, **vazio**, não usado pelo código |

Migrações do D1: `site/drizzle/0000`–`0023` (dialeto SQLite). **Migrações já aplicadas nunca devem ser alteradas**; mudanças entram como nova migração.

Migrações do Supabase, em `site/supabase/migrations/` (Etapa 3.1):
- `20261203000000_instituto_baseline.sql`: registro do schema `instituto` como está hoje no Supabase, extraído em modo somente leitura. **Não reaplicar no projeto existente.**
- `20261203000100_sqlite_compat.sql`: funções `sqlite_date`, `sqlite_datetime`, `sqlite_strftime` e `sqlite_timestamp`, usadas pelo adaptador. **Ainda não aplicada no Supabase**; fica para a Etapa 3.2, com aprovação.
- Ambas são carregadas no PostgreSQL em memória (PGlite) pelos testes `npm run test:pg`.

## Tabelas por domínio (D1)

### Entrada e auditoria
- `cadastros` — formulários e registros de origem (tipo, perfil, nome, contato, região, canal/horário de retorno, `dados_formulario` JSON, `formulario_versao`, `privacidade_versao`, situação, notas, `triagem_aberta_em`). **Gatilho `cadastros_preservar_formulario` impede alterar os dados originais.**
- `auditoria` — quem (`ator` = id da conta), ação, registro, data.
- `limites` — controle de taxa (anti-spam).

### CRM de acolhimento
- `crm_pessoas`, `crm_pessoa_contatos`, `crm_cadastro_pessoas` (cadastro → pessoa, 1 por cadastro).
- `op_familias`, `crm_familia_membros` (papel: referencia/membro/cuidador).
- `op_apoios` (caso/pedido: etapa, responsável, próximo passo) + `crm_apoio_detalhes` (serviço, prioridade, prazo, versão).
- `crm_servicos` (tipo cesta/atendimento/outro; unidade cesta/peca/item/atendimento/atividade).
- `crm_unidades`, `crm_unidade_servicos`.
- `crm_encaminhamentos` (um ativo por apoio; canal e data de envio).
- `crm_realizacoes` (**entregas confirmadas**; status realizado/cancelado; vínculo único opcional com a agenda).
- `crm_tarefas`, `crm_movimentos` (linha do tempo).

### Equipe e voluntariado
- `op_profissionais`, `crm_profissional_servicos`, `crm_disponibilidades`.
- `equipe_acessos` (e-mail da conta, ativo, recebe triagem).
- `op_voluntarios` (etapa, área, conversa, primeira atividade), `voluntario_documentos` (**CPF cifrado com AES-GCM** + 4 últimos dígitos).

### Agenda
- `op_agenda` (atividades ligadas a cadastro/profissional), `op_agenda_voluntarios`, `op_calendario` (eventos gerais).

### Conteúdo público
- `projetos_publicos` (catálogo do site), `projetos_capas` (arquivos no R2), `projetos_gestao` (histórico interno).
- `acoes` (relatos, publicação), `acoes_fotos`.
- `impacto_publicacoes` (totais mensais/complementares), `impacto_parcerias` (com logo).
- `registros_operacionais` (atendimentos/cestas legados).
- `anexos` (documentos internos), `site_media` (vídeo), `site_configuracoes`, `configuracao_site`.

## Relacionamentos principais
```
crm_pessoas ─< crm_cadastro_pessoas >─ cadastros ─< op_apoios ─┬─ crm_apoio_detalhes ── crm_servicos
                                                               ├─< crm_encaminhamentos >── crm_unidades
                                                               ├─< crm_realizacoes (entregas)
                                                               ├─< crm_tarefas
                                                               └─< crm_movimentos
op_familias ─< crm_familia_membros >─ crm_pessoas
```

## Diferenças Supabase × D1
O schema `instituto` tem as mesmas 38 tabelas do D1 e mais `cadastro_opcoes` e `projeto_objetivos` (provavelmente para normalizar `intake-options.json` e o JSON `objetivos` de `projetos_publicos`; **não confirmado**). Antes de usá-lo é preciso: conferir tipos (SQLite TEXT → PostgreSQL timestamptz/uuid), portar o gatilho de imutabilidade, escrever as políticas RLS por papel e testar.

### Acesso no Supabase (migração `20261204000000_acesso_servidor.sql`, aplicada em 04/12/2026 no projeto `fkmqqsbnajvjslxnxbkq`, São Paulo)
| Papel | Acesso ao schema `instituto` |
|---|---|
| `anon`, `authenticated` (API pública) | nenhum ("permission denied") |
| `instituto_servidor` (Edge Function) | SELECT/INSERT/UPDATE/DELETE + funções; sem TRUNCATE/DDL |
| dono das tabelas (`postgres`) | migrações |

RLS ligado em todas as tabelas, com uma única política `servidor_acesso` para `instituto_servidor`.

## Dados sensíveis
- Pessoais: nome, contato, região (cadastros, crm_*).
- CPF de voluntários: cifrado; chave `VOLUNTEER_CPF_KEY` fora do banco.
- Proibido: diagnóstico, laudo, CID, documentos pessoais em texto livre.
- **Nunca usar dados reais em testes**; os testes usam SQLite em memória.
