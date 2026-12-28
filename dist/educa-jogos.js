/* Jogos do Mais Amor Educa. Sem dependências, sem cadastro e sem guardar dados. */
{
const $=i=>document.getElementById(i),P=$('palco'),emb=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
let som=false,ctx,J,atual,facil=false,rodada=0,frase='',vez=0,ac=new AbortController();
const SV='http://www.w3.org/2000/svg',cria=(h,pai=P)=>{const g=document.createElementNS(SV,'g');g.innerHTML=h;pai.append(g);return g};
const calmo=()=>document.body.classList.contains('parado')||matchMedia('(prefers-reduced-motion:reduce)').matches;
const toca=(f,i=0,d=.45,v=.1)=>{try{ctx??=new (window.AudioContext||webkitAudioContext)();ctx.resume();const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+d+.02)}catch{}};
const nota=(...f)=>{if(som)f.forEach((h,i)=>toca(h,i*.13))};
const falar=()=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(frase);u.lang='pt-BR';u.rate=.88;speechSynthesis.speak(u)}catch{}};
const diz=t=>{frase=t;$('msg').textContent=t;if(som)falar()};
const pula=()=>{const p=$('pingo');p.classList.remove('pula');p.getBoundingClientRect();p.classList.add('pula')};
const pt=(e,s=P)=>{const m=s.getScreenCTM().inverse();return{x:e.clientX*m.a+m.e,y:e.clientY*m.d+m.f}};
const ativa=(el,f)=>{el.addEventListener('click',f);el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f(e)}})};
/* depois de um tempo, só se a criança ainda estiver no mesmo jogo */
const jaja=(f,ms)=>{const v=vez;return setTimeout(()=>v===vez&&f(),ms)};
const laco=f=>{const v=vez;let u=performance.now();const q=t=>{if(v!==vez)return;f(Math.min(50,t-u),t);u=t;requestAnimationFrame(q)};requestAnimationFrame(q)};
/* faíscas com a forma e a cor da peça */
const festa=(x,y,cor='#FFC71F',n=9,h)=>{if(calmo())return;const g=cria('');g.setAttribute('pointer-events','none');for(let i=0;i<n;i++){const a=i/n*6.283+Math.random()*.5,d=60+Math.random()*50,c=cria(h||(i%3?`<circle r="${5+Math.random()*6}" fill="${i%2?cor:'#FFC71F'}"/>`:`<rect x="-6" y="-6" width="12" height="12" rx="3" fill="${cor}"/>`),g);c.animate([{transform:`translate(${x}px,${y}px) scale(.4)`,opacity:1},{transform:`translate(${x+Math.cos(a)*d}px,${y+Math.sin(a)*d}px) rotate(${a*90}deg) scale(1)`,opacity:0}],{duration:650,easing:'cubic-bezier(.16,1,.3,1)',fill:'forwards'})}setTimeout(()=>g.remove(),700)};
/* área invisível que reage ao toque */
const toque=(x,y,r,nome,f)=>{const g=cria(`<circle class="aro" cx="${x}" cy="${y}" r="${r}" fill="transparent"/>`);g.setAttribute('class','item');g.setAttribute('tabindex',0);g.setAttribute('role','button');g.setAttribute('aria-label',nome);ativa(g,f);return g};
/* seguir o dedo em toda a área */
const dedo=(desce,move,sobe)=>{let d=false;const o={signal:ac.signal};P.addEventListener('touchstart',e=>e.preventDefault(),{passive:false,...o});P.addEventListener('pointerdown',e=>{d=true;desce?.(pt(e),e)},o);P.addEventListener('pointermove',e=>move?.(pt(e),d,e),o);for(const t of['pointerup','pointercancel'])addEventListener(t,()=>{if(d){d=false;sobe?.()}},o)};
const botoes=(l,f)=>{const b=$('fala');b.hidden=false;b.innerHTML=`<div class="bts">${l.map(([k,t],i)=>`<button id="b-${k}"${i?'':' class="pri"'}>${t}</button>`).join('')}</div>`;b.onclick=e=>{const k=e.target.id;if(k.startsWith('b-'))f(k.slice(2),e.target)}};
/* Figuras em assets/educa: [x, y, largura, altura] no espaço do desenho. */
const FIG=n=>'assets/educa/'+n+'.webp',MED={"fruta-maca":[-50,-59.3,100,107.3],"fruta-morango":[-46.1,-50,92.2,102],"fruta-banana":[-54,-46,102,96.7],"fruta-abacaxi":[-37,-58,74,114],"fruta-uva":[-45,-59.3,90,108.3],"fruta-ameixa":[-43,-59.3,87,113.3],"fruta-pera":[-43.4,-59.3,87.4,113.3],"fruta-limao":[-50,-36,100,86],"dia-acordar":[-50,-46,100,78],"dia-dentes":[-45.8,-45.6,89.8,82.3],"dia-cafe":[-36,-46,78.7,82],"dia-escola":[-52,-48,104,85],"dia-almoco":[-49,-34,98,72],"dia-brincar":[-37,-43,74,78],"dia-banho":[-48,-44,96,80],"dia-dormir":[-30.4,-46.1,66.4,72.0],"dia-pausa":[-46,-38,92,70],"dia-mudou":[-46,-46,92,82],"enfeite-abafador-de-ouvido":[-176,-58,352,240],"enfeite-bone":[-130.1,-88,318.1,164.1],"enfeite-laco":[-100,-84,200,112],"enfeite-chapeu-de-festa":[-84,-122,168,172],"praca-pipa":[-46,-58,92,216],"praca-passarinho":[-56,-40,112,75],"praca-pipoqueiro":[-86,-90,184,181],"praca-menino-com-a-bola":[-52,-79,161,181],"praca-menina-na-areia":[-52,-74,144,172],"praca-cachorro":[-77,-60,143.6,112],"praca-gato":[-59.9,-48,119.1,98],"abelha":[-46.5,-59.5,95.6,99.5],"peixe":[-60,-36,106,76],"coelho":[-40,-74,80,118],"flor-0":[-40.3,-41,80.6,83.1],"flor-1":[-40.3,-41,80.6,83.1],"flor-2":[-40.3,-41,80.6,83.1],"flor-3":[-40.3,-41,80.6,83.1],"flor-4":[-40.3,-41,80.6,83.1],"flor-5":[-40.3,-41,80.6,83.1],"estrela":[-33.9,-35,67.8,69.6],"cenoura":[-22,-49,44,87],"nuvem":[-89.2,-63.7,170.1,99.7],"caixote":[-98,-60,196,120],"gente-0":[106,35.9,388,380.1],"gente-1":[138,46.0,324,370.0],"gente-2":[138,-2,324,418],"ilha-coracao":[-126,-130,252.3,200.4],"ilha-formas":[-126,-130,252.3,200.4],"ilha-atelie":[-126,-117.2,252.3,187.6],"ilha-jardim":[-126,-126,252.3,196.4],"ilha-feira":[-126,-108.2,252.3,178.6],"ilha-meu-dia":[-126,-115.9,252.3,186.3],"ilha-carinhas":[-126,-116.7,252.3,187.1],"ilha-caminhos":[-126,-111.1,252.3,181.5],"ilha-praca":[-126,-125.1,252.3,195.5],"ilha-calmo":[-126,-125,252.3,195.4],"barco":[-11,-106,98.3,134],"casco":[-78,-10,156,66]};
const SP=n=>{const[x,y,w,h]=MED[n];return`<image href="${FIG(n)}" x="${x}" y="${y}" width="${w}" height="${h}"/>`};
const SIMBOLO='assets/educa/simbolo.webp';
const PINGO='<g class="corpo"><ellipse cx="50" cy="107" rx="30" ry="5" fill="#0B2A5B" opacity=".18"/><path d="M50 3C56 26 91 43 91 70A41 37 0 0 1 9 70C9 43 44 26 50 3Z" fill="url(#pg1)"/><path d="M17 82A41 37 0 0 0 83 82A38 30 0 0 1 17 82Z" fill="#7CC4FF" opacity=".5"/><ellipse cx="29" cy="50" rx="5.500" ry="12" fill="#fff" opacity=".75" transform="rotate(28 29 50)"/><g class="olhos"><circle cx="36" cy="65" r="12.500" fill="#fff"/><circle cx="64" cy="65" r="12.500" fill="#fff"/><g class="pup"><circle cx="37" cy="65" r="7.500" fill="#0B2A5B"/><circle cx="34.500" cy="62" r="2.600" fill="#fff"/></g><g class="pup"><circle cx="63" cy="65" r="7.500" fill="#0B2A5B"/><circle cx="60.500" cy="62" r="2.600" fill="#fff"/></g></g><ellipse cx="20" cy="80" rx="6.500" ry="4.500" fill="#FF8FA3" opacity=".9"/><ellipse cx="80" cy="80" rx="6.500" ry="4.500" fill="#FF8FA3" opacity=".9"/><path d="M40 81Q50 95 60 81Z" fill="#7A1F33" stroke="#7A1F33" stroke-width="3" stroke-linejoin="round"/></g>';
/* olhos que acompanham o dedo */
let olhar=0;addEventListener('pointermove',e=>{if(olhar||calmo())return;olhar=requestAnimationFrame(()=>{olhar=0;document.querySelectorAll('.pup').forEach(c=>{const r=c.ownerSVGElement.getBoundingClientRect(),b=c.getBoundingClientRect(),x=e.clientX-b.x-b.width/2,y=e.clientY-b.y-b.height/2,d=Math.hypot(x,y)||1,k=Math.min(4.5,d/14);if(r.width)c.style.transform=`translate(${x/d*k}px,${y/d*k}px)`})})});

/* ---------- motor de arrastar, tocar e teclado ---------- */
function motor({pecas,lugares,livre,serve,aoPor,aoErrar,aoPegar}){
  const cam=P.querySelector('#pecas');let sel=null;
  const poe=(p,x,y,s,r=0)=>p.el.style.transform=`translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`;
  const casa=p=>{p.em=null;cam.append(p.el);poe(p,p.x,p.y,p.s)};
  const marca=p=>{sel?.el.classList.remove('sel');sel=p;p?.el.classList.add('sel');lugares.forEach(l=>{const a=!!p&&!l.cheio&&!l.dono;l.el.setAttribute('tabindex',p?0:-1);l.el.classList.toggle('alvo',a&&!!l.sempre)});if(p)aoPegar?.(p)};
  const tenta=(p,l)=>{
    if(!serve(p,l)){casaOuFica(p);aoErrar?.(p,l);return}
    if(livre){if(p.em)p.em.dono=null;if(l.dono&&l.dono!==p)casa(l.dono);l.dono=p;p.em=l;poe(p,l.x,l.y,l.s??1)}
    else{const k=l.pos?l.pos(l.n=(l.n||0)+1):l;l.cheio=!l.pos;p.preso=true;l.cam.append(p.el);p.el.classList.remove('pc');p.el.style.pointerEvents='none';p.el.removeAttribute('tabindex');p.el.querySelector('.hit')?.remove();poe(p,k.x,k.y,k.s??1,l.r);l.el.querySelector('.guia').style.display=l.pos?'':'none'}
    nota(440,587);if(!calmo())navigator.vibrate?.(14);const dn=p.el.querySelector('.dentro');dn.classList.remove('encaixa');dn.getBoundingClientRect();dn.style.animationDelay='0s';dn.classList.add('encaixa');festa(l.x,l.y,p.cor);aoPor(p,l)
  };
  const casaOuFica=p=>p.em?poe(p,p.em.x,p.em.y,p.em.s??1):poe(p,p.x,p.y,p.s);
  pecas.forEach(p=>{
    const h=p.hit||84,g=document.createElementNS('http://www.w3.org/2000/svg','g');p.el=g;
    g.setAttribute('class','pc');g.setAttribute('tabindex',0);g.setAttribute('role','button');g.setAttribute('aria-label',p.nome);
    g.innerHTML=`<rect class="hit" x="${-h/2/p.s}" y="${-h/2/p.s}" width="${h/p.s}" height="${h/p.s}" rx="${10/p.s}" vector-effect="non-scaling-stroke"/><g class="dentro" style="animation-delay:${pecas.indexOf(p)*42+Math.random()*50|0}ms">${p.svg}</g>`;casa(p);
    let ini=null,moveu=false,ux=0,tl=0,ima=null;const imã=l=>{if(ima!==l){ima?.el.classList.remove('perto');l?.el.classList.add('perto');ima=l}};
    g.addEventListener('touchstart',e=>{if(!p.preso)e.preventDefault()},{passive:false});
    g.addEventListener('pointerdown',e=>{if(p.preso||e.button)return;ini=pt(e);ux=ini.x;tl=0;moveu=false;try{g.setPointerCapture(e.pointerId)}catch{}});
    g.addEventListener('pointermove',e=>{if(!ini)return;const q=pt(e);if(!moveu&&Math.hypot(q.x-ini.x,q.y-ini.y)<9)return;
      if(!moveu){moveu=true;marca(null);aoPegar?.(p);p.el.classList.add('leva');[...cam.children].forEach(o=>o!==g&&cam.insertBefore(o,g))}
      let x=q.x,y=q.y;const a=lugares.filter(l=>!l.cheio&&serve(p,l)).map(l=>({l,d:Math.hypot(l.x-x,l.y-y)})).sort((a,b)=>a.d-b.d)[0],l=a&&a.d<(a.l.raio||80)?a.l:null;imã(l);if(l&&!l.pos){x+=(l.x-x)*.35;y+=(l.y-y)*.35}tl+=(Math.max(-16,Math.min(16,(q.x-ux)*1.4))-tl)*.25;ux=q.x;poe(p,x,y,(p.s1??1)*1.07,calmo()?0:tl)});
    const solta=e=>{if(!ini)return;ini=null;imã(null);g.classList.remove('leva');
      if(!moveu){if(livre&&sel&&sel!==p&&p.em){const o=sel;marca(null);tenta(o,p.em)}else marca(sel===p?null:p);return}
      const q=pt(e),perto=lugares.filter(l=>!l.cheio).map(l=>({l,d:Math.hypot(l.x-q.x,l.y-q.y),ok:serve(p,l)})).filter(o=>o.d<(o.l.raio||80)).sort((a,b)=>b.ok-a.ok||a.d-b.d)[0];
      if(e.type!=='pointercancel'&&perto)tenta(p,perto.l);else if(livre&&p.em&&e.type!=='pointercancel'){p.em.dono=null;casa(p);aoPor(p,null)}else casaOuFica(p)};
    g.addEventListener('pointerup',solta);g.addEventListener('pointercancel',solta);
    g.addEventListener('keydown',e=>{if(!p.preso&&(e.key==='Enter'||e.key===' ')){e.preventDefault();marca(sel===p?null:p)}});
  });
  lugares.forEach(l=>{l.el.setAttribute('role','button');l.el.setAttribute('tabindex',-1);l.el.setAttribute('aria-label',l.nome);ativa(l.el,()=>{if(sel){const p=sel;marca(null);
    let a=l;if(!serve(p,l)){a=lugares.find(o=>!o.cheio&&serve(p,o)&&Math.hypot(o.x-l.x,o.y-l.y)<90)||l}tenta(p,a)}})});
  return{dica(){const p=pecas.find(p=>!p.preso&&!p.em);if(!p)return null;const l=lugares.find(l=>!l.cheio&&!l.dono&&serve(p,l));if(!l)return null;marca(p);l.el.classList.add('alvo');setTimeout(()=>l.el.classList.remove('alvo'),4000);return{p,l}}}
}

/* ---------- desenhos ---------- */
const forma=(k,w,h=w)=>({
 circ:`<ellipse rx="${w/2}" ry="${h/2}"`,quad:`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="6"`,ret:`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="6"`,
 tri:`<path stroke-linejoin="round" d="M0 ${-h/2}L${w/2} ${h/2}H${-w/2}Z"`,semi:`<path stroke-linejoin="round" d="M${-w/2} ${-h/2}H${w/2}A${w/2} ${h} 0 0 1 ${-w/2} ${-h/2}Z"`,
 est:`<path stroke-linejoin="round" d="M${[...Array(10)].map((_,i)=>{const r=i%2?w*.23:w/2,a=i*Math.PI/5-Math.PI/2;return(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1)}).join('L')}Z"`,
 cor:`<path stroke-linejoin="round" d="M0 ${h/2}C${-w*.75} ${-h*.05} ${-w*.42} ${-h*.75} 0 ${-h*.22}C${w*.42} ${-h*.75} ${w*.75} ${-h*.05} 0 ${h/2}Z"`}[k]);
const solido=(k,w,h=w,c)=>`<g class="som">${forma(k,w,h)} fill="#0B2A5B"/></g>${forma(k,w-8,h-8)} fill="${c}" stroke="${c}" stroke-width="8" stroke-linejoin="round"/>${forma(k,w-6,h-6)} fill="url(#luz)"/><g transform="translate(${-w*.02} ${-h*.05}) scale(.8)">${forma(k,w,h)} fill="url(#bri)"/></g>`;
const folhinha=y=>`<path d="M0 640V${y+22}Q0 ${y-8} 30 ${y-8}H570Q600 ${y-8} 600 ${y+22}V640Z" fill="#0B2A5B" opacity=".12"/><path d="M0 640V${y+30}Q0 ${y} 30 ${y}H570Q600 ${y} 600 ${y+30}V640Z" fill="#DFEBFC"/>`;
const NOME={circ:'Círculo',quad:'Quadrado',ret:'Retângulo',tri:'Triângulo',semi:'Meio círculo',est:'Estrela',cor:'Coração'};
const nuvem=(x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})">${SP('nuvem')}</g>`;
const fundo=(c1,c2)=>`<defs><linearGradient id="ceu" x2="0" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient><linearGradient id="luz" x2=".6" y2="1"><stop stop-color="#fff" stop-opacity=".22"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#12264A" stop-opacity=".22"/></linearGradient><linearGradient id="bri" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="600" height="640" fill="url(#ceu)"/><circle cx="450" cy="70" r="330" fill="url(#halo)"/>`;
const mesa=folhinha(508);

/* ---------- 1. formas que viram coisas ---------- */
/* [forma, largura, altura, x, y, cor, o que vira, giro, fica parado] */
const CENAS=[
{t:'um foguete',ani:'voa',fim:'O foguete vai decolar!',bg:fundo('#142C6B','#5B7FD0')+[[60,90],[140,40],[520,250],[90,330],[430,60],[540,400],[40,220]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff"/>`).join('')+'<circle cx="95" cy="160" r="38" fill="#F3D9A4"/><circle cx="84" cy="150" r="8" fill="#DDBB7A"/><circle cx="108" cy="172" r="6" fill="#DDBB7A"/><path d="M0 512Q300 410 600 512Z" fill="#8FA9DE"/>',
 l:[['est',84,84,480,130,'#FFC71F','uma estrela brilhante',0,1],['quad',64,64,208,352,'#FF5D4D','uma asa do foguete'],['quad',64,64,392,352,'#FF5D4D','uma asa do foguete'],['ret',122,210,300,295,'#FFFFFF','o corpo do foguete'],['tri',122,96,300,142,'#FF5D4D','a ponta do foguete'],['circ',66,66,300,265,'#5CC8FF','a janela']],
 ex:'<circle cx="300" cy="270" r="19" fill="#A9683F"/><path d="M281 266a19 19 0 0 1 38 0Z" fill="#33221B"/><circle cx="293" cy="272" r="2.5"/><circle cx="307" cy="272" r="2.5"/><path d="M293 279q7 6 14 0" fill="none" stroke="#000" stroke-width="2"/><path d="M262 402q-6 52 38 88q44-36 38-88Z" fill="#FF9F2E"/><path d="M280 402q-2 32 20 56q22-24 20-56Z" fill="#FFE070"/>'},
{t:'um gato',br:'carinho',ani:'gira',fim:'Miau! O gato gostou de você.',bg:fundo('#FFE3C2','#FFF3E0')+'<rect x="40" y="40" width="130" height="150" rx="8" fill="#BFE3FA" stroke="#fff" stroke-width="10"/><path d="M105 40V190M40 115H170" stroke="#fff" stroke-width="7"/><path d="M0 440H600V640H0Z" fill="#D98F5C"/><ellipse cx="300" cy="462" rx="220" ry="34" fill="#4E86D6"/><ellipse cx="300" cy="462" rx="180" ry="24" fill="#8DB6EC"/>',
 l:[['tri',84,92,222,112,'#F58A2B','uma orelha',-14],['tri',84,92,378,112,'#F58A2B','uma orelha',14],['semi',240,120,300,374,'#FFA94D','o corpo do gato',180],['circ',224,204,300,220,'#FFA94D','a cabeça do gato'],['circ',46,46,254,205,'#FFFFFF','um olho'],['circ',46,46,346,205,'#FFFFFF','um olho'],['cor',40,34,300,253,'#D9486B','o nariz']],
 ex:'<g fill="none" stroke="#5A3414" stroke-width="4" stroke-linecap="round"><path d="M300 270q-14 20-30 6M300 270q14 20 30 6M160 236l56 8M158 270l58-6M440 236l-56 8M442 270l-58-6"/><path d="M415 440q90 0 64-86" stroke="#FFA94D" stroke-width="24"/></g><ellipse cx="254" cy="206" rx="8" ry="15"/><ellipse cx="346" cy="206" rx="8" ry="15"/>'},
{t:'um barco',ani:'navega',fim:'O barco saiu para passear no mar.',bg:fundo('#9AD6F7','#E6F6FF')+nuvem(120,110)+nuvem(400,70,.7)+'<path d="M0 430q50-22 100 0t100 0t100 0t100 0t100 0t100 0V640H0Z" fill="#2D7DD2"/>',
 l:[['circ',92,92,510,95,'#FFC71F','o sol',0,1],['tri',150,190,356,235,'#FFFFFF','a vela grande'],['tri',96,130,232,265,'#F06449','a vela pequena'],['semi',300,110,300,405,'#C2683A','o casco do barco'],['circ',44,44,230,390,'#BFE3FA','uma janelinha'],['circ',44,44,370,390,'#BFE3FA','uma janelinha']],
 ex:'<path d="M283 140V350" stroke="#5E2F18" stroke-width="9"/><path d="M283 140l54 18l-54 18Z" fill="#0B47B8"/><path d="M0 468q50-20 100 0t100 0t100 0t100 0t100 0t100 0V640H0Z" fill="#1B63B4" opacity=".85"/>'},
{t:'uma casa',br:'casa',ani:'',fim:'A casa ficou pronta. Tem alguém na janela!',bg:fundo('#BDE4FB','#F2FAFF')+nuvem(330,60,.7)+'<path d="M0 430Q300 380 600 430V640H0Z" fill="#4FBF73"/><rect x="495" y="330" width="22" height="105" fill="#8A5A36"/>',
 l:[['circ',90,90,80,85,'#FFC71F','o sol',0,1],['circ',130,130,506,285,'#22A06B','a copa da árvore',0,1],['quad',220,220,260,325,'#FFF1D6','a parede'],['tri',290,130,260,150,'#F0533F','o telhado'],['ret',64,116,215,377,'#0B47B8','a porta'],['quad',66,66,315,310,'#9ED8F8','a janela']],
 ex:'<circle cx="236" cy="380" r="5" fill="#FFC71F"/><path d="M297 343q-4-34 6-42l8 9h10l8-9q10 8 6 42Z" fill="#4A4A55"/><circle cx="309" cy="321" r="3" fill="#FFE070"/><circle cx="323" cy="321" r="3" fill="#FFE070"/><path d="M315 277V343M282 310H348" stroke="#fff" stroke-width="5"/><g fill="#FF5D4D"><circle cx="400" cy="435" r="9"/><circle cx="432" cy="442" r="9"/><circle cx="120" cy="438" r="9"/><circle cx="480" cy="265" r="9"/><circle cx="530" cy="300" r="9"/><circle cx="500" cy="318" r="9"/></g>'},
{t:'um robô',br:'robo',ani:'sobe2',fim:'Bip, bop! O robô acordou.',bg:fundo('#CFC6F7','#F1EDFF')+'<g fill="none" stroke="#fff" stroke-width="12" opacity=".7"><circle cx="90" cy="110" r="42"/><circle cx="520" cy="170" r="56"/></g><path d="M0 455H600V640H0Z" fill="#8D7FD1"/>',
 l:[['tri',62,58,300,78,'#FFC71F','a antena'],['quad',150,150,300,185,'#5CC8FF','a cabeça'],['circ',44,44,264,172,'#FFFFFF','um olho'],['circ',44,44,336,172,'#FFFFFF','um olho'],['ret',50,112,176,335,'#FF5D4D','um braço'],['ret',50,112,424,335,'#FF5D4D','um braço'],['ret',180,136,300,336,'#2F86F6','o corpo'],['est',70,70,300,336,'#FFC71F','o coração do robô']],
 ex:'<circle cx="264" cy="172" r="10"/><circle cx="336" cy="172" r="10"/><rect x="262" y="214" width="76" height="24" rx="6" fill="#12264A"/><path d="M281 214v24M300 214v24M319 214v24" stroke="#5CC8FF" stroke-width="4"/><path d="M262 406v52h-24M338 406v52h24" fill="none" stroke="#12264A" stroke-width="18" stroke-linejoin="round"/>'},
{t:'uma borboleta',ani:'sobe2',fim:'A borboleta abriu as asas!',bg:fundo('#FFE0EC','#EAF7E0')+'<path d="M0 450Q300 390 600 450V640H0Z" fill="#5FCB7E"/><g stroke="#4B8B3B" stroke-width="7"><path d="M70 470V420M530 470V425M455 480V440"/></g><g fill="#FFC71F"><circle cx="70" cy="412" r="16"/><circle cx="530" cy="418" r="16"/></g><circle cx="455" cy="432" r="13" fill="#fff"/>',
 l:[['cor',160,146,218,215,'#7C5CFF','uma asa grande',-62],['cor',160,146,382,215,'#7C5CFF','uma asa grande',62],['cor',108,98,238,322,'#FF7DB0','uma asa pequena',-125],['cor',108,98,362,322,'#FF7DB0','uma asa pequena',125],['ret',30,170,300,272,'#12264A','o corpo'],['circ',66,66,300,168,'#FFC71F','a cabeça']],
 ex:'<path d="M288 138Q276 98 246 96M312 138Q324 98 354 96" fill="none" stroke="#12264A" stroke-width="5" stroke-linecap="round"/><circle cx="246" cy="96" r="7" fill="#12264A"/><circle cx="354" cy="96" r="7" fill="#12264A"/><circle cx="289" cy="164" r="5"/><circle cx="311" cy="164" r="5"/><path d="M288 178q12 11 24 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>'}];
function formas(){
  const c=CENAS[rodada%CENAS.length],ls=c.l.map((a,i)=>({k:a[0],w:a[1],h:a[2],x:a[3],y:a[4],cor:a[5],vira:a[6],r:a[7]||0,still:a[8],i}));
  const lug=l=>`<g data-l="${l.i}"><g class="lugar"><g transform="translate(${l.x} ${l.y}) rotate(${l.r})">${forma(l.k,l.w,l.h)} class="guia"/></g></g><g class="cam"></g></g>`;
  P.innerHTML=c.bg+ls.filter(l=>l.still).map(lug).join('')+`<g id="mv" class="${c.ani}">${ls.filter(l=>!l.still).map(lug).join('')}<g class="extra" pointer-events="none">${c.ex}</g></g>${mesa}<g id="pecas"></g>`;
  ls.forEach(l=>{const g=P.querySelector(`[data-l="${l.i}"]`);l.el=g.firstChild;l.cam=g.lastChild;l.nome='Lugar: '+NOME[l.k];l.raio=Math.max(62,Math.min(l.w,l.h)/2+22)});
  const des=l=>solido(l.k,l.w,l.h,l.cor);
  let usar=ls;if(facil){usar=emb(ls).slice(0,3);ls.filter(l=>!usar.includes(l)).forEach(l=>{l.cheio=true;l.el.style.display='none';l.cam.innerHTML=`<g transform="translate(${l.x} ${l.y}) rotate(${l.r})">${des(l)}</g>`})}
  const n=usar.length,pecas=emb(usar).map((l,i)=>({k:l.k,w:l.w,nome:NOME[l.k],cor:l.cor,svg:des(l),x:600/n*(i+.5),y:576,s:Math.min(1,68/Math.max(l.w,l.h)),hit:Math.min(100,600/n-3)}));
  let falta=n;diz(`Leve cada forma para o lugar dela. Vai virar ${c.t}!`);
  J=motor({pecas,lugares:ls,serve:(p,l)=>p.k===l.k&&p.w===l.w,
    aoPor(p,l){falta--;if(falta)diz(`${p.nome}! Virou ${l.vira}.`);else{P.classList.add('pronto');nota(523,659,784);pula();diz(c.fim);const mv=P.querySelector('#mv');jaja(()=>{mv.setAttribute('class','');c.br?BRINCA[c.br](mv):pegar(mv,c)},calmo()?1500:3500)}},
    aoErrar(p){diz(`${p.nome}. Procure um contorno igual, do mesmo tamanho.`)}});
}

/* ---------- 2. feira das cores ---------- */
const FRUTAS={Vermelho:{c:'#D93A3A',f:{'maçã':SP('fruta-maca'),'morango':SP('fruta-morango')}},Amarelo:{c:'#F2B90F',f:{'banana':SP('fruta-banana'),'abacaxi':SP('fruta-abacaxi')}},Roxo:{c:'#7A3FA8',f:{'uva':SP('fruta-uva'),'ameixa':SP('fruta-ameixa')}},Verde:{c:'#3F9A4B',f:{'pera':SP('fruta-pera'),'limão':SP('fruta-limao')}}};
function feira(){
  const cores=emb(Object.keys(FRUTAS)).slice(0,facil?2:3),L=600/cores.length;
  P.innerHTML=fundo('#CFE6FB','#F6FBFF')+nuvem(110,150,.6)+nuvem(500,170,.7)
   +[...Array(10)].map((_,i)=>`<path d="M${i*60} 0H${i*60+60}V62a30 24 0 0 1-60 0Z" fill="${i%2?'#fff':'#0B47B8'}"/>`).join('')
   +'<path d="M0 380H600V640H0Z" fill="#E3C39A"/><path d="M0 380H600" stroke="#A9793F" stroke-width="6"/>'
   +cores.map((c,i)=>{const x=L*(i+.5);return`<g class="lugar" data-c="${c}"><rect class="guia" x="${x-88}" y="195" width="176" height="225" rx="26" style="fill:#fff6"/><path d="M${x-78} 312H${x+78}L${x+70} 400H${x-70}Z" fill="#9A6230"/><g class="cam"></g><g transform="translate(${x} 372)">${SP('caixote')}</g><rect x="${x-70}" y="346" width="140" height="44" rx="14" fill="#fff"/><circle cx="${x-50}" cy="368" r="11" fill="${FRUTAS[c].c}"/><text x="${x+12}" y="375" font-size="19">${c}</text></g>`}).join('')+mesa+'<g id="pecas"></g>';
  const lugares=cores.map((c,i)=>{const el=P.querySelector(`[data-c="${c}"]`),x=L*(i+.5);return{c,x,y:310,raio:135,sempre:1,nome:'Caixa '+c,el,cam:el.querySelector('.cam'),pos:n=>({x:x+(n===1?-36:36),y:290,s:1})}});
  const fs=emb(cores.flatMap(c=>Object.entries(FRUTAS[c].f).map(([n,s])=>({c,n,s})))),n=fs.length;
  const pecas=fs.map((f,i)=>({c:f.c,cor:FRUTAS[f.c].c,nome:f.n[0].toUpperCase()+f.n.slice(1),svg:f.s,x:600/n*(i+.5),y:576,s:1,s1:1.15,hit:96}));let falta=n;
  diz('A feira chegou! Leve cada fruta para a caixa da cor dela.');
  J=motor({pecas,lugares,serve:(p,l)=>p.c===l.c,aoPegar:p=>diz(`${p.nome}. A cor é ${p.c.toLowerCase()}.`),
   aoPor(p){falta--;if(falta)diz(`${p.nome} na caixa do ${p.c.toLowerCase()}. Boa!`);else{nota(523,659,784);pula();suco(pecas)}},
   aoErrar:p=>diz(`${p.nome}: a cor é ${p.c.toLowerCase()}. Procure a caixa com esse nome.`)});
}

function suco(pecas){
  const g=cria('<clipPath id="cp"><path d="M258 526H342L332 626H268Z"/></clipPath><rect id="liq" x="250" y="626" width="100" height="110" clip-path="url(#cp)"/><path d="M258 526H342L332 626H268Z" fill="#DDEFFC55" stroke="#0B47B8" stroke-width="5" stroke-linejoin="round"/>'),q=g.querySelector('#liq');q.style.transition='y .5s var(--sai),fill .5s';let us=[];
  const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),mostra=()=>{q.setAttribute('y',626-us.length*30);if(us.length)q.setAttribute('fill',`rgb(${[0,1,2].map(i=>Math.round(us.reduce((s,p)=>s+rgb(p.cor)[i],0)/us.length))})`)};
  pecas.forEach(p=>{const e=p.el;e.style.pointerEvents='auto';e.setAttribute('class','item');e.setAttribute('tabindex',0);e.setAttribute('aria-label',p.nome+': colocar no suco');ativa(e,ev=>{ev.stopPropagation();if(p.foi)return;if(us.length===3){diz('O copo está cheio. Toque no copo para beber.');return}p.foi=1;us.push(p);P.append(e);e.style.pointerEvents='none';e.style.transition='transform .5s var(--sai)';e.getBoundingClientRect();e.style.transform='translate(300px,560px) rotate(200deg) scale(.45)';
    jaja(()=>{e.style.display='none';festa(300,530,p.cor);mostra();nota(392+us.length*90);const n=us.map(p=>p.nome.toLowerCase());diz(us.length<3?`${p.nome} no copo! Escolha mais uma fruta.`:`Suco de ${n[0]}, ${n[1]} e ${n[2]}! Toque no copo para beber.`)},420)})});
  toque(300,576,62,'Copo de suco',()=>{if(us.length<3)return diz('Coloque 3 frutas no copo.');us=[];mostra();nota(523,440,349);pula();const r=pecas.filter(p=>!p.foi).length;diz(r>=3?'Glub, glub! Que delícia. Quer fazer outro suco?':'Glub, glub! Que delícia. Toque em “Outras frutas” para brincar mais.')});
  diz('A feira está arrumada! Vamos fazer um suco? Toque em 3 frutas.');J.dica=()=>diz('Toque numa fruta da caixa. Ela pula para o copo.');
}

/* ---------- 3. meu dia ---------- */
const DIA={'ACORDAR':SP('dia-acordar'),'DENTES':SP('dia-dentes'),'CAFÉ':SP('dia-cafe'),'ESCOLA':SP('dia-escola'),'ALMOÇO':SP('dia-almoco'),'BRINCAR':SP('dia-brincar'),'BANHO':SP('dia-banho'),'DORMIR':SP('dia-dormir'),'PAUSA':SP('dia-pausa'),'MUDOU':SP('dia-mudou')};
function dia(){
  const n=facil?2:4,nomes=facil?['AGORA','DEPOIS']:['1','2','3','4'],L=600/n,ceus=['#FFD9A8','#BDE4FB','#9AD6F7','#F7B98C','#27408F'];
  P.innerHTML='<rect id="ceudia" width="600" height="640" fill="#FFD9A8" style="transition:fill .6s"/><path d="M30 190Q300-60 570 190" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="4 14" stroke-linecap="round"/><g id="astro" style="transition:transform .6s"><circle r="34" fill="#FFC71F" stroke="#fff" stroke-width="5"/></g><path d="M0 205Q150 150 300 200T600 190V400H0Z" fill="#7DBB6B"/><path d="M0 240Q200 190 600 235V400H0Z" fill="#5FA455"/>'
   +nomes.map((t,i)=>{const x=L*(i+.5);return`<g class="lugar" data-i="${i}"><rect class="guia" x="${x-62}" y="222" width="124" height="124" rx="24" style="fill:#ffffffc8"/><text x="${x}" y="${294}" font-size="${facil?23:38}" style="fill:#5B7196">${t}</text></g>`}).join('')
   +folhinha(370)+'<g id="pecas"></g>';
  const sol=k=>{const t=k/n,x=30+540*t,y=(1-t)*(1-t)*190+2*t*(1-t)*-60+t*t*190;P.querySelector('#astro').style.transform=`translate(${Math.min(555,Math.max(45,x))}px,${Math.max(48,y-20)}px)`;P.querySelector('#astro circle').setAttribute('fill',k===n?'#F7F3DF':'#FFC71F');P.querySelector('#ceudia').style.fill=ceus[Math.round(t*4)]};sol(0);let pas=0;const passeia=()=>{const eu=++pas;if(calmo())return;for(let i=0;i<=n;i++)jaja(()=>{if(eu!==pas||lugares.some(l=>!l.dono))return;sol(i);if(i<n){const l=lugares[i];nota(440+i*90);l.dono.el.querySelector('.dentro').animate([{transform:'scale(1)'},{transform:'scale(1.16) translateY(-8px)'},{transform:'scale(1)'}],{duration:700});festa(l.x,l.y-40,'#FFC71F',6)}},500+i*900)};
  const lugares=nomes.map((t,i)=>({i,x:L*(i+.5),y:284,raio:78,sempre:1,nome:'Lugar '+t,el:P.querySelector(`[data-i="${i}"]`)}));
  const pecas=Object.entries(DIA).map(([t,s],i)=>({t,nome:t,cor:'#FFC71F',svg:`<g class="som"><rect x="-54" y="-54" width="108" height="108" rx="22" fill="#0B2A5B"/></g><rect x="-54" y="-54" width="108" height="108" rx="22" fill="#fff"/><rect x="-46" y="-46" width="92" height="66" rx="16" fill="#E3EEFD"/><g transform="translate(0 -8)">${s}</g><text y="43" font-size="19">${t}</text>`,x:60+i%5*120,y:436+(i/5|0)*130,s:1,hit:116}));
  diz(facil?'O que vem agora? E depois?':'Monte o seu dia. Você escolhe a ordem.');
  J=motor({pecas,lugares,livre:true,serve:()=>true,aoPor(p,l){pas++;const k=lugares.filter(l=>l.dono).length;sol(k);
    if(!l)diz('Tudo bem mudar. Escolha outro cartão.');
    else if(k===n){pula();passeia();diz('O meu dia: '+lugares.map(l=>l.dono.t.toLowerCase()).join(', depois ')+'.')}
    else diz(p.t==='MUDOU'?'Mudou! Às vezes o plano muda. O que continua igual?':p.t[0]+p.t.slice(1).toLowerCase()+'. E depois?')}});
}

/* ---------- 4. carinhas ---------- */
const olho=(x,e='')=>`<g transform="translate(${x} 0)"><ellipse rx="17" ry="19" fill="#fff" stroke="#0B2A5B" stroke-opacity=".2" stroke-width="2.5"/><circle class="pup" cy="2" r="8" fill="#2A1A12"/>${e}</g>`;
const PARTES={olhos:{'Olhos abertos':olho(-38)+olho(38),'Olhos fechados':'<path d="M-56 0q18 16 36 0M20 0q18 16 36 0" fill="none" stroke="#12264A" stroke-width="6" stroke-linecap="round"/>','Olhos com sobrancelha baixa':olho(-38)+olho(38)+'<path d="M-60-32L-18-18M60-32L18-18" stroke="#2A1A12" stroke-width="9" stroke-linecap="round"/>','Olhos com lágrima':olho(-38)+olho(38)+'<path d="M52 18q14 22 0 26q-14-4 0-26Z" fill="#3E9BE8"/><path d="M-60-20L-24-30M60-20L24-30" stroke="#2A1A12" stroke-width="7" stroke-linecap="round"/>'},
boca:{'Boca sorrindo':'<path d="M-40-12H40Q32 26 0 26T-40-12Z" fill="#8E2335" stroke="#0B2A5B" stroke-opacity=".2" stroke-width="2.5"/><path d="M-34-10H34V-2H-32Z" fill="#fff"/>','Boca para baixo':'<path d="M-36 14Q0-26 36 14" fill="none" stroke="#12264A" stroke-width="7" stroke-linecap="round"/>','Boca aberta':'<ellipse rx="17" ry="21" fill="#8E2335" stroke="#0B2A5B" stroke-opacity=".2" stroke-width="2.5"/>','Boca reta':'<path d="M-32 0H32" stroke="#12264A" stroke-width="7" stroke-linecap="round"/>'}};
PARTES.enfeite={'Abafador de ouvido':SP('enfeite-abafador-de-ouvido'),'Boné':SP('enfeite-bone'),'Laço':SP('enfeite-laco'),'Chapéu de festa':SP('enfeite-chapeu-de-festa')};
const SINTO=['Feliz','Triste','Bravo','Com medo','Cansado','Calmo','Confuso','Não sei'],AJUDA=['Silêncio','Água','Um abraço','Ficar sozinho','Brincar','Sair daqui'];
function caras(){
  P.innerHTML=fundo('#BFE0FA','#EAF4FE')+`${SP('gente-'+rodada%3)}<g class="lugar" data-t="olhos"><rect class="guia" x="212" y="150" width="176" height="66" rx="26" style="fill:#fff5"/></g><g class="lugar" data-t="enfeite"><rect class="guia" x="225" y="24" width="150" height="66" rx="26" style="fill:#fff5"/></g><g class="lugar" data-t="boca"><rect class="guia" x="240" y="248" width="120" height="62" rx="26" style="fill:#fff5"/></g>${folhinha(380)}<g id="pecas"></g>`;
  const lugares=['olhos','boca','enfeite'].map((t,i)=>({t,x:300,y:[185,278,92][i],raio:115,sempre:1,s:i<2?1.1:1,nome:'Lugar: '+t,el:P.querySelector(`[data-t=${t}]`)}));
  const pecas=['olhos','boca','enfeite'].flatMap((t,r)=>Object.entries(PARTES[t]).map(([n,s],i)=>({t,nome:n,svg:s,cor:['#2F86F6','#D9486B','#FFC71F'][r],x:75+i*150,y:[425,505,592][r],s:r<2?.85:.36,s1:r<2?1.1:1,hit:80})));
  diz('Monte uma carinha. Depois, escolha a palavra.');
  J=motor({pecas,lugares,livre:true,serve:(p,l)=>p.t===l.t,aoErrar:()=>diz('Quase! Olhos no meio, boca embaixo e enfeite na cabeça.'),aoPor(p,l){lugares.forEach(l=>l.el.querySelector('.guia').style.opacity=l.dono?0:1);diz(lugares[0].dono&&lugares[1].dono?'Que carinha! Que nome você dá para esse sentimento?':l?p.nome+'.':'Escolha outra peça.')}});
  let a='',b='';const f=$('fala');f.hidden=false;
  const pinta=()=>{f.innerHTML=[['Eu estou',SINTO,a],['O que me ajuda',AJUDA,b]].map(([t,v,s],k)=>`<p>${t}</p><div class="bts">${v.map((o,i)=>`<button id="f${k}-${i}" aria-pressed="${o===s}">${o}</button>`).join('')}</div>`).join('')};pinta();
  f.onclick=e=>{const id=e.target.id;if(!id)return;const[k,i]=id.slice(1).split('-');if(k==='0')a=a===SINTO[i]?'':SINTO[i];else b=b===AJUDA[i]?'':AJUDA[i];pinta();$(id).focus();
    diz([a==='Não sei'?'Ainda não sei o que sinto.':a&&`Eu estou: ${a.toLowerCase()}.`,b&&`O que me ajuda: ${b.toLowerCase()}.`].filter(Boolean).join(' ')||'Escolha uma palavra.')};
}

/* ---------- 5. caminhos ---------- */
const PETALA=['#FF5D4D','#F28C28','#7C5CFF','#FF7DB0','#2F86F6','#D9486B'];
const flor=(x,y,c,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})">${SP('flor-'+Math.max(0,PETALA.indexOf(c)))}</g>`;
const abelha=SP('abelha');
const peixe=SP('peixe');
const coelho=SP('coelho');
const estr=(x,y)=>`<g transform="translate(${x} ${y})">${SP('estrela')}</g>`,cen=(x,y)=>`<g transform="translate(${x} ${y})">${SP('cenoura')}</g>`;
const ROTAS=[
{n:'a abelha',s:abelha,d:'M70 520C70 330 230 330 230 460S390 590 390 420S230 250 330 170S480 130 520 110',bg:fundo('#BDE4FB','#EAF7E0')+nuvem(120,90)+'<path d="M0 560Q300 500 600 560V640H0Z" fill="#4FBF73"/>',alvo:flor(520,100,'#D9486B',2),item:(x,y)=>flor(x,y,'#7C5CFF'),ini:'Leve a abelha até a flor. Siga o caminho com o dedo.',fim:'A abelha chegou na flor!',ganho:'Mais uma florzinha!',cor:'#FFC71F'},
{n:'o peixe',s:peixe,d:'M70 100C250 60 540 90 530 210S70 230 70 350S360 380 520 510',bg:fundo('#4FB1E8','#12559F')+'<path d="M0 590Q150 550 300 590T600 580V640H0Z" fill="#F1D9A0"/><path d="M50 600q-20-50 0-90M80 605q20-40 0-70M330 600q-20-40 0-80" stroke="#2E9B6B" stroke-width="10" fill="none" stroke-linecap="round"/>',alvo:'<path d="M460 570q0-70 70-70t60 70Z" fill="#8A6BB8"/><path d="M500 570q0-36 26-36t26 36Z" fill="#3A2560"/>',item:estr,ini:'Leve o peixe até a casa dele. Siga o caminho.',fim:'O peixe chegou em casa!',ganho:'Uma estrela do mar!',cor:'#BFF0FF'},
{n:'o coelho',s:coelho,d:'M70 560L180 380L290 540L400 330L300 200L510 120',bg:fundo('#FFE2B8','#F3F7DC')+'<circle cx="110" cy="100" r="46" fill="#FFC71F"/><path d="M0 300Q300 240 600 300V640H0Z" fill="#6BD08A"/>',alvo:'<ellipse cx="520" cy="130" rx="62" ry="50" fill="#8A5A36"/><ellipse cx="520" cy="138" rx="40" ry="34" fill="#3B2415"/>',item:cen,ini:'Leve o coelho até a toca. O caminho sobe e desce.',fim:'O coelho entrou na toca!',ganho:'Uma cenoura!',cor:'#F07B2A'}];
function caminhos(){
  const r=ROTAS[rodada%3];P.innerHTML=r.bg+`<path d="${r.d}" fill="none" stroke="#fff" stroke-width="58" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="${r.d}" fill="none" stroke="#12264A" stroke-width="5" stroke-dasharray="3 18" stroke-linecap="round"/><path id="rastro" d="${r.d}" fill="none" stroke="${r.cor}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>${r.alvo}<g id="itens"></g><g id="bicho" class="item" tabindex="0" role="slider" aria-label="Mover ${r.n} no caminho" aria-valuemin="0" aria-valuemax="100" style="touch-action:none;cursor:grab"><circle class="aro" r="50" fill="#fff6"/>${r.s}</g>`;
  const c=P.querySelector('#rastro'),T=c.getTotalLength(),N=400,pts=[...Array(N+1)].map((_,i)=>c.getPointAtLength(T*i/N)),b=P.querySelector('#bicho');let i=0,max=0,leva=false,fim=false,pego=0;
  P.querySelector('#itens').innerHTML=[.22,.42,.62,.8].map(f=>{const p=pts[N*f|0];return`<g data-f="${N*f|0}">${r.item(p.x,p.y)}</g>`}).join('');
  c.style.strokeDasharray=`0 ${T+9}`;
  const vai=k=>{i=Math.max(0,Math.min(N,k));max=Math.max(max,i);const p=pts[i];b.setAttribute('transform',`translate(${p.x} ${p.y})`);b.setAttribute('aria-valuenow',Math.round(i/N*100));c.style.strokeDasharray=max?`${T*max/N} ${T+9}`:`0 ${T+9}`;
    P.querySelectorAll('[data-f]').forEach(g=>{if(+g.dataset.f<=max){g.remove();pego++;festa(pts[+g.dataset.f].x,pts[+g.dataset.f].y,r.cor);nota(523+pego*60);diz(r.ganho+` Já são ${pego}.`)}});
    if(i>=N-3&&!fim){fim=true;nota(523,659,784);pula();festa(pts[N].x,pts[N].y,r.cor,14);diz(r.fim)}};
  diz(r.ini);vai(0);
  b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  b.addEventListener('pointerdown',e=>{leva=true;try{b.setPointerCapture(e.pointerId)}catch{}});
  b.addEventListener('pointermove',e=>{if(!leva)return;const q=pt(e);let m=i,d=1e9;for(let k=Math.max(0,i-30);k<=Math.min(N,i+30);k++){const h=Math.hypot(pts[k].x-q.x,pts[k].y-q.y);if(h<d){d=h;m=k}}if(d<95)vai(m)});
  b.addEventListener('pointerup',()=>leva=false);b.addEventListener('pointercancel',()=>leva=false);
  b.addEventListener('keydown',e=>{const s={ArrowRight:8,ArrowUp:8,ArrowLeft:-8,ArrowDown:-8}[e.key];if(s){e.preventDefault();vai(i+s)}});
  botoes([['meu','Desenhar o meu caminho']],()=>{limpa();meuCaminho()});
  J={dica(){diz('Toque no desenho, segure e siga a faixa branca. Se sair da faixa, ele espera por você.')}};
}

/* ---------- 6. praça ---------- */
/* nome, x, y, raio, movimento, pergunta, resposta */
const PRACA=[["pipa",505,85,62,"pulo","O que está voando com uma linha comprida?","A pipa! Ela sobe com o vento."],
["passarinho",118,205,50,"pulo","Quem está no galho da árvore?","O passarinho! Ele canta: piu, piu."],
["pipoqueiro",480,290,82,"pulo","Quem está vendendo pipoca?","O pipoqueiro! Que cheiro bom."],
["menino com a bola",165,410,84,"pulo","Quem está brincando com a bola?","O menino na cadeira de rodas! Ele joga a bola para o amigo."],
["menina na areia",440,480,84,"pulo","Quem está brincando na areia?","A menina com abafador de ouvido! O abafador deixa o barulho mais baixo."],
["cachorro",245,570,66,"corre","Quem está abanando o rabo?","O cachorro! Ele quer correr."],
["gato",64,556,52,"pulo","Tem um bicho escondido na moita. Quem é?","O gato! Ele estava escondido. Miau!"]];
function praca(){
  P.innerHTML=fundo('#AEDCF8','#E9F6FF')+nuvem(300,85)+nuvem(400,170,.55)+'<circle cx="60" cy="55" r="36" fill="#FFC71F"/><path d="M0 285Q300 225 600 280V640H0Z" fill="#86C36C"/><path d="M0 335Q300 285 600 330V640H0Z" fill="#4FBF73"/><rect x="36" y="180" width="32" height="170" fill="#8A5A36"/><path d="M52 238H170" stroke="#8A5A36" stroke-width="11" stroke-linecap="round"/><g fill="#22A06B"><circle cx="24" cy="165" r="50"/><circle cx="76" cy="135" r="44"/><circle cx="160" cy="236" r="17"/></g><ellipse cx="450" cy="555" rx="135" ry="42" fill="#F1D9A0"/><path d="M255 330h90M262 330v32M338 330v32M255 312h90" stroke="#8A5A36" stroke-width="9"/>'
   +PRACA.map((a,i)=>`<g class="item" data-i="${i}" tabindex="0" role="button" aria-label="${a[0]}"><circle class="aro" cx="${a[1]}" cy="${a[2]}" r="${a[3]}" fill="transparent"/><g transform="translate(${a[1]} ${a[2]})"><g class="an">${SP('praca-'+a[0].normalize('NFD').replace(/[^a-z ]/gi,'').replace(/ /g,'-'))}</g></g></g>`).join('');
  P.firstElementChild.nextElementSibling.insertAdjacentHTML('afterend','<g id="arco" fill="none" stroke-width="15" style="opacity:0;transition:opacity 1.2s">'+['#FF5D4D','#F28C28','#FFC71F','#4FAE4A','#2F86F6','#7C5CFF'].map((c,i)=>`<path d="M${60+i*14} 330A${240-i*14} ${240-i*14} 0 0 1 ${540-i*14} 330" stroke="${c}"/>`).join('')+'</g>');
  const nt=cria('<rect width="600" height="640" fill="#0B1B4A" opacity=".6"/><circle cx="60" cy="55" r="36" fill="#F7F3DF"/><circle cx="48" cy="46" r="7" fill="#DDD6B4"/>'+[[170,40],[250,120],[340,40],[430,110],[560,40]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff"/>`).join('')+[[200,380],[320,440],[90,480],[390,360],[540,430],[330,600]].map((p,i)=>`<g class="onda" style="animation-duration:${3+i}s"><circle cx="${p[0]}" cy="${p[1]}" r="12" fill="#FFE97A" opacity=".35"/><circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#FFF3A8"/></g>`).join(''));nt.setAttribute('class','noitinha');
  toque(60,55,46,'Sol e lua',()=>{const n=P.classList.toggle('escuro');nota(n?330:523);diz(n?'Anoiteceu! Olha os vaga-lumes.':'O sol voltou!')});
  let mol=false;const chove=()=>{if(mol)return;mol=true;diz('Está chovendo! O que será que vem depois?');if(!calmo()){const g=cria([...Array(34)].map((_,i)=>`<path d="M${(i*83)%600} ${-((i*47)%220)}l-5 24" stroke="#2F86F6" stroke-width="5" stroke-linecap="round"/>`).join(''));g.style.pointerEvents='none';g.animate([{transform:'translateY(0)'},{transform:'translateY(860px)'}],{duration:1300,iterations:2}).onfinish=()=>g.remove()}jaja(()=>{P.querySelector('#arco').style.opacity=.85;nota(523,587,659,784);pula();diz('Um arco-íris! Ele aparece quando tem sol e chuva.')},calmo()?800:2700);jaja(()=>{mol=false;P.querySelector('#arco').style.opacity=0},12000)};
  toque(300,85,62,'Nuvem grande',chove);toque(400,170,38,'Nuvem pequena',chove);
  const f=emb(PRACA.map((_,i)=>i));let k=0,t;const perg=()=>PRACA[f[k]][5];diz(perg());
  P.querySelectorAll('.item[data-i]').forEach(el=>ativa(el,()=>{const i=+el.dataset.i,a=PRACA[i];el.classList.remove(a[4],'dica');el.getBoundingClientRect();el.classList.add(a[4]);clearTimeout(t);
    if(k<f.length&&i===f[k]){k++;nota(440,587);festa(a[1],a[2]);pula();diz(a[6]+(k===f.length?' Você achou todo mundo! Agora toque nas nuvens e no sol.':''));if(k<f.length)t=jaja(()=>diz(perg()),som?7000:4200)}
    else if(k<f.length)diz(`Aqui está: ${a[0]}. ${perg()}`);else diz(a[6])}));
  J={dica(){if(k<f.length){const el=P.querySelector(`[data-i="${f[k]}"]`);el.classList.add('dica');setTimeout(()=>el.classList.remove('dica'),4000);diz(perg()+' Olhe o círculo laranja.')}else diz('Toque em quem você quiser.')}};
}

/* ---------- quebra-cabeça do coração ---------- */
const FIGURA=[
()=>`<rect width="336" height="336" fill="#fff"/><image href="${SIMBOLO}" width="336" height="336"/>`,
()=>`<rect width="336" height="336" fill="#CFE4FF"/><circle cx="272" cy="62" r="34" fill="#FDC300"/>${nuvem(92,62,.8)}<path d="M0 236q42-20 84 0t84 0t84 0t84 0V336H0Z" fill="#0A7FE0"/><g transform="translate(78 78) scale(1.8)">${PINGO}</g><path d="M0 286q42-20 84 0t84 0t84 0t84 0V336H0Z" fill="#0B47B8"/>`,
()=>`<rect width="336" height="336" fill="#FFF0C2"/><path d="M0 230Q168 180 336 230V336H0Z" fill="#5FCB7E"/>${flor(66,250,'#D9486B',1.9)}${flor(268,262,'#2F86F6',1.9)}<g transform="translate(160 130) scale(2.5)">${abelha}</g>${flor(168,296,'#FF7DB0',1.4)}`];
function coracao(){
  const n=facil?2:3,s=336/n,X=132,Y=34,m=s/2,sg=()=>Math.random()<.5?1:-1,H=[...Array(n)].map(()=>[...Array(n)].map(sg)),V=[...Array(n)].map(()=>[...Array(n)].map(sg)),fig=FIGURA[rodada%3]();
  const lado=(k,g)=>{const q=(u,w)=>{const a=u*s-m,b=-m-w*k*s,c=Math.round(Math.cos(g*Math.PI/2)),d=Math.round(Math.sin(g*Math.PI/2));return`${(a*c-b*d).toFixed(1)} ${(a*d+b*c).toFixed(1)}`};return(k?`L${q(.38,0)}C${q(.44,0)} ${q(.3,.23)} ${q(.5,.23)}C${q(.7,.23)} ${q(.56,0)} ${q(.62,0)}`:'')+`L${q(1,0)}`};
  const ps=[];for(let r=0;r<n;r++)for(let c=0;c<n;c++)ps.push({r,c,i:r*n+c,x:X+c*s+m,y:Y+r*s+m,d:`M${-m} ${-m}`+lado(r?-V[r-1][c]:0,0)+lado(c<n-1?H[r][c]:0,1)+lado(r<n-1?V[r][c]:0,2)+lado(c?-H[r][c-1]:0,3)+'Z'});
  P.innerHTML=fundo('#CFE4FF','#EAF4FF')+`<rect x="${X-14}" y="${Y-10}" width="364" height="364" rx="18" fill="#0B2A5B" opacity=".14"/><rect x="${X-14}" y="${Y-14}" width="364" height="364" rx="18" fill="#FBF7EF" stroke="#FDC300" stroke-width="5"/><g id="mv"><g id="som-bra" transform="translate(${X} ${Y})" opacity=".2">${fig}</g>${ps.map(p=>`<g data-l="${p.i}"><g class="lugar"><path class="guia" transform="translate(${p.x} ${p.y})" d="${p.d}" style="fill:#fff2"/></g><g class="cam"></g></g>`).join('')}</g>${folhinha(402)}<g id="pecas"></g>`;
  const lugares=ps.map(p=>{const g=P.querySelector(`[data-l="${p.i}"]`);return{i:p.i,x:p.x,y:p.y,raio:s*.62,nome:`Lugar da linha ${p.r+1}, coluna ${p.c+1}`,el:g.firstChild,cam:g.lastChild}});
  const mix=emb(ps),pecas=mix.map((p,k)=>({i:p.i,nome:`Peça da linha ${p.r+1}, coluna ${p.c+1}`,cor:['#FDC300','#C8102E','#0A7FE0','#00907C'][k%4],svg:`<clipPath id="q${p.i}"><path d="${p.d}"/></clipPath><g clip-path="url(#q${p.i})"><g transform="translate(${X-p.x} ${Y-p.y})">${fig}</g></g><path class="risco" d="${p.d}" fill="none" stroke="#0B2A5B" stroke-width="2.5" stroke-linejoin="round" style="transition:opacity .6s"/>`,x:n===2?75+k*150:k<5?60+k*120:120+(k-5)*120,y:n===2?522:k<5?462:578,s:n===2?.6:.72,s1:1,hit:n===2?130:104}));
  let falta=n*n;diz(rodada%3?'Monte o quebra-cabeça. A figura clarinha ajuda você.':'Vamos montar o coração do Mais Amor? Leve cada peça para o lugar.');
  J=motor({pecas,lugares,serve:(p,l)=>p.i===l.i,aoErrar:()=>diz('Essa peça mora em outro lugar. Olhe a figura clarinha.'),aoPor(){falta--;pula();if(falta){diz(falta===1?'Falta só uma!':`Encaixou! Faltam ${falta}.`);return}
    P.querySelectorAll('.risco').forEach(r=>r.style.opacity=0);P.querySelector('#som-bra').setAttribute('opacity',1);P.querySelector('#mv').classList.add('batendo');nota(523,659,784);festa(300,202,'#FDC300',16,`${forma('cor',34)} fill="#C8102E"/>`);diz(rodada%3?'Que lindo! Você montou tudo.':'Você montou o coração do Mais Amor! Aqui cabe todo mundo.');
    jaja(()=>toque(300,202,165,'Figura pronta',()=>{festa(300,202,'#FDC300',14,`${forma('cor',34)} fill="${['#C8102E','#FDC300','#0A7FE0','#00907C'][Math.random()*4|0]}"/>`);nota(392,523)}),900)}});
}

/* ---------- o desenho pronto vira brinquedo ---------- */
function pegar(mv,c){
  mv.setAttribute('class','');mv.style.cssText='transform-origin:0 0;pointer-events:none';
  const mar=c.t==='um barco',it=c.t==='um foguete'?estr(0,0):mar?`<g transform="scale(.62)">${peixe}</g>`:flor(0,0,'#D9486B',1.1),_=mar&&mv.querySelector('.extra').lastElementChild.remove(),nome=c.t==='um foguete'?['estrela','estrelas']:mar?['peixinho','peixinhos']:['flor','flores'];
  const pos=mar?[60,170,400,480,550].map(x=>[x,452]):emb([[80,80],[230,60],[500,90],[90,250],[520,240],[110,430],[300,440],[500,420]]).slice(0,5);
  const its=pos.map(p=>{const g=cria(it);g.style.cssText=`transform:translate(${p[0]}px,${p[1]}px);transition:transform .5s var(--sai);pointer-events:none`;return{g,x:p[0],y:p[1]}});
  let x=300,y=300,s=1,a=0,tx=300,ty=mar?372:300,n=0;
  laco(()=>{s+=(.44-s)*.06;const vx=tx-x,vy=ty-y;x+=vx*.09;y+=vy*.09;a+=(Math.max(-28,Math.min(28,vx*(mar?.06:.16)))-a)*.12;mv.style.transform=`translate(${x}px,${y}px) rotate(${a}deg) scale(${s}) translate(-300px,-300px)`;
    its.forEach(i=>{if(!i.ok&&Math.hypot(i.x-x,mar?0:i.y-y)<56){i.ok=1;n++;i.g.style.transform=`translate(${140+n*54}px,576px) scale(.78)`;festa(i.x,i.y);nota(523+n*70);pula();diz(n<5?`${n} ${nome[n>1?1:0]}!`:`Você pegou ${mar?'todos os':'todas as'} 5! Pode continuar passeando.`)}})});
  const vai=q=>{tx=Math.max(50,Math.min(550,q.x));if(!mar)ty=Math.max(60,Math.min(470,q.y))};
  dedo(vai,(q,d)=>d&&vai(q));P.tabIndex=0;P.addEventListener('keydown',e=>{const k={ArrowLeft:[-60,0],ArrowRight:[60,0],ArrowUp:[0,-60],ArrowDown:[0,60]}[e.key];if(k){e.preventDefault();vai({x:tx+k[0],y:ty+k[1]})}},{signal:ac.signal});
  diz(`Agora é com você! Mostre o caminho com o dedo e pegue ${mar?'os peixinhos':nome[1]==='flores'?'as flores':'as estrelas'}.`);J.dica=()=>diz('Encoste o dedo na tela e vá arrastando. O desenho vai atrás.');
}
const BRINCA={
carinho(mv){let n=0,t=0,z;const olho=cria('<ellipse cx="254" cy="205" rx="25" ry="25" fill="#FFA94D"/><ellipse cx="346" cy="205" rx="25" ry="25" fill="#FFA94D"/><path d="M236 206q18 14 36 0M328 206q18 14 36 0" fill="none" stroke="#5A3414" stroke-width="5" stroke-linecap="round"/>',mv);olho.style.opacity=0;
  const faz=q=>{const h=performance.now();if(h-t<130)return;t=h;n++;olho.style.opacity=1;clearTimeout(z);z=setTimeout(()=>olho.style.opacity=0,900);if(!calmo()){const g=cria(`${forma('cor',30)} fill="#E5486D"/>`);g.animate([{transform:`translate(${q.x}px,${q.y-20}px) scale(.5)`,opacity:1},{transform:`translate(${q.x+Math.random()*60-30}px,${q.y-140}px) scale(1.2)`,opacity:0}],{duration:1100,fill:'forwards'}).onfinish=()=>g.remove()}if(n%6===1){nota(196,220);diz(n<7?'Que carinho gostoso!':'Rom, rom, rom... O gato está feliz.')}};
  dedo(q=>q.y<470&&faz(q),(q,d)=>d&&q.y<470&&faz(q));P.tabIndex=0;P.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();faz({x:300,y:150})}},{signal:ac.signal});diz('Agora faça carinho no gato. Passe o dedo nele.')},
casa(){const nt=cria('<rect width="600" height="510" fill="#0B1B4A" opacity=".62"/><circle cx="80" cy="85" r="42" fill="#F7F3DF"/><circle cx="66" cy="74" r="8" fill="#DDD6B4"/><rect x="284" y="279" width="62" height="62" fill="#FFD95A"/><path d="M297 341q-4-34 6-42l8 9h10l8-9q10 8 6 42Z" fill="#4A4A55"/>'+[[180,60],[300,40],[420,90],[540,50],[240,110]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff"/>`).join(''));nt.setAttribute('class','noitinha');
  const pg=cria(`<rect x="184" y="320" width="62" height="114" fill="#5B3A1E"/><g transform="translate(186 372) scale(.58)">${PINGO}</g>`);pg.style.cssText='opacity:0;transition:opacity .3s;pointer-events:none';
  toque(80,85,52,'Sol e lua',()=>{const n=P.classList.toggle('escuro');nota(n?330:523);diz(n?'Boa noite! A lua apareceu.':'Bom dia! O sol voltou.')});
  toque(215,377,56,'Porta',()=>{const a=pg.style.opacity==='1';pg.style.opacity=a?0:1;nota(440,587);diz(a?'A porta fechou.':'Toc, toc! É o Pingo!')});
  toque(506,285,68,'Árvore',()=>{const g=cria('<circle r="12" fill="#FF5D4D"/>'),x=470+Math.random()*75;g.style.transform=`translate(${x}px,440px)`;if(!calmo())g.animate([{transform:`translate(${x}px,300px)`},{transform:`translate(${x}px,440px)`,offset:.6},{transform:`translate(${x}px,415px)`,offset:.8},{transform:`translate(${x}px,440px)`}],700);nota(392);diz('Caiu uma maçã!')});
  toque(315,310,42,'Janela',()=>{nota(659,523);festa(315,300,'#4A4A55');diz('Miau! O gato deu oi.')});
  diz('Agora toque no sol, na porta, na janela e na árvore.')},
robo(mv){const ns=[784,262,659,587,330,392,440,523];CENAS[4].l.forEach((l,i)=>toque(l[3],l[4],Math.max(30,Math.min(l[1],l[2])/2),l[6],()=>{nota(ns[i]);const c=mv.querySelector(`[data-l="${i}"] .cam`);if(!calmo())c.animate([{transform:'none'},{transform:`translateY(-14px)`},{transform:'none'}],{duration:260});festa(l[3],l[4],l[5],6)}));diz(som?'Toque no robô. Cada parte tem um som!':'Toque nas partes do robô. Com o som ligado, vira música!')}};

/* ---------- ateliê ---------- */
const CENARIO=[()=>fundo('#BDE4FB','#F2FAFF')+nuvem(120,90)+nuvem(470,140,.7)+'<path d="M0 400Q300 340 600 400V640H0Z" fill="#5FCB7E"/>',()=>fundo('#142C6B','#5B7FD0')+[[60,90],[180,50],[520,250],[90,300],[430,60],[540,120]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff"/>`).join('')+'<circle cx="490" cy="110" r="44" fill="#F3D9A4"/>',()=>fundo('#6CC6F2','#1A62B5')+'<path d="M0 420Q150 380 300 420T600 410V640H0Z" fill="#F1D9A0"/><path d="M60 430q-22-55 0-100M95 432q22-44 0-80M540 425q-22-50 0-95" stroke="#2E9B6B" stroke-width="12" fill="none" stroke-linecap="round"/>'];
const TINTA=['#FF5D4D','#F28C28','#FFC71F','#4FAE4A','#2F86F6','#0B47B8','#7C5CFF','#FF7DB0','#FFFFFF'];
const FAZ={olhos:()=>`<g class="olhos" style="transform-origin:0 0">${[-22,22].map(x=>`<circle cx="${x}" r="18" fill="#fff" stroke="#0B2A5B" stroke-opacity=".2" stroke-width="2.5"/><circle class="pup" cx="${x}" r="8" fill="#12264A"/>`).join('')}</g>`,boca:c=>`<path d="M-32-12H32Q26 24 0 24T-32-12Z" fill="#7A1F33" stroke="#0B2A5B" stroke-opacity=".2" stroke-width="2.5"/><path d="M-14 17q14-13 28 0q-14 12-28 0Z" fill="#FF9DA8"/>`};
const TAM={circ:[90],quad:[84],ret:[58,112],tri:[96,88],semi:[108,54],est:[100],cor:[92,84]};
const pinta1=(k,c)=>FAZ[k]?FAZ[k](c):solido(k,TAM[k][0],TAM[k][1]??TAM[k][0],c);
function atelie(){
  let bg=0,cor=TINTA[4],sel=null,n=0;const its=[];
  P.innerHTML=`<g id="cena">${CENARIO[0]()}</g><g id="obra"></g>${folhinha(454)}<g id="tintas"></g><g id="caixa"></g>`;
  const O=P.querySelector('#obra'),pos=i=>{i.el.setAttribute('transform',`translate(${i.x} ${i.y}) rotate(${i.r}) scale(${i.s})`)};
  const marca=i=>{sel=i;its.forEach(o=>o.el.classList.toggle('sel',o===i));};
  const des=i=>{i.el.innerHTML=`<circle class="hit" r="58" vector-effect="non-scaling-stroke"/><g class="v${i.n%3}" style="animation-delay:-${i.n*.37}s">${pinta1(i.k,i.c)}</g>`};
  const novo=(k,x,y,c=cor,s=1,r=0)=>{const i={k,x,y,r,s,c,n:n++,el:cria('',O)};i.el.setAttribute('class','pc');i.el.style.transition='none';i.el.setAttribute('tabindex',0);i.el.setAttribute('role','button');i.el.setAttribute('aria-label',(NOME[k]||k)+' no desenho. Use as setas para mover.');des(i);pos(i);its.push(i);
    i.el.addEventListener('focus',()=>marca(i));i.el.addEventListener('keydown',e=>{const m={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(m){e.preventDefault();i.x+=m[0];i.y+=m[1];pos(i)}else if(e.key==='Delete')faz('apaga')});return i};
  const tintas=()=>{P.querySelector('#tintas').innerHTML=TINTA.map((c,i)=>`<g class="item" data-c="${c}" tabindex="0" role="button" aria-label="Cor ${['vermelho','laranja','amarelo','verde','azul-claro','azul-escuro','roxo','rosa','branco'][i]}"><rect class="aro" x="${i*66+4}" y="462" width="62" height="70" fill="transparent"/><circle cx="${35+i*66.2}" cy="497" r="${c===cor?28:21}" fill="${c}" stroke="#12264A" stroke-width="${c===cor?5:2}"/></g>`).join('')};tintas();
  const usaCor=c=>{cor=c;tintas();if(sel&&!FAZ[sel.k]){sel.c=c;des(sel)}nota(440);caixa()};
  const ks=[...Object.keys(TAM),'olhos','boca'],caixa=()=>P.querySelector('#caixa').innerHTML=ks.map((k,i)=>`<g class="item" data-k="${k}" tabindex="0" role="button" aria-label="Colocar ${NOME[k]||k}"><rect class="aro" x="${i*66+4}" y="538" width="62" height="96" rx="14" fill="#EAF4FE"/><g transform="translate(${35+i*66.2} 586) scale(.5)">${pinta1(k,cor)}</g></g>`).join('');caixa();
  let leva=null,o={x:0,y:0};
  const bota=(k,x,y)=>{const i=novo(k,x,y);marca(i);nota(523);pula();if(its.length===8)diz('Está ficando lindo! Toque em “Dar vida”.');return i};
  dedo((q,e)=>{const t=e.target,c=t.closest('[data-c]'),k=t.closest('[data-k]'),el=t.closest('.pc');if(c)usaCor(c.dataset.c);else if(k){leva=bota(k.dataset.k,300+Math.random()*120-60,230+Math.random()*80-40);leva.novo=q;}else if(el){leva=its.find(i=>i.el===el);marca(leva);O.append(el);o={x:leva.x-q.x,y:leva.y-q.y}}else marca(null)},
   (q,d)=>{if(!leva||!d)return;if(leva.novo){if(Math.hypot(q.x-leva.novo.x,q.y-leva.novo.y)<14)return;leva.novo=null;o={x:0,y:-14}}leva.x=Math.max(20,Math.min(580,q.x+o.x));leva.y=Math.max(20,Math.min(435,q.y+o.y));pos(leva)},()=>{if(leva)leva.novo=null;leva=null});
  P.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const c=e.target.closest?.('[data-c]'),k=e.target.closest?.('[data-k]');if(c||k){e.preventDefault();c?usaCor(c.dataset.c):bota(k.dataset.k,300,230)}},{signal:ac.signal});
  const faz=(k,b)=>{if(k==='vida'){const v=O.classList.toggle('vivo');b.textContent=v?'Parar':'Dar vida';b.setAttribute('aria-pressed',v);nota(523,659,784);pula();if(v)marca(null);diz(v?calmo()?'O movimento está pausado. Ligue para ver a dança.':'Ganhou vida! Olha como dança.':'Pode continuar criando.');return}
    if(!sel){diz('Toque primeiro numa peça do seu desenho.');return}
    if(k==='gira')sel.r+=30;if(k==='mais')sel.s=Math.min(3,sel.s*1.25);if(k==='menos')sel.s=Math.max(.35,sel.s/1.25);
    if(k==='copia'){marca(novo(sel.k,Math.min(560,sel.x+45),Math.min(430,sel.y+25),sel.c,sel.s,sel.r))}
    if(k==='apaga'){sel.el.remove();its.splice(its.indexOf(sel),1);marca(null);return}pos(sel)};
  botoes([['vida','Dar vida'],['gira','Girar'],['mais','Maior'],['menos','Menor'],['copia','Copiar'],['apaga','Apagar']],faz);
  novo('circ',300,260,'#7C5CFF',1.9);novo('tri',245,165,'#7C5CFF',.6,-20);novo('tri',355,165,'#7C5CFF',.6,20);novo('olhos',300,240,cor,1.1);novo('boca',300,300);
  diz('Crie o que quiser! Puxe as formas para o desenho. Comecei um bichinho para você.');
  J={novo(){bg=(bg+1)%3;P.querySelector('#cena').innerHTML=CENARIO[bg]()},dica(){diz('Toque numa peça e use Girar, Maior ou Menor. Escolha uma tinta para mudar a cor.')}};
}

/* ---------- jardim musical ---------- */
const MUSICA=[[4,3,2,1,0,1,2,3],[2,2,1,2,-1,4,3,-1],[0,-1,2,1,-1,3,4,3]];
function jardim(){
  const N=[784,659,587,523,440],C=['#FF5D4D','#F28C28','#7C5CFF','#FF7DB0','#2F86F6'],on={},X=c=>38+c*75,Y=r=>62+r*88;let col=-1,vai=false,tm,pinta=null;
  P.innerHTML=fundo('#CFEBFF','#E6F6D8')+N.map((_,r)=>`<rect y="${Y(r)-40}" width="600" height="80" fill="#6BD08A" opacity="${.35+r*.12}"/>`).join('')+'<rect id="col" x="-90" y="20" width="75" height="436" rx="16" fill="#fff" opacity=".55"/>'+N.map((_,r)=>[...Array(8)].map((_,c)=>`<g class="item" data-r="${r}" data-k="${c}" tabindex="0" role="button" aria-pressed="false" aria-label="Fila ${r+1}, lugar ${c+1}"><rect class="aro" x="${X(c)-37}" y="${Y(r)-43}" width="74" height="86" rx="14" fill="transparent"/><circle cx="${X(c)}" cy="${Y(r)}" r="9" fill="#5E3F22" opacity=".45"/><g class="fl"></g></g>`).join('')).join('')+'<path d="M0 470H600V640H0Z" fill="#4FBF73"/><path d="M0 560H600" stroke="#F1D9A0" stroke-width="54"/><g id="and" style="transform:translate(-10px,470px)"><g class="pg"></g></g>';
  const A=P.querySelector('#and');A.firstChild.innerHTML=`<g transform="scale(.95)">${PINGO}</g>`;
  const poe=(r,c,v)=>{const k=r+'-'+c;if(!!on[k]===v)return;on[k]=v;const g=P.querySelector(`[data-r="${r}"][data-k="${c}"]`);g.setAttribute('aria-pressed',v);g.querySelector('.fl').innerHTML=v?`<g transform="translate(${X(c)} ${Y(r)})"><g class="encaixa">${flor(0,0,C[r],1.15)}</g></g>`:''};
  MUSICA[rodada%3].forEach((r,c)=>r>=0&&poe(r,c,true));
  const alvo=q=>{const c=Math.round((q.x-38)/75),r=Math.round((q.y-62)/88);return c>=0&&c<8&&r>=0&&r<5?[r,c]:null};
  const muda=(a)=>{poe(...a,pinta);if(pinta&&som)toca(N[a[0]])};
  dedo(q=>{const a=alvo(q);if(!a||q.y>465)return;pinta=!on[a.join('-')];muda(a)},(q,d)=>{const a=d&&pinta!==null&&q.y<465&&alvo(q);if(a&&!!on[a.join('-')]!==pinta)muda(a)},()=>pinta=null);
  P.addEventListener('keydown',e=>{const g=e.target.closest?.('[data-r]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pinta=!on[g.dataset.r+'-'+g.dataset.k];muda([+g.dataset.r,+g.dataset.k]);pinta=null}},{signal:ac.signal});
  A.style.transition='transform .22s var(--sai)';
  const passo=()=>{if(!vai)return;col=(col+1)%8;P.querySelector('#col').setAttribute('x',X(col)-37);A.style.transform=`translate(${X(col)-47}px,470px)`;let t=0;N.forEach((f,r)=>{if(on[r+'-'+col]){t=1;toca(f,0,.6,.11);const g=P.querySelector(`[data-r="${r}"][data-k="${col}"] .fl>g>g`);if(!calmo())g?.animate([{transform:'scale(1)'},{transform:'scale(1.45) rotate(20deg)'},{transform:'scale(1)'}],{duration:330})}});
    if(t&&!calmo())A.firstChild.animate([{transform:'none'},{transform:'translateY(-26px)'},{transform:'none'}],{duration:260});tm=jaja(passo,facil?640:360)};
  botoes([['toca','Tocar a música'],['limpa','Tirar as flores']],(k,b)=>{if(k==='toca'){vai=!vai;b.textContent=vai?'Parar':'Tocar a música';b.setAttribute('aria-pressed',vai);clearTimeout(tm);if(vai){col=-1;passo();diz('O Pingo passeia e cada flor canta. Plante mais enquanto toca!')}else{P.querySelector('#col').setAttribute('x',-90);diz('Plante mais flores e toque de novo.')}}else Object.keys(on).forEach(k=>on[k]&&poe(...k.split('-').map(Number),false))});
  diz('Este jardim é uma música. Plante flores e toque em “Tocar a música”.');
  J={dica(){diz('As flores de cima têm som fino. As de baixo têm som grosso. Toque de novo para tirar.')}};
}

/* ---------- cantinho calmo ---------- */
const CALMO=[
function peixes(){P.innerHTML=fundo('#1C6FB8','#0A2C5E')+'<path d="M0 600Q150 565 300 600T600 590V640H0Z" fill="#28517F"/><g id="ped"></g>';let tx=300,ty=300,T=0;
  const cs=['#FFD27A','#FFB3A1','#BFF0FF','#D9C7FF'],F=[...Array(16)].map((_,i)=>({x:Math.random()*600,y:Math.random()*560,a:0,v:.012+Math.random()*.016,f:Math.random()*6,d:40+Math.random()*90,g:cria(`<g class="r"><path d="M-14 0L-28-11V11Z" fill="${cs[i%4]}" opacity=".8"/><ellipse rx="19" ry="11" fill="${cs[i%4]}"/><circle cx="10" cy="-2" r="2.6" fill="#0A2C5E"/></g>`)}));F.forEach(f=>f.g.style.pointerEvents='none');
  laco(d=>{T+=d/1000;F.forEach((f,i)=>{const gx=tx+Math.cos(T*.4+f.f)*f.d,gy=ty+Math.sin(T*.55+f.f*1.7)*f.d,ox=f.x;f.x+=(gx-f.x)*f.v;f.y+=(gy-f.y)*f.v;const s=gx-ox<0?-1:1;f.s=(f.s??1)+(s-(f.s??1))*.08;f.g.setAttribute('transform',`translate(${f.x} ${f.y}) scale(${Math.abs(f.s)<.15?.15:f.s} 1)`)})});
  const luz=q=>{if(calmo())return;const g=cria('<circle r="30" fill="none" stroke="#CFF1FF" stroke-width="3"/>');g.style.pointerEvents='none';g.animate([{transform:`translate(${q.x}px,${q.y}px) scale(.3)`,opacity:.7},{transform:`translate(${q.x}px,${q.y}px) scale(2.6)`,opacity:0}],{duration:1800,easing:'ease-out',fill:'forwards'}).onfinish=()=>g.remove()};let u=0;
  dedo(q=>{tx=q.x;ty=q.y;luz(q)},(q,d)=>{if(!d)return;tx=q.x;ty=q.y;const h=performance.now();if(h-u>260){u=h;luz(q)}});diz('Passe o dedo devagar na água. Os peixinhos vão com você.')},
function areia(){P.innerHTML='<rect width="600" height="640" fill="#F1D9A0"/><g id="tr"></g>'+[[130,170,48],[455,430,62],[400,150,30]].map(([x,y,r])=>`<g pointer-events="none"><ellipse cx="${x+6}" cy="${y+10}" rx="${r}" ry="${r*.72}" fill="#C9A967"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*.75}" fill="#8A97A8"/><ellipse cx="${x-r*.25}" cy="${y-r*.25}" rx="${r*.45}" ry="${r*.25}" fill="#A9B5C4"/></g>`).join('');
  let d='',ps;const T=P.querySelector('#tr'),risca=()=>ps.forEach(p=>p.setAttribute('d',d));
  dedo(q=>{d=`M${q.x} ${q.y}l.1 0`;const g=cria(['#CFAF6E',46,'#F1D9A0',38,'#CFAF6E',24,'#F1D9A0',16,'#CFAF6E',4].reduce((h,v,i,a)=>i%2?h:h+`<path fill="none" stroke="${v}" stroke-width="${a[i+1]}" stroke-linecap="round" stroke-linejoin="round"/>`,''),T);ps=[...g.children];risca()},(q,on)=>{if(on&&ps){d+=`L${q.x.toFixed(1)} ${q.y.toFixed(1)}`;risca()}},()=>{ps=null;while(T.children.length>40)T.firstChild.remove()});
  botoes([['alisa','Alisar a areia']],()=>{T.innerHTML='';diz('A areia está lisinha de novo.')});diz('Passe o dedo na areia e faça caminhos. Não tem jeito certo.')},
function bolhas(){P.innerHTML=fundo('#3B4FA0','#121C4E')+'<g id="res"><circle cx="300" cy="320" r="78" fill="#9FC4FF" opacity=".25"/><circle cx="300" cy="320" r="64" fill="#CFE3FF" opacity=".8"/></g><text id="ar" x="300" y="328" font-size="23" style="fill:#121C4E;pointer-events:none"></text><g id="bo"></g>';
  const R=P.querySelector('#res'),A=P.querySelector('#ar');R.style.transformOrigin='300px 320px';let c=false;const ar=()=>{c=!c;A.textContent=c?'puxe o ar':'solte o ar';R.style.transition=`transform ${c?4:6}s ease-in-out`;R.style.transform=`scale(${c?1.75:1})`;jaja(ar,c?4000:6000)};A.textContent='respire';jaja(ar,1500);
  const B=[...Array(11)].map(()=>{const r=20+Math.random()*24,b={r,x:Math.random()*600,y:Math.random()*640,f:Math.random()*6,v:.012+Math.random()*.02},g=b.g=cria(`<circle r="${Math.max(38,r)}" fill="transparent"/><circle r="${r}" fill="#CFE3FF" opacity=".22"/><circle r="${r}" fill="none" stroke="#E6F1FF" stroke-width="2.5" opacity=".85"/><ellipse cx="${-r*.35}" cy="${-r*.4}" rx="${r*.22}" ry="${r*.14}" fill="#fff"/>`,P.querySelector('#bo'));g.style.cursor='pointer';g.addEventListener('pointerdown',()=>{nota(700-r*8);const e=cria(`<circle r="${r}" fill="none" stroke="#fff" stroke-width="3"/>`);e.style.pointerEvents='none';e.animate([{transform:`translate(${b.x}px,${b.y}px)`,opacity:.9},{transform:`translate(${b.x}px,${b.y}px) scale(1.8)`,opacity:0}],{duration:500,fill:'forwards'}).onfinish=()=>e.remove();b.y=690+Math.random()*120});return b});
  laco((d,t)=>B.forEach(b=>{if(!calmo()||b.y>640)b.y-=calmo()?b.v*d*3:b.v*d;if(b.y<-50){b.y=690;b.x=Math.random()*600}b.g.setAttribute('transform',`translate(${b.x+(calmo()?0:Math.sin(t/1500+b.f)*14)} ${b.y})`)}));diz('Estoure as bolhas com calma. Se quiser, respire junto com a bolha grande.')}];
function cantinho(){CALMO[rodada%3]();J={dica(){diz('Aqui não tem nada para acertar. Fique o tempo que quiser.')}}}

/* ---------- desenhar o próprio caminho ---------- */
function meuCaminho(){
  const b=[abelha,peixe,coelho][rodada%3],n=['A abelha','O peixe','O coelho'][rodada%3];
  P.innerHTML=ROTAS[rodada%3].bg+`<path id="lin" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/><path id="lin2" fill="none" stroke="${ROTAS[rodada%3].cor}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><g id="bi" style="transform:translate(90px,540px)">${b}</g>`;
  const L=P.querySelector('#lin'),L2=P.querySelector('#lin2'),B=P.querySelector('#bi');let ps=[],i=0;
  const d=()=>{let s=`M${ps[0].x} ${ps[0].y}`;for(let k=1;k<ps.length-1;k++)s+=`Q${ps[k].x} ${ps[k].y} ${(ps[k].x+ps[k+1].x)/2} ${(ps[k].y+ps[k+1].y)/2}`;return s};
  dedo(q=>{i++;ps=[q];L.setAttribute('d','');L2.setAttribute('d','');B.style.transform=`translate(${q.x}px,${q.y}px)`},(q,on)=>{if(on&&ps.length&&Math.hypot(q.x-ps.at(-1).x,q.y-ps.at(-1).y)>9){ps.push(q);L.setAttribute('d',d());L2.setAttribute('d',d())}},()=>{if(ps.length<9){diz('Faça uma linha mais comprida. Pode ter curvas!');return}const T=L.getTotalLength(),eu=++i;let k=0;diz(`${n} vai passear no seu caminho!`);laco(ms=>{if(eu!==i||k>=T)return;k=Math.min(T,k+ms*.2);const p=L.getPointAtLength(k);B.style.transform=`translate(${p.x}px,${p.y}px)`;if(k>=T){festa(p.x,p.y);nota(523,659,784);pula();diz('Que caminho legal! Desenhe outro.')}})});
  diz('Desenhe um caminho com o dedo, do seu jeito. Depois solte e veja.');botoes([['pronto','Voltar aos caminhos prontos']],()=>abre());J={dica(){diz('Encoste o dedo, arraste pela tela e solte no final.')},novo(){rodada++;limpa();meuCaminho()}};
}

/* ---------- casca ---------- */
const JOGOS={
coracao:['Coração Mais Amor',coracao,'Outra figura','Menos peças','Objetivo: montar um quebra-cabeça olhando a figura clarinha no fundo. Comece com “Menos peças” se for a primeira vez. Se a criança quiser, monte uma peça cada um.','#CFE4FF'],
formas:['Formas mágicas',formas,'Outro desenho','Menos peças','Objetivo: reconhecer formas e tamanhos. Diga o nome da forma e pergunte o que ela pode virar. No fim, o desenho vira brinquedo: deixe a criança explorar.','#BFD3FA'],
atelie:['Ateliê',atelie,'Outro cenário','','Objetivo: criar com liberdade. Não corrija o desenho. Pergunte: o que você fez? Como ele se chama? Cada “Recomeçar” apaga a criação.','#F7D3E0'],
jardim:['Jardim musical',jardim,'Outra música','Mais devagar','Objetivo: criar sons e perceber sequência. O botão “Tocar a música” liga só o som das flores. Se o barulho incomodar, abaixe o volume ou brinquem sem tocar.','#CDEBC2'],
feira:['Feira das cores',feira,'Outras frutas','Menos peças','Objetivo: agrupar por cor. Quem não diferencia bem as cores pode se guiar pelo nome: ao pegar a fruta, a frase diz a cor. No fim, a criança mistura as frutas e faz um suco de faz de conta.','#FCE1B4'],
'meu-dia':['O meu dia',dia,'','Menos peças','Objetivo: organizar momentos em ordem. Não existe ordem errada. Em “Menos peças” ficam só agora e depois. Use o cartão MUDOU para conversar sobre mudanças de plano.','#CFE6FB'],
carinhas:['Carinhas',caras,'Outra pessoa','','Objetivo: brincar com expressões e dar nome ao que sente. Cada pessoa mostra o que sente de um jeito, então aceite a palavra que a criança escolher. Não cobre o uso durante uma crise.','#FAD3C4'],
caminhos:['Siga o caminho',caminhos,'Outro caminho','','Objetivo: praticar o movimento de seguir uma linha e criar o próprio traço. Sair do caminho não é erro: o bicho espera. Pare se a mão cansar. No teclado, use as setas.','#D4EDB9'],
praca:['Dia na praça',praca,'','','Objetivo: observar uma cena e encontrar quem está nela. Tocar em outra figura também vale. O sol e as nuvens guardam surpresas. Pergunte: o que será que vai acontecer depois?','#BFE8CF'],
calmo:['Cantinho calmo',cantinho,'Outro lugar','','Objetivo: um lugar para descansar, sem tarefa. Ofereça, mas não use como castigo nem obrigue. Cada criança se acalma de um jeito. Se não ajudar, tentem outra coisa.','#1D3A72']};
const IC={volta:['Mapa','<path d="M9 4L3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500Z M9 4v13.500M15 6.500V20"/>'],novo:['Outro','<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>'],'de-novo':['Recomeçar','<path d="M4 12a8 8 0 1 0 3-6.200M4 4v5h5"/>'],dica:['Me ajuda','<path d="M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0Z"/>'],facil:['Menos peças','<rect x="3" y="3" width="8" height="8" rx="2"/><circle cx="17" cy="17" r="4"/><path d="M14 7h7"/>'],ajustes:['Ajustes','<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'],ouvir:['Ouvir a frase','<path d="M4 5h16v11H10l-5 4v-4H4ZM8 9h8M8 12h5"/>'],som:['Som desligado','<path d="M4 9v6h4l5 4V5L8 9ZM17 9.500l4 5M21 9.500l-4 5"/>'],mov:['Pausar movimento','<path d="M8 5v14M16 5v14"/>']};
const icone=(k,t=IC[k][0],s=IC[k][1])=>{$(k).innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg><span>${t}</span>`};Object.keys(IC).forEach(k=>icone(k));
$('pingo').innerHTML=`<svg viewBox="0 0 100 110" aria-hidden="true">${PINGO}</svg>`;
const limpa=()=>{vez++;ac.abort();ac=new AbortController();P.classList.remove('pronto','escuro');P.removeAttribute('tabindex');$('fala').hidden=true;$('fala').onclick=null;try{speechSynthesis.cancel()}catch{}};
function abre(){const j=JOGOS[atual];limpa();P.getBoundingClientRect();$('tit').textContent=j[0];$('adulto').textContent=j[4];$('novo').hidden=!j[2];icone('novo','Outro');$('novo').setAttribute('aria-label',j[2]||'Outro');$('facil').hidden=!j[3];icone('facil',j[3]||'');fecha();j[1]();ambiente()}
/* cópia desfocada do cenário, para a cena preencher a tela toda */
const ambiente=()=>{const a=$('amb');a.innerHTML=P.innerHTML;a.querySelectorAll('#pecas,.lugar,.cam,.item,.extra,.noitinha,#caixa,#tintas,#obra,#bicho,#and').forEach(e=>e.remove());a.querySelectorAll('[class]').forEach(e=>e.removeAttribute('class'))};
const fecha=()=>{$('painel').hidden=true;$('ajustes').setAttribute('aria-expanded',false)};

/* mapa das ilhas */
const M=$('mundo'),emPe=matchMedia('(max-width:760px)');let ONDE={},bx,by;
function mapa(de){
  const v=emPe.matches,ks=Object.keys(JOGOS),W=v?600:1160,H=v?1300:680;
  const pos=v?[300,525,750,975,1200].flatMap(y=>[[155,y],[445,y-40]]):[[140,190],[360,150],[580,190],[800,150],[1020,190],[140,520],[360,560],[580,520],[800,560],[1020,520]];
  M.setAttribute('viewBox',`0 0 ${W} ${H}`);bx=v?300:580;by=v?96:365;
  const on=[...Array(v?16:20)].map((_,i)=>[(i*197+60)%W,(i*131+40)%H]);
  M.setAttribute('class','');M.style.transform='';M.innerHTML='<g class="camada" data-p="6">'+on.map((o,i)=>`<path class="onda" style="animation-delay:-${i*.7}s" d="M${o[0]} ${o[1]}q14-12 28 0t28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`).join('')
   +'</g><g class="camada" data-p="12">'+(v?[[60,60],[540,90],[300,420],[290,860],[40,880],[570,650]]:[[60,330],[250,340],[930,345],[1105,330],[470,40],[910,30]]).map((o,i)=>`<g transform="translate(${o[0]} ${o[1]}) rotate(${i*37}) scale(.6)"><path class="onda" style="animation-duration:${9+i}s" d="M10 10h38c-8-25 32-25 24 0h38v38c25-8 25 32 0 24v38H72c8 25-32 25-24 0H10V72c-25 8-25-32 0-24Z" fill="${['#FDC300','#0A7FE0','#C8102E','#00907C'][i%4]}" opacity=".3"/></g>`).join('')
   +'</g><g class="camada" data-p="20">'+ks.map((k,i)=>{const[x,y]=ONDE[k]=pos[i];return`<g class="ilha" data-j="${k}" tabindex="0" role="button" aria-label="${JOGOS[k][0]}"><g transform="translate(${x} ${y})"><ellipse class="foco" cx="0" cy="6" rx="122" ry="56"/><g class="flutua" style="animation-duration:${4.2+i%4*.7}s;animation-delay:-${i*1.3}s"><g class="sobe">${SP('ilha-'+k)}</g></g><text y="80">${JOGOS[k][0]}</text></g></g>`}).join('')
   +`</g><g id="barco" role="img" aria-label="Barco do Pingo"><circle r="66" fill="transparent"/><g class="boia">${SP('barco')}<image href="${SIMBOLO}" x="11" y="-58" width="52" height="52"/><g transform="translate(-56 -58) scale(.6)">${PINGO}</g>${SP('casco')}</g><path d="M-72 38q18-12 36 0t36 0t36 0t36 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>`;
  const b=$('barco');const leva=(x,y)=>{bx=x;by=y;b.style.transform=`translate(${x}px,${y}px)`};leva(bx,by);
  const perto=q=>{const k=ks.map(k=>[k,Math.hypot(ONDE[k][0]-q.x,ONDE[k][1]-q.y)]).sort((a,b)=>a[1]-b[1])[0];return k[1]<115?k[0]:null};
  const marca=k=>M.querySelectorAll('.ilha').forEach(i=>i.classList.toggle('perto',i.dataset.j===k));
  if(de&&!calmo()){M.style.transformOrigin=`${ONDE[de][0]/W*100}% ${ONDE[de][1]/H*100}%`;M.setAttribute('class','volta')}
  let indo=false;const entra=(k,ms)=>{if(indo)return;indo=true;marca(k);const[x,y]=ONDE[k];if(ms)leva(x+(x>W/2?-84:84),y+44);setTimeout(()=>{if(calmo()){location.hash=k;return}M.style.transformOrigin=`${x/W*100}% ${y/H*100}%`;M.setAttribute('class','mergulha');M.style.transform='scale(3.4)';setTimeout(()=>location.hash=k,600)},ms)};
  M.querySelectorAll('.ilha').forEach(i=>ativa(i,()=>entra(i.dataset.j,calmo()?0:560)));
  b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);b.classList.add('leva')});
  b.addEventListener('pointermove',e=>{if(!b.classList.contains('leva'))return;const q=pt(e,M);leva(q.x,q.y);marca(perto(q))});
  const solta=()=>{b.classList.remove('leva');const k=perto({x:bx,y:by});if(k)entra(k,150)};b.addEventListener('pointerup',solta);b.addEventListener('pointercancel',()=>b.classList.remove('leva'));
}
function rota(){const h=location.hash.slice(1),k=Object.hasOwn(JOGOS,h)?h:null;if(k&&k===atual)return;const antes=atual;atual=k;rodada=0;
  $('mapa').hidden=!!k;$('jogo').hidden=!k;document.body.style.setProperty('--fundo',k?JOGOS[k][5]:'#CFE4FF');
  if(k){abre();const j=$('jogo');j.classList.remove('abre');j.getBoundingClientRect();j.classList.add('abre');scrollTo(0,0);if(antes!==undefined)$('volta').focus({preventScroll:true,focusVisible:false})}
  else{limpa();P.innerHTML='';$('amb').innerHTML='';mapa(antes);$('adulto').textContent='Deixe a criança escolher a ilha. Todas podem ser jogadas na ordem que ela quiser, pelo tempo que quiser.';if(antes)M.querySelector(`[data-j="${antes}"]`).focus({preventScroll:true,focusVisible:false})}}
$('jogo').addEventListener('animationend',e=>{if(e.target===$('jogo'))$('jogo').classList.remove('abre')});
addEventListener('pointermove',e=>{if(atual||e.pointerType!=='mouse'||calmo())return;const x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;M.querySelectorAll('.camada').forEach(c=>c.style.transform=`translate(${-x*c.dataset.p}px,${-y*c.dataset.p*.6}px)`)});
addEventListener('hashchange',rota);emPe.addEventListener('change',()=>atual||mapa());
$('volta').onclick=()=>{location.hash='mapa'};
$('novo').onclick=()=>{if(J.novo)J.novo();else{rodada++;abre()}};$('de-novo').onclick=()=>abre();
$('dica').onclick=()=>{const r=J.dica();if(r)diz(`${r.p.nome}. Agora toque no lugar com a linha laranja.`)};
$('ajustes').onclick=()=>{const a=$('painel').hidden;$('painel').hidden=!a;$('ajustes').setAttribute('aria-expanded',a)};
addEventListener('pointerdown',e=>{if(!e.target.closest('#painel,#ajustes'))fecha()});addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('painel').hidden){fecha();$('ajustes').focus()}});
$('facil').onclick=()=>{facil=!facil;$('facil').setAttribute('aria-pressed',facil);if(atual!=='jardim')abre()};
$('ouvir').hidden=!('speechSynthesis'in window);$('ouvir').onclick=falar;$('pingo').onclick=()=>{pula();falar()};
$('som').onclick=()=>{som=!som;$('som').setAttribute('aria-pressed',som);icone('som',som?'Som ligado':'Som desligado',som?'<path d="M4 9v6h4l5 4V5L8 9ZM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>':undefined);if(som)nota(440,587);else try{speechSynthesis.cancel()}catch{}};
$('mov').onclick=()=>{const p=document.body.classList.toggle('parado');$('mov').setAttribute('aria-pressed',p);icone('mov',p?'Ligar movimento':'Pausar movimento',p?'<path d="M8 5l11 7-11 7Z"/>':undefined)};
if(/[?&]so\b/.test(location.search))document.body.classList.add('so');
rota();
}
