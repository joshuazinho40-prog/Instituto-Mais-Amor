// Operational foundation: events are stored separately from legacy/manual impact totals.
// These team records are operational metadata; they do not grant account access.
const opsSupportStages=['recebido','em_acolhimento','em_analise','encaminhado','agendado','concluido','lista_espera','arquivado'];
const opsVolunteerStages=['interessado','em_avaliacao','aprovado','vinculado','ativo','inativo'];
// The agenda can assign an area even when no individual has been named.
const opsResponsibleAreas = [
 [1, 'Fonoaudiologia'],
 [2, 'Terapia ocupacional'],
 [3, 'Fisioterapia'],
 [4, 'Psicologia'],
 [5, 'Psicopedagogia'],
 [6, 'Educação e oficinas'],
 [7, 'Equipe administrativa'],
 [8, 'Equipe de ação social']
].map(([code, nome]) => ({id: 'ec5e780b-4d9c-449a-9abf-' + String(code).padStart(12, '0'), nome}));

// Collective assignments use stable references that are excluded from the staff roster.
function opsResponsibleArea(id){
 return opsResponsibleAreas.find(area=>area.id===id);
}
function opsInsertResponsibleArea(env,area,now){
 return env.DB.prepare(
  "INSERT INTO op_profissionais(id,nome,funcao,ativo,somente_agenda,criado_em,atualizado_em) VALUES (?,?,'Área ou equipe',0,1,?,?) ON CONFLICT(id) DO NOTHING"
 ).bind(area.id,area.nome,now,now);
}

const opsSessionStates=['agendado','realizado','cancelado','falta'];
const opsEligibleVolunteerStages=['aprovado','vinculado','ativo'];
const opsUUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
class OpsInputError extends Error {constructor(message,status=400){super(message);this.status=status;}}
function opsAssert(condition,message,status=400){if(!condition)throw new OpsInputError(message,status);}
function opsString(value,max,min=0){return typeof value==='string'&&value.trim().length>=min&&value.length<=max;}
function opsOptional(value){return value===undefined||value===null||value===''?null:value;}
function opsSafeID(value,label,required=false){const id=opsOptional(value);opsAssert(!required||id,'Informe '+label+'.');opsAssert(id===null||(typeof id==='string'&&opsUUID.test(id)),'Confira '+label+'.');return id;}
function opsText(value,max,label,min=0){const text=value===undefined?'':value;opsAssert(opsString(text,max,min),'Confira '+label+'.');return text.trim();}
// The institute reports dates in Brasília time (UTC-03), including month boundaries.
function opsMonth(value=new Date()){return new Date(new Date(value).getTime()-3*60*60*1000).toISOString().slice(0,7);}
function opsPeriod(value){opsAssert(typeof value==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(value),'Período inválido.');return value;}
async function opsBody(req){const raw=await req.text();opsAssert(raw.length<=14000,'Dados muito longos.',413);let body;try{body=JSON.parse(raw);}catch{throw new OpsInputError('Envie dados válidos.');}opsAssert(body&&typeof body==='object'&&!Array.isArray(body),'Envie um registro válido.');return body;}
async function opsRow(env,table,id,label){if(!id)return null;const row=await env.DB.prepare('SELECT * FROM '+table+' WHERE id=?').bind(id).first();opsAssert(row,label+' não encontrado.',400);return row;}
async function opsExisting(env,table,id){if(!id)return null;const row=await env.DB.prepare('SELECT * FROM '+table+' WHERE id=?').bind(id).first();opsAssert(row,'O registro que você tentou alterar não foi encontrado.',404);return row;}
function opsAudit(env,req,action,id,now,condition='',bindings=[]){
 const sql='INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,?'+condition;
 return env.DB.prepare(sql).bind(crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),action,id,now,...bindings);
}
async function opsSave(env,req,table,id,values,action,{before=[],after=[],existing=null}={}){
 const previousTime=Date.parse(existing?.atualizado_em)||0;
 const now=new Date(Math.max(Date.now(),previousTime+1)).toISOString();
 const keys=Object.keys(values),fields=Object.values(values);
 let save;
 if(existing){
  const assignments=[...keys,'atualizado_em'].map(key=>key+'=?').join(',');
  save=env.DB.prepare('UPDATE '+table+' SET '+assignments+' WHERE id=?').bind(...fields,now,id);
 }else{
  const columns=['id',...keys,'criado_em','atualizado_em'];
  const marks=columns.map(()=>'?').join(',');
  const updates=[...keys,'atualizado_em'].map(key=>key+'=excluded.'+key).join(',');
  save=env.DB.prepare('INSERT INTO '+table+'('+columns.join(',')+') VALUES('+marks+') ON CONFLICT(id) DO UPDATE SET '+updates).bind(id,...fields,now,now);
 }
 const audit=existing
  ?opsAudit(env,req,action,id,now,' WHERE EXISTS(SELECT 1 FROM '+table+' WHERE id=?)',[id])
  :opsAudit(env,req,action,id,now);
 const result=await env.DB.batch([...before,save,...after,audit]);
 opsAssert(!existing||result[before.length].meta.changes===1,'O registro já foi excluído da agenda.',404);
 return json({ok:true,id});
}
async function opsReferences(env,b,{requireProfessional=false,beneficiary=false,existingProfessional=null}={}){
 const result={cadastro_id:opsSafeID(b.cadastro_id,'o cadastro relacionado',beneficiary),projeto_id:opsSafeID(b.projeto_id,'o projeto interno'),profissional_id:opsSafeID(b.profissional_id,'o profissional responsável',requireProfessional),projeto_publico_id:opsOptional(b.projeto_publico_id)};
 if(result.cadastro_id){const person=await opsRow(env,'cadastros',result.cadastro_id,'Cadastro');opsAssert(['pessoa','acolhimento','contato'].includes(person.tipo),'Escolha uma pessoa, um acolhimento ou um contato para receber o apoio.');}
 await opsRow(env,'projetos_gestao',result.projeto_id,'Projeto interno');
 if(result.projeto_publico_id){opsAssert(opsString(result.projeto_publico_id,80,1),'Confira o projeto do site.');await opsRow(env,'projetos_publicos',result.projeto_publico_id,'Projeto do site');}
 if(result.profissional_id){const staff=await opsRow(env,'op_profissionais',result.profissional_id,'Profissional');opsAssert(!staff.somente_agenda,'Escolha um profissional cadastrado.');opsAssert(staff.ativo===1||result.profissional_id===existingProfessional,'O profissional selecionado está inativo. Escolha uma pessoa ativa da equipe.');}
 return result;
}
async function confirmedMetrics(env,period){
 const people=await env.DB.prepare("SELECT count(DISTINCT cadastro_id) AS pessoas_atendidas,count(*) AS atividades_realizadas FROM op_agenda WHERE situacao='realizado' AND strftime('%Y-%m',data_hora,'-3 hours')=?").bind(period).first();
 const volunteers=await env.DB.prepare("SELECT count(DISTINCT v.cadastro_id) AS voluntarios_ativos FROM op_agenda_voluntarios p JOIN op_agenda a ON a.id=p.agenda_id JOIN op_voluntarios v ON v.id=p.voluntario_id WHERE a.situacao='realizado' AND p.aprovado_na_sessao=1 AND strftime('%Y-%m',a.data_hora,'-3 hours')=?").bind(period).first();
 return{pessoas_atendidas:people?.pessoas_atendidas||0,atividades_realizadas:people?.atividades_realizadas||0,voluntarios_ativos:volunteers?.voluntarios_ativos||0};
}
const opsCalendarCategories = ['evento','compromisso','ocasiao','fato','outro'];
const opsCalendarStates = ['planejado','realizado','cancelado'];
// Keep confirmed visits and records referenced by the CRM in their history.
const opsCanDeleteSession = "a.situacao IN ('agendado','cancelado') AND NOT EXISTS(SELECT 1 FROM crm_realizacoes r WHERE r.agenda_id=a.id)";

async function opsAgendaRows(env, start, end){
 const period = start ? ' WHERE a.data_hora>=? AND a.data_hora<?' : '';
 const order = start ? ' ORDER BY a.data_hora,a.id' : ' ORDER BY a.data_hora DESC LIMIT 500';
 const query = env.DB.prepare(`SELECT a.id,a.apoio_id,a.cadastro_id,a.projeto_id,a.projeto_publico_id,a.profissional_id,a.data_hora,a.duracao_minutos,a.tipo,a.situacao,a.notas,a.criado_em,a.atualizado_em,c.nome AS cadastro_nome,p.titulo AS projeto_titulo,pp.titulo AS projeto_publico_titulo,e.nome AS profissional_nome,
  (${opsCanDeleteSession}) AS pode_excluir,
  (SELECT json_group_array(v.voluntario_id) FROM op_agenda_voluntarios v WHERE v.agenda_id=a.id) AS participantes
  FROM op_agenda a JOIN cadastros c ON c.id=a.cadastro_id
  LEFT JOIN projetos_gestao p ON p.id=a.projeto_id LEFT JOIN projetos_publicos pp ON pp.id=a.projeto_publico_id
  JOIN op_profissionais e ON e.id=a.profissional_id`+period+order);
 const {results} = await (start ? query.bind(start+'T03:00:00.000Z',end+'T03:00:00.000Z') : query).all();
 return results.map(({participantes,...row})=>({...row,voluntarios_ids:JSON.parse(participantes)}));
}

async function opsCalendar(env,month){
 const now = new Date(Date.now()-3*60*60*1000).toISOString().slice(0,10);
 const start = month+'-01', end = new Date(Date.UTC(+month.slice(0,4),+month.slice(5),1)).toISOString().slice(0,10);
 const rows = async (from,to) => {
  const [sessions,records,{map:publicMap}]=await Promise.all([
   opsAgendaRows(env,from,to),
   env.DB.prepare('SELECT * FROM op_calendario WHERE data_local>=? AND data_local<? ORDER BY data_local,hora_local,id').bind(from,to).all(),
   agendaPublicMap(env)
  ]);
  const counts=await agendaSignupCounts(env,Object.keys(publicMap));
  return [
   ...sessions.map(row=>{
    const date = new Date(Date.parse(row.data_hora)-3*60*60*1000).toISOString();
    return {...row,categoria:'atendimento',titulo:row.tipo,data_local:date.slice(0,10),hora_local:date.slice(11,16)};
   }),
   ...records.results.map(row=>({...row,publico:Object.hasOwn(publicMap,row.id),vagas:publicMap[row.id]?.vagas||0,inscritos:counts[row.id]||0}))
  ];
 };
 const todayEnd = new Date(Date.parse(now+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const currentMonth = now.startsWith(month);
 const [items,todayRows]=await Promise.all([rows(start,end),currentMonth?null:rows(now,todayEnd)]);
 const hoje = (todayRows||items).filter(row=>row.data_local===now&&['planejado','agendado'].includes(row.situacao));
 return json({mes:month,data_atual:now,items,hoje,areas_responsaveis:opsResponsibleAreas});
}

async function opsSaveCalendar(req,env,body,id){
 const date = body.data_local;
 opsAssert(typeof date==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'Informe uma data válida.');
 const hour=opsText(body.hora_local,5,'o horário');
 opsAssert(!hour||/^([01]\d|2[0-3]):[0-5]\d$/.test(hour),'Informe um horário válido.');
 opsAssert(opsCalendarCategories.includes(body.categoria),'Escolha uma categoria válida.');
 opsAssert(opsCalendarStates.includes(body.situacao),'Escolha uma situação válida.');
 const title=opsText(body.titulo,120,'o título',2);
 const place=opsText(body.local,180,'o local');
 const notes=opsText(body.descricao,1000,'os detalhes');
 const now=new Date().toISOString();
 const bindings=[title,body.categoria,date,hour,place,notes,body.situacao];
 const createdID=opsSafeID(body.criar_id,'o identificador do cadastro');
 opsAssert(!createdID||!body.id,'Escolha uma única operação para o evento.');
 let statement;
 if(body.id){
  await opsExisting(env,'op_calendario',id);
  opsAssert(Number.isSafeInteger(body.versao)&&body.versao>=1,'Reabra o item antes de salvar.');
  statement=env.DB.prepare('UPDATE op_calendario SET titulo=?,categoria=?,data_local=?,hora_local=?,local=?,descricao=?,situacao=?,versao=versao+1,atualizado_em=? WHERE id=? AND versao=?').bind(...bindings,now,id,body.versao);
 }else{
  id=createdID||id;
  statement=env.DB.prepare(`INSERT INTO op_calendario(id,titulo,categoria,data_local,hora_local,local,descricao,situacao,criado_em,atualizado_em)
   SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM auditoria WHERE registro_id=? AND acao='excluir_item_calendario')
   ON CONFLICT(id) DO NOTHING`).bind(id,...bindings,now,now,id);
 }
 const audit=opsAudit(env,req,'salvar_item_calendario',id,now,' WHERE changes()=1');
 const [result]=await env.DB.batch([statement,audit]);
 opsAssert(!body.id||result.meta.changes===1,'Este item foi alterado. Feche a ficha e abra novamente para ver a versão atual.',409);
 if(body.publico!==undefined){
  const publico=body.publico===true||body.publico==='on';
  const vagas=body.vagas===undefined||body.vagas===''?0:Number(body.vagas);
  opsAssert(Number.isInteger(vagas)&&vagas>=0&&vagas<=500,'Informe as vagas com um número de 0 a 500.');
  await agendaSetPublic(env,id,publico,vagas);
 }
 return json({ok:true,id});
}

async function opsDeleteCalendarEntry(req,env,route){
 const body=await opsBody(req);
 const id=opsSafeID(body.id,'o item da agenda',true);
 const session=route==='agenda';
 let statement;
 if(session){
  const updated=body.atualizado_em;
  opsAssert(opsString(updated,100,1),'Reabra o atendimento antes de excluir.');
  statement=env.DB.prepare('DELETE FROM op_agenda AS a WHERE a.id=? AND a.atualizado_em=? AND '+opsCanDeleteSession).bind(id,updated);
 }else{
  opsAssert(Number.isSafeInteger(body.versao)&&body.versao>=1,'Reabra o item antes de excluir.');
  statement=env.DB.prepare('DELETE FROM op_calendario WHERE id=? AND versao=?').bind(id,body.versao);
 }
 const action=session?'excluir_atendimento_agenda':'excluir_item_calendario';
 const audit=opsAudit(env,req,action,id,new Date().toISOString(),' WHERE changes()=1');
 const [result]=await env.DB.batch([statement,audit]);
 if(result.meta.changes===0){
  await opsExisting(env,session?'op_agenda':'op_calendario',id);
  const message=session
   ?'O atendimento foi alterado ou faz parte do histórico do CRM. Reabra a ficha para conferir.'
   :'Este item foi alterado. Reabra a ficha para ver a versão atual.';
  throw new OpsInputError(message,409);
 }
 return json({ok:true,id});
}

// Agenda pública: a equipe marca itens do calendário para aparecer no site.
// A marcação fica em configuracao_site ('agenda_publica'), sem coluna nova no banco.
// Inscrições entram na Central como cadastro de voluntariado, com a ação nas respostas originais.
const agendaFormVersion='agenda-acao-2026-12';
async function agendaPublicMap(env){const row=await env.DB.prepare('SELECT dados,atualizado_em FROM configuracao_site WHERE id=?').bind('agenda_publica').first();let map={};try{map=row?JSON.parse(row.dados):{};}catch{map={};}return{map:map&&typeof map==='object'&&!Array.isArray(map)?map:{},versao:row?.atualizado_em||''};}
async function agendaSetPublic(env,id,publico,vagas){
 for(let attempt=0;attempt<3;attempt++){
  const {map,versao}=await agendaPublicMap(env),now=new Date().toISOString();
  if(publico)map[id]={vagas};else delete map[id];
  const stmt=versao?env.DB.prepare('UPDATE configuracao_site SET dados=?,atualizado_em=? WHERE id=? AND atualizado_em=?').bind(JSON.stringify(map),now,'agenda_publica',versao):env.DB.prepare('INSERT INTO configuracao_site(id,dados,atualizado_em) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind('agenda_publica',JSON.stringify(map),now);
  const result=await stmt.run();if(result?.meta?.changes)return;
 }
 throw new OpsInputError('A agenda pública mudou em outra tela. Tente salvar de novo.',409);
}
async function agendaSignupCounts(env,ids){
 if(!ids.length)return{};
 const rows=(await env.DB.prepare("SELECT dados_formulario FROM cadastros WHERE formulario_versao=? AND situacao<>'arquivado'").bind(agendaFormVersion).all()).results;
 const counts={};for(const row of rows){try{const id=JSON.parse(row.dados_formulario).acao_agenda;if(ids.includes(id))counts[id]=(counts[id]||0)+1;}catch{}}
 return counts;
}
async function agendaPublicItems(env){
 const today=new Date(Date.now()-3*3600000).toISOString().slice(0,10);
 const {map}=await agendaPublicMap(env),ids=Object.keys(map);if(!ids.length)return[];
 const rows=(await env.DB.prepare("SELECT id,titulo,data_local,hora_local,local,descricao FROM op_calendario WHERE situacao='planejado' AND data_local>=? AND id IN ("+ids.map(()=>'?').join(',')+') ORDER BY data_local,hora_local,id LIMIT 30').bind(today,...ids).all()).results;
 const counts=await agendaSignupCounts(env,rows.map(r=>r.id));
 return rows.map(r=>{const vagas=map[r.id]?.vagas||0,inscritos=counts[r.id]||0;return{id:r.id,titulo:r.titulo,data:r.data_local,hora:r.hora_local,local:r.local,descricao:r.descricao,vagas,vagas_restantes:vagas?Math.max(0,vagas-inscritos):null};});
}
async function agendaSignup(req,env){
 opsAssert(sameOrigin(req),'Origem não permitida.',403);
 const raw=await req.text();opsAssert(raw.length<=3000,'Mensagem muito longa.',413);let b;try{b=JSON.parse(raw);}catch{b=null;}
 opsAssert(b&&typeof b==='object','Envie dados válidos.');
 if(b.website)return json({error:'Não foi possível enviar.'},400);
 opsAssert(b.ciente===true,'Confirme a ciência de privacidade para se inscrever.');
 const nome=opsText(b.nome,100,'o nome',2),contato=opsText(b.contato,150,'o contato',5),recado=opsText(b.mensagem??'',400,'o recado');
 const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contato),digits=contato.replace(/\D/g,'');
 opsAssert(email||(/^\+?[\d\s()\-]{10,25}$/.test(contato)&&digits.length>=10&&digits.length<=15),'Informe um telefone com DDD ou um e-mail válido.');
 opsAssert(typeof b.acao_id==='string'&&b.acao_id.length<=80,'Escolha uma ação da agenda.');
 const item=(await agendaPublicItems(env)).find(i=>i.id===b.acao_id);
 opsAssert(item,'Esta ação não está mais aberta para inscrição.',404);
 opsAssert(item.vagas_restantes!==0,'As vagas desta ação já foram preenchidas. Veja outras datas na agenda.',409);
 const bucket=Math.floor(Date.now()/600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('agenda:'+ip+':'+bucket));const key=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const hit=await env.DB.prepare('INSERT INTO limites(chave,quantidade,expira_em) VALUES(?,1,?) ON CONFLICT(chave) DO UPDATE SET quantidade=limites.quantidade+1 RETURNING quantidade').bind(key,Date.now()+1200000).first();
 opsAssert(hit.quantidade<=5,'Aguarde alguns minutos antes de enviar novamente.',429);
 const id=crypto.randomUUID(),now=new Date().toISOString(),data=item.data.split('-').reverse().join('/');
 const mensagem=('Inscrição para a ação "'+item.titulo+'" em '+data+(item.hora?' às '+item.hora:'')+'.'+(recado?' Recado: '+recado:'')).slice(0,600);
 const answers={acao_titulo:item.titulo,acao_data:data,acao_hora:item.hora||'Não informado',acao_agenda:item.id};
 await env.DB.prepare("INSERT INTO cadastros(id,tipo,nome,contato,organizacao,mensagem,situacao,notas,privacidade_versao,criado_em,atualizado_em,perfil,regiao,canal_retorno,horario_retorno,formulario_versao,dados_formulario) VALUES(?,'voluntariado',?,?,'',?,'novo','',?,?,?,'voluntario','',?,'',?,?)")
  .bind(id,nome,contato,mensagem,'2026-12-07',now,now,email?'email':'whatsapp',agendaFormVersion,JSON.stringify(answers)).run();
 env.NOTIFY_NEW_REQUEST?.({tipo:'voluntariado',codigo:id.slice(0,8).toUpperCase()})?.catch?.(()=>{});
 return json({ok:true,protocolo:id},201);
}
async function handleOperationsPublic(req,env,path){
 if(path==='/api/agenda'&&req.method==='GET')return json({acoes:await agendaPublicItems(env)});
 if(path==='/api/agenda/inscricao'){if(req.method!=='POST')return json({error:'Método não permitido.'},405);try{return await agendaSignup(req,env);}catch(error){if(error instanceof OpsInputError)return json({error:error.message},error.status);throw error;}}
 if(path!=='/api/impacto-confirmado'||req.method!=='GET')return;
 try{const period=opsPeriod(new URL(req.url).searchParams.get('periodo')||opsMonth());return json({periodo:period,...await confirmedMetrics(env,period),criterio:'Somente atividades marcadas como realizadas. Cadastros distintos no período. Estes números não incluem bases manuais ou registros operacionais antigos.'});}catch(error){if(error instanceof OpsInputError)return json({error:error.message},error.status);throw error;}
}
async function handleOperationsAdmin(req,env,path,url){
 const route=path.replace('/api/admin/operacao-','');if(!['equipe','familias','apoios','voluntarios','agenda','calendario','resumo','pendencias'].includes(route)||!path.startsWith('/api/admin/operacao-'))return;
 if(!admin(req))return json({error:'Acesso restrito à administração.'},403);if(req.method!=='GET'&&!sameOrigin(req))return json({error:'Origem não permitida.'},403);
 if(route==='familias')return json({error:'Consulta não encontrada.'},404);
 try{
  if(req.method==='GET'){
   if(route==='equipe')return json({items:(await env.DB.prepare('SELECT * FROM op_profissionais WHERE somente_agenda=0 ORDER BY ativo DESC,nome LIMIT 500').all()).results});
   if(route==='apoios')return json({items:(await env.DB.prepare('SELECT a.id,a.cadastro_id,a.projeto_id,a.projeto_publico_id,a.profissional_id,a.etapa,a.proxima_acao,a.notas,a.criado_em,a.atualizado_em,c.nome AS cadastro_nome,p.titulo AS projeto_titulo,pp.titulo AS projeto_publico_titulo,e.nome AS profissional_nome FROM op_apoios a JOIN cadastros c ON c.id=a.cadastro_id LEFT JOIN projetos_gestao p ON p.id=a.projeto_id LEFT JOIN projetos_publicos pp ON pp.id=a.projeto_publico_id LEFT JOIN op_profissionais e ON e.id=a.profissional_id ORDER BY a.atualizado_em DESC LIMIT 500').all()).results});
   if(route==='voluntarios')return json({items:(await env.DB.prepare('SELECT v.*,c.nome AS cadastro_nome,p.titulo AS projeto_titulo,pp.titulo AS projeto_publico_titulo,e.nome AS profissional_nome FROM op_voluntarios v JOIN cadastros c ON c.id=v.cadastro_id LEFT JOIN projetos_gestao p ON p.id=v.projeto_id LEFT JOIN projetos_publicos pp ON pp.id=v.projeto_publico_id LEFT JOIN op_profissionais e ON e.id=v.profissional_id ORDER BY v.atualizado_em DESC LIMIT 500').all()).results});
   if(route==='agenda'){
    const month=url.searchParams.get('mes');
    if(month!==null)return await opsCalendar(env,opsPeriod(month));
    return json({areas_responsaveis:opsResponsibleAreas,items:await opsAgendaRows(env)});
   }
   if(route==='pendencias'){
    const apoios=(await env.DB.prepare("SELECT c.id AS cadastro_id,c.nome,c.contato,c.criado_em FROM cadastros c WHERE c.tipo='acolhimento' AND c.situacao<>'arquivado' AND NOT EXISTS(SELECT 1 FROM op_apoios a WHERE a.cadastro_id=c.id) ORDER BY c.criado_em DESC LIMIT 500").all()).results;
    const voluntarios=(await env.DB.prepare("SELECT c.id AS cadastro_id,c.nome,c.contato,c.criado_em FROM cadastros c WHERE c.tipo='voluntariado' AND c.situacao<>'arquivado' AND NOT EXISTS(SELECT 1 FROM op_voluntarios v WHERE v.cadastro_id=c.id) ORDER BY c.criado_em DESC LIMIT 500").all()).results;return json({apoios,voluntarios});
   }
   if(route==='resumo'){
    const period=opsPeriod(url.searchParams.get('periodo')||opsMonth());const supports=(await env.DB.prepare('SELECT etapa,count(*) AS total FROM op_apoios GROUP BY etapa').all()).results;const volunteers=(await env.DB.prepare('SELECT etapa,count(*) AS total FROM op_voluntarios GROUP BY etapa').all()).results;const sessions=(await env.DB.prepare('SELECT situacao,count(*) AS total FROM op_agenda GROUP BY situacao').all()).results;return json({periodo:period,apoios:supports,voluntarios:volunteers,agenda:sessions,profissionais:await env.DB.prepare('SELECT count(*) AS total,COALESCE(SUM(ativo),0) AS ativos FROM op_profissionais WHERE somente_agenda=0').first(),confirmados:await confirmedMetrics(env,period)});
   }
  }
  if(req.method==='DELETE'&&['agenda','calendario'].includes(route))return await opsDeleteCalendarEntry(req,env,route);
  if(req.method!=='POST')return json({error:'Método não permitido.'},405);
  if(['resumo','pendencias'].includes(route))return json({error:'Método não permitido.'},405);
  const b=await opsBody(req),id=opsSafeID(b.id,'o identificador')||crypto.randomUUID();
  if(route==='equipe'){
   const currentStaff=await opsExisting(env,'op_profissionais',b.id);opsAssert(!currentStaff?.somente_agenda,'As áreas da agenda não são cadastros de profissionais.');const values={nome:opsText(b.nome,120,'o nome',2),funcao:opsText(b.funcao,120,'a função',2),email:opsText(b.email,150,'o e-mail'),disponibilidade:opsText(b.disponibilidade,600,'a disponibilidade'),ativo:b.ativo};opsAssert(typeof values.ativo==='boolean','Informe se o profissional está ativo.');opsAssert(!values.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email),'Informe um e-mail válido.');values.ativo=values.ativo?1:0;return await opsSave(env,req,'op_profissionais',id,values,'salvar_profissional');
  }
  if(route==='apoios'){
   await opsExisting(env,'op_apoios',b.id);opsAssert(opsSupportStages.includes(b.etapa),'Escolha uma etapa válida para o apoio.');const refs=await opsReferences(env,b,{beneficiary:true,requireProfessional:b.etapa==='agendado'});const values={...refs,etapa:b.etapa,proxima_acao:opsText(b.proxima_acao,300,'a próxima ação'),notas:opsText(b.notas,600,'as anotações')};return await opsSave(env,req,'op_apoios',id,values,'salvar_acompanhamento_apoio');
  }
  if(route==='voluntarios'){
   await opsExisting(env,'op_voluntarios',b.id);opsAssert(opsVolunteerStages.includes(b.etapa),'Escolha uma etapa válida para o voluntariado.');const cadastro=opsSafeID(b.cadastro_id,'a inscrição de voluntariado',true),signup=await opsRow(env,'cadastros',cadastro,'Cadastro');opsAssert(signup.tipo==='voluntariado','Escolha uma inscrição de voluntariado.');const duplicate=await env.DB.prepare('SELECT id FROM op_voluntarios WHERE cadastro_id=? AND id<>?').bind(cadastro,id).first();opsAssert(!duplicate,'Esta inscrição já possui acompanhamento. Abra o registro existente para alterar.',409);
   const refs=await opsReferences(env,{...b,cadastro_id:null});opsAssert(!['vinculado','ativo'].includes(b.etapa)||refs.projeto_id||refs.projeto_publico_id,'Vincule o voluntário a um projeto antes de marcar como vinculado ou ativo.');const values={cadastro_id:cadastro,projeto_id:refs.projeto_id,projeto_publico_id:refs.projeto_publico_id,profissional_id:refs.profissional_id,etapa:b.etapa,disponibilidade:opsText(b.disponibilidade,600,'a disponibilidade'),notas:opsText(b.notas,600,'as anotações')};return await opsSave(env,req,'op_voluntarios',id,values,'salvar_acompanhamento_voluntario');
  }
  if(route==='calendario')return await opsSaveCalendar(req,env,b,id);
  if(route==='agenda'){
   const old=await opsExisting(env,'op_agenda',b.id);
   const area=opsResponsibleArea(b.profissional_id);
   const refs=await opsReferences(env,area?{...b,profissional_id:null}:b,{
    beneficiary:true,requireProfessional:!area,existingProfessional:old?.profissional_id
   });
   if(area)refs.profissional_id=area.id;
   const supportID=opsSafeID(b.apoio_id,'a solicitação relacionada');const support=await opsRow(env,'op_apoios',supportID,'Solicitação');
   if(support){opsAssert(support.cadastro_id===refs.cadastro_id,'A pessoa selecionada não corresponde à solicitação de apoio.');for(const key of ['projeto_id','projeto_publico_id',...(area||opsResponsibleArea(support.profissional_id)?[]:['profissional_id'])]){if(support[key]&&refs[key])opsAssert(support[key]===refs[key],'O vínculo '+key.replaceAll('_',' ')+' difere da solicitação. Corrija o vínculo antes de agendar.');if(!refs[key]&&support[key])refs[key]=support[key];}opsAssert(support.etapa!=='arquivado','Reabra a solicitação de apoio antes de vincular uma atividade.');}
   opsAssert(typeof b.data_hora==='string'&&/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(b.data_hora)&&Number.isFinite(Date.parse(b.data_hora)),'Informe uma data e horário válidos com fuso horário.');const datePart=b.data_hora.slice(0,10);opsAssert(new Date(datePart+'T00:00:00Z').toISOString().slice(0,10)===datePart,'Informe uma data de calendário válida.');const when=new Date(b.data_hora).toISOString();opsAssert(opsSessionStates.includes(b.situacao),'Escolha uma situação válida para a atividade.');opsAssert(b.situacao!=='realizado'||Date.parse(when)<=Date.now(),'Uma atividade futura não pode ser marcada como realizada.');opsAssert(Number.isSafeInteger(b.duracao_minutos)&&b.duracao_minutos>=1&&b.duracao_minutos<=480,'A duração precisa ser de 1 a 480 minutos.');
   opsAssert(Array.isArray(b.voluntarios_ids)&&b.voluntarios_ids.length<=30&&b.voluntarios_ids.every(v=>typeof v==='string'&&opsUUID.test(v)),'Confira os voluntários participantes.');const volunteerIDs=[...new Set(b.voluntarios_ids)];const oldLinks=old?(await env.DB.prepare('SELECT voluntario_id FROM op_agenda_voluntarios WHERE agenda_id=?').bind(id).all()).results.map(row=>row.voluntario_id):[];
   for(const vid of volunteerIDs){const volunteer=await opsRow(env,'op_voluntarios',vid,'Acompanhamento de voluntariado');opsAssert(opsEligibleVolunteerStages.includes(volunteer.etapa)||(!!old&&oldLinks.includes(vid)),'A participação exige um voluntário aprovado, vinculado ou ativo.');for(const key of ['projeto_id','projeto_publico_id'])if(volunteer[key]&&refs[key])opsAssert(volunteer[key]===refs[key],'Um dos voluntários está vinculado a outro projeto.');}
   // Correcting the same session replaces its participants; it never creates a second occurrence.
   // Materialize the chosen area in the same transaction as the activity.
   // Keep this reference out of professional rosters, assignments, and counts.
   const before=area?[opsInsertResponsibleArea(env,area,new Date().toISOString())]:[];
   const after=[env.DB.prepare('DELETE FROM op_agenda_voluntarios WHERE agenda_id=?').bind(id),...volunteerIDs.map(vid=>env.DB.prepare('INSERT INTO op_agenda_voluntarios(agenda_id,voluntario_id,aprovado_na_sessao) SELECT ?,?,1 WHERE EXISTS(SELECT 1 FROM op_agenda WHERE id=?)').bind(id,vid,id))];const values={apoio_id:supportID,...refs,data_hora:when,duracao_minutos:b.duracao_minutos,tipo:opsText(b.tipo,120,'o tipo de atividade',2),situacao:b.situacao,notas:opsText(b.notas,600,'as anotações')};return await opsSave(env,req,'op_agenda',id,values,'salvar_atividade_agendada',{before,after,existing:old});
  }
 }catch(error){if(error instanceof OpsInputError)return json({error:error.message},error.status);throw error;}
}
