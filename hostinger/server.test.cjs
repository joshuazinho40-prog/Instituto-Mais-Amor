const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {after, before, test} = require('node:test');
const {createApp} = require('../hostinger-dist/hostinger/app.cjs');

let server;
let origin;
const requests = [];
const live = 'https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site';

before(async () => {
  server = createApp({fetchPublic: async (url, options) => {
    requests.push({url, options});
    if (url.pathname === '/') {
      return new Response('<html><body><h1>Instituto Mais Amor</h1></body></html>', {
        headers: {'content-type': 'text/html', 'Set-Cookie': 'sessao=ignorar'},
      });
    }
    if (url.pathname === '/api/impacto') {
      return Response.json({indicadores: []});
    }
    if (url.pathname === '/media/chamada.mp4') {
      return new Response('abc', {status: 206, headers: {
        'content-type': 'video/mp4', 'content-range': 'bytes 0-2/32', 'accept-ranges': 'bytes',
      }});
    }
    throw new Error('Falha simulada');
  }}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('página inicial exibe a prévia e os módulos locais ficam disponíveis', async () => {
  const home = await fetch(origin + '/', {headers: {Cookie: 'sessao=teste'}});
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(home.headers.get('set-cookie'), null);
  assert.match(await home.text(), /Prévia da Hostinger/);
  assert.equal(requests.at(-1).options.headers.Cookie, undefined);
  for (const file of ['app.js', 'config.js', 'intake.js', 'intake-options.js', 'hero-video.js', 'brand-blue.css']) {
    assert.equal((await fetch(origin + '/' + file)).status, 200, file);
  }
});

test('formulários e painel abrem no site oficial', async () => {
  for (const [path, destination] of [
    ['/acolhimento.html', '/acolhimento.html'], ['/parcerias', '/parcerias.html'],
    ['/voluntariado.html', '/voluntariado.html'], ['/contato', '/contato.html'],
    ['/admin.html', '/admin'], ['/equipe', '/equipe'],
  ]) {
    const response = await fetch(origin + path, {redirect: 'manual'});
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), live + destination);
  }
});

test('somente consultas públicas chegam ao site oficial', async () => {
  const count = requests.length;
  const write = await fetch(origin + '/api/cadastros', {method: 'POST', body: '{}'});
  assert.equal(write.status, 405);
  for (const path of ['/api/admin/documentos', '/api/anexos/123', '/server.cjs']) {
    assert.equal((await fetch(origin + path)).status, 404);
  }
  assert.equal(requests.length, count);
  assert.deepEqual(await (await fetch(origin + '/api/impacto')).json(), {indicadores: []});
});

test('vídeo mantém a requisição por intervalo e o catálogo tem página de reserva', async () => {
  const video = await fetch(origin + '/media/chamada.mp4', {headers: {Range: 'bytes=0-2'}});
  assert.equal(video.status, 206);
  assert.equal(await video.text(), 'abc');
  assert.equal(requests.at(-1).options.headers.Range, 'bytes=0-2');
  const catalog = await fetch(origin + '/projetos.html');
  assert.equal(catalog.status, 200);
  assert.match(await catalog.text(), /Prévia da Hostinger/);
});

test('o arquivo de entrada inicia o servidor ao ser carregado por outro processo', {timeout: 5000}, async () => {
  const child = spawn(process.execPath, ['-e', 'require("./hostinger-dist/server.cjs")'], {
    env: {...process.env, PORT: '0'},
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exit = once(child, 'exit');
  try {
    const [line] = await once(child.stdout, 'data');
    const port = line.toString().match(/porta (\d+)/)?.[1];
    assert.ok(port);
    const response = await fetch('http://127.0.0.1:' + port + '/healthz');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {status: 'ok', ambiente: 'teste'});
  } finally {
    child.kill();
    await exit;
  }
});
