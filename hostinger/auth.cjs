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

  const totpFactor = user => (user?.factors || []).find(item => item.factor_type === 'totp' && item.status === 'verified');
  // Confirma o código do app autenticador e devolve o acesso já confirmado (duas etapas).
  async function confirmCode(token, factor, code) {
    if (!factor || !/^[A-Za-z0-9-]{1,64}$/.test(factor.id)) return null;
    const factorPath = 'factors/' + factor.id;
    const challenge = await authCall(factorPath + '/challenge', {method: 'POST', token, data: {}});
    if (challenge.status === 429) return {limited: true};
    if (!challenge.ok) return null;
    const verify = await authCall(factorPath + '/verify', {method: 'POST', token, data: {challenge_id: (await challenge.json()).id, code}});
    if (verify.status === 429) return {limited: true};
    if (!verify.ok) return {badCode: true};
    const data = await verify.json();
    return typeof data.access_token === 'string' ? {token: data.access_token, expires: Number(data.expires_in) || 0} : null;
  }
  // Nível de acesso gravado no próprio acesso do Supabase (aal1 = só senha, aal2 = senha e código).
  const accessLevel = token => { try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aal; } catch { return null; } };

  function validUser(user) {
    if (!user?.id || !user.email_confirmed_at || !user.email || user.role !== 'authenticated') return null;
    const email = user.email.trim().toLowerCase();
    if (email === ownerEmail && user.id !== ownerId) return null;
    return {id: user.id, email};
  }

  return {
    async login(email, password, code) {
      const response = await authCall('token?grant_type=password', {method: 'POST', data: {email, password}});
      if (response.status === 429) return {limited: true};
      if (!response.ok) return null;
      const data = await response.json();
      if (!validUser(data.user) || typeof data.access_token !== 'string') return null;
      let token = data.access_token, expires = Number(data.expires_in) || 0;
      const factor = totpFactor(data.user);
      if (factor) {
        if (!code) return {needsCode: true};
        const confirmed = await confirmCode(token, factor, code);
        if (!confirmed?.token) return confirmed;
        token = confirmed.token;
        expires = confirmed.expires || expires;
      }
      return {token, expires: Math.min(expires, 3600)};
    },
    // Pede ao Supabase o e-mail com o link para criar uma nova senha.
    async recover(email, redirectTo) {
      const response = await authCall('recover?redirect_to=' + encodeURIComponent(redirectTo), {method: 'POST', data: {email}});
      if (response.status === 429) return {limited: true};
      return {ok: response.ok};
    },
    // Troca a senha com o acesso temporário que chega no link do e-mail.
    // Quem ativou a verificação em duas etapas precisa confirmar o código do app autenticador antes.
    async newPassword(token, password, code) {
      if (code) {
        const me = await authCall('user', {token});
        if (!me.ok) return null;
        const confirmed = await confirmCode(token, totpFactor(await me.json()), code);
        if (!confirmed?.token) return confirmed;
        token = confirmed.token;
      }
      const response = await authCall('user', {method: 'PUT', token, data: {password}});
      if (response.status === 429) return {limited: true};
      if (response.status === 422) return {weak: true};
      if (response.status === 401 && !code && (await response.json().catch(() => ({}))).error_code === 'insufficient_aal') return {needsCode: true};
      if (!response.ok) return null;
      return validUser(await response.json()) ? {ok: true} : null;
    },
    async user(req) {
      const token = req.headers.cookie?.match(/(?:^|;\s*)__Host-ima=([A-Za-z0-9_.-]+)(?:;|$)/)?.[1];
      if (!token || token.length > 3800) return null;
      const response = await authCall('user', {token});
      if (!response.ok) return null;
      const user = await response.json();
      if (totpFactor(user) && accessLevel(token) !== 'aal2') return null;
      return validUser(user);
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
    '<p><label for="codigo">Código de 6 números do app autenticador</label><br><input id="codigo" name="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6"><br><small>Se sua conta usa verificação em duas etapas, digite o código do app. Se não usa, deixe este campo vazio.</small></p>' +
    '<button type="submit">Entrar</button></form>' +
    '<p><a href="' + recoverPage + '">Esqueci minha senha</a></p></main>' +
    '<script src="' + loginPage + '.js"></script></body></html>'
  );
}

const recoverPage = loginPage + '/recuperar';
const newPasswordPage = loginPage + '/nova-senha';

function page(res, title, body, status = 200) {
  return res.status(status).set('X-Robots-Tag', 'noindex, nofollow').type('html').send(
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + title + ' | Instituto Mais Amor</title><link rel="stylesheet" href="/equipe.css"></head>' +
    '<body><main class="team-shell" style="max-width:30rem;margin:4rem auto;padding:1.5rem">' +
    '<a href="/">Instituto Mais Amor</a>' + body + '</main></body></html>'
  );
}

function showRecover(res, message = '', status = 200) {
  return page(res, 'Recuperar senha', '<h1>Esqueci minha senha</h1>' +
    (message ? '<p role="alert">' + message + '</p>' : '<p>Informe o e-mail da equipe. Vamos enviar um link para você criar uma nova senha.</p>') +
    '<form method="post" action="' + recoverPage + '">' +
    '<p><label for="email">E-mail</label><br><input id="email" name="email" type="email" autocomplete="username" maxlength="254" required></p>' +
    '<button type="submit">Enviar link</button></form>' +
    '<p><a href="' + loginPage + '">Voltar para o login</a></p>', status);
}

function showNewPassword(res, message = '', status = 200, token = '', askCode = false) {
  return page(res, 'Nova senha', '<h1>Criar nova senha</h1>' +
    '<p id="aviso-link" role="alert"' + (message ? '' : ' hidden') + '>' + message + '</p>' +
    '<form id="form-nova-senha" method="post" action="' + newPasswordPage + '">' +
    '<input id="token" name="token" type="hidden" value="' + token + '">' +
    '<p><label for="senha">Nova senha (mínimo de 12 caracteres, com letras e números)</label><br><input id="senha" name="senha" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></p>' +
    '<p><label for="confirmacao">Repita a nova senha</label><br><input id="confirmacao" name="confirmacao" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></p>' +
    '<p><label for="codigo">Código de 6 números do app autenticador</label><br><input id="codigo" name="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6"><br><small>Se sua conta usa verificação em duas etapas, digite o código do app. Se não usa, deixe este campo vazio.</small></p>' +
    '<button type="submit">Salvar nova senha</button></form>' +
    '<p><a href="' + recoverPage + '">Pedir outro link</a></p>' +
    '<script src="' + newPasswordPage + '.js"></script>', status);
}

// O Supabase devolve o acesso temporário depois do # do endereço, que não chega ao servidor.
// Este script copia esse acesso para o formulário e limpa o endereço.
const newPasswordScript = `(function(){
var dados=new URLSearchParams(location.hash.slice(1));
var aviso=document.getElementById('aviso-link'),token=document.getElementById('token');
if(location.hash)history.replaceState(null,'',location.pathname);
if(dados.get('access_token')&&dados.get('type')==='recovery'){token.value=dados.get('access_token');return;}
if(token.value)return;
if(!aviso.hidden)return;
aviso.textContent=dados.get('error')?'Este link expirou ou já foi usado. Peça um novo link.':'Abra esta página pelo link que chegou no seu e-mail.';
aviso.hidden=false;
document.getElementById('form-nova-senha').hidden=true;
})();`;

// Link de recuperação enviado pelo painel do Supabase volta para a tela de login
// (endereço do site configurado lá), com o acesso temporário depois do #.
// Sem este desvio, a pessoa cai no login normal e nunca cria a nova senha.
const loginScript = `(function(){
var dados=new URLSearchParams(location.hash.slice(1));
if((dados.get('access_token')&&dados.get('type')==='recovery')||dados.get('error')){
location.replace('${newPasswordPage}'+location.hash);
}
})();`;

function authRoutes(app, session, origin, parseBody) {
  const cookie = {httpOnly: true, secure: true, sameSite: 'lax', path: '/'};
  app.get(loginPage, (req, res) => showLogin(res, destination(req.query.return_to)));
  app.get(loginPage + '.js', (_req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').send(loginScript));
  app.post(loginPage, parseBody, async (req, res) => {
    const returnTo = destination(req.body?.destino);
    if (req.get('Origin') !== origin) return res.sendStatus(403);
    const email = req.body?.email;
    const password = req.body?.senha;
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || !password || password.length > 128) {
      return showLogin(res, returnTo, 'Confira o e-mail e a senha.', 400);
    }
    const code = typeof req.body?.codigo === 'string' ? req.body.codigo.trim() : '';
    if (code && !/^[0-9]{6}$/.test(code)) return showLogin(res, returnTo, 'Digite os 6 números que aparecem agora no app autenticador.', 400);
    const result = await session.login(email.trim().toLowerCase(), password, code || undefined);
    if (result?.limited) return showLogin(res, returnTo, 'Aguarde alguns minutos antes de tentar novamente.', 429);
    if (result?.needsCode) return showLogin(res, returnTo, 'Sua conta usa verificação em duas etapas. Digite a senha de novo e o código de 6 números do app autenticador.', 401);
    if (result?.badCode) return showLogin(res, returnTo, 'Esse código não foi aceito. Digite a senha de novo e o código que aparece agora no app.', 401);
    if (!result?.expires) return showLogin(res, returnTo, 'Confira o e-mail e a senha.', 401);
    return res.cookie(cookieName, result.token, {...cookie, maxAge: result.expires * 1000}).redirect(303, returnTo);
  });
  app.get(recoverPage, (_req, res) => showRecover(res));
  app.post(recoverPage, parseBody, async (req, res) => {
    if (req.get('Origin') !== origin) return res.sendStatus(403);
    const email = req.body?.email;
    if (typeof email !== 'string' || !email.includes('@') || email.length > 254) {
      return showRecover(res, 'Confira o e-mail digitado.', 400);
    }
    const result = await session.recover(email.trim().toLowerCase(), origin + newPasswordPage);
    if (result?.limited) return showRecover(res, 'Aguarde alguns minutos antes de pedir outro link.', 429);
    // A mesma resposta para e-mail cadastrado ou não, para não revelar quem faz parte da equipe.
    return showRecover(res, 'Se este e-mail fizer parte da equipe, o link chega em alguns minutos. Confira também a caixa de spam.');
  });
  app.get(newPasswordPage, (_req, res) => showNewPassword(res));
  app.get(newPasswordPage + '.js', (_req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').send(newPasswordScript));
  // Registra só o motivo da recusa, sem e-mail, senha ou acesso, para entender falhas pelo log da Hostinger.
  const refuse = reason => console.log('Nova senha não salva: ' + reason);
  app.post(newPasswordPage, parseBody, async (req, res) => {
    if (req.get('Origin') !== origin) { refuse('origem diferente do site'); return res.sendStatus(403); }
    const {token, senha, confirmacao, codigo} = req.body || {};
    if (typeof token !== 'string' || !/^[A-Za-z0-9_.-]{20,3800}$/.test(token)) {
      refuse(token ? 'acesso do link em formato inesperado' : 'página aberta sem o acesso do link');
      return showNewPassword(res, 'Este link expirou ou já foi usado. Peça um novo link.', 400);
    }
    const code = typeof codigo === 'string' ? codigo.trim() : codigo;
    const askCode = code !== undefined && code !== '';
    if (askCode && (typeof code !== 'string' || !/^[0-9]{6}$/.test(code))) {
      refuse('código em formato inesperado');
      return showNewPassword(res, 'Digite os 6 números que aparecem agora no app autenticador.', 400, token, true);
    }
    if (typeof senha !== 'string' || senha.length < 12 || senha.length > 128) {
      refuse('tamanho da senha');
      return showNewPassword(res, 'A senha precisa ter de 12 a 128 caracteres.', 400, token, askCode);
    }
    if (senha !== confirmacao) {
      refuse('senhas diferentes');
      return showNewPassword(res, 'As duas senhas ficaram diferentes. Digite de novo.', 400, token, askCode);
    }
    const result = await session.newPassword(token, senha, askCode ? code : undefined);
    if (!result?.ok) refuse(result?.limited ? 'limite do Supabase' : result?.weak ? 'senha fraca' : result?.needsCode ? 'falta o código do app autenticador' : result?.badCode ? 'código do app autenticador recusado' : 'Supabase recusou o acesso do link');
    else console.log('Nova senha salva.');
    if (result?.limited) return showNewPassword(res, 'Aguarde alguns minutos antes de tentar novamente.', 429, token, askCode);
    if (result?.weak) return showNewPassword(res, 'Essa senha é curta ou fácil de adivinhar. Use 12 caracteres ou mais, misturando letras e números.', 400, token, askCode);
    if (result?.needsCode) return showNewPassword(res, 'Sua conta usa verificação em duas etapas. Digite a nova senha de novo e o código de 6 números do app autenticador.', 400, token, true);
    if (result?.badCode) return showNewPassword(res, 'Esse código não foi aceito. Digite a senha de novo e o código que aparece agora no app.', 400, token, true);
    if (!result?.ok) return showNewPassword(res, 'Este link expirou ou já foi usado. Peça um novo link.', 401);
    return showLogin(res, '/admin', 'Senha alterada. Entre com a nova senha.');
  });
  app.post('/sair', (req, res) => {
    if (req.get('Origin') !== origin) return res.sendStatus(403);
    return res.clearCookie(cookieName, cookie).redirect(303, loginPage);
  });
}

module.exports = {associateSession, authRoutes};
