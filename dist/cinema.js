// Visual cinematográfico: palco de fundo em camadas (parallax), anéis 3D,
// partículas de luz, revelação dos blocos ao rolar e inclinação 3D dos cartões.
// Só usa transform e opacity, pausa quando a aba fica escondida e respeita
// quem prefere menos movimento. Sem JavaScript, o site aparece normal.
const body = document.body;
if (body && body.classList.contains('ima-blue-site') && !document.querySelector('.cine-stage')) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = window.matchMedia('(max-width: 760px)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const root = document.documentElement;

  // Menu do celular: mostra a aba da página atual na faixa de abas.
  const current = document.querySelector('#navigation a[aria-current="page"]');
  if (current && innerWidth > 640 && innerWidth <= 900) current.scrollIntoView({block: 'nearest', inline: 'center'});

  // ---------- Palco ----------
  const stage = document.createElement('div');
  stage.className = 'cine-stage';
  stage.setAttribute('aria-hidden', 'true');
  const layer = (depth, html) => {
    const el = document.createElement('div');
    el.className = 'cine-layer';
    el.style.setProperty('--depth', depth);
    el.innerHTML = html;
    stage.append(el);
    return el;
  };
  const glow = (x, y, s, c, t) => `<span class="cine-glow" style="--x:${x};--y:${y};--s:${s};--c:${c};--t:${t}"></span>`;
  const piece = (x, y, s, c, c2, o, t, r, d, dir = 'normal', extra = '') => `<span class="cine-piece ${extra}" style="--x:${x};--y:${y};--s:${s};--c:${c};--c2:${c2};--o:${o};--t:${t};--r:${r};--d:${d};--dir:${dir}"></span>`;

  const far = layer(.05,
    glow('55%', '-5%', '70vmax', 'var(--cine-glow-sky)', '46s') +
    glow('-15%', '40%', '60vmax', 'var(--cine-glow-teal)', '52s') +
    glow('40%', '70%', '55vmax', 'var(--cine-glow-coral)', '58s'));
  const mid = layer(.12,
    '<div class="cine-rings"><i style="--k:0"></i><i style="--k:1"></i><i style="--k:2"></i><i style="--k:3"></i></div>' +
    glow('70%', '30%', '38vmax', 'var(--cine-glow-yellow)', '38s'));
  // piece(x, y, tamanho, cor, cor2, opacidade, tempo da travessia, giro, atraso, direção, classe)
  // Atrasos negativos espalham as peças pela tela já na abertura da página.
  // Peças sempre em movimento, sozinhas, sem depender da rolagem: cada uma cruza
  // a tela em 26 a 48 segundos girando em 3D; as de trás são maiores, mais lentas e apagadas.
  const near = layer(.28,
    piece('6vw', '14%', '88px', '#FDC300', '#F29A00', 0.85, '30s', '-14deg', '-4s') +
    piece('80vw', '52%', '116px', '#E8434F', '#B3122E', 0.8, '38s', '22deg', '-22s', 'reverse') +
    piece('20vw', '76%', '70px', '#3FA0E0', '#1D5FB8', 0.85, '28s', '8deg', '-12s') +
    piece('64vw', '6%', '58px', '#4FD1C1', '#00796B', 0.85, '32s', '-30deg', '-18s', 'reverse') +
    piece('44vw', '88%', '96px', '#FDC300', '#E8434F', 0.8, '42s', '40deg', '-30s') +
    piece('92vw', '32%', '50px', '#7DB8FF', '#1D5FB8', 0.85, '26s', '-8deg', '-6s', 'reverse') +
    piece('30vw', '44%', '62px', '#E8434F', '#FDC300', 0.8, '34s', '16deg', '-26s') +
    piece('56vw', '66%', '76px', '#4FD1C1', '#3FA0E0', 0.8, '36s', '-24deg', '-9s', 'reverse'));
  const far2 = layer(.08,
    piece('30vw', '28%', '150px', '#7DB8FF', '#0B47B8', 0.35, '60s', '12deg', '-20s', 'normal', 'is-far') +
    piece('74vw', '70%', '130px', '#FDC300', '#0B47B8', 0.32, '70s', '-20deg', '-45s', 'reverse', 'is-far'));
  const canvas = document.createElement('canvas');
  canvas.className = 'cine-dust';
  stage.append(canvas);
  body.prepend(stage);
  root.classList.add('cine-on');

  // ---------- Partículas de luz subindo devagar ----------
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const colors = ['255,226,122', '143,193,255', '255,255,255', '79,179,166'];
  let dots = [];
  const resize = () => {
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    const count = reduce ? 0 : small ? 18 : 42;
    dots = Array.from({length: count}, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() * 1.8 + .6) * dpr,
      v: (Math.random() * .25 + .08) * dpr,
      d: Math.random() * .6 + .2,
      a: Math.random() * .5 + .2,
      c: colors[Math.floor(Math.random() * colors.length)],
      p: Math.random() * Math.PI * 2,
    }));
  };
  resize();
  addEventListener('resize', resize, {passive: true});

  // ---------- Rolagem e mouse ----------
  let sy = scrollY, mx = 0, my = 0, tx = 0, ty = 0, running = true, last = 0;

  // Botão para pausar ou retomar as animações (acessibilidade): a escolha fica salva.
  let paused = false;
  try { paused = localStorage.getItem('ima-animacoes') === 'pausadas'; } catch {}
  const pauseButton = document.createElement('button');
  pauseButton.type = 'button';
  pauseButton.className = 'cine-pause';
  const setPaused = value => {
    paused = value;
    root.classList.toggle('cine-paused', paused);
    pauseButton.setAttribute('aria-pressed', String(paused));
    const label = paused ? 'Retomar animações' : 'Pausar animações';
    pauseButton.innerHTML = '<span aria-hidden="true">' + (paused ? '▶' : '❚❚') + '</span><span class="cine-pause-text"> ' + label + '</span>';
    pauseButton.title = label;
    try { localStorage.setItem('ima-animacoes', paused ? 'pausadas' : 'ativas'); } catch {}
    if (!paused) start();
  };
  pauseButton.addEventListener('click', () => setPaused(!paused));
  body.append(pauseButton);
  addEventListener('scroll', () => { sy = scrollY; }, {passive: true});
  if (finePointer && !reduce) {
    addEventListener('pointermove', e => {
      tx = (e.clientX / innerWidth - .5);
      ty = (e.clientY / innerHeight - .5);
    }, {passive: true});
  }
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    start();
  });

  let looping = false;
  const start = () => { if (!looping && running && !paused) { looping = true; requestAnimationFrame(frame); } };
  const frame = time => {
    if (!running || paused) { looping = false; return; }
    requestAnimationFrame(frame);
    if (time - last < (small ? 33 : 16)) return; // ~30 qps no celular
    last = time;
    root.style.setProperty('--sy', reduce ? 0 : Math.round(sy));
    mx += (tx - mx) * .06;
    my += (ty - my) * .06;
    far.style.setProperty('--px', (mx * -10).toFixed(1) + 'px');
    far.style.setProperty('--py', (my * -8).toFixed(1) + 'px');
    mid.style.setProperty('--px', (mx * -26).toFixed(1) + 'px');
    mid.style.setProperty('--py', (my * -18).toFixed(1) + 'px');
    far2.style.setProperty('--px', (mx * -16).toFixed(1) + 'px');
    near.style.setProperty('--px', (mx * -48).toFixed(1) + 'px');
    near.style.setProperty('--py', (my * -34).toFixed(1) + 'px');
    if (!dots.length) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of dots) {
      p.y -= p.v;
      p.p += .02;
      if (p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width; }
      const x = p.x + Math.sin(p.p) * 6 * dpr + mx * -60 * p.d;
      const y = p.y - (sy * p.d * .15 * dpr) % canvas.height;
      const yy = y < -10 ? y + canvas.height : y;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${p.c},${(p.a * (.6 + .4 * Math.sin(p.p * 1.7))).toFixed(3)})`;
      ctx.shadowColor = `rgba(${p.c},.8)`;
      ctx.shadowBlur = 8 * dpr;
      ctx.arc(x, yy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  setPaused(paused);

  // ---------- Revelação dos blocos ----------
  const targets = document.querySelectorAll([
    'main section:not(.portal-hero) h2',
    'main section:not(.portal-hero) .section-kicker',
    'main section:not(.portal-hero) .portal-label',
    'main section:not(.portal-hero) .eyebrow',
    'main section:not(.portal-hero) .wrap > p',
    'main :is(.card, .program-card, .project-card, .path-card, .portal-support-grid li, .institutional-gallery figure, .project-update, .impact-metric, .portal-video, .portal-aside, figure)',
  ].join(','));
  // Cada tipo de bloco entra como numa cena: títulos se revelam de baixo para cima,
  // cartões chegam em 3D alternando os lados e imagens saem do desfoque.
  const kindOf = el => el.matches('h2') ? 'title'
    : el.matches('.section-kicker, .portal-label, .eyebrow') ? 'kick'
    : el.matches('figure, .portal-video, .institutional-gallery figure') ? 'media'
    : el.matches('p') ? 'text' : 'card';
  const groups = new Map();
  for (const el of targets) {
    if (el.closest('.portal-hero, .page-intro, .portal-intro, .pst-article') || el.closest('[data-cine]')) continue;
    const kind = kindOf(el);
    el.setAttribute('data-cine', kind);
    const parent = el.parentElement;
    const n = groups.get(parent) || 0;
    el.style.setProperty('--i', Math.min(n, 5));
    if (kind === 'card') el.style.setProperty('--side', n % 2 ? 1 : -1);
    groups.set(parent, n + 1);
  }
  // Um bloco que já passou da tela (página aberta direto numa âncora, rolagem
  // rápida ou o botão Voltar) também aparece: nada fica invisível para trás.
  const show = el => { el.classList.add('is-in'); reveal.unobserve(el); };
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting || entry.boundingClientRect.top < 0) show(entry.target);
    }
  }, {rootMargin: '0px 0px -12% 0px', threshold: 0});
  let sweeping = false;
  const sweep = () => {
    sweeping = false;
    for (const el of document.querySelectorAll('[data-cine]:not(.is-in)')) {
      if (el.getBoundingClientRect().top < innerHeight * .88) show(el);
    }
  };
  addEventListener('scroll', () => { if (!sweeping) { sweeping = true; setTimeout(sweep, 160); } }, {passive: true});
  addEventListener('hashchange', sweep);
  document.querySelectorAll('[data-cine]').forEach(el => reveal.observe(el));
  setTimeout(sweep, 1200); // garante que nada na tela fique invisível
  // Blocos acrescentados depois (projetos carregados do banco) também entram com efeito.
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      const cards = node.matches?.('.project-card, .card, .project-update') ? [node] : node.querySelectorAll?.('.project-card, .card, .project-update') || [];
      cards.forEach((card, i) => {
        if (card.hasAttribute('data-cine')) return;
        card.setAttribute('data-cine', 'card');
        card.style.setProperty('--i', Math.min(i, 5));
        card.style.setProperty('--side', i % 2 ? 1 : -1);
        if (finePointer && !reduce) addTilt(card);
        reveal.observe(card);
      });
    }
  }).observe(document.querySelector('main') || body, {childList: true, subtree: true});

  // ---------- Inclinação 3D ----------
  function addTilt(card) {
    card.classList.add('cine-tilt');
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (((e.clientY - r.top) / r.height - .5) * -8).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  }
  if (finePointer && !reduce) {
    document.querySelectorAll('main :is(.card, .program-card, .project-card, .path-card, .portal-support-grid li)').forEach(addTilt);
  }
}
