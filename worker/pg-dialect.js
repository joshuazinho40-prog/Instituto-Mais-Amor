// Tradução do SQL escrito para SQLite/D1 para PostgreSQL (Supabase).
// Etapa 3.1 da migração (docs/ROADMAP.md). Não é usado pelo Worker atual do ChatGPT Sites;
// será usado pelo adaptador `d1-postgres.js` quando o servidor rodar sobre o Supabase.
//
// Regras aplicadas (somente fora de textos entre aspas):
//  - `?`                      → `$1`, `$2`, ...
//  - `LIKE`                   → `ILIKE` (no SQLite o LIKE ignora maiúsculas/minúsculas)
//  - `x=? COLLATE NOCASE`     → `lower(x)=lower(?)`;  `x COLLATE NOCASE` → `lower(x)`
//  - `INSERT OR IGNORE INTO`  → `INSERT INTO ... ON CONFLICT DO NOTHING`
//  - `lower(hex(randomblob(16)))` → identificador aleatório de 32 caracteres hexadecimais
//  - `date(...)`, `strftime(...)` → funções `sqlite_date`/`sqlite_strftime`
//    (migração supabase/migrations/20261203000100_sqlite_compat.sql)
//  - `json_object(...)`       → `json_build_object(...)::text`
//  - `json_group_array(x)`    → `coalesce(json_agg(x)::text,'[]')`
//  - apelidos com maiúsculas (`AS totalGeral`) recebem aspas para não virarem minúsculas.
//  - `DO UPDATE SET x=x+1`    → `DO UPDATE SET x=tabela.x+1`
//  - `changes()`              → marcador preenchido pelo adaptador (linhas alteradas no comando anterior)
//  - `UPDATE OR IGNORE`       → `UPDATE`; o adaptador converte violação de unicidade em 0 linhas alteradas
//  - `WHERE 1`, `AND 0`       → `WHERE TRUE`, `AND FALSE`

const cache = new Map();

function mask(sql) {
  const literals = [];
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) { j += 2; continue; }
          break;
        }
        j++;
      }
      if (j >= sql.length) throw new Error('pg-dialect: texto entre aspas sem fechamento');
      literals.push(sql.slice(i, j + 1));
      out += '\u0000' + (literals.length - 1) + '\u0000';
      i = j;
    } else if (ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end - 1;
    } else out += ch;
  }
  return {code: out, literals};
}

function unmask(code, literals) {
  return code.replace(/\u0000(\d+)\u0000/g, (_, n) => literals[Number(n)]);
}

// Substitui `name(` ... `)` respeitando parênteses aninhados.
function rewriteCall(code, name, wrap) {
  const re = new RegExp('\\b' + name + '\\s*\\(', 'gi');
  let result = '', last = 0, m;
  while ((m = re.exec(code))) {
    if (m.index > 0 && /[\w.]/.test(code[m.index - 1])) continue;
    let depth = 1, j = re.lastIndex;
    for (; j < code.length && depth; j++) {
      if (code[j] === '(') depth++;
      else if (code[j] === ')') depth--;
    }
    if (depth) throw new Error('pg-dialect: parênteses sem fechamento em ' + name);
    const inner = code.slice(re.lastIndex, j - 1);
    result += code.slice(last, m.index) + wrap(rewriteCall(inner, name, wrap));
    last = j;
    re.lastIndex = j;
  }
  return result + code.slice(last);
}

export function translateSql(sql) {
  const cached = cache.get(sql);
  if (cached) return cached;
  let {code, literals} = mask(sql);

  if (/\bINSERT\s+OR\s+(REPLACE|ABORT|FAIL|ROLLBACK)\b/i.test(code)) {
    throw new Error('pg-dialect: INSERT OR REPLACE/ABORT/FAIL/ROLLBACK não é suportado');
  }
  if (/\bUPDATE\s+OR\s+(REPLACE|ABORT|FAIL|ROLLBACK)\b/i.test(code)) {
    throw new Error('pg-dialect: UPDATE OR REPLACE/ABORT/FAIL/ROLLBACK não é suportado');
  }
  let ignoreConflicts = false, ignoreUnique = false;
  code = code.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, () => { ignoreConflicts = true; return 'INSERT INTO'; });
  // UPDATE OR IGNORE: o adaptador trata a violação de unicidade como "nenhuma linha alterada".
  code = code.replace(/\bUPDATE\s+OR\s+IGNORE\b/gi, () => { ignoreUnique = true; return 'UPDATE'; });

  // `WHERE 1` / `AND 0`: o Postgres exige verdadeiro/falso nas condições.
  code = code.replace(/\b(WHERE|AND|OR|NOT|WHEN)(\s+)([01])(?=\s*(?:$|\)|;|\b(?:AND|OR|ORDER|GROUP|LIMIT|THEN|RETURNING|HAVING)\b))/gi,
    (all, word, space, digit) => word + space + (digit === '1' ? 'TRUE' : 'FALSE'));

  code = code.replace(/([\w.]+)\s*=\s*\?\s+COLLATE\s+NOCASE\b/gi, 'lower($1)=lower(?)');
  code = code.replace(/([\w.]+)\s+COLLATE\s+NOCASE\b/gi, 'lower($1)');
  if (/\bCOLLATE\s+NOCASE\b/i.test(code)) throw new Error('pg-dialect: uso de COLLATE NOCASE não reconhecido');

  code = code.replace(/\b(NOT\s+)?LIKE\b/gi, (_, not) => (not ? 'NOT ' : '') + 'ILIKE');

  code = code.replace(/lower\s*\(\s*hex\s*\(\s*randomblob\s*\(\s*16\s*\)\s*\)\s*\)/gi, "replace(gen_random_uuid()::text,'-','')");
  if (/\brandomblob\b/i.test(code)) throw new Error('pg-dialect: randomblob não reconhecido');

  code = rewriteCall(code, 'json_group_array', inner => `coalesce(json_agg(${inner})::text,'[]')`);
  code = rewriteCall(code, 'json_object', inner => `json_build_object(${inner})::text`);
  code = rewriteCall(code, 'strftime', inner => `sqlite_strftime(${inner})`);
  code = rewriteCall(code, 'date', inner => `sqlite_date(${inner})`);
  code = rewriteCall(code, 'datetime', inner => `sqlite_datetime(${inner})`);

  // Só apelidos com letras maiúsculas E minúsculas (ex.: totalGeral). Tipos como TEXT/INTEGER ficam intactos.
  code = code.replace(/\bAS\s+([A-Za-z_]\w*)/g, (all, alias) => (/[A-Z]/.test(alias) && /[a-z]/.test(alias) ? `AS "${alias}"` : all));

  // ON CONFLICT ... DO UPDATE SET x=x+1: no Postgres o `x` à direita é ambíguo; qualifica com a tabela.
  const upsert = /\bINSERT\s+INTO\s+(\w+)[\s\S]*?\bDO\s+UPDATE\s+SET\b/i.exec(code);
  if (upsert) {
    const table = upsert[1];
    const start = upsert.index + upsert[0].length;
    const tail = code.slice(start);
    const stop = tail.search(/\b(WHERE|RETURNING)\b/i);
    const clause = stop === -1 ? tail : tail.slice(0, stop);
    const targets = new Set([...clause.matchAll(/(?:^|,)\s*(\w+)\s*=/g)].map(m => m[1].toLowerCase()));
    const fixed = clause.replace(/(^|,)(\s*\w+\s*=)([^,]*)/g, (all, sep, lhs, rhs) =>
      sep + lhs + rhs.replace(/(^|[^\w.$])(\w+)\b(?!\s*\()/g, (m, before, word) =>
        (targets.has(word.toLowerCase()) ? before + table + '.' + word : m)));
    code = code.slice(0, start) + fixed + (stop === -1 ? '' : tail.slice(stop));
  }

  // changes(): o adaptador substitui pelo número de linhas alteradas no comando anterior.
  const usesChanges = /\bchanges\s*\(\s*\)/i.test(code);
  code = code.replace(/\bchanges\s*\(\s*\)/gi, '\u0001CHANGES\u0001');

  // `SELECT 1 FROM`: o SQLite chama a coluna de "1"; o Postgres, de "?column?".
  code = code.replace(/\bSELECT\s+1\s+FROM\b/gi, 'SELECT 1 AS "1" FROM');

  let count = 0;
  code = code.replace(/\?/g, () => '$' + (++count));

  if (ignoreConflicts && !/\bON\s+CONFLICT\b/i.test(code)) {
    const returning = code.search(/\bRETURNING\b/i);
    const body = code.replace(/[\s;]+$/, '');
    code = returning === -1 ? body + ' ON CONFLICT DO NOTHING' : code.slice(0, returning) + 'ON CONFLICT DO NOTHING ' + code.slice(returning);
  }

  const translated = {text: unmask(code, literals), params: count, usesChanges, ignoreUnique, writes: /^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql)};
  cache.set(sql, translated);
  return translated;
}
