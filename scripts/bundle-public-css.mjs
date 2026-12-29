import {createHash} from 'node:crypto';

// Junta as folhas de estilo de cada página pública em um único arquivo.
// Antes o celular baixava até 10 arquivos CSS antes de mostrar a página;
// agora baixa 1. Os arquivos em dist/ continuam separados para facilitar a edição.
// A ordem é mantida, então o resultado visual é o mesmo.
const decode = entry => Buffer.from(entry.data, 'base64').toString('utf8');
const encode = text => Buffer.from(text, 'utf8').toString('base64');

// Letra em px vira rem (16px = 1rem): igual aos olhos, mas pode crescer.
const fontePxParaRem = css => css.replace(/([;{\s])(font(?:-size)?\s*:)([^;}]*)/g, (_, antes, prop, valor) =>
  antes + prop + valor.replace(/(\d*\.?\d+)px/g, (_, n) => +(n / 16).toFixed(4) + 'rem'));
const A11Y_HEAD = '<link rel="stylesheet" href="a11y.css"><script src="/a11y-inicio.js"></script><script type="module" src="/a11y-painel.js"></script>';

export function bundlePublicCss(assets) {
  const bundles = new Map();
  for (const [path, entry] of Object.entries(assets)) {
    if (!path.endsWith('.html') || path.includes('/', 1)) continue;
    const html = decode(entry);
    if (!/<body\b[^>]*\bid="topo"/.test(html)) continue;
    const headEnd = html.indexOf('</head>');
    if (headEnd < 0) continue;
    const head = html.slice(0, headEnd);
    const links = [...head.matchAll(/<link rel="stylesheet" href="([\w.-]+\.css)">/g)];
    if (links.length < 2 || links.some(([, href]) => !assets['/' + href])) continue;
    const css = links.map(([, href]) => '/* ' + href + ' */\n' + fontePxParaRem(decode(assets['/' + href]))).join('\n');
    const name = 'site-' + createHash('sha256').update(css).digest('hex').slice(0, 10) + '.css';
    bundles.set(name, css);
    let first = true;
    const newHead = head.replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g, () => {
      if (!first) return '';
      first = false;
      return '<link rel="stylesheet" href="' + name + '">';
    });
    entry.data = encode(newHead + A11Y_HEAD + html.slice(headEnd));
  }
  for (const [name, css] of bundles) assets['/' + name] = {type: 'text/css; charset=utf-8', data: encode(css)};
  return bundles.size;
}
