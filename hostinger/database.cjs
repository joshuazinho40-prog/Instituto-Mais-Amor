const {Pool, types} = require('pg');

// Keep SQLite's result shape for the shared handlers. Application integers fit
// in JavaScript's safe range, including timestamps and aggregate counts.
function number(value) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new RangeError('Inteiro fora do intervalo suportado.');
  return parsed;
}

function poolFor(connectionString, ssl) {
  return new Pool({
    connectionString, ssl, max: 5, connectionTimeoutMillis: 8_000,
    types: {getTypeParser: (oid, format) => oid === 20 ? number : types.getTypeParser(oid, format)},
  });
}

function postgresSql(sql, values, previousChanges) {
  const insertOrIgnore = /^INSERT OR IGNORE\b/i.test(sql);
  const updateOrIgnore = /^UPDATE OR IGNORE\b/i.test(sql);
  const args = [];
  let binding = 0;
  const translated = sql
    .replace(/^INSERT OR IGNORE\b/i, 'INSERT')
    .replace(/^UPDATE OR IGNORE\b/i, 'UPDATE')
    .replace(/(\b[\w.]+)\s*=\s*\? COLLATE NOCASE/g, 'lower($1)=lower(?::text)')
    .replace(/(\b[\w.]+) COLLATE NOCASE/g, 'lower($1)')
    .replace(/\?\s+IS NULL/g, '?::text IS NULL')
    .replace(/CASE WHEN \? THEN/g, 'CASE WHEN ?::integer <> 0 THEN')
    .replace(/json_object\(([^()]*)\)/g, 'json_build_object($1)::text')
    .replace(/json_group_array\(([^()]*)\)/g, "COALESCE(json_agg($1),'[]'::json)::text")
    .replace(/date\('now','-3 hours'\)/g, "(CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date::text")
    .replace(/date\(([\w.]+),'-3 hours'\)/g, "($1::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date::text")
    .replace(/strftime\('%Y-%m',([\w.]+),'-3 hours'\)/g, "to_char($1::timestamptz AT TIME ZONE 'America/Sao_Paulo','YYYY-MM')")
    .replace(/lower\(hex\(randomblob\(16\)\)\)/g, "replace(gen_random_uuid()::text,'-','')")
    .replace(/'(?:[^']|'')*'|"(?:""|[^"])*"|\?|\bchanges\(\)|\bLIKE\b/gi, (token) => {
      if (token === '?') {
        args.push(values[binding++]);
        return '$' + args.length;
      }
      if (token.toLowerCase() === 'changes()') {
        if (previousChanges === undefined) throw new Error('A contagem exige uma transação.');
        args.push(previousChanges);
        return '$' + args.length + '::integer';
      }
      return token.toUpperCase() === 'LIKE' ? 'ILIKE' : token;
    });
  if (binding !== values.length) throw new Error('Número de parâmetros inválido.');
  return {sql: translated + (insertOrIgnore ? ' ON CONFLICT DO NOTHING' : ''), args, updateOrIgnore};
}

function mappedError(error) {
  if (error.code === '23505') return new Error('UNIQUE constraint failed', {cause: error});
  if (error.code === '23503') return new Error('FOREIGN KEY constraint failed', {cause: error});
  return error;
}

function database(pool) {
  async function execute(client, statement, previousChanges) {
    const {sql, args, updateOrIgnore} = postgresSql(statement.sql, statement.values, previousChanges);
    if (updateOrIgnore && client === pool) throw new Error('A atualização exige uma transação.');
    if (updateOrIgnore) await client.query('SAVEPOINT optional_update');
    try {
      const result = await client.query(sql, args);
      if (updateOrIgnore) await client.query('RELEASE SAVEPOINT optional_update');
      // D1 exposes SQLite booleans as integers.
      const results = result.rows.map(row => Object.fromEntries(Object.entries(row).map(
        ([key, value]) => [key, typeof value === 'boolean' ? Number(value) : value]
      )));
      return {results, meta: {changes: result.rowCount ?? result.affectedRows ?? 0}};
    } catch (error) {
      if (updateOrIgnore && error.code === '23505') {
        await client.query('ROLLBACK TO SAVEPOINT optional_update');
        await client.query('RELEASE SAVEPOINT optional_update');
        return {results: [], meta: {changes: 0}};
      }
      throw mappedError(error);
    }
  }

  return {
    prepare(sql) {
      const statement = {sql, values: []};
      return {
        statement,
        bind(...values) {
          statement.values = values;
          return this;
        },
        async first() {
          return (await execute(pool, statement)).results[0] ?? null;
        },
        all: () => execute(pool, statement),
        run: () => execute(pool, statement),
      };
    },
    async batch(queries) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const results = [];
        for (const {statement} of queries) {
          results.push(await execute(client, statement, results.at(-1)?.meta.changes ?? 0));
        }
        await client.query('COMMIT');
        return results;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

module.exports = {database, poolFor};
