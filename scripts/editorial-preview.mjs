import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const site = 'https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site';
const catalogPath = new URL('../referencias/editorial/catalogo.json', import.meta.url);

function insertRows(db, table, rows) {
 const columns = db.prepare('PRAGMA table_info(' + table + ')').all().map(column => column.name);
 const insert = db.prepare('INSERT INTO ' + table + '(' + columns.join(',') + ') VALUES(' +
  columns.map(() => '?').join(',') + ')');
 for (const row of rows) insert.run(...columns.map(column => row[column] ?? null));
}

export function loadEditorialPreview(db, files) {
 const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
 const midias = new Map(catalog.midias.map(media => [media.chave, media]));

 // The preview database is disposable. Replace the placeholder from the migrations.
 db.exec('DELETE FROM projetos_publicos');
 insertRows(db, 'projetos_publicos', catalog.projetos);
 insertRows(db, 'projetos_capas', catalog.midias);
 insertRows(db, 'acoes', catalog.acoes);
 insertRows(db, 'acoes_fotos', catalog.fotos);
 insertRows(db, 'impacto_parcerias', catalog.parcerias.map(partner => ({
  ...partner, chave: partner.nome.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR'),
  publicada: 1, contribuicao: '',
 })));
 db.prepare("INSERT INTO site_configuracoes(chave,valor) VALUES('projetos_importados_v1',?)").run(catalog.capturado_em);
 db.prepare("UPDATE site_configuracoes SET valor=? WHERE chave='projeto_acoes_impacto'").run(catalog.projeto_de_acoes);
 if (catalog.video) insertRows(db, 'site_media', [catalog.video]);

 return async key => {
  const media = midias.get(key);
  if (!media || !/^\/midia\/projetos\/[0-9a-f-]{36}\.(png|webp|jpg)$/.test(media.caminho)) return null;
  try {
   const response = await fetch(site + media.caminho, {redirect: 'error', signal: AbortSignal.timeout(8000)});
   if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== media.tipo) return null;
   const bytes = Buffer.from(await response.arrayBuffer());
   if (bytes.length !== media.tamanho || createHash('sha256').update(bytes).digest('hex') !== media.sha256) return null;
   const object = {body: bytes};
   files.set(key, object);
   return object;
  } catch {
   return null;
  }
 };
}
