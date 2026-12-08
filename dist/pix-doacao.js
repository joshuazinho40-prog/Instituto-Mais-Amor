// Doações por Pix: a chave vem da configuração do painel (/api/configuracao-publica).
// Sem chave configurada, a página mostra "em breve" e o card em "Como ajudar" fica escondido.
const SVG = 'http://www.w3.org/2000/svg';

function drawQr(target, text) {
  if (typeof window.qrcode !== 'function') return false;
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount(), margin = 4, size = count + margin * 2;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  const background = document.createElementNS(SVG, 'rect');
  background.setAttribute('width', size); background.setAttribute('height', size); background.setAttribute('fill', '#fff');
  let d = '';
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (qr.isDark(row, col)) d += 'M' + (col + margin) + ' ' + (row + margin) + 'h1v1h-1z';
  }
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d); path.setAttribute('fill', '#0B2A5B'); path.setAttribute('stroke', 'none');
  svg.append(background, path);
  target.replaceChildren(svg);
  return true;
}

function formatKey(pix) {
  if (pix.tipo === 'cnpj') return pix.chave.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  return pix.chave;
}

async function copyCode(textarea, feedback) {
  try {
    await navigator.clipboard.writeText(textarea.value);
    feedback.textContent = 'Código copiado. Agora cole no app do seu banco, na opção Pix copia e cola.';
  } catch {
    textarea.focus(); textarea.select();
    feedback.textContent = 'Selecione o código acima e copie manualmente.';
  }
}

async function init() {
  const page = document.querySelector('#pix-doacao'), card = document.querySelector('#doar-pix-card');
  if (!page && !card) return;
  let pix = null;
  try {
    const response = await fetch('/api/configuracao-publica', {cache: 'no-store', signal: AbortSignal.timeout(5000)});
    if (response.ok) pix = (await response.json()).pix || null;
  } catch { pix = null; }
  if (!pix || !pix.copia_e_cola) return;
  if (card) card.hidden = false;
  if (!page) return;
  const textarea = document.querySelector('#pix-copia'), feedback = document.querySelector('#pix-copiado');
  textarea.value = pix.copia_e_cola;
  document.querySelector('#pix-nome').textContent = pix.nome;
  document.querySelector('#pix-cidade').textContent = pix.cidade;
  document.querySelector('#pix-chave').textContent = formatKey(pix);
  const qrBox = document.querySelector('#pix-qr');
  if (!drawQr(qrBox, pix.copia_e_cola)) qrBox.closest('.pix-qr-box').hidden = true;
  document.querySelector('#pix-copiar').addEventListener('click', () => copyCode(textarea, feedback));
  document.querySelector('#pix-em-breve').hidden = true;
  document.querySelector('#pix-pronto').hidden = false;
}

init();
