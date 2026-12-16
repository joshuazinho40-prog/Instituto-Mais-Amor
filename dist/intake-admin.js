import {intakeOptions as options} from './intake-options.js';
import {intakeSummary,intakeChannels,intakeContactTimes} from './intake-details.js';
export function initIntakeInbox({openRecord,openEditor,isVisible}){
 const $=selector=>document.querySelector(selector),form=$('#intake-filters'),root=$('#intake-records'),status=$('#intake-list-status');let page=1,loaded=false,controller,generation=0;
 const node=(tag,text,className)=>{const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;return element;};
 const names=Object.fromEntries(Object.values(options.profiles).map(profile=>[profile.type,profile.label])),states={novo:'Novo',em_contato:'Em contato',concluido:'Concluído',arquivado:'Arquivado'};
 for(const [value,label]of Object.entries(names))$('#intake-type-filter').add(new Option(label,value));
 for(const [key,title]of [['areas','Voluntariado'],['helpTypes','Ofertas de ajuda'],['supportTypes','Pedidos de apoio'],['partnerTypes','Parcerias'],['subjects','Outros assuntos']]){const group=node('optgroup');group.label=title;for(const[value,label]of Object.entries(options[key]))group.append(new Option(label,value));$('#intake-interest-filter').append(group);}
 async function load(){
  controller?.abort();controller=new AbortController();const own=controller,version=++generation;loaded=false;root.replaceChildren();root.setAttribute('aria-busy','true');status.textContent='Consultando formulários…';$('#intake-prev').disabled=true;$('#intake-next').disabled=true;
  try{const query=new URLSearchParams(new FormData(form));query.set('pagina',page);const response=await fetch('/api/admin/formularios?'+query,{cache:'no-store',signal:own.signal}),data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível consultar os formulários.');if(version!==generation)return;
   const totals=$('#intake-totals');totals.replaceChildren();for(const type of ['voluntariado','ajudante','acolhimento']){const rows=data.totais.filter(row=>row.tipo===type),card=node('div',undefined,'intake-total');card.append(node('span',names[type]),node('strong',String(rows.reduce((sum,row)=>sum+row.total,0))),node('small',rows.filter(row=>row.situacao==='novo').reduce((sum,row)=>sum+row.total,0)+' novo(s) para analisar'));totals.append(card);}
   for(const row of data.items){const card=node('article',undefined,'intake-admin-card'),header=node('div',undefined,'intake-card-heading'),heading=node('div');heading.append(node('span',names[row.tipo]||row.tipo,'intake-badge'),node('h3',row.nome));header.append(heading,node('span',states[row.situacao]||row.situacao,'intake-state'));card.append(header);
    const info=node('dl',undefined,'intake-card-info');for(const[label,value]of [['Contato',row.contato],['E-mail',row.email||'Não informado'],['Região',row.regiao||'Não informada'],['Preferência de retorno',[intakeChannels[row.canal_retorno],intakeContactTimes[row.horario_retorno]].filter(Boolean).join(' · ')||'Não informada'],['Interesse',intakeSummary(row)||row.organizacao||'Ver mensagem na ficha']]){const pair=node('div');pair.append(node('dt',label),node('dd',value));info.append(pair);}card.append(info);
    if(row.mensagem)card.append(node('p',row.mensagem,'intake-message-preview'));card.append(node('small','Recebido em '+new Date(row.criado_em).toLocaleString('pt-BR')+' · Protocolo: '+row.id,'intake-protocol'));
    const actions=node('div',undefined,'intake-card-actions'),view=node('button','Ver ficha completa','button'),edit=node('button','Registrar andamento','button secondary');view.type=edit.type='button';view.setAttribute('aria-haspopup','dialog');edit.setAttribute('aria-haspopup','dialog');view.onclick=()=>openRecord(row.tipo,row.id);edit.onclick=()=>openEditor(row.tipo,row.id);actions.append(view,edit);card.append(actions);root.append(card);
   }
   loaded=true;status.textContent=data.total?data.total+' formulário(s) encontrado(s) · Exibindo '+((page-1)*30+1)+' a '+Math.min(page*30,data.total)+'.':'Nenhum formulário encontrado com estes filtros.';$('#intake-page').textContent='Página '+page;$('#intake-prev').disabled=page<=1;$('#intake-next').disabled=page*30>=data.total;
  }catch(error){if(version!==generation||error.name==='AbortError')return;status.textContent=error instanceof TypeError?'Não foi possível consultar os formulários. Confira a conexão e atualize a lista.':error.message;}
  finally{if(version===generation){root.setAttribute('aria-busy','false');controller=null;}}
 }
 form.onsubmit=event=>{event.preventDefault();page=1;load();};$('#intake-clear').onclick=()=>{form.reset();page=1;load();};$('#intake-refresh').onclick=()=>load();$('#intake-prev').onclick=()=>{page--;load();};$('#intake-next').onclick=()=>{page++;load();};
 window.addEventListener('admin-data-updated',()=>{loaded=false;if(isVisible())load();});
 return {ensureLoaded(){if(!loaded&&!controller)load();},invalidate(){loaded=false;if(isVisible())load();}};
}
