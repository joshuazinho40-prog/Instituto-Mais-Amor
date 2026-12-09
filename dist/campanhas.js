// Barras de meta das campanhas ativas. Sem campanha ativa, a seção continua escondida.
const box=document.getElementById('campanhas-meta');
if(box){
 const fmt=new Intl.NumberFormat('pt-BR'),onDonate=location.pathname.endsWith('doar.html');
 const amount=(c,v)=>c.unidade==='reais'?'R$ '+fmt.format(v):fmt.format(v)+' '+c.unidade_rotulo;
 try{
  const response=await fetch('/api/campanhas');if(!response.ok)throw Error();const {campanhas}=await response.json();
  const list=box.querySelector('.campanhas-lista');
  for(const c of campanhas){
   const card=document.createElement('article');card.className='campanha';
   const h=document.createElement('h3');h.textContent=c.titulo;card.append(h);
   if(c.descricao){const p=document.createElement('p');p.textContent=c.descricao;card.append(p);}
   const bar=document.createElement('div');bar.className='campanha-barra';bar.setAttribute('role','progressbar');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(c.percentual));bar.setAttribute('aria-valuetext',amount(c,c.alcancado)+' de '+amount(c,c.meta));bar.setAttribute('aria-label','Progresso da campanha '+c.titulo);
   const fill=document.createElement('span');fill.style.setProperty('--pct',c.percentual+'%');bar.append(fill);card.append(bar);
   const nums=document.createElement('p');nums.className='campanha-numeros';const strong=document.createElement('strong');strong.textContent=amount(c,c.alcancado);nums.append(strong,' de '+amount(c,c.meta)+' · '+c.percentual+'%');card.append(nums);
   if(c.prazo){const d=document.createElement('p');d.className='campanha-prazo';d.textContent='Até '+c.prazo.split('-').reverse().join('/');card.append(d);}
   if(!(onDonate&&c.unidade==='reais')){const a=document.createElement('a');a.className='portal-link';a.href=c.unidade==='reais'?'doar.html':'contato.html?perfil=ajudante#formulario-contato';a.textContent=c.unidade==='reais'?'Doar com Pix':'Combinar uma doação';card.append(a);}
   list.append(card);
  }
  if(campanhas.length){box.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>box.classList.add('is-ready')));}
 }catch{/* sem campanhas visíveis: nada a mostrar */}
}
