const categories = {
  evento:'Evento', compromisso:'Compromisso', ocasiao:'Ocasião', fato:'Fato ou registro',
  outro:'Outro', atendimento:'Atendimento'
};
const states = {
  planejado:'Planejado', agendado:'Agendado', realizado:'Realizado', cancelado:'Cancelado', falta:'Falta'
};
const supportStates = {
  recebido:'Recebido', em_acolhimento:'Em acolhimento', em_analise:'Em análise',
  encaminhado:'Encaminhado', agendado:'Agendado', concluido:'Concluído', lista_espera:'Lista de espera', arquivado:'Arquivado'
};
const monthFormat = new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
const dateFormat = new Intl.DateTimeFormat('pt-BR',{dateStyle:'full',timeZone:'UTC'});
const firstDate = '2000-01-01';
const lastDate = '2099-12-31';
const active = row => row.situacao==='planejado'||row.situacao==='agendado';
const dateValue = day => new Date(day+'T00:00:00Z');
const dateKey = date => date.toISOString().slice(0,10);
const today = () => dateKey(new Date(Date.now()-3*60*60*1000));
function offsetDay(day,offset){
  const date=dateValue(day);
  date.setUTCDate(date.getUTCDate()+offset);
  return dateKey(date);
}
function offsetMonth(day,offset){
  const date=dateValue(day.slice(0,7)+'-01');
  date.setUTCMonth(date.getUTCMonth()+offset);
  return dateKey(date);
}
function node(tag,content,className){
  const element=document.createElement(tag);
  if(content!==undefined)element.textContent=content;
  if(className)element.className=className;
  return element;
}
async function api(path,body,method='POST'){
  const response=await fetch('/api/admin/'+path,body===undefined?{cache:'no-store'}:{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result)throw Error(result?.error||'Não foi possível consultar o servidor.');
  return result;
}

export function initOperationsAdmin(){
  const root=document.getElementById('acompanhamento');
  if(!root)return;
  const $=selector=>root.querySelector(selector);
  const days=$('#calendar-days'), status=$('#calendar-status'), retry=$('#calendar-retry');
  const add=$('#calendar-add'), choice=$('#calendar-choice');
  const dialog=$('#calendar-dialog'), form=$('#calendar-form'), feedback=$('#calendar-feedback');
  const deleteItem=$('#calendar-item-delete');
  const deleteDialog=$('#calendar-delete-dialog'), deleteForm=$('#calendar-delete-form');
  const deleteCancel=$('#calendar-delete-cancel'), deleteSubmit=deleteForm.querySelector('button[type="submit"]');
  const deleteFeedback=$('#calendar-delete-feedback');
  const submit=form.querySelector('button[type="submit"]');
  let currentDay=today(), selected=currentDay, shownMonth='', pendingMonth='', todayLoaded=false;
  let revision=0, entries=new Map(), todayItems=[], areas=[];
  let editing, creationID, openFrom, saving=false;
  let deletion;

  const supportEditor=initSupportEditor($,()=>areas,saveFinished,confirmDeletion);
  function buildList(items,emptyMessage,showState){
    if(!items.length)return node('p',emptyMessage);
    const list=node('ul',undefined,'calendar-entry-list');
    const sorted=[...items].sort((a,b)=>a.hora_local.localeCompare(b.hora_local)||a.titulo.localeCompare(b.titulo,'pt-BR'));
    for(const item of sorted){
      const li=node('li');
      const button=node('button',undefined,'calendar-item');
      button.type='button';
      button.dataset.calendarItem=item.id;
      const hour=item.hora_local?node('time',item.hora_local):node('span','Sem horário','calendar-item-hour');
      if(item.hora_local)hour.dateTime=item.hora_local;
      const detail=[categories[item.categoria],showState&&states[item.situacao],item.local,item.profissional_nome,item.publico&&('No site · '+(item.inscritos||0)+(item.vagas?' de '+item.vagas:'')+' inscritos')].filter(Boolean).join(' · ');
      button.append(hour,node('strong',item.titulo),node('small',detail));
      button.onclick=()=>item.categoria==='atendimento'?supportEditor.open(item):openEditor(item);
      li.append(button);
      list.append(li);
    }
    return list;
  }
  function renderToday(){
    $('#calendar-today-date').textContent=dateFormat.format(dateValue(currentDay));
    const box=$('#calendar-today-items');
    if(!todayLoaded){
      box.replaceChildren(node('p',retry.hidden?'Carregando a programação de hoje…':'Não foi possível consultar a programação de hoje.'));
      return;
    }
    box.replaceChildren(buildList(todayItems,'Nenhum item programado para hoje.',false));
  }
  function renderMonth(){
    const month=selected.slice(0,7), first=month+'-01', next=offsetMonth(first,1);
    $('#calendar-month-title').textContent=monthFormat.format(dateValue(first));
    $('#calendar-prev').disabled=first===firstDate;
    $('#calendar-next').disabled=month===lastDate.slice(0,7);
    const formerFocus=days.contains(document.activeElement)?document.activeElement.dataset.date:null;
    const firstWeekday=dateValue(first).getUTCDay();
    const totalDays=dateValue(offsetDay(next,-1)).getUTCDate();
    const count=Math.ceil((firstWeekday+totalDays)/7)*7;
    const daysFragment=document.createDocumentFragment();
    for(let index=0;index<count;index++){
      const date=offsetDay(first,index-firstWeekday);
      const rows=shownMonth===month?(entries.get(date)||[]):[];
      const outside=!date.startsWith(month);
      const button=node('button',undefined,'calendar-date'+(outside?' is-outside':''));
      button.type='button';
      button.dataset.date=date;
      button.disabled=date<firstDate||date>lastDate;
      button.tabIndex=date===selected?0:-1;
      button.setAttribute('aria-pressed',String(date===selected));
      if(date===currentDay)button.setAttribute('aria-current','date');
      const number=node('span',String(Number(date.slice(-2))),'calendar-number');
      const itemCount=rows.length===1?'1 item':rows.length+' itens';
      const description=[dateFormat.format(dateValue(date)),rows.length?itemCount:''].filter(Boolean).join(', ');
      button.setAttribute('aria-label',description);
      button.append(number);
      const preview=rows.filter(active).concat(rows.filter(row=>!active(row)));
      if(rows.length){
        button.append(node('span',String(rows.length),'calendar-date-count'));
        for(const item of preview.slice(0,2)){
          const title=node('span',item.titulo,'calendar-preview-title');
          title.classList.toggle('is-cancelled',item.situacao==='cancelado');
          button.append(title);
        }
        if(rows.length>2)button.append(node('span','+'+(rows.length-2),'calendar-more'));
      }
      button.onclick=()=>selectDate(date,{focus:true});
      daysFragment.append(button);
    }
    days.replaceChildren(daysFragment);
    if(formerFocus)focusDate(formerFocus);
  }
  function renderDay(){
    $('#calendar-day-title').textContent=dateFormat.format(dateValue(selected));
    const box=$('#calendar-day-items');
    if(shownMonth!==selected.slice(0,7)){
      const text=retry.hidden?'Carregando os itens do dia…':'A programação do dia está indisponível.';
      box.replaceChildren(node('p',text));
      return;
    }
    box.replaceChildren(buildList(entries.get(selected)||[],'Nenhum item para este dia. Use “Adicionar à agenda” para incluir um.',true));
  }
  function render(){
    renderToday();
    renderMonth();
    renderDay();
  }
  function focusDate(day){
    days.querySelector('[data-date="'+day+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function selectDate(day,{focus=false}={}){
    if(day<firstDate||day>lastDate)return;
    selected=day;
    if(day.slice(0,7)!==shownMonth){
      if(day.slice(0,7)!==pendingMonth)refresh();
      else render();
    }else{
      // Cancel an in-flight request for another month when the user returns to this one.
      if(pendingMonth&&pendingMonth!==shownMonth){
        revision++;
        pendingMonth='';
        status.textContent='';
        retry.hidden=true;
        add.disabled=false;
      }
      render();
    }
    if(focus)focusDate(day);
  }
  async function refresh(){
    const month=selected.slice(0,7), request=++revision;
    pendingMonth=month;
    status.textContent='Carregando agenda…';
    retry.hidden=true;
    add.disabled=true;
    render();
    try{
      const result=await api('operacao-agenda?mes='+month);
      if(request!==revision)return;
      const grouped=new Map();
      for(const item of result.items){
        if(!grouped.has(item.data_local))grouped.set(item.data_local,[]);
        grouped.get(item.data_local).push(item);
      }
      entries=grouped;
      shownMonth=result.mes;
      currentDay=result.data_atual;
      todayItems=result.hoje;
      todayLoaded=true;
      areas=result.areas_responsaveis;
      status.textContent='';
      add.disabled=false;
      render();
      return true;
    }catch(error){
      if(request!==revision)return;
      status.textContent=error.message;
      retry.hidden=false;
      render();
      return false;
    }finally{
      if(request===revision)pendingMonth='';
    }
  }
  async function saveFinished(date,origin){
    const stayOnDate=date===selected;
    selected=date;
    if(origin==='operations')window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin,periodo:date.slice(0,7)}}));
    if(await refresh()){
      status.textContent='Alteração salva na agenda.';
      if(!stayOnDate)focusDate(date);
    }else if(!retry.hidden){
      status.textContent='A alteração foi salva. Carregue a agenda novamente para vê-la.';
    }
  }
  function confirmDeletion(row,editor){
    deletion={row,editor};
    $('#calendar-delete-message').textContent='“'+row.titulo+'” será removido do calendário.';
    deleteFeedback.textContent='';
    deleteDialog.showModal();
  }
  deleteCancel.onclick=()=>deleteDialog.close();
  deleteDialog.addEventListener('cancel',event=>{if(deleteSubmit.disabled)event.preventDefault();});
  deleteForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(deleteSubmit.disabled)return;
    const {row,editor}=deletion;
    const session=row.categoria==='atendimento';
    const version=session?{atualizado_em:row.atualizado_em}:{versao:row.versao};
    deleteSubmit.disabled=true;
    deleteCancel.disabled=true;
    deleteFeedback.textContent='Excluindo…';
    try{
      await api(session?'operacao-agenda':'operacao-calendario',{id:row.id,...version},'DELETE');
      deleteDialog.close();
      editor.close();
      if(await refresh())status.textContent='Item excluído da agenda.';
      else if(!retry.hidden)status.textContent='O item foi excluído. Carregue a agenda novamente.';
      focusDate(selected);
    }catch(error){
      deleteFeedback.textContent=error.message;
      refresh();
    }finally{
      deleteSubmit.disabled=false;
      deleteCancel.disabled=false;
    }
  });

  function openEditor(row){
    openFrom=document.activeElement;
    editing=row;
    creationID=row?undefined:crypto.randomUUID();
    form.reset();
    form.elements.data_local.value=selected;
    if(row)for(const name of ['titulo','categoria','data_local','hora_local','local','descricao','situacao'])form.elements[name].value=row[name];
    form.elements.publico.checked=!!row?.publico;form.elements.vagas.value=String(row?.vagas||0);
    $('#calendar-public-count').textContent=row?.publico?(row.inscritos===1?'1 pessoa inscrita até agora.':(row.inscritos||0)+' pessoas inscritas até agora.'):'';
    feedback.textContent='';
    $('#calendar-dialog-title').textContent=row?'Editar item da agenda':'Novo item da agenda';
    deleteItem.hidden=!row;
    dialog.showModal();
    form.elements.titulo.focus();
  }
  deleteItem.onclick=()=>confirmDeletion(editing,dialog);
  for(const button of dialog.querySelectorAll('[data-calendar-close]'))button.onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>{openFrom?.focus();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving)return;
    const values=Object.fromEntries(new FormData(form));
    values.publico=form.elements.publico.checked;values.vagas=Number(form.elements.vagas.value||0);
    if(editing)Object.assign(values,{id:editing.id,versao:editing.versao});
    else values.criar_id=creationID;
    saving=true;
    submit.disabled=true;
    feedback.textContent='Salvando…';
    try{
      await api('operacao-calendario',values);
      dialog.close();
      await saveFinished(values.data_local,'calendar');
    }catch(error){
      feedback.textContent=error.message;
      if(/foi alterado/.test(error.message))refresh();
    }finally{
      saving=false;
      submit.disabled=false;
    }
  });

  add.onclick=()=>choice.showModal();
  $('#calendar-choice-close').onclick=()=>choice.close();
  $('#calendar-choose-item').onclick=()=>{
    choice.close();
    openEditor();
  };
  $('#calendar-choose-support').onclick=()=>{
    choice.close();
    supportEditor.open({data_local:selected});
  };
  retry.onclick=refresh;
  $('#calendar-prev').onclick=()=>selectDate(offsetMonth(selected,-1));
  $('#calendar-next').onclick=()=>selectDate(offsetMonth(selected,1));
  $('#calendar-now').onclick=()=>{
    const latest=today();
    if(latest!==currentDay)checkDate();
    selectDate(latest);
  };
  days.addEventListener('keydown',event=>{
    const day=event.target.dataset.date;
    if(!day)return;
    const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    if(!(event.key in offsets))return;
    event.preventDefault();
    selectDate(offsetDay(day,offsets[event.key]),{focus:true});
  });
  function checkDate(){
    const latest=today();
    if(root.hidden||latest===currentDay)return;
    if(selected===currentDay)selected=latest;
    currentDay=latest;
    todayLoaded=false;
    refresh();
  }
  window.setInterval(checkDate,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate();});
  function invalidate(){
    shownMonth='';
    if(!root.hidden)refresh();
  }
  window.addEventListener('admin-data-updated',event=>{
    if(event.detail?.origin!=='operations')invalidate();
  });
  return {
    invalidate,
    ensureLoaded(){
      if(today()!==currentDay)checkDate();
      if(!shownMonth&&!pendingMonth)refresh();
    }
  };
}

async function allEntries(){
  const rows=[];
  let page=1;
  while(true){
    const result=await api('entries?pagina='+page);
    rows.push(...result.items);
    if(page*50>=result.total)return rows;
    if(!result.items.length||page>=10000)throw Error('Não foi possível carregar as pessoas cadastradas.');
    page++;
  }
}

function initSupportEditor($,getAreas,saveFinished,confirmDeletion){
  const dialog=$('#op-editor-dialog'), form=$('#op-form'), fields=$('#op-fields');
  const feedback=$('#op-feedback'), submit=$('#op-save'), remove=$('#calendar-support-delete');
  let row, openFrom, saving=false, loadID=0;
  function field(name,label,type,value,options={}){
    const container=node('label',label);
    const input=node(['select','textarea'].includes(type)?type:'input');
    if(input.tagName==='INPUT')input.type=type;
    input.name=name;
    if(options.choices)for(const [key,text] of options.choices)input.add(new Option(text,key));
    input.value=value??'';
    const {choices,...attributes}=options;
    Object.assign(input,attributes);
    container.append(input);
    return container;
  }
  function links(name,label,rows,labelFor,value,required=false,empty='Sem vínculo'){
    const choices=[['',empty],...rows.map(item=>[item.id,labelFor(item)])];
    if(value&&!rows.some(item=>item.id===value))choices.push([value,'Vínculo cadastrado anteriormente']);
    return field(name,label,'select',value||'',{choices,required});
  }
  async function open(item){
    openFrom=document.activeElement;
    row=item;
    const id=++loadID;
    fields.replaceChildren();
    submit.disabled=true;
    remove.hidden=!row.pode_excluir;
    feedback.textContent='Carregando vínculos do Instituto…';
    $('#op-editor-title').textContent=row.id?'Editar atendimento':'Agendar atendimento';
    dialog.showModal();
    try{
      const [team,requests,volunteers,people,projects,publicProjects]=await Promise.all([
        api('operacao-equipe'),api('operacao-apoios'),api('operacao-voluntarios'),allEntries(),
        api('projetos'),api('projetos-site')
      ]);
      if(!dialog.open||id!==loadID)return;
      const date=row.data_local+(row.hora_local?'T'+row.hora_local:'T09:00');
      const name=entry=>entry.cadastro_nome||people.find(person=>person.id===entry.cadastro_id)?.nome||'Cadastro vinculado';
      const staff=team.items.filter(person=>person.ativo||person.id===row.profissional_id);
      const areas=getAreas();
      const personLabel=person=>person.nome+' · '+person.contato;
      fields.append(
        field('tipo','Título do atendimento','text',row.tipo,{required:true,minLength:2,maxLength:120}),
        field('data_hora','Data e horário de Brasília','datetime-local',date,{required:true}),
        field('duracao_minutos','Duração em minutos','number',row.duracao_minutos||60,{required:true,min:1,max:480}),
        field('situacao','Situação','select',row.situacao||'agendado',{choices:Object.entries(states).filter(([key])=>key!=='planejado')}),
        links('apoio_id','Pedido de apoio (opcional)',requests.items,item=>name(item)+' · '+supportStates[item.etapa],row.apoio_id),
        links('cadastro_id','Pessoa participante',people.filter(person=>['pessoa','acolhimento','contato'].includes(person.tipo)),personLabel,row.cadastro_id,true,'Selecione a pessoa'),
        links('profissional_id','Responsável pelo atendimento',[...areas,...staff],person=>person.funcao?person.nome+' · '+person.funcao:person.nome,row.profissional_id,true,'Selecione a área ou profissional'),
        links('projeto_id','Projeto interno (opcional)',projects.items,item=>item.titulo,row.projeto_id),
        links('projeto_publico_id','Projeto divulgado (opcional)',publicProjects.items,item=>item.titulo,row.projeto_publico_id)
      );
      const participants=node('div');
      participants.append(node('strong','Voluntários participantes'));
      const options=node('div',undefined,'op-volunteer-options');
      const selected=new Set(row.voluntarios_ids||[]);
      for(const volunteer of volunteers.items.filter(item=>['aprovado','vinculado','ativo'].includes(item.etapa)||selected.has(item.id))){
        const label=node('label'), input=node('input');
        input.type='checkbox';
        input.name='voluntarios_ids';
        input.value=volunteer.id;
        input.checked=selected.has(volunteer.id);
        label.append(input,node('span',name(volunteer)));
        options.append(label);
      }
      if(!options.childElementCount)options.append(node('p','Nenhum voluntário disponível.'));
      participants.append(options);
      fields.append(participants,field('notas','Observações internas (opcional)','textarea',row.notas,{maxLength:600}));
      form.elements.apoio_id.addEventListener('change',()=>{
        const request=requests.items.find(item=>item.id===form.elements.apoio_id.value);
        if(!request)return;
        for(const key of ['cadastro_id','projeto_id','projeto_publico_id'])form.elements[key].value=request[key]||'';
        const responsible=form.elements.profissional_id;
        if(!areas.some(area=>area.id===responsible.value)&&[...responsible.options].some(option=>option.value===request.profissional_id)){
          responsible.value=request.profissional_id;
        }
      });
      feedback.textContent='';
      submit.disabled=false;
      form.elements.tipo.focus();
    }catch(error){
      if(id===loadID)feedback.textContent=error.message;
    }
  }
  function close(){if(!saving)dialog.close();}
  remove.onclick=()=>confirmDeletion(row,dialog);
  $('#op-close').onclick=close;
  $('#op-cancel').onclick=close;
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>{openFrom?.focus();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving||submit.disabled)return;
    const data=new FormData(form);
    const values=Object.fromEntries(data);
    if(row.id)values.id=row.id;
    const date=values.data_hora.slice(0,10);
    const timestamp=new Date(values.data_hora+'-03:00');
    if(Number.isNaN(timestamp.valueOf())){feedback.textContent='Informe uma data e horário válidos.';return;}
    values.data_hora=timestamp.toISOString();
    values.duracao_minutos=Number(values.duracao_minutos);
    values.voluntarios_ids=data.getAll('voluntarios_ids');
    saving=true;
    submit.disabled=true;
    feedback.textContent='Salvando…';
    try{
      await api('operacao-agenda',values);
      dialog.close();
      await saveFinished(date,'operations');
    }catch(error){
      feedback.textContent=error.message;
    }finally{
      saving=false;
      submit.disabled=false;
    }
  });
  return {open};
}
