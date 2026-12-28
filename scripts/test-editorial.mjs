import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';
import {loadEditorialPreview} from './editorial-preview.mjs';
import {editorialSnapshot} from '../hostinger/inventario-editorial.cjs';
import {portableSchema} from '../hostinger/schema.cjs';

const catalog = JSON.parse(readFileSync('referencias/editorial/catalogo.json', 'utf8'));
const db = new DatabaseSync(':memory:');
for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql')).sort()) {
  db.exec(readFileSync('drizzle/' + file, 'utf8'));
}
class Query {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  async first() { return db.prepare(this.sql).get(...this.args) || null; }
  async all() { return {results: db.prepare(this.sql).all(...this.args)}; }
}
const cache = new Map();
const load = loadEditorialPreview(db, cache);
const env = {DB: {prepare: sql => new Query(sql)}, BUCKET: {async get(key, options) {
  const object = cache.get(key) || await load(key);
  if (!object) return null;
  const bytes = options?.range ? object.body.subarray(options.range.offset, options.range.offset + options.range.length) : object.body;
  return {body: new Response(bytes).body};
}}};
const request = (path, options) => worker.fetch(new Request('http://127.0.0.1' + path, options), env);
const network = globalThis.fetch;
globalThis.fetch = () => { throw new Error('A prévia editorial não pode depender de rede.'); };
try {
  const projects = await (await request('/projetos.html')).text();
  assert.equal((await request('/acoes.html')).status, 200);
  for (const title of ['Mais Amor News', 'Mais Amor Educa', 'Mais Amor em Ação']) assert.ok(projects.includes(title), title);
  for (const media of catalog.midias) {
    const response = await request(media.caminho);
    assert.equal(response.status, 200, media.caminho);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, media.tamanho);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), media.sha256);
  }
  const descriptor = await (await request('/api/midia/chamada')).json();
  assert.equal(descriptor.configurado, true);
  const presentation = JSON.parse(readFileSync('video-apresentacao.json', 'utf8'));
  assert.equal(descriptor.largura, presentation.largura);
  assert.equal(descriptor.altura, presentation.altura);
  // Página inicial: o quadro usa o vídeo novo, na proporção dele, e o arquivo é servido.
  const card = readFileSync('scripts/templates/hero-video-card.html', 'utf8');
  assert.ok(card.includes('src="assets/video-instituto-mais-amor-v2.mp4"'), 'vídeo novo no quadro');
  assert.ok(card.includes('--video-ratio: 1248 / 704') && card.includes('width="1248" height="704"'), 'quadro na proporção do vídeo novo');
  const homeVideo = await request('/assets/video-instituto-mais-amor-v2.mp4');
  assert.equal(homeVideo.status, 200);
  assert.equal(Buffer.from(await homeVideo.arrayBuffer()).length, readFileSync('dist/assets/video-instituto-mais-amor-v2.mp4').length);
  const homeVideoBytes = readFileSync('dist/assets/video-instituto-mais-amor-v2.mp4');
  assert.equal(homeVideo.headers.get('accept-ranges'), 'bytes');
  const homeRange = await request('/assets/video-instituto-mais-amor-v2.mp4', {headers: {Range: 'bytes=100-199'}});
  assert.equal(homeRange.status, 206);
  assert.equal(homeRange.headers.get('content-range'), 'bytes 100-199/' + homeVideoBytes.length);
  assert.deepEqual(Buffer.from(await homeRange.arrayBuffer()), homeVideoBytes.subarray(100, 200));
  assert.equal((await request('/assets/video-instituto-mais-amor-v2.mp4', {headers: {Range: 'bytes=' + homeVideoBytes.length + '-'}})).status, 416);
  for (const path of ['/media/chamada.mp4', '/media/chamada-vertical.mp4']) {
    const response = await request(path, {headers: {Range: 'bytes=4-31'}});
    assert.equal(response.status, 206, path);
    assert.equal((await response.arrayBuffer()).byteLength, 28);
  }
  const definition = portableSchema('drizzle');
  const snapshot = editorialSnapshot(definition, catalog, '2026-12-07T12:00:00.000Z');
  for (const [name, table] of Object.entries(definition.tables)) {
    for (const row of snapshot.tables[name]) assert.deepEqual(Object.keys(row), table.columns, name);
  }
  assert.equal(snapshot.tables.projetos_publicos.length, 3);
  assert.equal(snapshot.files.length, 5);
  for (const name of ['cadastros', 'anexos', 'auditoria', 'equipe_acessos', 'op_apoios', 'crm_pessoas']) {
    assert.deepEqual(snapshot.tables[name], [], name);
  }
  assert.equal(snapshot.tables.site_configuracoes.find(row => row.chave === 'projeto_acoes_impacto').valor, '6');
  // Mais Amor Educa: página própria com o texto do painel, endereço curto e jogos sem script embutido (CSP).
const educa = await (await request('/projeto-3.html')).text();
assert.match(educa, /<h1>Mais Amor <b>Educa<\/b><\/h1>/);assert.match(educa, /Democratizar o acesso à educação e ao conhecimento\./);assert.equal(educa.match(/href="\/educa-jogos\.html#/g).length, 10);
assert.equal(await (await request('/educa')).text(), educa);
assert.doesNotMatch(await (await request('/projeto-2.html')).text(), /educa-jogos/);
const games = await request('/educa-jogos.html'), gamesHtml = await games.text();
assert.equal(games.status, 200);assert.doesNotMatch(gamesHtml, /<script(?![^>]*\bsrc=)/);assert.equal((await request('/educa-jogos.js')).status, 200);
for (const [, src] of educa.matchAll(/src="(\/assets\/educa\/[^"]+)"/g)) assert.equal((await request(src)).status, 200, src);
console.log('PASS editorial: projetos, quatro imagens e vídeos com byte ranges sem rede; inventário público com tabelas privadas vazias.');
} finally {
  globalThis.fetch = network;
  db.close();
}
