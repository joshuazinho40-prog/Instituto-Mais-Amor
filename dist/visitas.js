// Contador de visitas do Instituto: conta a página vista e os cliques nos
// botões principais. Sem cookies, sem guardar nada no aparelho e sem enviar
// dados pessoais. Quem ativa "Não rastrear" ou "Controle Global de Privacidade"
// não é contado.
const optOut = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
const send = (event, path = location.pathname) => {
  if (optOut) return;
  const params = new URLSearchParams(location.search);
  const body = JSON.stringify({
    p: path,
    e: event,
    r: event === 'pagina' ? document.referrer : '',
    u: event === 'pagina' ? (params.get('utm_source') || params.get('origem') || '') : '',
  });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/visita', new Blob([body], {type: 'application/json'}))) return;
  } catch {}
  fetch('/api/visita', {method: 'POST', headers: {'Content-Type': 'application/json'}, body, keepalive: true, credentials: 'omit'}).catch(() => {});
};

// Prévias do painel não contam.
if (!/[?&]preview=1/.test(location.search)) {
  send('pagina');
  const rules = [
    [/\/doar(\.html)?(#|$|\?)|pix|mpago\.la|mercadopago|asaas\.com|pagbank|pag\.ae|stripe\.com/i, 'doar'],
    [/acolhimento(\.html)?/i, 'acolhimento'],
    [/voluntari/i, 'voluntario'],
    [/wa\.me|api\.whatsapp\.com|whatsapp:\/\//i, 'whatsapp'],
    [/instagram\.com/i, 'instagram'],
    [/\/contato(\.html)?(#|$|\?)|^mailto:/i, 'contato'],
  ];
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('.pst-video-play')) return send('aula');
    if (target.closest('[data-pst-copy], .pst-share-button')) return send('compartilhar');
    const link = target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    const rule = rules.find(([pattern]) => pattern.test(href));
    if (rule) send(rule[1]);
  }, {capture: true, passive: true});
}
