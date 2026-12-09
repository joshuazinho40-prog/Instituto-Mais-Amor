// Agenda pública: lista ações abertas e envia inscrições para a Central (voluntariado).
const list=document.getElementById('ag-lista'),status=document.getElementById('ag-status'),empty=document.getElementById('ag-vazia'),model=document.getElementById('ag-form-modelo');
const months=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const week=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function slotsText(a){if(a.vagas_restantes===null)return'';if(a.vagas_restantes===0)return'Vagas preenchidas';return a.vagas_restantes===1?'Resta 1 vaga':'Restam '+a.vagas_restantes+' vagas';}
function card(a){
 const [y,m,d]=a.data.split('-').map(Number),day=new Date(Date.UTC(y,m-1,d)).getUTCDay();
 const li=el('li',undefined,'ag-item');
 const date=el('p',undefined,'ag-date');date.append(el('strong',String(d)),el('span',months[m-1]));date.setAttribute('aria-hidden','true');
 const h=el('h2',a.titulo);h.id='acao-'+a.id;
 const when=week[day]+', '+String(d).padStart(2,'0')+'/'+String(m).padStart(2,'0')+'/'+y+(a.hora?' às '+a.hora:'');
 const meta=el('p',when+(a.local?' · '+a.local:''),'ag-meta');
 li.append(date,h,meta);
 if(a.descricao)li.append(el('p',a.descricao,'ag-desc'));
 const slots=slotsText(a);if(slots)li.append(el('span',slots,'ag-slots'+(a.vagas_restantes===0?' is-full':'')));
 const actions=el('div',undefined,'ag-actions');li.append(actions);
 if(a.vagas_restantes===0)return li;
 const open=el('button','Quero participar','portal-button portal-button-primary');open.type='button';open.setAttribute('aria-expanded','false');open.setAttribute('aria-describedby',h.id);actions.append(open);
 open.addEventListener('click',()=>{
  if(li.querySelector('.ag-form')){li.querySelector('.ag-form input[name=nome]').focus();return;}
  const form=model.content.firstElementChild.cloneNode(true);form.setAttribute('aria-labelledby',h.id);li.append(form);open.setAttribute('aria-expanded','true');open.hidden=true;form.elements.nome.focus();
  const feedback=form.querySelector('.ag-feedback'),button=form.querySelector('button');
  form.addEventListener('submit',async event=>{event.preventDefault();feedback.classList.remove('is-ok');
   if(!form.reportValidity())return;button.disabled=true;feedback.textContent='Enviando…';
   try{const response=await fetch('/api/agenda/inscricao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acao_id:a.id,nome:form.elements.nome.value.trim(),contato:form.elements.contato.value.trim(),mensagem:form.elements.mensagem.value.trim(),website:form.elements.website.value,ciente:form.elements.ciente.checked})});
    const data=await response.json().catch(()=>null);if(!response.ok||!data?.protocolo)throw Error(data?.error||'Não foi possível enviar agora. Tente de novo.');
    const code=data.protocolo.slice(0,8).toUpperCase(),link=el('a','Acompanhar a inscrição');link.href='acompanhar.html?codigo='+code;
    form.replaceChildren(feedback);feedback.classList.add('is-ok');feedback.replaceChildren('Inscrição recebida. A equipe vai chamar você para confirmar. Seu código: ',el('strong',code),'. ',link);
   }catch(error){feedback.textContent=error instanceof TypeError?'Falha de conexão. Confira a internet e tente de novo.':error.message;}
   finally{button.disabled=false;feedback.focus();}
  });
 });
 return li;
}
try{
 const response=await fetch('/api/agenda');if(!response.ok)throw Error();const {acoes}=await response.json();
 status.textContent='';
 if(!acoes.length){empty.hidden=false;}else{list.replaceChildren(...acoes.map(card));list.hidden=false;}
}catch{status.textContent='Não foi possível carregar a agenda agora. Tente de novo em alguns minutos.';}
