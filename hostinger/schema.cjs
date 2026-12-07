const {DatabaseSync} = require('node:sqlite');
const {readdirSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {normalizedTables, normalizationStatements} = require('./normalization.cjs');

const identifier = (name) => '"' + name.replaceAll('"', '""') + '"';
const schemaName = 'instituto';

function portableSchema(migrations) {
  const sqlite = new DatabaseSync(':memory:');
  try {
    for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
      sqlite.exec(readFileSync(join(migrations, file), 'utf8'));
    }
    const definitions = sqlite.prepare(
      'SELECT name,sql,type FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid'
    ).all();
    const tables = {};
    const statements = ['CREATE SCHEMA ' + schemaName, 'SET LOCAL search_path = ' + schemaName];
    const constraints = [];
    for (const {name, sql} of definitions.filter(item => item.type === 'table')) {
      const fields = sqlite.prepare('PRAGMA table_info(' + identifier(name) + ')').all();
      tables[name] = {
        columns: fields.map(field => field.name),
        primaryKey: fields.filter(field => field.pk).sort((a, b) => a.pk - b.pk).map(field => field.name),
        foreignKeys: [...new Set(sqlite.prepare('PRAGMA foreign_key_list(' + identifier(name) + ')')
          .all().map(field => field.table))],
      };
      let declaration = sql.replace(/(\w+) (TEXT(?: PRIMARY KEY)?(?: NOT NULL)?(?: UNIQUE)?) REFERENCES (\w+\(\w+\)(?: ON DELETE CASCADE)?)/g,
        (_match, column, type, target) => {
          constraints.push('ALTER TABLE ' + identifier(name) + ' ADD FOREIGN KEY (' + identifier(column) + ') REFERENCES ' + target);
          return column + ' ' + type;
        });
      declaration = declaration.replace('expira_em INTEGER', 'expira_em BIGINT')
        .replace('nome TEXT NOT NULL UNIQUE COLLATE NOCASE', 'nome TEXT NOT NULL');
      statements.push(declaration);
    }
    statements.push(...constraints, 'CREATE UNIQUE INDEX crm_servicos_nome ON crm_servicos (lower(nome))');
    statements.push(...definitions.filter(item => item.type === 'index').map(item => item.sql));
    const trigger = definitions.find(item => item.name === 'cadastros_preservar_formulario');
    const when = trigger?.sql.match(/\bWHEN\b([\s\S]+?)\bBEGIN\b/)?.[1];
    if (!when) throw new Error('Restrição da ficha original ausente no esquema.');
    statements.push(
      'CREATE FUNCTION json_valid(value text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog AS $$ ' +
      'BEGIN PERFORM value::jsonb; RETURN value IS NOT NULL; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END; $$',
      'CREATE FUNCTION json_tree(value text) RETURNS TABLE(atom text) LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$ ' +
      "SELECT element #>> '{}' FROM jsonb_path_query(value::jsonb, 'strict $.**') AS element " +
      "WHERE jsonb_typeof(element) NOT IN ('object','array','null'); $$",
      'CREATE FUNCTION preservar_formulario() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$ ' +
      'BEGIN IF ' + when.replaceAll(' IS NOT ', ' IS DISTINCT FROM ') +
      " THEN RAISE EXCEPTION 'formulario_original_somente_leitura'; END IF; RETURN NEW; END; $$",
      'CREATE TRIGGER cadastros_preservar_formulario BEFORE UPDATE ON cadastros ' +
      'FOR EACH ROW EXECUTE FUNCTION preservar_formulario()',
      ...normalizationStatements,
      'REVOKE ALL ON SCHEMA instituto FROM PUBLIC'
    );
    const protectedTables = [...Object.keys(tables), ...normalizedTables];
    statements.push(...protectedTables.map(table => 'ALTER TABLE ' + identifier(table) + ' ENABLE ROW LEVEL SECURITY'));
    return {tables, protectedTables, statements};
  } finally {
    sqlite.close();
  }
}

module.exports = {identifier, portableSchema, schemaName};
