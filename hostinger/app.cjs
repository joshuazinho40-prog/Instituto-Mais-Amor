const express = require('express');
const compression = require('compression');
const {Readable} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {associateSession, authRoutes} = require('./auth.cjs');

const privatePage = /^\/(?:admin(?:-pedidos)?|equipe)(?:\.html|\/)?$/;
const sitesOrigin = 'https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site';
// Arquivos estáticos públicos podem ficar guardados no navegador; páginas e API continuam sem cache.
const longCache = /^\/(?:assets\/.+\.(?:webp|jpe?g|png|svg|mp4|vtt|woff2|ttf)|site-[0-9a-f]{10}\.css)$/;
const shortCache = /^\/(?!config\.js$|equipe\.js$)[\w.-]+\.(?:css|js)$/;
const signOutForm = '<form method="post" action="/sair" style="text-align:right;padding:.5rem 1rem">' +
  '<a href="/equipe/codigo" style="margin-right:1rem">Código de 6 números</a><button type="submit">Sair da conta</button></form>';

function createApp({worker, env, origin, auth, proxyHops = 1, canonicalRedirect = false}) {
  const session = associateSession(auth);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', proxyHops);
  // Endereço único para o Google: com IMA_REDIRECT_TO_ORIGIN=1, qualquer outro domínio
  // (www, domínio antigo ou secundário) leva o visitante ao endereço oficial com 301.
  const officialHost = new URL(origin).host;
  if (canonicalRedirect) {
    app.use((req, res, next) => {
      if (req.path === '/healthz' || req.get('host') === officialHost) return next();
      if (!req.originalUrl.startsWith('/') || req.originalUrl.startsWith('//')) return res.sendStatus(400);
      return res.redirect(301, origin + req.originalUrl);
    });
  }
  // Compacta HTML, CSS, JS e textos (gzip/brotli): menos dados no celular.
  app.use(compression());
  app.use((_req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    });
    next();
  });
  app.get('/healthz', async (_req, res) => {
    const state = await env.DB.prepare('SELECT 1 AS pronta FROM site_configuracoes LIMIT 1').first();
    return res.status(state?.pronta === 1 ? 200 : 503).json({status: state?.pronta === 1 ? 'ok' : 'indisponivel'});
  });
  authRoutes(app, session, origin, express.urlencoded({extended: false, limit: '4kb', parameterLimit: 4}));

  app.use(async (req, res) => {
    if (!req.originalUrl.startsWith('/') || req.originalUrl.startsWith('//')) return res.sendStatus(400);
    const url = new URL(req.originalUrl, origin);
    if (url.origin !== origin) return res.sendStatus(400);
    if (url.pathname === '/mcp') return res.sendStatus(404);
    if (url.pathname === '/acoes') url.pathname = '/acoes.html';
    // Ferramentas de IA que pedem Markdown recebem o resumo do site (llms.txt).
    const isHome = url.pathname === '/' || url.pathname === '/index.html';
    const wantsMarkdown = isHome && req.method === 'GET' && /\btext\/markdown\b/.test(req.get('accept') || '');
    if (wantsMarkdown) url.pathname = '/llms.txt';
    // These identity headers are trusted by the original Sites Worker. Construct
    // them exclusively from the verified server-side Supabase session.
    const headers = new Headers();
    for (const name of ['origin', 'content-type', 'content-length', 'if-none-match', 'if-range', 'range', 'user-agent', 'x-file-name']) {
      const value = req.get(name);
      if (value !== undefined) headers.set(name, value);
    }
    headers.set('CF-Connecting-IP', req.ip || req.socket.remoteAddress || 'unknown');
    const isPrivate = privatePage.test(url.pathname) || /^\/api\/(?:admin|equipe|anexos)(?:\/|$)/.test(url.pathname);
    if (isPrivate || url.searchParams.has('preview') || url.pathname.startsWith('/midia/projetos/')) {
      const user = await session.user(req);
      if (user) {
        headers.set('oai-authenticated-user-id', user.id);
        headers.set('oai-authenticated-user-email', user.email);
      }
    }
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const response = await worker.fetch(new Request(url, {
      method: req.method, headers,
      ...(hasBody ? {body: Readable.toWeb(req), duplex: 'half'} : {}),
    }), env);
    for (const [name, value] of response.headers) res.set(name, value);
    if (isPrivate) res.set('X-Robots-Tag', 'noindex, nofollow');
    if (response.ok && !isPrivate && req.method === 'GET' && !url.search) {
      if (longCache.test(url.pathname)) res.set('Cache-Control', 'public, max-age=604800');
      // Scripts e estilos sem hash no nome: o navegador confere a versão a cada visita, para uma correção publicada valer na hora.
      else if (shortCache.test(url.pathname)) res.set('Cache-Control', 'no-cache');
    }
    if (isHome) {
      res.set('Link', '</llms.txt>; rel="alternate"; type="text/markdown"');
      res.vary('Accept');
    }
    if (wantsMarkdown && response.ok) res.set('Content-Type', 'text/markdown; charset=utf-8');
    res.status(response.status);
    if (!response.body || req.method === 'HEAD') return res.end();
    const isPublicHtml = !isPrivate && response.headers.get('content-type')?.startsWith('text/html');
    if ((['/robots.txt', '/sitemap.xml', '/config.js', '/llms.txt'].includes(url.pathname) || isPublicHtml) && response.ok) {
      // Troca o endereço antigo (ChatGPT Sites) pelo domínio configurado em IMA_PUBLIC_ORIGIN.
      const text = (await response.text()).replaceAll(sitesOrigin, origin);
      return res.send(text);
    }
    if (url.pathname === '/equipe.js' && response.ok) {
      return res.send((await response.text()).replaceAll('E-mail da conta do ChatGPT', 'E-mail da conta do Instituto'));
    }
    if (privatePage.test(url.pathname) && response.ok && headers.has('oai-authenticated-user-id') &&
      response.headers.get('content-type')?.startsWith('text/html')) {
      const html = await response.text();
      return res.send(html.replace(/<a href="\/signout-with-chatgpt\?return_to=%2F"[^>]*>[^<]+<\/a>/,
        signOutForm).replaceAll('da conta do ChatGPT', 'da conta do Instituto'));
    }
    return pipeline(Readable.fromWeb(response.body), res);
  });
  app.use((error, _req, res, _next) => {
    if (res.headersSent) return res.destroy();
    const status = error.status === 413 ? 413 : 503;
    return res.status(status).json({error: status === 413 ? 'Dados muito longos.' : 'Serviço temporariamente indisponível.'});
  });
  return app;
}

module.exports = {createApp};
