import {DatabaseSync} from './sqlite-harness.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const db = new DatabaseSync(':memory:');
for (const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()) {
 db.exec(readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));
}
class Query {
 constructor(sql) { this.sql=sql; this.args=[]; }
 bind(...args) { this.args=args; return this; }
 async first() { return db.prepare(this.sql).get(...this.args)||null; }
 async all() { return {results:db.prepare(this.sql).all(...this.args)}; }
 async run() { return {meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}}; }
}
let beforeBatch;
const env = {DB:{
 prepare:sql=>new Query(sql),
 async batch(statements) {
  beforeBatch?.();
  beforeBatch=undefined;
  db.exec('BEGIN');
  try {
   const result=[];
   for (const query of statements) result.push(await query.run());
   db.exec('COMMIT');
   return result;
  } catch (error) {
   db.exec('ROLLBACK');
   throw error;
  }
 },
}};

const origin = 'https://equipe.test';
const identity = (id,email) => ({'oai-authenticated-user-id':id,'oai-authenticated-user-email':email});
const owner = identity('owner','owner@example.test');
const first = identity('member-one','equipe1@example.org');
const second = identity('member-two','equipe2@example.org');
const outsider = identity('outside','outside@example.org');
const call = (path,headers={},body) => worker.fetch(new Request(origin+path,{
 method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...headers},
 body:body?JSON.stringify(body):undefined,
}),env);
const get = async (path,headers) => {
 const response=await call(path,headers);
 assert.equal(response.status,200,await response.clone().text());
 return response.json();
};
const date = '2026-10-01T12:00:00.000Z';
function staff(name,active=1,agenda=0) {
 const id=crypto.randomUUID();
 db.prepare('INSERT INTO op_profissionais(id,nome,funcao,ativo,somente_agenda,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?)')
  .run(id,name,'Acompanhamento',active,agenda,date,date);
 return id;
}
function request(staffID,name) {
 const source=crypto.randomUUID();
 const id=crypto.randomUUID();
 db.prepare('INSERT INTO cadastros(id,tipo,nome,contato,mensagem,privacidade_versao,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?,?)')
  .run(source,'acolhimento',name,'ficticio@example.org','Mensagem privada não compartilhada','teste',date,date);
 db.prepare('INSERT INTO op_apoios(id,cadastro_id,profissional_id,etapa,notas,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?)')
  .run(id,source,staffID,'recebido','Nota administrativa privada',date,date);
 return id;
}
const staff1=staff('Integrante Um'), staff2=staff('Integrante Dois');
const inactive=staff('Inativo',0), collective=staff('Coletivo',1,1);
const policy='/api/admin/acessos-equipe', queue='/api/equipe/pedidos';
const case1=request(staff1,'Pedido fictício Um'), case2=request(staff2,'Pedido fictício Dois');
request(null,'Pedido sem responsável');
const assignment = (profissional_id,email,versao) => ({profissional_id,email,versao,ativo:true});
const detail = id => queue+'?id='+id;
const row = id => db.prepare('SELECT * FROM equipe_acessos WHERE profissional_id=?').get(id);

assert.equal((await call('/equipe/')).headers.get('location'),origin+'/equipe');
for (const path of ['/equipe','/equipe.html']) {
 const response=await call(path);
 assert.equal(response.status,302);
 assert.match(response.headers.get('location'),/return_to=%2Fequipe/);
 assert.equal((await call(path,outsider)).status,403);
}
assert.equal((await call(queue)).status,401);
assert.equal((await call(policy,first,assignment(staff1,first['oai-authenticated-user-email']))).status,403);
assert.equal((await call(policy,{...owner,Origin:'https://outra.test'},assignment(staff1,'equipe1@example.org'))).status,403);
for (const invalid of [inactive,collective]) {
 assert.equal((await call(policy,owner,assignment(invalid,'equipe1@example.org'))).status,400);
}
assert.equal((await call('/equipe',owner)).status,200);
assert.deepEqual((await get(policy,owner)).items.map(item=>item.id).sort(),[staff1,staff2].sort());
assert.equal((await call(policy,owner,assignment(staff1,'EQUIPE1@example.org'))).status,200);
assert.equal((await call(policy,owner,assignment(staff2,'equipe1@example.org'))).status,409);
assert.equal((await call(policy,owner,assignment(staff2,'equipe2@example.org'))).status,200);
assert.equal(row(staff1).conta_id,null);
assert.equal((await get('/api/equipe',first)).nome,'Integrante Um');
assert.equal((await get('/api/equipe',second)).nome,'Integrante Dois');
assert.equal(row(staff1).conta_id,'member-one');
assert.equal((await call(queue,identity('different-id','equipe1@example.org'))).status,403);
assert.equal((await call('/api/admin/formularios',first)).status,403);
assert.equal((await call('/admin.html',first)).status,403);
assert.deepEqual((await get(queue,first)).items.map(item=>item.id),[case1]);
assert.deepEqual((await get(queue,second)).items.map(item=>item.id),[case2]);
assert.equal((await call(detail(case2),first)).status,404);
const initial = await get(detail(case1),first);
assert.equal(initial.item.contato,'ficticio@example.org');
assert.equal(initial.item.notas,undefined);
assert.equal(initial.item.mensagem,undefined);
assert.deepEqual(initial.historico,[]);
const progress = {nota:'Contato combinado para amanhã.',em_analise:true,atualizado_em:initial.item.atualizado_em};
assert.equal((await call(detail(case2),first,progress)).status,404);
assert.equal((await call(detail(case1),{...first,Origin:'https://outra.test'},progress)).status,403);
assert.equal((await call(detail(case1),first,progress)).status,200);
assert.equal((await call(detail(case1),first,progress)).status,409);
const updated=await get(detail(case1),first);
assert.equal(updated.item.etapa,'em_analise');
assert.match(updated.historico[0].texto,/Contato combinado/);
const adminDetail=await get('/api/admin/crm/casos/'+case1,owner);
assert.equal(adminDetail.historico[0].tipo,'equipe_registrar_andamento');
assert.equal(db.prepare("SELECT ator FROM auditoria WHERE acao='equipe_registrar_andamento'").get().ator,'member-one');
assert.equal(db.prepare("SELECT count(*) AS total FROM equipe_acessos WHERE ativo=1").get().total,2);

beforeBatch=()=>db.prepare('UPDATE op_apoios SET profissional_id=? WHERE id=?').run(staff2,case1);
assert.equal((await call(detail(case1),first,{...progress,atualizado_em:updated.item.atualizado_em})).status,409);
assert.equal(db.prepare("SELECT count(*) AS total FROM crm_movimentos WHERE tipo='equipe_registrar_andamento'").get().total,1);
assert.equal((await call(detail(case1),first)).status,404);
assert.deepEqual((await get(queue,second)).items.map(item=>item.id).sort(),[case1,case2].sort());
db.prepare('UPDATE op_profissionais SET ativo=0 WHERE id=?').run(staff2);
assert.equal((await call(queue,second)).status,403);
const version=row(staff1).versao;
assert.equal((await call(policy,owner,{profissional_id:staff1,versao:'desatualizada',ativo:false})).status,409);
assert.equal((await call(policy,owner,{profissional_id:staff1,versao:version,ativo:false})).status,200);
assert.equal((await call(queue,first)).status,403);
assert.equal((await call('/equipe',first)).status,403);
assert.equal((await call(policy,owner,assignment(staff1,'novo@example.org',row(staff1).versao))).status,200);
assert.equal((await call(queue,first)).status,403);
assert.equal((await call(queue,identity('new-member','novo@example.org'))).status,200);

const triage='/api/equipe/triagem',shortcut='/admin-pedidos',newMember=identity('new-member','novo@example.org');
assert.match((await call(shortcut)).headers.get('location'),/return_to=%2Fadmin-pedidos/);
assert.equal((await call(shortcut,first)).status,403);
assert.equal((await call(shortcut,owner)).status,200);
assert.equal((await call(triage,newMember)).status,403);
assert.equal((await call(policy,owner,{...assignment(staff1,'novo@example.org',row(staff1).versao),recebe_triagem:true})).status,200);
assert.equal((await get('/api/equipe',newMember)).triagem,true);

async function receive(name){
 const data={tipo:'acolhimento',nome:name,contato:'apoio-teste@example.org',
  organizacao:'',mensagem:'Exemplo fictício de pedido de cesta.',ciente:true};
 const response=await call('/api/cadastros',{},data);
 assert.equal(response.status,201);
 return {data,id:(await response.json()).protocolo};
}
const received=await receive('Pedido de triagem');
assert.equal((await call('/api/admin/entries',owner,{...received.data,id:received.id,nome:'Alterado'})).status,409);
assert.equal((await call('/api/admin/delete',owner,{id:received.id,confirmacao:received.id})).status,409);
assert.throws(()=>db.prepare('UPDATE cadastros SET contato=? WHERE id=?').run('editado@example.org',received.id),/formulario_original_somente_leitura/);
assert.equal((await get(triage,newMember)).items[0].triagem_aberta_em,null);
const opened=await call(triage+'?id='+received.id,newMember,{});
assert.equal(opened.status,200);
const form=(await opened.json()).item;
assert.equal(form.nome,received.data.nome);
assert.ok(form.triagem_aberta_em);
assert.equal((await get(triage,newMember)).items.length,1,'Reading must not remove a request from the inbox');
const service=(await get(triage+'/servicos',newMember)).items.find(item=>item.nome==='Cesta básica');
assert.ok(service);
const classify={acao:'analisar',cadastro_id:received.id,servico_id:service.id};
const classified=await call(triage,newMember,classify);
assert.equal(classified.status,200);
const classifiedId=(await classified.json()).id;
assert.equal((await call(triage,newMember,classify)).status,409);
assert.equal((await get(triage,newMember)).items.length,0);
assert.equal((await call(detail(classifiedId),newMember)).status,404,'Permission to triage does not grant access after the request leaves the inbox');
db.prepare('UPDATE op_apoios SET profissional_id=? WHERE id=?').run(staff1,classifiedId);
const assigned=await get(detail(classifiedId),newMember);
const delivery={data_ocorrencia:'2026-10-01',quantidade:1,notas:'Cesta entregue em teste.'};
const finish={acao:'concluir',atualizado_em:assigned.item.atualizado_em,realizacao:delivery};
assert.equal((await call(detail(classifiedId),newMember,finish)).status,200);
assert.equal((await call(detail(classifiedId),newMember,finish)).status,409);
const finished=await get('/api/admin/crm/casos/'+classifiedId,owner);
assert.equal(finished.item.etapa,'concluido');
assert.equal(finished.realizacoes.length,1);
assert.equal(finished.cadastro.nome,received.data.nome);
assert.ok(finished.historico.some(event=>event.tipo==='equipe_classificar_pedido'));
assert.equal(finished.historico[0].autor,'Integrante Um');
const direct=await receive('Pedido já atendido');
const directCompletion=await call('/api/admin/crm/casos',owner,{iniciar_triagem:true,cadastro_id:direct.id,
 servico_id:service.id,etapa:'concluido',prioridade:'normal',realizacao:delivery});
assert.equal(directCompletion.status,200);
const directId=(await directCompletion.json()).id;
const archivedDetail=await get('/api/admin/crm/casos/'+directId,owner);
assert.equal(archivedDetail.realizacoes.length,1);
assert.equal((await get('/api/admin/crm/pedidos?fila=concluidos&busca='+direct.id,owner)).items[0].id,directId);
assert.equal((await get('/api/admin/crm/pedidos?busca='+direct.id,owner)).items[0].etapa,'concluido');
assert.equal((await get('/api/admin/crm/casos/'+directId+'/historico',owner)).items[0].tipo,'crm_concluir_pedido');
const volunteerSignup=await call('/api/cadastros',{},{
 tipo:'contato',nome:'Voluntário fictício',contato:'voluntario@example.org',organizacao:'',
 mensagem:'Teste de análise pela caixa unificada.',ciente:true,
});
assert.equal(volunteerSignup.status,201);
const volunteerProtocol=(await volunteerSignup.json()).protocolo;
assert.equal((await get(triage,newMember)).items[0].id,volunteerProtocol);
const generalTriage={formulario_geral:true,cadastro_id:volunteerProtocol,acao:'analisar'};
const generalResponse=await call(triage,newMember,generalTriage);
assert.equal(generalResponse.status,200,await generalResponse.clone().text());
const generalCase=(await generalResponse.json()).id;
assert.equal((await call(detail(generalCase),newMember)).status,404);
const assignGeneral=await get('/api/admin/crm/casos/'+generalCase,owner);
assert.equal((await call('/api/admin/crm/formularios/andamento',owner,{
 id:generalCase,atualizado_em:assignGeneral.item.atualizado_em,profissional_id:staff1,
 acao:'acompanhar',registro:'Triagem encaminhada.',destino:'Equipe de projetos',
})).status,200);
const assignedGeneral=await get(detail(generalCase),newMember);
assert.equal(assignedGeneral.formulario.id,volunteerProtocol);
assert.equal(assignedGeneral.item.destino_formulario,'Equipe de projetos');
assert.equal((await call(detail(generalCase),newMember,{
 acao:'concluir',atualizado_em:assignedGeneral.item.atualizado_em,registro:'Orientação enviada.',
})).status,200);
assert.equal((await get(detail(generalCase),newMember)).item.etapa,'concluido');
assert.equal((await call(policy,owner,{...assignment(staff1,'novo@example.org',row(staff1).versao),recebe_triagem:false})).status,200);
assert.equal((await call(triage,newMember)).status,403);
assert.equal((await call(detail(classifiedId),newMember)).status,200);

console.log('PASS: owner-only grants, first sign-in with invited email, stable identities, scoped cases, shared CRM history, reassignment, inactive staff and immediate revocation. Test records stayed in memory.');
