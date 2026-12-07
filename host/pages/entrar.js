// Fluxo de entrada da equipe: senha → código MFA (cadastro na primeira vez) → painel.
// Os tokens de sessão nunca passam por este script: o servidor os guarda em cookies HttpOnly.
// Exceção: o token do link de convite/recuperação chega no endereço (#access_token=...),
// é usado uma vez para definir a senha e apagado do endereço imediatamente.

const params = new URLSearchParams(location.search);
const returnTo = (() => {
  const value = params.get('return_to') || '/admin';
  return value.startsWith('/') && !value.startsWith('//') ? value : '/admin';
})();
const status = document.getElementById('status');
const forms = [...document.querySelectorAll('form[data-etapa]')];
let factorId = null;
let linkToken = null;
// Link novo do e-mail: /entrar?token_hash=...&type=recovery|invite (só é usado ao salvar a senha).
let linkHash = ['recovery', 'invite'].includes(params.get('type')) && params.get('token_hash')
  ? {token_hash: params.get('token_hash'), type: params.get('type')} : null;

function say(text, kind = 'erro') {
  status.textContent = text || '';
  status.className = 'aviso ' + (text ? kind : '');
}

function show(etapa) {
  for (const form of forms) form.hidden = form.dataset.etapa !== etapa;
  const form = forms.find(f => f.dataset.etapa === etapa);
  form?.querySelector('input')?.focus();
  if (etapa === 'mfa_cadastrar') startEnrollment();
}

async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await response.json(); } catch { /* sem corpo */ }
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente novamente.');
  return data;
}

async function busy(form, task) {
  const buttons = form.querySelectorAll('button');
  buttons.forEach(b => { b.disabled = true; });
  say('');
  try { await task(); } catch (error) { say(error.message); } finally { buttons.forEach(b => { b.disabled = false; }); }
}

function finish() {
  say('Acesso confirmado. Abrindo o painel…', 'ok');
  location.assign(returnTo);
}

async function startEnrollment() {
  try {
    const data = await api('/api/entrar/mfa/cadastrar', {});
    factorId = data.factor_id;
    const qr = document.getElementById('qr');
    if (data.qr_code) { qr.src = data.qr_code; qr.hidden = false; }
    document.getElementById('segredo').textContent = data.secret || '';
  } catch (error) { say(error.message); }
}

document.getElementById('form-senha').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  busy(form, async () => {
    const data = await api('/api/entrar', {email: form.email.value.trim(), senha: form.senha.value});
    form.senha.value = '';
    show(data.etapa);
  });
});

document.getElementById('form-recuperar').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  busy(form, async () => {
    await api('/api/entrar/recuperar', {email: form.email.value.trim()});
    say('Pedido registrado. Se o e-mail estiver cadastrado, o link chega em alguns minutos (confira também o spam). Abra só o e-mail mais recente e clique no link uma vez. Se não chegar, aguarde 1 hora antes de pedir outro: o envio de e-mails tem limite por hora.', 'ok');
  });
});

document.getElementById('form-definir').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.senha.value !== document.getElementById('confirmar-senha').value) { say('As duas senhas precisam ser iguais.'); return; }
  busy(form, async () => {
    const data = await api('/api/entrar/definir-senha', linkHash ? {...linkHash, senha: form.senha.value} : {token: linkToken, senha: form.senha.value});
    linkToken = null;
    linkHash = null;
    form.reset();
    if (data.etapa) { show(data.etapa); say('Senha salva. Agora cadastre o código de segurança.', 'ok'); return; }
    show('senha');
    say('Senha salva. Agora entre com seu e-mail e a nova senha.', 'ok');
  });
});

for (const id of ['form-cadastrar', 'form-verificar']) {
  document.getElementById(id).addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    busy(form, async () => {
      await api('/api/entrar/mfa/verificar', {codigo: form.codigo.value.trim(), factor_id: id === 'form-cadastrar' ? factorId : undefined, return_to: returnTo});
      finish();
    });
  });
}

document.getElementById('ir-recuperar').addEventListener('click', () => show('recuperar'));
for (const button of document.querySelectorAll('[data-voltar]')) button.addEventListener('click', () => show('senha'));

(async () => {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (location.hash || linkHash) {
    // Tira o código do link do endereço (não fica no histórico nem é copiado por engano).
    const clean = new URLSearchParams(location.search);
    clean.delete('token_hash'); clean.delete('type');
    history.replaceState(null, '', location.pathname + (clean.toString() ? '?' + clean : ''));
  }
  if (linkHash) { show('definir'); return; }
  if (fragment.get('error_description')) { show('senha'); say('Link inválido ou expirado. Peça um novo.'); return; }
  if (fragment.get('access_token') && ['invite', 'recovery', 'signup'].includes(fragment.get('type'))) {
    linkToken = fragment.get('access_token');
    show('definir');
    return;
  }
  try {
    const {etapa} = await api('/api/entrar/estado');
    if (etapa === 'pronto') finish(); else show(etapa);
  } catch (error) { show('senha'); say(error.message); }
})();
