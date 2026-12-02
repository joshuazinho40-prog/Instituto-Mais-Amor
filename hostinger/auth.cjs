const cookieName = '__Host-ima';
const loginPage = '/entrar';

function destination(input) {
  return input === '/equipe' ? '/equipe' : input === '/admin-pedidos' ? '/admin-pedidos' : '/admin';
}

function associateSession({supabaseUrl, publishableKey, ownerEmail, ownerId, request = fetch}) {
  async function authCall(path, options = {}) {
    return request(new URL('/auth/v1/' + path, supabaseUrl), {
      method: options.method || 'GET',
      headers: {
        apikey: publishableKey, 'Content-Type': 'application/json',
        ...(options.token ? {Authorization: 'Bearer ' + options.token} : {}),
      },
      body: options.data ? JSON.stringify(options.data) : undefined,
      redirect: 'error', signal: AbortSignal.timeout(8_000),
    });
  }

  function validUser(user) {
    if (!user?.id || !user.email_confirmed_at || !user.email || user.role !== 'authenticated') return null;
    const email = user.email.trim().toLowerCase();
    if (email === ownerEmail && user.id !== ownerId) return null;
    return {id: user.id, email};
  }

  return {
    async login(email, password) {
      const response = await authCall('token?grant_type=password', {method: 'POST', data: {email, password}});
      if (response.status === 429) return {limited: true};
      if (!response.ok) return null;
      const data = await response.json();
      if (!validUser(data.user) || typeof data.access_token !== 'string') return null;
      return {token: data.access_token, expires: Math.min(Number(data.expires_in) || 0, 3600)};
    },
    async user(req) {
      const token = req.headers.cookie?.match(/(?:^|;\s*)__Host-ima=([A-Za-z0-9_.-]+)(?:;|$)/)?.[1];
      if (!token || token.length > 3800) return null;
      const response = await authCall('user', {token});
      return response.ok ? validUser(await response.json()) : null;
    },
  };
}

function showLogin(res, returnTo, message = '', status = 200) {
  return res.status(status).set('X-Robots-Tag', 'noindex, nofollow').type('html').send(
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Entrar | Instituto Mais Amor</title><link rel="stylesheet" href="/equipe.css"></head>' +
    '<body><main class="team-shell" style="max-width:30rem;margin:4rem auto;padding:1.5rem">' +
    '<a href="/">Instituto Mais Amor</a><h1>Acesso da equipe</h1>' +
    (message ? '<p role="alert">' + message + '</p>' : '') +
    '<form method="post" action="' + loginPage + '">' +
    '<input name="destino" type="hidden" value="' + returnTo + '">' +
    '<p><label for="email">E-mail</label><br><input id="email" name="email" type="email" autocomplete="username" maxlength="254" required></p>' +
    '<p><label for="senha">Senha</label><br><input id="senha" name="senha" type="password" autocomplete="current-password" maxlength="128" required></p>' +
    '<button type="submit">Entrar</button></form></main></body></html>'
  );
}

function authRoutes(app, session, origin, parseBody) {
  const cookie = {httpOnly: true, secure: true, sameSite: 'lax', path: '/'};
  app.get(loginPage, (req, res) => showLogin(res, destination(req.query.return_to)));
  app.post(loginPage, parseBody, async (req, res) => {
    const returnTo = destination(req.body?.destino);
    if (req.get('Origin') !== origin) return res.sendStatus(403);
    const email = req.body?.email;
    const password = req.body?.senha;
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || !password || password.length > 128) {
      return showLogin(res, returnTo, 'Confira o e-mail e a senha.', 400);
    }
    const result = await session.login(email.trim().toLowerCase(), password);
    if (result?.limited) return showLogin(res, returnTo, 'Aguarde alguns minutos antes de tentar novamente.', 429);
    if (!result?.expires) return showLogin(res, returnTo, 'Confira o e-mail e a senha.', 401);
    return res.cookie(cookieName, result.token, {...cookie, maxAge: result.expires * 1000}).redirect(303, returnTo);
  });
  app.post('/sair', (req, res) => {
    if (req.get('Origin') !== origin) return res.sendStatus(403);
    return res.clearCookie(cookieName, cookie).redirect(303, loginPage);
  });
}

module.exports = {associateSession, authRoutes};
