import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Keep the public theme and administrative entry consistent across page templates.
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
    html = html.replace(/<link rel="stylesheet" href="brand-blue.css">/g, '');
    html = html.replace('</head>', '<link rel="stylesheet" href="brand-blue.css"></head>');
    html = html.replace(/<header\b[^>]*>[\s\S]*?<\/header>/, header => {
      if (header.includes('class="site-admin-link"')) return header;
      return header.replace('</header>',
        '<div class="wrap site-admin-bar"><a class="site-admin-link" href="/admin" target="_top">Painel administrativo</a></div></header>');
    });
    writeFileSync(path, html);
  }
}
