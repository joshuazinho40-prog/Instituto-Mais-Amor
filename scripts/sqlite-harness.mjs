// Banco SQLite em memória para os testes, com espelhamento opcional em PostgreSQL.
//
// Sem variáveis de ambiente: exporta o DatabaseSync original do Node (comportamento idêntico ao anterior).
// Com IMA_PG_SHADOW=1: cada comando executado no SQLite é repetido, na mesma ordem, num PostgreSQL
// em memória (PGlite) com o schema real do Supabase (supabase/migrations/*.sql), passando pelo
// adaptador worker/d1-postgres.js. Os resultados são comparados e as divergências vão para
// output/pg-shadow/<suite>.json. O SQLite continua sendo a fonte dos resultados usados pelos testes.
// Com IMA_PG_SHADOW_STRICT=1 a suíte falha se houver divergência.

import {DatabaseSync as NativeDatabaseSync} from 'node:sqlite';

const enabled = process.env.IMA_PG_SHADOW === '1';
let Exported = NativeDatabaseSync;

if (enabled) {
  const {PGlite} = await import('@electric-sql/pglite');
  const {executeStatement, normalizeRows} = await import('../worker/d1-postgres.js');
  const {translateSql} = await import('../worker/pg-dialect.js');
  const {readFileSync, readdirSync, mkdirSync, writeFileSync} = await import('node:fs');
  const path = await import('node:path');

  const suite = path.basename(process.argv[1] || 'teste', '.mjs');
  const migrations = readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()
    .map(f => readFileSync('supabase/migrations/' + f, 'utf8'));
  const report = {suite, comandos: 0, iguais: 0, ignorados: 0, divergencias: {}};
  const shadows = [];
  const nativePrepare = NativeDatabaseSync.prototype.prepare;
  const nativeExec = NativeDatabaseSync.prototype.exec;

  const short = (value, size = 400) => {
    let text;
    try { text = JSON.stringify(value, (k, v) => (typeof v === 'bigint' ? Number(v) : v)); } catch { text = String(value); }
    return text && text.length > size ? text.slice(0, size) + '…' : text;
  };
  const record = (kind, sql, details) => {
    const key = kind + ' :: ' + sql.replace(/\s+/g, ' ').trim().slice(0, 500);
    const entry = report.divergencias[key] ||= {tipo: kind, sql: sql.replace(/\s+/g, ' ').trim().slice(0, 500), vezes: 0, exemplo: details};
    entry.vezes++;
  };

  const canonical = value => {
    if (value === undefined || value === null) return null;
    if (typeof value === 'bigint') return Number(value);
    if (typeof value === 'string' && /^\s*[[{]/.test(value)) {
      try { return {json: sortKeys(JSON.parse(value))}; } catch { return value; }
    }
    return value;
  };
  const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;
  const sameValue = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
  const looseValue = (a, b) => {
    const x = canonical(a), y = canonical(b);
    return x !== null && y !== null && typeof x !== typeof y && String(x) === String(y);
  };

  // A ordem é garantida só se houver ORDER BY fora de parênteses terminando em id (ex.: `ORDER BY data,id`).
  const orderIsTotal = sql => {
    let depth = 0, top = '';
    for (const ch of sql.replace(/'(?:[^']|'')*'/g, "''")) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0) top += ch;
    }
    const m = /\bORDER\s+BY\s+([\s\S]*?)(?:\bLIMIT\b|$)/i.exec(top);
    if (!m) return false;
    const last = m[1].split(',').pop().trim().replace(/\s+(ASC|DESC)$/i, '');
    return /^(\w+\.)?id$/i.test(last);
  };

  // Compara uma linha. Devolve null quando igual ou o tipo de divergência.
  const compareRow = (lite, pg) => {
    if (!lite && !pg) return null;
    if (!lite || !pg) return 'linhas';
    const lk = Object.keys(lite), pk = Object.keys(pg);
    if (lk.join() !== pk.join()) {
      const lower = keys => keys.map(k => k.toLowerCase()).sort().join();
      return lower(lk) === lower(pk) ? 'nome-de-coluna' : 'colunas';
    }
    let kind = null;
    for (const k of lk) {
      if (sameValue(lite[k], pg[k])) continue;
      if (looseValue(lite[k], pg[k])) { kind ||= 'tipo'; continue; }
      return 'valores';
    }
    return kind;
  };

  class Shadow {
    constructor(sqlite) {
      this.sqlite = sqlite;
      this.inTransaction = false;
      this.queue = Promise.resolve();
      this.pg = new PGlite();
      this.ready = (async () => {
        for (const sql of migrations) await this.pg.exec(sql);
        await this.pg.exec('SET search_path TO instituto, public');
        // Comandos espelhados rodam com o papel do servidor (migração 20261204000000_acesso_servidor.sql),
        // o que prova que os privilégios concedidos bastam para todo o código do servidor.
        await this.pg.exec('SET ROLE instituto_servidor');
        this.executor = {query: (text, params) => this.pg.query(text, params)};
        const rows = await this.pg.query("SELECT table_name, string_agg(column_name, ',') AS cols FROM information_schema.columns WHERE table_schema='instituto' GROUP BY table_name");
        this.columns = new Map(rows.rows.map(r => [r.table_name, new Set(r.cols.split(','))]));
      })();
      shadows.push(this);
    }
    enqueue(job) {
      this.queue = this.queue.then(() => this.ready).then(job).catch(error => record('erro-do-espelho', 'harness', {erro: String(error?.stack || error)}));
    }
    // Copia o estado atual do SQLite para o Postgres (usado após carregar migrações SQLite).
    snapshot() {
      const tables = nativePrepare.call(this.sqlite, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
      const data = tables.map(name => ({name, rows: nativePrepare.call(this.sqlite, `SELECT * FROM "${name}"`).all()}));
      this.enqueue(async () => {
        // A cópia do estado é tarefa de administração (desliga gatilhos), feita fora do papel do servidor.
        await this.executor.query('RESET ROLE');
        await this.executor.query('SET session_replication_role = replica');
        for (const {name, rows} of data) {
          const cols = this.columns.get(name);
          if (!cols) { if (rows.length) record('tabela-ausente-no-postgres', name, {linhas: rows.length}); continue; }
          await this.executor.query(`DELETE FROM "${name}"`);
          for (const row of rows) {
            const keys = Object.keys(row).filter(k => cols.has(k));
            await this.executor.query(`INSERT INTO "${name}"(${keys.map(k => `"${k}"`).join(',')}) VALUES(${keys.map((_, i) => '$' + (i + 1)).join(',')})`,
              keys.map(k => (typeof row[k] === 'bigint' ? Number(row[k]) : row[k])));
          }
        }
        await this.executor.query('SET session_replication_role = origin');
        if (this.columns.has('cadastros')) await this.executor.query('UPDATE cadastros SET dados_formulario=dados_formulario');
        if (this.columns.has('projetos_publicos')) await this.executor.query('UPDATE projetos_publicos SET objetivos=objetivos');
        await this.executor.query('SET ROLE instituto_servidor');
      });
    }
    mirrorExec(sql) {
      const text = sql.trim();
      if (/^PRAGMA\b/i.test(text)) return;
      if (/\b(CREATE|ALTER|DROP)\s+(TABLE|INDEX|UNIQUE|TRIGGER|VIEW)\b/i.test(text)) { this.snapshot(); return; }
      const control = /^(BEGIN|COMMIT|END|ROLLBACK)\b/i.exec(text);
      if (control) {
        const word = control[1].toUpperCase();
        this.inTransaction = word === 'BEGIN';
        this.enqueue(() => this.executor.query(word === 'END' ? 'COMMIT' : word));
        return;
      }
      report.comandos++;
      this.enqueue(async () => {
        try { await this.pg.exec(translateSql(text).text); report.iguais++; }
        catch (error) { record('erro-no-postgres', text, {erro: error.message}); }
      });
    }
    mirrorStatement(sql, method, args, liteResult, liteError) {
      report.comandos++;
      const inTransaction = this.inTransaction;
      const isQuery = /^\s*(SELECT|WITH)\b/i.test(sql) || /\bRETURNING\b/i.test(sql);
      this.enqueue(async () => {
        if (args.some(a => a !== null && typeof a === 'object')) { report.ignorados++; record('parametros-nomeados', sql, {}); return; }
        let pgResult, pgError;
        try { pgResult = await executeStatement(this.executor, sql, args, {inTransaction}); }
        catch (error) { pgError = error; }
        let translated = '';
        try { translated = translateSql(sql).text; } catch (error) { translated = 'ERRO: ' + error.message; }
        const details = extra => ({traduzido: translated.slice(0, 500), argumentos: short(args, 200), ...extra});
        if (liteError && pgError) { report.iguais++; return; }
        if (pgError) return record('erro-no-postgres', sql, details({erro: pgError.message, codigo: pgError.code}));
        if (liteError) return record('postgres-aceitou-o-que-sqlite-recusou', sql, details({erroSqlite: liteError.message}));
        if (method === 'run') {
          if (isQuery) { report.iguais++; return; }
          const a = Number(liteResult?.changes ?? 0), b = Number(pgResult.affectedRows ?? 0);
          if (a === b) { report.iguais++; return; }
          return record('linhas-afetadas', sql, details({sqlite: a, postgres: b}));
        }
        const pgRows = normalizeRows(pgResult);
        if (method === 'get') {
          const kind = compareRow(liteResult ?? null, pgRows[0] ?? null);
          if (!kind) { report.iguais++; return; }
          return record(kind, sql, details({sqlite: short(liteResult), postgres: short(pgRows[0])}));
        }
        const lite = liteResult || [];
        if (lite.length !== pgRows.length) return record('quantidade-de-linhas', sql, details({sqlite: lite.length, postgres: pgRows.length}));
        let kind = null;
        for (let i = 0; i < lite.length && kind !== 'valores'; i++) {
          const k = compareRow(lite[i], pgRows[i]);
          if (k && (!kind || k !== 'tipo')) kind = k;
        }
        if (kind === 'valores' || kind === 'linhas') {
          const bag = rows => rows.map(r => JSON.stringify(sortKeys(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, canonical(v)]))))).sort().join('\n');
          if (bag(lite) === bag(pgRows)) kind = 'ordem';
        }
        if (!kind) { report.iguais++; return; }
        // Sem ORDER BY no nível principal (ou com ORDER BY que não termina num campo único, como id),
        // nenhum banco garante a ordem entre linhas empatadas. Só informativo.
        if (kind === 'ordem' && !orderIsTotal(sql)) {
          report.ordemIndefinida = (report.ordemIndefinida || 0) + 1; report.iguais++;
          (report.consultasSemOrderBy ||= new Set()).add(sql.replace(/\s+/g, ' ').trim().slice(0, 200));
          return;
        }
        record(kind, sql, details({sqlite: short(lite.slice(0, 3)), postgres: short(pgRows.slice(0, 3))}));
      });
    }
  }

  // Cada PGlite ocupa centenas de MB. Suítes que criam muitos bancos (ex.: cenários de concorrência
  // do test-crm) só têm os primeiros espelhados; os demais rodam apenas no SQLite e são contados.
  const maxShadows = Number(process.env.IMA_PG_SHADOW_MAX || 2);
  const shadowOf = new WeakMap();
  Exported = class ShadowDatabaseSync extends NativeDatabaseSync {
    constructor(...args) {
      super(...args);
      if (shadows.length < maxShadows) shadowOf.set(this, new Shadow(this));
      else report.bancosNaoEspelhados = (report.bancosNaoEspelhados || 0) + 1;
    }
    exec(sql) {
      const result = nativeExec.call(this, sql);
      shadowOf.get(this)?.mirrorExec(sql);
      return result;
    }
    prepare(sql) {
      const statement = nativePrepare.call(this, sql);
      const shadow = shadowOf.get(this);
      if (!shadow) return statement;
      return new Proxy(statement, {
        get(target, prop) {
          if (prop === 'get' || prop === 'all' || prop === 'run') {
            return (...args) => {
              let result, error;
              try { result = target[prop](...args); } catch (e) { error = e; }
              // Cópia imediata: o código do servidor pode alterar o objeto devolvido antes da comparação.
              shadow.mirrorStatement(sql, prop, args.map(a => (a instanceof Uint8Array ? a : structuredClone(a))), result === undefined ? undefined : structuredClone(result), error);
              if (error) throw error;
              return result;
            };
          }
          const value = Reflect.get(target, prop);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    }
  };

  let finished = false;
  process.on('beforeExit', async () => {
    if (finished) return;
    finished = true;
    await Promise.all(shadows.map(s => s.queue));
    const items = Object.values(report.divergencias).sort((a, b) => b.vezes - a.vezes);
    const byKind = {};
    for (const item of items) byKind[item.tipo] = (byKind[item.tipo] || 0) + 1;
    mkdirSync('output/pg-shadow', {recursive: true});
    writeFileSync(`output/pg-shadow/${suite}.json`, JSON.stringify({...report, consultasSemOrderBy: [...(report.consultasSemOrderBy || [])], divergencias: items}, null, 2));
    const summary = items.length ? Object.entries(byKind).map(([k, v]) => `${k}=${v}`).join(' ') : 'nenhuma';
    let info = report.ordemIndefinida ? ` (informativo: ${report.ordemIndefinida} consulta(s) sem ORDER BY com ordem diferente)` : '';
    if (report.bancosNaoEspelhados) info += ` (${report.bancosNaoEspelhados} banco(s) extra(s) não espelhado(s))`;
    console.log(`PG-SHADOW ${suite}: ${report.comandos} comandos, ${report.iguais} iguais, ${report.ignorados} ignorados; divergências distintas: ${summary}${info}`);
    if (items.length && process.env.IMA_PG_SHADOW_STRICT === '1') process.exitCode = 1;
  });
}

export const DatabaseSync = Exported;
