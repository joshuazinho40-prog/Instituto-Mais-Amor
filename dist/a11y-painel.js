const api = window.imaAcessibilidade, raiz = document.documentElement;
if (api && !document.getElementById('a11y-painel')) {
  const p = api.pref;
  const NIVEIS = ['Normal', 'Grande', 'Maior', 'Muito grande'];
  const OPCOES = [
    ['espaco', 'Mais espaço no texto', 'Afasta as letras e as linhas'],
    ['fonte', 'Letra mais fácil de ler', 'Troca o desenho das letras'],
    ['contraste', 'Alto contraste', 'Fundo preto com letras claras'],
    ['links', 'Destacar links', 'Sublinha tudo o que leva a outra página'],
    ['parado', 'Parar animações', 'Nada se mexe sozinho na tela'],
    ['calmo', 'Modo calmo', 'Fundo liso, cores suaves e sem movimento'],
  ];
  const caixa = document.createElement('div');
  caixa.className = 'a11y';
  caixa.innerHTML = `
  <button type="button" class="a11y-abrir" aria-expanded="false" aria-controls="a11y-painel">
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="4" r="2.2" fill="currentColor"/><path d="M4 8.5c5 1.6 11 1.6 16 0M9.5 9.6V14L7.5 21M14.5 9.6V14l2 7M9.5 14h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span>Acessibilidade</span>
  </button>
  <div id="a11y-painel" class="a11y-painel" role="dialog" aria-labelledby="a11y-titulo" tabindex="-1" hidden>
    <div class="a11y-topo"><h2 id="a11y-titulo">Acessibilidade</h2>
      <button type="button" class="a11y-fechar">Fechar</button></div>
    <div class="a11y-letra" role="group" aria-labelledby="a11y-letra-rotulo">
      <strong id="a11y-letra-rotulo">Tamanho da letra</strong>
      <button type="button" data-passo="-1" aria-label="Diminuir a letra">A−</button>
      <span class="a11y-nivel"></span>
      <button type="button" data-passo="1" aria-label="Aumentar a letra">A+</button>
    </div>
    ${OPCOES.map(([id, nome, ajuda]) => `<button type="button" class="a11y-opcao" role="switch" data-opcao="${id}" aria-labelledby="a11y-n-${id}" aria-describedby="a11y-d-${id}">
      <span><strong id="a11y-n-${id}">${nome}</strong><small id="a11y-d-${id}">${ajuda}</small></span><i aria-hidden="true"></i></button>`).join('')}
    <button type="button" class="a11y-limpar">Voltar ao normal</button>
    <p class="a11y-aviso" role="status"></p>
  </div>`;
  // Logo depois do "Pular para o conteúdo": segundo item de quem usa Tab.
  const pular = document.querySelector('body > .skip');
  if (pular) pular.after(caixa); else document.body.prepend(caixa);

  const $ = s => caixa.querySelector(s);
  const abrir = $('.a11y-abrir'), painel = $('.a11y-painel'), aviso = $('.a11y-aviso');

  // O cinema.js já sabe pausar o fundo: usamos o botão dele, que fica escondido.
  const animacoes = () => {
    const parado = raiz.hasAttribute('data-a11y-parado'), b = document.querySelector('.cine-pause');
    if (b && (b.getAttribute('aria-pressed') === 'true') !== parado) b.click();
    if (parado) document.querySelectorAll('video').forEach(v => { if (v.muted && !v.paused) v.pause(); });
  };
  const mostrar = () => {
    const n = p.letra || 0;
    $('.a11y-nivel').textContent = NIVEIS[n];
    // aria-disabled, e não disabled, para o foco não se perder no limite.
    $('[data-passo="-1"]').setAttribute('aria-disabled', String(n === 0));
    $('[data-passo="1"]').setAttribute('aria-disabled', String(n === 3));
    for (const b of caixa.querySelectorAll('[data-opcao]')) {
      const id = b.dataset.opcao;
      b.setAttribute('aria-checked', String(id === 'parado' ? raiz.hasAttribute('data-a11y-parado') : p[id] === true));
    }
  };
  const mudar = texto => { api.aplicar(); api.salvar(); animacoes(); mostrar(); aviso.textContent = texto; };

  const abre = () => { painel.hidden = false; abrir.setAttribute('aria-expanded', 'true'); painel.focus({preventScroll: true}); };
  const fecha = devolve => { painel.hidden = true; abrir.setAttribute('aria-expanded', 'false'); if (devolve) abrir.focus({preventScroll: true}); };
  abrir.addEventListener('click', () => painel.hidden ? abre() : fecha(true));
  $('.a11y-fechar').addEventListener('click', () => fecha(true));
  caixa.addEventListener('keydown', e => { if (e.key === 'Escape' && !painel.hidden) { e.stopPropagation(); fecha(true); } });

  // Sair com Tab fecha, para o painel não cobrir o item em foco.
  caixa.addEventListener('focusout', e => { if (!painel.hidden && e.relatedTarget && !caixa.contains(e.relatedTarget)) fecha(false); });

  painel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.passo) {
      p.letra = Math.min(3, Math.max(0, (p.letra || 0) + Number(b.dataset.passo)));
      mudar('Tamanho da letra: ' + NIVEIS[p.letra]);
    } else if (b.dataset.opcao) {
      const id = b.dataset.opcao, liga = b.getAttribute('aria-checked') !== 'true';
      p[id] = liga;
      if (id === 'contraste' && liga) p.calmo = false;
      if (id === 'calmo' && liga) p.contraste = false;
      if (id === 'parado' && !liga) p.calmo = false;
      mudar(''); // o leitor de tela já anuncia ligado ou desligado
    } else if (b.classList.contains('a11y-limpar')) {
      for (const k of Object.keys(p)) delete p[k];
      p.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
      mudar('Tudo voltou ao normal.');
    }
  });
  // Mudou em outra aba: acompanha.
  addEventListener('storage', e => {
    if (e.key !== 'ima-acessibilidade') return;
    let novo = {}; try { novo = JSON.parse(e.newValue) || {}; } catch {}
    for (const k of Object.keys(p)) delete p[k];
    Object.assign(p, novo); api.aplicar(); animacoes(); mostrar();
  });
  animacoes(); mostrar();
  raiz.classList.add('a11y-pronto');
}
