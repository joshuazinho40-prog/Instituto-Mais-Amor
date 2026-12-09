import {appendIntakeAnswers,intakeChannels,intakeContactTimes,parseIntakeAnswers,intakeValue} from './intake-details.js';
import {intakeOptions} from './intake-options.js';
const answersText=value=>Object.entries(parseIntakeAnswers(value)).map(([k,v])=>(intakeOptions.fieldLabels[k]||k)+': '+intakeValue(k,v)).join('; ');
// Period report of the request center. Read-only: it never changes a request.
// The sheet is printed by the browser, so the team can print it or save it as PDF.
const months=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const measure={cesta:['cesta','cestas'],peca:['peça','peças'],item:['item','itens'],atendimento:['atendimento','atendimentos'],atividade:['atividade','atividades']};
const pad=n=>String(n).padStart(2,'0');
function brasiliaToday(){return new Date(Date.now()-3*3600000).toISOString().slice(0,10);}
function dateBR(value){if(!value)return '';const day=value.length===10?value:new Date(new Date(value).getTime()-3*3600000).toISOString().slice(0,10);return day.split('-').reverse().join('/');}
function lastDay(year,month){return new Date(Date.UTC(year,month,0)).getUTCDate();}
export function reportPeriod(mode,values,today=brasiliaToday()){
 if(mode==='mes'){
  const [y,m]=(values.mes||'').split('-').map(Number);if(!y||!m)throw Error('Escolha o mês.');
  return {inicio:`${y}-${pad(m)}-01`,fim:`${y}-${pad(m)}-${pad(lastDay(y,m))}`,titulo:`${months[m-1]} de ${y}`};
 }
 if(mode==='ano'){
  const y=Number(values.ano);if(!Number.isInteger(y)||y<2020||y>2100)throw Error('Informe um ano entre 2020 e 2100.');
  return {inicio:`${y}-01-01`,fim:`${y}-12-31`,titulo:`ano de ${y}`};
 }
 if(!values.inicio||!values.fim)throw Error('Informe as duas datas do período.');
 if(values.inicio>values.fim)throw Error('A data inicial deve vir antes da data final.');
 return {inicio:values.inicio,fim:values.fim,titulo:`${dateBR(values.inicio)} a ${dateBR(values.fim)}`};
}
export function reportCsv(data,stages,priorities={}){
 const cell=value=>{let text=String(value??'');if(/^[=+\-@\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
 const head=['Protocolo','Recebido em','Tipo','Etapa atual','Tipo de apoio','Prioridade','Responsável','Destino','Concluído em',...(data.com_nomes?['Nome']:[])];
 const lines=data.items.map(r=>[r.protocolo,dateBR(r.recebido_em),r.tipo_rotulo,stages[r.etapa]||r.etapa,r.servico_nome||'',priorities[r.prioridade]||r.prioridade||'',r.responsavel_nome||'',r.destino,dateBR(r.concluido_em),...(data.com_nomes?[r.nome||'']:[]),...(data.completo?[r.contato,intakeChannels[r.canal_retorno]||r.canal_retorno,intakeContactTimes[r.horario_retorno]||r.horario_retorno,r.regiao,r.organizacao,r.proxima_acao,r.mensagem,answersText(r.dados_formulario)]:[])]);
 return '﻿'+[head,...lines].map(line=>line.map(cell).join(';')).join('\r\n');
}
export function initCrmReport(root,{stages,priorities}){
 const dialog=root.querySelector('#crm-report-dialog'),form=root.querySelector('#crm-report-form'),status=root.querySelector('#crm-report-status');
 if(!dialog||!form)return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const num=v=>new Intl.NumberFormat('pt-BR').format(Number(v)||0);
 let opener=null,sheet=null,lastData=null,lastTitle='';
 function syncMode(){const mode=form.elements.modo.value;for(const box of form.querySelectorAll('[data-report-mode]')){const on=box.dataset.reportMode===mode;box.hidden=!on;for(const input of box.querySelectorAll('input'))input.required=on;}}
 function open(){opener=document.activeElement;const today=brasiliaToday();form.elements.mes.value||=today.slice(0,7);form.elements.ano.value||=today.slice(0,4);form.elements.inicio.value||=today.slice(0,8)+'01';form.elements.fim.value||=today;status.textContent='';syncMode();dialog.showModal();}
 function close(){dialog.close();opener?.focus();}
 for(const radio of form.elements.modo)radio.addEventListener('change',syncMode);
 root.querySelector('#crm-report-open').addEventListener('click',open);
 root.querySelector('#crm-report-close').addEventListener('click',close);
 root.querySelector('#crm-report-cancel').addEventListener('click',close);
 function table(caption,head,rows,empty){
  const wrap=el('section',undefined,'rel-block');wrap.append(el('h2',caption));
  if(!rows.length){wrap.append(el('p',empty,'rel-empty'));return wrap;}
  const t=el('table');const thead=el('thead'),tr=el('tr');for(const h of head){const th=el('th',h);th.scope='col';tr.append(th);}thead.append(tr);
  const body=el('tbody');for(const row of rows){const line=el('tr');row.forEach((value,i)=>line.append(el('td',String(value),i&&typeof value==='number'?'rel-num':'')));body.append(line);}
  t.append(thead,body);wrap.append(t);return wrap;
 }
 function render(data,title){
  sheet?.remove();
  sheet=el('div',undefined,'rel-sheet');sheet.id='crm-report-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','rel-title');
  const bar=el('div',undefined,'rel-toolbar');
  const print=el('button','Imprimir ou salvar em PDF','button primary');print.type='button';print.onclick=()=>window.print();
  const csv=el('button','Baixar planilha (CSV)','button secondary');csv.type='button';csv.onclick=()=>{const blob=new Blob([reportCsv(data,stages,priorities)],{type:'text/csv;charset=utf-8'});const a=el('a');a.href=URL.createObjectURL(blob);a.download=`relatorio-pedidos-${data.inicio}-a-${data.fim}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
  const back=el('button','Fechar relatório','button secondary');back.type='button';back.onclick=closeSheet;
  bar.append(print,csv,back);
  const page=el('article',undefined,'rel-page');
  const header=el('header',undefined,'rel-header');const logo=el('img');logo.src='assets/logo-instituto-mais-amor.jpeg';logo.alt='Instituto Mais Amor';logo.width=64;logo.height=64;
  const heading=el('div');heading.append(el('p','Instituto Mais Amor · Central de pedidos','rel-kicker'));const h1=el('h1','Relatório de pedidos: '+title);h1.id='rel-title';heading.append(h1,el('p',`Período de ${dateBR(data.inicio)} a ${dateBR(data.fim)} · gerado em ${new Date(data.gerado_em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})}`,'rel-meta'));
  header.append(logo,heading);page.append(header);
  const kpis=el('section',undefined,'rel-kpis');
  for(const [label,value] of [['Pedidos recebidos',data.resumo.pedidos_recebidos],['Concluídos no período',data.resumo.concluidos_no_periodo],['Encaminhamentos feitos',data.resumo.encaminhamentos_no_periodo],['Entregas e atendimentos',data.resumo.realizacoes_no_periodo]]){const k=el('div',undefined,'rel-kpi');k.append(el('strong',num(value)),el('span',label));kpis.append(k);}
  page.append(kpis);
  const grid=el('div',undefined,'rel-grid');
  grid.append(table('Pedidos por formulário',['Formulário','Quantidade'],data.por_tipo.map(r=>[r.rotulo,Number(r.total)]),'Nenhum pedido chegou neste período.'));
  grid.append(table('Onde os pedidos estão hoje',['Etapa','Quantidade'],data.por_etapa.map(r=>[stages[r.etapa]||r.etapa,Number(r.total)]),'Nenhum pedido neste período.'));
  page.append(grid);
  page.append(table('Tipos de apoio pedidos',['Tipo de apoio','Pedidos'],data.por_servico.map(r=>[r.nome,Number(r.total)]),'Nenhum pedido classificado neste período.'));
  page.append(table('Encaminhamentos por destino',['Destino','Situação','Quantidade'],data.encaminhamentos.map(r=>[r.destino,r.situacao,Number(r.total)]),'Nenhum encaminhamento registrado neste período.'));
  page.append(table('Entregas e atendimentos realizados',['Tipo de apoio','Registros','Quantidade entregue'],data.realizacoes.map(r=>{const m=measure[r.unidade_medida]||['unidade','unidades'];return [r.nome,Number(r.registros),num(r.quantidade)+' '+(Number(r.quantidade)===1?m[0]:m[1])];}),'Nenhuma entrega ou atendimento registrado neste período.'));
  const head=['Protocolo','Recebido','Formulário','Etapa','Tipo de apoio','Responsável','Destino','Concluído',...(data.com_nomes?['Nome']:[])];
  const list=table('Lista de pedidos do período',head,data.items.map(r=>[r.protocolo,dateBR(r.recebido_em),r.tipo_rotulo,stages[r.etapa]||r.etapa,r.servico_nome||'—',r.responsavel_nome||'—',r.destino||'—',dateBR(r.concluido_em)||'—',...(data.com_nomes?[r.nome||'—']:[])]),'Nenhum pedido neste período.');
  list.classList.add('rel-list');page.append(list);
  if(data.completo&&data.items.length){
   const sec=el('section',undefined,'rel-block rel-cards');sec.append(el('h2','Fichas completas dos pedidos'));
   for(const r of data.items){
    const card=el('article',undefined,'rel-card');
    card.append(el('h3',(r.nome||'Sem nome')+' · protocolo '+r.protocolo));
    const dl=el('dl',undefined,'rel-facts');
    const add=(k,v)=>{if(!v)return;dl.append(el('dt',k),el('dd',String(v)));};
    add('Recebido em',dateBR(r.recebido_em));add('Formulário',r.tipo_rotulo);add('Etapa',stages[r.etapa]||r.etapa);
    add('Contato',r.contato);add('Retorno por',[intakeChannels[r.canal_retorno]||r.canal_retorno,intakeContactTimes[r.horario_retorno]||r.horario_retorno].filter(Boolean).join(' · '));
    add('Cidade ou região',r.regiao);add('Organização',r.organizacao);add('Tipo de apoio',r.servico_nome);add('Prioridade',priorities[r.prioridade]||r.prioridade);
    add('Responsável',r.responsavel_nome);add('Destino',r.destino);add('Próximo passo',r.proxima_acao);add('Concluído em',dateBR(r.concluido_em));
    card.append(dl);
    if(r.mensagem){const m=el('div',undefined,'rel-message');m.append(el('strong','Mensagem enviada'),el('p',r.mensagem));card.append(m);}
    const answers=el('div',undefined,'rel-answers');answers.append(el('strong','Respostas do formulário'));appendIntakeAnswers(answers,r.dados_formulario);card.append(answers);
    sec.append(card);
   }
   page.append(sec);
  }
  if(data.itens_truncados)page.append(el('p','A lista mostra os primeiros 2.000 pedidos. Os totais acima consideram todos.','rel-note'));
  page.append(el('p',data.criterio,'rel-note'));
  if(data.com_nomes)page.append(el('p',data.completo?'Documento interno com dados pessoais das pessoas atendidas. Use só para organizar o apoio, guarde com cuidado e descarte depois.':'Documento interno com nomes de pessoas atendidas. Guarde e descarte com cuidado.','rel-note rel-private'));
  sheet.append(bar,page);document.body.append(sheet);document.documentElement.classList.add('rel-open');
  sheet.addEventListener('keydown',event=>{if(event.key==='Escape')closeSheet();});
  print.focus();
 }
 function closeSheet(){sheet?.remove();sheet=null;document.documentElement.classList.remove('rel-open');root.querySelector('#crm-report-open').focus();}
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  let period;try{period=reportPeriod(form.elements.modo.value,{mes:form.elements.mes.value,ano:form.elements.ano.value,inicio:form.elements.inicio.value,fim:form.elements.fim.value});}catch(error){status.textContent=error.message;return;}
  status.textContent='Gerando o relatório…';
  try{
   const detail=form.elements.detalhe.value;
   const query=new URLSearchParams({inicio:period.inicio,fim:period.fim,...(detail==='nomes'?{nomes:'1'}:detail==='completo'?{completo:'1'}:{})});
   const response=await fetch('/api/admin/crm/relatorio?'+query,{cache:'no-store'});const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Não foi possível gerar o relatório.');
   lastData=data;lastTitle=period.titulo;dialog.close();render(data,period.titulo);
  }catch(error){status.textContent=error.message;}
 });
 return {render:(data,title)=>render(data,title||lastTitle)};
}
