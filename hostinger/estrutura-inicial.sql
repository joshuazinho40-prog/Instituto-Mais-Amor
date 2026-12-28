BEGIN;
CREATE SCHEMA instituto;
SET LOCAL search_path = instituto;
CREATE TABLE cadastros (id TEXT PRIMARY KEY NOT NULL,tipo TEXT NOT NULL,nome TEXT NOT NULL,contato TEXT NOT NULL,organizacao TEXT NOT NULL DEFAULT '',mensagem TEXT NOT NULL DEFAULT '',situacao TEXT NOT NULL DEFAULT 'novo',notas TEXT NOT NULL DEFAULT '',privacidade_versao TEXT NOT NULL,criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, perfil TEXT NOT NULL DEFAULT '', regiao TEXT NOT NULL DEFAULT '', canal_retorno TEXT NOT NULL DEFAULT '', horario_retorno TEXT NOT NULL DEFAULT '', formulario_versao TEXT NOT NULL DEFAULT '', dados_formulario TEXT NOT NULL DEFAULT '{}', triagem_aberta_em TEXT, email TEXT NOT NULL DEFAULT '');
CREATE TABLE auditoria (id TEXT PRIMARY KEY NOT NULL,ator TEXT NOT NULL,acao TEXT NOT NULL,registro_id TEXT NOT NULL,criado_em TEXT NOT NULL);
CREATE TABLE limites (chave TEXT PRIMARY KEY NOT NULL,quantidade INTEGER NOT NULL,expira_em BIGINT NOT NULL);
CREATE TABLE impacto_publicacoes (periodo TEXT PRIMARY KEY NOT NULL,pessoas INTEGER NOT NULL,familias INTEGER NOT NULL,atendimentos INTEGER NOT NULL,cestas INTEGER NOT NULL,voluntarios INTEGER NOT NULL,acoes INTEGER NOT NULL,parceiros TEXT NOT NULL,fonte TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE acoes (id TEXT PRIMARY KEY NOT NULL,titulo TEXT NOT NULL,resumo TEXT NOT NULL,conteudo TEXT NOT NULL,data_realizacao TEXT NOT NULL,publicada INTEGER NOT NULL DEFAULT 0,criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, projeto_publico_id TEXT, versao INTEGER NOT NULL DEFAULT 1, fotos_autorizadas INTEGER NOT NULL DEFAULT 0, publicado_em TEXT, tipo TEXT NOT NULL DEFAULT 'relato' CHECK (tipo IN ('relato','aula')), video_url TEXT NOT NULL DEFAULT '', ministrante TEXT NOT NULL DEFAULT '', duracao_minutos INTEGER, materiais TEXT NOT NULL DEFAULT '[]');
CREATE TABLE projetos_gestao (id TEXT PRIMARY KEY NOT NULL,titulo TEXT NOT NULL,situacao TEXT NOT NULL,data_inicio TEXT,data_fim TEXT,notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, resumo TEXT NOT NULL DEFAULT '', publicado INTEGER NOT NULL DEFAULT 0);
CREATE TABLE registros_operacionais (id TEXT PRIMARY KEY NOT NULL,cadastro_id TEXT,tipo TEXT NOT NULL,data_ocorrencia TEXT NOT NULL,quantidade INTEGER NOT NULL,notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, descricao_tipo TEXT);
CREATE TABLE anexos (id TEXT PRIMARY KEY NOT NULL,titulo TEXT NOT NULL,descricao TEXT NOT NULL DEFAULT '',nome TEXT NOT NULL,mime TEXT NOT NULL,tamanho INTEGER NOT NULL,chave TEXT NOT NULL,publico INTEGER NOT NULL DEFAULT 0,criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE projetos_publicos (
 id TEXT PRIMARY KEY NOT NULL,
 titulo TEXT NOT NULL,
 resumo TEXT NOT NULL DEFAULT '',
 descricao TEXT NOT NULL DEFAULT '',
 objetivos TEXT NOT NULL DEFAULT '[]',
 publico_alvo TEXT NOT NULL DEFAULT '',
 atividades TEXT NOT NULL DEFAULT '',
 local TEXT NOT NULL DEFAULT '',
 horarios TEXT NOT NULL DEFAULT '',
 como_participar TEXT NOT NULL DEFAULT '',
 data_inicio TEXT,
 data_fim TEXT,
 situacao TEXT NOT NULL DEFAULT 'planejamento',
 capa TEXT NOT NULL DEFAULT '',
 capa_alt TEXT NOT NULL DEFAULT '',
 capa_credito TEXT NOT NULL DEFAULT '',
 publicada INTEGER NOT NULL DEFAULT 0,
 destaque INTEGER NOT NULL DEFAULT 0,
 ordem INTEGER NOT NULL DEFAULT 0,
 versao INTEGER NOT NULL DEFAULT 1,
 criado_em TEXT NOT NULL,
 atualizado_em TEXT NOT NULL
);
CREATE TABLE projetos_capas (
 caminho TEXT PRIMARY KEY NOT NULL,
 chave TEXT NOT NULL,
 tipo TEXT NOT NULL,
 tamanho INTEGER NOT NULL,
 criado_em TEXT NOT NULL
);
CREATE TABLE site_configuracoes (
 chave TEXT PRIMARY KEY NOT NULL,
 valor TEXT NOT NULL
);
CREATE TABLE site_media (id TEXT PRIMARY KEY NOT NULL,object_key TEXT NOT NULL,nome TEXT NOT NULL,mime TEXT NOT NULL,tamanho INTEGER NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE op_profissionais (id TEXT PRIMARY KEY NOT NULL,nome TEXT NOT NULL,funcao TEXT NOT NULL,email TEXT NOT NULL DEFAULT '',disponibilidade TEXT NOT NULL DEFAULT '',ativo INTEGER NOT NULL DEFAULT 1,criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, somente_agenda INTEGER NOT NULL DEFAULT 0);
CREATE TABLE op_familias (id TEXT PRIMARY KEY NOT NULL,nome_referencia TEXT NOT NULL,contato TEXT NOT NULL DEFAULT '',notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE op_apoios (id TEXT PRIMARY KEY NOT NULL,cadastro_id TEXT NOT NULL,familia_id TEXT,projeto_id TEXT,projeto_publico_id TEXT,profissional_id TEXT,etapa TEXT NOT NULL DEFAULT 'recebido',proxima_acao TEXT NOT NULL DEFAULT '',notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, formulario_geral INTEGER NOT NULL DEFAULT 0 CHECK (formulario_geral IN (0,1)), destino_formulario TEXT NOT NULL DEFAULT '');
CREATE TABLE op_voluntarios (id TEXT PRIMARY KEY NOT NULL,cadastro_id TEXT NOT NULL UNIQUE,projeto_id TEXT,projeto_publico_id TEXT,profissional_id TEXT,etapa TEXT NOT NULL DEFAULT 'interessado',disponibilidade TEXT NOT NULL DEFAULT '',notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, area_atuacao TEXT NOT NULL DEFAULT '', conversa_data TEXT, primeira_atividade TEXT NOT NULL DEFAULT '');
CREATE TABLE op_agenda (id TEXT PRIMARY KEY NOT NULL,apoio_id TEXT,cadastro_id TEXT NOT NULL,familia_id TEXT,projeto_id TEXT,projeto_publico_id TEXT,profissional_id TEXT NOT NULL,data_hora TEXT NOT NULL,duracao_minutos INTEGER NOT NULL,tipo TEXT NOT NULL,situacao TEXT NOT NULL DEFAULT 'agendado',notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE op_agenda_voluntarios (agenda_id TEXT NOT NULL,voluntario_id TEXT NOT NULL,aprovado_na_sessao INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(agenda_id,voluntario_id));
CREATE TABLE configuracao_site (id TEXT PRIMARY KEY NOT NULL,dados TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_pessoas (id TEXT PRIMARY KEY NOT NULL,nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 2 AND 120),ativo INTEGER NOT NULL DEFAULT 1 CHECK(ativo IN (0,1)),criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_pessoa_contatos (pessoa_id TEXT NOT NULL,tipo TEXT NOT NULL CHECK(tipo IN ('email','telefone')),valor TEXT NOT NULL,PRIMARY KEY(pessoa_id,tipo,valor));
CREATE TABLE crm_cadastro_pessoas (cadastro_id TEXT PRIMARY KEY NOT NULL,pessoa_id TEXT NOT NULL,criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_familia_membros (familia_id TEXT NOT NULL,pessoa_id TEXT NOT NULL,papel TEXT NOT NULL CHECK(papel IN ('referencia','membro','cuidador')),PRIMARY KEY(familia_id,pessoa_id));
CREATE TABLE crm_servicos (id TEXT PRIMARY KEY NOT NULL,nome TEXT NOT NULL,tipo TEXT NOT NULL CHECK(tipo IN ('cesta','atendimento','outro')),unidade_medida TEXT NOT NULL DEFAULT 'atividade' CHECK(unidade_medida IN ('cesta','peca','item','atendimento','atividade')),ativo INTEGER NOT NULL DEFAULT 1 CHECK(ativo IN (0,1)),criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_unidades (id TEXT PRIMARY KEY NOT NULL,nome TEXT NOT NULL,tipo TEXT NOT NULL CHECK(tipo IN ('interno','parceiro')),email TEXT NOT NULL DEFAULT '',telefone TEXT NOT NULL DEFAULT '',endereco TEXT NOT NULL DEFAULT '',instrucoes TEXT NOT NULL DEFAULT '',ativo INTEGER NOT NULL DEFAULT 1 CHECK(ativo IN (0,1)),criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, verificado_em TEXT);
CREATE TABLE crm_unidade_servicos (unidade_id TEXT NOT NULL,servico_id TEXT NOT NULL,PRIMARY KEY(unidade_id,servico_id));
CREATE TABLE crm_profissional_servicos (profissional_id TEXT NOT NULL,servico_id TEXT NOT NULL,PRIMARY KEY(profissional_id,servico_id));
CREATE TABLE crm_disponibilidades (id TEXT PRIMARY KEY NOT NULL,profissional_id TEXT NOT NULL,dia_semana INTEGER NOT NULL CHECK(dia_semana BETWEEN 0 AND 6),inicio_minuto INTEGER NOT NULL CHECK(inicio_minuto BETWEEN 0 AND 1439),fim_minuto INTEGER NOT NULL CHECK(fim_minuto BETWEEN 1 AND 1440 AND fim_minuto>inicio_minuto),capacidade INTEGER NOT NULL CHECK(capacidade BETWEEN 1 AND 100),ativo INTEGER NOT NULL DEFAULT 1 CHECK(ativo IN (0,1)),criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL,UNIQUE(profissional_id,dia_semana,inicio_minuto,fim_minuto));
CREATE TABLE crm_apoio_detalhes (apoio_id TEXT PRIMARY KEY NOT NULL,servico_id TEXT NOT NULL,prioridade TEXT NOT NULL DEFAULT 'normal' CHECK(prioridade IN ('baixa','normal','alta','urgente')),prazo TEXT,versao TEXT NOT NULL DEFAULT '');
CREATE TABLE crm_encaminhamentos (id TEXT PRIMARY KEY NOT NULL,apoio_id TEXT NOT NULL,unidade_id TEXT NOT NULL,profissional_id TEXT,status TEXT NOT NULL CHECK(status IN ('aguardando','aceito','recusado','concluido','cancelado')),retorno_previsto TEXT,notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL, canal_envio TEXT NOT NULL DEFAULT ''
 CHECK (canal_envio IN ('','interno','whatsapp','telefone','email','presencial','outro')), data_envio TEXT);
CREATE TABLE crm_realizacoes (id TEXT PRIMARY KEY NOT NULL,apoio_id TEXT NOT NULL,servico_id TEXT NOT NULL,familia_id TEXT,profissional_id TEXT,unidade_id TEXT,agenda_id TEXT UNIQUE,data_ocorrencia TEXT NOT NULL,quantidade INTEGER NOT NULL CHECK(quantidade BETWEEN 1 AND 100000),status TEXT NOT NULL CHECK(status IN ('realizado','cancelado')),notas TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_tarefas (id TEXT PRIMARY KEY NOT NULL,apoio_id TEXT NOT NULL,responsavel_id TEXT,titulo TEXT NOT NULL,prazo TEXT NOT NULL,situacao TEXT NOT NULL CHECK(situacao IN ('aberta','concluida','cancelada')),criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL);
CREATE TABLE crm_movimentos (id TEXT PRIMARY KEY NOT NULL,apoio_id TEXT NOT NULL,tipo TEXT NOT NULL,texto TEXT NOT NULL,ator TEXT NOT NULL,criado_em TEXT NOT NULL);
CREATE TABLE acoes_fotos (
 acao_id TEXT NOT NULL,
 caminho TEXT NOT NULL,
 descricao TEXT NOT NULL DEFAULT '',
 legenda TEXT NOT NULL DEFAULT '',
 ordem INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(acao_id,caminho)
);
CREATE TABLE equipe_acessos (
  profissional_id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  conta_id TEXT,
  ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  versao TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
, recebe_triagem INTEGER NOT NULL DEFAULT 0 CHECK (recebe_triagem IN (0,1)));
CREATE TABLE voluntario_documentos (
  voluntario_id TEXT PRIMARY KEY NOT NULL,
  cpf_cifrado TEXT NOT NULL,
  cpf_final TEXT NOT NULL CHECK (length(cpf_final)=4),
  atualizado_em TEXT NOT NULL
);
CREATE TABLE op_calendario (
 id TEXT PRIMARY KEY NOT NULL,
 titulo TEXT NOT NULL,
 categoria TEXT NOT NULL CHECK (categoria IN ('evento','compromisso','ocasiao','fato','outro')),
 data_local TEXT NOT NULL,
 hora_local TEXT NOT NULL DEFAULT '',
 local TEXT NOT NULL DEFAULT '',
 descricao TEXT NOT NULL DEFAULT '',
 situacao TEXT NOT NULL DEFAULT 'planejado' CHECK (situacao IN ('planejado','realizado','cancelado')),
 versao INTEGER NOT NULL DEFAULT 1,
 criado_em TEXT NOT NULL,
 atualizado_em TEXT NOT NULL
);
CREATE TABLE impacto_parcerias (
 id TEXT PRIMARY KEY NOT NULL,
 nome TEXT NOT NULL,
 chave TEXT NOT NULL UNIQUE,
 contribuicao TEXT NOT NULL DEFAULT '',
 publicada INTEGER NOT NULL CHECK(publicada IN (0,1)),
 versao INTEGER NOT NULL DEFAULT 1,
 atualizado_em TEXT NOT NULL
, logo TEXT);
CREATE TABLE visitas_diarias (dia TEXT NOT NULL,caminho TEXT NOT NULL,origem TEXT NOT NULL DEFAULT '',evento TEXT NOT NULL,dispositivo TEXT NOT NULL,total INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(dia,caminho,origem,evento,dispositivo));
CREATE TABLE educa_certificados (codigo TEXT PRIMARY KEY NOT NULL,curso_id TEXT NOT NULL,curso_titulo TEXT NOT NULL,nome TEXT NOT NULL,carga_minutos INTEGER NOT NULL,concluido_em TEXT NOT NULL,criado_em TEXT NOT NULL);
ALTER TABLE "acoes" ADD FOREIGN KEY ("projeto_publico_id") REFERENCES projetos_publicos(id);
ALTER TABLE "op_apoios" ADD FOREIGN KEY ("cadastro_id") REFERENCES cadastros(id);
ALTER TABLE "op_apoios" ADD FOREIGN KEY ("familia_id") REFERENCES op_familias(id);
ALTER TABLE "op_apoios" ADD FOREIGN KEY ("projeto_id") REFERENCES projetos_gestao(id);
ALTER TABLE "op_apoios" ADD FOREIGN KEY ("projeto_publico_id") REFERENCES projetos_publicos(id);
ALTER TABLE "op_apoios" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "op_voluntarios" ADD FOREIGN KEY ("cadastro_id") REFERENCES cadastros(id);
ALTER TABLE "op_voluntarios" ADD FOREIGN KEY ("projeto_id") REFERENCES projetos_gestao(id);
ALTER TABLE "op_voluntarios" ADD FOREIGN KEY ("projeto_publico_id") REFERENCES projetos_publicos(id);
ALTER TABLE "op_voluntarios" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("cadastro_id") REFERENCES cadastros(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("familia_id") REFERENCES op_familias(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("projeto_id") REFERENCES projetos_gestao(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("projeto_publico_id") REFERENCES projetos_publicos(id);
ALTER TABLE "op_agenda" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "op_agenda_voluntarios" ADD FOREIGN KEY ("agenda_id") REFERENCES op_agenda(id) ON DELETE CASCADE;
ALTER TABLE "op_agenda_voluntarios" ADD FOREIGN KEY ("voluntario_id") REFERENCES op_voluntarios(id);
ALTER TABLE "crm_pessoa_contatos" ADD FOREIGN KEY ("pessoa_id") REFERENCES crm_pessoas(id);
ALTER TABLE "crm_cadastro_pessoas" ADD FOREIGN KEY ("cadastro_id") REFERENCES cadastros(id);
ALTER TABLE "crm_cadastro_pessoas" ADD FOREIGN KEY ("pessoa_id") REFERENCES crm_pessoas(id);
ALTER TABLE "crm_familia_membros" ADD FOREIGN KEY ("familia_id") REFERENCES op_familias(id);
ALTER TABLE "crm_familia_membros" ADD FOREIGN KEY ("pessoa_id") REFERENCES crm_pessoas(id);
ALTER TABLE "crm_unidade_servicos" ADD FOREIGN KEY ("unidade_id") REFERENCES crm_unidades(id);
ALTER TABLE "crm_unidade_servicos" ADD FOREIGN KEY ("servico_id") REFERENCES crm_servicos(id);
ALTER TABLE "crm_profissional_servicos" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "crm_profissional_servicos" ADD FOREIGN KEY ("servico_id") REFERENCES crm_servicos(id);
ALTER TABLE "crm_disponibilidades" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "crm_apoio_detalhes" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "crm_apoio_detalhes" ADD FOREIGN KEY ("servico_id") REFERENCES crm_servicos(id);
ALTER TABLE "crm_encaminhamentos" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "crm_encaminhamentos" ADD FOREIGN KEY ("unidade_id") REFERENCES crm_unidades(id);
ALTER TABLE "crm_encaminhamentos" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("servico_id") REFERENCES crm_servicos(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("familia_id") REFERENCES op_familias(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("unidade_id") REFERENCES crm_unidades(id);
ALTER TABLE "crm_realizacoes" ADD FOREIGN KEY ("agenda_id") REFERENCES op_agenda(id);
ALTER TABLE "crm_tarefas" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "crm_tarefas" ADD FOREIGN KEY ("responsavel_id") REFERENCES op_profissionais(id);
ALTER TABLE "crm_movimentos" ADD FOREIGN KEY ("apoio_id") REFERENCES op_apoios(id);
ALTER TABLE "acoes_fotos" ADD FOREIGN KEY ("acao_id") REFERENCES acoes(id) ON DELETE CASCADE;
ALTER TABLE "acoes_fotos" ADD FOREIGN KEY ("caminho") REFERENCES projetos_capas(caminho);
ALTER TABLE "equipe_acessos" ADD FOREIGN KEY ("profissional_id") REFERENCES op_profissionais(id);
ALTER TABLE "voluntario_documentos" ADD FOREIGN KEY ("voluntario_id") REFERENCES op_voluntarios(id);
ALTER TABLE "impacto_parcerias" ADD FOREIGN KEY ("logo") REFERENCES projetos_capas(caminho);
CREATE UNIQUE INDEX crm_servicos_nome ON crm_servicos (lower(nome));
CREATE INDEX cadastros_tipo_situacao ON cadastros(tipo,situacao,criado_em);
CREATE INDEX registros_operacionais_periodo ON registros_operacionais(data_ocorrencia,tipo);
CREATE INDEX anexos_publicacao ON anexos(publico,atualizado_em);
CREATE INDEX projetos_publicos_ordem ON projetos_publicos(publicada,ordem,criado_em);
CREATE INDEX op_apoios_acompanhamento ON op_apoios(cadastro_id,etapa,atualizado_em);
CREATE INDEX op_voluntarios_etapa ON op_voluntarios(etapa,atualizado_em);
CREATE INDEX op_agenda_periodo ON op_agenda(data_hora,situacao,cadastro_id);
CREATE INDEX op_agenda_profissional ON op_agenda(profissional_id,data_hora);
CREATE INDEX crm_contatos_valor ON crm_pessoa_contatos(valor,pessoa_id);
CREATE INDEX crm_identidade_pessoa ON crm_cadastro_pessoas(pessoa_id,cadastro_id);
CREATE INDEX crm_membros_pessoa ON crm_familia_membros(pessoa_id,familia_id);
CREATE INDEX crm_servicos_unidade ON crm_unidade_servicos(servico_id,unidade_id);
CREATE INDEX crm_servicos_profissional ON crm_profissional_servicos(servico_id,profissional_id);
CREATE INDEX crm_apoios_servico ON crm_apoio_detalhes(servico_id,prioridade,prazo);
CREATE UNIQUE INDEX crm_encaminhamento_ativo ON crm_encaminhamentos(apoio_id) WHERE status IN ('aguardando','aceito');
CREATE INDEX crm_encaminhamentos_caso ON crm_encaminhamentos(apoio_id,criado_em);
CREATE INDEX crm_realizacoes_periodo ON crm_realizacoes(data_ocorrencia,status,apoio_id);
CREATE INDEX crm_tarefas_fila ON crm_tarefas(situacao,prazo,responsavel_id);
CREATE INDEX crm_historico_caso ON crm_movimentos(apoio_id,criado_em DESC);
CREATE INDEX crm_realizacoes_caso ON crm_realizacoes(apoio_id,status,data_ocorrencia);
CREATE INDEX crm_tarefas_caso ON crm_tarefas(apoio_id,situacao,prazo);
CREATE INDEX crm_apoio_responsavel ON op_apoios(profissional_id,etapa,atualizado_em);
CREATE INDEX acoes_projeto_data ON acoes(projeto_publico_id,publicada,data_realizacao);
CREATE INDEX cadastros_perfil_regiao ON cadastros(perfil,regiao,situacao,criado_em);
CREATE UNIQUE INDEX equipe_acessos_email_ativo ON equipe_acessos(email) WHERE ativo = 1;
CREATE UNIQUE INDEX equipe_acessos_conta_ativa ON equipe_acessos(conta_id) WHERE ativo = 1 AND conta_id IS NOT NULL;
CREATE INDEX equipe_pedidos_responsavel ON op_apoios(profissional_id, atualizado_em DESC, id);
CREATE INDEX auditoria_registro_acao ON auditoria(registro_id,acao);
CREATE UNIQUE INDEX op_apoios_formulario_geral ON op_apoios(cadastro_id) WHERE formulario_geral=1;
CREATE INDEX op_calendario_data ON op_calendario(data_local,hora_local);
CREATE INDEX impacto_parcerias_logo_publica ON impacto_parcerias(logo) WHERE publicada=1 AND logo IS NOT NULL;
CREATE INDEX visitas_diarias_evento_dia ON visitas_diarias(evento,dia);
CREATE INDEX educa_certificados_criado ON educa_certificados(criado_em);
CREATE FUNCTION json_valid(value text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog AS $$ BEGIN PERFORM value::jsonb; RETURN value IS NOT NULL; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END; $$;
CREATE FUNCTION json_tree(value text) RETURNS TABLE(atom text) LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$ SELECT element #>> '{}' FROM jsonb_path_query(value::jsonb, 'strict $.**') AS element WHERE jsonb_typeof(element) NOT IN ('object','array','null'); $$;
CREATE FUNCTION preservar_formulario() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$ BEGIN IF  (OLD.formulario_versao<>'' OR OLD.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11'))
 AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.tipo IS DISTINCT FROM OLD.tipo OR NEW.nome IS DISTINCT FROM OLD.nome
 OR NEW.contato IS DISTINCT FROM OLD.contato OR NEW.email IS DISTINCT FROM OLD.email OR NEW.organizacao IS DISTINCT FROM OLD.organizacao
 OR NEW.mensagem IS DISTINCT FROM OLD.mensagem OR NEW.perfil IS DISTINCT FROM OLD.perfil OR NEW.regiao IS DISTINCT FROM OLD.regiao
 OR NEW.canal_retorno IS DISTINCT FROM OLD.canal_retorno OR NEW.horario_retorno IS DISTINCT FROM OLD.horario_retorno
 OR NEW.formulario_versao IS DISTINCT FROM OLD.formulario_versao OR NEW.dados_formulario IS DISTINCT FROM OLD.dados_formulario
 OR NEW.criado_em IS DISTINCT FROM OLD.criado_em OR NEW.privacidade_versao IS DISTINCT FROM OLD.privacidade_versao)
 THEN RAISE EXCEPTION 'formulario_original_somente_leitura'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER cadastros_preservar_formulario BEFORE UPDATE ON cadastros FOR EACH ROW EXECUTE FUNCTION preservar_formulario();
CREATE TABLE cadastro_opcoes (
    cadastro_id TEXT NOT NULL REFERENCES cadastros(id) ON DELETE CASCADE,
    campo TEXT NOT NULL,
    codigo TEXT NOT NULL CHECK (codigo <> ''),
    PRIMARY KEY (cadastro_id, campo, codigo)
  );
CREATE INDEX cadastro_opcoes_codigo ON cadastro_opcoes(codigo, cadastro_id);
CREATE TABLE projeto_objetivos (
    projeto_id TEXT NOT NULL REFERENCES projetos_publicos(id) ON DELETE CASCADE,
    posicao INTEGER NOT NULL CHECK (posicao > 0),
    texto TEXT NOT NULL,
    PRIMARY KEY (projeto_id, posicao)
  );
CREATE FUNCTION instituto.sincronizar_opcoes_cadastro() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog AS $$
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
  $$;
CREATE TRIGGER cadastros_sincronizar_opcoes
    AFTER INSERT OR UPDATE OF dados_formulario ON cadastros
    FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_opcoes_cadastro();
CREATE FUNCTION instituto.sincronizar_objetivos_projeto() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog AS $$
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
  $$;
CREATE TRIGGER projetos_sincronizar_objetivos
    AFTER INSERT OR UPDATE OF objetivos ON projetos_publicos
    FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_objetivos_projeto();
REVOKE ALL ON SCHEMA instituto FROM PUBLIC;
ALTER TABLE "cadastros" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auditoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "limites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "impacto_publicacoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "acoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projetos_gestao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "registros_operacionais" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "anexos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projetos_publicos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projetos_capas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_configuracoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_media" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_profissionais" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_familias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_apoios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_voluntarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_agenda" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_agenda_voluntarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "configuracao_site" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_pessoas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_pessoa_contatos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_cadastro_pessoas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_familia_membros" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_servicos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_unidades" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_unidade_servicos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_profissional_servicos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_disponibilidades" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_apoio_detalhes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_encaminhamentos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_realizacoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_tarefas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crm_movimentos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "acoes_fotos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "equipe_acessos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "voluntario_documentos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "op_calendario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "impacto_parcerias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitas_diarias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "educa_certificados" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cadastro_opcoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projeto_objetivos" ENABLE ROW LEVEL SECURITY;
COMMENT ON SCHEMA "instituto" IS 'ima:instalacao:e9eb11857b0bd8e3cdac06a802805b38d0cc6b69df8f2181827fd2013b591623:preparado';
COMMIT;
