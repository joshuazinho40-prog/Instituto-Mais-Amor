// Login da equipe com Supabase Auth: e-mail + senha + MFA (TOTP) obrigatório (DECISOES D-010/D-012).
//
// Como o código do servidor (worker/*.js) identifica a pessoa pelos cabeçalhos
// `oai-authenticated-user-id` e `oai-authenticated-user-email` (herança do ChatGPT Sites),
// o servidor Node:
//   1. APAGA esses cabeçalhos de toda requisição recebida (ninguém pode forjá-los);
//   2. só os recria quando a sessão do Supabase é válida E tem nível aal2 (senha + código MFA).
// Assim as regras de permissão já testadas continuam valendo sem alteração.
//
// Os tokens ficam em cookies HttpOnly (o JavaScript da página não os lê) com SameSite=Lax.
// A validade do token é confirmada no próprio Supabase (GET /auth/v1/user), com cache curto.

import {createHash} from 'node:crypto';

export const ACCESS_COOKIE = 'ima_sessao';
export const REFRESH_COOKIE = 'ima_renovacao';
const IDENTITY_HEADERS = ['oai-authenticated-user-id', 'oai-authenticated-user-email'];
const CACHE_MS = 60_000;

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      const key = part.slice(0, i).trim();
      try { out[key] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* cookie malformado: ignorado */ }
    }
  }
  return out;
}

// Lê as declarações do JWT SEM verificar a assinatura. Só é usado depois que o Supabase
// confirmou o token (ou para saber se ele já expirou e precisa ser renovado).
export function jwtClaims(token) {
  try { return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8')); } catch { return null; }
}

// O Supabase devolve o QR Code do MFA como SVG puro ("<svg ...>") ou como endereço
// "data:img/svg+xml;utf-8,<svg ...>" sem codificação; nenhum dos dois funciona como
// `src` de imagem em todos os navegadores. Converte para "data:image/svg+xml;base64,...".
export function qrImage(value) {
  const text = String(value || '');
  if (text.startsWith('data:image/svg+xml;base64,')) return text;
  let start = text.indexOf('<svg');
  let svg = start >= 0 ? text.slice(start) : '';
  if (!svg && text.includes('%3Csvg')) {
    try { const decoded = decodeURIComponent(text.slice(text.indexOf(',') + 1)); start = decoded.indexOf('<svg'); svg = start >= 0 ? decoded.slice(start) : ''; } catch { svg = ''; }
  }
  return svg ? 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64') : '';
}

export function safeReturnTo(value, fallback = '/admin') {
  const text = String(value || '');
  return text.startsWith('/') && !text.startsWith('//') && !text.startsWith('/\\') && !/[\r\n]/.test(text) ? text : fallback;
}

export function createSupabaseAuth({url, publishableKey, secure = true, fetchImpl = fetch}) {
  if (!url || !publishableKey) throw new Error('Auth: SUPABASE_URL e chave publicável são obrigatórias.');
  const base = url.replace(/\/+$/, '') + '/auth/v1';
  const cache = new Map();

  const call = async (path, {method = 'GET', token, body} = {}) => {
    const headers = {apikey: publishableKey, 'Content-Type': 'application/json'};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetchImpl(base + path, {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
    let data = null;
    try { data = await response.json(); } catch { /* resposta sem JSON */ }
    return {ok: response.ok, status: response.status, data};
  };

  const cookie = (name, value, maxAge) =>
    `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  const sessionCookies = session => [
    cookie(ACCESS_COOKIE, session.access_token, Math.max(60, Number(session.expires_in) || 3600)),
    cookie(REFRESH_COOKIE, session.refresh_token, 60 * 60 * 24 * 7),
  ];
  const clearCookies = () => [cookie(ACCESS_COOKIE, '', 0), cookie(REFRESH_COOKIE, '', 0)];

  const fingerprint = token => createHash('sha256').update(token).digest('hex');
  // `fresh`: ignora o cache (etapas do MFA precisam da lista de fatores atualizada).
  async function validate(token, {fresh = false} = {}) {
    const key = fingerprint(token);
    const hit = cache.get(key);
    if (!fresh && hit && hit.until > Date.now()) return hit.user;
    const result = await call('/user', {token});
    const user = result.ok && result.data?.id ? result.data : null;
    if (cache.size > 500) cache.clear();
    cache.set(key, {user, until: Date.now() + (user ? CACHE_MS : 5_000)});
    return user;
  }

  // Sessão atual a partir dos cookies, renovando o token expirado quando houver renovação.
  async function session(request) {
    const cookies = parseCookies(request.headers.get('cookie'));
    let token = cookies[ACCESS_COOKIE] || '';
    const setCookies = [];
    const claims = token ? jwtClaims(token) : null;
    const expired = !claims || !claims.exp || claims.exp * 1000 < Date.now() + 10_000;
    if ((!token || expired) && cookies[REFRESH_COOKIE]) {
      const refreshed = await call('/token?grant_type=refresh_token', {method: 'POST', body: {refresh_token: cookies[REFRESH_COOKIE]}});
      if (refreshed.ok && refreshed.data?.access_token) {
        token = refreshed.data.access_token;
        setCookies.push(...sessionCookies(refreshed.data));
      } else {
        return {user: null, aal: null, token: null, setCookies: clearCookies()};
      }
    } else if (!token || expired) {
      return {user: null, aal: null, token: null, setCookies};
    }
    const user = await validate(token);
    if (!user) return {user: null, aal: null, token: null, setCookies: clearCookies()};
    return {user, aal: jwtClaims(token)?.aal || 'aal1', token, setCookies};
  }

  // Cabeçalhos de identidade para o servidor: apagados sempre; recriados só com aal2.
  async function identify(request) {
    for (const name of IDENTITY_HEADERS) request.headers.delete(name);
    const current = await session(request);
    if (current.user && current.aal === 'aal2' && current.user.email) {
      request.headers.set('oai-authenticated-user-id', current.user.id);
      request.headers.set('oai-authenticated-user-email', String(current.user.email).toLowerCase());
    }
    return current;
  }

  const verifiedTotp = user => (user?.factors || []).filter(f => f.factor_type === 'totp' && f.status === 'verified');
  const nextStep = user => (verifiedTotp(user).length ? 'mfa_verificar' : 'mfa_cadastrar');

  return {
    identify,
    session,
    clearCookies,
    sessionCookies,
    nextStep,

    async signIn(email, password) {
      const result = await call('/token?grant_type=password', {method: 'POST', body: {email, password}});
      if (!result.ok || !result.data?.access_token) return {ok: false, status: result.status === 429 ? 429 : 401};
      return {ok: true, etapa: nextStep(result.data.user), setCookies: sessionCookies(result.data)};
    },

    // Define a senha a partir do link de convite ou de recuperação (o token vem do e-mail do Supabase).
    async setPassword(accessToken, password) {
      const user = await validate(accessToken);
      if (!user) return {ok: false, status: 401};
      const result = await call('/user', {method: 'PUT', token: accessToken, body: {password}});
      if (!result.ok) return {ok: false, status: result.status === 422 ? 422 : 400, mensagem: result.data?.msg || result.data?.message};
      return {ok: true};
    },

    // Link do e-mail no formato recomendado pelo Supabase: `/entrar?token_hash=...&type=recovery`.
    // Abrir a página NÃO gasta o link (verificadores de e-mail e pré-carregamento do navegador
    // abrem links sozinhos); ele só é trocado por uma sessão quando a pessoa envia a nova senha.
    async setPasswordFromLink(tokenHash, type, password) {
      const verified = await call('/verify', {method: 'POST', body: {type, token_hash: tokenHash}});
      if (!verified.ok || !verified.data?.access_token) return {ok: false, status: 401};
      const result = await call('/user', {method: 'PUT', token: verified.data.access_token, body: {password}});
      if (!result.ok) return {ok: false, status: result.status === 422 ? 422 : 400, mensagem: result.data?.msg || result.data?.message};
      return {ok: true, etapa: nextStep(verified.data.user), setCookies: sessionCookies(verified.data)};
    },

    async recover(email, redirectTo) {
      await call('/recover?redirect_to=' + encodeURIComponent(redirectTo), {method: 'POST', body: {email}});
      return {ok: true}; // Mesma resposta sempre: não revela se o e-mail existe.
    },

    async enrollTotp(token) {
      const user = await validate(token, {fresh: true});
      if (!user) return {ok: false, status: 401};
      if (verifiedTotp(user).length) return {ok: false, status: 409};
      // Cadastros iniciados e não concluídos são descartados para não acumular fatores pendentes.
      for (const factor of (user.factors || []).filter(f => f.status !== 'verified')) {
        await call('/factors/' + encodeURIComponent(factor.id), {method: 'DELETE', token});
      }
      const result = await call('/factors', {method: 'POST', token, body: {factor_type: 'totp', friendly_name: 'Instituto Mais Amor ' + Date.now()}});
      if (!result.ok || !result.data?.id) return {ok: false, status: 502};
      return {ok: true, factor_id: result.data.id, qr_code: qrImage(result.data.totp?.qr_code), secret: result.data.totp?.secret};
    },

    async verifyTotp(token, code, factorId) {
      const user = await validate(token, {fresh: true});
      if (!user) return {ok: false, status: 401};
      const factors = user.factors || [];
      const factor = factorId ? factors.find(f => f.id === factorId && f.factor_type === 'totp') : verifiedTotp(user)[0];
      if (!factor) return {ok: false, status: 400};
      const challenge = await call(`/factors/${encodeURIComponent(factor.id)}/challenge`, {method: 'POST', token, body: {}});
      if (!challenge.ok || !challenge.data?.id) return {ok: false, status: 502};
      const verified = await call(`/factors/${encodeURIComponent(factor.id)}/verify`, {method: 'POST', token, body: {challenge_id: challenge.data.id, code}});
      if (!verified.ok || !verified.data?.access_token) return {ok: false, status: verified.status === 429 ? 429 : 401};
      cache.clear();
      return {ok: true, setCookies: sessionCookies(verified.data)};
    },

    async signOut(request) {
      const token = parseCookies(request.headers.get('cookie'))[ACCESS_COOKIE];
      if (token) { try { await call('/logout', {method: 'POST', token}); } catch { /* sai mesmo assim */ } }
      cache.clear();
      return clearCookies();
    },
  };
}
