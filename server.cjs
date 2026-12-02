const express = require('express');
const {existsSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {Readable} = require('node:stream');
const {pipeline} = require('node:stream/promises');

const officialSite = new URL('https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site');
const originPaths = new Map([
  ['/acolhimento', '/acolhimento.html'], ['/contato', '/contato.html'],
  ['/parcerias', '/parcerias.html'], ['/voluntariado', '/voluntariado.html'],
  ['/admin', '/admin'], ['/admin-pedidos', '/admin-pedidos'],
  ['/equipe', '/equipe'], ['/transparencia', '/admin#documentos-internos'],
]);
const publicApi = new Set([
  '/api/impacto', '/api/projetos', '/api/acoes', '/api/configuracao-publica', '/api/midia/chamada',
]);
const mediaPattern = /^\/(?:media\/chamada(?:-vertical|-horizontal)?\.mp4|midia\/projetos\/[a-f0-9-]{36}\.(?:jpg|png|webp))$/;
const projectPage = /^\/projeto-(?:[1-9]\d{0,8}|[a-f0-9-]{36})$/;
const actionPage = /^\/acao-[a-z0-9-]+-[a-f0-9-]{36}$/;
const personForms = new Set(['/acolhimento', '/contato', '/parcerias', '/voluntariado']);
const contentSecurity = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
const notice = '<aside aria-label="Prévia de implantação" style="padding:.65rem 1.2rem;background:#123064;color:#fff;text-align:center;font:600 .88rem/1.5 system-ui,sans-serif">Prévia da Hostinger. Os formulários e o painel abrem no site oficial do Instituto.</aside>';

function createApp({fetchPublic = fetch} = {}) {
  const publicDir = existsSync(join(__dirname, 'public', 'index.html'))
    ? join(__dirname, 'public')
    : join(__dirname, 'hostinger-dist', 'public');
  if (!existsSync(join(publicDir, 'index.html'))) throw new Error('Execute npm run build:hostinger antes de iniciar.');
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': contentSecurity,
    });
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    return res.set('Allow', 'GET, HEAD').status(405).json({error: 'Use os formulários do site oficial.'});
  });
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
  app.get('/healthz', (_req, res) => res.json({status: 'ok', ambiente: 'teste'}));

  app.use(async (req, res, next) => {
    const path = req.path;
    const page = path.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const original = originPaths.get(page);
    if (original) {
      const target = new URL(original, officialSite);
      if (personForms.has(page) && typeof req.query.perfil === 'string' && /^[a-z_]{1,25}$/.test(req.query.perfil)) {
        target.searchParams.set('perfil', req.query.perfil);
      }
      return res.redirect(302, target.href);
    }

    const pageWithLiveContent = ['/', '/index', '/projetos', '/acoes'].includes(page)
      || projectPage.test(page) || actionPage.test(page);
    const media = mediaPattern.test(path);
    const api = publicApi.has(path);
    if (!pageWithLiveContent && !media && !api) return next();

    const target = new URL(pageWithLiveContent ? (page === '/' ? '/' : page + '.html') : path, officialSite);
    for (const name of (media ? ['v'] : pageWithLiveContent ? ['pagina', 'acao'] : [])) {
      const value = req.query[name];
      if (typeof value === 'string' && /^[\w.:+-]{1,70}$/.test(value)) target.searchParams.set(name, value);
    }
    const headers = { 'Accept-Encoding': 'identity' };
    if (media && req.headers.range) headers.Range = req.headers.range;
    if (media && req.headers['if-range']) headers['If-Range'] = req.headers['if-range'];

    try {
      const upstream = await fetchPublic(target, {
        method: req.method, headers, redirect: 'manual',
        signal: AbortSignal.timeout(media ? 60_000 : 5_000),
      });
      if (upstream.status >= 500) throw new Error('Resposta indisponível');
      const redirect = upstream.headers.get('location');
      if (redirect && upstream.status >= 300 && upstream.status < 400) {
        const destination = new URL(redirect, target);
        if (destination.origin !== officialSite.origin) throw new Error('Destino inesperado');
        return res.redirect(upstream.status, destination.pathname + destination.search);
      }
      res.set('Cache-Control', 'no-store');
      const type = upstream.headers.get('content-type') || 'application/octet-stream';
      if (pageWithLiveContent && type.includes('text/html')) {
        res.status(upstream.status).type('html');
        if (req.method === 'HEAD') return res.end();
        const html = await upstream.text();
        return res.send(html.replace(/<body\b[^>]*>/i, (body) => body + notice));
      }
      res.status(upstream.status).set('Content-Type', type);
      for (const name of ['accept-ranges', 'content-range', 'etag']) {
        const value = upstream.headers.get(name);
        if (value && media) res.set(name, value);
      }
      const length = upstream.headers.get('content-length');
      if (media && length && !upstream.headers.has('content-encoding')) res.set('Content-Length', length);
      if (!upstream.body || req.method === 'HEAD') return res.end();
      await pipeline(Readable.fromWeb(upstream.body), res);
    } catch {
      if (res.headersSent || res.destroyed) return;
      if (['/', '/index', '/projetos'].includes(page)) {
        const html = readFileSync(join(publicDir, page === '/projetos' ? 'projetos.html' : 'index.html'), 'utf8')
          .replace(/<body\b[^>]*>/i, (body) => body + notice);
        return res.type('html').send(html);
      }
      if (api) return res.status(502).json({error: 'A consulta pública está temporariamente indisponível.'});
      return res.status(502).type('text').send('O conteúdo está temporariamente indisponível.');
    }
  });

  app.use(express.static(publicDir, {index: false, extensions: ['html'], redirect: false}));
  app.use((_req, res) => res.status(404).type('text').send('Página não encontrada.'));
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, '0.0.0.0', () => console.log('Prévia do Instituto Mais Amor disponível na porta ' + port));
}

module.exports = {createApp};
