import {readFileSync} from 'node:fs';
import {editorialFiles, readEditorialFile} from './editorial-files.cjs';

const catalogPath = new URL('../referencias/editorial/catalogo.json', import.meta.url);

function insertRows(db, table, rows) {
 // Columns added after the catalog was exported keep their database defaults.
 const known = db.prepare('PRAGMA table_info(' + table + ')').all().map(column => column.name);
 for (const row of rows) {
  const columns = known.filter(column => Object.hasOwn(row, column));
  db.prepare('INSERT INTO ' + table + '(' + columns.join(',') + ') VALUES(' + columns.map(() => '?').join(',') + ')')
   .run(...columns.map(column => row[column] ?? null));
 }
}

export function loadEditorialPreview(db, files) {
 const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
 const midias = new Map(editorialFiles(catalog).map(file => [file.key, file]));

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
  const file = midias.get(key);
  if (!file) return null;
  const object = {body: readEditorialFile(file)};
  files.set(key, object);
  return object;
 };
}
