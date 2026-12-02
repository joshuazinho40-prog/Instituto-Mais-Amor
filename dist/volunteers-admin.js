import {appendIntakeAnswers,intakeMessageHighlight} from './intake-details.js';

export function initVolunteerDirectory({api, el}) {
 const $=selector=>document.querySelector(selector);
 const search=$('#volunteer-search'),status=$('#volunteer-status'),list=$('#volunteer-roster');
 const prev=$('#volunteer-prev'),next=$('#volunteer-next');
 const editor=$('#volunteer-editor'),create=$('#volunteer-create'),saveMember=$('#volunteer-save');
 let page=1,generation=0,creationId;

 function showDossier(row){
  const details=el('details'),content=el('div');
  details.append(el('summary','Ver ficha do voluntário'),content);
  let request=0;
  details.addEventListener('toggle',async()=>{
   const current=++request;
   content.replaceChildren();
   if(!details.open)return;
   content.textContent='Abrindo ficha…';
   try{
    const {item}=await api('/api/admin/crm/voluntarios/ficha?id='+encodeURIComponent(row.id));
    if(current!==request||!details.open)return;
    content.replaceChildren();
    const message=intakeMessageHighlight(item);
    if(message)content.append(message);
    const info=el('dl',undefined,'record-information');
    for(const [label,value] of [['Contato',item.contato],['Bairro e cidade',item.regiao],['Área de atuação',item.area_atuacao],
     ['Conversa inicial',item.conversa_data?.split('-').reverse().join('/')],['Disponibilidade combinada',item.disponibilidade],
     ['Primeira atividade',item.primeira_atividade]]){
     const field=el('div',undefined,'record-information-field');
     field.append(el('dt',label),el('dd',value||'Sem registro'));
     info.append(field);
    }
    content.append(info);
    appendIntakeAnswers(content,item.dados_formulario);
    content.append(documentControls(item));
   }catch(error){if(current===request&&details.open)content.textContent=error.message;}
  });
  return details;
 }

 function documentControls(item){
  const box=el('section',undefined,'volunteer-document'),display=el('p'),status=el('p');
  const reveal=el('button','Mostrar CPF','button secondary'),form=el('form');
  const label=el('label','Registrar ou atualizar CPF'),input=el('input'),save=el('button','Salvar CPF','button secondary');
  let final=item.cpf_final,version=item.documento_versao,revealed=false;
  const mask=()=>{display.textContent=final?'CPF com final '+final:'CPF sem registro';reveal.textContent='Mostrar CPF';revealed=false;};
  mask();
  reveal.type='button';
  reveal.hidden=!final;
  status.setAttribute('role','status');
  input.inputMode='numeric';
  input.maxLength=14;
  input.autocomplete='off';
  input.required=true;
  label.append(input);
  form.append(label,save);
  box.append(el('h4','CPF'),display,reveal,form,status);
  reveal.onclick=async()=>{
   if(revealed){mask();return;}
   reveal.disabled=true;
   status.textContent='';
   try{
    const {cpf}=await api('/api/admin/crm/voluntarios/documento',{id:item.id,revelar:true});
    display.textContent='CPF '+cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
    reveal.textContent='Ocultar CPF';
    revealed=true;
   }catch(error){status.textContent=error.message;}
   finally{reveal.disabled=false;}
  };
  form.onsubmit=async event=>{
   event.preventDefault();
   save.disabled=true;
   status.textContent='';
   try{
    const result=await api('/api/admin/crm/voluntarios/documento',{id:item.id,cpf:input.value,versao:version});
    final=result.cpf_final;
    version=result.documento_versao;
    input.value='';
    mask();
    reveal.hidden=false;
    status.textContent='CPF salvo.';
   }catch(error){status.textContent=error.message;}
   finally{save.disabled=false;}
  };
  return box;
 }

 function member(row){
  const card=el('article',undefined,'panel volunteer-member');
  card.append(el('h3',row.nome),el('p','Área: '+(row.area_atuacao||'A definir')));
  if(row.projeto)card.append(el('p','Projeto: '+row.projeto));
  const editor=el('details'),label=el('label','Área de atuação'),form=el('form'),input=el('input');
  input.value=row.area_atuacao;
  input.required=true;
  input.minLength=2;
  input.maxLength=100;
  label.append(input);
  const save=el('button','Salvar área','button primary'),feedback=el('p');
  feedback.setAttribute('role','status');
  form.append(label,save,feedback);
  editor.append(el('summary','Editar área'),form);
  card.append(showDossier(row),editor);
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   save.disabled=true;
   try{
    await api('/api/admin/crm/voluntarios/area',{id:row.id,area_atuacao:input.value,atualizado_em:row.atualizado_em});
    await load('Área atualizada.');
   }catch(error){feedback.textContent=error.message;}
   finally{save.disabled=false;}
  });
  return card;
 }
 async function load(message=''){
  const current=++generation;
  status.textContent='Consultando integrantes…';
  list.setAttribute('aria-busy','true');
  try{
   const params=new URLSearchParams({busca:search.elements.busca.value.trim(),pagina:String(page)});
   const data=await api('/api/admin/crm/voluntarios/integrantes?'+params);
   if(current!==generation)return;
   const last=Math.max(1,Math.ceil(data.total/data.limite));
   if(page>last){page=last;return load(message);}
   list.replaceChildren(...data.items.map(member));
   status.textContent=message||(data.total?data.total+(data.total===1?' integrante encontrado.':' integrantes encontrados.'):'Nenhum integrante encontrado.');
   prev.disabled=page===1;
   next.disabled=page===last;
   $('#volunteer-pages').hidden=last===1;
   $('#volunteer-page-number').textContent='Página '+page+' de '+last;
  }catch(error){
   if(current!==generation)return;
   list.replaceChildren();
   $('#volunteer-pages').hidden=true;
   status.textContent=error.message;
  }finally{if(current===generation)list.setAttribute('aria-busy','false');}
 }
 search.addEventListener('submit',event=>{event.preventDefault();page=1;load();});
 $('#volunteer-new').onclick=()=>{
  create.reset();
  creationId=crypto.randomUUID();
  create.elements.conversa_data.value=create.elements.conversa_data.max=new Date(Date.now()-10800000).toISOString().slice(0,10);
  $('#volunteer-create-status').textContent='';
  editor.showModal();
 };
 $('#volunteer-close').onclick=()=>{if(!saveMember.disabled)editor.close();};
 editor.addEventListener('cancel',event=>{if(saveMember.disabled)event.preventDefault();});
 editor.addEventListener('close',()=>create.reset());
 create.addEventListener('submit',async event=>{
  event.preventDefault();
  if(saveMember.disabled)return;
  saveMember.disabled=true;
  try{
   await api('/api/admin/crm/voluntarios/cadastrar',{id:creationId,...Object.fromEntries(new FormData(create))});
   editor.close();
   page=1;
   search.reset();
   await load('Voluntário cadastrado.');
  }catch(error){$('#volunteer-create-status').textContent=error.message;}
  finally{saveMember.disabled=false;}
 });
 prev.onclick=()=>{page--;load();};
 next.onclick=()=>{page++;load();};
 return {load};
}
