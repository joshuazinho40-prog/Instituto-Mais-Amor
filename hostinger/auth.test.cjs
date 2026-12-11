// Testa o login e a recuperação de senha sem rede e sem dependências (dados fictícios).
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {associateSession, authRoutes} = require('./auth.cjs');

const origin = 'https://instituto.example.test';
const owner = {id: 'f051be9b-69ea-4e0f-8fe8-70a0c37420f3', email: 'owner@example.test', role: 'authenticated', email_confirmed_at: '2026-11-25'};
const resetToken = 'ficticio.recuperacao.jwt-0123456789';

function setup() {
  const calls = [];
  const request = async (url, options) => {
    calls.push({path: url.pathname, search: url.search, method: options.method, body: options.body && JSON.parse(options.body), auth: options.headers.Authorization});
    if (url.pathname.endsWith('/recover')) return new Response('{}', {status: 200});
    if (url.pathname.endsWith('/user') && options.method === 'PUT') {
      if (options.headers.Authorization !== 'Bearer ' + resetToken) return new Response(null, {status: 401});
      if (JSON.parse(options.body).password === 'fraca123') return new Response('{}', {status: 422});
      return Response.json(owner);
    }
    return new Response(null, {status: 401});
  };
  const session = associateSession({supabaseUrl: 'https://auth.example.test', publishableKey: 'k', ownerEmail: owner.email, ownerId: owner.id, request});
  const routes = {};
  const app = {get: (path, ...h) => { routes['GET ' + path] = h.at(-1); }, post: (path, ...h) => { routes['POST ' + path] = h.at(-1); }};
  authRoutes(app, session, origin, (_req, _res, next) => next());
  async function call(method, path, {body = {}, from = origin} = {}) {
    const out = {status: 200, headers: {}, text: ''};
    const res = {
      status(code) { out.status = code; return res; }, set(k, v) { out.headers[k] = v; return res; },
      type(t) { out.headers.type = t; return res; }, send(text) { out.text = text; return res; },
      sendStatus(code) { out.status = code; return res; }, cookie() { return res; }, clearCookie() { return res; },
      redirect(code, to) { out.status = code; out.headers.location = to; return res; },
    };
    await routes[method + ' ' + path]({body, query: {}, get: name => (name === 'Origin' ? from : undefined)}, res);
    return out;
  }
  return {call, calls};
}

test('a página de login mostra o link para recuperar a senha', async () => {
  const {call} = setup();
  assert.match((await call('GET', '/entrar')).text, /href="\/entrar\/recuperar">Esqueci minha senha/);
});

test('login desvia o retorno da recuperação para a tela de nova senha', async () => {
  const {call} = setup();
  assert.match((await call('GET', '/entrar')).text, /<script src="\/entrar\.js"><\/script>/);
  const script = (await call('GET', '/entrar.js')).text;
  assert.match(script, /type'\)==='recovery'/);
  assert.match(script, /location\.replace\('\/entrar\/nova-senha'\+location\.hash\)/);
});

test('pedir link envia o e-mail com o endereço de volta do próprio site e não revela a equipe', async () => {
  const {call, calls} = setup();
  const page = await call('POST', '/entrar/recuperar', {body: {email: ' Owner@Example.test '}});
  assert.equal(page.status, 200);
  assert.match(page.text, /Se este e-mail fizer parte da equipe/);
  assert.equal(calls[0].path, '/auth/v1/recover');
  assert.equal(calls[0].search, '?redirect_to=' + encodeURIComponent(origin + '/entrar/nova-senha'));
  assert.deepEqual(calls[0].body, {email: 'owner@example.test'});
  assert.equal((await call('POST', '/entrar/recuperar', {body: {email: 'x@y.z'}, from: 'https://outro.test'})).status, 403);
});

test('nova senha só é salva com o acesso do link e com as duas senhas iguais', async () => {
  const {call, calls} = setup();
  const page = await call('GET', '/entrar/nova-senha');
  assert.match(page.text, /<script src="\/entrar\/nova-senha.js"><\/script>/);
  assert.match((await call('GET', '/entrar/nova-senha.js')).text, /access_token/);

  const different = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia2'}});
  assert.equal(different.status, 400);
  assert.match(different.text, new RegExp('value="' + resetToken + '"'));
  assert.equal(calls.length, 0);

  const noToken = await call('POST', '/entrar/nova-senha', {body: {token: '<script>', senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  assert.equal(noToken.status, 400);
  assert.doesNotMatch(noToken.text, /<script>/);

  const weak = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'fraca123', confirmacao: 'fraca123'}});
  assert.match(weak.text, /fácil de adivinhar/);

  const expired = await call('POST', '/entrar/nova-senha', {body: {token: 'ficticio.expirado.jwt-0123456789', senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  assert.equal(expired.status, 401);

  const ok = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  assert.equal(ok.status, 200);
  assert.match(ok.text, /Senha alterada/);
  assert.match(ok.text, /action="\/entrar"/);
  const put = calls.at(-1);
  assert.equal(put.method, 'PUT');
  assert.equal(put.auth, 'Bearer ' + resetToken);
  assert.deepEqual(put.body, {password: 'SenhaFicticia1'});
  assert.equal((await call('POST', '/entrar/nova-senha', {body: {}, from: 'https://outro.test'})).status, 403);
});
