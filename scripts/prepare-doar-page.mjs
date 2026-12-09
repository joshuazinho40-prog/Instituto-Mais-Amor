import {readFileSync, writeFileSync} from 'node:fs';

// Página "Doar com Pix" criada a partir de "Como ajudar", para herdar cabeçalho, rodapé e visual.
// A chave Pix vem do painel (Integrações). Sem chave, a página mostra "em breve"
// e o card de doação em "Como ajudar" continua escondido (pix-doacao.js).
const card = '<li id="doar-pix-card" hidden><h2>Doar com Pix</h2><p>Faça uma doação em dinheiro pelo Pix, com QR Code ou código copia e cola.</p><a class="portal-link" href="doar.html">Doar agora <span aria-hidden="true">↗</span></a></li>';
const main = readFileSync('scripts/templates/doar-main.html', 'utf8');

export function prepareDoarPage() {
  let help = readFileSync('dist/como-ajudar.html', 'utf8');
  help = help.replace(/<li id="doar-pix-card" hidden>[\s\S]*?<\/li>/, '').replace('<li><h2>Doar itens</h2>', card + '<li><h2>Doar itens</h2>');
  help = help.replace(/<script type="module" src="pix-doacao\.js"><\/script>/g, '').replace('</body>', '<script type="module" src="pix-doacao.js"></script></body>');
  const campaigns = '<section class="campanhas" id="campanhas-meta" hidden data-cine="static" aria-labelledby="campanhas-titulo"><h2 id="campanhas-titulo">Campanhas em andamento</h2><div class="campanhas-lista"></div></section>';
  help = help.replace(/<section class="campanhas" id="campanhas-meta"[\s\S]*?<\/section>/g, '')
    .replace('<ul class="portal-support-grid portal-help-grid">', campaigns + '<ul class="portal-support-grid portal-help-grid">');
  help = help.replace(/<link rel="stylesheet" href="campanhas\.css">/g, '').replace('<link rel="stylesheet" href="portal.css">', '<link rel="stylesheet" href="portal.css"><link rel="stylesheet" href="campanhas.css">');
  help = help.replace(/<script type="module" src="campanhas\.js"><\/script>/g, '').replace('</body>', '<script type="module" src="campanhas.js"></script></body>');
  writeFileSync('dist/como-ajudar.html', help);

  const description = 'Doe ao Instituto Mais Amor pelo Pix, com QR Code e código copia e cola. Confira o recebedor no aplicativo do seu banco antes de confirmar.';
  let page = help
    .replace(/<title>[^<]*<\/title>/, '<title>Doar com Pix | Instituto Mais Amor</title>')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, '$1' + description + '"')
    .replace(/<meta property="og:title" content="[^"]*"/, '<meta property="og:title" content="Doar com Pix | Instituto Mais Amor"')
    .replace('<link rel="stylesheet" href="portal.css">', '<link rel="stylesheet" href="portal.css"><link rel="stylesheet" href="doar.css">')
    .replace(/<main\b[\s\S]*<\/main>/, main.trim())
    .replace(/<script type="module" src="public-center\.js"><\/script>/, '')
    .replace(/<script type="module" src="pix-doacao\.js"><\/script>/, '<script src="vendor/qrcode-generator.js" defer></script><script type="module" src="pix-doacao.js"></script>');
  writeFileSync('dist/doar.html', page);
}

// Páginas públicas simples criadas a partir de "Como ajudar" (mesmo cabeçalho e rodapé).
export function publicPage({file, title, description, css, js, template, extraHead = ''}) {
  const help = readFileSync('dist/como-ajudar.html', 'utf8');
  const main = readFileSync('scripts/templates/' + template, 'utf8');
  const page = help
    .replace(/<title>[^<]*<\/title>/, '<title>' + title + ' | Instituto Mais Amor</title>')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, '$1' + description + '"')
    .replace(/<meta property="og:title" content="[^"]*"/, '<meta property="og:title" content="' + title + ' | Instituto Mais Amor"')
    .replace(/(<link rel="canonical" data-ima href="[^"]*\/)como-ajudar\.html"/, '$1' + file + '"')
    .replace(/(<meta property="og:url" data-ima content="[^"]*\/)como-ajudar\.html"/, '$1' + file + '"')
    .replace('<link rel="stylesheet" href="portal.css">', '<link rel="stylesheet" href="portal.css"><link rel="stylesheet" href="' + css + '">' + extraHead)
    .replace(/<main\b[\s\S]*<\/main>/, main.trim())
    .replace(/<script type="module" src="(public-center|pix-doacao|campanhas)\.js"><\/script>/g, '').replace('<link rel="stylesheet" href="campanhas.css">', '')
    .replace('</body>', '<script type="module" src="' + js + '"></script></body>');
  writeFileSync('dist/' + file, page);
}

// Página "Acompanhar pedido": consulta por código + contato.
export function prepareAcompanharPage() {
  publicPage({file: 'acompanhar.html', title: 'Acompanhar pedido', css: 'acompanhar.css', js: 'acompanhar.js', template: 'acompanhar-main.html',
    description: 'Acompanhe a etapa do seu pedido ao Instituto Mais Amor com o código recebido no envio do formulário.'});
  publicPage({file: 'transparencia-anual.html', title: 'Transparência: números por ano', css: 'transparencia-anual.css', js: 'transparencia-anual.js', template: 'transparencia-anual-main.html',
    description: 'Números do Instituto Mais Amor por ano: pedidos recebidos, pessoas apoiadas, cestas entregues, voluntários e ações realizadas.'});
  publicPage({file: 'agenda.html', title: 'Agenda de ações', css: 'agenda.css', js: 'agenda.js', template: 'agenda-main.html',
    description: 'Próximas ações do Instituto Mais Amor com inscrição de voluntários.'});
  for (const name of ['voluntariado.html', 'como-ajudar.html']) {
    let html = readFileSync('dist/' + name, 'utf8');
    if (html.includes('data-ima-agenda')) continue;
    html = html.replace(/(<h1>[^<]*<\/h1>\s*<p>[\s\S]*?<\/p>)/, '$1\n      <p class="portal-track" data-ima-agenda><a href="agenda.html">Veja a agenda de ações e inscreva-se</a></p>');
    writeFileSync('dist/' + name, html);
  }
  let impact = readFileSync('dist/impacto.html', 'utf8');
  if (!impact.includes('data-ima-transparencia')) {
    impact = impact.replace('<p>Resultados acumulados do trabalho do Instituto.</p>', '<p>Resultados acumulados do trabalho do Instituto.</p>\n  <p class="portal-track" data-ima-transparencia><a href="transparencia-anual.html">Ver os números separados por ano</a></p>');
    writeFileSync('dist/impacto.html', impact);
  }
  let intake = readFileSync('dist/acolhimento.html', 'utf8');
  if (!intake.includes('data-ima-acompanhar')) {
    intake = intake.replace(/(<h1>Pedir acolhimento<\/h1>\s*<p>[\s\S]*?<\/p>)/, '$1\n      <p class="portal-track" data-ima-acompanhar>Já enviou um pedido? <a href="acompanhar.html">Acompanhe a etapa com o seu código</a>.</p>');
    writeFileSync('dist/acolhimento.html', intake);
  }
}
