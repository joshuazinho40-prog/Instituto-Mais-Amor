// Executor PostgreSQL (driver `pg`) para o adaptador worker/d1-postgres.js.
// Usado pelo servidor Node na Hostinger (DECISOES D-012). Conecta com o usuário do servidor
// (papel `instituto_servidor`), nunca com o usuário administrador do Supabase.
//
// Interface exigida por d1-postgres.js:
//   query(text, params)  → {rows, fields, affectedRows}
//   transaction(fn)      → executa fn(executorDaTransacao) entre BEGIN e COMMIT (ROLLBACK em erro)

import pg from 'pg';

const toResult = result => ({rows: result.rows, fields: result.fields, affectedRows: result.rowCount ?? 0});

// `pool` é qualquer objeto com connect() e query() no formato do pg.Pool (permite testes).
export function createPgExecutor(pool) {
  return {
    async query(text, params) { return toResult(await pool.query(text, params)); },
    async transaction(fn) {
      const client = await pool.connect();
      const tx = {query: async (text, params) => toResult(await client.query(text, params))};
      try {
        await client.query('BEGIN');
        const output = await fn(tx);
        await client.query('COMMIT');
        return output;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* a conexão será descartada abaixo */ }
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

// Cria o pool a partir de DATABASE_URL (pooler do Supabase em modo sessão, porta 5432).
// O schema `instituto` é definido em cada conexão nova; o servidor não depende de `public`.
// TLS: com `ca` (certificado raiz do Supabase, baixado no painel em Database > Settings) o
// certificado do servidor é verificado. Sem ele a conexão continua cifrada, mas sem verificação
// de identidade do servidor; por isso DEPLOY.md pede o certificado em produção.
export function createPgPool(connectionString, {max = 5, ca} = {}) {
  if (!connectionString) throw new Error('DATABASE_URL não configurada.');
  const pool = new pg.Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString) ? false : ca ? {ca, rejectUnauthorized: true} : {rejectUnauthorized: false},
  });
  pool.on('connect', client => { client.query('SET search_path TO instituto').catch(() => {}); });
  return pool;
}
