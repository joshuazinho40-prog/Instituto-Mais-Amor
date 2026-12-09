// Aviso por e-mail de pedido novo (SMTP com TLS, sem dependência extra).
// Fica desligado até as variáveis IMA_SMTP_USER, IMA_SMTP_PASS e IMA_ALERT_TO existirem na hospedagem.
// O e-mail não leva nome, contato nem mensagem: só o tipo, o código e o link do painel.
const tls = require('node:tls');

const types = {acolhimento: 'Pedido de apoio', voluntariado: 'Voluntariado', ajudante: 'Oferta de ajuda', parcerias: 'Parceria', contato: 'Contato geral'};

function smtpSend({host, port, user, pass, from, to, subject, text, timeout = 15000}) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({host, port, servername: host});
    socket.setTimeout(timeout, () => socket.destroy(new Error('Tempo esgotado no envio do aviso.')));
    let buffer = '';
    const steps = [];
    const expect = (code, next) => steps.push({code, next});
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      let index;
      while ((index = buffer.search(/^\d{3} .*\r?\n/m)) !== -1) {
        const end = buffer.indexOf('\n', index);
        const line = buffer.slice(index, end).trim();
        buffer = buffer.slice(end + 1);
        const step = steps.shift();
        if (!step) return;
        if (!line.startsWith(String(step.code))) return socket.destroy(new Error('Servidor de e-mail recusou: ' + line.slice(0, 3)));
        step.next?.();
      }
    });
    socket.on('error', reject);
    socket.on('close', () => steps.length ? reject(new Error('Conexão de e-mail encerrada.')) : resolve());
    const send = line => socket.write(line + '\r\n');
    const b64 = value => Buffer.from(value, 'utf8').toString('base64');
    const header = value => '=?UTF-8?B?' + b64(value) + '?=';
    expect(220, () => send('EHLO institutomaisamor'));
    expect(250, () => send('AUTH LOGIN'));
    expect(334, () => send(b64(user)));
    expect(334, () => send(b64(pass)));
    expect(235, () => send('MAIL FROM:<' + from + '>'));
    to.forEach((address, i) => expect(250, () => send('RCPT TO:<' + address + '>')));
    expect(250, () => send('DATA'));
    expect(354, () => {
      send(['From: ' + header('Instituto Mais Amor') + ' <' + from + '>', 'To: ' + to.join(', '), 'Subject: ' + header(subject),
        'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(text).replace(/.{76}/g, '$&\r\n'), '.'].join('\r\n'));
    });
    expect(250, () => send('QUIT'));
    expect(221, () => socket.end());
  });
}

function newRequestNotifier(env = process.env, {origin, sender = smtpSend, now = Date.now} = {}) {
  const user = env.IMA_SMTP_USER?.trim(), pass = env.IMA_SMTP_PASS?.trim();
  const to = (env.IMA_ALERT_TO || '').split(',').map(v => v.trim()).filter(v => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)).slice(0, 5);
  if (!user || !pass || !to.length) return null;
  const host = env.IMA_SMTP_HOST?.trim() || 'smtp.gmail.com', port = Number(env.IMA_SMTP_PORT || 465);
  let sent = [];
  return async ({tipo, codigo}) => {
    const t = now();
    sent = sent.filter(time => t - time < 3600000);
    if (sent.length >= 20) return false; // no máximo 20 avisos por hora
    sent.push(t);
    const label = types[tipo] || 'Pedido';
    const text = 'Chegou um novo registro pelo site do Instituto Mais Amor.\n\nTipo: ' + label + '\nCódigo: ' + codigo +
      '\n\nAbra o painel para ver os detalhes: ' + origin + '/admin#crm\n\nEste aviso não traz dados pessoais. Responda a pessoa somente pelo painel.';
    try { await sender({host, port, user, pass, from: user, to, subject: 'Novo registro no site: ' + label, text}); return true; }
    catch (error) { console.error('Aviso por e-mail não enviado: ' + error.message); return false; }
  };
}

module.exports = {newRequestNotifier, smtpSend};
