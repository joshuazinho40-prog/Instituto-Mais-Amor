const {execFileSync} = require('node:child_process');
const {copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {portableSchema} = require('./schema.cjs');

const root = join(__dirname, '..');
const output = join(root, 'hostinger-dist');
execFileSync(process.execPath, ['scripts/build-worker.mjs'], {cwd: root, stdio: 'inherit'});
const worker = readFileSync(join(root, 'dist/server/index.js'), 'utf8').replace(
  /^const ADMIN_EMAIL=.*;$/m,
  "const ADMIN_EMAIL=(process.env.IMA_ADMIN_EMAIL||'').trim().toLowerCase();"
);
rmSync(output, {recursive: true, force: true});
mkdirSync(join(output, 'hostinger'), {recursive: true});
for (const file of ['server.cjs', 'hostinger/app.cjs', 'hostinger/notify.cjs', 'hostinger/auth.cjs', 'hostinger/database.cjs',
  'hostinger/storage.cjs', 'package.json', 'package-lock.json']) {
  copyFileSync(join(root, file), join(output, file));
}
writeFileSync(join(output, 'hostinger/site.mjs'), worker);
writeFileSync(join(output, 'hostinger/schema.json'), JSON.stringify(portableSchema(join(root, 'drizzle'))));
console.log('Aplicação preparada em hostinger-dist.');
