import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Tema público: identidade azul-marinho + branco quente (marca.css) sobre a base existente.
// O acesso da equipe fica só no rodapé ("Área da equipe"), fora do cabeçalho público.
// 4 peças iguais que se encaixam (abas em cima e à direita, encaixes embaixo e à esquerda).
const PIECE = 'M20 20H40a10 10 0 0 1 20 0H80V40a10 10 0 0 1 0 20V80H60a10 10 0 0 0-20 0H20V60a10 10 0 0 0 0-20Z';
const PUZZLE = '<div class="marca-pecas" aria-hidden="true"><svg viewBox="0 0 160 160" focusable="false">' +
  [[0, 0], [60, 0], [0, 60], [60, 60]].map(([x, y], i) =>
    `<g class="marca-peca marca-peca-${i + 1}"><path transform="translate(${x} ${y})" d="${PIECE}"/></g>`).join('') + '</svg></div>';

export function prepareBrandTheme() {
  for (const name of readdirSync('dist').filter(name => name.endsWith('.html'))) {
    const path = 'dist/' + name;
    let html = readFileSync(path, 'utf8');
    if (!/<body\b[^>]*\bid="topo"/.test(html)) continue;
    html = html.replace(/<body\b([^>]*)>/, (tag, attributes) => {
      if (/\bclass="/.test(attributes)) {
        return tag.replace(/class="([^"]*)"/, (_, classes) =>
          'class="' + [...new Set([...classes.split(/\s+/), 'ima-blue-site'])].join(' ') + '"');
      }
      return '<body' + attributes + ' class="ima-blue-site">';
    });
    html = html.replace(/<link rel="stylesheet" href="(brand-blue|marca)\.css">/g, '');
    html = html.replace(/<link rel="preload" href="assets\/fonts\/[^"]+" as="font"[^>]*>/g, '');
    html = html.replace('</head>',
      '<link rel="preload" href="assets/fonts/sora-var.woff2" as="font" type="font/woff2" crossorigin>' +
      '<link rel="preload" href="assets/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>' +
      '<link rel="stylesheet" href="brand-blue.css"><link rel="stylesheet" href="marca.css"></head>');
    html = html.replace(/<meta name="theme-color"[^>]*>/g, '').replace('</head>', '<meta name="theme-color" content="#0B2A5B"></head>');
    // Painel fora do cabeçalho público.
    html = html.replace(/<div class="wrap site-admin-bar">[\s\S]*?<\/div>(?=<\/header>)/, '');
    html = html.replace(/<a href="\/admin">Área administrativa<\/a>/g, '<a href="/admin" rel="nofollow">Área da equipe</a>');
    // Peças de quebra-cabeça que se encaixam uma vez no topo da página inicial.
    html = html.replace(/<div class="marca-pecas"[\s\S]*?<\/svg><\/div>/, '');
    html = html.replace(/(<section class="portal-hero"[^>]*>)/, '$1' + PUZZLE);
    writeFileSync(path, html);
  }
}
