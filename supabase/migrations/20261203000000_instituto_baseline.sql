-- Baseline do schema `instituto` do Supabase (projeto qeerdpsszbainchuxida).
-- Extraído em 03/12/2026, somente leitura, a partir do catálogo do Postgres 17.
-- Representa o estado que existia no projeto antigo (EUA), criado sem histórico de migrações.
-- Uso: base dos testes locais em Postgres (PGlite) e primeira migração do projeto NOVO em
-- São Paulo (decisão de 04/12/2026, DECISOES D-010). Aplicada lá em 04/12/2026 como versão
-- remota 20261204114941. Não reaplicar no projeto antigo.
-- Equivale às migrações SQLite drizzle/0000–0023, acrescidas de cadastro_opcoes,
-- projeto_objetivos e dos gatilhos que as sincronizam.

CREATE SCHEMA IF NOT EXISTS instituto;

-- ---------------------------------------------------------------- funções
CREATE OR REPLACE FUNCTION instituto.json_tree(value text)
 RETURNS TABLE(atom text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT element #>> '{}' FROM jsonb_path_query(value::jsonb, 'strict $.**') AS element WHERE jsonb_typeof(element) NOT IN ('object','array','null'); $function$;

CREATE OR REPLACE FUNCTION instituto.json_valid(value text)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$ BEGIN PERFORM value::jsonb; RETURN value IS NOT NULL; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END; $function$;

CREATE OR REPLACE FUNCTION instituto.preservar_formulario()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$ BEGIN IF  (OLD.formulario_versao<>'' OR OLD.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11'))
 AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.tipo IS DISTINCT FROM OLD.tipo OR NEW.nome IS DISTINCT FROM OLD.nome
 OR NEW.contato IS DISTINCT FROM OLD.contato OR NEW.organizacao IS DISTINCT FROM OLD.organizacao
 OR NEW.mensagem IS DISTINCT FROM OLD.mensagem OR NEW.perfil IS DISTINCT FROM OLD.perfil OR NEW.regiao IS DISTINCT FROM OLD.regiao
 OR NEW.canal_retorno IS DISTINCT FROM OLD.canal_retorno OR NEW.horario_retorno IS DISTINCT FROM OLD.horario_retorno
 OR NEW.formulario_versao IS DISTINCT FROM OLD.formulario_versao OR NEW.dados_formulario IS DISTINCT FROM OLD.dados_formulario
 OR NEW.criado_em IS DISTINCT FROM OLD.criado_em OR NEW.privacidade_versao IS DISTINCT FROM OLD.privacidade_versao)
 THEN RAISE EXCEPTION 'formulario_original_somente_leitura'; END IF; RETURN NEW; END; $function$;

CREATE OR REPLACE FUNCTION instituto.sincronizar_objetivos_projeto()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
  DECLARE objetivos jsonb;
  BEGIN
    DELETE FROM instituto.projeto_objetivos WHERE projeto_id = NEW.id;
    IF NOT instituto.json_valid(NEW.objetivos) THEN RETURN NEW; END IF;
    objetivos := NEW.objetivos::jsonb;
    IF jsonb_typeof(objetivos) <> 'array' THEN RETURN NEW; END IF;

    INSERT INTO instituto.projeto_objetivos (projeto_id, posicao, texto)
    SELECT NEW.id, posicao, valor #>> '{}'
    FROM jsonb_array_elements(objetivos) WITH ORDINALITY AS item(valor, posicao)
    WHERE jsonb_typeof(valor) = 'string';
    RETURN NEW;
  END;
  $function$;

CREATE OR REPLACE FUNCTION instituto.sincronizar_opcoes_cadastro()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
  DECLARE respostas jsonb;
  BEGIN
    DELETE FROM instituto.cadastro_opcoes WHERE cadastro_id = NEW.id;
    IF NOT instituto.json_valid(NEW.dados_formulario) THEN RETURN NEW; END IF;
    respostas := NEW.dados_formulario::jsonb;
    IF jsonb_typeof(respostas) <> 'object' THEN RETURN NEW; END IF;

    INSERT INTO instituto.cadastro_opcoes (cadastro_id, campo, codigo)
    SELECT DISTINCT NEW.id, campo, valor #>> '{}'
    FROM jsonb_each(respostas) AS resposta(campo, conteudo)
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE jsonb_typeof(conteudo)
        WHEN 'array' THEN conteudo
        WHEN 'string' THEN jsonb_build_array(conteudo)
        ELSE '[]'::jsonb
      END
    ) AS opcao(valor)
    WHERE campo IN ('areas_interesse','forma_participacao','dias_disponiveis','turnos_disponiveis',
      'frequencia_voluntariado','formas_ajuda','frequencia_ajuda','entrega',
      'destinatario','apoio_principal','tipo_parceria','assunto')
      AND jsonb_typeof(valor) = 'string' AND valor #>> '{}' <> '';
    RETURN NEW;
  END;
  $function$;

-- ---------------------------------------------------------------- tabelas
CREATE TABLE instituto.acoes (
  id text NOT NULL,
  titulo text NOT NULL,
  resumo text NOT NULL,
  conteudo text NOT NULL,
  data_realizacao text NOT NULL,
  publicada integer DEFAULT 0 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  projeto_publico_id text,
  versao integer DEFAULT 1 NOT NULL,
  fotos_autorizadas integer DEFAULT 0 NOT NULL,
  publicado_em text,
  CONSTRAINT acoes_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.acoes_fotos (
  acao_id text NOT NULL,
  caminho text NOT NULL,
  descricao text DEFAULT ''::text NOT NULL,
  legenda text DEFAULT ''::text NOT NULL,
  ordem integer DEFAULT 0 NOT NULL,
  CONSTRAINT acoes_fotos_pkey PRIMARY KEY (acao_id, caminho)
);

CREATE TABLE instituto.anexos (
  id text NOT NULL,
  titulo text NOT NULL,
  descricao text DEFAULT ''::text NOT NULL,
  nome text NOT NULL,
  mime text NOT NULL,
  tamanho integer NOT NULL,
  chave text NOT NULL,
  publico integer DEFAULT 0 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT anexos_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.auditoria (
  id text NOT NULL,
  ator text NOT NULL,
  acao text NOT NULL,
  registro_id text NOT NULL,
  criado_em text NOT NULL,
  CONSTRAINT auditoria_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.cadastro_opcoes (
  cadastro_id text NOT NULL,
  campo text NOT NULL,
  codigo text NOT NULL,
  CONSTRAINT cadastro_opcoes_pkey PRIMARY KEY (cadastro_id, campo, codigo),
  CONSTRAINT cadastro_opcoes_codigo_check CHECK ((codigo <> ''::text))
);

CREATE TABLE instituto.cadastros (
  id text NOT NULL,
  tipo text NOT NULL,
  nome text NOT NULL,
  contato text NOT NULL,
  organizacao text DEFAULT ''::text NOT NULL,
  mensagem text DEFAULT ''::text NOT NULL,
  situacao text DEFAULT 'novo'::text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  privacidade_versao text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  perfil text DEFAULT ''::text NOT NULL,
  regiao text DEFAULT ''::text NOT NULL,
  canal_retorno text DEFAULT ''::text NOT NULL,
  horario_retorno text DEFAULT ''::text NOT NULL,
  formulario_versao text DEFAULT ''::text NOT NULL,
  dados_formulario text DEFAULT '{}'::text NOT NULL,
  triagem_aberta_em text,
  CONSTRAINT cadastros_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.configuracao_site (
  id text NOT NULL,
  dados text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT configuracao_site_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.crm_apoio_detalhes (
  apoio_id text NOT NULL,
  servico_id text NOT NULL,
  prioridade text DEFAULT 'normal'::text NOT NULL,
  prazo text,
  versao text DEFAULT ''::text NOT NULL,
  CONSTRAINT crm_apoio_detalhes_pkey PRIMARY KEY (apoio_id),
  CONSTRAINT crm_apoio_detalhes_prioridade_check CHECK ((prioridade = ANY (ARRAY['baixa'::text, 'normal'::text, 'alta'::text, 'urgente'::text])))
);

CREATE TABLE instituto.crm_cadastro_pessoas (
  cadastro_id text NOT NULL,
  pessoa_id text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_cadastro_pessoas_pkey PRIMARY KEY (cadastro_id)
);

CREATE TABLE instituto.crm_disponibilidades (
  id text NOT NULL,
  profissional_id text NOT NULL,
  dia_semana integer NOT NULL,
  inicio_minuto integer NOT NULL,
  fim_minuto integer NOT NULL,
  capacidade integer NOT NULL,
  ativo integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_disponibilidades_profissional_id_dia_semana_inicio_minu_key UNIQUE (profissional_id, dia_semana, inicio_minuto, fim_minuto),
  CONSTRAINT crm_disponibilidades_pkey PRIMARY KEY (id),
  CONSTRAINT crm_disponibilidades_ativo_check CHECK ((ativo = ANY (ARRAY[0, 1]))),
  CONSTRAINT crm_disponibilidades_capacidade_check CHECK (((capacidade >= 1) AND (capacidade <= 100))),
  CONSTRAINT crm_disponibilidades_check CHECK ((((fim_minuto >= 1) AND (fim_minuto <= 1440)) AND (fim_minuto > inicio_minuto))),
  CONSTRAINT crm_disponibilidades_dia_semana_check CHECK (((dia_semana >= 0) AND (dia_semana <= 6))),
  CONSTRAINT crm_disponibilidades_inicio_minuto_check CHECK (((inicio_minuto >= 0) AND (inicio_minuto <= 1439)))
);

CREATE TABLE instituto.crm_encaminhamentos (
  id text NOT NULL,
  apoio_id text NOT NULL,
  unidade_id text NOT NULL,
  profissional_id text,
  status text NOT NULL,
  retorno_previsto text,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  canal_envio text DEFAULT ''::text NOT NULL,
  data_envio text,
  CONSTRAINT crm_encaminhamentos_pkey PRIMARY KEY (id),
  CONSTRAINT crm_encaminhamentos_canal_envio_check CHECK ((canal_envio = ANY (ARRAY[''::text, 'interno'::text, 'whatsapp'::text, 'telefone'::text, 'email'::text, 'presencial'::text, 'outro'::text]))),
  CONSTRAINT crm_encaminhamentos_status_check CHECK ((status = ANY (ARRAY['aguardando'::text, 'aceito'::text, 'recusado'::text, 'concluido'::text, 'cancelado'::text])))
);

CREATE TABLE instituto.crm_familia_membros (
  familia_id text NOT NULL,
  pessoa_id text NOT NULL,
  papel text NOT NULL,
  CONSTRAINT crm_familia_membros_pkey PRIMARY KEY (familia_id, pessoa_id),
  CONSTRAINT crm_familia_membros_papel_check CHECK ((papel = ANY (ARRAY['referencia'::text, 'membro'::text, 'cuidador'::text])))
);

CREATE TABLE instituto.crm_movimentos (
  id text NOT NULL,
  apoio_id text NOT NULL,
  tipo text NOT NULL,
  texto text NOT NULL,
  ator text NOT NULL,
  criado_em text NOT NULL,
  CONSTRAINT crm_movimentos_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.crm_pessoa_contatos (
  pessoa_id text NOT NULL,
  tipo text NOT NULL,
  valor text NOT NULL,
  CONSTRAINT crm_pessoa_contatos_pkey PRIMARY KEY (pessoa_id, tipo, valor),
  CONSTRAINT crm_pessoa_contatos_tipo_check CHECK ((tipo = ANY (ARRAY['email'::text, 'telefone'::text])))
);

CREATE TABLE instituto.crm_pessoas (
  id text NOT NULL,
  nome text NOT NULL,
  ativo integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_pessoas_pkey PRIMARY KEY (id),
  CONSTRAINT crm_pessoas_ativo_check CHECK ((ativo = ANY (ARRAY[0, 1]))),
  CONSTRAINT crm_pessoas_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 2) AND (length(TRIM(BOTH FROM nome)) <= 120)))
);

CREATE TABLE instituto.crm_profissional_servicos (
  profissional_id text NOT NULL,
  servico_id text NOT NULL,
  CONSTRAINT crm_profissional_servicos_pkey PRIMARY KEY (profissional_id, servico_id)
);

CREATE TABLE instituto.crm_realizacoes (
  id text NOT NULL,
  apoio_id text NOT NULL,
  servico_id text NOT NULL,
  familia_id text,
  profissional_id text,
  unidade_id text,
  agenda_id text,
  data_ocorrencia text NOT NULL,
  quantidade integer NOT NULL,
  status text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_realizacoes_agenda_id_key UNIQUE (agenda_id),
  CONSTRAINT crm_realizacoes_pkey PRIMARY KEY (id),
  CONSTRAINT crm_realizacoes_quantidade_check CHECK (((quantidade >= 1) AND (quantidade <= 100000))),
  CONSTRAINT crm_realizacoes_status_check CHECK ((status = ANY (ARRAY['realizado'::text, 'cancelado'::text])))
);

CREATE TABLE instituto.crm_servicos (
  id text NOT NULL,
  nome text NOT NULL,
  tipo text NOT NULL,
  unidade_medida text DEFAULT 'atividade'::text NOT NULL,
  ativo integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_servicos_pkey PRIMARY KEY (id),
  CONSTRAINT crm_servicos_ativo_check CHECK ((ativo = ANY (ARRAY[0, 1]))),
  CONSTRAINT crm_servicos_tipo_check CHECK ((tipo = ANY (ARRAY['cesta'::text, 'atendimento'::text, 'outro'::text]))),
  CONSTRAINT crm_servicos_unidade_medida_check CHECK ((unidade_medida = ANY (ARRAY['cesta'::text, 'peca'::text, 'item'::text, 'atendimento'::text, 'atividade'::text])))
);

CREATE TABLE instituto.crm_tarefas (
  id text NOT NULL,
  apoio_id text NOT NULL,
  responsavel_id text,
  titulo text NOT NULL,
  prazo text NOT NULL,
  situacao text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_tarefas_pkey PRIMARY KEY (id),
  CONSTRAINT crm_tarefas_situacao_check CHECK ((situacao = ANY (ARRAY['aberta'::text, 'concluida'::text, 'cancelada'::text])))
);

CREATE TABLE instituto.crm_unidade_servicos (
  unidade_id text NOT NULL,
  servico_id text NOT NULL,
  CONSTRAINT crm_unidade_servicos_pkey PRIMARY KEY (unidade_id, servico_id)
);

CREATE TABLE instituto.crm_unidades (
  id text NOT NULL,
  nome text NOT NULL,
  tipo text NOT NULL,
  email text DEFAULT ''::text NOT NULL,
  telefone text DEFAULT ''::text NOT NULL,
  endereco text DEFAULT ''::text NOT NULL,
  instrucoes text DEFAULT ''::text NOT NULL,
  ativo integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT crm_unidades_pkey PRIMARY KEY (id),
  CONSTRAINT crm_unidades_ativo_check CHECK ((ativo = ANY (ARRAY[0, 1]))),
  CONSTRAINT crm_unidades_tipo_check CHECK ((tipo = ANY (ARRAY['interno'::text, 'parceiro'::text])))
);

CREATE TABLE instituto.equipe_acessos (
  profissional_id text NOT NULL,
  email text NOT NULL,
  conta_id text,
  ativo integer DEFAULT 1 NOT NULL,
  versao text NOT NULL,
  atualizado_em text NOT NULL,
  recebe_triagem integer DEFAULT 0 NOT NULL,
  CONSTRAINT equipe_acessos_pkey PRIMARY KEY (profissional_id),
  CONSTRAINT equipe_acessos_ativo_check CHECK ((ativo = ANY (ARRAY[0, 1]))),
  CONSTRAINT equipe_acessos_recebe_triagem_check CHECK ((recebe_triagem = ANY (ARRAY[0, 1])))
);

CREATE TABLE instituto.impacto_parcerias (
  id text NOT NULL,
  nome text NOT NULL,
  chave text NOT NULL,
  contribuicao text DEFAULT ''::text NOT NULL,
  publicada integer NOT NULL,
  versao integer DEFAULT 1 NOT NULL,
  atualizado_em text NOT NULL,
  logo text,
  CONSTRAINT impacto_parcerias_chave_key UNIQUE (chave),
  CONSTRAINT impacto_parcerias_pkey PRIMARY KEY (id),
  CONSTRAINT impacto_parcerias_publicada_check CHECK ((publicada = ANY (ARRAY[0, 1])))
);

CREATE TABLE instituto.impacto_publicacoes (
  periodo text NOT NULL,
  pessoas integer NOT NULL,
  familias integer NOT NULL,
  atendimentos integer NOT NULL,
  cestas integer NOT NULL,
  voluntarios integer NOT NULL,
  acoes integer NOT NULL,
  parceiros text NOT NULL,
  fonte text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT impacto_publicacoes_pkey PRIMARY KEY (periodo)
);

CREATE TABLE instituto.limites (
  chave text NOT NULL,
  quantidade integer NOT NULL,
  expira_em bigint NOT NULL,
  CONSTRAINT limites_pkey PRIMARY KEY (chave)
);

CREATE TABLE instituto.op_agenda (
  id text NOT NULL,
  apoio_id text,
  cadastro_id text NOT NULL,
  familia_id text,
  projeto_id text,
  projeto_publico_id text,
  profissional_id text NOT NULL,
  data_hora text NOT NULL,
  duracao_minutos integer NOT NULL,
  tipo text NOT NULL,
  situacao text DEFAULT 'agendado'::text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT op_agenda_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.op_agenda_voluntarios (
  agenda_id text NOT NULL,
  voluntario_id text NOT NULL,
  aprovado_na_sessao integer DEFAULT 1 NOT NULL,
  CONSTRAINT op_agenda_voluntarios_pkey PRIMARY KEY (agenda_id, voluntario_id)
);

CREATE TABLE instituto.op_apoios (
  id text NOT NULL,
  cadastro_id text NOT NULL,
  familia_id text,
  projeto_id text,
  projeto_publico_id text,
  profissional_id text,
  etapa text DEFAULT 'recebido'::text NOT NULL,
  proxima_acao text DEFAULT ''::text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  formulario_geral integer DEFAULT 0 NOT NULL,
  destino_formulario text DEFAULT ''::text NOT NULL,
  CONSTRAINT op_apoios_pkey PRIMARY KEY (id),
  CONSTRAINT op_apoios_formulario_geral_check CHECK ((formulario_geral = ANY (ARRAY[0, 1])))
);

CREATE TABLE instituto.op_calendario (
  id text NOT NULL,
  titulo text NOT NULL,
  categoria text NOT NULL,
  data_local text NOT NULL,
  hora_local text DEFAULT ''::text NOT NULL,
  local text DEFAULT ''::text NOT NULL,
  descricao text DEFAULT ''::text NOT NULL,
  situacao text DEFAULT 'planejado'::text NOT NULL,
  versao integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT op_calendario_pkey PRIMARY KEY (id),
  CONSTRAINT op_calendario_categoria_check CHECK ((categoria = ANY (ARRAY['evento'::text, 'compromisso'::text, 'ocasiao'::text, 'fato'::text, 'outro'::text]))),
  CONSTRAINT op_calendario_situacao_check CHECK ((situacao = ANY (ARRAY['planejado'::text, 'realizado'::text, 'cancelado'::text])))
);

CREATE TABLE instituto.op_familias (
  id text NOT NULL,
  nome_referencia text NOT NULL,
  contato text DEFAULT ''::text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT op_familias_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.op_profissionais (
  id text NOT NULL,
  nome text NOT NULL,
  funcao text NOT NULL,
  email text DEFAULT ''::text NOT NULL,
  disponibilidade text DEFAULT ''::text NOT NULL,
  ativo integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  somente_agenda integer DEFAULT 0 NOT NULL,
  CONSTRAINT op_profissionais_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.op_voluntarios (
  id text NOT NULL,
  cadastro_id text NOT NULL,
  projeto_id text,
  projeto_publico_id text,
  profissional_id text,
  etapa text DEFAULT 'interessado'::text NOT NULL,
  disponibilidade text DEFAULT ''::text NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  area_atuacao text DEFAULT ''::text NOT NULL,
  conversa_data text,
  primeira_atividade text DEFAULT ''::text NOT NULL,
  CONSTRAINT op_voluntarios_cadastro_id_key UNIQUE (cadastro_id),
  CONSTRAINT op_voluntarios_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.projeto_objetivos (
  projeto_id text NOT NULL,
  posicao integer NOT NULL,
  texto text NOT NULL,
  CONSTRAINT projeto_objetivos_pkey PRIMARY KEY (projeto_id, posicao),
  CONSTRAINT projeto_objetivos_posicao_check CHECK ((posicao > 0))
);

CREATE TABLE instituto.projetos_capas (
  caminho text NOT NULL,
  chave text NOT NULL,
  tipo text NOT NULL,
  tamanho integer NOT NULL,
  criado_em text NOT NULL,
  CONSTRAINT projetos_capas_pkey PRIMARY KEY (caminho)
);

CREATE TABLE instituto.projetos_gestao (
  id text NOT NULL,
  titulo text NOT NULL,
  situacao text NOT NULL,
  data_inicio text,
  data_fim text,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  resumo text DEFAULT ''::text NOT NULL,
  publicado integer DEFAULT 0 NOT NULL,
  CONSTRAINT projetos_gestao_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.projetos_publicos (
  id text NOT NULL,
  titulo text NOT NULL,
  resumo text DEFAULT ''::text NOT NULL,
  descricao text DEFAULT ''::text NOT NULL,
  objetivos text DEFAULT '[]'::text NOT NULL,
  publico_alvo text DEFAULT ''::text NOT NULL,
  atividades text DEFAULT ''::text NOT NULL,
  local text DEFAULT ''::text NOT NULL,
  horarios text DEFAULT ''::text NOT NULL,
  como_participar text DEFAULT ''::text NOT NULL,
  data_inicio text,
  data_fim text,
  situacao text DEFAULT 'planejamento'::text NOT NULL,
  capa text DEFAULT ''::text NOT NULL,
  capa_alt text DEFAULT ''::text NOT NULL,
  capa_credito text DEFAULT ''::text NOT NULL,
  publicada integer DEFAULT 0 NOT NULL,
  destaque integer DEFAULT 0 NOT NULL,
  ordem integer DEFAULT 0 NOT NULL,
  versao integer DEFAULT 1 NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT projetos_publicos_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.registros_operacionais (
  id text NOT NULL,
  cadastro_id text,
  tipo text NOT NULL,
  data_ocorrencia text NOT NULL,
  quantidade integer NOT NULL,
  notas text DEFAULT ''::text NOT NULL,
  criado_em text NOT NULL,
  atualizado_em text NOT NULL,
  descricao_tipo text,
  CONSTRAINT registros_operacionais_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.site_configuracoes (
  chave text NOT NULL,
  valor text NOT NULL,
  CONSTRAINT site_configuracoes_pkey PRIMARY KEY (chave)
);

CREATE TABLE instituto.site_media (
  id text NOT NULL,
  object_key text NOT NULL,
  nome text NOT NULL,
  mime text NOT NULL,
  tamanho integer NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT site_media_pkey PRIMARY KEY (id)
);

CREATE TABLE instituto.voluntario_documentos (
  voluntario_id text NOT NULL,
  cpf_cifrado text NOT NULL,
  cpf_final text NOT NULL,
  atualizado_em text NOT NULL,
  CONSTRAINT voluntario_documentos_pkey PRIMARY KEY (voluntario_id),
  CONSTRAINT voluntario_documentos_cpf_final_check CHECK ((length(cpf_final) = 4))
);

-- ---------------------------------------------------------------- chaves estrangeiras
ALTER TABLE instituto.acoes ADD CONSTRAINT acoes_projeto_publico_id_fkey FOREIGN KEY (projeto_publico_id) REFERENCES instituto.projetos_publicos(id);
ALTER TABLE instituto.acoes_fotos ADD CONSTRAINT acoes_fotos_acao_id_fkey FOREIGN KEY (acao_id) REFERENCES instituto.acoes(id) ON DELETE CASCADE;
ALTER TABLE instituto.acoes_fotos ADD CONSTRAINT acoes_fotos_caminho_fkey FOREIGN KEY (caminho) REFERENCES instituto.projetos_capas(caminho);
ALTER TABLE instituto.cadastro_opcoes ADD CONSTRAINT cadastro_opcoes_cadastro_id_fkey FOREIGN KEY (cadastro_id) REFERENCES instituto.cadastros(id) ON DELETE CASCADE;
ALTER TABLE instituto.crm_apoio_detalhes ADD CONSTRAINT crm_apoio_detalhes_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.crm_apoio_detalhes ADD CONSTRAINT crm_apoio_detalhes_servico_id_fkey FOREIGN KEY (servico_id) REFERENCES instituto.crm_servicos(id);
ALTER TABLE instituto.crm_cadastro_pessoas ADD CONSTRAINT crm_cadastro_pessoas_cadastro_id_fkey FOREIGN KEY (cadastro_id) REFERENCES instituto.cadastros(id);
ALTER TABLE instituto.crm_cadastro_pessoas ADD CONSTRAINT crm_cadastro_pessoas_pessoa_id_fkey FOREIGN KEY (pessoa_id) REFERENCES instituto.crm_pessoas(id);
ALTER TABLE instituto.crm_disponibilidades ADD CONSTRAINT crm_disponibilidades_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.crm_encaminhamentos ADD CONSTRAINT crm_encaminhamentos_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.crm_encaminhamentos ADD CONSTRAINT crm_encaminhamentos_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.crm_encaminhamentos ADD CONSTRAINT crm_encaminhamentos_unidade_id_fkey FOREIGN KEY (unidade_id) REFERENCES instituto.crm_unidades(id);
ALTER TABLE instituto.crm_familia_membros ADD CONSTRAINT crm_familia_membros_familia_id_fkey FOREIGN KEY (familia_id) REFERENCES instituto.op_familias(id);
ALTER TABLE instituto.crm_familia_membros ADD CONSTRAINT crm_familia_membros_pessoa_id_fkey FOREIGN KEY (pessoa_id) REFERENCES instituto.crm_pessoas(id);
ALTER TABLE instituto.crm_movimentos ADD CONSTRAINT crm_movimentos_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.crm_pessoa_contatos ADD CONSTRAINT crm_pessoa_contatos_pessoa_id_fkey FOREIGN KEY (pessoa_id) REFERENCES instituto.crm_pessoas(id);
ALTER TABLE instituto.crm_profissional_servicos ADD CONSTRAINT crm_profissional_servicos_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.crm_profissional_servicos ADD CONSTRAINT crm_profissional_servicos_servico_id_fkey FOREIGN KEY (servico_id) REFERENCES instituto.crm_servicos(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_agenda_id_fkey FOREIGN KEY (agenda_id) REFERENCES instituto.op_agenda(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_familia_id_fkey FOREIGN KEY (familia_id) REFERENCES instituto.op_familias(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_servico_id_fkey FOREIGN KEY (servico_id) REFERENCES instituto.crm_servicos(id);
ALTER TABLE instituto.crm_realizacoes ADD CONSTRAINT crm_realizacoes_unidade_id_fkey FOREIGN KEY (unidade_id) REFERENCES instituto.crm_unidades(id);
ALTER TABLE instituto.crm_tarefas ADD CONSTRAINT crm_tarefas_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.crm_tarefas ADD CONSTRAINT crm_tarefas_responsavel_id_fkey FOREIGN KEY (responsavel_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.crm_unidade_servicos ADD CONSTRAINT crm_unidade_servicos_servico_id_fkey FOREIGN KEY (servico_id) REFERENCES instituto.crm_servicos(id);
ALTER TABLE instituto.crm_unidade_servicos ADD CONSTRAINT crm_unidade_servicos_unidade_id_fkey FOREIGN KEY (unidade_id) REFERENCES instituto.crm_unidades(id);
ALTER TABLE instituto.equipe_acessos ADD CONSTRAINT equipe_acessos_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.impacto_parcerias ADD CONSTRAINT impacto_parcerias_logo_fkey FOREIGN KEY (logo) REFERENCES instituto.projetos_capas(caminho);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_apoio_id_fkey FOREIGN KEY (apoio_id) REFERENCES instituto.op_apoios(id);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_cadastro_id_fkey FOREIGN KEY (cadastro_id) REFERENCES instituto.cadastros(id);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_familia_id_fkey FOREIGN KEY (familia_id) REFERENCES instituto.op_familias(id);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_projeto_id_fkey FOREIGN KEY (projeto_id) REFERENCES instituto.projetos_gestao(id);
ALTER TABLE instituto.op_agenda ADD CONSTRAINT op_agenda_projeto_publico_id_fkey FOREIGN KEY (projeto_publico_id) REFERENCES instituto.projetos_publicos(id);
ALTER TABLE instituto.op_agenda_voluntarios ADD CONSTRAINT op_agenda_voluntarios_agenda_id_fkey FOREIGN KEY (agenda_id) REFERENCES instituto.op_agenda(id) ON DELETE CASCADE;
ALTER TABLE instituto.op_agenda_voluntarios ADD CONSTRAINT op_agenda_voluntarios_voluntario_id_fkey FOREIGN KEY (voluntario_id) REFERENCES instituto.op_voluntarios(id);
ALTER TABLE instituto.op_apoios ADD CONSTRAINT op_apoios_cadastro_id_fkey FOREIGN KEY (cadastro_id) REFERENCES instituto.cadastros(id);
ALTER TABLE instituto.op_apoios ADD CONSTRAINT op_apoios_familia_id_fkey FOREIGN KEY (familia_id) REFERENCES instituto.op_familias(id);
ALTER TABLE instituto.op_apoios ADD CONSTRAINT op_apoios_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.op_apoios ADD CONSTRAINT op_apoios_projeto_id_fkey FOREIGN KEY (projeto_id) REFERENCES instituto.projetos_gestao(id);
ALTER TABLE instituto.op_apoios ADD CONSTRAINT op_apoios_projeto_publico_id_fkey FOREIGN KEY (projeto_publico_id) REFERENCES instituto.projetos_publicos(id);
ALTER TABLE instituto.op_voluntarios ADD CONSTRAINT op_voluntarios_cadastro_id_fkey FOREIGN KEY (cadastro_id) REFERENCES instituto.cadastros(id);
ALTER TABLE instituto.op_voluntarios ADD CONSTRAINT op_voluntarios_profissional_id_fkey FOREIGN KEY (profissional_id) REFERENCES instituto.op_profissionais(id);
ALTER TABLE instituto.op_voluntarios ADD CONSTRAINT op_voluntarios_projeto_id_fkey FOREIGN KEY (projeto_id) REFERENCES instituto.projetos_gestao(id);
ALTER TABLE instituto.op_voluntarios ADD CONSTRAINT op_voluntarios_projeto_publico_id_fkey FOREIGN KEY (projeto_publico_id) REFERENCES instituto.projetos_publicos(id);
ALTER TABLE instituto.projeto_objetivos ADD CONSTRAINT projeto_objetivos_projeto_id_fkey FOREIGN KEY (projeto_id) REFERENCES instituto.projetos_publicos(id) ON DELETE CASCADE;
ALTER TABLE instituto.voluntario_documentos ADD CONSTRAINT voluntario_documentos_voluntario_id_fkey FOREIGN KEY (voluntario_id) REFERENCES instituto.op_voluntarios(id);

-- ---------------------------------------------------------------- índices
CREATE INDEX acoes_projeto_data ON instituto.acoes USING btree (projeto_publico_id, publicada, data_realizacao);
CREATE INDEX anexos_publicacao ON instituto.anexos USING btree (publico, atualizado_em);
CREATE INDEX auditoria_registro_acao ON instituto.auditoria USING btree (registro_id, acao);
CREATE INDEX cadastro_opcoes_codigo ON instituto.cadastro_opcoes USING btree (codigo, cadastro_id);
CREATE INDEX cadastros_perfil_regiao ON instituto.cadastros USING btree (perfil, regiao, situacao, criado_em);
CREATE INDEX cadastros_tipo_situacao ON instituto.cadastros USING btree (tipo, situacao, criado_em);
CREATE INDEX crm_apoios_servico ON instituto.crm_apoio_detalhes USING btree (servico_id, prioridade, prazo);
CREATE INDEX crm_identidade_pessoa ON instituto.crm_cadastro_pessoas USING btree (pessoa_id, cadastro_id);
CREATE UNIQUE INDEX crm_encaminhamento_ativo ON instituto.crm_encaminhamentos USING btree (apoio_id) WHERE (status = ANY (ARRAY['aguardando'::text, 'aceito'::text]));
CREATE INDEX crm_encaminhamentos_caso ON instituto.crm_encaminhamentos USING btree (apoio_id, criado_em);
CREATE INDEX crm_membros_pessoa ON instituto.crm_familia_membros USING btree (pessoa_id, familia_id);
CREATE INDEX crm_historico_caso ON instituto.crm_movimentos USING btree (apoio_id, criado_em DESC);
CREATE INDEX crm_contatos_valor ON instituto.crm_pessoa_contatos USING btree (valor, pessoa_id);
CREATE INDEX crm_servicos_profissional ON instituto.crm_profissional_servicos USING btree (servico_id, profissional_id);
CREATE INDEX crm_realizacoes_caso ON instituto.crm_realizacoes USING btree (apoio_id, status, data_ocorrencia);
CREATE INDEX crm_realizacoes_periodo ON instituto.crm_realizacoes USING btree (data_ocorrencia, status, apoio_id);
CREATE UNIQUE INDEX crm_servicos_nome ON instituto.crm_servicos USING btree (lower(nome));
CREATE INDEX crm_tarefas_caso ON instituto.crm_tarefas USING btree (apoio_id, situacao, prazo);
CREATE INDEX crm_tarefas_fila ON instituto.crm_tarefas USING btree (situacao, prazo, responsavel_id);
CREATE INDEX crm_servicos_unidade ON instituto.crm_unidade_servicos USING btree (servico_id, unidade_id);
CREATE UNIQUE INDEX equipe_acessos_conta_ativa ON instituto.equipe_acessos USING btree (conta_id) WHERE ((ativo = 1) AND (conta_id IS NOT NULL));
CREATE UNIQUE INDEX equipe_acessos_email_ativo ON instituto.equipe_acessos USING btree (email) WHERE (ativo = 1);
CREATE INDEX impacto_parcerias_logo_publica ON instituto.impacto_parcerias USING btree (logo) WHERE ((publicada = 1) AND (logo IS NOT NULL));
CREATE INDEX op_agenda_periodo ON instituto.op_agenda USING btree (data_hora, situacao, cadastro_id);
CREATE INDEX op_agenda_profissional ON instituto.op_agenda USING btree (profissional_id, data_hora);
CREATE INDEX crm_apoio_responsavel ON instituto.op_apoios USING btree (profissional_id, etapa, atualizado_em);
CREATE INDEX equipe_pedidos_responsavel ON instituto.op_apoios USING btree (profissional_id, atualizado_em DESC, id);
CREATE INDEX op_apoios_acompanhamento ON instituto.op_apoios USING btree (cadastro_id, etapa, atualizado_em);
CREATE UNIQUE INDEX op_apoios_formulario_geral ON instituto.op_apoios USING btree (cadastro_id) WHERE (formulario_geral = 1);
CREATE INDEX op_calendario_data ON instituto.op_calendario USING btree (data_local, hora_local);
CREATE INDEX op_voluntarios_etapa ON instituto.op_voluntarios USING btree (etapa, atualizado_em);
CREATE INDEX projetos_publicos_ordem ON instituto.projetos_publicos USING btree (publicada, ordem, criado_em);
CREATE INDEX registros_operacionais_periodo ON instituto.registros_operacionais USING btree (data_ocorrencia, tipo);

-- ---------------------------------------------------------------- gatilhos
CREATE TRIGGER cadastros_preservar_formulario BEFORE UPDATE ON instituto.cadastros FOR EACH ROW EXECUTE FUNCTION instituto.preservar_formulario();
CREATE TRIGGER cadastros_sincronizar_opcoes AFTER INSERT OR UPDATE OF dados_formulario ON instituto.cadastros FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_opcoes_cadastro();
CREATE TRIGGER projetos_sincronizar_objetivos AFTER INSERT OR UPDATE OF objetivos ON instituto.projetos_publicos FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_objetivos_projeto();

-- ---------------------------------------------------------------- RLS (sem políticas: nega tudo a anon/authenticated)
ALTER TABLE instituto.acoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.acoes_fotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.cadastro_opcoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.cadastros ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.configuracao_site ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_apoio_detalhes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_cadastro_pessoas ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_disponibilidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_encaminhamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_familia_membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_movimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_pessoa_contatos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_pessoas ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_profissional_servicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_realizacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_servicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_tarefas ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_unidade_servicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.crm_unidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.equipe_acessos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.impacto_parcerias ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.impacto_publicacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.limites ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_agenda ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_agenda_voluntarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_apoios ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_familias ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_profissionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.op_voluntarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.projeto_objetivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.projetos_capas ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.projetos_gestao ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.projetos_publicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.registros_operacionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.site_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.site_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE instituto.voluntario_documentos ENABLE ROW LEVEL SECURITY;
