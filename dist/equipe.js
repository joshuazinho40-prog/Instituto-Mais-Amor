import {appendIntakeAnswers,intakeChannels,intakeContactTimes,intakeProfileLabel,intakeSummary,intakeMessageHighlight} from './intake-details.js';
const $ = selector => document.querySelector(selector);
const status = $('#team-status');
const list = $('#team-list');
const stages = {
 recebido:'Aguardando contato',em_acolhimento:'Em acolhimento',em_analise:'Aguardando contato',
 orientado:'Orientado',aguardando_retorno:'Aguardando retorno',
 encaminhado:'Encaminhado',agendado:'Agendado',lista_espera:'Lista de espera',
 concluido:'Concluído',arquivado:'Cancelado',
};
let owner = false;
let page = 1;
let workQueue = 'assigned';

function element(tag,text) {
 const node = document.createElement(tag);
 if (text !== undefined) node.textContent = text;
 return node;
}

async function api(path, body) {
 const options = {cache:'no-store'};
 if (body) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const response = await fetch(path,options);
 const data = await response.json();
 if (!response.ok) throw new Error(data.error || 'Não foi possível concluir.');
 return data;
}

async function submit(form, button, operation, message) {
 const feedback = form.querySelector('[role="status"]');
 button.disabled = true;
 feedback.textContent = 'Salvando…';
 try {
  await operation();
  await load(message);
 } catch (error) {
  feedback.textContent = error.message;
 } finally {
  button.disabled = false;
 }
}

function memberCard(row) {
 const card = element('article');
 card.className = 'team-card';
 card.append(element('h2',row.nome),element('p',row.funcao));
 const label = !row.profissional_ativo ? 'Cadastro inativo' : row.ativo ? (row.vinculada ? 'Conta vinculada' : 'Aguardando primeiro acesso') : 'Acesso desativado';
 card.append(element('p',row.ativo ? label+' · '+row.email : label));
 const form = element('form');
 const button = element('button',row.ativo?'Revogar acesso':'Liberar acesso');
 const feedback = element('p');
 feedback.setAttribute('role','status');
 const input = element('input');
 const triage = element('input');
 triage.type='checkbox';
 triage.checked=!!row.recebe_triagem;
 const triageLabel=element('label');
 triageLabel.append(triage,document.createTextNode(' Autorizar triagem de novos pedidos'));
 if (!row.ativo) {
  const labelNode = element('label','E-mail da conta do ChatGPT');
  input.id = 'email-'+row.id;
  input.type = 'email';
  input.maxLength = 150;
  input.required = true;
  input.autocomplete = 'off';
  input.value = row.contato_profissional || '';
  labelNode.htmlFor = input.id;
  form.append(labelNode,input);
 } else {
  button.className = 'team-secondary';
 }
 if(row.profissional_ativo){
  form.append(triageLabel);
  if(row.ativo){
   const savePermission=element('button','Salvar permissão de triagem');
   savePermission.type='button';
   savePermission.addEventListener('click',()=>submit(form,savePermission,()=>api('/api/admin/acessos-equipe',{
    profissional_id:row.id,ativo:true,email:row.email,versao:row.versao,recebe_triagem:triage.checked,
   }),'Permissão atualizada.'));
   form.append(savePermission);
  }
 }
 form.append(button,feedback);
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if (row.ativo && !window.confirm('Revogar o acesso de '+row.nome+' aos pedidos atribuídos?')) return;
  submit(form,button,()=>api('/api/admin/acessos-equipe',{
   profissional_id:row.id,ativo:!row.ativo,email:input.value,versao:row.versao,recebe_triagem:triage.checked,
  }),row.ativo?'Acesso revogado.':'Acesso liberado. Envie o endereço desta página ao integrante para ele entrar com o e-mail autorizado.');
 });
 card.append(form);
 return card;
}

function caseCard(row) {
 const card = element('article');
 card.className = 'team-card';
 card.append(element('h2',row.nome),element('p',(row.apoio || intakeProfileLabel(row))+' · '+(stages[row.etapa] || row.etapa)));
 const details = element('div');
 const button = element('button','Ver pedido');
 button.className = 'team-secondary';
 button.addEventListener('click',async()=>{
  button.disabled = true;
  details.textContent = 'Consultando…';
  try {
   const path = '/api/equipe/pedidos?id='+encodeURIComponent(row.id);
   const {item,historico,pode_concluir,formulario} = await api(path);
   details.replaceChildren();
   if (!formulario&&item.contato) details.append(element('p','Contato: '+item.contato));
   if(formulario){
    if(item.destino_formulario)details.append(element('p','Destino: '+item.destino_formulario));
    details.append(receiptContent(formulario));
   }
   if (item.proxima_acao) details.append(element('p','Próximo passo: '+item.proxima_acao));
   if (historico.length) {
    const history = element('ul');
    history.className = 'team-history';
    for (const event of historico) history.append(element('li',
     new Date(event.criado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · '+event.texto));
    details.append(element('h3','Andamentos da equipe'),history);
   }
   if (['concluido','arquivado'].includes(item.etapa)) return;
   const form = element('form');
   const note = element('textarea');
   note.id = 'nota-'+item.id;
   note.rows = 3;
   note.required = true;
   note.minLength = 3;
   note.maxLength = 600;
   const label = element('label','Nota de acompanhamento');
   label.htmlFor = note.id;
   form.append(label,note);
   const save = element('button','Registrar andamento');
   const feedback = element('p');
   feedback.setAttribute('role','status');
   form.append(save,feedback);
   form.addEventListener('submit',event=>{
    event.preventDefault();
    submit(form,save,()=>api(path,{
     nota:note.value,em_analise:false,atualizado_em:item.atualizado_em,
    }),'Andamento registrado.');
   });
   details.append(form);
   if(item.formulario_geral&&item.tipo!=='voluntariado'){
    const action=element('details');
    action.append(element('summary','Registrar desfecho e concluir'));
    addGeneralTriageForm(action,path,{acao:'concluir',atualizado_em:item.atualizado_em},false);
    details.append(action);
   }else if(item.apoio||pode_concluir)details.append(closeAssignedCase(path,item,pode_concluir));
  } catch (error) {
   details.textContent = error.message;
  } finally {
   button.disabled = false;
  }
 });
 card.append(button,details);
 return card;
}

function completionFields(parent){
 const date=element('input'),quantity=element('input'),notes=element('textarea');
 date.type='date';
 date.value=date.max=new Date(Date.now()-10800000).toISOString().slice(0,10);
 date.required=quantity.required=notes.required=true;
 quantity.type='number';
 quantity.value='1';quantity.min='1';quantity.max='100000';
 notes.minLength=3;notes.maxLength=600;
 const fields=element('fieldset');
 const add=(label,input)=>{const wrap=element('label',label);wrap.append(input);fields.append(wrap);};
 add('Data em que o apoio aconteceu',date);
 add('Quantidade entregue ou realizada',quantity);
 add('Como foi o apoio?',notes);
 parent.append(fields);
 return {fields,quantity,read:()=>({data_ocorrencia:date.value,quantidade:Number(quantity.value),notas:notes.value})};
}

function closeAssignedCase(path,item,confirmed){
 const section=element('details');
 section.append(element('summary',confirmed?'Concluir pedido':'Registrar apoio e concluir'));
 const form=element('form'),feedback=element('p'),action=element('button','Confirmar e concluir');
 const event=confirmed?null:completionFields(form);
 if(event)event.quantity.readOnly=item.tipo_apoio==='atendimento';
 else form.append(element('p','Confirme que o apoio já registrado atende ao pedido.'));
 feedback.setAttribute('role','status');
 form.append(action,feedback);
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const body={acao:'concluir',atualizado_em:item.atualizado_em};
  if(event)body.realizacao=event.read();
  submit(form,action,()=>api(path,body),'Pedido concluído.');
 });
 section.append(form);
 return section;
}

function receiptContent(item){
 const section=element('section');
 const message=intakeMessageHighlight(item);
 if(message)section.append(message);
 section.append(element('h3','Formulário original'),element('p','Dados enviados pelo solicitante · somente leitura'));
 for(const [label,value] of [['Perfil',intakeProfileLabel(item)],['Protocolo',item.id],['Nome enviado',item.nome],
  ['Contato',item.contato],['E-mail',item.email],['Preferência de retorno',intakeChannels[item.canal_retorno]],['Melhor horário',intakeContactTimes[item.horario_retorno]],
  ['Região',item.regiao],['Organização',item.organizacao]]){
  if(value)section.append(element('p',label+' · '+value));
 }
 appendIntakeAnswers(section,item.dados_formulario);
 return section;
}
function addGeneralTriageForm(target,path,data,offerAnalysis=true){
 const form=element('form'),label=element('label','Qual foi o desfecho?'),note=element('textarea');
 note.required=true;
 note.minLength=3;note.maxLength=600;
 label.append(note);
 const analyze=element('button','Enviar para análise'),save=element('button','Registrar desfecho e concluir'),feedback=element('p');
 feedback.setAttribute('role','status');
 analyze.type='button';
 if(offerAnalysis)form.append(analyze);
 form.append(label,save,feedback);
 analyze.addEventListener('click',()=>submit(form,analyze,()=>api(path,{...data,acao:'analisar'}),'Formulário enviado para análise.'));
 form.addEventListener('submit',event=>{
  event.preventDefault();
  submit(form,save,()=>api(path,{...data,acao:'concluir',registro:note.value}),'Formulário concluído.');
 });
 target.append(form);
}

function inboxCard(row){
 const card=element('article');
 card.className='team-card';
 const state=element('p',row.triagem_aberta_em?'Lido · aguardando triagem':'Novo');
 const view=element('button','Abrir ficha'),details=element('div');
 card.append(element('h2',row.nome),state,element('p',[intakeProfileLabel(row),intakeSummary(row)].filter(Boolean).join(' · ')),view,details);
 view.addEventListener('click',async()=>{
  view.disabled=true;
  details.textContent='Abrindo ficha…';
  try{
   const {item}=await api('/api/equipe/triagem?id='+encodeURIComponent(row.id),{});
   state.textContent='Lido · aguardando triagem';
   details.replaceChildren(receiptContent(item));
   if(item.tipo==='voluntariado'){
    const form=element('form'),action=element('button','Colocar em avaliação'),feedback=element('p');
    feedback.setAttribute('role','status');
    form.append(action,feedback);
    form.addEventListener('submit',event=>{
     event.preventDefault();
     submit(form,action,()=>api('/api/equipe/triagem',{cadastro_id:row.id,candidatura:true}),'Candidatura enviada para avaliação.');
    });
    details.append(form);
    return;
   }
   if(item.tipo!=='acolhimento'){
    addGeneralTriageForm(details,'/api/equipe/triagem',{cadastro_id:row.id,formulario_geral:true});
    return;
   }
   const {items:services}=await api('/api/equipe/triagem/servicos');
   const form=element('form'),service=element('select'),label=element('label','Tipo de apoio');
   service.required=true;
   service.append(new Option('Selecione o tipo de apoio',''),...services.map(row=>new Option(row.nome,row.id)));
   label.append(service);
   form.append(label);
   const analyze=element('button','Enviar para análise'),complete=element('button','Registrar apoio e concluir');
   const actions=element('div');
   actions.className='team-actions';
   analyze.type=complete.type='button';
   actions.append(analyze,complete);
   form.append(actions);
   const event=completionFields(form),save=element('button','Confirmar e concluir'),feedback=element('p');
   save.hidden=event.fields.hidden=true;
   feedback.setAttribute('role','status');
   form.append(save,feedback);
   analyze.addEventListener('click',()=>{
    if(!service.reportValidity())return;
    submit(form,analyze,()=>api('/api/equipe/triagem',{acao:'analisar',cadastro_id:row.id,servico_id:service.value}),
     'Pedido enviado para Análise e pendências.');
   });
   const syncQuantity=()=>{
    event.quantity.readOnly=services.find(option=>option.id===service.value)?.tipo==='atendimento';
    if(event.quantity.readOnly)event.quantity.value=1;
   };
   service.addEventListener('change',syncQuantity);
   complete.addEventListener('click',()=>{
    save.hidden=event.fields.hidden=false;
    syncQuantity();
    event.fields.querySelector('input')?.focus();
   });
   form.addEventListener('submit',e=>{
    e.preventDefault();
    if(save.hidden)return;
    submit(form,save,()=>api('/api/equipe/triagem',{acao:'concluir',cadastro_id:row.id,
     servico_id:service.value,realizacao:event.read()}),'Apoio registrado. Pedido concluído.');
   });
   details.append(form);
  }catch(error){details.textContent=error.message;}
  finally{view.disabled=false;}
 });
 return card;
}

let loadVersion = 0;
async function load(message) {
 const activeLoad = ++loadVersion;
 status.textContent = 'Consultando…';
 $('#team-pagination').hidden = true;
 const params = new URLSearchParams({pagina:page});
 if (owner) params.set('busca',$('#team-search-input').value.trim());
 const triage=!owner&&workQueue==='triage';
 const url = owner?'/api/admin/acessos-equipe':triage?'/api/equipe/triagem':'/api/equipe/pedidos';
 try {
  const data = await api(url+'?'+params);
  if (activeLoad !== loadVersion) return;
  list.replaceChildren(...data.items.map(owner?memberCard:triage?inboxCard:caseCard));
  status.textContent = message || (data.items.length ? '' : owner
   ? 'Nenhum integrante encontrado. Confira a busca ou cadastre um integrante ativo em Equipe e rede.' : triage?'Nenhum pedido aguardando triagem.':'Nenhum pedido atribuído a você nesta página.');
  $('#team-previous').disabled = page<=1;
  const more=triage?page*data.limite<data.total:data.mais;
  $('#team-next').disabled = !more;
  $('#team-pagination').hidden = page<=1 && !more;
  $('#team-page').textContent = 'Página '+page;
 } catch (error) {
  if (activeLoad !== loadVersion) return;
  list.replaceChildren();
  status.textContent = error.message;
 }
}

$('#team-search').addEventListener('submit',event=>{event.preventDefault();page=1;load();});
for(const control of document.querySelectorAll('[data-team-list]')){
 control.addEventListener('click',()=>{
  workQueue=control.dataset.teamList;
  for(const button of document.querySelectorAll('[data-team-list]'))button.setAttribute('aria-pressed',String(button===control));
  $('#team-title').textContent=workQueue==='triage'?'Caixa de entrada':'Meus pedidos';
  page=1;
  load();
 });
}
$('#team-previous').addEventListener('click',()=>{page--;load();});
$('#team-next').addEventListener('click',()=>{page++;load();});
try {
 const session = await api('/api/equipe');
 owner = session.administracao;
 $('#team-management').hidden = !owner;
 $('#team-admin-link').hidden = !owner;
 $('#team-work-queues').hidden=owner||!session.triagem;
 $('#team-title').textContent = owner?'Acessos da equipe':'Meus pedidos';
 $('#team-description').textContent = owner
  ? 'Libere o acesso aos pedidos atribuídos. Marque Autorizar triagem de novos pedidos para quem também precisa abrir a Caixa de entrada.'
  : 'Olá, '+session.nome+'. Aqui ficam os pedidos atribuídos a você.';
 await load();
} catch (error) {
 status.textContent = error.message;
}
