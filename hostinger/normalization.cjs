// The legacy columns remain the source for existing APIs and the original
// submission. PostgreSQL maintains relational rows in the same transaction.
const normalizedTables = ['cadastro_opcoes', 'projeto_objetivos'];

const normalizationStatements = [
  `CREATE TABLE cadastro_opcoes (
    cadastro_id TEXT NOT NULL REFERENCES cadastros(id) ON DELETE CASCADE,
    campo TEXT NOT NULL,
    codigo TEXT NOT NULL CHECK (codigo <> ''),
    PRIMARY KEY (cadastro_id, campo, codigo)
  )`,
  'CREATE INDEX cadastro_opcoes_codigo ON cadastro_opcoes(codigo, cadastro_id)',
  `CREATE TABLE projeto_objetivos (
    projeto_id TEXT NOT NULL REFERENCES projetos_publicos(id) ON DELETE CASCADE,
    posicao INTEGER NOT NULL CHECK (posicao > 0),
    texto TEXT NOT NULL,
    PRIMARY KEY (projeto_id, posicao)
  )`,
  `CREATE FUNCTION instituto.sincronizar_opcoes_cadastro() RETURNS trigger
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
  $$`,
  `CREATE TRIGGER cadastros_sincronizar_opcoes
    AFTER INSERT OR UPDATE OF dados_formulario ON cadastros
    FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_opcoes_cadastro()`,
  `CREATE FUNCTION instituto.sincronizar_objetivos_projeto() RETURNS trigger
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
  $$`,
  `CREATE TRIGGER projetos_sincronizar_objetivos
    AFTER INSERT OR UPDATE OF objetivos ON projetos_publicos
    FOR EACH ROW EXECUTE FUNCTION instituto.sincronizar_objetivos_projeto()`,
];

module.exports = {normalizedTables, normalizationStatements};
