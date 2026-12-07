// Adaptador que oferece a interface do Cloudflare D1 (env.DB) sobre o PostgreSQL.
// Etapa 3.1 da migração (docs/ROADMAP.md). Permite que worker/*.js rode no Supabase
// sem reescrever as regras de negócio. Não é usado pelo Worker atual do ChatGPT Sites.
//
// `executor` é qualquer objeto com:
//   query(text, params)  → Promise<{rows, fields, affectedRows}>
//   transaction(fn)      → Promise<resultado de fn(executorDaTransacao)>
// Nos testes o executor usa PGlite; em produção usará o driver Postgres da Edge Function.

import {translateSql} from './pg-dialect.js';

// Tipos do Postgres que chegam como texto ou BigInt e que o código espera como número.
const NUMERIC_TYPES = new Set([20, 21, 23, 700, 701, 1700]);
const CAST_RETRY_CODES = new Set(['42P18', '42804', '42883', '42725']);
const castCache = new Set();
const untargetedCache = new Set();
const CONFLICT_TARGET = /\bON\s+CONFLICT\s*\([^)]*\)\s*DO\s+NOTHING\b/i;
const stripConflictTarget = text => text.replace(CONFLICT_TARGET, 'ON CONFLICT DO NOTHING');

// O código do servidor reconhece algumas falhas pelo texto da mensagem do SQLite
// (ex.: worker/crm.js responde 409 para "UNIQUE constraint failed").
// Por isso os códigos do Postgres são convertidos para as mesmas mensagens.
const SQLITE_MESSAGES = {
  '23505': 'UNIQUE constraint failed',
  '23503': 'FOREIGN KEY constraint failed',
  '23514': 'CHECK constraint failed',
  '23502': 'NOT NULL constraint failed',
};

export class D1PostgresError extends Error {
  constructor(error) {
    const prefix = SQLITE_MESSAGES[error?.code];
    const detail = error?.constraint || error?.message || String(error);
    super(prefix ? `${prefix}: ${detail}` : (error?.message || String(error)));
    this.name = 'D1PostgresError';
    this.code = error?.code;
    this.cause = error;
  }
}

function bindValue(value) {
  if (value === undefined) throw new D1PostgresError(new Error('D1_TYPE_ERROR: valor undefined não pode ser enviado ao banco'));
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'bigint') return value.toString();
  return value;
}

function castFor(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? '::bigint' : '::double precision';
  if (typeof value === 'string') return '::text';
  return '';
}

function withCasts(text, params) {
  return text.replace(/\$(\d+)\b/g, (all, n) => all + castFor(params[Number(n) - 1]));
}

function normalizeRows(result) {
  const numeric = new Set((result.fields || []).filter(f => NUMERIC_TYPES.has(f.dataTypeID)).map(f => f.name));
  return (result.rows || []).map(row => {
    const out = {};
    for (const [key, value] of Object.entries(row)) {
      if (value === null || value === undefined) out[key] = null;
      else if (typeof value === 'bigint') out[key] = Number(value);
      else if (typeof value === 'boolean') out[key] = value ? 1 : 0;
      else if (numeric.has(key) && typeof value === 'string') out[key] = Number(value);
      else if (value instanceof Date) out[key] = value.toISOString();
      else if (typeof value === 'object' && !(value instanceof Uint8Array)) out[key] = JSON.stringify(value);
      else out[key] = value;
    }
    return out;
  });
}

// Executa uma instrução. Dentro de transação usa SAVEPOINT para poder repetir a tentativa
// com conversões explícitas de tipo sem abortar a transação inteira.
export async function executeStatement(executor, sql, args, {inTransaction = false} = {}) {
  const translated = translateSql(sql);
  const {params} = translated;
  if (args.length !== params) throw new D1PostgresError(new Error(`D1_RANGE_ERROR: ${params} parâmetro(s) esperado(s), ${args.length} recebido(s)`));
  const values = args.map(bindValue);
  // changes() do SQLite: linhas alteradas pelo último INSERT/UPDATE/DELETE nesta conexão/transação.
  let text = translated.usesChanges
    ? translated.text.replace(/\u0001CHANGES\u0001/g, '(' + Number(executor.lastChanges || 0) + ')')
    : translated.text;
  // ON CONFLICT(nome) DO NOTHING sobre coluna "sem distinção de maiúsculas": no Postgres a unicidade
  // é um índice em lower(nome), que não casa com o alvo (nome). Sem alvo, qualquer conflito é ignorado.
  if (untargetedCache.has(sql)) text = stripConflictTarget(text);
  const attempt = async useCasts => {
    let result;
    try {
      result = await executor.query(useCasts ? withCasts(text, values) : text, values);
    } catch (error) {
      if (translated.ignoreUnique && error?.code === '23505') result = {rows: [], fields: [], affectedRows: 0};
      else throw error;
    }
    if (translated.writes) executor.lastChanges = result.affectedRows ?? 0;
    return result;
  };
  const guarded = async useCasts => {
    if (!inTransaction) return attempt(useCasts);
    await executor.query('SAVEPOINT d1_stmt');
    try {
      const result = await attempt(useCasts);
      await executor.query('RELEASE SAVEPOINT d1_stmt');
      return result;
    } catch (error) {
      await executor.query('ROLLBACK TO SAVEPOINT d1_stmt');
      throw error;
    }
  };
  try {
    if (castCache.has(sql)) return await guarded(true);
    try {
      return await guarded(false);
    } catch (error) {
      if (error?.code === '42P10' && CONFLICT_TARGET.test(text)) {
        untargetedCache.add(sql);
        text = stripConflictTarget(text);
        return await guarded(false);
      }
      if (!CAST_RETRY_CODES.has(error?.code)) throw error;
      const result = await guarded(true);
      castCache.add(sql);
      return result;
    }
  } catch (error) {
    throw error instanceof D1PostgresError ? error : new D1PostgresError(error);
  }
}

class PreparedStatement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new PreparedStatement(this.db, this.sql, args); }
  async _exec(executor = this.db.executor, options) { return executeStatement(executor, this.sql, this.args, options); }
  async all() {
    const result = await this._exec();
    return {success: true, results: normalizeRows(result), meta: {changes: result.affectedRows ?? 0}};
  }
  async first(column) {
    const row = normalizeRows(await this._exec())[0] ?? null;
    if (column === undefined) return row;
    return row ? (row[column] ?? null) : null;
  }
  async run() {
    const result = await this._exec();
    return {success: true, results: normalizeRows(result), meta: {changes: result.affectedRows ?? 0}};
  }
  async raw() {
    return normalizeRows(await this._exec()).map(row => Object.values(row));
  }
}

export function createD1Database(executor) {
  const db = {
    executor,
    prepare(sql) { return new PreparedStatement(db, sql); },
    async batch(statements) {
      return executor.transaction(async tx => {
        const output = [];
        for (const statement of statements) {
          const result = await statement._exec(tx, {inTransaction: true});
          output.push({success: true, results: normalizeRows(result), meta: {changes: result.affectedRows ?? 0}});
        }
        return output;
      });
    },
    async exec(sql) { await executor.query(sql); return {count: 1}; },
  };
  return db;
}

export {normalizeRows};
