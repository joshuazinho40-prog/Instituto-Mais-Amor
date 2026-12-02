const {copyFileSync, cpSync, mkdirSync, rmSync} = require('node:fs');
const {join} = require('node:path');

const root = join(__dirname, '..');
const output = join(root, 'hostinger-dist');
const source = join(root, 'dist');
const publicDir = join(output, 'public');
const publicFiles = [
  'acessibilidade.html', 'atendimento.html', 'atuacao.html', 'como-ajudar.html',
  'finalidades.html', 'impacto.html', 'inclusao.html', 'index.html', 'instituto.html',
  'midia.html', 'privacidade.html', 'projetos.html',
  'app.js', 'config.js', 'hero-video.js', 'impacto.js', 'intake.js', 'intake-options.js', 'public-center.js',
  'brand-blue.css', 'home-hero.css', 'impacto.css', 'institucional.css',
  'media-admin.css', 'modern.css', 'portal.css', 'projetos.css', 'style.css', 'video-card.css',
];

rmSync(output, {recursive: true, force: true});
mkdirSync(publicDir, {recursive: true});
for (const file of publicFiles) copyFileSync(join(source, file), join(publicDir, file));
cpSync(join(source, 'assets'), join(publicDir, 'assets'), {
  recursive: true,
  filter: (path) => !path.endsWith('/chamada-instituto-vertical.mp4'),
});
mkdirSync(join(output, 'hostinger'));
for (const file of ['server.cjs', 'hostinger/app.cjs', 'package.json', 'package-lock.json']) {
  copyFileSync(join(root, file), join(output, file));
}
console.log('Prévia pública preparada em hostinger-dist.');
