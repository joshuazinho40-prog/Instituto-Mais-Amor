// Prepara o inventário de uma instalação nova, sem dados da origem, para
// `hostinger/import.cjs`. O importador concede o acesso da role da aplicação.
const {createHash} = require('node:crypto');
const {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {dirname, join, resolve} = require('node:path');

const statuteKey = 'institucional/estatuto-social.pdf';
const actionsProject = 'da2efd62-6daa-4893-96d2-25a0eb7559d8';

function initialSnapshot(definition, statute, now = new Date().toISOString()) {
  const tables = Object.fromEntries(Object.keys(definition.tables).map(name => [name, []]));
  // Registros que as migrações D1 criavam com o esquema (drizzle/0022).
  tables.projetos_publicos.push({
    id: actionsProject, titulo: 'Ações Mais Amor',
    resumo: 'Acompanhe as ações de solidariedade, acolhimento e inclusão do Instituto Mais Amor.',
    descricao: 'O projeto reúne ações comunitárias do Instituto Mais Amor, como entregas solidárias, bazares e atividades de inclusão no Distrito Federal.',
    objetivos: '[]', publico_alvo: '', atividades: '', local: '', horarios: '', como_participar: '',
    data_inicio: null, data_fim: null, situacao: 'atividade',
    capa: '/assets/galeria/solidariedade-mochilas.webp', capa_alt: 'Imagem ilustrativa de uma entrega solidária',
    capa_credito: 'Ilustração institucional', publicada: 0, destaque: 0, ordem: 90, versao: 1,
    criado_em: now, atualizado_em: now,
  });
  tables.site_configuracoes.push(
    {chave: 'projeto_acoes_impacto', valor: actionsProject},
    {chave: 'instalacao_inicial', valor: now},
  );
  const files = statute ? [{key: statuteKey, size: statute.length, sha256: createHash('sha256').update(statute).digest('hex')}] : [];
  return {version: 1, tables, files};
}

function main() {
  const [target, statutePath] = process.argv.slice(2);
  if (!target) throw new Error('Informe a pasta protegida de destino e, se quiser, o PDF do estatuto.');
  const root = resolve(target);
  const inventory = join(root, 'inventario.json');
  if (existsSync(inventory)) throw new Error('Já existe um inventário nessa pasta.');
  const definition = JSON.parse(readFileSync(join(__dirname, '../hostinger-dist/hostinger/schema.json'), 'utf8'));
  const statute = statutePath ? readFileSync(statutePath) : null;
  const objects = join(root, 'objetos');
  mkdirSync(objects, {recursive: true});
  if (statute) {
    mkdirSync(dirname(join(objects, statuteKey)), {recursive: true});
    copyFileSync(statutePath, join(objects, statuteKey));
  }
  writeFileSync(inventory, JSON.stringify(initialSnapshot(definition, statute), null, 1) + '\n', {mode: 0o600});
  console.log('Inventário inicial criado em ' + inventory + (statute ? ' com o estatuto.' : ' sem o estatuto.'));
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = {initialSnapshot};
