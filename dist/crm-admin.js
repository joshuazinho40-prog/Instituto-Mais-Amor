import {intakeOptions} from './intake-options.js';
import {initCrmReport} from './crm-report.js';
import {appendIntakeAnswers,intakeChannels,intakeContactTimes,intakeProfileLabel,intakeSummary,intakeMessageHighlight} from './intake-details.js';
// CRM interface. Identity is reviewed explicitly; loading a view never mutates records.
// Data de hoje no horário de Brasília (AAAA-MM-DD), usada como padrão e limite dos campos de data.
const today=()=>new Date(Date.now()-3*3600000).toISOString().slice(0,10);
export function initCrmAdmin() {
 const root=document.getElementById('crm');
 if(!root)return {ensureLoaded(){},refresh:async()=>{},invalidate(){},openCase(){},openTab(){}};
 const $=selector=>root.querySelector(selector), editor=$('#crm-editor-dialog'), form=$('#crm-editor-form'), fields=$('#crm-editor-fields'), detail=$('#crm-detail-dialog');
 const manualStages={em_analise:'Aguardando contato',em_acolhimento:'Em acolhimento',orientado:'Orientado',aguardando_retorno:'Aguardando retorno',lista_espera:'Lista de espera'};
 const stages={novo:'Novo',recebido:'Aguardando contato',em_acolhimento:'Em acolhimento',em_analise:'Aguardando contato',orientado:'Orientado',aguardando_retorno:'Aguardando retorno',encaminhado:'Encaminhado',agendado:'Agendado',concluido:'Concluído',lista_espera:'Lista de espera',arquivado:'Cancelado'};
 const priorities={baixa:'Baixa',normal:'Normal',alta:'Alta',urgente:'Urgente'};
 const referralStates={aguardando:'Aguardando retorno',aceito:'Aceito pelo destino',recusado:'Recusado pelo destino',concluido:'Concluído',cancelado:'Cancelado'};
 const volunteerStates={interessado:'Aguardando avaliação',em_avaliacao:'Em avaliação',aprovado:'Aprovado',vinculado:'Aprovado',ativo:'Ativo',inativo:'Inativo',nao_aprovado:'Não aprovado'};
 const referralChannels={interno:'Repasse interno',whatsapp:'WhatsApp',telefone:'Ligação',email:'E-mail',presencial:'Presencial',outro:'Outro'};
 const taskStates={aberta:'Aberta',concluida:'Concluída',cancelada:'Cancelada'};
 const unitNames={cesta:'cesta(s)',peca:'peça(s)',item:'item(ns)',atendimento:'atendimento',atividade:'atividade'};
 const days=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const store={pessoas:new Map(),profissionais:new Map(),unidades:new Map(),servicos:new Map(),cadastros:new Map()};
 let fieldSequence=0;
 let base={},summary={},current='cases',loaded=false,loading=false,queued=false,activeEdit=null,saving=false,returnFocus=null,detailID=null,detailData=null;
 const queues={
  todos:['Todos os pedidos e histórico','Consulte as fichas de todas as etapas, incluindo pedidos arquivados.'],
  recebidos:['Caixa de entrada','Todos os formulários novos do site chegam aqui. Abra a ficha para enviar para análise ou registrar o desfecho.'],
  pendentes:['Análise e pendências','Aqui ficam os pedidos que aguardam avaliação, uma resposta ou a realização do apoio.'],
  encaminhamentos:['Encaminhamentos','Consulte cada repasse, o destino, o canal utilizado e a situação do retorno.'],
  concluidos:['Concluídos','Pedidos e formulários com desfecho registrado.'],
  sem_responsavel:['Sem responsável','Pedidos em acompanhamento que ainda não têm ninguém da equipe cuidando.'],
  atrasados:['Atrasados','Pedidos com prazo vencido ou com encaminhamento que passou da data de retorno.'],
 };
 let queue='recebidos';
 let requestSearch={busca:'',status:''};
 const pages={cases:1,tasks:1,people:1,network:1,deliveries:1};
 const generations={cases:0,tasks:0,people:0,network:0,deliveries:0,detail:0};
 const date=value=>value?new Date(value.includes('T')?value:value+'T12:00:00-03:00').toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informado';
 const clock=value=>value?new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}):'Não informado';
 const count=value=>new Intl.NumberFormat('pt-BR').format(Number(value)||0);
 function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
 function button(label,handler,style='secondary'){const node=el('button',label,'button '+style);node.type='button';node.addEventListener('click',handler);return node;}
 function notify(message,state=''){const node=$('#crm-feedback');node.textContent=message;node.dataset.state=state;}
 async function api(route,body){const response=await fetch('/api/admin/crm'+route,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let data;try{data=await response.json();}catch{throw Error('O servidor não respondeu como esperado. Consulte os dados antes de repetir o envio.');}if(!response.ok)throw Error(data.error||'Não foi possível concluir a operação.');return data;}
 function ingest(type,rows=[]){for(const row of rows)store[type]?.set(row.id,{...store[type]?.get(row.id),...row});}
 function ingestBase(data){base=data;for(const key of Object.keys(store))ingest(key,data[key]||[]);}
 function nameOf(type,id){const row=store[type]?.get(id);return row?.nome||row?.nome_referencia||'Não definido';}
 function badge(label,className=''){return el('span',label,'crm-badge '+className);}
 function empty(target,title,explanation){target.replaceChildren();const box=el('div',undefined,'crm-empty');box.append(el('h4',title),el('p',explanation));target.append(box);}
 function meta(target,label,value){const line=el('div');line.append(el('dt',label),el('dd',value===undefined||value===null||value===''?'Não informado':String(value)));target.append(line);}
 function pagination(target,data,onPage){target.replaceChildren();const total=Number(data.total)||0,limit=Number(data.limite)||30,page=Number(data.pagina)||1;target.append(button('Anterior',()=>onPage(page-1)),el('span','Página '+page+' de '+Math.max(1,Math.ceil(total/limit))+' · '+count(total)+' registro(s)'),button('Próxima',()=>onPage(page+1)));target.firstElementChild.disabled=page<=1;target.lastElementChild.disabled=page*limit>=total;}
 function query(formID,page){const params=new URLSearchParams(new FormData($(formID)));params.set('pagina',String(page));return params;}
 function errorIn(target,error){empty(target,'Não foi possível consultar',error.message);}
 function caseName(row){return row.cadastro_nome||row.pessoa_nome||'Pedido de apoio';}
 function caseCard(row){
  const card=el('article',undefined,'crm-card crm-request-card');
  const header=el('div',undefined,'crm-card-head');
  const title=el('div');
  const subject=row.servico_nome||intakeSummary(row);
  title.append(el('h4',caseName(row)),el('p',[intakeProfileLabel(row),subject].filter(Boolean).join(' · ')));
  const badges=el('div',undefined,'crm-actions');
   const volunteerStage=row.tipo==='voluntariado'&&row.etapa!=='arquivado'&&row.etapa!=='novo'?volunteerStates[row.etapa_voluntario]:null;
  badges.append(badge(volunteerStage||(row.etapa==='novo'&&row.triagem_aberta_em?'Lido · aguardando triagem':stages[row.etapa]||row.etapa)));
  header.append(title,badges);
  const info=el('dl',undefined,'crm-meta');
  meta(info,'Recebido em',clock(row.recebido_em));
  meta(info,'Protocolo',row.cadastro_id);
  if(row.id){
   meta(info,'Responsável no Instituto',row.profissional_nome||'A definir');
   if(!row.formulario_geral)meta(info,'Próximo passo',row.proxima_acao||'A definir');
   const referral=row.encaminhamento_destaque;
   meta(info,'Destino',row.destino_formulario||[referral?.local,referral?.profissional].filter(Boolean).join(' · ')||'A definir');
   if(referral)meta(info,'Retorno do destino',[referralStates[referral.situacao],referral.retorno?'previsto para '+date(referral.retorno):''].filter(Boolean).join(' · '));
  }else if(row.contato)meta(info,'Contato informado',row.contato);
  const actions=el('div',undefined,'crm-actions');
  actions.append(row.id?button('Abrir ficha',()=>showDetail(row.id),'primary'):
   button('Abrir ficha',()=>showReceipt(row.cadastro_id,row.etapa==='novo'),'primary'));
  card.append(header,info,actions);
  return card;
 }
 function firstName(value){return String(value||'').trim().split(/\s+/)[0]||'';}
 function contactParts(row){const raw=String(row?.contato||'').trim(),valid=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),given=String(row?.email||'').trim(),email=valid(raw)?raw:valid(given)?given:'';let phone=valid(raw)?'':raw.replace(/\D/g,'');if(phone.length>=10&&phone.length<=11)phone='55'+phone;return{email,phone:phone.length>=12?phone:''};}
 function messageBox(title,text,{phone='',email='',subject='Instituto Mais Amor',record=null,extra=null}={}){
  const box=el('section',undefined,'crm-box crm-message-box');box.append(el('h3',title));
  if(extra)box.append(extra);
  const area=el('textarea');area.rows=5;area.value=text;area.className='crm-full';area.setAttribute('aria-label','Mensagem');box.append(area);
  const actions=el('div',undefined,'crm-actions');
  if(phone)actions.append(button('Abrir no WhatsApp',()=>window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(area.value),'_blank','noopener'),'primary'));
  if(email)actions.append(button('Abrir e-mail',()=>{location.href='mailto:'+encodeURIComponent(email).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(area.value);}));
  actions.append(button('Copiar texto',async event=>{try{await navigator.clipboard.writeText(area.value);event.currentTarget.textContent='Copiado';}catch{area.select();}}));
  if(record)actions.append(record(area));
  box.append(actions);
  if(!phone&&!email)box.append(el('p','Não achamos telefone ou e-mail válido no contato. Copie o texto e envie pelo canal que a pessoa indicou.','crm-help'));
  return {box,area};
 }
 const replyTemplates={
  recebido:['Recebemos seu pedido',(n,c)=>`Olá, ${n}! Aqui é do Instituto Mais Amor. Recebemos seu pedido (código ${c}) e vamos conversar com você para entender como podemos ajudar. Você pode acompanhar a etapa em ${location.origin}/acompanhar.html`],
  informacoes:['Pedir mais informações',(n,c)=>`Olá, ${n}! Aqui é do Instituto Mais Amor, sobre o seu pedido ${c}. Para continuar, precisamos de mais algumas informações: `],
  encaminhado:['Avisar que foi encaminhado',(n,c)=>`Olá, ${n}! Seu pedido ${c} foi encaminhado para quem pode ajudar. Assim que tivermos retorno, falamos com você.`],
  concluido:['Avisar que foi concluído',(n,c)=>`Olá, ${n}! O atendimento do seu pedido ${c} foi concluído. Se precisar de algo mais, é só responder esta mensagem. Obrigado pela confiança!`],
  livre:['Mensagem livre',(n)=>`Olá, ${n}! Aqui é do Instituto Mais Amor. `],
 };
 function replyBox(cadastro,suggested='recebido'){
  if(!cadastro)return el('span');
  const code=String(cadastro.id).slice(0,8).toUpperCase(),name=firstName(cadastro.nome),{phone,email}=contactParts(cadastro);
  const select=el('select');select.setAttribute('aria-label','Modelo da mensagem');
  for(const [value,[label]] of Object.entries(replyTemplates)){const option=el('option',label);option.value=value;select.append(option);}
  select.value=replyTemplates[suggested]?suggested:'recebido';
  const prefers=cadastro.canal_retorno;
  const extra=el('p',prefers?'A pessoa prefere retorno por '+(intakeChannels[prefers]||prefers)+(cadastro.horario_retorno?', '+(intakeContactTimes[cadastro.horario_retorno]||'').toLowerCase():'')+'.':'Escolha um modelo, ajuste o texto e envie.','crm-help');
  const label=el('label','Modelo');label.append(select);
  const wrap=el('div');wrap.append(extra,label);
  const {box,area}=messageBox('Responder quem pediu',replyTemplates[select.value][1](name,code),{phone:prefers==='email'?'':phone,email,subject:'Seu pedido no Instituto Mais Amor',extra:wrap,
   record:area=>button('Registrar que respondi',async event=>{const control=event.currentTarget;control.disabled=true;try{const channel=prefers&&['whatsapp','email','telefone'].includes(prefers)?prefers:(phone?'whatsapp':'email');await api('/respostas',{cadastro_id:cadastro.id,canal:channel,modelo:select.value,registro:''});control.textContent='Resposta registrada no histórico';notify('Resposta registrada.','success');}catch(error){control.disabled=false;notify(error.message,'error');}})});
  if(prefers==='email'&&phone)box.querySelector('.crm-actions').prepend(button('Abrir no WhatsApp',()=>window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(area.value),'_blank','noopener')));
  select.addEventListener('change',()=>{area.value=replyTemplates[select.value][1](name,code);});
  return box;
 }
 function referralText(row,caseRow,cadastro){
  const unit=store.unidades.get(row.unidade_id)||{};
  const code=String(cadastro?.id||'').slice(0,8).toUpperCase();
  const text=`Olá! Aqui é do Instituto Mais Amor. Estamos encaminhando um pedido de ${caseRow?.servico_nome||row.servico_nome||'apoio'} (código ${code}), de ${firstName(cadastro?.nome||caseRow?.cadastro_nome)||'uma pessoa acompanhada pelo Instituto'}. Vocês conseguem atender? Se sim, passamos o contato dela, com a autorização dela. Por favor, nos deem um retorno${row.retorno_previsto?' até '+date(row.retorno_previsto):''}.`;
  const {phone}=contactParts({contato:unit.telefone||''});
  return messageBox('Texto para o destino',text,{phone,email:unit.email||'',subject:'Encaminhamento do Instituto Mais Amor'}).box;
 }
 function referralCard(row,caseRow){
  const card=el('article',undefined,'crm-card crm-request-card');
  const header=el('div',undefined,'crm-card-head'),title=el('div');
  title.append(el('h4',row.unidade_nome||nameOf('unidades',row.unidade_id)));
  if(!caseRow)title.append(el('p',caseName(row)+' · '+(row.servico_nome||'Apoio a classificar')));
  header.append(title,badge(referralStates[row.status]||row.status));
  const info=el('dl',undefined,'crm-meta');
  meta(info,'Destinatário no local',row.profissional_nome);
  meta(info,'Canal do encaminhamento',referralChannels[row.canal_envio]||'Sem registro');
  meta(info,'Data do envio',row.data_envio?date(row.data_envio):'Sem registro');
  meta(info,'Registrado no painel',clock(row.criado_em));
  meta(info,'Registrado por',row.registrado_por);
  meta(info,'Previsão de retorno',date(row.retorno_previsto));
  if(!caseRow){
   meta(info,'Responsável no Instituto',row.responsavel_nome||'A definir');
   meta(info,'Protocolo',row.cadastro_id);
  }
  card.append(header,info);
  if(row.notas)card.append(el('p',row.notas,'crm-referral-notes'));
  const actions=el('div',undefined,'crm-actions');
  if(!caseRow)actions.append(button('Abrir pedido',()=>showDetail(row.apoio_id),'primary'));
  const editableCase=caseRow||{id:row.apoio_id,servico_id:row.servico_id,etapa:row.etapa};
  if(editableCase.servico_id)actions.append(button('Atualizar encaminhamento',()=>openEdit('referral',row,editableCase)));
  if(caseRow&&['aguardando','aceito'].includes(row.status))actions.append(button('Texto para o destino',event=>{const control=event.currentTarget;const open=card.querySelector('.crm-message-box');if(open){open.remove();return;}card.append(referralText(row,caseRow,detailData?.cadastro));control.setAttribute('aria-expanded','true');}));
  card.append(actions);
  return card;
 }
 function renderSummary(){
  const target=$('#crm-summary');
  target.replaceChildren();
  const cards=[
   ['Pedidos abertos',summary.abertos,'Todos os pedidos em acompanhamento.'],
   ['Sem responsável',summary.sem_responsavel,'Pedidos abertos sem responsável definido.'],
   ['Formulários para triagem',summary.formularios_recebidos,'Formulários na Caixa de entrada.'],
   ['Retornos vencidos',summary.retornos_vencidos,'Encaminhamentos que passaram da data de retorno combinada sem resposta registrada.']
  ];
  for(const [label,value,hint]of cards){
   const card=el('article',undefined,'crm-metric');
   card.append(el('span',label),el('strong',count(value)),el('small',hint));
   target.append(card);
  }
  if(!base.servicos?.length){
   const note=el('div',undefined,'crm-help crm-full');
   note.append(el('strong','Comece pelas áreas de apoio'),button('Preparar tipos iniciais de apoio',prepareServices));
   target.append(note);
  }
 }
 async function loadQueue(){
  const gen=++generations.cases,target=$('#crm-cases-list'),total=$('#crm-case-count'),controls=$('#crm-case-pages');
  const isReferral=queue==='encaminhamentos',route=isReferral?'/encaminhamentos':'/pedidos';
  const params=new URLSearchParams({busca:requestSearch.busca,pagina:String(pages.cases)});
  if(isReferral)params.set('status',requestSearch.status);
  else params.set('fila',queue);
  target.setAttribute('aria-busy','true');
  target.replaceChildren();
  controls.replaceChildren();
  total.textContent='Consultando'+(isReferral?' encaminhamentos…':' pedidos…');
  try{
   const data=await api(route+'?'+params);
   if(gen!==generations.cases)return;
   const lastPage=Math.max(1,Math.ceil(data.total/data.limite));
   if(pages.cases>lastPage){pages.cases=lastPage;return loadQueue();}
   target.replaceChildren(...data.items.map(row=>isReferral?referralCard(row):caseCard(row)));
   if(!data.items.length){
    const title=isReferral?'Nenhum encaminhamento encontrado':'Nenhum pedido encontrado';
    const help=requestSearch.busca||(isReferral&&requestSearch.status)
     ?'Limpe a busca ou tente outro termo.':isReferral
     ?'Registre o encaminhamento na ficha de um pedido depois de fazer o repasse.'
     :'Novos formulários do site aparecem aqui assim que são enviados.';
    empty(target,title,help);
   }
   const label=isReferral?'encaminhamento':'pedido';
   total.textContent=count(data.total)+' '+label+(data.total===1?' encontrado.':'s encontrados.');
   if(data.total>data.limite)pagination(controls,data,page=>{pages.cases=page;loadQueue();});
  }catch(error){
   if(gen!==generations.cases)return;
   errorIn(target,error);
   total.textContent='Consulta indisponível.';
  }finally{
   if(gen===generations.cases)target.setAttribute('aria-busy','false');
  }
 }
 function switchQueue(next){
  queue=next;
  pages.cases=1;
  for(const node of root.querySelectorAll('[data-crm-queue]'))
   node.setAttribute('aria-pressed',String(node.dataset.crmQueue===queue));
  const [title,description]=queues[queue];
  $('#crm-queue-title').textContent=title;
  $('#crm-queue-description').textContent=description;
  const status=$('#crm-case-filters').elements.status;
  status.closest('label').hidden=status.disabled=queue!=='encaminhamentos';
  if(status.disabled){
   status.value='';
   requestSearch.status='';
  }
 }
 async function loadTasks(){const gen=++generations.tasks,target=$('#crm-tasks-list');try{const data=await api('/tarefas?situacao=aberta&pagina='+pages.tasks);if(gen!==generations.tasks)return;target.replaceChildren();for(const row of data.items||[]){const card=el('article',undefined,'crm-card');card.append(el('h4',row.titulo),el('p','Prazo: '+date(row.prazo)+' · '+(row.responsavel_nome||nameOf('profissionais',row.responsavel_id)||'Sem responsável')),el('p',row.pessoa_nome||row.cadastro_nome||'Pedido acompanhado'));const actions=el('div',undefined,'crm-actions');actions.append(button('Abrir pedido',()=>showDetail(row.apoio_id)),button('Atualizar tarefa',()=>openEdit('task',row,{id:row.apoio_id})));card.append(actions);target.append(card);}if(!data.items?.length)empty(target,'Nenhuma tarefa aberta','Na ficha de cada pedido, registre o próximo passo com responsável e prazo.');pagination($('#crm-task-pages'),data,page=>{pages.tasks=page;loadTasks();});}catch(error){if(gen===generations.tasks)errorIn(target,error);}}
 async function loadPeople(){
  const generation=++generations.people,target=$('#crm-people-list');
  try{
   const params=query('#crm-people-filters',pages.people);
   params.delete('tipo');
   const data=await api('/pessoas?'+params);
   if(generation!==generations.people)return;
   ingest('pessoas',data.items);
   target.replaceChildren();
   for(const row of data.items){
    const card=el('article',undefined,'crm-card');
    card.append(el('h4',row.nome),badge(row.ativo?'Identidade ativa':'Identidade inativa'));
    for(const contact of row.contatos||[])card.append(el('p',(contact.tipo==='email'?'E-mail: ':'Telefone: ')+contact.valor));
    card.append(button('Consultar e editar pessoa',()=>openEdit('person',row)));
    target.append(card);
   }
   if(!data.items.length)empty(target,'Nenhuma pessoa encontrada','Confira o nome ou cadastre a pessoa.');
   $('#crm-people-count').textContent=count(data.total)+' registro(s) encontrado(s).';
   pagination($('#crm-people-pages'),data,page=>{pages.people=page;loadPeople();});
  }catch(error){if(generation===generations.people)errorIn(target,error);}
 }
 async function loadNetwork(){const gen=++generations.network,type=$('#crm-network-filters').elements.tipo.value,target=$('#crm-network-list');$('#crm-new-network').textContent='Cadastrar tipo de apoio';$('#crm-new-network').hidden=type!=='servicos';try{const params=query('#crm-network-filters',pages.network);params.delete('tipo');const data=await api('/'+type+'?'+params);if(gen!==generations.network)return;ingest(type,data.items);target.replaceChildren();for(const row of data.items||[]){const card=el('article',undefined,'crm-card');card.append(el('h4',row.nome),badge(row.ativo?'Ativo':'Inativo'));if(type==='profissionais'){card.append(el('p',row.funcao));const hours=(row.disponibilidades||[]).filter(item=>item.ativo).map(slot=>days[slot.dia_semana]+' '+minuteTime(slot.inicio_minuto)+'–'+minuteTime(slot.fim_minuto)+' · capacidade informada '+slot.capacidade);card.append(el('p',hours.join('; ')||'Horários estruturados ainda não informados.'));}else if(type==='unidades'){card.append(el('p',row.tipo==='interno'?'Local do Instituto':'Parceiro da rede'),el('p',[row.email,row.telefone,row.endereco].filter(Boolean).join(' · ')||'Contato a informar'));}else card.append(el('p',row.tipo==='cesta'?'Entrega de cesta básica':row.tipo==='atendimento'?'Atendimento ou atividade':'Outro apoio'));if(row.servicos_ids)card.append(el('p','Apoios: '+(row.servicos_ids.map(id=>nameOf('servicos',id)).join(', ')||'Nenhuma área vinculada')));card.append(button('Consultar e editar',()=>openEdit(type==='profissionais'?'professional':type==='unidades'?'unit':'service',row)));target.append(card);}if(!data.items?.length)empty(target,'Nenhum registro nesta seleção','Cadastre somente profissionais, locais e tipos de apoio reais.');$('#crm-network-count').textContent=count(data.total)+' registro(s) nesta seleção'+(type==='servicos'&&base.parcial?' · Consulte os limites das listas auxiliares.':'.');pagination($('#crm-network-pages'),data,page=>{pages.network=page;loadNetwork();});}catch(error){if(gen===generations.network)errorIn(target,error);}}
 async function loadDeliveries(){const gen=++generations.deliveries,target=$('#crm-deliveries-list');try{const data=await api('/realizacoes?'+query('#crm-delivery-filters',pages.deliveries));if(gen!==generations.deliveries)return;target.replaceChildren();for(const row of data.items||[]){const card=el('article',undefined,'crm-card');card.append(el('h4',row.servico_nome||'Apoio realizado'),el('p',(row.pessoa_nome||row.cadastro_nome||'Pessoa vinculada')+' · '+date(row.data_ocorrencia)),badge(row.status==='realizado'?'Realizado':'Cancelado'),el('p','Quantidade: '+row.quantidade+' '+(unitNames[row.unidade_medida||store.servicos.get(row.servico_id)?.unidade_medida]||'unidade(s)')));const actions=el('div',undefined,'crm-actions');actions.append(button('Abrir pedido',()=>showDetail(row.apoio_id)),button('Corrigir ou cancelar registro',()=>openEdit('fulfillment',row,{id:row.apoio_id,servico_id:row.servico_id,profissional_id:row.profissional_id})));card.append(actions);target.append(card);}if(!data.items?.length)empty(target,'Nenhuma realização nesta seleção','Abra a ficha de um pedido e use Confirmar realização depois de o apoio acontecer.');$('#crm-delivery-count').textContent=count(data.total)+' realização(ões) encontrada(s).';pagination($('#crm-delivery-pages'),data,page=>{pages.deliveries=page;loadDeliveries();});}catch(error){if(gen===generations.deliveries)errorIn(target,error);}}
 function switchTab(tab){current=tab;for(const node of root.querySelectorAll('[data-crm-tab]')){const active=node.dataset.crmTab===tab;node.setAttribute('aria-selected',String(active));node.tabIndex=active?0:-1;}for(const node of root.querySelectorAll('.crm-pane'))node.hidden=node.id!=='crm-pane-'+tab;if(!loaded){ensureLoaded();return;}if(tab!=='cases')$('#crm-tools').open=true;if(tab==='cases')loadQueue();if(tab==='overview')loadTasks();if(tab==='people')loadPeople();if(tab==='network')loadNetwork();if(tab==='deliveries')loadDeliveries();}
 async function refresh(){if(loading){queued=true;return false;}loading=true;notify('Atualizando dados…');try{const [newBase,newSummary]=await Promise.all([api('/base'),api('/resumo')]);ingestBase(newBase);summary=newSummary;renderSummary();await (current==='cases'?loadQueue():current==='overview'?loadTasks():current==='people'?loadPeople():current==='network'?loadNetwork():loadDeliveries());loaded=true;notify('Atualizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.');return true;}catch(error){loaded=false;notify(error.message,'error');return false;}finally{loading=false;if(queued){queued=false;refresh();}}}
 function ensureLoaded(){if(!loaded&&!loading)refresh();}
 function field(name,label,type='text',value='',options={}){const wrap=el('label',label,options.full?'crm-full':''),input=document.createElement(type==='textarea'?'textarea':type==='select'?'select':'input');if(type!=='textarea'&&type!=='select')input.type=type;input.name=name;input.id='crm-field-'+name+'-'+(++fieldSequence);wrap.htmlFor=input.id;if(options.items)for(const [key,text]of options.items)input.add(new Option(text,key));if(value!==undefined&&value!==null)input.value=value;for(const key of ['required','minLength','maxLength','min','max','step','placeholder','disabled'])if(options[key]!==undefined)input[key]=options[key];wrap.append(input);if(options.hint)wrap.append(el('small',options.hint));return wrap;}
 function check(name,label,checked=false){const wrap=el('label',undefined,'crm-checkbox'),input=document.createElement('input');input.type='checkbox';input.name=name;input.checked=!!checked;wrap.append(input,el('span',label));return wrap;}
 function minuteTime(value){const n=Number(value)||0;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
 function timeMinute(value){if(!/^\d{2}:\d{2}$/.test(value))return NaN;return Number(value.slice(0,2))*60+Number(value.slice(3));}
 function chosenServiceIDs(){return [...fields.querySelectorAll('input[name=servicos_ids]:checked')].map(item=>item.value);}
 function serviceChoices(selected=[]){const block=el('fieldset',undefined,'crm-choice-list crm-full');block.append(el('legend','Áreas de apoio que pode oferecer'));for(const item of [...store.servicos.values()]){const label=el('label'),input=document.createElement('input');input.type='checkbox';input.name='servicos_ids';input.value=item.id;input.checked=selected.includes(item.id);label.append(input,el('span',item.nome+(item.ativo?'':' · inativo')));block.append(label);}if(!store.servicos.size)block.append(el('p','Prepare ou cadastre os tipos de apoio na área Equipe e rede.'));return block;}
 function lookup(name,label,type,value='',options={}){
  const text=row=>type==='cadastros'?row.nome+' · '+(row.contato||row.tipo):type==='profissionais'?row.nome+' · '+row.funcao:row.nome;
  const labelNode=field(name,label,'select','',{required:!!options.required,full:options.full});
  const select=labelNode.querySelector('select');
  const filter=options.filter||(()=>true);
  function setChoices(rows,selected,previousLabel,keepPrevious=true){
   select.replaceChildren(new Option(options.blank||'Não definido',''));
   const matching=rows.filter(filter);
   if(options.areas?.length){
    const areas=el('optgroup');
    areas.label='Áreas e equipes';
    for(const area of options.areas)areas.append(new Option(area.nome,area.id));
    select.append(areas);
    if(matching.length){
     const people=el('optgroup');
     people.label='Profissionais cadastrados';
     for(const person of matching)people.append(new Option(text(person),person.id));
     select.append(people);
    }
   }else{
    for(const row of matching)select.add(new Option(text(row),row.id));
   }
   if(keepPrevious&&selected&&![...select.options].some(item=>item.value===selected)){
    select.add(new Option(previousLabel||'Vínculo existente · '+selected.slice(0,8),selected));
   }
   select.value=[...select.options].some(item=>item.value===selected)?selected:'';
  }
  setChoices([...store[type].values()],value);
  if(options.disabled)select.disabled=true;
  const wrapper=el('div',undefined,'crm-lookup-field'+(options.full?' crm-full':''));
  wrapper.append(labelNode);
  if(options.disabled)return wrapper;
  const search=el('div',undefined,'crm-lookup-search'),input=document.createElement('input');
  input.type='search';input.placeholder='Buscar em toda a base';input.setAttribute('aria-label','Buscar '+label);
  const status=el('small'),controls=el('div',undefined,'crm-actions');
  let lookupGeneration=0;
  const run=async(page=1)=>{
   const generation=++lookupGeneration;
   status.textContent='Buscando…';
   try{
    const route=type==='cadastros'?'/base':'/'+type;
    const result=await api(route+'?'+new URLSearchParams({busca:input.value.trim(),pagina:String(page)}));
    if(generation!==lookupGeneration)return;
    const rows=type==='cadastros'?result.cadastros:result.items;
    ingest(type,rows);
    setChoices(rows||[],select.value,select.selectedOptions[0]?.textContent);
    const total=type==='cadastros'?result.cadastros_total:result.total,limit=result.limite||50;
    status.textContent=count(total)+' resultado(s) · página '+page;
    controls.replaceChildren(button('Anterior',()=>run(page-1)),button('Próxima',()=>run(page+1)));
    controls.firstChild.disabled=page<=1;controls.lastChild.disabled=page*limit>=total;
   }catch(error){
    if(generation===lookupGeneration)status.textContent=error.message;
   }
  };
  options.dependsOn?.addEventListener('change',()=>{
   lookupGeneration++;
   input.value='';status.textContent='';controls.replaceChildren();
   setChoices([...store[type].values()],select.value,undefined,false);
  });
  if(options.search===false)return wrapper;
  const find=button('Buscar',()=>run());
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();run();}});
  search.append(input,find,status,controls);wrapper.append(search);
  return wrapper;
 }
 function originalForm(row){
  const section=el('section',undefined,'crm-box');
  section.append(el('h3','Formulário original'),el('p','Dados enviados pelo solicitante · somente leitura'));
  const info=el('dl',undefined,'crm-detail-grid');
  meta(info,'Perfil do formulário',intakeProfileLabel(row));
  meta(info,'Nome enviado',row.nome);
  meta(info,'Contato informado',row.contato);
  if(row.email)meta(info,'E-mail',row.email);
  meta(info,'Protocolo',row.id);
  meta(info,'Recebido em',clock(row.criado_em));
  if(row.triagem_aberta_em)meta(info,'Aberto pela primeira vez',clock(row.triagem_aberta_em));
  if(row.regiao)meta(info,'Região',row.regiao);
  if(row.canal_retorno)meta(info,'Forma de retorno preferida',intakeChannels[row.canal_retorno]);
  if(row.horario_retorno)meta(info,'Melhor horário',intakeContactTimes[row.horario_retorno]);
  if(row.organizacao)meta(info,'Organização',row.organizacao);
  section.append(info);
  appendIntakeAnswers(section,row.dados_formulario);
  return section;
 }
 function showMessage(row){
  const target=$('#crm-detail-message'),message=intakeMessageHighlight(row);
  target.replaceChildren(...(message?[message]:[]));
 }
 async function showReceipt(id,markRead){
  const originControl=document.activeElement;
  detailID=id;detailData=null;
  const gen=++generations.detail;
  const content=$('#crm-detail-content'),feedback=$('#crm-detail-status');
  $('#crm-detail-title').textContent='Ficha do pedido';
  feedback.textContent='Abrindo ficha…';
  content.replaceChildren();
  showMessage(null);
  if(!detail.open)detail.showModal();
  try{
   const {item,voluntario}=markRead?await api('/ficha-recebida',{id}):await api('/ficha-recebida?id='+encodeURIComponent(id));
   if(gen!==generations.detail)return;
   feedback.textContent='';
   $('#crm-detail-title').textContent=item.nome;
   showMessage(item);
   content.append(originalForm(item),replyBox(item,item.etapa==='novo'?'recebido':'informacoes'));
   const card=originControl.closest?.('.crm-card');
   if(card&&markRead)card.querySelector('.crm-badge').textContent='Lido · aguardando triagem';
   if(item.tipo==='voluntariado'){
    appendVolunteerReview(content,{cadastro_id:id,nome:item.nome,etapa:item.etapa},
     voluntario,Boolean(item.sem_acompanhamento));
    return;
   }
   if(item.notas)content.append(el('h3','Anotações da equipe'),el('p',item.notas));
   if(item.sem_acompanhamento&&['novo','em_analise'].includes(item.etapa)){
    const actions=el('div',undefined,'crm-actions crm-receipt-actions');
    const triage={cadastro_id:id,triagem:true,nome:item.nome};
    if(item.tipo==='acolhimento'){
     actions.append(button('Classificar e atribuir',()=>openEdit('case',triage),'primary'),
      button('Registrar apoio e concluir',()=>openEdit('case',{...triage,concluir:true})));
    }else{
     actions.append(button(item.etapa==='novo'?'Enviar para análise':'Registrar andamento',
      ()=>openEdit('general',{...triage,acao:item.etapa==='novo'?'analisar':'acompanhar'}),'primary'),
      button('Registrar desfecho e concluir',()=>openEdit('general',{...triage,acao:'concluir'})));
    }
    content.prepend(actions);
   }
  }catch(error){if(gen===generations.detail)feedback.textContent=error.message;}
 }
 function caseHistory(data,row){
 const history=el('section',undefined,'crm-box'),events=el('ol',undefined,'crm-timeline');
 history.append(el('h3','Histórico do acompanhamento'),events);
 const appendHistory=items=>{
  for(const item of items){
   const line=el('li');
   line.append(el('strong',clock(item.criado_em)+(item.autor?' · '+item.autor:'')),el('p',item.texto||item.tipo));
   events.append(line);
  }
 };
 appendHistory(data.historico);
 if(!data.historico.length)history.append(el('p','As próximas alterações da equipe aparecerão aqui.'));
 if(data.historico_mais){
  let page=1;
  const status=el('p');
  status.setAttribute('role','status');
  const more=button('Mostrar registros anteriores',async()=>{
   more.disabled=true;
   try{
    const older=await api('/casos/'+encodeURIComponent(row.id)+'/historico?pagina='+(page+1));
    page++;
    appendHistory(older.items);
    more.hidden=!older.mais;
    status.textContent='';
   }catch(error){status.textContent=error.message;}
   finally{more.disabled=false;}
  });
  history.append(more,status);
 }
 return history;
 }
 function appendVolunteerReview(content,row,volunteer,actionable=true){
  const entry=el('dl',undefined,'crm-detail-grid');
  meta(entry,'Avaliação da candidatura',volunteerStates[volunteer?.etapa]||(row.etapa==='concluido'?'Encerrada anteriormente':'Aguardando avaliação'));
  if(volunteer?.area_atuacao)meta(entry,'Área de atuação',volunteer.area_atuacao);
  if(volunteer?.conversa_data){
   meta(entry,'Conversa inicial',date(volunteer.conversa_data));
   meta(entry,'Disponibilidade combinada',volunteer.disponibilidade);
   meta(entry,'Primeira atividade',volunteer.primeira_atividade);
  }
  content.prepend(entry);
  if(!actionable||['concluido','arquivado'].includes(row.etapa))return;
  const actions=el('div',undefined,'crm-actions crm-receipt-actions');
  if(row.etapa==='novo')actions.append(button('Colocar em avaliação',()=>openEdit('volunteer',{...row,decisao:'em_avaliacao'})));
  const registration=button(volunteer?.conversa_data?'Editar conversa inicial':'Registrar conversa inicial',
   ()=>openEdit('volunteer',{...row,decisao:'em_avaliacao',conversa:true,volunteer}),volunteer?.conversa_data?'secondary':'primary');
  const approval=button('Aprovar voluntário',()=>openEdit('volunteer',{...row,decisao:'aprovado',volunteer}),'primary');
  approval.disabled=!Boolean(volunteer?.conversa_data&&volunteer.area_atuacao&&volunteer.disponibilidade&&volunteer.primeira_atividade);
  actions.append(registration,approval,button('Não aprovar candidatura',()=>openEdit('volunteer',{...row,decisao:'nao_aprovado'})));
  if(approval.disabled)entry.after(el('p','Registre a conversa inicial para liberar a aprovação.'));
  content.prepend(actions);
 }
 function renderGeneralCase(content,data){
  const row=data.item;
  if(data.cadastro.tipo==='voluntariado'){
   content.append(originalForm(data.cadastro));
   if(data.cadastro.notas)content.append(el('h3','Anotações anteriores'),el('p',data.cadastro.notas));
   appendVolunteerReview(content,row,data.voluntario);
   content.append(caseHistory(data,row));
   return;
  }
  const actions=el('div',undefined,'crm-actions crm-receipt-actions');
  if(!['concluido','arquivado'].includes(row.etapa)){
   actions.append(button('Registrar andamento',()=>openEdit('general',{...row,acao:'acompanhar'}),'primary'),
    button('Registrar desfecho e concluir',()=>openEdit('general',{...row,acao:'concluir'})));
   content.append(actions);
  }
  const info=el('dl',undefined,'crm-detail-grid');
  meta(info,'Situação',stages[row.etapa]||row.etapa);
  meta(info,'Responsável no Instituto',row.profissional_nome||'A definir');
  meta(info,'Destino',row.destino_formulario||'A definir');
  content.append(info,originalForm(data.cadastro),replyBox(data.cadastro,['concluido','arquivado'].includes(row.etapa)?'concluido':'informacoes'));
  if(data.cadastro.notas)content.append(el('h3','Anotações anteriores'),el('p',data.cadastro.notas));
  content.append(caseHistory(data,row));
 }
 async function showDetail(id){detailID=id;const gen=++generations.detail;$('#crm-detail-status').textContent='Consultando ficha completa…';$('#crm-detail-content').replaceChildren();showMessage(null);if(!detail.open)detail.showModal();try{const data=await api('/casos/'+encodeURIComponent(id));if(gen!==generations.detail||detailID!==id)return;detailData=data;showMessage(data.cadastro);const row=data.item;ingest('cadastros',data.cadastro?[data.cadastro]:[]);if(data.pessoa)ingest('pessoas',[data.pessoa]);$('#crm-detail-title').textContent=caseName(row);$('#crm-detail-status').textContent='';const content=$('#crm-detail-content');if(row.formulario_geral){renderGeneralCase(content,data);return;}const status=el('div',undefined,'crm-actions');status.append(badge(stages[row.etapa]||row.etapa),badge(priorities[row.prioridade]||'Prioridade a definir'));const info=el('dl',undefined,'crm-detail-grid');meta(info,'Tipo de apoio',row.servico_nome||'Ainda não classificado');meta(info,'Pessoa conciliada',row.pessoa_nome||'Identidade ainda não conciliada');meta(info,'Contato do pedido',data.cadastro?.contato);meta(info,'Protocolo',data.cadastro?.id);meta(info,'Responsável no Instituto',row.profissional_nome||'A definir');meta(info,'Prioridade',priorities[row.prioridade]);meta(info,'Próximo passo',row.proxima_acao);if(row.notas)meta(info,'Observações internas',row.notas);content.append(status,info);
 if(data.cadastro)content.append(originalForm(data.cadastro),replyBox(data.cadastro,row.etapa==='concluido'?'concluido':row.etapa==='encaminhado'?'encaminhado':'informacoes'));
 if(data.cadastro?.notas)content.append(el('h3','Anotações internas do formulário'),el('p',data.cadastro.notas));
 for(const staff of data.sugestoes.profissionais)ingest('profissionais',[{...staff,servicos_ids:[...new Set([...(store.profissionais.get(staff.id)?.servicos_ids||[]),row.servico_id])]}]);
 for(const unit of data.sugestoes.unidades)ingest('unidades',[{...unit,servicos_ids:[...new Set([...(store.unidades.get(unit.id)?.servicos_ids||[]),row.servico_id])]}]);
 const actions=el('div',undefined,'crm-actions crm-receipt-actions');
 const isOpen=!['concluido','arquivado'].includes(row.etapa);
 const activeReferral=data.encaminhamentos.find(item=>['aguardando','aceito'].includes(item.status));
 if(isOpen){
  if(row.servico_id)actions.append(activeReferral
   ?button('Registrar retorno do destino',()=>openEdit('referral',activeReferral,row),'primary')
   :button('Registrar encaminhamento',()=>openEdit('referral',{},row),'primary'));
  if(data.pode_concluir)actions.append(button('Concluir pedido',event=>concludeCase(row,event.currentTarget),'primary'));
  else if(row.servico_id)actions.append(button('Registrar apoio e concluir',()=>openEdit('complete',row),'primary'));
  actions.append(button('Mudar etapa',()=>openEdit('stage',row)),button('Registrar andamento',()=>openEdit('case',row)),
   button('Encerrar sem apoio',()=>openEdit('end',row)));
 }else actions.append(button('Reabrir acompanhamento',()=>openEdit('reopen',row)));
 content.prepend(actions);
 if(!row.servico_id&&isOpen)content.append(el('p','Selecione o tipo de apoio em Registrar andamento.','crm-help'));
 const appendSection=(title,rows,render,none,target=content)=>{const section=el('section',undefined,'crm-box');section.append(el('h3',title));if(!rows?.length)section.append(el('p',none));else for(const item of rows)section.append(render(item));if(rows?.length>=100)section.append(el('p','Exibindo os 100 registros mais recentes.','crm-help'));target.append(section);};
 appendSection('Encaminhamentos deste pedido',data.encaminhamentos,item=>referralCard(item,row),
  'Ainda não há encaminhamentos para este pedido.');
 content.append(caseHistory(data,row));
 const extras=el('details',undefined,'crm-box crm-case-tools');
 extras.append(el('summary','Realizações, tarefas e agenda'));
 if(isOpen&&row.servico_id){
  const more=el('div',undefined,'crm-actions');
  more.append(button('Registrar apoio parcial',()=>openEdit('fulfillment',{},row)),
   button('Adicionar tarefa',()=>openEdit('task',{},row)));
  extras.append(more);
 }

 content.append(extras);
 appendSection('Realizações e entregas',data.realizacoes,item=>{const card=el('article',undefined,'crm-card');card.append(el('h4',item.servico_nome||nameOf('servicos',item.servico_id)),badge(item.status==='realizado'?'Realizado':'Cancelado'),el('p',date(item.data_ocorrencia)+' · quantidade '+item.quantidade+' '+(unitNames[item.unidade_medida||store.servicos.get(item.servico_id)?.unidade_medida]||'unidade(s)')));if(item.notas)card.append(el('p',item.notas));card.append(button('Corrigir ou cancelar realização',()=>openEdit('fulfillment',item,row)));return card;},'Nenhuma realização registrada no CRM. Confirme o apoio somente depois de acontecer.',extras);
 appendSection('Tarefas e próximos passos',data.tarefas,item=>{const card=el('article',undefined,'crm-card');card.append(el('h4',item.titulo),badge(taskStates[item.situacao]||item.situacao),el('p','Prazo: '+date(item.prazo)+' · '+(item.responsavel_nome||nameOf('profissionais',item.responsavel_id))));card.append(button('Atualizar tarefa',()=>openEdit('task',item,row)));return card;},'Nenhuma tarefa registrada. Defina um próximo passo com prazo para manter o pedido acompanhado.',extras);
 appendSection('Atividades da agenda vinculadas',data.agenda,item=>{const card=el('article',undefined,'crm-card');card.append(el('h4',item.tipo),el('p',clock(item.data_hora)+' · '+(item.situacao==='realizado'?'Realizada':item.situacao)));return card;},'Nenhuma atividade vinculada na agenda.',extras);
 }catch(error){if(gen===generations.detail)$('#crm-detail-status').textContent=error.message;}}
 async function concludeCase(row,control){
  if(!window.confirm('Concluir este pedido com o apoio que já está registrado na ficha?'))return;
  control.disabled=true;
  try{
   await api('/casos/concluir',{id:row.id,atualizado_em:row.atualizado_em});
   switchQueue('concluidos');
   if(current!=='cases')switchTab('cases');
   await refresh();
   await showDetail(row.id);
   notify('Pedido movido para Concluídos.','success');
  }catch(error){
   $('#crm-detail-status').textContent=error.message;
  }finally{control.disabled=false;}
 }
 function contactFields(person={}){const contacts=person.contatos||[],block=el('div',undefined,'crm-full crm-contact-editor');block.append(field('nome','Nome da pessoa','text',person.nome||'',{required:true,minLength:2,maxLength:120}),check('ativo','Identidade ativa para novos vínculos',person.id?person.ativo:true));const rows=el('div',undefined,'crm-contact-rows');const add=(contact={})=>{const line=el('div',undefined,'crm-contact-row'),type=field('contact_type','Tipo','select',contact.tipo||'telefone',{items:[['telefone','Telefone'],['email','E-mail']]}),value=field('contact_value','Contato','text',contact.valor||'',{required:true,maxLength:150});line.append(type,value,button('Remover contato',()=>line.remove()));rows.append(line);};for(const item of contacts)add(item);block.append(rows,button('Adicionar telefone ou e-mail',()=>add()));return block;}
 function availabilityFields(row={}){const section=el('section',undefined,'crm-full crm-section-field'),rows=el('div',undefined,'crm-availability');section.append(el('h3','Disponibilidade semanal informada'),el('p','Informe faixas de horário e capacidade de referência. A equipe precisa confirmar cada agendamento.'));const add=(slot={})=>{const line=el('div',undefined,'crm-availability-row');line.append(field('slot_day','Dia','select',slot.dia_semana??1,{items:days.map((label,i)=>[String(i),label])}),field('slot_start','Início','time',minuteTime(slot.inicio_minuto??480),{required:true}),field('slot_end','Fim','time',slot.fim_minuto===1440?'23:59':minuteTime(slot.fim_minuto??720),{required:true}),field('slot_capacity','Capacidade informada','number',slot.capacidade||1,{required:true,min:1,max:100,step:1}),check('slot_active','Faixa ativa',slot.ativo===undefined?true:slot.ativo),check('slot_midnight','Fim à meia-noite (24h)',slot.fim_minuto===1440),button('Remover horário',()=>line.remove()));const midnight=line.querySelector('[name=slot_midnight]'),end=line.querySelector('[name=slot_end]');const setEnd=()=>{end.disabled=midnight.checked;};midnight.addEventListener('change',setEnd);setEnd();rows.append(line);};for(const item of row.disponibilidades||[])add(item);section.append(rows,button('Adicionar horário',()=>add()));return section;}
 function appendCompletionFields(getType,select){
  fields.append(field('apoio_data','Data em que o apoio aconteceu','date',today(),{required:true,max:today()}),
   field('apoio_quantidade','Quantidade entregue ou realizada','number',1,{required:true,min:1,max:100000,step:1}),
   field('apoio_nota','Como foi o apoio?','textarea','',{required:true,minLength:3,maxLength:600,full:true}));
  const adjust=()=>{
   const quantity=form.elements.apoio_quantidade;
   quantity.readOnly=getType()==='atendimento';
   if(quantity.readOnly)quantity.value=1;
  };
  select?.addEventListener('change',adjust);
  adjust();
 }
 function completionPayload(v){return {data_ocorrencia:v.apoio_data,quantidade:Number(v.apoio_quantidade),notas:v.apoio_nota};}
 async function openEdit(type,row={},caseRow=null){if(!['unit','professional'].includes(type))pendingReferral=null;
 if(saving)return;
 if(type==='case'&&!base.servicos){
  try{ingestBase(await api('/base'));}catch(error){notify(error.message,'error');return;}
 }
 returnFocus=document.activeElement;activeEdit={type,row:{...row},caseRow:caseRow||null};form.reset();fields.replaceChildren();$('#crm-editor-feedback').textContent='';$('#crm-editor-feedback').dataset.state='';$('#crm-editor-save').disabled=false;$('#crm-editor-save').textContent='Salvar';const titles={case:'pedido de apoio',volunteer:'candidatura',general:'formulário',person:'pessoa',link:'vínculo de identidade',professional:'profissional',unit:'local de apoio',service:'tipo de apoio',referral:'encaminhamento',complete:'realização',fulfillment:'realização',task:'tarefa',end:'acompanhamento',reopen:'acompanhamento'};$('#crm-editor-title').textContent=(row.id?'Atualizar ':'Cadastrar ')+titles[type];const help={case:'Digite o nome de quem pediu apoio ou escolha um cadastro de origem, se já existir.',person:'Uma identidade por pessoa, com contatos separados. Não cadastre laudos, diagnósticos ou documentos pessoais.',link:'Concilie um cadastro recebido com uma identidade somente após conferir quem é a pessoa. Nenhuma correspondência por nome ou telefone é automática.',professional:'Áreas de atuação e horários informados ajudam a encontrar quem pode apoiar. Este cadastro não concede login nem envia convite.',unit:'Informe um destino real da rede, os contatos confirmados e os tipos de apoio oferecidos. O sistema registra o encaminhamento; não envia mensagens externas.',service:'Escolha a categoria e a unidade usada para registrar entregas, atendimentos ou atividades.',referral:'Escolha um destino que ofereça o apoio necessário. Encaminhar não é confirmar atendimento. Registre o retorno recebido da rede.',fulfillment:'Confirme somente o apoio que já aconteceu. Para corrigir uma ocorrência, altere o mesmo registro. Cancelamento exige justificativa e recalcula os indicadores.',task:'Registre uma ação concreta, uma data combinada e, quando possível, quem ficou responsável.'};$('#crm-editor-help').textContent=help[type];
 if(type==='person'){fields.append(contactFields(row));if(!row.id)fields.append(check('criar_cadastro','Criar também cadastro interno para registrar pedidos de apoio',true));}
 if(type==='service'){fields.append(field('nome','Nome do tipo de apoio','text',row.nome||'',{required:true,minLength:2,maxLength:120}),field('tipo','O que será registrado','select',row.tipo||'outro',{items:[['cesta','Entrega de cesta básica'],['atendimento','Atendimento ou atividade'],['outro','Outro apoio']]}),field('unidade_medida','Unidade de medida','select',row.unidade_medida||(row.tipo==='cesta'?'cesta':row.tipo==='atendimento'?'atendimento':'item'),{items:[['cesta','Cesta'],['peca','Peça de roupa'],['item','Item ou utensílio'],['atendimento','Atendimento'],['atividade','Atividade']]}),check('ativo','Tipo de apoio ativo para novos pedidos',row.id?row.ativo:true));const updateUnits=()=>{const tipo=form.elements.tipo.value,currentUnit=form.elements.unidade_medida.value,allowed=tipo==='cesta'?[['cesta','Cesta']]:tipo==='atendimento'?[['atendimento','Atendimento']]:[['peca','Peça de roupa'],['item','Item ou utensílio'],['atividade','Atividade']];form.elements.unidade_medida.replaceChildren(...allowed.map(([value,label])=>new Option(label,value)));form.elements.unidade_medida.value=allowed.some(([value])=>value===currentUnit)?currentUnit:allowed[0][0];};form.elements.tipo.addEventListener('change',updateUnits);updateUnits();}
 if(type==='unit'){fields.append(field('nome','Nome do local ou organização','text',row.nome||'',{required:true,minLength:2,maxLength:120}),field('tipo','Tipo de destino','select',row.tipo||'parceiro',{items:[['interno','Local do Instituto'],['parceiro','Parceiro da rede']]}),field('email','E-mail de contato','email',row.email||'',{maxLength:150}),field('telefone','Telefone de contato','tel',row.telefone||'',{maxLength:25}),field('endereco','Endereço confirmado','text',row.endereco||'',{maxLength:300,full:true}),field('instrucoes','Como acessar ou solicitar o apoio','textarea',row.instrucoes||'',{maxLength:600,full:true}),field('verificado_em','Contato conferido em (parceiros só recebem encaminhamento depois de conferidos)','date',row.verificado_em||'',{full:true}),check('ativo','Local ativo para receber novos encaminhamentos',row.id?row.ativo:true),serviceChoices(row.servicos_ids||[]));}
 if(type==='professional'){fields.append(field('nome','Nome do profissional','text',row.nome||'',{required:true,minLength:2,maxLength:120}),field('funcao','Função ou área de atuação','text',row.funcao||'',{required:true,minLength:2,maxLength:120}),field('email','E-mail de contato','email',row.email||'',{maxLength:150}),check('ativo','Profissional ativo para novos vínculos',row.id?row.ativo:true),field('disponibilidade','Observação de disponibilidade (opcional)','textarea',row.disponibilidade||'',{maxLength:600,full:true}),serviceChoices(row.servicos_ids||[]),availabilityFields(row));}
 if(type==='link'){fields.append(lookup('cadastro_id','Cadastro recebido','cadastros',row.cadastro_id||'',{required:true}),lookup('pessoa_id','Identidade revisada','pessoas',row.pessoa_id||'',{required:true}),check('confirmar_revisao','Conferi os dados. Se houver vínculo anterior, autorizo sua correção para a pessoa selecionada.',false));}
 if(type==='case'){
 const serviceField=lookup('servico_id','Tipo de apoio necessário','servicos',row.servico_id||'',{
  required:true,blank:'Selecione o tipo de apoio',filter:item=>item.ativo||item.id===row.servico_id,search:false
 });
 const supportSelect=serviceField.querySelector('select');
 if(row.triagem){
  $('#crm-editor-title').textContent=row.concluir?'Registrar apoio e concluir':'Classificar e atribuir';
  $('#crm-editor-help').textContent='Escolha o tipo de apoio e quem vai cuidar do pedido. Sem responsável, o pedido aparece na fila Sem responsável.';
  $('#crm-editor-save').textContent=row.concluir?'Confirmar e concluir':'Salvar classificação';
  fields.append(el('p',row.nome,'crm-full'));
 }
 const responsibleField=lookup('profissional_id','Responsável pelo pedido (opcional)','profissionais',row.profissional_id||'',{
  areas:base.areas_responsaveis,dependsOn:supportSelect,search:false,blank:'Selecione uma área, equipe ou profissional',
  filter:item=>(item.ativo&&(!supportSelect.value||item.servicos_ids?.includes(supportSelect.value)))||
   (item.id===row.profissional_id&&supportSelect.value===row.servico_id)
 });
 if(row.id){
  const personName=row.pessoa_nome||row.cadastro_nome||store.cadastros.get(row.cadastro_id)?.nome;
  if(personName)fields.append(el('p',personName,'crm-full'));
 }else if(!row.triagem){
  const sourceField=lookup('cadastro_id','Cadastro de origem (opcional)','cadastros',row.cadastro_id||'',{
   full:true,blank:'Cadastrar pelo nome'
  });
  const sourceSelect=sourceField.querySelector('select');
  const directFields=[
   field('nova_pessoa_nome','Nome da pessoa','text','',{required:true,minLength:2,maxLength:120,full:true}),
   field('novo_email','E-mail (opcional)','email','',{maxLength:150}),
   field('novo_telefone','Telefone (opcional)','tel','',{maxLength:25})
  ];
  const toggleDirectFields=()=>{
   const fromCadastro=!!sourceSelect.value;
   for(const label of directFields){
    label.hidden=fromCadastro;
    label.querySelector('input').disabled=fromCadastro;
   }
  };
  fields.append(sourceField,...directFields);
  sourceSelect.addEventListener('change',toggleDirectFields);
  toggleDirectFields();
 }
 if(row.id&&row.servico_id){
  const typeOptions=el('details',undefined,'crm-full crm-case-tools');
  typeOptions.append(el('summary','Corrigir tipo de apoio'),serviceField);
  fields.append(responsibleField,typeOptions);
 }else fields.append(serviceField,responsibleField);
 if(!row.concluir)fields.append(el('p','Um integrante com acesso liberado verá este pedido em Meus pedidos. Se escolher uma área, defina a pessoa depois.','crm-help crm-full'));
 if(row.concluir)appendCompletionFields(()=>store.servicos.get(form.elements.servico_id.value)?.tipo,form.elements.servico_id);
 if(!row.triagem){
  fields.append(field('proxima_acao','Próximo passo (opcional)','text',row.proxima_acao||'',{maxLength:300,full:true}),
   field('notas','Anotações da equipe (opcional)','textarea',row.notas||'',{maxLength:600,full:true}));
 }
 }
 if(type==='volunteer'){
  const decision=row.decisao;
  const label=row.conversa?'Registrar conversa inicial':{aprovado:'Aprovar voluntário',nao_aprovado:'Não aprovar candidatura',em_avaliacao:'Colocar em avaliação'}[decision];
  $('#crm-editor-title').textContent=label;
  $('#crm-editor-save').textContent=row.conversa?'Salvar conversa':label;
  $('#crm-editor-help').textContent=row.conversa?'Registre o combinado com a pessoa.':
   decision==='aprovado'?'Confira a conversa registrada antes de confirmar a entrada da pessoa na equipe.':
   decision==='nao_aprovado'?'Registre o motivo da decisão para consulta interna.':'Registre o que precisa ser conferido na candidatura.';
  const volunteer=row.volunteer||{};
  if(row.conversa){
   const area=field('area_atuacao','Área combinada','text',volunteer.area_atuacao||'',{required:true,minLength:2,maxLength:100,full:true,placeholder:'Ex.: Ações sociais e entregas'});
   const suggestions=el('datalist');
   suggestions.id='crm-volunteer-areas';
   for(const [key,label] of Object.entries(intakeOptions.areas)){
    if(key!=='outra_area')suggestions.append(new Option(label,label));
   }
   area.querySelector('input').setAttribute('list',suggestions.id);
   area.append(suggestions);
   fields.append(field('conversa_data','Data da conversa','date',volunteer.conversa_data||today(),{required:true,max:today()}),area,
    field('disponibilidade','Disponibilidade combinada','text',volunteer.disponibilidade||'',{required:true,minLength:3,maxLength:300,full:true,placeholder:'Ex.: sábados pela manhã, duas vezes por mês'}),
    field('primeira_atividade','Primeira atividade combinada','text',volunteer.primeira_atividade||'',{required:true,minLength:3,maxLength:300,full:true,placeholder:'Ex.: ajudar na organização da próxima entrega'}));
  }else if(decision==='aprovado'){
   const info=el('dl',undefined,'crm-detail-grid crm-full');
   meta(info,'Área combinada',volunteer.area_atuacao);
   meta(info,'Disponibilidade combinada',volunteer.disponibilidade);
   meta(info,'Primeira atividade',volunteer.primeira_atividade);
   fields.append(info);
  }
  fields.append(field('registro',decision==='nao_aprovado'?'Motivo da decisão':'Observação (opcional)',
   'textarea','',{required:decision==='nao_aprovado',minLength:3,maxLength:600,full:true}));
 }
 if(type==='general'){
  const close=row.acao==='concluir';
  const actionLabel=close?'Registrar desfecho e concluir':row.acao==='analisar'?'Enviar para análise':'Registrar andamento';
  $('#crm-editor-title').textContent=actionLabel;
  $('#crm-editor-save').textContent=close?'Confirmar e concluir':actionLabel;
  $('#crm-editor-help').textContent=close?'Registre a resposta ou o resultado deste contato.':'Indique quem vai acompanhar, para onde vai o formulário ou o que já foi feito.';
  if(row.nome)fields.append(el('p',row.nome,'crm-full'));
  if(!close)fields.append(
   lookup('profissional_id','Responsável (opcional)','profissionais',row.profissional_id||'',{
    search:false,filter:staff=>staff.ativo||staff.id===row.profissional_id,
   }),
   field('destino','Área ou destino (opcional)','text',row.destino_formulario||'',{maxLength:160})
  );
  fields.append(field('registro',close?'Qual foi o desfecho?':row.acao==='analisar'?'Anotação inicial (opcional)':'O que foi feito?',
   'textarea','',{required:row.acao!=='analisar',minLength:3,maxLength:600,full:true}));
 }
 if(type==='end'){
  $('#crm-editor-title').textContent='Encerrar acompanhamento sem apoio';
  $('#crm-editor-save').textContent='Confirmar encerramento';
  $('#crm-editor-help').textContent='Use quando o apoio não vai acontecer. O motivo fica no histórico e o pedido sai de Análise e pendências. Não conta como atendimento realizado.';
  fields.append(field('motivo','Por que o acompanhamento será encerrado?','select','',{required:true,full:true,items:[['','Selecione o motivo'],['sem_retorno','Sem retorno da pessoa'],['desistiu','A pessoa desistiu do pedido'],['fora_perfil','Fora do perfil atendido pelo Instituto'],['outra_instituicao','Atendido por outra instituição'],['duplicado','Pedido duplicado'],['outro','Outro motivo']]}),
   field('registro','Observação (obrigatória se escolher "Outro motivo")','textarea','',{maxLength:600,full:true}));
  const reason=form.elements.motivo,note=form.elements.registro;
  reason.addEventListener('change',()=>{note.required=reason.value==='outro';note.minLength=reason.value==='outro'?3:0;});
 }
 if(type==='stage'){
  $('#crm-editor-title').textContent='Mudar etapa do pedido';
  $('#crm-editor-save').textContent='Salvar etapa';
  $('#crm-editor-help').textContent='Encaminhado, Concluído e Cancelado têm botões próprios na ficha. O motivo fica no histórico.';
  const options=[['','Selecione a etapa'],...Object.entries(manualStages).filter(([value])=>value!==row.etapa&&!(row.etapa==='recebido'&&value==='em_analise'))];
  fields.append(el('p','Etapa atual: '+(stages[row.etapa]||row.etapa),'crm-full'),
   field('etapa','Nova etapa','select','',{required:true,full:true,items:options}),
   field('registro','Motivo da mudança','textarea','',{required:true,minLength:3,maxLength:600,full:true}));
 }
 if(type==='reopen'){
  $('#crm-editor-title').textContent='Reabrir acompanhamento';
  $('#crm-editor-save').textContent='Reabrir';
  $('#crm-editor-help').textContent='O pedido volta para Análise e pendências. Os apoios já registrados continuam no histórico e nos resultados.';
  fields.append(field('registro','Por que o acompanhamento está sendo reaberto?','textarea','',{required:true,minLength:3,maxLength:600,full:true}));
 }
 if(type==='complete'){
  $('#crm-editor-title').textContent='Registrar apoio e concluir';
  $('#crm-editor-save').textContent='Confirmar e concluir';
  $('#crm-editor-help').textContent='Registre o que foi feito. O pedido será movido para Concluídos.';
  appendCompletionFields(()=>store.servicos.get(row.servico_id)?.tipo);
 }
 if(type==='referral'){
  const serviceID=caseRow.servico_id;
  if(row.unidade_id&&row.unidade_nome)ingest('unidades',[{id:row.unidade_id,nome:row.unidade_nome}]);
  if(row.profissional_id&&row.profissional_nome&&!store.profissionais.has(row.profissional_id))
   ingest('profissionais',[{id:row.profissional_id,nome:row.profissional_nome,funcao:'Destinatário registrado'}]);
  const unit=lookup('unidade_id','Local ou parceiro de destino','unidades',row.unidade_id||'',{
   required:true,disabled:!!row.id,full:true,blank:'Selecione o destino',
   filter:option=>(option.ativo&&option.servicos_ids?.includes(serviceID))||option.id===row.unidade_id,
  });
  fields.append(unit,
   lookup('profissional_id','Destinatário no local (opcional)','profissionais',row.profissional_id||'',{
    filter:option=>(option.ativo&&option.servicos_ids?.includes(serviceID))||option.id===row.profissional_id,
   }),
   field('status','Situação do encaminhamento','select',row.status||'aguardando',{
    items:Object.entries(referralStates).filter(([value])=>!['concluido','arquivado'].includes(caseRow.etapa)||value===row.status||!['aguardando','aceito'].includes(value)),
   }),
   field('canal_envio','Como foi encaminhado?','select',row.canal_envio||'',{
    required:!row.id,items:[['',row.id?'Sem registro':'Selecione o canal'],...Object.entries(referralChannels)],
   }),
   field('data_envio','Data do envio','date',row.data_envio||(!row.id?today():''),{required:!row.id,max:today()}),
   field('retorno_previsto','Previsão de retorno (opcional)','date',row.retorno_previsto||''),
   field('notas','O que foi combinado ou qual retorno chegou?','textarea',row.notas||'',{maxLength:600,full:true})
  );
  if(!row.id){
   const activeFor=kind=>[...store[kind].values()].filter(item=>item.ativo&&item.servicos_ids?.includes(serviceID)).length;
   const units=activeFor('unidades'),people=activeFor('profissionais'),serviceName=store.servicos.get(serviceID)?.nome||'este apoio';
   if(!units){
    const help=el('div',undefined,'crm-referral-empty crm-full');
    help.append(el('strong','Ainda não há destino cadastrado para '+serviceName+'.'),
     el('p','A lista mostra só os locais e pessoas marcados para este tipo de apoio. Cadastre quem vai receber o pedido; depois de salvar, este encaminhamento abre de novo com a opção na lista.'));
    const actions=el('div',undefined,'crm-actions');
    actions.append(button('Cadastrar destino para '+serviceName,()=>{pendingReferral=caseRow;openEdit('unit',{servicos_ids:[serviceID]});},'primary'));
    if(!people)actions.append(button('Cadastrar profissional',()=>{pendingReferral=caseRow;openEdit('professional',{servicos_ids:[serviceID]});}));
    help.append(actions);fields.prepend(help);
   }
  }
  $('#crm-editor-title').textContent=row.id?'Atualizar encaminhamento':'Registrar encaminhamento';
  $('#crm-editor-help').textContent='Registre o repasse ou a resposta que chegou. A conclusão do pedido é uma etapa separada.';
  const sent=form.elements.data_envio,expected=form.elements.retorno_previsto;
  const setEarliestReturn=()=>{expected.min=sent.value;};
  sent.addEventListener('input',setEarliestReturn);setEarliestReturn();
  if(!row.id&&unit.querySelector('select').options.length===1)
   fields.append(el('p','Selecione um destino cadastrado para este tipo de apoio. Para adicionar um local ou parceiro, abra Equipe e rede.','crm-help crm-full'));
 }
 if(type==='task'){const item=caseRow||{};fields.append(field('titulo','O que precisa ser feito','text',row.titulo||'',{required:true,minLength:2,maxLength:200,full:true}),lookup('responsavel_id','Responsável pela tarefa','profissionais',row.responsavel_id||(!item.responsavel_coletivo&&item.profissional_id)||'',{filter:staff=>staff.ativo||staff.id===row.responsavel_id}),field('prazo','Prazo combinado','date',row.prazo||today(),{required:true}),field('situacao','Situação da tarefa','select',row.situacao||'aberta',{items:Object.entries(taskStates)}));}
 if(type==='fulfillment'){const item=caseRow||{},serviceID=row.servico_id||item.servico_id,service=store.servicos.get(serviceID);fields.append(lookup('servico_id','Apoio efetivamente realizado','servicos',serviceID||'',{required:true,filter:service=>service.ativo||service.id===row.servico_id}),field('data_ocorrencia','Data da realização ou entrega','date',row.data_ocorrencia||today(),{required:true,max:today()}),field('quantidade','Quantidade efetivamente entregue ou realizada','number',row.quantidade||1,{required:true,min:1,max:100000,step:1}),field('status','Situação do registro','select',row.status||'realizado',{items:[['realizado','Realizado'],['cancelado','Cancelar esta ocorrência']]}),lookup('profissional_id','Profissional que realizou (opcional)','profissionais',row.id?row.profissional_id||'':(!item.responsavel_coletivo&&item.profissional_id)||'',{filter:staff=>staff.ativo||staff.id===row.profissional_id}),lookup('unidade_id','Local onde o apoio ocorreu (opcional)','unidades',row.unidade_id||'',{filter:unit=>unit.ativo||unit.id===row.unidade_id}),field('notas','Observações ou justificativa de cancelamento','textarea',row.notas||'',{maxLength:600,full:true}));const agendas=(detailData?.item?.id===item.id?detailData.agenda:[])||[],choices=[['','Ocorrência nova, sem vínculo com agenda'],...agendas.filter(agenda=>agenda.situacao==='realizado').map(agenda=>[agenda.id,agenda.tipo+' · '+clock(agenda.data_hora)])];if(row.agenda_id&&!choices.some(([id])=>id===row.agenda_id))choices.push([row.agenda_id,'Atividade da agenda já vinculada']);fields.append(field('agenda_id','É a mesma ocorrência registrada na agenda?','select',row.agenda_id||'',{items:choices,disabled:!!row.id,full:true,hint:'Vincule somente quando for exatamente a mesma ocorrência. O vínculo evita contar a atividade duas vezes.'}));const quantityRule=()=>{const selected=store.servicos.get(form.elements.servico_id.value),single=selected?.tipo==='atendimento';form.elements.quantidade.readOnly=single;if(single)form.elements.quantidade.value=1;const label=form.elements.quantidade.closest('label');let unit=label.querySelector('small');if(!unit){unit=el('small');label.append(unit);}unit.textContent='Unidade: '+(unitNames[selected?.unidade_medida]||'conforme o tipo de apoio')+'. Uma ocorrência é contada uma vez, independentemente da quantidade de itens.';};form.elements.servico_id.addEventListener('change',quantityRule);quantityRule();const cancelRule=()=>{form.elements.notas.required=form.elements.status.value==='cancelado';};form.elements.status.addEventListener('change',cancelRule);cancelRule();}
 if(!editor.open)editor.showModal();fields.querySelector('input:not([type=checkbox]),select,textarea')?.focus();}
 let pendingReferral=null;
 function closeEditor(){if(saving)return;editor.close();activeEdit=null;returnFocus?.focus();}
 function collectEdit(){const {type,row,caseRow}=activeEdit,v=Object.fromEntries(new FormData(form)),id=row.id;const payload=id?{id}:{};
 if(type==='person'){Object.assign(payload,{nome:v.nome,ativo:form.elements.ativo.checked,contatos:[...fields.querySelectorAll('.crm-contact-row')].map(line=>({tipo:line.querySelector('[name=contact_type]').value,valor:line.querySelector('[name=contact_value]').value}))});if(!id)payload.criar_cadastro=!!form.elements.criar_cadastro?.checked;return ['/pessoas',payload];}
 if(type==='service'){Object.assign(payload,{nome:v.nome,tipo:v.tipo,unidade_medida:v.unidade_medida,ativo:form.elements.ativo.checked});return ['/servicos',payload];}
 if(type==='unit'){Object.assign(payload,{nome:v.nome,tipo:v.tipo,email:v.email||'',telefone:v.telefone||'',endereco:v.endereco||'',instrucoes:v.instrucoes||'',verificado_em:v.verificado_em||'',ativo:form.elements.ativo.checked,servicos_ids:chosenServiceIDs()});return ['/unidades',payload];}
 if(type==='professional'){const slots=[...fields.querySelectorAll('.crm-availability-row')].map(line=>({dia_semana:Number(line.querySelector('[name=slot_day]').value),inicio_minuto:timeMinute(line.querySelector('[name=slot_start]').value),fim_minuto:line.querySelector('[name=slot_midnight]').checked?1440:timeMinute(line.querySelector('[name=slot_end]').value),capacidade:Number(line.querySelector('[name=slot_capacity]').value),ativo:line.querySelector('[name=slot_active]').checked}));if(slots.some(slot=>!Number.isInteger(slot.inicio_minuto)||!Number.isInteger(slot.fim_minuto)||slot.fim_minuto<=slot.inicio_minuto))throw Error('Confira os horários: o fim de cada faixa precisa ser depois do início.');Object.assign(payload,{nome:v.nome,funcao:v.funcao,email:v.email||'',disponibilidade:v.disponibilidade||'',ativo:form.elements.ativo.checked,servicos_ids:chosenServiceIDs(),disponibilidades:slots});return ['/profissionais',payload];}
 if(type==='link')return ['/vinculos',{cadastro_id:v.cadastro_id,pessoa_id:v.pessoa_id,confirmar_revisao:form.elements.confirmar_revisao.checked}];
 if(type==='case'){
  const cadastroID=id||row.triagem?row.cadastro_id:v.cadastro_id;
  if(row.triagem)payload.iniciar_triagem=true;
  Object.assign(payload,{
   cadastro_id:cadastroID||'',servico_id:v.servico_id,profissional_id:v.profissional_id||'',
   projeto_id:row.projeto_id||'',projeto_publico_id:row.projeto_publico_id||'',etapa:row.concluir?'concluido':row.etapa||'em_analise',
   prioridade:row.prioridade||'normal',prazo:row.prazo||'',proxima_acao:v.proxima_acao||'',notas:v.notas||''
  });
  if(id)payload.atualizado_em=row.atualizado_em;
  if(row.concluir)payload.realizacao=completionPayload(v);
  if(!id&&!cadastroID){
   payload.criar_cadastro=true;
   payload.nova_pessoa_nome=v.nova_pessoa_nome.trim();
   payload.contatos=[];
   if(v.novo_email?.trim())payload.contatos.push({tipo:'email',valor:v.novo_email.trim()});
   if(v.novo_telefone?.trim())payload.contatos.push({tipo:'telefone',valor:v.novo_telefone.trim()});
  }
  return ['/casos',payload];
 }
 if(type==='volunteer')return ['/voluntarios/avaliar',{...payload,cadastro_id:row.cadastro_id,
  atualizado_em:row.atualizado_em,decisao:row.decisao,registro:v.registro,
  ...(row.conversa?{conversa:{conversa_data:v.conversa_data,area_atuacao:v.area_atuacao,disponibilidade:v.disponibilidade,primeira_atividade:v.primeira_atividade}}:{})}];
 if(type==='general'){
  return ['/formularios/andamento',{...payload,cadastro_id:row.cadastro_id,atualizado_em:row.atualizado_em,
   acao:row.acao,registro:v.registro,...(row.acao==='concluir'?{}:{profissional_id:v.profissional_id,destino:v.destino})}];
 }
 if(type==='end')return ['/casos/encerrar',{id,atualizado_em:row.atualizado_em,motivo:v.motivo,registro:v.registro||''}];
 if(type==='stage')return ['/casos/etapa',{id,atualizado_em:row.atualizado_em,etapa:v.etapa,registro:v.registro}];
 if(type==='reopen')return ['/casos/reabrir',{id,atualizado_em:row.atualizado_em,registro:v.registro}];
 if(type==='complete')return ['/casos/concluir',{id,atualizado_em:row.atualizado_em,realizacao:completionPayload(v)}];
 if(type==='referral'){
  Object.assign(payload,{apoio_id:row.apoio_id||caseRow.id,unidade_id:id?row.unidade_id:v.unidade_id,
   profissional_id:v.profissional_id,status:v.status,canal_envio:v.canal_envio,data_envio:v.data_envio,
   retorno_previsto:v.retorno_previsto,notas:v.notas});
  if(id)payload.atualizado_em=row.atualizado_em;
  return ['/encaminhamentos',payload];
 }
 if(type==='task'){Object.assign(payload,{apoio_id:row.apoio_id||caseRow.id,responsavel_id:v.responsavel_id||'',titulo:v.titulo,prazo:v.prazo,situacao:v.situacao});return ['/tarefas',payload];}
 if(type==='fulfillment'){Object.assign(payload,{apoio_id:row.apoio_id||caseRow.id,servico_id:v.servico_id,profissional_id:v.profissional_id||'',unidade_id:v.unidade_id||'',agenda_id:id?row.agenda_id||'':v.agenda_id||'',data_ocorrencia:v.data_ocorrencia,quantidade:Number(v.quantidade),status:v.status,notas:v.notas||''});return ['/realizacoes',payload];}
 throw Error('Tipo de edição não reconhecido.');}
 form.addEventListener('submit',async event=>{event.preventDefault();if(saving||!activeEdit||!form.reportValidity())return;let route,payload;try{[route,payload]=collectEdit();}catch(error){$('#crm-editor-feedback').textContent=error.message;return;}saving=true;$('#crm-editor-save').disabled=true;$('#crm-editor-feedback').textContent='Salvando no banco de dados…';const editingType=activeEdit.type,caseToReload=editingType==='case'||editingType==='stage'?(activeEdit.row.id||null):activeEdit.caseRow?.id||activeEdit.row.apoio_id||null;try{const result=await api(route,payload);const chainReferral=['unit','professional'].includes(editingType)?pendingReferral:null;pendingReferral=null;if(chainReferral){saving=false;closeEditor();try{ingestBase(await api('/base'));}catch{}openEdit('referral',{},chainReferral);$('#crm-editor-feedback').textContent=editingType==='unit'?'Destino cadastrado. Agora escolha-o na lista.':'Profissional cadastrado. Agora escolha o destino e o profissional.';return;}
 if(editingType==='volunteer')switchQueue(payload.decisao==='em_avaliacao'?'pendentes':'concluidos');
 else if(editingType==='general')switchQueue(payload.acao==='concluir'?'concluidos':'pendentes');
 else if(payload.iniciar_triagem)switchQueue(payload.realizacao?'concluidos':'pendentes');
 else if(editingType==='complete'||editingType==='end')switchQueue('concluidos');
 else if(editingType==='reopen')switchQueue('pendentes');
 else if(editingType==='case'&&current==='cases'&&['concluido','arquivado'].includes(payload.etapa)){
  switchQueue(payload.etapa==='concluido'?'concluidos':'todos');
 }
 saving=false;closeEditor();const refreshed=await refresh();const openID=['case','complete','general','volunteer','end','reopen'].includes(editingType)?result.id:caseToReload;if(detail.open&&detailID)await showDetail(openID||detailID);notify(refreshed?(editingType==='volunteer'?(payload.decisao==='aprovado'?'Voluntário aprovado. Consulte Voluntários → Integrantes.':payload.conversa?'Conversa inicial registrada.':'Avaliação registrada.') : editingType==='general'?(payload.acao==='concluir'?'Formulário concluído.':'Andamento registrado.') : editingType==='end'?'Acompanhamento encerrado. Ele está em Concluídos, com o motivo no histórico.':editingType==='reopen'?'Acompanhamento reaberto. Ele voltou para Análise e pendências.':editingType==='stage'?'Etapa alterada. O motivo ficou no histórico.':payload.realizacao?'Apoio registrado. Pedido movido para Concluídos.':payload.iniciar_triagem?'Pedido enviado para Análise e pendências.':'Acompanhamento atualizado.'):'Registro salvo no banco, mas a consulta não pôde ser atualizada. Use Atualizar dados.',refreshed?'success':'error');window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin:'crm',periodo:payload.data_ocorrencia?.slice(0,7)}}));if(editingType==='case'&&!detail.open&&result.id)showDetail(result.id);}catch(error){$('#crm-editor-feedback').textContent=error.message;$('#crm-editor-feedback').dataset.state='error';}finally{saving=false;$('#crm-editor-save').disabled=false;}});
 async function prepareServices(){const target=editor.open?$('#crm-editor-feedback'):$('#crm-feedback');target.textContent='Preparando os tipos reais de apoio…';try{await api('/servicos/iniciais',{confirmado:true});const data=await api('/base');ingestBase(data);renderSummary();target.textContent='Tipos iniciais e local interno preparados. Confira os contatos reais em Equipe e rede.';if(current==='network')loadNetwork();window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin:'crm'}}));}catch(error){target.textContent=error.message;}}
 for(const node of root.querySelectorAll('[data-crm-queue]')){
  node.onclick=()=>{switchQueue(node.dataset.crmQueue);loadQueue();};
 }
 $('#crm-case-filters').elements.status.append(...Object.entries(referralStates).map(([value,label])=>new Option(label,value)));
 switchQueue('recebidos');
 $('#crm-view-referrals').onclick=()=>{switchQueue('encaminhamentos');switchTab('cases');};
 $('#crm-new-case').onclick=()=>openEdit('case');$('#crm-refresh').onclick=refresh;$('#crm-starter-services').onclick=prepareServices;
 $('#crm-editor-close').onclick=closeEditor;$('#crm-editor-cancel').onclick=closeEditor;editor.addEventListener('cancel',event=>{if(saving)event.preventDefault();});editor.addEventListener('close',()=>{if(!saving){activeEdit=null;returnFocus?.focus();}});
 const closeDetail=()=>{detail.close();detailID=null;detailData=null;generations.detail++;};$('#crm-detail-close').onclick=closeDetail;$('#crm-detail-done').onclick=closeDetail;detail.addEventListener('close',()=>{detailID=null;detailData=null;generations.detail++;});
 const tabs=[...root.querySelectorAll('[data-crm-tab]')];tabs.forEach((tab,index)=>{tab.addEventListener('click',()=>switchTab(tab.dataset.crmTab));tab.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;if(next!==undefined){event.preventDefault();tabs[next].focus();switchTab(tabs[next].dataset.crmTab);}});});
 for(const node of root.querySelectorAll('[data-crm-create]'))node.onclick=()=>openEdit(node.dataset.crmCreate);
 for(const node of root.querySelectorAll('[data-crm-go]'))node.onclick=()=>switchTab(node.dataset.crmGo);
 $('#crm-open-team').onclick=()=>{$('#crm-tools').open=true;switchTab('network');$('#crm-pane-network').scrollIntoView({block:'start'});$('#crm-add-professional').focus({preventScroll:true});};
 $('#crm-add-professional').onclick=()=>openEdit('professional');$('#crm-add-unit').onclick=()=>openEdit('unit');
 $('#crm-new-network').onclick=()=>openEdit(({profissionais:'professional',unidades:'unit',servicos:'service'})[$('#crm-network-filters').elements.tipo.value]);
 const bindSearch=(id,scope,load)=>{$(id).addEventListener('submit',event=>{event.preventDefault();pages[scope]=1;load();});};bindSearch('#crm-people-filters','people',loadPeople);bindSearch('#crm-network-filters','network',loadNetwork);bindSearch('#crm-delivery-filters','deliveries',loadDeliveries);
 const requestForm=$('#crm-case-filters');
 requestForm.addEventListener('submit',event=>{
  event.preventDefault();
  requestSearch={busca:requestForm.elements.busca.value.trim(),status:requestForm.elements.status.value};
  pages.cases=1;
  loadQueue();
 });
 requestForm.elements.status.addEventListener('change',()=>requestForm.requestSubmit());
 requestForm.addEventListener('reset',()=>{
  requestSearch={busca:'',status:''};
  pages.cases=1;
  loadQueue();
 });
 $('#crm-network-filters').elements.tipo.addEventListener('change',()=>{pages.network=1;loadNetwork();});
 initCrmReport(root,{stages,priorities});
 return {refresh,ensureLoaded,invalidate(){loaded=false;if(!root.hidden)refresh();},openCase:showDetail,openTab:switchTab};
}
