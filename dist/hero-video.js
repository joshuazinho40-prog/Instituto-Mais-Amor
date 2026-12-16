// Vídeo de apresentação: começa sozinho, sem som e em repetição, no formato original.
// Quem prefere menos movimento vê a imagem parada e um botão para assistir.
// Os controles nativos (pausar, som, tela cheia) continuam disponíveis.
const video = document.querySelector('#inclusion-video');
if (video) {
 const frame = video.closest('.video-frame');
 const caption = video.closest('figure').querySelector('.campaign-caption');
 const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
 const button = document.createElement('button');
 button.type = 'button';
 button.className = 'hero-video-play';
 button.setAttribute('aria-label', 'Assistir ao vídeo de apresentação do Instituto Mais Amor');
 const icon = document.createElement('span');
 icon.className = 'hero-video-play-icon';
 icon.textContent = '▶';
 icon.setAttribute('aria-hidden', 'true');
 const label = document.createElement('span');
 label.className = 'hero-video-play-text';
 label.textContent = 'Assistir ao vídeo';
 button.append(icon, label);
 frame.append(button);

 const message = document.createElement('p');
 message.className = 'hero-video-status';
 message.setAttribute('role', 'status');
 message.hidden = true;
 frame.after(message);

 const update = () => {
  const playing = !video.paused;
  button.hidden = playing;
  frame.classList.toggle('hero-video-started', playing);
 };
 const setRatio = (width, height) => {
  if (width > 0 && height > 0) frame.style.setProperty('--video-ratio', width + ' / ' + height);
 };
 video.addEventListener('loadedmetadata', () => setRatio(video.videoWidth, video.videoHeight));
 if (video.readyState >= 1) setRatio(video.videoWidth, video.videoHeight);
 video.addEventListener('play', update);
 video.addEventListener('pause', update);
 video.addEventListener('error', () => {
  message.textContent = 'O vídeo não pôde ser carregado. Tente atualizar a página.';
  message.hidden = false;
  update();
 });

 async function play() {
  message.hidden = true;
  try { await video.play(); } catch {
   // O navegador bloqueou o início automático: o botão continua visível.
  }
  update();
 }
 button.addEventListener('click', async () => {
  button.disabled = true;
  try { await video.play(); } catch {
   message.textContent = 'Não foi possível iniciar o vídeo agora. Tente novamente ou use os controles do player.';
   message.hidden = false;
  } finally { button.disabled = false; update(); }
 });

 let autoPausing = false;
 // Só começa quando o vídeo aparece na tela e se a pessoa não pediu menos movimento.
 const autoplayAllowed = () => !reduce.matches;
 if ('IntersectionObserver' in window) {
  new IntersectionObserver(entries => {
   for (const entry of entries) {
    if (entry.isIntersecting && autoplayAllowed() && video.paused && !video.dataset.pausedByUser) play();
    else if (!entry.isIntersecting && !video.paused) { autoPausing = true; video.pause(); autoPausing = false; }
   }
  }, {threshold: .35}).observe(frame);
 } else if (autoplayAllowed()) play();
 // Se a pessoa pausou, o vídeo não volta a tocar sozinho.
 video.addEventListener('pause', () => { if (!autoPausing && !video.ended) video.dataset.pausedByUser = '1'; });
 video.addEventListener('play', () => { delete video.dataset.pausedByUser; });

 async function configure() {
  try {
   const response = await fetch('/api/midia/chamada', {cache: 'no-store'});
   if (!response.ok) return;
   const data = await response.json();
   if (!data.configurado || !data.url) return;
   const wasPlaying = !video.paused;
   autoPausing = true; video.pause(); autoPausing = false;
   delete video.dataset.pausedByUser;
   video.removeAttribute('poster');
   video.querySelectorAll('source,track').forEach(node => node.remove());
   setRatio(data.largura, data.altura);
   video.src = data.url;
   video.preload = 'metadata';
   video.setAttribute('aria-label', 'Vídeo de apresentação enviado para o Instituto Mais Amor');
   video.load();
   if (caption) caption.hidden = true;
   if (wasPlaying && autoplayAllowed()) play(); else update();
  } catch {
   // Mantém o vídeo embutido se a configuração não puder ser lida.
  }
 }
 configure();
 update();
}
