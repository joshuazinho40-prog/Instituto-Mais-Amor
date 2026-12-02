import http from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import worker from './dist/server/index.js';

export function createServer({ origin, env, authenticate, clientAddress }) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.pathname !== '/' || base.search || base.hash || base.username || base.password) throw new Error('PUBLIC_ORIGIN must be an HTTPS origin');
  if (!env?.DB?.prepare || !env.DB.batch || !env?.BUCKET?.get || !env.BUCKET.put || !env.BUCKET.delete || typeof authenticate !== 'function' || typeof clientAddress !== 'function') throw new Error('Production database, storage, authentication and trusted client-address adapters are required');
  return http.createServer(async (req, res) => {
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) { res.writeHead(400).end(); return; }
      const url = new URL(req.url, base);
      if (url.origin !== base.origin) { res.writeHead(400).end(); return; }
      const headers = new Headers();
      for (const [key,value] of Object.entries(req.headers)) {
        if (value === undefined || /^(oai-authenticated-|cf-|x-forwarded-|forwarded$)/i.test(key) || /^(host|connection|transfer-encoding|upgrade|keep-alive|proxy-authorization|proxy-authenticate|te|trailer)$/i.test(key)) continue;
        headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      }
      const ip = await clientAddress(req);
      if (typeof ip !== 'string' || !ip) throw new Error('Trusted client address unavailable');
      headers.set('CF-Connecting-IP', ip);
      const method = req.method || 'GET';
      const request = new Request(url, { method, headers, ...(['GET','HEAD'].includes(method) ? {} : { body: Readable.toWeb(req), duplex:'half' }) });
      // The runtime owns sign-in, sign-out, CSRF protection and session validation.
      const identity = await authenticate(request);
      if (identity instanceof Response) return await send(identity,res,method);
      if (identity?.id && identity?.email) {
        request.headers.set('oai-authenticated-user-id', String(identity.id));
        request.headers.set('oai-authenticated-user-email', String(identity.email));
      }
      return await send(await worker.fetch(request,env),res,method);
    } catch (error) {
      console.error('Request failed:', error?.name || 'Error');
      if (!res.headersSent) res.writeHead(500, {'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end('Não foi possível concluir.');
      else res.destroy();
    }
  });
}
async function send(response,res,method) {
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status,headers);
  if (!response.body || method === 'HEAD') { await response.body?.cancel(); res.end(); return; }
  await pipeline(Readable.fromWeb(response.body),res);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Fail closed until real adapters exist. Never use the local preview's fake identity.
  if (!process.env.IMA_RUNTIME_MODULE || !process.env.IMA_ADMIN_EMAIL) throw new Error('Configure the production runtime and admin email before starting');
  const runtime = await import(new URL(process.env.IMA_RUNTIME_MODULE,import.meta.url));
  const server = createServer({origin:process.env.PUBLIC_ORIGIN,...await runtime.createRuntime()});
  server.listen(Number(process.env.PORT || 3000),'0.0.0.0');
}
