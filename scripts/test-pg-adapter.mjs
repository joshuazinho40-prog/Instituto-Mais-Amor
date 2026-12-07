// Testes do adaptador D1 → PostgreSQL (worker/d1-postgres.js + worker/pg-dialect.js).
// Etapa 3.1 da migração. Roda num PostgreSQL em memória (PGlite) com o schema real
// (supabase/migrations/*.sql). Não acessa o Supabase nem a internet. Dados fictícios.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createD1Database} from '../worker/d1-postgres.js';
import {translateSql} from '../worker/pg-dialect.js';

// Tradução isolada
assert.equal(translateSql('SELECT * FROM t WHERE a=? AND b LIKE ?').text, 'SELECT * FROM t WHERE a=$1 AND b ILIKE $2');
assert.equal(translateSql("SELECT '?' AS x, CAST(n AS TEXT) AS totalGeral").text, `SELECT '?' AS x, CAST(n AS TEXT) AS "totalGeral"`);
assert.equal(translateSql('INSERT OR IGNORE INTO t(a) VALUES(?)').text, 'INSERT INTO t(a) VALUES($1) ON CONFLICT DO NOTHING');
assert.match(translateSql('INSERT INTO limites(chave,quantidade) VALUES(?,1) ON CONFLICT(chave) DO UPDATE SET quantidade=quantidade+1 RETURNING quantidade').text,
  /SET quantidade=limites\.quantidade\+1 RETURNING quantidade$/);
assert.equal(translateSql('SELECT 1 FROM t WHERE 1 AND x=?').text, 'SELECT 1 AS "1" FROM t WHERE TRUE AND x=$1');
assert.equal(translateSql('SELECT nome FROM t WHERE nome=? COLLATE NOCASE').text, 'SELECT nome FROM t WHERE lower(nome)=lower($1)');
assert.throws(() => translateSql('INSERT OR REPLACE INTO t VALUES(1)'), /não é suportado/);
console.log('PASS: tradução SQLite → PostgreSQL (parâmetros, LIKE, apelidos, upsert, booleanos, NOCASE).');

const pg = new PGlite();
// Papéis que o Supabase já traz (API pública). Simulados para testar a migração de acesso.
await pg.exec('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;');
for (const file of readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()) {
  await pg.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
}
await pg.exec('SET search_path TO instituto, public');
// Todo o teste do adaptador roda com o papel do servidor, como rodará na Edge Function
// (migração 20261204000000_acesso_servidor.sql): prova que os privilégios bastam.
await pg.exec('SET ROLE instituto_servidor');
const executor = {
  query: (text, params) => pg.query(text, params),
  transaction: fn => pg.transaction(tx => fn({query: (text, params) => tx.query(text, params)})),
};
const DB = createD1Database(executor);
const agora = '2026-12-03T12:00:00.000Z';

// first/all/run e normalização de tipos
await DB.prepare("INSERT INTO site_configuracoes(chave,valor) VALUES(?,?)").bind('teste_adaptador', 'a').run();
assert.equal(await DB.prepare('SELECT valor FROM site_configuracoes WHERE chave=?').bind('teste_adaptador').first('valor'), 'a');
assert.deepEqual(await DB.prepare('SELECT 1 FROM site_configuracoes WHERE chave=?').bind('teste_adaptador').first(), {1: 1});
const contagem = await DB.prepare('SELECT count(*) AS total FROM site_configuracoes WHERE chave LIKE ?').bind('TESTE_%').first();
assert.equal(contagem.total, 1, 'LIKE sem distinção de maiúsculas e count() como número');
console.log('PASS: first/all/run, LIKE sem distinção de maiúsculas e números normalizados.');

// Mensagem de erro no formato do SQLite (worker/crm.js responde 409 com base nela)
await assert.rejects(DB.prepare("INSERT INTO site_configuracoes(chave,valor) VALUES(?,?)").bind('teste_adaptador', 'b').run(), /UNIQUE constraint failed/);
await assert.rejects(DB.prepare('SELECT ? AS a').bind().first(), /D1_RANGE_ERROR/);
console.log('PASS: erros convertidos para as mensagens do SQLite.');

// batch(): tudo ou nada
await assert.rejects(DB.batch([
  DB.prepare("UPDATE site_configuracoes SET valor='alterado' WHERE chave=?").bind('teste_adaptador'),
  DB.prepare("INSERT INTO site_configuracoes(chave,valor) VALUES(?,?)").bind('teste_adaptador', 'duplicado'),
]), /UNIQUE constraint failed/);
assert.equal(await DB.prepare('SELECT valor FROM site_configuracoes WHERE chave=?').bind('teste_adaptador').first('valor'), 'a', 'batch com erro não deixa alterações');
const ok = await DB.batch([
  DB.prepare("UPDATE site_configuracoes SET valor='b' WHERE chave=?").bind('teste_adaptador'),
  DB.prepare("INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE changes()=1")
    .bind('aud-adaptador-1', 'teste', 'teste_adaptador', 'teste_adaptador', agora),
  DB.prepare("UPDATE site_configuracoes SET valor='c' WHERE chave=?").bind('inexistente'),
  DB.prepare("INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE changes()=1")
    .bind('aud-adaptador-2', 'teste', 'teste_adaptador', 'inexistente', agora),
]);
assert.deepEqual(ok.map(r => r.meta.changes), [1, 1, 0, 0], 'changes() reflete o comando anterior do mesmo batch');
console.log('PASS: batch() é atômico e changes() acompanha o comando anterior.');

// UPDATE OR IGNORE: conflito de unicidade vira "0 linhas alteradas"
await DB.prepare("INSERT INTO site_configuracoes(chave,valor) VALUES('teste_outro','x')").run();
const ignorado = await DB.prepare('UPDATE OR IGNORE site_configuracoes SET chave=? WHERE chave=?').bind('teste_outro', 'teste_adaptador').run();
assert.equal(ignorado.meta.changes, 0);
assert.equal(await DB.prepare('SELECT valor FROM site_configuracoes WHERE chave=?').bind('teste_adaptador').first('valor'), 'b');
console.log('PASS: UPDATE OR IGNORE ignora conflito de unicidade como no SQLite.');

// Acesso (Etapa 3.2): só o servidor enxerga o schema; RLS nega o resto.
await assert.rejects(pg.query('TRUNCATE auditoria'), /permission denied|must be owner/, 'servidor não pode TRUNCATE');
await assert.rejects(pg.query('CREATE TABLE instituto.intrusa(x int)'), /permission denied/, 'servidor não cria tabelas');
await pg.exec('RESET ROLE');
for (const papel of ['anon', 'authenticated']) {
  await pg.exec(`SET ROLE ${papel}`);
  await assert.rejects(pg.query('SELECT count(*) FROM instituto.cadastros'), /permission denied for schema instituto/, `${papel} não acessa o schema`);
  await assert.rejects(pg.query("SELECT instituto.json_valid('{}')"), /permission denied/, `${papel} não executa funções do schema`);
  await pg.exec('RESET ROLE');
}
// Mesmo que alguém conceda privilégios por engano, RLS sem política para o papel devolve 0 linhas.
await pg.exec('GRANT USAGE ON SCHEMA instituto TO authenticated; GRANT SELECT, INSERT ON instituto.site_configuracoes TO authenticated');
await pg.exec('SET ROLE authenticated');
assert.equal((await pg.query('SELECT count(*)::int AS n FROM instituto.site_configuracoes')).rows[0].n, 0, 'RLS esconde as linhas');
await assert.rejects(pg.query("INSERT INTO instituto.site_configuracoes(chave,valor) VALUES('x','y')"), /row-level security/);
await pg.exec('RESET ROLE');
const semRls = await pg.query("SELECT tablename FROM pg_tables WHERE schemaname='instituto' AND NOT rowsecurity");
assert.equal(semRls.rows.length, 0, 'todas as tabelas com RLS');
const semPolitica = await pg.query("SELECT t.tablename FROM pg_tables t WHERE t.schemaname='instituto' AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='instituto' AND p.tablename=t.tablename AND p.policyname='servidor_acesso')");
assert.equal(semPolitica.rows.length, 0, 'todas as tabelas com a política do servidor');
console.log('PASS: acesso restrito ao papel instituto_servidor (anon/authenticated bloqueados, RLS em todas as tabelas, sem TRUNCATE/DDL).');

await pg.close();
console.log('PASS: adaptador PostgreSQL testado apenas em memória.');
