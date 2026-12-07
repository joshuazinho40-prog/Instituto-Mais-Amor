// Instalação nova com as publicações atuais, sem cadastros nem histórico privado.
const {existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {dirname, join, resolve} = require('node:path');
const {initialSnapshot} = require('./inventario-inicial.cjs');
const {editorialFiles, readEditorialFile} = require('../scripts/editorial-files.cjs');

function editorialSnapshot(definition, catalog, now = new Date().toISOString()) {
  const snapshot = initialSnapshot(definition, null, now);
  const {tables} = snapshot;
  const set = (name, rows) => {
    tables[name] = rows.map(row => Object.fromEntries(definition.tables[name].columns.map(column => [column, row[column] ?? null])));
  };
  set('projetos_publicos', catalog.projetos);
  set('projetos_capas', catalog.midias);
  set('acoes', catalog.acoes);
  set('acoes_fotos', catalog.fotos);
  set('impacto_parcerias', catalog.parcerias.map(partner => ({...partner,
    chave: partner.nome.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR'), publicada: 1, contribuicao: '',
  })));
  set('site_media', catalog.video ? [catalog.video] : []);
  tables.site_configuracoes = [
    {chave: 'projeto_acoes_impacto', valor: catalog.projeto_de_acoes},
    {chave: 'projetos_importados_v1', valor: catalog.capturado_em},
    {chave: 'instalacao_inicial', valor: now},
  ];
  snapshot.files = editorialFiles(catalog);
  return snapshot;
}

function main() {
  const [target, extra] = process.argv.slice(2);
  if (!target || extra) throw new Error('Informe uma pasta nova de destino.');
  const root = resolve(target);
  if (existsSync(root)) throw new Error('Escolha uma pasta nova para preservar inventários anteriores.');
  const catalog = JSON.parse(readFileSync(join(__dirname, '../referencias/editorial/catalogo.json'), 'utf8'));
  const definition = JSON.parse(readFileSync(join(__dirname, '../hostinger-dist/hostinger/schema.json'), 'utf8'));
  const snapshot = editorialSnapshot(definition, catalog);
  // Confira todas as mídias antes de criar a exportação.
  const objects = snapshot.files.map(file => ({...file, bytes: readEditorialFile(file)}));
  for (const object of objects) {
    const path = join(root, 'objetos', object.key);
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, object.bytes, {flag: 'wx', mode: 0o600});
  }
  writeFileSync(join(root, 'inventario.json'), JSON.stringify(snapshot, null, 2) + '\n', {flag: 'wx', mode: 0o600});
  console.log('Catálogo publicado preparado: ' + catalog.projetos.length + ' projetos e ' + objects.length + ' arquivos.');
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = {editorialSnapshot};
