// Testa o login e a recuperação de senha sem rede e sem dependências (dados fictícios).
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {associateSession, authRoutes} = require('./auth.cjs');

const origin = 'https://instituto.example.test';
const owner = {id: 'f051be9b-69ea-4e0f-8fe8-70a0c37420f3', email: 'owner@example.test', role: 'authenticated', email_confirmed_at: '2026-11-25'};
const resetToken = 'ficticio.recuperacao.jwt-0123456789';
const mfaToken = 'ficticio.duas-etapas.jwt-0123456789';
const aal2Token = 'ficticio.' + Buffer.from(JSON.stringify({aal: 'aal2'})).toString('base64url') + '.jwt-0123456789';
const withFactor = {...owner, factors: [{id: 'fator-1', factor_type: 'totp', status: 'verified'}]};

function setup() {
  const calls = [];
  const request = async (url, options) => {
    calls.push({path: url.pathname, search: url.search, method: options.method, body: options.body && JSON.parse(options.body), auth: options.headers.Authorization});
    if (url.pathname.endsWith('/recover')) return new Response('{}', {status: 200});
    const auth = options.headers.Authorization;
    if (url.pathname.endsWith('/user') && options.method === 'PUT') {
      if (auth === 'Bearer ' + mfaToken) return Response.json({error_code: 'insufficient_aal'}, {status: 401});
      if (auth !== 'Bearer ' + resetToken && auth !== 'Bearer ' + aal2Token) return new Response(null, {status: 401});
      if (JSON.parse(options.body).password === 'fracafraca12') return new Response('{}', {status: 422});
      return Response.json(owner);
    }
    if (url.pathname.endsWith('/token') && options.method === 'POST') {
      return JSON.parse(options.body).password === 'senha-certa-123' ? Response.json({access_token: mfaToken, expires_in: 3600, user: withFactor}) : new Response('{}', {status: 400});
    }
    if (url.pathname.endsWith('/user') && (auth === 'Bearer ' + mfaToken || auth === 'Bearer ' + aal2Token)) return Response.json(withFactor);
    if (url.pathname.endsWith('/factors/fator-1/challenge') && auth === 'Bearer ' + mfaToken) return Response.json({id: 'desafio-1'});
    if (url.pathname.endsWith('/factors/fator-1/verify') && auth === 'Bearer ' + mfaToken) {
      return JSON.parse(options.body).code === '123456' ? Response.json({access_token: aal2Token}) : new Response('{}', {status: 422});
    }
    return new Response(null, {status: 401});
  };
  const session = associateSession({supabaseUrl: 'https://auth.example.test', publishableKey: 'k', ownerEmail: owner.email, ownerId: owner.id, request});
  const routes = {};
  const app = {get: (path, ...h) => { routes['GET ' + path] = h.at(-1); }, post: (path, ...h) => { routes['POST ' + path] = h.at(-1); }};
  authRoutes(app, session, origin, (_req, _res, next) => next());
  async function call(method, path, {body = {}, from = origin, cookie} = {}) {
    const out = {status: 200, headers: {}, text: ''};
    const res = {
      status(code) { out.status = code; return res; }, set(k, v) { out.headers[k] = v; return res; },
      type(t) { out.headers.type = t; return res; }, send(text) { out.text = text; return res; },
      sendStatus(code) { out.status = code; return res; }, cookie(_name, value) { out.cookie = value; return res; }, clearCookie() { return res; },
      redirect(code, to) { out.status = code; out.headers.location = to; return res; },
    };
    await routes[method + ' ' + path]({body, query: {}, headers: cookie ? {cookie: '__Host-ima=' + cookie} : {}, get: name => (name === 'Origin' ? from : undefined)}, res);
    return out;
  }
  return {call, calls, session};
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
  assert.match(page.text, /mínimo de 12 caracteres, com letras e números/);
  assert.match(page.text, /minlength="12"/);
  assert.match(page.text, /name="codigo"/);
  assert.match(page.text, /deixe este campo vazio/);
  assert.match((await call('GET', '/entrar/nova-senha.js')).text, /access_token/);

  const different = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia2'}});
  assert.equal(different.status, 400);
  assert.match(different.text, new RegExp('value="' + resetToken + '"'));
  assert.equal(calls.length, 0);

  const noToken = await call('POST', '/entrar/nova-senha', {body: {token: '<script>', senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  assert.equal(noToken.status, 400);
  assert.doesNotMatch(noToken.text, /<script>/);

  const short = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'curta12345', confirmacao: 'curta12345'}});
  assert.match(short.text, /de 12 a 128 caracteres/);
  assert.equal(calls.length, 0);

  const weak = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'fracafraca12', confirmacao: 'fracafraca12'}});
  assert.match(weak.text, /fácil de adivinhar/);

  const expired = await call('POST', '/entrar/nova-senha', {body: {token: 'ficticio.expirado.jwt-0123456789', senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  assert.equal(expired.status, 401);

  const ok = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'}});
  const okEmptyCode = await call('POST', '/entrar/nova-senha', {body: {token: resetToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1', codigo: ''}});
  assert.match(okEmptyCode.text, /Senha alterada/);
  assert.equal(ok.status, 200);
  assert.match(ok.text, /Senha alterada/);
  assert.match(ok.text, /action="\/entrar"/);
  const put = calls.at(-1);
  assert.equal(put.method, 'PUT');
  assert.equal(put.auth, 'Bearer ' + resetToken);
  assert.deepEqual(put.body, {password: 'SenhaFicticia1'});
  assert.equal((await call('POST', '/entrar/nova-senha', {body: {}, from: 'https://outro.test'})).status, 403);
});

test('conta com verificação em duas etapas pede o código do app e só então salva a senha', async () => {
  const {call, calls} = setup();
  const body = {token: mfaToken, senha: 'SenhaFicticia1', confirmacao: 'SenhaFicticia1'};
  const ask = await call('POST', '/entrar/nova-senha', {body});
  assert.equal(ask.status, 400);
  assert.match(ask.text, /verificação em duas etapas/);
  assert.match(ask.text, /name="codigo"/);
  assert.match(ask.text, new RegExp('value="' + mfaToken + '"'));

  const bad = await call('POST', '/entrar/nova-senha', {body: {...body, codigo: '000000'}});
  assert.match(bad.text, /não foi aceito/);
  assert.match(bad.text, /name="codigo"/);

  const malformed = await call('POST', '/entrar/nova-senha', {body: {...body, codigo: '12ab'}});
  assert.match(malformed.text, /6 números/);

  const ok = await call('POST', '/entrar/nova-senha', {body: {...body, codigo: '123456'}});
  assert.match(ok.text, /Senha alterada/);
  const verify = calls.filter(c => c.path.endsWith('/verify')).at(-1);
  assert.deepEqual(verify.body, {challenge_id: 'desafio-1', code: '123456'});
  const put = calls.at(-1);
  assert.equal(put.method, 'PUT');
  assert.equal(put.auth, 'Bearer ' + aal2Token);
});

test('login de conta com duas etapas só entra com o código do app', async () => {
  const {call} = setup();
  const body = {email: owner.email, senha: 'senha-certa-123'};
  const semCodigo = await call('POST', '/entrar', {body});
  assert.equal(semCodigo.status, 401);
  assert.match(semCodigo.text, /verificação em duas etapas/);
  assert.equal(semCodigo.cookie, undefined);
  const errado = await call('POST', '/entrar', {body: {...body, codigo: '000000'}});
  assert.equal(errado.status, 401);
  assert.match(errado.text, /código não foi aceito/);
  assert.equal(errado.cookie, undefined);
  assert.equal((await call('POST', '/entrar', {body: {...body, codigo: 'abc'}})).status, 400);
  const certo = await call('POST', '/entrar', {body: {...body, codigo: ' 123456 '}});
  assert.equal(certo.status, 303);
  assert.equal(certo.cookie, aal2Token);
});

test('acesso só com a senha não abre o painel de conta com duas etapas', async () => {
  const {session} = setup();
  const req = token => ({headers: {cookie: '__Host-ima=' + token}});
  assert.equal(await session.user(req(mfaToken)), null);
  assert.equal((await session.user(req(aal2Token)))?.id, owner.id);
});

// Conta só com senha (sem código ligado) que liga e desliga o código de 6 números.
const plainToken = 'ficticio.so-senha.jwt-0123456789';
const fakeQr = '<?xml version="1.0"?>\n<!-- Generated by SVGo -->\n<svg width="30" height="30"\n     xmlns="http://www.w3.org/2000/svg">\n' +
  '<rect x="12" y="12" width="3" height="3" style="fill:black;stroke:none" />\n<rect x="15" y="12" width="3" height="3" style="fill:white;stroke:none" />\n' +
  '<script>alert(1)</script></svg>\n';
function setupCode() {
  const calls = [];
  const state = {factors: [{id: 'antigo-1', factor_type: 'totp', status: 'unverified'}], mismatch: 0};
  const request = async (url, options) => {
    const auth = options.headers.Authorization;
    const body = options.body && JSON.parse(options.body);
    calls.push({path: url.pathname, method: options.method, body, auth});
    const p = url.pathname.replace('/auth/v1/', '');
    if (p === 'user' && (auth === 'Bearer ' + plainToken || auth === 'Bearer ' + aal2Token)) return Response.json({...owner, factors: state.factors});
    if (p === 'factors' && options.method === 'POST' && auth === 'Bearer ' + plainToken) {
      state.factors.push({id: 'novo-1', factor_type: 'totp', status: 'unverified'});
      return Response.json({id: 'novo-1', type: 'totp', totp: {qr_code: fakeQr, secret: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', uri: 'otpauth://totp/x'}});
    }
    const factor = p.match(/^factors\/([\w-]+)(?:\/(challenge|verify))?$/);
    if (factor && options.method === 'DELETE') {
      state.factors = state.factors.filter(item => item.id !== factor[1]);
      return Response.json({id: factor[1]});
    }
    if (factor?.[2] === 'challenge') return Response.json({id: 'desafio-' + factor[1]});
    if (factor?.[2] === 'verify') {
      if (state.mismatch > 0) { state.mismatch--; return Response.json({error_code: 'mfa_ip_address_mismatch'}, {status: 422}); }
      if (body.code !== '123456') return Response.json({error_code: 'mfa_verification_failed'}, {status: 422});
      state.factors = state.factors.map(item => (item.id === factor[1] ? {...item, status: 'verified', created_at: '2026-12-16T18:00:00Z'} : item));
      return Response.json({access_token: aal2Token, expires_in: 3600});
    }
    return new Response(null, {status: 401});
  };
  const session = associateSession({supabaseUrl: 'https://auth.example.test', publishableKey: 'k', ownerEmail: owner.email, ownerId: owner.id, request});
  const routes = {};
  const app = {get: (path, ...h) => { routes['GET ' + path] = h.at(-1); }, post: (path, ...h) => { routes['POST ' + path] = h.at(-1); }};
  authRoutes(app, session, origin, (_req, _res, next) => next());
  async function call(method, path, {body = {}, from = origin, cookie} = {}) {
    const out = {status: 200, headers: {}, text: ''};
    const res = {
      status(code) { out.status = code; return res; }, set(k, v) { out.headers[k] = v; return res; },
      type(t) { out.headers.type = t; return res; }, send(text) { out.text = text; return res; },
      sendStatus(code) { out.status = code; return res; }, cookie(_name, value) { out.cookie = value; return res; }, clearCookie() { return res; },
      redirect(code, to) { out.status = code; out.headers.location = to; return res; },
    };
    await routes[method + ' ' + path]({body, query: {}, headers: cookie ? {cookie: '__Host-ima=' + cookie} : {}, get: name => (name === 'Origin' ? from : undefined)}, res);
    return out;
  }
  return {call, calls, state};
}

test('página do código manda para o login quem não entrou', async () => {
  const {call} = setupCode();
  const out = await call('GET', '/equipe/codigo');
  assert.equal(out.status, 303);
  assert.equal(out.headers.location, '/entrar?return_to=%2Fequipe%2Fcodigo');
  assert.equal((await call('POST', '/equipe/codigo', {body: {acao: 'comecar'}})).status, 303);
});

test('ligar o código: QR limpo, só vale depois do código certo, e tenta de novo se o Supabase acusar IP diferente', async () => {
  const {call, calls, state} = setupCode();
  const off = await call('GET', '/equipe/codigo', {cookie: plainToken});
  assert.match(off.text, /Desligado/);
  assert.equal((await call('POST', '/equipe/codigo', {body: {acao: 'comecar'}, cookie: plainToken, from: 'https://outro.test'})).status, 403);

  const start = await call('POST', '/equipe/codigo', {body: {acao: 'comecar'}, cookie: plainToken});
  assert.equal(start.status, 200);
  assert.ok(calls.some(c => c.method === 'DELETE' && c.path.endsWith('/factors/antigo-1')), 'apaga cadastro antigo não confirmado');
  const enroll = calls.find(c => c.method === 'POST' && c.path.endsWith('/factors'));
  assert.equal(enroll.body.issuer, 'Instituto Mais Amor painel');
  assert.match(start.text, /<path fill="#000" d="M12 12h3v3h-3z"\/>/);
  assert.doesNotMatch(start.text, /<script>/);
  assert.match(start.text, /ABCD EFGH IJKL/);
  assert.match(start.text, /href="otpauth:\/\/totp\/Instituto%20Mais%20Amor%20painel%3Aowner%40example\.test\?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&amp;issuer=Instituto%20Mais%20Amor%20painel"/);
  assert.match(start.text, /name="fator" value="novo-1"/);

  const confirm = {acao: 'confirmar', fator: 'novo-1', chave: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'};
  const wrong = await call('POST', '/equipe/codigo', {body: {...confirm, codigo: '000000'}, cookie: plainToken});
  assert.equal(wrong.status, 400);
  assert.match(wrong.text, /não foi aceito/);
  assert.match(wrong.text, /name="fator" value="novo-1"/);
  assert.equal(wrong.cookie, undefined);
  assert.equal(state.factors[0].status, 'unverified');

  state.mismatch = 1;
  const ok = await call('POST', '/equipe/codigo', {body: {...confirm, codigo: '123456'}, cookie: plainToken});
  assert.match(ok.text, /o código está ligado/);
  assert.equal(ok.cookie, aal2Token);
  assert.equal(state.factors[0].status, 'verified');

  // Depois de ligado, a mesma conta só com senha não abre mais nada.
  assert.equal((await call('GET', '/equipe/codigo', {cookie: plainToken})).status, 303);
  const on = await call('GET', '/equipe/codigo', {cookie: aal2Token});
  assert.match(on.text, /Ligado desde 16\/12\/2026/);
});

test('confirmar cadastro que não é da conta não liga nada', async () => {
  const {call} = setupCode();
  const out = await call('POST', '/equipe/codigo', {body: {acao: 'confirmar', fator: 'de-outra-pessoa', chave: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', codigo: '123456'}, cookie: plainToken});
  assert.match(out.text, /Comece de novo/);
  assert.equal(out.cookie, undefined);
});

test('desligar o código pede um código certo do app', async () => {
  const {call, state} = setupCode();
  state.factors = [{id: 'ligado-1', factor_type: 'totp', status: 'verified', created_at: '2026-12-16T18:00:00Z'}];
  const wrong = await call('POST', '/equipe/codigo', {body: {acao: 'desligar', codigo: '000000'}, cookie: aal2Token});
  assert.match(wrong.text, /não foi aceito/);
  assert.equal(state.factors.length, 1);
  const ok = await call('POST', '/equipe/codigo', {body: {acao: 'desligar', codigo: '123456'}, cookie: aal2Token});
  assert.match(ok.text, /foi desligado/);
  assert.equal(state.factors.length, 0);
});
