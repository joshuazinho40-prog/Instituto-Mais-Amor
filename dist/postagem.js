// Página de uma postagem: player da aula só no clique, fotos em tela cheia e
// botão para copiar o link. Sem este arquivo tudo continua funcionando com links comuns.
const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------- Vídeo da aula ----------
for (const frame of document.querySelectorAll('[data-pst-video]')) {
  const play = frame.querySelector('.pst-video-play');
  const src = frame.dataset.pstVideo || '';
  if (!play || !/^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//.test(src)) continue;
  play.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = 'Vídeo: ' + (frame.dataset.title || 'aula');
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    // O YouTube precisa saber de qual site o vídeo está sendo assistido.
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.replaceChildren(iframe);
    iframe.focus();
  });
}

// ---------- Fotos em tela cheia ----------
const gallery = document.querySelector('[data-pst-gallery]');
if (gallery && typeof HTMLDialogElement === 'function') {
  const links = [...gallery.querySelectorAll('a[data-pst-photo]')];
  const photos = links.map(link => {
    const img = link.querySelector('img');
    return {src: link.getAttribute('href'), alt: img?.alt || '', caption: link.closest('figure')?.querySelector('figcaption')?.textContent || ''};
  });
  const dialog = document.createElement('dialog');
  dialog.className = 'pst-lightbox';
  dialog.setAttribute('aria-label', 'Fotos: ' + (gallery.dataset.title || 'postagem'));
  dialog.innerHTML = '<div class="pst-lightbox-top"><span class="pst-lightbox-count" aria-live="polite"></span>'
    + '<button type="button" class="pst-lightbox-close" aria-label="Fechar fotos">' + icon('M6 6l12 12M18 6L6 18') + '</button></div>'
    + '<figure><img alt=""></figure>'
    + '<figcaption class="pst-lightbox-caption"></figcaption>'
    + '<button type="button" class="pst-lightbox-nav is-prev" aria-label="Foto anterior">' + icon('M15 5l-7 7 7 7') + '</button>'
    + '<button type="button" class="pst-lightbox-nav is-next" aria-label="Próxima foto">' + icon('M9 5l7 7-7 7') + '</button>';
  document.body.append(dialog);
  const image = dialog.querySelector('img');
  const count = dialog.querySelector('.pst-lightbox-count');
  const caption = dialog.querySelector('.pst-lightbox-caption');
  const prev = dialog.querySelector('.is-prev');
  const next = dialog.querySelector('.is-next');
  let current = 0, opener = null;
  const show = index => {
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    image.src = photo.src;
    image.alt = photo.alt;
    count.textContent = 'Foto ' + (current + 1) + ' de ' + photos.length;
    caption.textContent = photo.caption;
    caption.hidden = !photo.caption;
    prev.hidden = next.hidden = photos.length < 2;
  };
  links.forEach((link, index) => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    opener = link;
    show(index);
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
  }));
  prev.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  dialog.querySelector('.pst-lightbox-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { document.documentElement.style.overflow = ''; opener?.focus(); });
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target.tagName === 'FIGURE') dialog.close(); });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
  // Deslizar o dedo para os lados troca a foto no celular.
  let startX = null;
  dialog.addEventListener('touchstart', event => { startX = event.touches[0].clientX; }, {passive: true});
  dialog.addEventListener('touchend', event => {
    if (startX === null) return;
    const dx = event.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    startX = null;
  }, {passive: true});
}

// ---------- Compartilhar ----------
for (const box of document.querySelectorAll('[data-pst-share]')) {
  const copy = box.querySelector('[data-pst-copy]');
  const feedback = box.querySelector('.pst-share-feedback');
  const url = box.dataset.url;
  if (!copy || !url) continue;
  const label = copy.querySelector('span');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    label.textContent = 'Compartilhar';
    copy.hidden = false;
    copy.addEventListener('click', () => navigator.share({title: box.dataset.title || document.title, url}).catch(() => {}));
  } else if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
        feedback.textContent = 'Link copiado.';
      } catch {
        feedback.textContent = 'Não foi possível copiar. Copie o endereço da barra do navegador.';
      }
      setTimeout(() => { feedback.textContent = ''; }, 4000);
    });
  }
}
