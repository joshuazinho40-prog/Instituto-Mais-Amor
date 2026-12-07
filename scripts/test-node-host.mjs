// Teste ponta a ponta do servidor Node (host/*.mjs), Etapa 3.3, DECISOES D-012.
// Tudo local e em memória: PostgreSQL em PGlite (schema real, papel instituto_servidor),
// um Supabase FALSO (Auth + Storage) num servidor HTTP local e dados fictícios.
// Não acessa o Supabase real nem a internet.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import worker from '../dist/server/index.js';
import {createD1Database} from '../worker/d1-postgres.js';
import {createPgExecutor} from '../host/pg-executor.mjs';
import {createSupabaseBucket} from '../host/supabase-storage.mjs';
import {createSupabaseAuth, jwtClaims} from '../host/supabase-auth.mjs';
import {createApp, toWebRequest, sendWebResponse} from '../host/app.mjs';

const listen = handler => new Promise(resolve => {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1', () => resolve(server));
});
const readBody = req => new Promise(resolve => { const parts = []; req.on('data', c => parts.push(c)); req.on('end', () => resolve(Buffer.concat(parts))); });

// ---------------------------------------------------------------- Supabase falso
const SECRET = 'segredo-de-teste', PUBLISHABLE = 'publicavel-de-teste';
const users = new Map([['equipe@example.test', {id: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test', password: 'senha-ficticia-longa', factors: []}]]);
users.set('owner@example.test', users.get('equipe@example.test'));
const access = new Map(), refresh = new Map(), objects = new Map();
let clock = 0, recovered = [];
const linkHashes = new Map(); // token_hash fictício -> usuário (link de recuperação/convite)
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function issue(user, aal, expiresIn = 3600) {
  const token = `${b64({alg: 'none'})}.${b64({sub: user.id, email: user.email, aal, exp: Math.floor(Date.now() / 1000) + expiresIn, n: ++clock})}.assinatura`;
  const rt = 'rt-' + clock;
  access.set(token, {user, aal});
  refresh.set(rt, {user, aal});
  return {access_token: token, refresh_token: rt, expires_in: expiresIn, user: publicUser(user)};
}
const publicUser = user => ({id: user.id, email: user.email, factors: user.factors.map(f => ({...f}))});
const bearer = req => access.get(String(req.headers.authorization || '').replace(/^Bearer /, ''));
const send = (res, status, data, headers = {}) => { res.writeHead(status, {'Content-Type': 'application/json', ...headers}); res.end(data === undefined ? '' : JSON.stringify(data)); };

const fake = await listen(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const body = await readBody(req);
  const data = body.length && /json/.test(req.headers['content-type'] || '') ? JSON.parse(body) : {};
  const p = url.pathname;
  if (p.startsWith('/auth/v1')) {
    if (req.headers.apikey !== PUBLISHABLE) return send(res, 401, {msg: 'chave'});
    const route = p.slice(8);
    if (route === '/token' && url.searchParams.get('grant_type') === 'password') {
      const user = users.get(data.email);
      if (!user || user.password !== data.password) return send(res, 400, {msg: 'Invalid login credentials'});
      return send(res, 200, issue(user, 'aal1'));
    }
    if (route === '/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const found = refresh.get(data.refresh_token);
      if (!found) return send(res, 400, {msg: 'invalid refresh'});
      refresh.delete(data.refresh_token);
      return send(res, 200, issue(found.user, found.aal));
    }
    if (route === '/verify' && req.method === 'POST') {
      const user = linkHashes.get(data.token_hash);
      if (!user || !['recovery', 'invite'].includes(data.type)) return send(res, 403, {msg: 'Email link is invalid or has expired'});
      linkHashes.delete(data.token_hash); // uso único
      return send(res, 200, issue(user, 'aal1'));
    }
    if (route === '/recover') { recovered.push({email: data.email, redirect: url.searchParams.get('redirect_to')}); return send(res, 200, {}); }
    const session = bearer(req);
    const claims = session && jwtClaims(String(req.headers.authorization).slice(7));
    if (!session || claims.exp * 1000 < Date.now()) return send(res, 401, {msg: 'invalid JWT'});
    if (route === '/user' && req.method === 'GET') return send(res, 200, publicUser(session.user));
    if (route === '/user' && req.method === 'PUT') { session.user.password = data.password; return send(res, 200, publicUser(session.user)); }
    if (route === '/logout') { access.delete(String(req.headers.authorization).slice(7)); return send(res, 204); }
    if (route === '/factors' && req.method === 'POST') {
      const factor = {id: 'fator-' + (++clock), factor_type: 'totp', status: 'unverified'};
      session.user.factors.push(factor);
      return send(res, 200, {id: factor.id, type: 'totp', totp: {qr_code: '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#000" width="1" height="1"/></svg>', secret: 'SEGREDOFICTICIO'}});
    }
    const factorMatch = /^\/factors\/([^/]+)(\/challenge|\/verify)?$/.exec(route);
    if (factorMatch) {
      const factor = session.user.factors.find(f => f.id === decodeURIComponent(factorMatch[1]));
      if (!factor) return send(res, 404, {msg: 'fator'});
      if (req.method === 'DELETE') { session.user.factors = session.user.factors.filter(f => f !== factor); return send(res, 200, {}); }
      if (factorMatch[2] === '/challenge') return send(res, 200, {id: 'desafio-' + (++clock)});
      if (factorMatch[2] === '/verify') {
        if (data.code !== '123456' || !data.challenge_id) return send(res, 422, {msg: 'Invalid TOTP code'});
        factor.status = 'verified';
        return send(res, 200, issue(session.user, 'aal2'));
      }
    }
    return send(res, 404, {msg: 'rota falsa ausente ' + route});
  }
  if (p.startsWith('/storage/v1/object')) {
    if (req.headers.authorization !== 'Bearer ' + SECRET) return send(res, 403, {error: 'chave'});
    let m;
    if (req.method === 'POST' && (m = /^\/storage\/v1\/object\/instituto-arquivos\/(.+)$/.exec(p))) {
      objects.set(decodeURIComponent(m[1]), {bytes: body, type: req.headers['content-type']});
      return send(res, 200, {Key: m[1]});
    }
    if (req.method === 'GET' && (m = /^\/storage\/v1\/object\/authenticated\/instituto-arquivos\/(.+)$/.exec(p))) {
      const object = objects.get(decodeURIComponent(m[1]));
      if (!object) return send(res, 400, {error: 'not_found', statusCode: '404'});
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (range) {
        const start = Number(range[1]), end = range[2] ? Number(range[2]) : object.bytes.length - 1;
        const slice = object.bytes.subarray(start, end + 1);
        res.writeHead(206, {'Content-Type': object.type, 'Content-Length': slice.length});
        return res.end(slice);
      }
      res.writeHead(200, {'Content-Type': object.type, 'Content-Length': object.bytes.length});
      return res.end(object.bytes);
    }
    if (req.method === 'GET' && (m = /^\/storage\/v1\/object\/info\/instituto-arquivos\/(.+)$/.exec(p))) {
      const object = objects.get(decodeURIComponent(m[1]));
      return object ? send(res, 200, {size: object.bytes.length, content_type: object.type}) : send(res, 404, {error: 'not_found'});
    }
    if (req.method === 'DELETE' && p === '/storage/v1/object/instituto-arquivos') {
      for (const key of data.prefixes) objects.delete(key);
      return send(res, 200, []);
    }
  }
  send(res, 404, {error: 'rota falsa ausente'});
});
const fakeUrl = `http://127.0.0.1:${fake.address().port}`;

// ---------------------------------------------------------------- adaptador de arquivos
const bucket = createSupabaseBucket({url: fakeUrl, secretKey: SECRET, bucket: 'instituto-arquivos'});
const stored = await bucket.put('pasta/arquivo fictício.txt', new TextEncoder().encode('0123456789'), {httpMetadata: {contentType: 'text/plain'}});
assert.equal(stored.size, 10);
assert.equal(await new Response((await bucket.get('pasta/arquivo fictício.txt')).body).text(), '0123456789');
assert.equal(await new Response((await bucket.get('pasta/arquivo fictício.txt', {range: {offset: 2, length: 3}})).body).text(), '234');
assert.equal((await bucket.head('pasta/arquivo fictício.txt')).size, 10);
assert.equal(await bucket.get('nao-existe'), null);
assert.equal(await bucket.head('nao-existe'), null);
await bucket.delete('pasta/arquivo fictício.txt');
assert.equal(await bucket.get('pasta/arquivo fictício.txt'), null);
await assert.rejects(createSupabaseBucket({url: fakeUrl, secretKey: 'errada', bucket: 'instituto-arquivos'}).put('x', new Uint8Array(1)), /Storage put falhou \(403\)/);
console.log('PASS: Storage com a interface do R2 (put/get/intervalo/head/delete, chave errada recusada).');

// ---------------------------------------------------------------- banco: PGlite com o papel do servidor
const pg = new PGlite();
await pg.exec('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;');
for (const file of readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()) await pg.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
await pg.exec('SET search_path TO instituto, public; SET ROLE instituto_servidor');
// Imita o pg.Pool (query/connect/release) sobre a conexão única do PGlite.
const fakePool = {
  query: async (text, params) => { const r = await pg.query(text, params); return {rows: r.rows, fields: r.fields, rowCount: r.affectedRows ?? 0}; },
  connect: async () => ({query: (text, params) => fakePool.query(text, params), release() {}}),
};
const env = {DB: createD1Database(createPgExecutor(fakePool)), BUCKET: bucket, VOLUNTEER_CPF_KEY: Buffer.alloc(32, 7).toString('base64')};

// ---------------------------------------------------------------- servidor Node
let app, origin;
const site = await listen(async (req, res) => sendWebResponse(await app(toWebRequest(req, origin)), res));
origin = `http://127.0.0.1:${site.address().port}`;
app = createApp({worker, env, auth: createSupabaseAuth({url: fakeUrl, publishableKey: PUBLISHABLE, secure: false}), siteOrigin: origin});

const jar = new Map();
async function call(path, {method = 'GET', body, headers = {}, cookies = true} = {}) {
  const cookieHeader = [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  const response = await fetch(origin + path, {
    method, redirect: 'manual',
    headers: {...(body !== undefined ? {'Content-Type': 'application/json', Origin: origin} : {}), ...(cookies && cookieHeader ? {Cookie: cookieHeader} : {}), ...headers},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const line of response.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split(';');
    const [name, value] = pair.split('=');
    assert.ok(attrs.some(a => a.trim() === 'HttpOnly') && attrs.some(a => a.trim() === 'SameSite=Lax'), 'cookies HttpOnly e SameSite=Lax');
    if (/Max-Age=0/.test(line)) jar.delete(name); else jar.set(name, decodeURIComponent(value));
  }
  return response;
}

// Páginas públicas e cabeçalhos de identidade forjados
assert.equal((await call('/')).status, 200);
const forged = await call('/admin', {headers: {'oai-authenticated-user-id': 'invasor', 'oai-authenticated-user-email': 'owner@example.test'}});
assert.equal(forged.status, 302, 'cabeçalhos de identidade forjados são descartados');
assert.match(forged.headers.get('location'), /\/signin-with-chatgpt/);
const toLogin = await call('/signin-with-chatgpt?return_to=%2Fadmin');
assert.equal(toLogin.headers.get('location'), '/entrar?return_to=%2Fadmin');
assert.equal((await call('/signin-with-chatgpt?return_to=%2F%2Fmalicioso.example')).headers.get('location'), '/entrar?return_to=%2Fadmin', 'return_to externo é recusado');
const page = await call('/entrar');
assert.equal(page.status, 200);
assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
assert.match(await page.text(), /Área da equipe/);
assert.equal((await call('/entrar.js')).status, 200);
console.log('PASS: identidade forjada descartada, redirecionamento seguro para /entrar e página com CSP.');

// Formulário público grava no PostgreSQL com o papel restrito
const intake = await call('/api/cadastros', {method: 'POST', body: {nome: 'Pessoa fictícia para teste', contato: 'ficticio@example.org', organizacao: '', mensagem: 'Descrição fictícia.', ciente: true, regiao: 'Samambaia, Brasília/DF', canal_retorno: 'email', horario_retorno: 'tarde', formulario_versao: '2026-11-25.1', tipo: 'acolhimento', perfil: 'receber_apoio', dados_formulario: {destinatario: 'familia', apoio_principal: 'utensilios'}}});
assert.equal(intake.status, 201, await intake.clone().text());
const {protocolo} = await intake.json();
assert.equal((await pg.query('SELECT nome FROM cadastros WHERE id=$1', [protocolo])).rows[0].nome, 'Pessoa fictícia para teste');
assert.equal((await pg.query('SELECT count(*)::int AS n FROM cadastro_opcoes WHERE cadastro_id=$1', [protocolo])).rows[0].n, 2, 'gatilho de opções disparado');
assert.equal((await call('/api/cadastros', {method: 'POST', body: {}, headers: {Origin: 'https://outro.example'}})).status, 403);
console.log('PASS: formulário público grava no PostgreSQL (papel instituto_servidor) e recusa outra origem.');

// Entrada: origem, senha, MFA
assert.equal((await call('/api/entrar', {method: 'POST', body: {email: 'owner@example.test', senha: 'x'}, headers: {Origin: 'https://outro.example'}})).status, 403);
assert.equal((await call('/api/entrar', {method: 'POST', body: {email: 'owner@example.test', senha: 'errada'}})).status, 401);
const signIn = await call('/api/entrar', {method: 'POST', body: {email: 'OWNER@example.test', senha: 'senha-ficticia-longa'}});
assert.equal(signIn.status, 200);
assert.deepEqual(await signIn.json(), {etapa: 'mfa_cadastrar'});
assert.equal((await call('/admin')).status, 302, 'só senha (aal1) não abre o painel');
assert.deepEqual(await (await call('/api/entrar/estado')).json(), {etapa: 'mfa_cadastrar'});
const enroll = await (await call('/api/entrar/mfa/cadastrar', {method: 'POST', body: {}})).json();
assert.ok(enroll.factor_id && enroll.qr_code.startsWith('data:image/svg+xml;base64,') && enroll.secret);
assert.ok(Buffer.from(enroll.qr_code.split(',')[1], 'base64').toString('utf8').startsWith('<svg'), 'QR Code convertido para imagem válida');
assert.equal((await call('/api/entrar/mfa/verificar', {method: 'POST', body: {codigo: '000000', factor_id: enroll.factor_id}})).status, 401);
assert.equal((await call('/api/entrar/mfa/verificar', {method: 'POST', body: {codigo: '12ab', factor_id: enroll.factor_id}})).status, 400);
const verified = await call('/api/entrar/mfa/verificar', {method: 'POST', body: {codigo: '123456', factor_id: enroll.factor_id, return_to: '/admin-pedidos'}});
assert.deepEqual(await verified.json(), {ok: true, return_to: '/admin-pedidos'});
assert.equal(jwtClaims(jar.get('ima_sessao')).aal, 'aal2');
const panel = await call('/admin');
assert.equal(panel.status, 200, 'senha + MFA abre o painel do administrador');
assert.match(await panel.text(), /<html/i);
assert.deepEqual(await (await call('/api/entrar/estado')).json(), {etapa: 'pronto'});
console.log('PASS: entrada com senha + MFA (cadastro do autenticador, código errado recusado, painel liberado só com aal2).');

// Segunda entrada pede só o código (fator já cadastrado)
jar.clear();
assert.deepEqual(await (await call('/api/entrar', {method: 'POST', body: {email: 'owner@example.test', senha: 'senha-ficticia-longa'}})).json(), {etapa: 'mfa_verificar'});
assert.equal((await call('/api/entrar/mfa/cadastrar', {method: 'POST', body: {}})).status, 409);
assert.equal((await call('/api/entrar/mfa/verificar', {method: 'POST', body: {codigo: '123456'}})).status, 200);
assert.equal((await call('/admin')).status, 200);

// Token vencido: renovado automaticamente com o cookie de renovação
const expired = issue(users.get('owner@example.test'), 'aal2', -60);
jar.set('ima_sessao', expired.access_token);
jar.set('ima_renovacao', expired.refresh_token);
assert.equal((await call('/admin')).status, 200, 'sessão renovada');
assert.notEqual(jar.get('ima_sessao'), expired.access_token);
assert.equal(jwtClaims(jar.get('ima_sessao')).aal, 'aal2');
console.log('PASS: segunda entrada pede só o código; sessão vencida é renovada.');

// Saída encerra a sessão no Supabase e apaga os cookies
const tokenBeforeExit = jar.get('ima_sessao');
const exit = await call('/signout-with-chatgpt?return_to=%2F');
assert.equal(exit.headers.get('location'), '/');
assert.equal(jar.size, 0);
assert.equal(access.has(tokenBeforeExit), false, 'token revogado no Supabase');
jar.set('ima_sessao', tokenBeforeExit);
assert.equal((await call('/admin')).status, 302, 'token revogado não abre o painel');
jar.clear();
console.log('PASS: saída revoga a sessão e apaga os cookies.');

// Convite / recuperação de senha
assert.deepEqual(await (await call('/api/entrar/recuperar', {method: 'POST', body: {email: 'qualquer@example.test'}})).json(), {ok: true});
assert.equal(recovered.at(-1).redirect, origin + '/entrar');
const invite = issue(users.get('owner@example.test'), 'aal1');
assert.equal((await call('/api/entrar/definir-senha', {method: 'POST', body: {token: invite.access_token, senha: 'curta'}})).status, 400);
assert.equal((await call('/api/entrar/definir-senha', {method: 'POST', body: {token: 'invalido', senha: 'uma frase longa ficticia'}})).status, 401);
assert.equal((await call('/api/entrar/definir-senha', {method: 'POST', body: {token: invite.access_token, senha: 'uma frase longa ficticia'}})).status, 200);
assert.equal((await call('/api/entrar', {method: 'POST', body: {email: 'owner@example.test', senha: 'uma frase longa ficticia'}})).status, 200);
// Link no formato token_hash: abrir a página não gasta o link; salvar a senha gasta e já inicia a sessão
jar.clear();
linkHashes.set('hashficticio0123456789abcdef', users.get('owner@example.test'));
assert.equal((await call('/entrar?token_hash=hashficticio0123456789abcdef&type=recovery')).status, 200);
assert.ok(linkHashes.has('hashficticio0123456789abcdef'), 'abrir a página não gasta o link');
assert.equal((await call('/api/entrar/definir-senha', {method: 'POST', body: {token_hash: 'hashficticio0123456789abcdef', type: 'outro', senha: 'outra frase longa ficticia'}})).status, 400);
const viaLink = await call('/api/entrar/definir-senha', {method: 'POST', body: {token_hash: 'hashficticio0123456789abcdef', type: 'recovery', senha: 'outra frase longa ficticia'}});
assert.equal(viaLink.status, 200);
assert.ok(['mfa_cadastrar', 'mfa_verificar'].includes((await viaLink.json()).etapa));
assert.ok(jar.get('ima_sessao'), 'sessão aal1 criada para seguir ao MFA');
assert.equal(jwtClaims(jar.get('ima_sessao')).aal, 'aal1');
assert.equal((await call('/api/admin/stats')).status, 403, 'sem MFA o painel continua fechado');
assert.equal((await call('/api/entrar/definir-senha', {method: 'POST', body: {token_hash: 'hashficticio0123456789abcdef', type: 'recovery', senha: 'outra frase longa ficticia'}})).status, 401, 'link de uso único');
jar.clear();
assert.equal((await call('/api/entrar', {method: 'POST', body: {email: 'owner@example.test', senha: 'outra frase longa ficticia'}})).status, 200);
jar.clear();
console.log('PASS: recuperação sem revelar e-mails, definição de senha pelo link (inclusive token_hash, que só é gasto ao salvar) e senha mínima de 12 caracteres.');

site.close(); fake.close(); await pg.close();
console.log('PASS: servidor Node (Hostinger) testado apenas localmente, com Supabase falso e dados fictícios.');
