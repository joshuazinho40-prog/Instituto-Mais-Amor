// Aplicação Node que roda o servidor do site (dist/server/index.js) fora do ChatGPT Sites,
// com banco, login e arquivos do Supabase (DECISOES D-012). Hospedagem prevista: Hostinger (Node.js).
//
// O servidor original não é alterado. Esta camada:
//  * monta a URL com a origem pública oficial (SITE_ORIGIN), e não com o cabeçalho Host,
//    para que a checagem "mesma origem" dos formulários continue correta atrás do proxy;
//  * descarta cabeçalhos de identidade e de IP enviados pelo visitante;
//  * cuida das telas de entrada (/entrar), da saída e do MFA;
//  * injeta a identidade só para sessões com senha + MFA (supabase-auth.mjs).

import {readFileSync} from 'node:fs';
import {Readable} from 'node:stream';
import {safeReturnTo} from './supabase-auth.mjs';

const pageFiles = {
  '/entrar': ['entrar.html', 'text/html; charset=utf-8'],
  '/entrar.js': ['entrar.js', 'text/javascript; charset=utf-8'],
  '/entrar.css': ['entrar.css', 'text/css; charset=utf-8'],
};
const pages = Object.fromEntries(Object.entries(pageFiles).map(([path, [file, type]]) =>
  [path, {type, body: readFileSync(new URL('./pages/' + file, import.meta.url))}]));

const baseHeaders = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY'};
const loginCsp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const json = (data, status = 200, cookies = []) => withCookies(new Response(JSON.stringify(data), {status, headers: {...baseHeaders, 'Content-Type': 'application/json; charset=utf-8'}}), cookies);
const redirect = (location, cookies = []) => withCookies(new Response(null, {status: 302, headers: {...baseHeaders, Location: location}}), cookies);

function withCookies(response, cookies) {
  if (!cookies?.length) return response;
  const headers = new Headers(response.headers);
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}

const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 72;
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function createApp({worker, env, auth, siteOrigin}) {
  const origin = new URL(siteOrigin).origin;
  const sameOrigin = request => request.headers.get('Origin') === origin;

  async function readJson(request) {
    if (!sameOrigin(request)) return {error: json({error: 'Origem não permitida.'}, 403)};
    if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) return {error: json({error: 'Formato inválido.'}, 415)};
    const text = await request.text();
    if (text.length > 4096) return {error: json({error: 'Dados grandes demais.'}, 413)};
    try { return {body: JSON.parse(text || '{}')}; } catch { return {error: json({error: 'Dados inválidos.'}, 400)}; }
  }

  async function loginRoutes(request, url) {
    const p = url.pathname;
    if (p === '/signin-with-chatgpt') return redirect('/entrar?return_to=' + encodeURIComponent(safeReturnTo(url.searchParams.get('return_to'))));
    if (p === '/signout-with-chatgpt') return redirect(safeReturnTo(url.searchParams.get('return_to'), '/'), await auth.signOut(request));
    if (pages[p] && (request.method === 'GET' || request.method === 'HEAD')) {
      const page = pages[p];
      return new Response(request.method === 'HEAD' ? null : page.body, {headers: {...baseHeaders, 'Content-Type': page.type, 'Content-Security-Policy': loginCsp, 'X-Robots-Tag': 'noindex, nofollow'}});
    }
    if (!p.startsWith('/api/entrar')) return null;

    if (p === '/api/entrar/estado' && request.method === 'GET') {
      const current = await auth.session(request);
      const etapa = !current.user ? 'senha' : current.aal === 'aal2' ? 'pronto' : auth.nextStep(current.user);
      return json({etapa}, 200, current.setCookies);
    }
    if (request.method !== 'POST') return json({error: 'Método não permitido.'}, 405);
    const {body, error} = await readJson(request);
    if (error) return error;

    if (p === '/api/entrar') {
      if (!validEmail(body.email) || typeof body.senha !== 'string' || !body.senha) return json({error: 'Informe e-mail e senha.'}, 400);
      const result = await auth.signIn(body.email.trim().toLowerCase(), body.senha);
      if (!result.ok) return json({error: result.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : 'E-mail ou senha incorretos.'}, result.status);
      return json({etapa: result.etapa}, 200, result.setCookies);
    }
    if (p === '/api/entrar/recuperar') {
      if (!validEmail(body.email)) return json({error: 'Informe um e-mail válido.'}, 400);
      await auth.recover(body.email.trim().toLowerCase(), origin + '/entrar');
      return json({ok: true});
    }
    if (p === '/api/entrar/definir-senha') {
      const linkOk = typeof body.token_hash === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(body.token_hash) && ['recovery', 'invite'].includes(body.type);
      if (!linkOk && (typeof body.token !== 'string' || !body.token)) return json({error: 'Link inválido ou expirado. Peça um novo.'}, 400);
      if (!validPassword(body.senha)) return json({error: 'A senha precisa ter de 12 a 72 caracteres.'}, 400);
      if (linkOk) {
        const result = await auth.setPasswordFromLink(body.token_hash, body.type, body.senha);
        if (!result.ok) return json({error: result.status === 401 ? 'Link inválido ou expirado. Peça um novo.' : 'Não foi possível salvar esta senha. Escolha outra, mais forte.'}, result.status);
        return json({ok: true, etapa: result.etapa}, 200, result.setCookies);
      }
      const result = await auth.setPassword(body.token, body.senha);
      if (!result.ok) return json({error: result.status === 401 ? 'Link inválido ou expirado. Peça um novo.' : 'Não foi possível salvar esta senha. Escolha outra, mais forte.'}, result.status);
      return json({ok: true});
    }
    const current = await auth.session(request);
    if (!current.user) return json({error: 'Sua sessão expirou. Entre novamente.'}, 401, current.setCookies);
    if (p === '/api/entrar/mfa/cadastrar') {
      const result = await auth.enrollTotp(current.token);
      if (!result.ok) return json({error: result.status === 409 ? 'O código de segurança já está cadastrado.' : 'Não foi possível iniciar o cadastro do código.'}, result.status, current.setCookies);
      return json({factor_id: result.factor_id, qr_code: result.qr_code, secret: result.secret}, 200, current.setCookies);
    }
    if (p === '/api/entrar/mfa/verificar') {
      if (typeof body.codigo !== 'string' || !/^\d{6}$/.test(body.codigo)) return json({error: 'Digite os 6 números do aplicativo.'}, 400);
      const result = await auth.verifyTotp(current.token, body.codigo, typeof body.factor_id === 'string' ? body.factor_id : undefined);
      if (!result.ok) return json({error: result.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : 'Código incorreto ou expirado.'}, result.status, current.setCookies);
      return json({ok: true, return_to: safeReturnTo(body.return_to)}, 200, result.setCookies);
    }
    return json({error: 'Não encontrado.'}, 404);
  }

  return async function handleRequest(request) {
    const url = new URL(request.url);
    try {
      const login = await loginRoutes(request, url);
      if (login) return login;
      const current = await auth.identify(request);
      return withCookies(await worker.fetch(request, env), current.setCookies);
    } catch (error) {
      console.error('Erro no servidor:', error?.message || error);
      return json({error: 'Não foi possível concluir. Tente novamente.'}, 500);
    }
  };
}

// Converte a requisição do Node para a Request da Web, com a origem oficial.
export function toWebRequest(req, siteOrigin) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    const key = name.toLowerCase();
    if (key.startsWith('oai-') || key === 'cf-connecting-ip' || key === 'host' || key === 'connection' || key === 'transfer-encoding') continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : String(value));
  }
  // IP do visitante para o limite de envios do formulário: o último endereço da cadeia
  // X-Forwarded-For é o que o proxy da hospedagem viu (os anteriores podem ser forjados).
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  headers.set('cf-connecting-ip', forwarded.at(-1) || req.socket?.remoteAddress || 'unknown');
  const method = req.method || 'GET';
  const init = {method, headers};
  if (method !== 'GET' && method !== 'HEAD') { init.body = Readable.toWeb(req); init.duplex = 'half'; }
  return new Request(new URL(req.url || '/', siteOrigin), init);
}

export async function sendWebResponse(response, res) {
  const headers = {};
  response.headers.forEach((value, key) => { if (key !== 'set-cookie') headers[key] = value; });
  const cookies = response.headers.getSetCookie?.() || [];
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status, headers);
  if (!response.body) { res.end(); return; }
  await new Promise((resolve, reject) => {
    const stream = Readable.fromWeb(response.body);
    stream.on('error', reject);
    res.on('close', resolve);
    stream.pipe(res);
  });
}
