import './intake.js';
import { config as localConfig } from './config.js';
const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#navigation');
function closeMenu() { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-label', 'Abrir menu'); }
menu.addEventListener('click', () => { const open = menu.getAttribute('aria-expanded') !== 'true'; nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu'); });
document.addEventListener('keydown', e => { if(e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {closeMenu();menu.focus();} });
nav.addEventListener('click', e => {if(e.target.closest('a'))closeMenu();});
window.matchMedia('(min-width:901px)').addEventListener('change', e => {if(e.matches)closeMenu();});
document.querySelectorAll('img[data-fallback]').forEach(img => {const fallback = () => {img.onerror = null;img.src = img.dataset.fallback;img.alt = 'Ilustração de pessoas reunidas, simbolizando acolhimento e pertencimento';const caption=img.closest('.hero-art')?.querySelector('.image-caption');if(caption)caption.textContent='Ilustração conceitual. Espaço preparado para fotografia autorizada.';}; img.addEventListener('error', fallback, {once:true}); if(img.complete && img.naturalWidth===0)fallback();});
const labels={todos:'Todos',planejamento:'Em planejamento',desenvolvimento:'Em desenvolvimento',atividade:'Em atividade',concluido:'Concluídos',pausado:'Pausados'};
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => { document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b===button))); let count=0;document.querySelectorAll('[data-status]').forEach(card => {const show=button.dataset.filter==='todos'||card.dataset.status===button.dataset.filter;card.hidden=!show;if(show)count++;});document.querySelector('#filter-empty').hidden=count>0;document.querySelector('#filter-result').textContent=count+' proposta'+(count===1?'':'s')+' • '+labels[button.dataset.filter]; }));
const care={saude:['Saúde','Atendimento multidisciplinar, desenvolvimento e reabilitação.'],educacao:['Educação','Aprendizagem, formação, orientação e conhecimento.'],assistencia:['Assistência social','Acolhimento, fortalecimento familiar, inclusão e cidadania.']};
document.querySelectorAll('[data-care]').forEach(button => button.addEventListener('click', () => { document.querySelectorAll('[data-care]').forEach(b => b.setAttribute('aria-pressed', String(b===button)));const content=document.querySelector('#care-description');content.querySelector('h3').textContent=care[button.dataset.care][0];content.querySelector('p').textContent=care[button.dataset.care][1]; }));
const official = document.querySelector('[data-contact-list]');
if (official) {
 const renderContacts = settings => {
  const entries = [];
  const addLink = (label, href) => {
   const link = document.createElement('a');
   link.className = 'portal-contact-row portal-link';
   link.textContent = label;
   link.href = href;
   entries.push(link);
  };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email)) {
   addLink(settings.email, 'mailto:' + settings.email);
  }
  const profile = /^https:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.]+)\/?$/.exec(settings.instagram);
  if (profile) addLink('@' + profile[1] + ' no Instagram', settings.instagram);
  if (/^\d{10,15}$/.test(settings.whatsapp)) addLink('WhatsApp institucional', 'https://wa.me/' + settings.whatsapp);
  for (const key of ['address', 'hours']) {
   if (settings[key]) {
    const text = document.createElement('p');
    text.textContent = settings[key];
    entries.push(text);
   }
  }
  official.replaceChildren(...entries);
 };
 fetch('/api/configuracao-publica', { cache: 'no-store', signal: AbortSignal.timeout(4000) })
  .then(response => response.ok ? response.json() : localConfig)
  .then(renderContacts)
  .catch(() => renderContacts(localConfig));
}

document.querySelectorAll('.inclusion-topic').forEach(button=>button.addEventListener('click',()=>{
 const open=button.getAttribute('aria-expanded')!=='true';
 document.querySelectorAll('.inclusion-topic').forEach(other=>{other.setAttribute('aria-expanded','false');other.querySelector('span').textContent=' +';document.getElementById(other.getAttribute('aria-controls')).hidden=true;});
 if(open){button.setAttribute('aria-expanded','true');button.querySelector('span').textContent=' −';document.getElementById(button.getAttribute('aria-controls')).hidden=false;}
}));
