// Aviso de pedido novo no painel: contador no menu, faixa na tela, som curto e aviso do navegador.
// Consulta só o total e a data do último pedido (sem nomes). A preferência fica neste aparelho.
const KEY='ima-aviso-pedidos',SEEN='ima-aviso-visto';
const nav=document.querySelector('a[data-view="crm"]');
const prefs=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{};}catch{return{};}};
const save=value=>{try{localStorage.setItem(KEY,JSON.stringify({...prefs(),...value}));}catch{}};
const seen=()=>{try{return localStorage.getItem(SEEN)||'';}catch{return'';}};
const markSeen=value=>{try{if(value)localStorage.setItem(SEEN,value);}catch{}};
const bar=document.createElement('div');bar.className='aviso-pedidos';bar.setAttribute('role','status');bar.hidden=true;
const text=document.createElement('p'),open=document.createElement('a'),enable=document.createElement('button'),close=document.createElement('button');
open.href='#crm';open.className='button primary';open.textContent='Abrir a Entrada';
enable.type='button';enable.className='button secondary';enable.textContent='Avisar com som e notificação';
close.type='button';close.className='aviso-fechar';close.setAttribute('aria-label','Fechar aviso');close.textContent='×';
const actions=document.createElement('div');actions.className='aviso-acoes';actions.append(open,enable);bar.append(text,actions,close);document.body.append(bar);
let badge;if(nav){badge=document.createElement('span');badge.className='aviso-contador';badge.hidden=true;nav.append(badge);}
let audio;
function beep(){if(!prefs().som)return;try{audio||=new AudioContext();const t=audio.currentTime;for(const [i,f] of [[0,880],[1,1320]]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,t+i*.18);g.gain.exponentialRampToValueAtTime(.18,t+i*.18+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.18+.16);o.connect(g).connect(audio.destination);o.start(t+i*.18);o.stop(t+i*.18+.17);}}catch{}}
function notify(total){if(!prefs().notificacao||!('Notification' in window)||Notification.permission!=='granted')return;try{const n=new Notification('Instituto Mais Amor',{body:total===1?'Chegou 1 pedido novo na Entrada.':'Há '+total+' pedidos novos na Entrada.',tag:'ima-pedido-novo'});n.onclick=()=>{window.focus();location.hash='#crm';n.close();};}catch{}}
function updateEnable(){const p=prefs();enable.hidden=!!(p.som||p.notificacao);}
enable.onclick=async()=>{let notificacao=false;if('Notification' in window){try{notificacao=(await Notification.requestPermission())==='granted';}catch{}}save({som:true,notificacao});audio||=new AudioContext();updateEnable();text.textContent+=' Avisos ativados neste aparelho.';};
close.onclick=()=>{bar.hidden=true;markSeen(bar.dataset.ultimo);};
open.onclick=()=>{bar.hidden=true;markSeen(bar.dataset.ultimo);};
async function check(){
 if(document.hidden&&!prefs().notificacao)return;
 try{const response=await fetch('/api/admin/crm/novos',{cache:'no-store'});if(!response.ok)return;const {total,ultimo_em}=await response.json();
  if(badge){badge.hidden=!total;badge.textContent=String(total);badge.setAttribute('aria-label',total+(total===1?' pedido novo':' pedidos novos'));}
  if(!total||!ultimo_em){bar.hidden=true;return;}
  const fresh=ultimo_em>seen();
  if(fresh&&bar.dataset.ultimo!==ultimo_em){const first=bar.dataset.ultimo===undefined;bar.dataset.ultimo=ultimo_em;text.textContent=total===1?'Há 1 pedido novo esperando na Entrada.':'Há '+total+' pedidos novos esperando na Entrada.';updateEnable();bar.hidden=false;if(!first||!seen()){beep();notify(total);}}
  if(location.hash==='#crm')markSeen(ultimo_em);
 }catch{}
}
window.addEventListener('hashchange',()=>{if(location.hash==='#crm'&&bar.dataset.ultimo){markSeen(bar.dataset.ultimo);bar.hidden=true;}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
check();setInterval(check,60000);
