// CRM extension: shared operational cases, explicitly reconciled identities and confirmed events.
// This module does not create tables, grant logins, dispatch messages or guess identities.
const crmUUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const crmStages=['recebido','em_acolhimento','em_analise','orientado','aguardando_retorno','encaminhado','agendado','concluido','lista_espera','arquivado'];
// Etapas que a equipe escolhe à mão (com motivo). Encaminhado, Agendado, Concluído e Cancelado têm ações próprias.
const crmManualStages={em_analise:'Aguardando contato',em_acolhimento:'Em acolhimento',orientado:'Orientado',aguardando_retorno:'Aguardando retorno',lista_espera:'Lista de espera'};
const crmReplyTemplates={recebido:'Recebemos seu pedido',informacoes:'Pedido de mais informações',encaminhado:'Aviso de encaminhamento',concluido:'Aviso de conclusão',livre:'Mensagem livre'};
const crmReplyChannels={whatsapp:'WhatsApp',email:'E-mail',telefone:'Ligação'};
const crmPriorities=['baixa','normal','alta','urgente'];
const crmReferralStates={
 aguardando:'Aguardando retorno',aceito:'Aceito pelo destino',recusado:'Recusado pelo destino',
 concluido:'Concluído',cancelado:'Cancelado',
};
const crmReferralChannels={
 interno:'Repasse interno',whatsapp:'WhatsApp',telefone:'Ligação',email:'E-mail',presencial:'Presencial',outro:'Outro',
};
class CrmInputError extends Error{constructor(message,status=400){super(message);this.status=status;}}
function crmAssert(condition,message,status=400){if(!condition)throw new CrmInputError(message,status);}
function crmText(value,max,label,min=0){if(value===undefined||value===null)value='';crmAssert(typeof value==='string'&&value.length<=max&&value.trim().length>=min,'Confira '+label+'.');return value.trim();}
function crmID(value,label,required=false){const id=value===undefined||value===null||value===''?null:value;crmAssert(!required||id,'Informe '+label+'.');crmAssert(id===null||(typeof id==='string'&&crmUUID.test(id)),'Confira '+label+'.');return id;}
function crmBool(value,label,defaultValue=true){if(value===undefined)value=defaultValue;crmAssert(typeof value==='boolean','Confira '+label+'.');return value?1:0;}
function crmEnum(value,allowed,label){crmAssert(allowed.includes(value),'Confira '+label+'.');return value;}
function crmToday(){return new Date(Date.now()-3*3600000).toISOString().slice(0,10);}
function crmPeriod(value){const period=value||crmToday().slice(0,7);crmAssert(typeof period==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(period),'Período inválido.');return period;}
function crmDate(value,label,required=false){if(value===undefined||value===null||value===''){crmAssert(!required,'Informe '+label+'.');return null;}crmAssert(typeof value==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value,'Confira '+label+'.');return value;}
function crmEmail(value){const email=crmText(value,150,'o e-mail').toLowerCase();crmAssert(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Informe um e-mail válido.');return email;}
function crmPhone(value){const raw=crmText(value,30,'o telefone');const phone=raw.replace(/[\s()+.-]/g,'');crmAssert(!raw||/^\d{10,15}$/.test(phone),'Informe telefone com DDD, usando de 10 a 15 números.');return phone;}
function crmContacts(value=[]){crmAssert(Array.isArray(value)&&value.length<=10,'Confira os contatos da pessoa.');const seen=new Set();return value.map(contact=>{crmAssert(contact&&typeof contact==='object','Confira os contatos.');const tipo=crmEnum(contact.tipo,['email','telefone'],'o tipo de contato'),valor=tipo==='email'?crmEmail(contact.valor):crmPhone(contact.valor);crmAssert(valor,'Preencha o contato ou remova a linha vazia.');const key=tipo+'|'+valor;crmAssert(!seen.has(key),'Há contatos repetidos.');seen.add(key);return{tipo,valor};});}
function crmIDs(value,label){crmAssert(Array.isArray(value)&&value.length<=100,'Confira '+label+'.');const ids=value.map(id=>crmID(id,label,true));crmAssert(new Set(ids).size===ids.length,'Há vínculos repetidos em '+label+'.');return ids;}
async function crmBody(req){const raw=await req.text();crmAssert(raw.length<=30000,'Dados muito longos.',413);let body;try{body=JSON.parse(raw);}catch{throw new CrmInputError('Envie dados válidos.');}crmAssert(body&&typeof body==='object'&&!Array.isArray(body),'Envie um registro válido.');return body;}
async function crmAll(env,sql,args=[]){return(await env.DB.prepare(sql).bind(...args).all()).results;}
async function crmRow(env,table,id,label,required=false){if(!id){crmAssert(!required,'Informe '+label+'.');return null;}const row=await env.DB.prepare('SELECT * FROM '+table+' WHERE id=?').bind(id).first();crmAssert(row&&(table!=='op_profissionais'||!row.somente_agenda),label+' não encontrado.',404);return row;}
function crmUpsert(env,table,id,values,now){const columns=['id',...Object.keys(values),'criado_em','atualizado_em'];return env.DB.prepare('INSERT INTO '+table+'('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+') ON CONFLICT(id) DO UPDATE SET '+[...Object.keys(values),'atualizado_em'].map(k=>k+'=excluded.'+k).join(',')).bind(id,...Object.values(values),now,now);}
function crmAudit(env,req,action,id,now){return env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),action,id,now);}
function crmMovement(env,req,caseID,type,text,now){return env.DB.prepare('INSERT INTO crm_movimentos(id,apoio_id,tipo,texto,ator,criado_em) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),caseID,type,text,req.headers.get('oai-authenticated-user-id'),now);}
async function crmWrite(env,req,id,statements,action,caseID,text,now=new Date().toISOString()){await env.DB.batch([...statements,crmAudit(env,req,action,id,now),...(caseID?[crmMovement(env,req,caseID,action,text,now)]:[])]);return json({ok:true,id,atualizado_em:now});}
const crmEvents=`WITH eventos AS (
 SELECT 'agenda:'||a.id AS evento_id,a.cadastro_id,date(a.data_hora,'-3 hours') AS data_ocorrencia,1 AS quantidade,'atendimento' AS tipo,'atendimento' AS unidade_medida FROM op_agenda a WHERE a.situacao='realizado' AND NOT EXISTS(SELECT 1 FROM crm_realizacoes r WHERE r.agenda_id=a.id)
 UNION ALL
 SELECT 'crm:'||r.id,a.cadastro_id,r.data_ocorrencia,r.quantidade,s.tipo,s.unidade_medida FROM crm_realizacoes r JOIN op_apoios a ON a.id=r.apoio_id JOIN crm_servicos s ON s.id=r.servico_id WHERE r.status='realizado' AND (r.agenda_id IS NULL OR EXISTS(SELECT 1 FROM op_agenda ag WHERE ag.id=r.agenda_id AND ag.situacao='realizado'))
)`;
async function crmImpactMetrics(env,period){period=crmPeriod(period);const totals=await env.DB.prepare(crmEvents+` SELECT count(DISTINCT m.pessoa_id) AS pessoas_apoiadas,count(*) AS atividades_realizadas,COALESCE(sum(CASE WHEN e.tipo='cesta' THEN e.quantidade ELSE 0 END),0) AS cestas_entregues,COALESCE(sum(CASE WHEN e.unidade_medida='peca' THEN e.quantidade ELSE 0 END),0) AS pecas_entregues,COALESCE(sum(CASE WHEN e.unidade_medida='item' THEN e.quantidade ELSE 0 END),0) AS itens_entregues,count(DISTINCT CASE WHEN m.pessoa_id IS NULL THEN e.cadastro_id END) AS cadastros_sem_identidade FROM eventos e LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=e.cadastro_id WHERE substr(e.data_ocorrencia,1,7)=?`).bind(period).first();return{periodo:period,...totals,criterio:'Somente entregas e atividades realizadas. Pessoas com identidade conciliada são contadas uma vez no mês. Cadastros ainda não conciliados ficam separados. Quantidade de cestas não é quantidade de pessoas. Encaminhamentos, inscrições e totais históricos manuais não são somados.'};}
const crmTrackLabels={
 novo:['recebido','Recebido','Seu pedido chegou e está na fila da equipe.'],
 recebido:['analise','Aguardando contato','A equipe leu o pedido e vai falar com você pelo canal que você escolheu.'],
 em_acolhimento:['analise','Em acolhimento','A equipe está conversando com você para entender como pode ajudar.'],
 em_analise:['analise','Aguardando contato','A equipe leu o pedido e vai falar com você pelo canal que você escolheu.'],
 aguardando_retorno:['analise','Aguardando retorno','A equipe está esperando uma resposta para continuar.'],
 orientado:['encaminhado','Orientado','A equipe já passou as orientações. Se precisar, fale com a equipe.'],
 encaminhado:['encaminhado','Encaminhado','O pedido foi encaminhado para quem pode atender. A equipe acompanha o retorno.'],
 agendado:['encaminhado','Encaminhado','O atendimento foi combinado. A equipe acompanha o retorno.'],
 lista_espera:['espera','Lista de espera','No momento não há vaga ou recurso disponível. O pedido continua registrado.'],
 concluido:['concluido','Concluído','O atendimento deste pedido foi concluído.'],
 arquivado:['encerrado','Cancelado','Este pedido foi encerrado. Se ainda precisar de apoio, envie um novo pedido.'],
};
const crmTrackTypes={acolhimento:'Pedido de apoio',voluntariado:'Inscrição de voluntariado',ajudante:'Oferta de ajuda',parcerias:'Proposta de parceria',contato:'Mensagem'};
function crmTrackContact(value){value=String(value||'').trim().toLowerCase();if(value.includes('@'))return{email:value};const digits=value.replace(/\D/g,'');return digits.length>=8?{digits:digits.slice(-9)}:null;}
function crmTrackMatches(stored,given){const a=crmTrackContact(stored),b=crmTrackContact(given);if(!a||!b)return false;if(a.email||b.email)return a.email===b.email;const n=Math.min(a.digits.length,b.digits.length);return n>=8&&a.digits.slice(-n)===b.digits.slice(-n);}
async function crmTrack(req,env){
 if(req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Origem não permitida.'},403);
 const raw=await req.text();crmAssert(raw.length<=1000,'Dados muito longos.',413);let b;try{b=JSON.parse(raw);}catch{b=null;}
 crmAssert(b&&typeof b.codigo==='string'&&typeof b.contato==='string'&&b.contato.length<=150,'Informe o código e o contato usados no pedido.');
 const code=b.codigo.trim().toLowerCase().replace(/^#/,'');crmAssert(/^[a-f0-9]{8}(-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})?$/.test(code),'O código tem 8 letras e números, como A1B2C3D4.');
 crmAssert(crmTrackContact(b.contato),'Informe o telefone com DDD ou o e-mail usado no pedido.');
 const bucket=Math.floor(Date.now()/600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('acompanhar:'+ip+':'+bucket));const key=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const hit=await env.DB.prepare('INSERT INTO limites(chave,quantidade,expira_em) VALUES(?,1,?) ON CONFLICT(chave) DO UPDATE SET quantidade=limites.quantidade+1 RETURNING quantidade').bind(key,Date.now()+1200000).first();
 crmAssert(hit.quantidade<=10,'Muitas consultas seguidas. Aguarde alguns minutos e tente de novo.',429);
 const rows=await crmAll(env,`SELECT c.id,c.tipo,c.contato,c.criado_em,COALESCE(a.atualizado_em,c.atualizado_em) AS atualizado_em,${crmRequestStage} AS etapa
  FROM cadastros c LEFT JOIN op_apoios a ON a.cadastro_id=c.id
  WHERE substr(c.id,1,8)=? AND ${crmSubmittedScope} ORDER BY a.atualizado_em DESC LIMIT 5`,[code.slice(0,8)]);
 const row=rows.find(r=>(code.length===8||r.id===code)&&crmTrackMatches(r.contato,b.contato));
 crmAssert(row,'Não encontramos um pedido com esse código e esse contato. Confira os dados ou fale com a equipe.',404);
 const [passo,rotulo,descricao]=crmTrackLabels[row.etapa]||crmTrackLabels.recebido;
 return json({codigo:row.id.slice(0,8).toUpperCase(),tipo:crmTrackTypes[row.tipo]||'Pedido',passo,etapa:rotulo,descricao,recebido_em:String(row.criado_em).slice(0,10),atualizado_em:String(row.atualizado_em||row.criado_em).slice(0,10)});
}
async function handleCrmPublic(req,env,path){try{if(path==='/api/acompanhar'){if(req.method!=='POST')return json({error:'Método não permitido.'},405);return await crmTrack(req,env);}if(path!=='/api/crm/impacto'||req.method!=='GET')return;return json(await crmImpactMetrics(env,new URL(req.url).searchParams.get('periodo')));}catch(error){if(error instanceof CrmInputError)return json({error:error.message},error.status);throw error;}}
function crmPagination(url,limit=30){const raw=url.searchParams.get('pagina')||'1';crmAssert(/^\d{1,7}$/.test(raw)&&Number(raw)>=1,'Página inválida.');const pagina=Number(raw);return{pagina,limite:limit,offset:(pagina-1)*limit};}
function crmLike(value){return '%'+value.replace(/[\\%_]/g,'\\$&')+'%';}
async function crmEntityList(env,entity,url,base=false){
 const config={pessoas:{table:'crm_pessoas',where:"(nome LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM crm_pessoa_contatos ct WHERE ct.pessoa_id=crm_pessoas.id AND ct.valor LIKE ? ESCAPE '\\'))",count:2},profissionais:{table:'op_profissionais',where:"(nome LIKE ? ESCAPE '\\' OR funcao LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')",count:3},servicos:{table:'crm_servicos',where:"(nome LIKE ? ESCAPE '\\')",count:1},unidades:{table:'crm_unidades',where:"(nome LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR telefone LIKE ? ESCAPE '\\')",count:3}}[entity];
 crmAssert(config,'Área de consulta inválida.');const query=crmText(url.searchParams.get(base?entity+'_busca':'busca')||(base&&entity==='pessoas'?url.searchParams.get('busca'):'')||'',120,'a busca');const filters=[];if(entity==='profissionais')filters.push('somente_agenda=0');if(query)filters.push(config.where);const where=filters.length?' WHERE '+filters.join(' AND '):'',args=query?Array(config.count).fill(crmLike(query)):[];const page=base?{pagina:1,limite:500,offset:0}:crmPagination(url,50);const total=(await env.DB.prepare('SELECT count(*) AS total FROM '+config.table+where).bind(...args).first()).total;const sub='SELECT id FROM '+config.table+where+' ORDER BY atualizado_em DESC,id LIMIT ? OFFSET ?',subargs=[...args,page.limite,page.offset];let items=await crmAll(env,'SELECT * FROM '+config.table+where+' ORDER BY atualizado_em DESC,id LIMIT ? OFFSET ?',subargs);
 if(entity==='pessoas'){
  const [mappings,contacts]=await Promise.all([
   crmAll(env,'SELECT cadastro_id,pessoa_id FROM crm_cadastro_pessoas WHERE pessoa_id IN ('+sub+')',subargs),
   crmAll(env,'SELECT * FROM crm_pessoa_contatos WHERE pessoa_id IN ('+sub+')',subargs)
  ]);
  items=items.map(row=>({...row,cadastros_ids:mappings.filter(m=>m.pessoa_id===row.id).map(m=>m.cadastro_id),
   contatos:contacts.filter(c=>c.pessoa_id===row.id).map(({tipo,valor})=>({tipo,valor}))}));
 }
 if(entity==='unidades'){const links=await crmAll(env,'SELECT * FROM crm_unidade_servicos WHERE unidade_id IN ('+sub+')',subargs);items=items.map(row=>({...row,servicos_ids:links.filter(l=>l.unidade_id===row.id).map(l=>l.servico_id)}));}
 if(entity==='profissionais'){const links=await crmAll(env,'SELECT * FROM crm_profissional_servicos WHERE profissional_id IN ('+sub+')',subargs),slots=await crmAll(env,'SELECT * FROM crm_disponibilidades WHERE profissional_id IN ('+sub+') ORDER BY dia_semana,inicio_minuto',subargs);items=items.map(row=>({...row,servicos_ids:links.filter(l=>l.profissional_id===row.id).map(l=>l.servico_id),disponibilidades:slots.filter(s=>s.profissional_id===row.id)}));}
 return{items,total,pagina:page.pagina,limite:page.limite,parcial:total>items.length+page.offset};
}
const crmCaseSelect=`SELECT a.id,a.cadastro_id,a.projeto_id,a.projeto_publico_id,a.profissional_id,a.etapa,a.proxima_acao,a.notas,a.criado_em,a.atualizado_em,a.formulario_geral,a.destino_formulario,c.nome AS cadastro_nome,m.pessoa_id,p.nome AS pessoa_nome,d.servico_id,s.nome AS servico_nome,s.tipo AS servico_tipo,d.prioridade,d.prazo,d.versao AS crm_versao,e.nome AS profissional_nome,e.somente_agenda AS responsavel_coletivo,(SELECT count(*) FROM crm_tarefas t WHERE t.apoio_id=a.id AND t.situacao='aberta') AS tarefas_abertas,CASE WHEN d.prazo IS NOT NULL AND d.prazo<date('now','-3 hours') AND a.etapa NOT IN ('concluido','arquivado') THEN 1 ELSE 0 END AS atrasado,CASE WHEN m.pessoa_id IS NULL THEN 1 ELSE 0 END AS pendente_identidade FROM op_apoios a JOIN cadastros c ON c.id=a.cadastro_id LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=a.cadastro_id LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id LEFT JOIN crm_apoio_detalhes d ON d.apoio_id=a.id LEFT JOIN crm_servicos s ON s.id=d.servico_id LEFT JOIN op_profissionais e ON e.id=a.profissional_id`;
const crmQueueStages = {
 pendentes:['recebido','em_acolhimento','em_analise','encaminhado','agendado','lista_espera'],
 concluidos:['concluido'],
 arquivados:['arquivado'],
};
const crmReceivedScope = "c.tipo='acolhimento' AND c.situacao<>'arquivado' AND NOT EXISTS(SELECT 1 FROM op_apoios a WHERE a.cadastro_id=c.id)";
const crmGeneralTypes = ['voluntariado','ajudante','parcerias','contato'];
const crmGeneralScope = `c.tipo IN ('${crmGeneralTypes.join("','")}')
 AND (c.formulario_versao<>'' OR c.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11'))`;
const crmSubmittedScope = "(c.tipo='acolhimento' OR ("+crmGeneralScope+"))";
const crmReceiptStage = `CASE WHEN c.situacao='arquivado' THEN 'arquivado'
 WHEN c.tipo='voluntariado' AND EXISTS(SELECT 1 FROM op_voluntarios v WHERE v.cadastro_id=c.id
  AND v.etapa IN ('aprovado','vinculado','ativo','inativo','nao_aprovado')) THEN 'concluido'
 WHEN c.situacao='concluido' THEN 'concluido'
 WHEN c.situacao='em_contato' OR (c.tipo='voluntariado' AND EXISTS(SELECT 1 FROM op_voluntarios v
  WHERE v.cadastro_id=c.id AND v.etapa='em_avaliacao')) THEN 'em_analise' ELSE 'novo' END`;
const crmRequestStage = 'COALESCE(a.etapa,'+crmReceiptStage+')';
const crmNoCase = 'NOT EXISTS(SELECT 1 FROM op_apoios a WHERE a.cadastro_id=c.id)';
const crmInboxScope = crmSubmittedScope+" AND "+crmReceiptStage+"='novo' AND "+crmNoCase;
const crmReceiptFields = 'c.id,c.tipo,c.perfil,c.nome,c.contato,c.email,c.organizacao,c.mensagem,c.criado_em,c.regiao,c.canal_retorno,c.horario_retorno,c.dados_formulario,c.triagem_aberta_em,c.situacao';

async function crmReceipt(req,env,id,account=null){
 id=crmID(id,'o protocolo',true);
 const readFilter=account?crmInboxScope+' AND '+teamTriagePermission:crmSubmittedScope;
 const args=account?[id,account]:[id];
 if(req.method==='POST'){
  const guard=account?' AND '+teamTriagePermission:'';
  await env.DB.prepare(`UPDATE cadastros AS c SET triagem_aberta_em=? WHERE c.id=?
   AND c.triagem_aberta_em IS NULL AND ${crmInboxScope}${guard}`)
   .bind(new Date().toISOString(),...args).run();
 }
 const fields=crmReceiptFields+','+crmReceiptStage+' AS etapa,'+crmNoCase+' AS sem_acompanhamento';
 const item=await env.DB.prepare('SELECT '+fields+(account?'':',c.notas')+' FROM cadastros c WHERE c.id=? AND '+readFilter).bind(...args).first();
 crmAssert(item,'Este pedido não está disponível nesta caixa de entrada.',404);
 const voluntario=!account&&item.tipo==='voluntariado'?await crmVolunteerRecord(env,id):null;
 return json({item,voluntario});
}

const crmRequestSource = ` FROM cadastros c
 LEFT JOIN op_apoios a ON a.cadastro_id=c.id
 LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id
 LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id
 LEFT JOIN crm_apoio_detalhes d ON d.apoio_id=a.id
 LEFT JOIN crm_servicos s ON s.id=d.servico_id
 LEFT JOIN op_profissionais e ON e.id=a.profissional_id
 LEFT JOIN op_voluntarios v ON v.cadastro_id=c.id`;
const crmReferralSource = ` FROM crm_encaminhamentos r
 JOIN crm_unidades u ON u.id=r.unidade_id
 LEFT JOIN op_profissionais dest ON dest.id=r.profissional_id`;
const crmReferralFields = `r.*,u.nome AS unidade_nome,dest.nome AS profissional_nome,
 CASE WHEN EXISTS(SELECT 1 FROM auditoria audit
  WHERE audit.registro_id=r.id AND audit.acao='crm_encaminhar_apoio') THEN 'Administração' END AS registrado_por`;
const crmReferralMention = `(SELECT json_object('local',u.nome,'profissional',dest.nome,
 'situacao',r.status,'retorno',r.retorno_previsto)
 ${crmReferralSource} WHERE r.apoio_id=a.id
 ORDER BY (r.status IN ('aguardando','aceito')) DESC,r.criado_em DESC,r.id LIMIT 1)`;

async function crmRequestList(env,url){
 const page=crmPagination(url);
 const group=url.searchParams.get('fila')||'todos';
 const groups={
  todos:'1=1',recebidos:"a.id IS NULL AND "+crmReceiptStage+"='novo'",
  pendentes:crmRequestStage+" NOT IN ('novo','arquivado','concluido')",
  concluidos:crmRequestStage+" IN ('concluido','arquivado')",arquivados:crmRequestStage+"='arquivado'",
  sem_responsavel:"a.id IS NOT NULL AND a.profissional_id IS NULL AND a.etapa NOT IN ('concluido','arquivado')",
  atrasados:"a.id IS NOT NULL AND a.etapa NOT IN ('concluido','arquivado') AND (d.prazo<date('now','-3 hours') OR EXISTS(SELECT 1 FROM crm_encaminhamentos r WHERE r.apoio_id=a.id AND r.status='aguardando' AND r.retorno_previsto<date('now','-3 hours')))",
 };
 crmEnum(group,Object.keys(groups),'a fila');
 const filters=["(a.id IS NOT NULL OR "+crmSubmittedScope+")",groups[group]],args=[];
 const search=crmText(url.searchParams.get('busca'),120,'a busca');
 if(search){
  filters.push(`(c.nome LIKE ? ESCAPE '\\' OR c.contato LIKE ? ESCAPE '\\'
   OR p.nome LIKE ? ESCAPE '\\' OR s.nome LIKE ? ESCAPE '\\'
   OR c.organizacao LIKE ? ESCAPE '\\' OR a.destino_formulario LIKE ? ESCAPE '\\'
   OR c.id=? OR a.id=? OR EXISTS(SELECT 1 ${crmReferralSource}
    WHERE r.apoio_id=a.id AND (u.nome LIKE ? ESCAPE '\\' OR dest.nome LIKE ? ESCAPE '\\')))`);
  args.push(...Array(6).fill(crmLike(search)),search,search,crmLike(search),crmLike(search));
 }
 const stage=url.searchParams.get('etapa');
 if(stage){
  crmEnum(stage,[...crmStages,'novo'],'a etapa');
  filters.push(crmRequestStage+'=?');
  args.push(stage);
 }
 for(const [key,column] of [['servico_id','d.servico_id'],['prioridade','d.prioridade'],['profissional_id','a.profissional_id']]){
  const value=url.searchParams.get(key);
  if(!value)continue;
  if(key==='prioridade')crmEnum(value,crmPriorities,'a prioridade');
  else crmID(value,key,true);
  filters.push(column+'=?');
  args.push(value);
 }
 // Pending work retains the team's priority order. The full register is ordered by arrival.
 const order=group==='pendentes'
  ?"CASE d.prioridade WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,COALESCE(a.atualizado_em,c.atualizado_em) DESC"
  :group==='atrasados'?"COALESCE(d.prazo,'9999'),a.atualizado_em"
  :group==='recebidos'?'(c.triagem_aberta_em IS NOT NULL),c.criado_em DESC'
  :group==='todos'?'c.criado_em DESC':'COALESCE(a.atualizado_em,c.atualizado_em) DESC';
 const from=crmRequestSource+' WHERE '+filters.join(' AND ');
 const total=(await env.DB.prepare('SELECT count(*) AS total'+from).bind(...args).first()).total;
 const items=await crmAll(env,`SELECT a.id,c.id AS cadastro_id,c.tipo,c.perfil,a.formulario_geral,v.etapa AS etapa_voluntario,c.nome AS cadastro_nome,c.criado_em AS recebido_em,c.triagem_aberta_em,
  CASE WHEN a.id IS NULL THEN c.contato END AS contato,
  CASE WHEN a.id IS NULL OR a.formulario_geral=1 THEN c.dados_formulario END AS dados_formulario,
  ${crmRequestStage} AS etapa,
  a.proxima_acao,a.destino_formulario,p.nome AS pessoa_nome,d.prioridade,d.prazo,s.nome AS servico_nome,e.nome AS profissional_nome,
  CASE WHEN a.id IS NOT NULL AND d.prazo<date('now','-3 hours') AND a.etapa NOT IN ('concluido','arquivado') THEN 1 ELSE 0 END AS atrasado,
  ${crmReferralMention} AS encaminhamento_destaque`+from+' ORDER BY '+order+',COALESCE(a.id,c.id) LIMIT ? OFFSET ?',
  [...args,page.limite,page.offset]);
 return {items:items.map(row=>({...row,encaminhamento_destaque:row.encaminhamento_destaque?JSON.parse(row.encaminhamento_destaque):null})),
  total,pagina:page.pagina,limite:page.limite};
}

async function crmReferralList(env,url){
 const page=crmPagination(url);
 const filters=[],args=[];
 const search=crmText(url.searchParams.get('busca'),120,'a busca');
 if(search){
  filters.push(`(c.nome LIKE ? ESCAPE '\\' OR c.contato LIKE ? ESCAPE '\\' OR p.nome LIKE ? ESCAPE '\\'
   OR u.nome LIKE ? ESCAPE '\\' OR dest.nome LIKE ? ESCAPE '\\' OR c.id=? OR a.id=? OR r.id=?)`);
  args.push(...Array(5).fill(crmLike(search)),search,search,search);
 }
 const status=url.searchParams.get('status');
 if(status){
  filters.push('r.status=?');
  args.push(crmEnum(status,Object.keys(crmReferralStates),'a situação'));
 }
 const channel=url.searchParams.get('canal');
 if(channel){
  filters.push('r.canal_envio=?');
  args.push(channel==='sem_registro'?'':crmEnum(channel,Object.keys(crmReferralChannels),'o canal'));
 }
 const caseID=url.searchParams.get('apoio_id');
 if(caseID){
  filters.push('a.id=?');
  args.push(crmID(caseID,'o pedido',true));
 }
 const from=crmReferralSource+` JOIN op_apoios a ON a.id=r.apoio_id JOIN cadastros c ON c.id=a.cadastro_id
  LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id
  LEFT JOIN op_profissionais e ON e.id=a.profissional_id LEFT JOIN crm_apoio_detalhes d ON d.apoio_id=a.id
  LEFT JOIN crm_servicos s ON s.id=d.servico_id`+(filters.length?' WHERE '+filters.join(' AND '):'');
 const total=(await env.DB.prepare('SELECT count(*) AS total'+from).bind(...args).first()).total;
 const items=await crmAll(env,`SELECT ${crmReferralFields},c.id AS cadastro_id,c.nome AS cadastro_nome,
  p.nome AS pessoa_nome,e.nome AS responsavel_nome,s.nome AS servico_nome,d.servico_id,a.etapa`+from+
  ' ORDER BY COALESCE(r.data_envio,substr(r.criado_em,1,10)) DESC,r.criado_em DESC,r.id LIMIT ? OFFSET ?',
  [...args,page.limite,page.offset]);
 return {items,total,pagina:page.pagina,limite:page.limite};
}

async function crmReceivedList(env,url,account=null){
 const search=crmText(url.searchParams.get('busca'),120,'a busca');
 const page=crmPagination(url);
 const found=search ? " AND (c.nome LIKE ? ESCAPE '\\' OR c.contato LIKE ? ESCAPE '\\' OR c.id=?)" : '';
 const args=search?[crmLike(search),crmLike(search),search]:[];
 const where=' FROM cadastros c WHERE '+(account?crmInboxScope:crmReceivedScope)+found+(account?' AND '+teamTriagePermission:'');
 if(account)args.push(account);
 const total=(await env.DB.prepare('SELECT count(*) AS total'+where).bind(...args).first()).total;
 const items=await crmAll(env,'SELECT c.id,c.tipo,c.perfil,c.nome,c.contato,c.mensagem,c.criado_em,c.regiao,c.triagem_aberta_em,c.dados_formulario'+where+
  ' ORDER BY (c.triagem_aberta_em IS NOT NULL),c.criado_em DESC,c.id LIMIT ? OFFSET ?',[...args,page.limite,page.offset]);
 return {items,total,pagina:page.pagina,limite:page.limite};
}

async function crmCaseList(env,url){
 const filters=[],args=[];
 const queue=url.searchParams.get('fila');
 if(queue){
  const stages=crmQueueStages[crmEnum(queue,Object.keys(crmQueueStages),'a fila')];
  filters.push('a.etapa IN ('+stages.map(()=>'?').join(',')+')');
  args.push(...stages);
 }
 for(const [key,column] of [['etapa','a.etapa'],['servico_id','d.servico_id'],['prioridade','d.prioridade'],['profissional_id','a.profissional_id']]){
  const value=url.searchParams.get(key);
  if(!value)continue;
  if(key==='etapa')crmEnum(value,crmStages,'a etapa');
  else if(key==='prioridade')crmEnum(value,crmPriorities,'a prioridade');
  else crmID(value,key,true);
  filters.push(column+'=?');
  args.push(value);
 }
 const search=crmText(url.searchParams.get('busca'),120,'a busca');
 if(search){
  filters.push("(c.nome LIKE ? ESCAPE '\\' OR p.nome LIKE ? ESCAPE '\\' OR s.nome LIKE ? ESCAPE '\\' OR a.proxima_acao LIKE ? ESCAPE '\\' OR c.id=?)");
  args.push(...Array(4).fill(crmLike(search)),search);
 }
 const where=filters.length?' WHERE '+filters.join(' AND '):'';
 const page=crmPagination(url);
 const query=crmCaseSelect+where;
 const total=(await env.DB.prepare('SELECT count(*) AS total FROM ('+query+')').bind(...args).first()).total;
 const destination=crmReferralMention+' AS encaminhamento_destaque';
 const order=queue==='concluidos'||queue==='arquivados'?'a.atualizado_em DESC,a.id':
  "CASE d.prioridade WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,a.atualizado_em DESC,a.id";
 const items=await crmAll(env,crmCaseSelect.replace('SELECT ','SELECT '+destination+',')+where+
  ' ORDER BY '+order+' LIMIT ? OFFSET ?',[...args,page.limite,page.offset]);
 return {items:items.map(row=>({...row,encaminhamento_destaque:row.encaminhamento_destaque?JSON.parse(row.encaminhamento_destaque):null})),
  total,pagina:page.pagina,limite:page.limite};
}
async function crmCaseHistory(env,id,page=1){
 const limit=100;
 const items=await crmAll(env,`SELECT m.id,m.tipo,m.texto,m.criado_em,CASE WHEN m.tipo IN ('equipe_registrar_andamento','equipe_classificar_pedido','equipe_concluir_pedido','equipe_formulario_analisar','equipe_formulario_acompanhar','equipe_formulario_concluir')
 THEN COALESCE((SELECT p.nome FROM equipe_acessos e JOIN op_profissionais p ON p.id=e.profissional_id
  WHERE e.conta_id=m.ator ORDER BY e.ativo DESC LIMIT 1),'Equipe') ELSE 'Administração' END AS autor
 FROM crm_movimentos m WHERE m.apoio_id=? ORDER BY m.criado_em DESC,m.id DESC LIMIT ? OFFSET ?`,[id,limit+1,(page-1)*limit]);
 return {items:items.slice(0,limit),mais:items.length>limit};
}
async function crmCaseDetail(env,id){const item=await env.DB.prepare(crmCaseSelect+' WHERE a.id=?').bind(id).first();crmAssert(item,'Apoio não encontrado.',404);const cadastro=await crmRow(env,'cadastros',item.cadastro_id,'Cadastro'),voluntario=cadastro.tipo==='voluntariado'?await crmVolunteerRecord(env,cadastro.id):null,pessoa=item.pessoa_id?await crmRow(env,'crm_pessoas',item.pessoa_id,'Pessoa'):null;if(pessoa)pessoa.contatos=await crmAll(env,'SELECT tipo,valor FROM crm_pessoa_contatos WHERE pessoa_id=?',[pessoa.id]);const encaminhamentos=await crmAll(env,'SELECT '+crmReferralFields+crmReferralSource+' WHERE r.apoio_id=? ORDER BY r.criado_em DESC,r.id LIMIT 100',[id]);const realizacoes=await crmAll(env,'SELECT r.id,r.apoio_id,r.servico_id,r.profissional_id,r.unidade_id,r.agenda_id,r.data_ocorrencia,r.quantidade,r.status,r.notas,r.criado_em,r.atualizado_em,s.nome AS servico_nome,s.tipo AS servico_tipo,s.unidade_medida,p.nome AS profissional_nome,u.nome AS unidade_nome FROM crm_realizacoes r JOIN crm_servicos s ON s.id=r.servico_id LEFT JOIN op_profissionais p ON p.id=r.profissional_id LEFT JOIN crm_unidades u ON u.id=r.unidade_id WHERE r.apoio_id=? ORDER BY r.data_ocorrencia DESC,r.criado_em DESC LIMIT 100',[id]);const tarefas=await crmAll(env,'SELECT t.*,p.nome AS responsavel_nome FROM crm_tarefas t LEFT JOIN op_profissionais p ON p.id=t.responsavel_id WHERE t.apoio_id=? ORDER BY t.prazo,t.criado_em LIMIT 100',[id]);const history=await crmCaseHistory(env,id);const historico=history.items;const agenda=await crmAll(env,'SELECT id,tipo,data_hora,situacao,profissional_id FROM op_agenda WHERE apoio_id=? OR (apoio_id IS NULL AND cadastro_id=?) ORDER BY data_hora DESC LIMIT 100',[id,item.cadastro_id]);let profissionais=[],unidades=[];if(item.servico_id){profissionais=await crmAll(env,"SELECT p.*,(SELECT count(*) FROM op_apoios a WHERE a.profissional_id=p.id AND a.etapa NOT IN ('concluido','arquivado')) AS carga_aberta FROM op_profissionais p JOIN crm_profissional_servicos ps ON ps.profissional_id=p.id WHERE ps.servico_id=? AND p.ativo=1 ORDER BY carga_aberta,p.nome LIMIT 100",[item.servico_id]);const slots=await crmAll(env,'SELECT d.* FROM crm_disponibilidades d JOIN crm_profissional_servicos ps ON ps.profissional_id=d.profissional_id JOIN op_profissionais p ON p.id=d.profissional_id WHERE ps.servico_id=? AND d.ativo=1 AND p.ativo=1 ORDER BY d.dia_semana,d.inicio_minuto',[item.servico_id]);profissionais=profissionais.map(p=>({...p,disponibilidades:slots.filter(s=>s.profissional_id===p.id)}));unidades=await crmAll(env,'SELECT u.* FROM crm_unidades u JOIN crm_unidade_servicos us ON us.unidade_id=u.id WHERE us.servico_id=? AND u.ativo=1 ORDER BY u.nome LIMIT 100',[item.servico_id]);}return{item,pessoa,cadastro,voluntario,encaminhamentos,realizacoes,tarefas,historico,historico_mais:history.mais,agenda,pode_concluir:!["concluido","arquivado"].includes(item.etapa)&&await crmHasRealization(env,id),sugestoes:{profissionais,unidades,criterio:'Áreas e disponibilidade declaradas. A equipe precisa confirmar vagas e horários.'},limites:{historico:100,encaminhamentos:100,realizacoes:100,tarefas:100,agenda:100,sugestoes:100}};}
async function crmGlobalList(env,kind,url){const page=crmPagination(url),filters=[],args=[];const state=url.searchParams.get(kind==='realizacoes'?'status':'situacao');if(state){crmEnum(state,kind==='realizacoes'?['realizado','cancelado']:['aberta','concluida','cancelada'],'a situação');filters.push('r.'+(kind==='realizacoes'?'status':'situacao')+'=?');args.push(state);}const busca=crmText(url.searchParams.get('busca')||'',120,'a busca');if(busca){filters.push("(c.nome LIKE ? ESCAPE '\\' OR p.nome LIKE ? ESCAPE '\\' OR "+(kind==='realizacoes'?"s.nome":"r.titulo")+" LIKE ? ESCAPE '\\')");args.push(...Array(3).fill(crmLike(busca)));}const query=kind==='realizacoes'?`SELECT r.id,r.apoio_id,r.servico_id,r.profissional_id,r.unidade_id,r.agenda_id,r.data_ocorrencia,r.quantidade,r.status,r.notas,r.criado_em,r.atualizado_em,c.nome AS cadastro_nome,p.nome AS pessoa_nome,s.nome AS servico_nome,s.tipo AS servico_tipo,s.unidade_medida,e.nome AS profissional_nome FROM crm_realizacoes r JOIN op_apoios a ON a.id=r.apoio_id JOIN cadastros c ON c.id=a.cadastro_id LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id JOIN crm_servicos s ON s.id=r.servico_id LEFT JOIN op_profissionais e ON e.id=r.profissional_id`:`SELECT r.*,c.nome AS cadastro_nome,p.nome AS pessoa_nome,e.nome AS responsavel_nome FROM crm_tarefas r JOIN op_apoios a ON a.id=r.apoio_id JOIN cadastros c ON c.id=a.cadastro_id LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id LEFT JOIN op_profissionais e ON e.id=r.responsavel_id`;const where=filters.length?' WHERE '+filters.join(' AND '):'',total=(await env.DB.prepare('SELECT count(*) AS total FROM ('+query+where+')').bind(...args).first()).total;return{items:await crmAll(env,query+where+' ORDER BY '+(kind==='realizacoes'?'r.data_ocorrencia DESC,r.criado_em DESC':'r.prazo,r.criado_em')+' LIMIT ? OFFSET ?',[...args,page.limite,page.offset]),total,pagina:page.pagina,limite:page.limite};}
async function crmBase(env,url){await crmEnsureSupportCatalog(env);const results=await Promise.all(['pessoas','profissionais','unidades'].map(entity=>crmEntityList(env,entity,url,true)));const base=Object.fromEntries(['pessoas','profissionais','unidades'].map((k,i)=>[k,results[i].items])),servicos=await crmAll(env,'SELECT * FROM crm_servicos ORDER BY ativo DESC,nome LIMIT 200'),serviceTotal=(await env.DB.prepare('SELECT count(*) AS total FROM crm_servicos').first()).total;const page=crmPagination(url,50),args=[],filters=["c.tipo IN ('pessoa','acolhimento','contato')","c.situacao<>'arquivado'"];const busca=crmText(url.searchParams.get('busca')||'',120,'a busca');if(busca){filters.push("(c.nome LIKE ? ESCAPE '\\' OR c.contato LIKE ? ESCAPE '\\' OR c.id=?)");args.push(crmLike(busca),crmLike(busca),busca);}if(url.searchParams.get('pendentes')==='1')filters.push('NOT EXISTS(SELECT 1 FROM op_apoios a WHERE a.cadastro_id=c.id)');const where=' WHERE '+filters.join(' AND '),total=(await env.DB.prepare('SELECT count(*) AS total FROM cadastros c'+where).bind(...args).first()).total;const cadastros=await crmAll(env,`SELECT c.id,c.tipo,c.nome,c.contato,c.mensagem,c.criado_em,c.regiao,c.canal_retorno,c.horario_retorno,c.dados_formulario,m.pessoa_id,p.nome AS pessoa_nome,(SELECT count(*) FROM op_apoios a WHERE a.cadastro_id=c.id) AS casos_total,(SELECT a.id FROM op_apoios a WHERE a.cadastro_id=c.id ORDER BY a.atualizado_em DESC LIMIT 1) AS apoio_id FROM cadastros c LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id LEFT JOIN crm_pessoas p ON p.id=m.pessoa_id`+where+' ORDER BY casos_total,c.criado_em DESC,c.id LIMIT ? OFFSET ?',[...args,page.limite,page.offset]);return{...base,areas_responsaveis:opsResponsibleAreas,servicos,cadastros,cadastros_total:total,pagina:page.pagina,limite:page.limite,totais:{...Object.fromEntries(['pessoas','profissionais','unidades'].map((k,i)=>[k,results[i].total])),servicos:serviceTotal},limites:{pessoas:500,profissionais:500,unidades:500,servicos:200},parcial:results.some(r=>r.parcial)||serviceTotal>servicos.length};}
async function crmSummary(env,period){if(period)period=crmPeriod(period);const totals=await env.DB.prepare("SELECT count(*) AS abertos,COALESCE(sum(CASE WHEN profissional_id IS NULL THEN 1 ELSE 0 END),0) AS sem_responsavel FROM op_apoios WHERE etapa NOT IN ('concluido','arquivado')").first();const atrasados=(await env.DB.prepare("SELECT count(*) AS total FROM crm_apoio_detalhes d JOIN op_apoios a ON a.id=d.apoio_id WHERE d.prazo<date('now','-3 hours') AND a.etapa NOT IN ('concluido','arquivado')").first()).total;const retornos_vencidos=(await env.DB.prepare("SELECT count(*) AS total FROM crm_encaminhamentos r JOIN op_apoios a ON a.id=r.apoio_id WHERE r.status IN ('aguardando','aceito') AND r.retorno_previsto IS NOT NULL AND r.retorno_previsto<date('now','-3 hours') AND a.etapa NOT IN ('concluido','arquivado')").first()).total;const tasks=await env.DB.prepare("SELECT count(*) AS tarefas_abertas,COALESCE(sum(CASE WHEN prazo<date('now','-3 hours') THEN 1 ELSE 0 END),0) AS tarefas_atrasadas FROM crm_tarefas WHERE situacao='aberta'").first();const triage=(await env.DB.prepare("SELECT count(*) AS total FROM cadastros c WHERE c.tipo IN ('pessoa','acolhimento','contato') AND c.situacao<>'arquivado' AND NOT EXISTS(SELECT 1 FROM op_apoios a WHERE a.cadastro_id=c.id)").first()).total;const recebidos=(await env.DB.prepare('SELECT count(*) AS total FROM cadastros c WHERE '+crmReceivedScope).first()).total;const formularios=(await env.DB.prepare('SELECT count(*) AS total FROM cadastros c WHERE '+crmInboxScope).first()).total;return{formularios_recebidos:formularios,...totals,atrasados,retornos_vencidos,recebidos_apoio:recebidos,aguardando_triagem:triage,...tasks,por_etapa:await crmAll(env,'SELECT etapa,count(*) AS total FROM op_apoios GROUP BY etapa'),por_servico:await crmAll(env,"SELECT s.id AS servico_id,s.nome,count(d.apoio_id) AS total FROM crm_servicos s LEFT JOIN crm_apoio_detalhes d ON d.servico_id=s.id LEFT JOIN op_apoios a ON a.id=d.apoio_id WHERE a.id IS NULL OR a.etapa NOT IN ('concluido','arquivado') GROUP BY s.id,s.nome ORDER BY s.nome"),...(period?{periodo:period,impacto:await crmImpactMetrics(env,period)}:{}),limites:{indicadores:'Consultas completas no banco; sem truncamento por página.'}};}
async function crmService(env,id,existingID=null){const row=await crmRow(env,'crm_servicos',crmID(id,'o tipo de apoio',true),'Tipo de apoio',true);crmAssert(row.ativo===1||row.id===existingID,'O tipo de apoio está inativo.');return row;}
async function crmCapableProfessional(env,id,serviceID,oldID=null){id=crmID(id,'o profissional');if(!id)return null;const row=await crmRow(env,'op_profissionais',id,'Profissional',true);if(id!==oldID){crmAssert(row.ativo===1,'O profissional está inativo.');crmAssert(await env.DB.prepare('SELECT 1 AS ok FROM crm_profissional_servicos WHERE profissional_id=? AND servico_id=?').bind(id,serviceID).first(),'O profissional não possui essa área de apoio cadastrada.');}return id;}
async function crmCapableUnit(env,id,serviceID,oldID=null){id=crmID(id,'o destino');if(!id)return null;const row=await crmRow(env,'crm_unidades',id,'Destino',true);if(id!==oldID){crmAssert(row.ativo===1,'O destino está inativo.');crmAssert(row.tipo!=='parceiro'||row.verificado_em,'Confira o contato deste parceiro e marque a data da conferência no cadastro do destino antes de encaminhar.');crmAssert(await env.DB.prepare('SELECT 1 AS ok FROM crm_unidade_servicos WHERE unidade_id=? AND servico_id=?').bind(id,serviceID).first(),'O destino não está configurado para receber este tipo de apoio.');}return id;}
async function crmCaseCore(env,id){return crmRow(env,'op_apoios',crmID(id,'o apoio',true),'Apoio',true);}
async function crmCaseService(env,caseID){const row=await env.DB.prepare('SELECT d.*,s.tipo FROM crm_apoio_detalhes d JOIN crm_servicos s ON s.id=d.servico_id WHERE d.apoio_id=?').bind(caseID).first();crmAssert(row,'Classifique o tipo de apoio na ficha antes de encaminhar ou registrar a realização.');return row;}
function crmNewSource(env,id,name,contacts,now){return env.DB.prepare("INSERT INTO cadastros(id,tipo,nome,contato,privacidade_versao,criado_em,atualizado_em) VALUES(?,'pessoa',?,?,'crm-interno-2026-11',?,?)").bind(id,name,contacts[0]?.valor||'',now,now);}
function crmGuardedInsert(env,table,columns,values,guard,args=[]){return env.DB.prepare('INSERT INTO '+table+'('+columns.join(',')+') SELECT '+columns.map(()=>'?').join(',')+' WHERE '+guard).bind(...values,...args);}
async function crmSavePerson(req,env,b){const id=crmID(b.id,'a pessoa')||crypto.randomUUID(),old=await crmRow(env,'crm_pessoas',b.id? id:null,'Pessoa'),nome=crmText(b.nome,120,'o nome',2),ativo=crmBool(b.ativo,'a situação da pessoa'),contacts=crmContacts(b.contatos||[]),now=new Date().toISOString();crmAssert(!(old&&b.criar_cadastro),'Crie o vínculo de uma pessoa existente pela ficha de apoio.');const statements=[crmUpsert(env,'crm_pessoas',id,{nome,ativo},now),env.DB.prepare('DELETE FROM crm_pessoa_contatos WHERE pessoa_id=?').bind(id),...contacts.map(c=>env.DB.prepare('INSERT INTO crm_pessoa_contatos(pessoa_id,tipo,valor) VALUES(?,?,?)').bind(id,c.tipo,c.valor))];let cadastroID=null;if(b.criar_cadastro===true){cadastroID=crypto.randomUUID();statements.push(crmNewSource(env,cadastroID,nome,contacts,now),env.DB.prepare('INSERT INTO crm_cadastro_pessoas(cadastro_id,pessoa_id,criado_em,atualizado_em) VALUES(?,?,?,?)').bind(cadastroID,id,now,now));}await env.DB.batch([...statements,crmAudit(env,req,'crm_salvar_pessoa',id,now)]);return json({ok:true,id,cadastro_id:cadastroID,atualizado_em:now});}
async function crmSaveLink(req,env,b){
 const sourceID=crmID(b.cadastro_id,'o cadastro de origem',true),personID=crmID(b.pessoa_id,'a identidade da pessoa',true);const source=await crmRow(env,'cadastros',sourceID,'Cadastro',true);crmAssert(['pessoa','acolhimento','contato'].includes(source.tipo),'Este tipo de cadastro não é uma pessoa ou solicitação de apoio.');await crmRow(env,'crm_pessoas',personID,'Pessoa',true);
 const old=await env.DB.prepare('SELECT pessoa_id,atualizado_em FROM crm_cadastro_pessoas WHERE cadastro_id=?').bind(sourceID).first();crmAssert(!old||old.pessoa_id===personID||b.confirmar_revisao===true,'Esse cadastro está vinculado a outra pessoa. Revise e confirme a correção do vínculo.',409);
 const now=new Date().toISOString(),auditID=crypto.randomUUID(),text=old&&old.pessoa_id!==personID?'Identidade do cadastro corrigida após conferência explícita.':'Identidade do cadastro conciliada após conferência da administração.';
 // First links use the unique source key; a competing insert rolls back the complete batch.
 // Existing links compare the identity that was reviewed. Only a successful mutation creates its audit marker.
 const statement=old?env.DB.prepare('UPDATE crm_cadastro_pessoas SET pessoa_id=?,atualizado_em=? WHERE cadastro_id=? AND pessoa_id=? AND atualizado_em=?').bind(personID,now,sourceID,old.pessoa_id,old.atualizado_em):env.DB.prepare('INSERT INTO crm_cadastro_pessoas(cadastro_id,pessoa_id,criado_em,atualizado_em) VALUES(?,?,?,?)').bind(sourceID,personID,now,now);
 const result=await env.DB.batch([statement,env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE changes()=1').bind(auditID,req.headers.get('oai-authenticated-user-id'),'crm_conciliar_identidade',sourceID,now),env.DB.prepare('INSERT INTO crm_movimentos(id,apoio_id,tipo,texto,ator,criado_em) SELECT lower(hex(randomblob(16))),id,?,?,?,? FROM op_apoios WHERE cadastro_id=? AND EXISTS(SELECT 1 FROM auditoria WHERE id=?)').bind('crm_conciliar_identidade',text,req.headers.get('oai-authenticated-user-id'),now,sourceID,auditID)]);
 crmAssert(result[0]?.meta?.changes===1,'O vínculo deste cadastro foi alterado. Atualize a consulta e confira a identidade antes de salvar novamente.',409);return json({ok:true,id:sourceID,pessoa_id:personID});
}
async function crmSaveService(req,env,b){const id=crmID(b.id,'o tipo de apoio')||crypto.randomUUID(),old=b.id?await crmRow(env,'crm_servicos',id,'Tipo de apoio',true):null;const values={nome:crmText(b.nome,120,'o nome do apoio',2),tipo:crmEnum(b.tipo,['cesta','atendimento','outro'],'a categoria'),ativo:crmBool(b.ativo,'a situação do apoio')};values.unidade_medida=crmEnum(b.unidade_medida||old?.unidade_medida||(values.tipo==='cesta'?'cesta':values.tipo==='atendimento'?'atendimento':'atividade'),['cesta','peca','item','atendimento','atividade'],'a unidade de medida');crmAssert((values.tipo==='cesta'&&values.unidade_medida==='cesta')||(values.tipo==='atendimento'&&values.unidade_medida==='atendimento')||(values.tipo==='outro'&&['peca','item','atividade'].includes(values.unidade_medida)),'A unidade de medida não corresponde à categoria do apoio.');if(old&&(old.tipo!==values.tipo||old.unidade_medida!==values.unidade_medida))crmAssert(!(await env.DB.prepare('SELECT 1 AS used FROM crm_realizacoes WHERE servico_id=? LIMIT 1').bind(id).first()),'A categoria já possui realizações e não pode ser trocada. Crie outro tipo para preservar o histórico.',409);const duplicate=await env.DB.prepare('SELECT id FROM crm_servicos WHERE nome=? COLLATE NOCASE AND id<>?').bind(values.nome,id).first();crmAssert(!duplicate,'Já existe um tipo de apoio com esse nome.',409);const now=new Date().toISOString();return crmWrite(env,req,id,[crmUpsert(env,'crm_servicos',id,values,now)],'crm_salvar_tipo_apoio',null,null,now);}
const crmDefaultSupports = [
 ['Cesta básica','cesta','cesta'],
 ['Roupas','outro','peca'],
 ['Utensílios para casa','outro','item'],
 ['Roupas de cama e tecidos para casa','outro','item'],
 ['Fonoaudiologia','atendimento','atendimento'],
 ['Terapia ocupacional','atendimento','atendimento'],
 ['Fisioterapia','atendimento','atendimento'],
 ['Psicologia','atendimento','atendimento'],
 ['Psicopedagogia','atendimento','atendimento'],
 ['Acolhimento e escuta','atendimento','atendimento'],
 ['Assistência social e fortalecimento de vínculos','atendimento','atendimento'],
 ['Apoio a mães atípicas e cuidadores','atendimento','atendimento'],
 ['Orientação sobre direitos e encaminhamentos','atendimento','atendimento'],
 ['Apoio pedagógico e inclusão escolar','atendimento','atendimento'],
 ['Oficinas, cursos e formação','outro','atividade'],
 ['Inclusão no trabalho','outro','atividade'],
 ['Cultura e lazer','outro','atividade'],
 ['Esporte inclusivo','outro','atividade']
];
async function crmEnsureSupportCatalog(env){
 const marker='crm_catalogo_apoios_v2';
 if(await env.DB.prepare('SELECT 1 FROM site_configuracoes WHERE chave=?').bind(marker).first())return;
 const now=new Date().toISOString();
 const statements=crmDefaultSupports.map(([nome,tipo,unit])=>env.DB.prepare(
  'INSERT INTO crm_servicos(id,nome,tipo,unidade_medida,ativo,criado_em,atualizado_em) VALUES(?,?,?,?,1,?,?) ON CONFLICT DO NOTHING'
 ).bind(crypto.randomUUID(),nome,tipo,unit,now,now));
 statements.push(env.DB.prepare('INSERT INTO site_configuracoes(chave,valor) VALUES(?,?) ON CONFLICT(chave) DO NOTHING').bind(marker,now));
 await env.DB.batch(statements);
}
async function crmStarterServices(req,env,b){
 crmAssert(b.confirmado===true,'Confirme a preparação das áreas de apoio.');
 await crmEnsureSupportCatalog(env);
 const now=new Date().toISOString(),unitName='Instituto Mais Amor — apoio interno';
 const unit=env.DB.prepare("INSERT INTO crm_unidades(id,nome,tipo,ativo,criado_em,atualizado_em) SELECT ?,?,'interno',1,?,? WHERE NOT EXISTS(SELECT 1 FROM crm_unidades WHERE nome=? AND tipo='interno')").bind(crypto.randomUUID(),unitName,now,now,unitName);
 const links=crmDefaultSupports.slice(0,3).map(([name])=>env.DB.prepare(
  "INSERT INTO crm_unidade_servicos(unidade_id,servico_id) SELECT u.id,s.id FROM crm_unidades u JOIN crm_servicos s ON s.nome=? COLLATE NOCASE WHERE u.nome=? AND u.tipo='interno' ON CONFLICT(unidade_id,servico_id) DO NOTHING"
 ).bind(name,unitName));
 await env.DB.batch([unit,...links,crmAudit(env,req,'crm_preparar_areas','catalogo',now)]);
 return json({ok:true,items:await crmAll(env,'SELECT * FROM crm_servicos ORDER BY nome')});
}
async function crmValidateServices(env,value){const ids=crmIDs(value||[],'as áreas de apoio');for(const id of ids)await crmRow(env,'crm_servicos',id,'Tipo de apoio',true);return ids;}
async function crmSaveUnit(req,env,b){const id=crmID(b.id,'o destino')||crypto.randomUUID();if(b.id)await crmRow(env,'crm_unidades',id,'Destino',true);const values={nome:crmText(b.nome,120,'o nome do destino',2),tipo:crmEnum(b.tipo,['interno','parceiro'],'o tipo de destino'),email:crmEmail(b.email),telefone:crmPhone(b.telefone),endereco:crmText(b.endereco,300,'o endereço'),instrucoes:crmText(b.instrucoes,600,'as orientações'),ativo:crmBool(b.ativo,'a situação do destino'),verificado_em:crmDate(b.verificado_em,'a data da conferência')};crmAssert(!values.verificado_em||values.verificado_em<=crmToday(),'A data da conferência não pode estar no futuro.');const services=await crmValidateServices(env,b.servicos_ids),now=new Date().toISOString();return crmWrite(env,req,id,[crmUpsert(env,'crm_unidades',id,values,now),env.DB.prepare('DELETE FROM crm_unidade_servicos WHERE unidade_id=?').bind(id),...services.map(s=>env.DB.prepare('INSERT INTO crm_unidade_servicos(unidade_id,servico_id) VALUES(?,?)').bind(id,s))],'crm_salvar_destino',null,null,now);}
async function crmSaveProfessional(req,env,b){const id=crmID(b.id,'o profissional')||crypto.randomUUID();if(b.id)await crmRow(env,'op_profissionais',id,'Profissional',true);const values={nome:crmText(b.nome,120,'o nome do profissional',2),funcao:crmText(b.funcao,120,'a função',2),email:crmEmail(b.email),disponibilidade:crmText(b.disponibilidade,600,'a disponibilidade'),ativo:crmBool(b.ativo,'a situação do profissional')},services=await crmValidateServices(env,b.servicos_ids);crmAssert(Array.isArray(b.disponibilidades)&&b.disponibilidades.length<=50,'Confira os horários do profissional.');const slots=b.disponibilidades.map(slot=>{for(const key of ['dia_semana','inicio_minuto','fim_minuto','capacidade'])crmAssert(Number.isSafeInteger(slot[key]),'Confira o dia, horário e capacidade.');crmAssert(slot.dia_semana>=0&&slot.dia_semana<=6&&slot.inicio_minuto>=0&&slot.inicio_minuto<=1439&&slot.fim_minuto>slot.inicio_minuto&&slot.fim_minuto<=1440&&slot.capacidade>=1&&slot.capacidade<=100,'Confira o dia, horário e capacidade.');return{dia_semana:slot.dia_semana,inicio_minuto:slot.inicio_minuto,fim_minuto:slot.fim_minuto,capacidade:slot.capacidade,ativo:crmBool(slot.ativo,'a situação do horário')};});for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++)crmAssert(!(slots[i].ativo&&slots[j].ativo&&slots[i].dia_semana===slots[j].dia_semana&&slots[i].inicio_minuto<slots[j].fim_minuto&&slots[j].inicio_minuto<slots[i].fim_minuto),'Existem horários ativos sobrepostos para o profissional.');const now=new Date().toISOString();return crmWrite(env,req,id,[crmUpsert(env,'op_profissionais',id,values,now),env.DB.prepare('DELETE FROM crm_profissional_servicos WHERE profissional_id=?').bind(id),...services.map(s=>env.DB.prepare('INSERT INTO crm_profissional_servicos(profissional_id,servico_id) VALUES(?,?)').bind(id,s)),env.DB.prepare('DELETE FROM crm_disponibilidades WHERE profissional_id=?').bind(id),...slots.map(slot=>crmUpsert(env,'crm_disponibilidades',crypto.randomUUID(),{profissional_id:id,...slot},now))],'crm_salvar_profissional',null,null,now);}
const crmRealizationProof = "SELECT 1 AS ok FROM crm_realizacoes r WHERE r.apoio_id=? AND r.status='realizado' AND (r.agenda_id IS NULL OR EXISTS(SELECT 1 FROM op_agenda a WHERE a.id=r.agenda_id AND a.situacao='realizado')) UNION ALL SELECT 1 FROM op_agenda a WHERE a.apoio_id=? AND a.situacao='realizado' AND NOT EXISTS(SELECT 1 FROM crm_realizacoes r WHERE r.agenda_id=a.id) LIMIT 1";
async function crmHasRealization(env,caseID){
 return !!await env.DB.prepare(crmRealizationProof).bind(caseID,caseID).first();
}
const crmVolunteerMembers = "v.etapa IN ('aprovado','vinculado','ativo')";
async function crmVolunteerRecord(env,cadastroID){
 return env.DB.prepare('SELECT id,etapa,area_atuacao,disponibilidade,conversa_data,primeira_atividade,atualizado_em FROM op_voluntarios WHERE cadastro_id=?').bind(cadastroID).first();
}
async function crmVolunteerDirectory(env,url){
 const page=crmPagination(url);
 const search=crmText(url.searchParams.get('busca'),120,'a busca');
 const from=` FROM op_voluntarios v JOIN cadastros c ON c.id=v.cadastro_id
  LEFT JOIN projetos_gestao p ON p.id=v.projeto_id LEFT JOIN projetos_publicos pp ON pp.id=v.projeto_publico_id
  WHERE ${crmVolunteerMembers}`;
 const filters=search?" AND (c.nome LIKE ? ESCAPE '\\' OR v.area_atuacao LIKE ? ESCAPE '\\' OR p.titulo LIKE ? ESCAPE '\\' OR pp.titulo LIKE ? ESCAPE '\\')":'';
 const args=search?Array(4).fill(crmLike(search)):[];
 const total=(await env.DB.prepare('SELECT count(*) AS total'+from+filters).bind(...args).first()).total;
 const items=await crmAll(env,'SELECT v.id,c.nome,v.area_atuacao,v.etapa,v.atualizado_em,COALESCE(pp.titulo,p.titulo) AS projeto'
  +from+filters+' ORDER BY c.nome COLLATE NOCASE,v.id LIMIT ? OFFSET ?',[...args,page.limite,page.offset]);
 return {items,total,pagina:page.pagina,limite:page.limite};
}
async function crmSaveVolunteerArea(req,env,body){
 const id=crmID(body.id,'o voluntário',true);
 const area=crmText(body.area_atuacao,100,'a área em que o voluntário atua',2);
 const now=new Date(Math.max(Date.now(),(Date.parse(body.atualizado_em)||0)+1)).toISOString();
 const result=await env.DB.batch([
  env.DB.prepare('UPDATE op_voluntarios AS v SET area_atuacao=?,atualizado_em=? WHERE id=? AND atualizado_em=? AND '+crmVolunteerMembers)
   .bind(area,now,id,body.atualizado_em||''),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
   [crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),'crm_voluntario_alterar_area',id,now],'changes()=1'),
  env.DB.prepare(`INSERT INTO crm_movimentos(id,apoio_id,tipo,texto,ator,criado_em)
   SELECT ?,a.id,'crm_voluntario_alterar_area',?,?,? FROM op_apoios a
   JOIN op_voluntarios v ON v.cadastro_id=a.cadastro_id WHERE changes()=1 AND a.formulario_geral=1 AND v.id=?`)
   .bind(crypto.randomUUID(),'Área de atuação atualizada: '+area,req.headers.get('oai-authenticated-user-id'),now,id),
 ]);
 crmAssert(result[0].meta.changes===1,'O registro mudou. Atualize a lista.',409);
 return json({ok:true});
}
function crmVolunteerConversation(body){
 crmAssert(body&&typeof body==='object'&&!Array.isArray(body),'Registre a conversa inicial.');
 const conversa_data=crmDate(body.conversa_data,'a data da conversa',true);
 crmAssert(conversa_data<=crmToday(),'A data da conversa não pode estar no futuro.');
 return {
  conversa_data,
  area_atuacao:crmText(body.area_atuacao,100,'a área combinada',2),
  disponibilidade:crmText(body.disponibilidade,300,'a disponibilidade combinada',3),
  primeira_atividade:crmText(body.primeira_atividade,300,'a primeira atividade',3),
 };
}
function crmVolunteerHasConversation(row){
 return !!(row?.conversa_data&&row.area_atuacao&&row.disponibilidade&&row.primeira_atividade);
}
function crmVolunteerCpf(value){
 const input=crmText(value,14,'o CPF');
 if(!input)return '';
 crmAssert(/^(?:[0-9]{11}|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2})$/.test(input),'Confira o CPF informado.');
 const digits=input.replace(/[^0-9]/g,'');
 crmAssert(!/^([0-9])\1{10}$/.test(digits),'Confira o CPF informado.');
 for(const size of [9,10]){
  const sum=[...digits.slice(0,size)].reduce((acc,digit,index)=>acc+Number(digit)*(size+1-index),0);
  const check=(sum*10)%11;
  crmAssert(Number(digits[size])===(check===10?0:check),'Confira o CPF informado.');
 }
 return digits;
}
async function crmVolunteerDocumentKey(env){
 const encoded=env.VOLUNTEER_CPF_KEY;
 crmAssert(typeof encoded==='string'&&/^[a-zA-Z0-9+/]{43}=$/.test(encoded),'O CPF está temporariamente indisponível.',503);
 return crypto.subtle.importKey('raw',Uint8Array.from(atob(encoded),char=>char.charCodeAt(0)),{name:'AES-GCM'},false,['encrypt','decrypt']);
}
async function crmProtectVolunteerCpf(env,id,digits){
 const key=await crmVolunteerDocumentKey(env);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const encoder=new TextEncoder();
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(id)},key,encoder.encode(digits));
 return [iv,new Uint8Array(cipher)].map(bytes=>btoa(String.fromCharCode(...bytes))).join('.');
}
async function crmReadVolunteerCpf(env,id){
 const row=await env.DB.prepare('SELECT cpf_cifrado FROM voluntario_documentos WHERE voluntario_id=?').bind(id).first();
 crmAssert(row,'Nenhum CPF cadastrado.',404);
 const key=await crmVolunteerDocumentKey(env);
 const [iv,cipher]=row.cpf_cifrado.split('.').map(part=>Uint8Array.from(atob(part),char=>char.charCodeAt(0)));
 const digits=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},key,cipher);
 return new TextDecoder().decode(digits);
}
async function crmVolunteerDossier(env,id){
 id=crmID(id,'o voluntário',true);
 const item=await env.DB.prepare(`SELECT v.id,v.cadastro_id,v.etapa,v.area_atuacao,v.conversa_data,v.disponibilidade,v.primeira_atividade,
  c.nome,c.contato,c.regiao,c.mensagem,c.dados_formulario,d.cpf_final,d.atualizado_em AS documento_versao
  FROM op_voluntarios v JOIN cadastros c ON c.id=v.cadastro_id
  LEFT JOIN voluntario_documentos d ON d.voluntario_id=v.id WHERE v.id=? AND ${crmVolunteerMembers}`).bind(id).first();
 crmAssert(item,'Voluntário não encontrado.',404);
 return item;
}
async function crmVolunteerDocument(req,env,body){
 const member=await crmVolunteerDossier(env,body.id);
 if(body.revelar===true){
  const cpf=await crmReadVolunteerCpf(env,member.id);
  await crmAudit(env,req,'crm_voluntario_consultar_cpf',member.id,new Date().toISOString()).run();
  return json({cpf});
 }
 const cpf=crmVolunteerCpf(body.cpf);
 crmAssert(cpf,'Informe o CPF.');
 const encrypted=await crmProtectVolunteerCpf(env,member.id,cpf);
 const now=new Date(Math.max(Date.now(),(Date.parse(member.documento_versao)||0)+1)).toISOString();
 const write=env.DB.prepare(`INSERT INTO voluntario_documentos(voluntario_id,cpf_cifrado,cpf_final,atualizado_em)
  SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM op_voluntarios v WHERE v.id=? AND ${crmVolunteerMembers})
  AND (? IS NULL OR EXISTS(SELECT 1 FROM voluntario_documentos WHERE voluntario_id=? AND atualizado_em=?))
  ON CONFLICT(voluntario_id) DO UPDATE SET cpf_cifrado=excluded.cpf_cifrado,cpf_final=excluded.cpf_final,atualizado_em=excluded.atualizado_em
  WHERE voluntario_documentos.atualizado_em=?`)
  .bind(member.id,encrypted,cpf.slice(-4),now,member.id,body.versao||null,member.id,body.versao||null,body.versao||null);
 const actor=req.headers.get('oai-authenticated-user-id');
 const [result]=await env.DB.batch([write,crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
  [crypto.randomUUID(),actor,'crm_voluntario_registrar_cpf',member.id,now],'changes()=1')]);
 crmAssert(result.meta.changes===1,'A ficha mudou. Abra novamente antes de salvar.',409);
 return json({ok:true,cpf_final:cpf.slice(-4),documento_versao:now});
}
async function crmCreateVolunteer(req,env,body){
 const id=crmID(body.id,'o identificador do cadastro')||crypto.randomUUID();
 const previous=await env.DB.prepare(`SELECT 1 FROM op_voluntarios v JOIN cadastros c ON c.id=v.cadastro_id
  WHERE v.id=? AND c.privacidade_versao='cadastro-administrativo-2026-11'`).bind(id).first();
 if(previous)return json({ok:true,id});
 const nome=crmText(body.nome,100,'o nome',2),regiao=crmText(body.regiao,100,'o bairro e a cidade',2);
 const rawContact=crmText(body.contato,150,'o telefone ou e-mail',3);
 const contato=rawContact.includes('@')?crmEmail(rawContact):crmPhone(rawContact);
 crmAssert(contato,'Informe o telefone ou e-mail.');
 const answers={
  profissao:crmText(body.profissao,100,'a profissão ou ocupação'),
  motivacao:crmText(body.motivacao,400,'o motivo para participar',3),
  habilidades:crmText(body.habilidades,400,'as experiências ou habilidades'),
 };
 const conversation=crmVolunteerConversation(body);
 const cpf=crmVolunteerCpf(body.cpf);
 const cid=crypto.randomUUID(),caseId=crypto.randomUUID(),now=new Date().toISOString();
 const cipher=cpf?await crmProtectVolunteerCpf(env,id,cpf):null;
 const statements=[
  env.DB.prepare(`INSERT INTO cadastros(id,tipo,perfil,nome,contato,regiao,dados_formulario,privacidade_versao,situacao,criado_em,atualizado_em)
   VALUES(?,'voluntariado','voluntario',?,?,?,?,?,'concluido',?,?)`)
   .bind(cid,nome,contato,regiao,JSON.stringify(answers),'cadastro-administrativo-2026-11',now,now),
  crmGuardedInsert(env,'op_voluntarios',['id','cadastro_id','etapa',...Object.keys(conversation),'criado_em','atualizado_em'],
   [id,cid,'aprovado',...Object.values(conversation),now,now],'1=1'),
  crmUpsert(env,'op_apoios',caseId,{cadastro_id:cid,etapa:'concluido',formulario_geral:1},now),
  crmMovement(env,req,caseId,'crm_voluntario_cadastro_manual','Voluntário cadastrado após a conversa inicial. Área: '+conversation.area_atuacao+'.',now),
  crmAudit(env,req,'crm_voluntario_cadastro_manual',id,now),
 ];
 if(cipher)statements.push(env.DB.prepare('INSERT INTO voluntario_documentos(voluntario_id,cpf_cifrado,cpf_final,atualizado_em) VALUES(?,?,?,?)')
  .bind(id,cipher,cpf.slice(-4),now));
 await env.DB.batch(statements);
 return json({ok:true,id},201);
}
async function crmReviewVolunteer(req,env,body,options={}){
 const etapa=crmEnum(body.decisao,['em_avaliacao','aprovado','nao_aprovado'],'a decisão sobre a candidatura');
 if(options.account)crmAssert(etapa==='em_avaliacao','A decisão final é feita pela administração.',403);
 const conversation=etapa==='em_avaliacao'&&body.conversa!==undefined&&!options.account?crmVolunteerConversation(body.conversa):null;
 const note=crmText(body.registro,600,'a observação da avaliação',etapa==='nao_aprovado'?3:0);
 const action=etapa==='em_avaliacao'?'analisar':'concluir';
 return await crmProcessGeneral(req,env,{...body,acao:action,registro:note},{...options,volunteer:{etapa,conversation}});
}
async function crmProcessGeneral(req,env,body,{account=null,triage=false,volunteer=null}={}){
 const action=crmEnum(body.acao,['analisar','acompanhar','concluir'],'a ação');
 const old=body.id?await crmCaseCore(env,body.id):null;
 if(account)crmAssert(triage?!old&&action!=='acompanhar':!!old&&action!=='analisar','Ação fora da sua lista de pedidos.',403);
 if(old){
  crmAssert(old.formulario_geral&&!['concluido','arquivado'].includes(old.etapa),'Este formulário já está encerrado ou usa o acompanhamento de apoio.',409);
  crmAssert(body.atualizado_em===old.atualizado_em,'A ficha mudou. Abra novamente antes de salvar.',409);
 }
 const sourceID=old?.cadastro_id||crmID(body.cadastro_id,'o protocolo',true);
 const source=await env.DB.prepare('SELECT c.situacao,c.tipo FROM cadastros c WHERE c.id=? AND '+crmGeneralScope).bind(sourceID).first();
 crmAssert(source&&!['concluido','arquivado'].includes(source.situacao)&&(!triage||source.situacao==='novo'),'Formulário indisponível para acompanhamento.',409);
 const isVolunteer=source.tipo==='voluntariado';
 crmAssert(volunteer?isVolunteer:!isVolunteer||action==='acompanhar','Use os botões de avaliação da candidatura de voluntariado.');
 const prior=volunteer?await crmVolunteerRecord(env,sourceID):null;
 if(volunteer){
  crmAssert(!prior||['em_avaliacao','interessado'].includes(prior.etapa),'Esta candidatura já tem uma decisão.',409);
  if(volunteer.etapa==='aprovado')crmAssert(crmVolunteerHasConversation(prior),'Registre a conversa inicial com área, disponibilidade e primeira atividade antes de aprovar.',409);
 }
 const conversation=volunteer?.conversation||prior;
 const note=crmText(body.registro,600,action==='concluir'?'o desfecho':'a atualização',volunteer||action==='analisar'?0:3);
 const destination=account||body.destino===undefined?old?.destino_formulario||'':crmText(body.destino,160,'o destino');
 const professionalID=account||body.profissional_id===undefined?old?.profissional_id||null:crmID(body.profissional_id,'o responsável');
 if(professionalID&&professionalID!==old?.profissional_id){
  const staff=await crmRow(env,'op_profissionais',professionalID,'Responsável',true);
  crmAssert(staff.ativo,'Escolha um integrante ativo.');
 }
 const id=old?.id||crypto.randomUUID();
 const stage=action==='concluir'?'concluido':'em_analise';
 const now=new Date(Math.max(Date.now(),(Date.parse(old?.atualizado_em||'')||0)+1)).toISOString();
 const guard=account?' AND '+(triage?teamTriagePermission:teamAssignedPermission):'';
 const permissionArgs=account?[account]:[];
 const write=old
  ?env.DB.prepare(`UPDATE op_apoios SET etapa=?,profissional_id=?,destino_formulario=?,atualizado_em=?
   WHERE id=? AND atualizado_em=?${guard}`).bind(stage,professionalID,destination,now,id,old.atualizado_em,...permissionArgs)
  :crmGuardedInsert(env,'op_apoios',['id','cadastro_id','profissional_id','etapa','formulario_geral','destino_formulario','criado_em','atualizado_em'],
   [id,sourceID,professionalID,stage,1,destination,now,now],
   `EXISTS(SELECT 1 FROM cadastros c WHERE c.id=? AND ${crmGeneralScope} AND c.situacao=? AND ${crmNoCase}${guard})`,
   [sourceID,source.situacao,...permissionArgs]);
 const type=account?'equipe_formulario_'+action:'crm_formulario_'+action;
 const actor=req.headers.get('oai-authenticated-user-id');
 const title={analisar:'Formulário enviado para análise',acompanhar:'Andamento registrado',concluir:'Formulário concluído'}[action];
 const text=[title,destination?'Destino: '+destination:'',note].filter(Boolean).join('. ');
 const assessment=volunteer?env.DB.prepare(`INSERT INTO op_voluntarios(id,cadastro_id,etapa,area_atuacao,disponibilidade,
  conversa_data,primeira_atividade,criado_em,atualizado_em) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1
  ON CONFLICT(cadastro_id) DO UPDATE SET etapa=excluded.etapa,area_atuacao=excluded.area_atuacao,
  disponibilidade=excluded.disponibilidade,conversa_data=excluded.conversa_data,
  primeira_atividade=excluded.primeira_atividade,atualizado_em=excluded.atualizado_em`)
  .bind(crypto.randomUUID(),sourceID,volunteer.etapa,conversation?.area_atuacao||'',conversation?.disponibilidade||'',
   conversation?.conversa_data||null,conversation?.primeira_atividade||'',now,now):null;
 const decision=volunteer?{
  em_avaliacao:volunteer.conversation?'Conversa inicial registrada. Área: '+conversation.area_atuacao+' · '+conversation.disponibilidade+
    ' · Primeira atividade: '+conversation.primeira_atividade:'Candidatura em avaliação',
  aprovado:'Voluntário aprovado na área '+(conversation?.area_atuacao||''),
  nao_aprovado:'Candidatura não aprovada',
 }[volunteer.etapa]:null;
 const [change]=await env.DB.batch([write,...(assessment?[assessment]:[]),
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],
   [crypto.randomUUID(),id,type,decision?[decision,note].filter(Boolean).join('. '):text,actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
   [crypto.randomUUID(),actor,type,id,now],'changes()=1'),
  env.DB.prepare('UPDATE cadastros SET situacao=?,atualizado_em=? WHERE id=? AND changes()=1')
   .bind(stage==='concluido'?'concluido':'em_contato',now,sourceID),
 ]);
 crmAssert(change.meta.changes===1,'O formulário ou o acesso mudou. Atualize a lista.',409);
 return json({ok:true,id,atualizado_em:now});
}
function crmCompletionData(value,service){
 crmAssert(value&&typeof value==='object'&&!Array.isArray(value),'Informe como foi o apoio realizado.');
 const date=crmDate(value.data_ocorrencia,'a data do apoio',true);
 crmAssert(date<=crmToday(),'A data do apoio não pode estar no futuro.');
 const notes=crmText(value.notas,600,'como foi o apoio',3),quantity=value.quantidade;
 crmAssert(Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=100000,'Informe uma quantidade inteira de 1 a 100000.');
 crmAssert(service.tipo!=='atendimento'||quantity===1,'Registre um atendimento por ocorrência.');
 return {date,notes,quantity};
}
function crmCompletionInsert(env,caseId,serviceId,professionalId,event,now,guard,args=[]){
 return crmGuardedInsert(env,'crm_realizacoes',
  ['id','apoio_id','servico_id','profissional_id','data_ocorrencia','quantidade','status','notas','criado_em','atualizado_em'],
  [crypto.randomUUID(),caseId,serviceId,professionalId,event.date,event.quantity,'realizado',event.notes,now,now],
  guard,args);
}
async function crmCloseCase(req,env,b,account=null){
 const row=await crmCaseCore(env,b.id);
 crmAssert(!row.formulario_geral,'Registre o desfecho pela ficha do formulário.');
 crmAssert(!['concluido','arquivado'].includes(row.etapa),'Este pedido já está concluído ou arquivado.',409);
 crmAssert(b.atualizado_em===row.atualizado_em,'O pedido foi atualizado. Reabra a ficha.',409);
 const alreadyRecorded=await crmHasRealization(env,row.id);
 const service=b.realizacao===undefined?null:await crmCaseService(env,row.id);
 const event=service?crmCompletionData(b.realizacao,service):null;
 crmAssert(event||alreadyRecorded,'Registre primeiro o acolhimento, a entrega ou a atividade realizada.',409);
 crmAssert(!event||!alreadyRecorded,'O apoio já foi registrado. Reabra a ficha para concluir sem duplicar o atendimento.',409);
 const now=new Date(Math.max(Date.now(),Date.parse(row.atualizado_em)+1)).toISOString();
 const actor=req.headers.get('oai-authenticated-user-id');
 const action=account?'equipe_concluir_pedido':'crm_concluir_pedido';
 const permission=account?' AND '+teamAssignedPermission:'';
 const proof=event?'NOT EXISTS':'EXISTS';
 const statements=[
  env.DB.prepare(`UPDATE op_apoios SET etapa='concluido',atualizado_em=? WHERE id=? AND atualizado_em=?
   AND ${proof}(${crmRealizationProof})${permission}`)
   .bind(now,row.id,row.atualizado_em,row.id,row.id,...(account?[account]:[])),
 ];
 if(event)statements.push(crmCompletionInsert(env,row.id,service.servico_id,
  opsResponsibleArea(row.profissional_id)?null:row.profissional_id,event,now,'changes()=1'));
 statements.push(
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],
   [crypto.randomUUID(),row.id,action,event?'Pedido concluído. Apoio realizado: '+event.notes:'Pedido concluído com apoio registrado.',actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
   [crypto.randomUUID(),actor,action,row.id,now],'changes()=1'),
 );
 const [change]=await env.DB.batch(statements);
 crmAssert(change.meta.changes===1,'O pedido, o acesso ou o apoio registrado mudou. Atualize a ficha.',409);
 return json({ok:true,id:row.id,atualizado_em:now});
}
async function crmSaveCase(req,env,b,triageAccount=null){
 const triage=b.iniciar_triagem===true;
 const complete=triage&&b.etapa==='concluido'&&b.realizacao!==undefined;
 if(triageAccount)crmAssert(triage&&!b.profissional_id,'Confira a triagem da caixa de entrada.');
 if(triage)crmAssert(!b.id&&b.cadastro_id&&!b.nova_pessoa_nome&&(complete||['em_analise','lista_espera'].includes(b.etapa)),'Confira a classificação do pedido recebido.');
 const id=crmID(b.id,'o apoio')||crypto.randomUUID(),old=b.id?await crmCaseCore(env,id):null;const oldDetails=old?await env.DB.prepare('SELECT * FROM crm_apoio_detalhes WHERE apoio_id=?').bind(id).first():null;const etapa=crmEnum(b.etapa,crmStages,'a etapa'),priority=crmEnum(b.prioridade,crmPriorities,'a prioridade'),service=await crmService(env,b.servico_id,oldDetails?.servico_id);const area=opsResponsibleArea(b.profissional_id);
 const professionalID=area?.id||await crmCapableProfessional(env,b.profissional_id,service.id,oldDetails?.servico_id===service.id?old?.profissional_id:null);
 crmAssert(etapa!=='agendado'||professionalID,'Escolha uma área, equipe ou profissional responsável antes de marcar como agendado.');
 if(etapa==='encaminhado')crmAssert(await env.DB.prepare("SELECT 1 AS ok FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito','concluido') LIMIT 1").bind(id).first(),'Registre o destino na ação Encaminhar antes de usar esta etapa.');if(etapa==='concluido'&&!complete)crmAssert(await crmHasRealization(env,id),'Registre a entrega ou atividade realizada antes de concluir o pedido.');if(oldDetails&&oldDetails.servico_id!==service.id)crmAssert(!(await env.DB.prepare("SELECT 1 AS ok FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito') LIMIT 1").bind(id).first()),'Resolva ou cancele o encaminhamento ativo antes de mudar o tipo de apoio.',409);const deadline=crmDate(b.prazo,'o prazo'),nextAction=crmText(b.proxima_acao,300,'o próximo passo'),notes=crmText(b.notas,600,'as observações');
 let sourceID=crmID(b.cadastro_id,'o cadastro de origem'),personID=crmID(b.pessoa_id,'a identidade da pessoa'),source=null,newSource=false,newPerson=false,personName,contacts=[];
 if(old){crmAssert(!old.formulario_geral,'Atualize este formulário na Central de pedidos.');crmAssert(typeof b.atualizado_em==='string'&&b.atualizado_em===old.atualizado_em,'Este apoio foi alterado. Atualize a ficha antes de salvar.',409);crmAssert(!sourceID||sourceID===old.cadastro_id,'O cadastro de origem do apoio não pode ser trocado.');sourceID=old.cadastro_id;}
 if(!sourceID&&!old&&b.criar_cadastro===true&&!personID&&b.nova_pessoa_nome){personID=crypto.randomUUID();personName=crmText(b.nova_pessoa_nome,120,'o nome da nova pessoa',2);contacts=crmContacts(b.contatos||[]);newPerson=true;newSource=true;sourceID=crypto.randomUUID();}
 if(!sourceID){crmAssert(!old&&personID&&b.criar_cadastro===true,'Informe o nome da pessoa ou escolha um cadastro de origem.');const existingSource=await env.DB.prepare("SELECT c.id FROM cadastros c JOIN crm_cadastro_pessoas m ON m.cadastro_id=c.id WHERE m.pessoa_id=? AND c.tipo='pessoa' ORDER BY c.criado_em LIMIT 1").bind(personID).first();if(existingSource)sourceID=existingSource.id;else{const person=await crmRow(env,'crm_pessoas',personID,'Pessoa',true);personName=person.nome;contacts=await crmAll(env,'SELECT tipo,valor FROM crm_pessoa_contatos WHERE pessoa_id=?',[personID]);sourceID=crypto.randomUUID();newSource=true;}}
 if(!newSource){source=await crmRow(env,'cadastros',sourceID,'Cadastro',true);crmAssert(['pessoa','acolhimento','contato'].includes(source.tipo),'Escolha uma pessoa, um acolhimento ou um contato como origem.');}
 if(triage)crmAssert(source?.tipo==='acolhimento'&&source.situacao!=='arquivado','Este protocolo não está na fila de recebidos.',409);
 const mapping=newSource?null:await env.DB.prepare('SELECT pessoa_id FROM crm_cadastro_pessoas WHERE cadastro_id=?').bind(sourceID).first();if(mapping){crmAssert(!personID||personID===mapping.pessoa_id,'O cadastro está vinculado a outra pessoa. Use Conciliar identidade para corrigir o vínculo.',409);personID=mapping.pessoa_id;crmAssert(!b.nova_pessoa_nome,'Este cadastro já tem uma identidade conciliada.');}
 if(!personID&&b.nova_pessoa_nome){
  personID=crypto.randomUUID();
  personName=crmText(b.nova_pessoa_nome,120,'o nome da nova pessoa',2);
  contacts=crmContacts(b.contatos||[]);
  newPerson=true;
 }
 // A received request can be tracked while its person record is still pending review.
 if(personID&&!newPerson){
  const person=await crmRow(env,'crm_pessoas',personID,'Pessoa',true);
  crmAssert(person.ativo===1||mapping?.pessoa_id===personID,'A pessoa está inativa.');
 }
 const projectID=b.projeto_id===undefined?old?.projeto_id||null:crmID(b.projeto_id,'o projeto interno');if(projectID)await crmRow(env,'projetos_gestao',projectID,'Projeto interno',true);const publicProjectID=b.projeto_publico_id===undefined?old?.projeto_publico_id||null:b.projeto_publico_id||null;if(publicProjectID){crmAssert(typeof publicProjectID==='string'&&publicProjectID.length<=80,'Confira o projeto divulgado.');await crmRow(env,'projetos_publicos',publicProjectID,'Projeto divulgado',true);}
 let now=new Date().toISOString();if(old&&now<=old.atualizado_em)now=new Date(Date.parse(old.atualizado_em)+1).toISOString();const identityGuard=mapping?' AND EXISTS(SELECT 1 FROM crm_cadastro_pessoas WHERE cadastro_id=? AND pessoa_id=?)':'',identityArgs=mapping?[sourceID,personID]:[];const attempt=crypto.randomUUID(),claimGuard='EXISTS(SELECT 1 FROM crm_apoio_detalhes WHERE apoio_id=? AND versao=?)',claimArgs=[id,attempt],afterGuard='EXISTS(SELECT 1 FROM op_apoios a JOIN crm_apoio_detalhes d ON d.apoio_id=a.id WHERE a.id=? AND a.atualizado_em=? AND d.versao=?)',afterArgs=[id,now,attempt],stmts=[];
 if(area)stmts.push(opsInsertResponsibleArea(env,area,now));
 // Claim a per-attempt nonce before any dependent write. Timestamp equality alone is not a race-safe token.
 if(old){if(oldDetails)stmts.push(env.DB.prepare('UPDATE crm_apoio_detalhes SET servico_id=?,prioridade=?,prazo=?,versao=? WHERE apoio_id=? AND versao=? AND EXISTS(SELECT 1 FROM op_apoios WHERE id=? AND atualizado_em=?)'+identityGuard).bind(service.id,priority,deadline,attempt,id,oldDetails.versao,id,old.atualizado_em,...identityArgs));else stmts.push(env.DB.prepare('INSERT INTO crm_apoio_detalhes(apoio_id,servico_id,prioridade,prazo,versao) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM op_apoios WHERE id=? AND atualizado_em=?)'+identityGuard+' ON CONFLICT(apoio_id) DO NOTHING').bind(id,service.id,priority,deadline,attempt,id,old.atualizado_em,...identityArgs));}
 const beforeGuard=old?claimGuard:'1=1',beforeArgs=old?claimArgs:[];
 if(newPerson){stmts.push(crmGuardedInsert(env,'crm_pessoas',['id','nome','ativo','criado_em','atualizado_em'],[personID,personName,1,now,now],beforeGuard,beforeArgs),...contacts.map(c=>crmGuardedInsert(env,'crm_pessoa_contatos',['pessoa_id','tipo','valor'],[personID,c.tipo,c.valor],beforeGuard,beforeArgs)));}
 if(newSource)stmts.push(crmNewSource(env,sourceID,personName,contacts,now));
 const values={cadastro_id:sourceID,projeto_id:projectID,projeto_publico_id:publicProjectID,profissional_id:professionalID,etapa,proxima_acao:nextAction,notas:notes};const coreIndex=stmts.length;
 if(old)stmts.push(env.DB.prepare('UPDATE op_apoios SET '+Object.keys(values).map(k=>k+'=?').join(',')+',atualizado_em=? WHERE id=? AND atualizado_em=? AND '+claimGuard).bind(...Object.values(values),now,id,old.atualizado_em,...claimArgs));else if(triage||mapping){
  const access=triageAccount?' AND '+teamTriagePermission:'';
  const sourceGuard=triage?'EXISTS(SELECT 1 FROM cadastros c WHERE c.id=? AND '+crmReceivedScope+access+')':'1=1';
  stmts.push(crmGuardedInsert(env,'op_apoios',['id',...Object.keys(values),'criado_em','atualizado_em'],
   [id,...Object.values(values),now,now],sourceGuard+identityGuard,[...(triage?[sourceID]:[]),...(triageAccount?[triageAccount]:[]),...identityArgs]));
 }else stmts.push(crmUpsert(env,'op_apoios',id,values,now));
 if(!old)stmts.push(crmGuardedInsert(env,'crm_apoio_detalhes',['apoio_id','servico_id','prioridade','prazo','versao'],
  [id,service.id,priority,deadline,attempt],'EXISTS(SELECT 1 FROM op_apoios WHERE id=?)',[id]));
 // A concurrent, different identity mapping must abort the whole batch instead of silently choosing one person.
 if(personID&&!mapping)stmts.push(env.DB.prepare('INSERT INTO crm_cadastro_pessoas(cadastro_id,pessoa_id,criado_em,atualizado_em) SELECT ?,?,?,? WHERE '+afterGuard).bind(sourceID,personID,now,now,...afterArgs));
 const actor=req.headers.get('oai-authenticated-user-id');
 const action=triageAccount?(complete?'equipe_concluir_pedido':'equipe_classificar_pedido'):complete?'crm_concluir_pedido':'crm_salvar_apoio';
 const event=complete?crmCompletionData(b.realizacao,service):null;
 if(event)stmts.push(crmCompletionInsert(env,id,service.id,area?null:professionalID,event,now,afterGuard,afterArgs));
 const assignment=old&&professionalID!==old.profissional_id
  ?professionalID?'Responsável definido: '+(area?.nome||(await env.DB.prepare('SELECT nome FROM op_profissionais WHERE id=?').bind(professionalID).first())?.nome||'Integrante cadastrado'):'Responsável removido.'
  :'';
 const updates=[assignment,old&&nextAction!==old.proxima_acao&&nextAction?'Próximo passo: '+nextAction:'',
  old&&notes!==old.notas&&notes?'Anotação: '+notes:''].filter(Boolean);
 const text=event?'Pedido concluído. Apoio realizado: '+event.notes
  :triage?'Pedido enviado para análise. Tipo de apoio: '+service.nome+'.'+(professionalID?' Responsável definido.':'')
  :old?(updates.join('. ')||'Acompanhamento atualizado.'):personID?'Acompanhamento iniciado com cadastro de pessoa.':'Acompanhamento iniciado a partir do cadastro recebido.';
 stmts.push(
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],[crypto.randomUUID(),actor,action,id,now],afterGuard,afterArgs),
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],[crypto.randomUUID(),id,action,text,actor,now],afterGuard,afterArgs)
 );
 const result=await env.DB.batch(stmts);if(triage)crmAssert(result[coreIndex]?.meta?.changes===1,'Este pedido já foi classificado ou saiu da fila. Atualize a lista.',409);crmAssert(!old||result[coreIndex]?.meta?.changes!==0,'Este apoio foi alterado durante o salvamento. Atualize a ficha.',409);return json({ok:true,id,cadastro_id:sourceID,pessoa_id:personID,atualizado_em:now});
}
// Encerrar sem apoio: fecha o acompanhamento com motivo, sem contar como atendimento realizado.
const crmCloseReasons={sem_retorno:'Sem retorno da pessoa',desistiu:'A pessoa desistiu do pedido',fora_perfil:'Fora do perfil atendido pelo Instituto',outra_instituicao:'Atendido por outra instituição',duplicado:'Pedido duplicado',outro:'Outro motivo'};
async function crmEndCase(req,env,b){
 const row=await crmCaseCore(env,b.id);
 crmAssert(!row.formulario_geral,'Registre o desfecho pela ficha do formulário.');
 crmAssert(!['concluido','arquivado'].includes(row.etapa),'Este acompanhamento já está concluído ou encerrado.',409);
 crmAssert(b.atualizado_em===row.atualizado_em,'O pedido foi atualizado. Reabra a ficha.',409);
 const motivo=crmEnum(b.motivo,Object.keys(crmCloseReasons),'o motivo do encerramento');
 const note=crmText(b.registro,600,'a observação do encerramento',motivo==='outro'?3:0);
 crmAssert(!(await env.DB.prepare("SELECT 1 AS ok FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito') LIMIT 1").bind(row.id).first()),'Há um encaminhamento aguardando retorno. Registre o retorno ou cancele o encaminhamento antes de encerrar.',409);
 const now=new Date(Math.max(Date.now(),Date.parse(row.atualizado_em)+1)).toISOString(),actor=req.headers.get('oai-authenticated-user-id');
 const text='Acompanhamento encerrado sem apoio. Motivo: '+crmCloseReasons[motivo]+'.'+(note?' Observação: '+note:'');
 const [change]=await env.DB.batch([
  env.DB.prepare("UPDATE op_apoios SET etapa='arquivado',atualizado_em=? WHERE id=? AND atualizado_em=? AND etapa NOT IN ('concluido','arquivado')").bind(now,row.id,row.atualizado_em),
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],[crypto.randomUUID(),row.id,'crm_encerrar_sem_apoio',text,actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],[crypto.randomUUID(),actor,'crm_encerrar_sem_apoio',row.id,now],'changes()=1'),
 ]);
 crmAssert(change.meta.changes===1,'O pedido mudou durante o encerramento. Atualize a ficha.',409);
 return json({ok:true,id:row.id,atualizado_em:now});
}
// Reabrir: volta para Análise e pendências. Os apoios já registrados continuam valendo nos resultados.
async function crmReopenCase(req,env,b){
 const row=await crmCaseCore(env,b.id);
 crmAssert(!row.formulario_geral,'Este formulário usa a ficha da Central de pedidos.');
 crmAssert(['concluido','arquivado'].includes(row.etapa),'Este acompanhamento já está aberto.',409);
 crmAssert(b.atualizado_em===row.atualizado_em,'O pedido foi atualizado. Reabra a ficha.',409);
 const note=crmText(b.registro,600,'o motivo da reabertura',3);
 const now=new Date(Math.max(Date.now(),Date.parse(row.atualizado_em)+1)).toISOString(),actor=req.headers.get('oai-authenticated-user-id');
 const [change]=await env.DB.batch([
  env.DB.prepare("UPDATE op_apoios SET etapa='em_analise',atualizado_em=? WHERE id=? AND atualizado_em=? AND etapa IN ('concluido','arquivado')").bind(now,row.id,row.atualizado_em),
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],[crypto.randomUUID(),row.id,'crm_reabrir_pedido','Acompanhamento reaberto. Motivo: '+note,actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],[crypto.randomUUID(),actor,'crm_reabrir_pedido',row.id,now],'changes()=1'),
 ]);
 crmAssert(change.meta.changes===1,'O pedido mudou durante a reabertura. Atualize a ficha.',409);
 return json({ok:true,id:row.id,atualizado_em:now});
}
// Responder quem pediu: o envio é feito pela equipe (WhatsApp, e-mail ou ligação). Aqui só fica o registro.
async function crmRegisterReply(req,env,b){
 const source=await crmRow(env,'cadastros',crmID(b.cadastro_id,'o protocolo',true),'Protocolo',true);
 const channel=crmEnum(b.canal,Object.keys(crmReplyChannels),'o canal da resposta');
 const template=crmEnum(b.modelo,Object.keys(crmReplyTemplates),'o modelo da mensagem');
 const note=crmText(b.registro,300,'a observação');
 const kase=await env.DB.prepare('SELECT id FROM op_apoios WHERE cadastro_id=?').bind(source.id).first();
 const now=new Date().toISOString(),actor=req.headers.get('oai-authenticated-user-id');
 const text='Resposta enviada por '+crmReplyChannels[channel]+': '+crmReplyTemplates[template]+'.'+(note?' '+note:'');
 const statements=[];
 if(kase)statements.push(crmMovement(env,req,kase.id,'crm_resposta',text,now));
 else statements.push(env.DB.prepare("UPDATE cadastros SET situacao='em_contato',notas=CASE WHEN notas='' THEN ? ELSE notas||? END,atualizado_em=? WHERE id=? AND situacao IN ('novo','em_contato')").bind(text,'\n'+text,now,source.id));
 statements.push(env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),actor,'crm_resposta',kase?.id||source.id,now));
 await env.DB.batch(statements);
 return json({ok:true,id:kase?.id||source.id,atualizado_em:now});
}
// Mudar etapa à mão, sempre com motivo no histórico.
async function crmChangeStage(req,env,b){
 const row=await crmCaseCore(env,b.id);
 crmAssert(!row.formulario_geral,'Este formulário usa a ficha da Central de pedidos.');
 crmAssert(!['concluido','arquivado'].includes(row.etapa),'Reabra o pedido antes de mudar a etapa.',409);
 crmAssert(b.atualizado_em===row.atualizado_em,'O pedido foi atualizado. Reabra a ficha.',409);
 const stage=crmEnum(b.etapa,Object.keys(crmManualStages),'a nova etapa');
 crmAssert(stage!==row.etapa,'O pedido já está nesta etapa.');
 crmAssert(!(row.etapa==='encaminhado'&&await env.DB.prepare("SELECT 1 AS ok FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito') LIMIT 1").bind(row.id).first()),'Há um encaminhamento ativo. Registre o retorno dele antes de mudar a etapa.',409);
 const note=crmText(b.registro,600,'o motivo da mudança',3);
 const now=new Date(Math.max(Date.now(),Date.parse(row.atualizado_em)+1)).toISOString(),actor=req.headers.get('oai-authenticated-user-id');
 const [change]=await env.DB.batch([
  env.DB.prepare("UPDATE op_apoios SET etapa=?,atualizado_em=? WHERE id=? AND atualizado_em=? AND etapa NOT IN ('concluido','arquivado')").bind(stage,now,row.id,row.atualizado_em),
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],[crypto.randomUUID(),row.id,'crm_mudar_etapa','Etapa: '+crmManualStages[stage]+'. Motivo: '+note,actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],[crypto.randomUUID(),actor,'crm_mudar_etapa',row.id,now],'changes()=1'),
 ]);
 crmAssert(change.meta.changes===1,'O pedido mudou durante a alteração. Atualize a ficha.',409);
 return json({ok:true,id:row.id,atualizado_em:now});
}
async function crmSaveReferral(req,env,body){
 const id=crmID(body.id,'o encaminhamento')||crypto.randomUUID();
 const old=body.id?await crmRow(env,'crm_encaminhamentos',id,'Encaminhamento',true):null;
 const caseID=crmID(body.apoio_id,'o apoio',true);
 const support=await crmCaseCore(env,caseID),detail=await crmCaseService(env,caseID);
 crmAssert(!old||old.apoio_id===caseID,'O apoio do encaminhamento não pode ser trocado.');
 crmAssert(!old||body.atualizado_em===undefined||body.atualizado_em===old.atualizado_em,
  'Este encaminhamento foi atualizado. Reabra a ficha para conferir antes de salvar.',409);
 const unitID=crmID(body.unidade_id,'o destino',true);
 crmAssert(!old||old.unidade_id===unitID,'O destino do encaminhamento não pode ser trocado. Cancele este e registre outro.');
 await crmCapableUnit(env,unitID,detail.servico_id,old?.unidade_id);
 const professionalID=await crmCapableProfessional(env,body.profissional_id,detail.servico_id,old?.profissional_id);
 const status=crmEnum(body.status,Object.keys(crmReferralStates),'a situação do encaminhamento');
 const returnDate=crmDate(body.retorno_previsto,'o retorno previsto');
 const notes=crmText(body.notas,600,'as observações');
 const channel=crmEnum(body.canal_envio??old?.canal_envio??'',['',...Object.keys(crmReferralChannels)],'o canal do encaminhamento');
 const sentOn=crmDate(body.data_envio===undefined?old?.data_envio:body.data_envio,'a data do encaminhamento');
 crmAssert(Boolean(channel)===Boolean(sentOn),'Informe juntos o canal e a data do encaminhamento.');
 crmAssert(!sentOn||sentOn<=crmToday(),'A data do encaminhamento não pode estar no futuro.');
 crmAssert(!sentOn||!returnDate||returnDate>=sentOn,'A previsão de retorno deve ser igual ou posterior à data do envio.');
 const active=['aguardando','aceito'].includes(status);
 if(active){
  crmAssert(!['arquivado','concluido'].includes(support.etapa),'Reabra o pedido antes de encaminhá-lo.');
  const existing=await env.DB.prepare("SELECT id FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito') AND id<>?").bind(caseID,id).first();
  crmAssert(!existing,'Já existe um encaminhamento ativo. Atualize-o antes de criar outro.',409);
 }
 const now=new Date(Math.max(Date.now(),Date.parse(support.atualizado_em)+1,(old?Date.parse(old.atualizado_em)+1:0))).toISOString();
 // Lock and check the same case version used to validate this handoff.
 // This prevents a concurrent close or reassignment from leaving an active referral behind.
 const caseState="id=? AND atualizado_em=?"+(active?" AND etapa NOT IN ('arquivado','concluido')":'');
 const guardArgs=[caseID,support.atualizado_em];
 const claim=env.DB.prepare('UPDATE op_apoios SET atualizado_em=atualizado_em WHERE '+caseState).bind(...guardArgs);
 const caseGuard='changes()=1';
 const values=[caseID,unitID,professionalID,status,returnDate,notes,channel,sentOn];
 const write=old
  ?env.DB.prepare(`UPDATE crm_encaminhamentos SET profissional_id=?,status=?,retorno_previsto=?,notas=?,
   canal_envio=?,data_envio=?,atualizado_em=? WHERE id=? AND atualizado_em=? AND ${caseGuard}`)
   .bind(...values.slice(2),now,id,old.atualizado_em)
  :crmGuardedInsert(env,'crm_encaminhamentos',
   ['id','apoio_id','unidade_id','profissional_id','status','retorno_previsto','notas','canal_envio','data_envio','criado_em','atualizado_em'],
   [id,...values,now,now],caseGuard);
 const unit=await crmRow(env,'crm_unidades',unitID,'Destino',true);
 const professional=professionalID?await crmRow(env,'op_profissionais',professionalID,'Profissional',true):null;
 const event=[
  (old?'Encaminhamento atualizado':'Encaminhamento registrado')+' para '+unit.nome+(professional?' · '+professional.nome:''),
  'Situação: '+(old&&old.status!==status?crmReferralStates[old.status]+' → ':'')+crmReferralStates[status],
  sentOn?'Envio em '+sentOn.split('-').reverse().join('/')+' por '+crmReferralChannels[channel]:'',
  returnDate?'Retorno previsto para '+returnDate.split('-').reverse().join('/'):'',
  notes?'Observações: '+notes:'',
  old?.notas&&old.notas!==notes?'Observações anteriores: '+old.notas:'',
 ].filter(Boolean).join('. ');
 const actor=req.headers.get('oai-authenticated-user-id');
 const statements=[claim,write,
  crmGuardedInsert(env,'crm_movimentos',['id','apoio_id','tipo','texto','ator','criado_em'],
   [crypto.randomUUID(),caseID,'crm_encaminhar_apoio',event,actor,now],'changes()=1'),
  crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
   [crypto.randomUUID(),actor,'crm_encaminhar_apoio',id,now],'changes()=1'),
 ];
 if(active)statements.push(env.DB.prepare("UPDATE op_apoios SET etapa=CASE WHEN etapa='agendado' THEN etapa ELSE 'encaminhado' END,atualizado_em=? WHERE id=? AND changes()=1").bind(now,caseID));
 else if(['recusado','cancelado'].includes(status))statements.push(env.DB.prepare(`UPDATE op_apoios SET etapa=CASE
  WHEN etapa='encaminhado' AND NOT EXISTS(SELECT 1 FROM crm_encaminhamentos WHERE apoio_id=? AND status IN ('aguardando','aceito'))
  THEN 'em_analise' ELSE etapa END,atualizado_em=? WHERE id=? AND changes()=1`).bind(caseID,now,caseID));
 else statements.push(env.DB.prepare('UPDATE op_apoios SET atualizado_em=? WHERE id=? AND changes()=1').bind(now,caseID));
 const [,result]=await env.DB.batch(statements);
 crmAssert(result.meta.changes===1,'O pedido ou o encaminhamento mudou. Reabra a ficha para conferir antes de salvar.',409);
 return json({ok:true,id,atualizado_em:now});
}
async function crmSaveRealization(req,env,b){const id=crmID(b.id,'a realização')||crypto.randomUUID(),old=b.id?await crmRow(env,'crm_realizacoes',id,'Realização',true):null,caseID=crmID(b.apoio_id,'o apoio',true),support=await crmCaseCore(env,caseID),detail=await crmCaseService(env,caseID);crmAssert(!old||old.apoio_id===caseID,'O apoio da realização não pode ser trocado.');const service=await crmService(env,b.servico_id||old?.servico_id||detail.servico_id,old?.servico_id),when=crmDate(b.data_ocorrencia,'a data da realização',true),status=crmEnum(b.status,['realizado','cancelado'],'a situação da realização'),notes=crmText(b.notas,600,'as observações');crmAssert(when<=crmToday(),'Uma realização futura não pode ser confirmada.');crmAssert(Number.isSafeInteger(b.quantidade)&&b.quantidade>=1&&b.quantidade<=100000,'Informe uma quantidade inteira de 1 a 100000.');crmAssert(service.tipo!=='atendimento'||b.quantidade===1,'Atendimentos devem ter quantidade 1 por ocorrência.');crmAssert(status!=='cancelado'||notes.length>=3,'Explique o motivo do cancelamento nas observações.');const professionalID=await crmCapableProfessional(env,b.profissional_id===undefined?(old?old.profissional_id:opsResponsibleArea(support.profissional_id)?null:support.profissional_id):b.profissional_id,service.id,old?.servico_id===service.id?old?.profissional_id:null),unitID=await crmCapableUnit(env,b.unidade_id===undefined?old?.unidade_id||null:b.unidade_id,service.id,old?.servico_id===service.id?old?.unidade_id:null),agendaID=crmID(b.agenda_id===undefined?old?.agenda_id:b.agenda_id,'a atividade de agenda');if(old)crmAssert(agendaID===old.agenda_id,'O vínculo com a agenda não pode ser trocado após o registro.');if(agendaID){const agenda=await crmRow(env,'op_agenda',agendaID,'Atividade de agenda',true);crmAssert(agenda.cadastro_id===support.cadastro_id&&(!agenda.apoio_id||agenda.apoio_id===caseID),'A atividade de agenda pertence a outro cadastro ou pedido.');crmAssert(agenda.situacao==='realizado'||(old&&status==='cancelado'),'Confirme primeiro a realização da atividade na agenda.');crmAssert(new Date(Date.parse(agenda.data_hora)-3*3600000).toISOString().slice(0,10)===when,'A data precisa corresponder ao dia da atividade de agenda no horário de Brasília.');const duplicate=await env.DB.prepare('SELECT id FROM crm_realizacoes WHERE agenda_id=? AND id<>?').bind(agendaID,id).first();crmAssert(!duplicate,'Esta atividade de agenda já possui uma realização vinculada.',409);}
 const now=new Date().toISOString(),values={apoio_id:caseID,servico_id:service.id,profissional_id:professionalID,unidade_id:unitID,agenda_id:agendaID,data_ocorrencia:when,quantidade:b.quantidade,status,notas:notes};const statements=[crmUpsert(env,'crm_realizacoes',id,values,now)];if(status==='cancelado')statements.push(env.DB.prepare("UPDATE op_apoios SET etapa='em_analise',atualizado_em=? WHERE id=? AND etapa='concluido' AND NOT EXISTS(SELECT 1 FROM crm_realizacoes r WHERE r.apoio_id=op_apoios.id AND r.status='realizado' AND (r.agenda_id IS NULL OR EXISTS(SELECT 1 FROM op_agenda a WHERE a.id=r.agenda_id AND a.situacao='realizado'))) AND NOT EXISTS(SELECT 1 FROM op_agenda a WHERE a.apoio_id=op_apoios.id AND a.situacao='realizado' AND NOT EXISTS(SELECT 1 FROM crm_realizacoes r WHERE r.agenda_id=a.id))").bind(now,caseID));return crmWrite(env,req,id,statements,'crm_registrar_realizacao',caseID,status==='cancelado'?'Realização cancelada. Sem outra confirmação, um pedido concluído volta à análise.':'Entrega ou atividade realizada registrada; indicadores consultam este evento.',now);
}
async function crmSaveTask(req,env,b){const id=crmID(b.id,'a tarefa')||crypto.randomUUID(),old=b.id?await crmRow(env,'crm_tarefas',id,'Tarefa',true):null,caseID=crmID(b.apoio_id,'o apoio',true);await crmCaseCore(env,caseID);crmAssert(!old||old.apoio_id===caseID,'O apoio da tarefa não pode ser trocado.');const responsibleID=crmID(b.responsavel_id,'o responsável');if(responsibleID){const p=await crmRow(env,'op_profissionais',responsibleID,'Responsável',true);crmAssert(p.ativo===1||old?.responsavel_id===responsibleID,'O responsável está inativo.');}const values={apoio_id:caseID,responsavel_id:responsibleID,titulo:crmText(b.titulo,200,'o título da tarefa',2),prazo:crmDate(b.prazo,'o prazo da tarefa',true),situacao:crmEnum(b.situacao,['aberta','concluida','cancelada'],'a situação da tarefa')},now=new Date().toISOString();return crmWrite(env,req,id,[crmUpsert(env,'crm_tarefas',id,values,now)],'crm_salvar_tarefa',caseID,'Tarefa '+values.situacao+': '+values.titulo,now);}
// Period report for printing. Read-only; contacts and form answers are never included.
const crmReportTypes={acolhimento:'Pedido de apoio',voluntariado:'Voluntariado',ajudante:'Quero ajudar ou doar',parcerias:'Parceria',contato:'Contato geral',pessoa:'Registro manual'};
const crmClosingActions="('crm_concluir_pedido','equipe_concluir_pedido','crm_formulario_concluir','equipe_formulario_concluir')";
async function crmReport(env,url){
 const start=crmDate(url.searchParams.get('inicio'),'a data inicial',true),end=crmDate(url.searchParams.get('fim'),'a data final',true);
 crmAssert(start<=end,'A data inicial deve vir antes da data final.');
 crmAssert((Date.parse(end)-Date.parse(start))/86400000<=3660,'Escolha um período de até 10 anos.');
 const full=url.searchParams.get('completo')==='1',names=full||url.searchParams.get('nomes')==='1';
 const received="(a.id IS NOT NULL OR "+crmSubmittedScope+") AND date(c.criado_em,'-3 hours') BETWEEN ? AND ?";
 const from=crmRequestSource+' WHERE '+received,args=[start,end];
 const rows=`SELECT c.id AS cadastro_id,c.tipo,${crmRequestStage} AS etapa,s.nome AS servico_nome`+from;
 const porTipo=await crmAll(env,'SELECT tipo,count(*) AS total FROM ('+rows+') x GROUP BY tipo ORDER BY total DESC,tipo',args);
 const porEtapa=await crmAll(env,'SELECT etapa,count(*) AS total FROM ('+rows+') x GROUP BY etapa ORDER BY total DESC,etapa',args);
 const porServico=await crmAll(env,"SELECT COALESCE(servico_nome,'Ainda sem classificação') AS nome,count(*) AS total FROM ("+rows+") x GROUP BY COALESCE(servico_nome,'Ainda sem classificação') ORDER BY total DESC,nome",args);
 const referralDate="COALESCE(r.data_envio,date(r.criado_em,'-3 hours')) BETWEEN ? AND ?";
 const encaminhamentos=await crmAll(env,'SELECT r.status,u.nome AS destino,count(*) AS total'+crmReferralSource+' WHERE '+referralDate+' GROUP BY r.status,u.nome ORDER BY u.nome,r.status',args);
 const realizacoes=await crmAll(env,"SELECT s.nome,s.unidade_medida,count(*) AS registros,COALESCE(sum(r.quantidade),0) AS quantidade FROM crm_realizacoes r JOIN crm_servicos s ON s.id=r.servico_id WHERE r.status='realizado' AND r.data_ocorrencia BETWEEN ? AND ? GROUP BY s.nome,s.unidade_medida ORDER BY s.nome",args);
 const concluidos=(await env.DB.prepare("SELECT count(DISTINCT apoio_id) AS total FROM crm_movimentos WHERE tipo IN "+crmClosingActions+" AND date(criado_em,'-3 hours') BETWEEN ? AND ?").bind(...args).first()).total;
 const total=(await env.DB.prepare('SELECT count(*) AS total'+from).bind(...args).first()).total;
 const limit=2000;
 const items=await crmAll(env,`SELECT c.id AS cadastro_id,a.id,c.tipo,c.criado_em AS recebido_em,${crmRequestStage} AS etapa,
  s.nome AS servico_nome,d.prioridade,e.nome AS responsavel_nome,a.destino_formulario,
  (SELECT u.nome ${crmReferralSource} WHERE r.apoio_id=a.id ORDER BY r.criado_em DESC,r.id LIMIT 1) AS destino_encaminhamento,
  (SELECT max(mv.criado_em) FROM crm_movimentos mv WHERE mv.apoio_id=a.id AND mv.tipo IN ${crmClosingActions}) AS concluido_em
  ${names?',COALESCE(p.nome,c.nome) AS nome':''}${full?',c.contato,c.email,c.organizacao,c.regiao,c.canal_retorno,c.horario_retorno,c.mensagem,c.dados_formulario,a.proxima_acao':''}`+from+' ORDER BY c.criado_em,c.id LIMIT ?',[...args,limit]);
 return {inicio:start,fim:end,gerado_em:new Date().toISOString(),com_nomes:names,completo:full,
  resumo:{pedidos_recebidos:total,concluidos_no_periodo:concluidos,
   encaminhamentos_no_periodo:encaminhamentos.reduce((n,r)=>n+Number(r.total),0),
   realizacoes_no_periodo:realizacoes.reduce((n,r)=>n+Number(r.registros),0)},
  por_tipo:porTipo.map(r=>({...r,rotulo:crmReportTypes[r.tipo]||r.tipo})),por_etapa:porEtapa,por_servico:porServico,
  encaminhamentos:encaminhamentos.map(r=>({...r,situacao:crmReferralStates[r.status]||r.status})),realizacoes,
  items:items.map(r=>({...r,protocolo:String(r.cadastro_id).slice(0,8).toUpperCase(),tipo_rotulo:crmReportTypes[r.tipo]||r.tipo,
   destino:r.destino_encaminhamento||r.destino_formulario||''})),
  itens_truncados:total>limit,
  criterio:'Pedidos contados pela data de chegada (horário de Brasília). Encaminhamentos pela data de envio, ou de registro quando o envio não foi informado. Entregas pela data em que aconteceram. Concluídos pela data da conclusão. '+(full?'Versão completa para a equipe: inclui contatos, mensagens e respostas originais dos formulários.':'Contatos e respostas dos formulários não entram nesta versão.')};
}
async function handleCrmAdmin(req,env,path,url=new URL(req.url)){
 if(!path.startsWith('/api/admin/crm/'))return;
 if(!admin(req))return json({error:'Acesso restrito à administração.'},403);
 if(req.method!=='GET'&&!sameOrigin(req))return json({error:'Origem não permitida.'},403);
 const route=path.slice('/api/admin/crm/'.length);
 try{
  if(req.method==='GET'){
   if(route==='novos'){const row=await env.DB.prepare('SELECT count(*) AS total,max(c.criado_em) AS ultimo_em FROM cadastros c WHERE '+crmInboxScope).first();return json({total:Number(row?.total)||0,ultimo_em:row?.ultimo_em||null});}
   if(route==='base')return json(await crmBase(env,url));
   if(route==='casos')return json(await crmCaseList(env,url));
   if(route==='recebidos')return json(await crmReceivedList(env,url));
   if(route==='ficha-recebida')return await crmReceipt(req,env,url.searchParams.get('id'));
   if(route==='voluntarios/ficha')return json({item:await crmVolunteerDossier(env,url.searchParams.get('id'))});
   if(route==='voluntarios/integrantes')return json(await crmVolunteerDirectory(env,url));
   if(route==='pedidos')return json(await crmRequestList(env,url));
   if(route==='encaminhamentos')return json(await crmReferralList(env,url));
   if(route==='relatorio')return json(await crmReport(env,url));
   if(/^casos\/[a-f0-9-]+\/historico$/i.test(route)){
    const id=crmID(route.split('/')[1],'o pedido',true);
    await crmCaseCore(env,id);
    return json(await crmCaseHistory(env,id,crmPagination(url).pagina));
   }
   if(/^casos\/[a-f0-9-]+$/i.test(route))return json(await crmCaseDetail(env,crmID(route.split('/')[1],'o apoio',true)));
   if(route==='resumo')return json(await crmSummary(env,url.searchParams.get('periodo')));
   if(['pessoas','profissionais','unidades','servicos'].includes(route))return json(await crmEntityList(env,route,url));
   if(['realizacoes','tarefas'].includes(route))return json(await crmGlobalList(env,route,url));
   return json({error:'Consulta do CRM não encontrada.'},404);
  }
  if(req.method!=='POST')return json({error:'Método não permitido.'},405);
  if(route==='ficha-recebida')return await crmReceipt(req,env,(await crmBody(req)).id);
  const handlers={pessoas:crmSavePerson,vinculos:crmSaveLink,servicos:crmSaveService,'servicos/iniciais':crmStarterServices,unidades:crmSaveUnit,profissionais:crmSaveProfessional,casos:crmSaveCase,'casos/concluir':crmCloseCase,'casos/encerrar':crmEndCase,'casos/reabrir':crmReopenCase,'casos/etapa':crmChangeStage,respostas:crmRegisterReply,'formularios/andamento':crmProcessGeneral,'voluntarios/avaliar':crmReviewVolunteer,'voluntarios/area':crmSaveVolunteerArea,'voluntarios/cadastrar':crmCreateVolunteer,'voluntarios/documento':crmVolunteerDocument,encaminhamentos:crmSaveReferral,realizacoes:crmSaveRealization,tarefas:crmSaveTask};const handler=handlers[route];if(!handler)return json({error:'Ação do CRM não encontrada.'},404);return await handler(req,env,await crmBody(req));
 }catch(error){if(error instanceof CrmInputError)return json({error:error.message},error.status);if(/UNIQUE constraint failed/i.test(error.message))return json({error:'Já existe um vínculo ou registro equivalente. Atualize a consulta antes de tentar novamente.'},409);if(/FOREIGN KEY constraint failed/i.test(error.message))return json({error:'Um dos registros relacionados mudou. Atualize a consulta e confira os vínculos.'},409);throw error;}
}
