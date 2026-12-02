// A user gesture starts playback with sound. Native media controls remain available.
const video = document.querySelector('#inclusion-video');
if (video) {
 const frame = video.closest('.video-frame');
 const caption = video.closest('figure').querySelector('.campaign-caption');
 const button = document.createElement('button');
 button.type = 'button';
 button.className = 'hero-video-play';
 button.setAttribute('aria-label', 'Reproduzir vídeo de apresentação do Instituto Mais Amor');

 const icon = document.createElement('span');
 icon.className = 'hero-video-play-icon';
 icon.textContent = '▶';
 icon.setAttribute('aria-hidden', 'true');
 const label = document.createElement('span');
 label.className = 'hero-video-play-text';
 label.textContent = 'Clique para assistir';
 button.append(icon, label);
 frame.append(button);

 const message = document.createElement('p');
 message.className = 'hero-video-status';
 message.setAttribute('role', 'status');
 message.hidden = true;
 frame.after(message);

 let started = false;
 function update() {
  button.hidden = started || !video.paused;
 }
 function setRatio(width, height) {
  if (width > 0 && height > 0) frame.style.setProperty('--video-ratio', width + ' / ' + height);
 }
 function syncRatio() {
  setRatio(video.videoWidth, video.videoHeight);
 }
 video.addEventListener('loadedmetadata', syncRatio);
 video.addEventListener('resize', syncRatio);

 button.addEventListener('click', async () => {
  button.disabled = true;
  message.hidden = true;
  try {
   await video.play();
  } catch {
   message.textContent = 'Não foi possível iniciar o vídeo agora. Tente novamente ou use os controles do player.';
   message.hidden = false;
  } finally {
   button.disabled = false;
   update();
  }
 });
 video.addEventListener('play', () => {
  started = true;
  update();
 });
 video.addEventListener('ended', () => {
  started = false;
  update();
 });
 video.addEventListener('pause', update);
 video.addEventListener('error', () => {
  message.textContent = 'O vídeo não pôde ser carregado. Tente atualizar a página.';
  message.hidden = false;
  started = false;
  update();
 });

 async function configure() {
  try {
   const response = await fetch('/api/midia/chamada', {cache: 'no-store'});
   if (!response.ok) return;
   const data = await response.json();
   if (!data.configurado || !data.url) return;
   const apply = () => {
    video.pause();
    video.removeAttribute('poster');
    video.querySelectorAll('source,track').forEach(node => node.remove());
    setRatio(data.largura, data.altura);
    video.src = data.url;
    video.preload = 'metadata';
    video.setAttribute('aria-label', 'Vídeo de apresentação enviado para o Instituto Mais Amor');
    video.load();
    started = false;
    update();
    if (caption) caption.hidden = true;
   };
   if (video.paused && !started) apply();
   else video.addEventListener('ended', apply, {once: true});
  } catch {
   // Keep the built-in video available if the configuration cannot be read.
  }
 }
 configure();
 update();
}
