import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()){
 if(file==='0014_formularios.sql')db.prepare("INSERT INTO cadastros(id,tipo,nome,contato,privacidade_versao,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?)").run('00000000-0000-4000-8000-000000000000','acolhimento','Cadastro anterior fictício','legado@example.org','anterior','2026-01-01','2026-01-01');
 db.exec(readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));
}
class Query{constructor(sql){this.sql=sql;this.args=[];}bind(...args){this.args=args;return this;}async first(){return db.prepare(this.sql).get(...this.args)||null;}async all(){return {results:db.prepare(this.sql).all(...this.args)};}async run(){return {meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}};}}
const env={VOLUNTEER_CPF_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),DB:{prepare:sql=>new Query(sql),async batch(queries){db.exec('BEGIN');try{const rows=[];for(const query of queries)rows.push(await query.run());db.exec('COMMIT');return rows;}catch(error){db.exec('ROLLBACK');throw error;}}}};
const origin='https://intake-test.local',owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};let request=0;
const call=(path,method='GET',body,headers={})=>worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'intake-fixture-'+(++request),...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);
const base={nome:'Pessoa fictícia para teste',contato:'ficticio@example.org',organizacao:'',mensagem:'Descrição fictícia para orientar o primeiro contato.',ciente:true,regiao:'Samambaia, Brasília/DF',canal_retorno:'email',horario_retorno:'tarde',formulario_versao:'2026-11-25.1'};
const payloads=[
 {...base,tipo:'voluntariado',perfil:'voluntario',mensagem:'',dados_formulario:{areas_interesse:['bazar','tecnologia'],forma_participacao:'hibrido',dias_disponiveis:['sabado'],turnos_disponiveis:['manha'],frequencia_voluntariado:'mensal',habilidades:'Organizar doações e apoiar o site.'}},
 {...base,tipo:'ajudante',perfil:'ajudante',dados_formulario:{formas_ajuda:['roupas_calcados','divulgacao'],frequencia_ajuda:'pontual',entrega:'levar'}},
 {...base,tipo:'acolhimento',perfil:'receber_apoio',dados_formulario:{destinatario:'familia',apoio_principal:'utensilios'}},
 {...base,tipo:'parcerias',perfil:'parceiro',organizacao:'Iniciativa fictícia',dados_formulario:{tipo_parceria:'empresa'}},
 {...base,tipo:'contato',perfil:'contato',regiao:'',dados_formulario:{assunto:'projetos'}}
];
const ids=[];for(const body of payloads){const response=await call('/api/cadastros','POST',body);assert.equal(response.status,201,JSON.stringify(await response.clone().json()));const data=await response.json();ids.push(data.protocolo);assert.deepEqual(Object.keys(data).sort(),['ok','protocolo']);const row=db.prepare('SELECT * FROM cadastros WHERE id=?').get(data.protocolo);assert.equal(row.perfil,body.perfil);assert.equal(row.tipo,body.tipo);assert.equal(row.regiao,body.regiao);assert.equal(row.situacao,'novo');assert.deepEqual(JSON.parse(row.dados_formulario),body.dados_formulario);assert.equal(row.canal_retorno,'email');}
const legacy=db.prepare('SELECT * FROM cadastros WHERE id=?').get('00000000-0000-4000-8000-000000000000');assert.equal(legacy.nome,'Cadastro anterior fictício');assert.equal(legacy.dados_formulario,'{}');assert.equal(legacy.perfil,'');
const requests='/api/admin/crm/pedidos';
const receipt='/api/admin/crm/ficha-recebida';
const process='/api/admin/crm/formularios/andamento';
const get=async path=>{
 const response=await call(path,'GET',undefined,owner);
 assert.equal(response.status,200,await response.clone().text());
 return response.json();
};
const inbox=await get(requests+'?fila=recebidos');
for(const [index,id] of ids.entries()){
 assert.equal(inbox.items.filter(row=>row.cadastro_id===id).length,1);
 const response=await call(receipt,'POST',{id},owner);
 assert.equal(response.status,200);
 const {item}=await response.json();
 assert.equal(item.perfil,payloads[index].perfil);
 assert.deepEqual(JSON.parse(item.dados_formulario),payloads[index].dados_formulario);
 assert.ok(item.triagem_aberta_em);
}
assert.equal((await call(process,'POST',{cadastro_id:ids[0],acao:'analisar'})).status,403);
for(const body of [
 {...payloads[0],tipo:'acolhimento'},
 {...payloads[0],formulario_versao:'antiga'},
 {...payloads[0],ciente:false},
 {...payloads[0],dados_formulario:{...payloads[0].dados_formulario,areas_interesse:[]}},
 {...payloads[0],dados_formulario:{...payloads[0].dados_formulario,areas_interesse:['bazar','bazar']}},
 {...payloads[0],dados_formulario:{...payloads[0].dados_formulario,areas_interesse:['inexistente']}},
 {...payloads[0],dados_formulario:{...payloads[0].dados_formulario,apoio_principal:'utensilios'}},
 {...payloads[0],dados_formulario:{...payloads[0].dados_formulario,habilidades:'a'.repeat(401)}},
 {...payloads[1],mensagem:'curta'},
 {...payloads[2],regiao:''},
 {...payloads[2],canal_retorno:'telefone'},
 {...payloads[2],canal_retorno:'whatsapp',contato:'-----------'},
 {...payloads[2],dados_formulario:null},
 {...payloads[3],organizacao:''},
 {...payloads[4],dados_formulario:{assunto:'inexistente'}}
])assert.equal((await call('/api/cadastros','POST',body)).status,400);
assert.equal(db.prepare('SELECT count(*) AS total FROM cadastros').get().total,6);
assert.equal((await call('/api/cadastros','POST',payloads[0],{Origin:'https://other.local'})).status,403);
assert.equal((await call('/api/cadastros','POST',{...payloads[1],website:'bot'})).status,400);
const phone=await call('/api/cadastros','POST',{...payloads[0],contato:'(61) 99999-0000',canal_retorno:'whatsapp'});assert.equal(phone.status,201);
for(const headers of [{},{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.org'}])for(const path of ['/api/admin/formularios','/api/admin/registro?tipo=ajudante&id='+ids[1]])assert.equal((await call(path,'GET',undefined,headers)).status,403);
const list=async query=>(await call('/api/admin/formularios?'+query,'GET',undefined,owner)).json();
let data=await list('tipo=ajudante');assert.equal(data.total,1);assert.equal(data.items[0].id,ids[1]);assert.equal(data.items[0].perfil,'ajudante');assert.equal(data.totais.filter(row=>row.tipo==='voluntariado').reduce((sum,row)=>sum+row.total,0),2);
assert.equal((await list('interesse=utensilios')).items[0].id,ids[2]);assert.equal((await list('interesse=divulgacao')).items[0].id,ids[1]);assert.equal((await list('tipo=voluntariado&interesse=tecnologia')).total,2);assert.equal((await list('regiao=Samambaia')).total,5);assert.equal((await list('situacao=arquivado')).total,0);assert.equal((await list('regiao='+encodeURIComponent("' OR 1=1 --"))).total,0);
const detail=await (await call('/api/admin/registro?tipo=ajudante&id='+ids[1],'GET',undefined,owner)).json();assert.deepEqual(JSON.parse(detail.item.dados_formulario),payloads[1].dados_formulario);
const edited={...payloads[1],id:ids[1],situacao:'em_contato',notas:'Retorno combinado com a pessoa.'};assert.equal((await call('/api/admin/entries','POST',edited,owner)).status,200);const after=db.prepare('SELECT * FROM cadastros WHERE id=?').get(ids[1]);assert.equal(after.dados_formulario,detail.item.dados_formulario);assert.equal(after.regiao,detail.item.regiao);assert.equal(after.situacao,'em_contato');assert.equal((await list('tipo=ajudante&situacao=em_contato')).total,1);assert.equal((await call('/api/admin/entries','POST',{...edited,tipo:'voluntariado'},owner)).status,409);
const crm=await (await call('/api/admin/crm/base?pendentes=1','GET',undefined,owner)).json();const support=crm.cadastros.find(row=>row.id===ids[2]);assert.equal(JSON.parse(support.dados_formulario).apoio_principal,'utensilios');assert.ok(!crm.cadastros.some(row=>[ids[0],ids[1]].includes(row.id)));
// Multiple pages and tied timestamps keep every record reachable.
for(let i=0;i<32;i++)db.prepare('INSERT INTO cadastros(id,tipo,nome,contato,privacidade_versao,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?)').run(crypto.randomUUID(),'ajudante','Ficha de paginação '+i,'fixture@example.org','teste','2026-11-25T10:00:00Z','2026-11-25T10:00:00Z');
const first=await list('tipo=ajudante&pagina=1'),second=await list('tipo=ajudante&pagina=2');assert.equal(first.items.length,30);assert.equal(second.items.length,3);assert.equal(first.total,33);assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,33);
for(const path of ['/api/formularios','/api/cadastros/'+ids[1]])assert.equal((await call(path)).status,404);
assert.equal((await get(requests+'?fila=pendentes&busca='+ids[1])).items[0].etapa,'em_analise');
const classify={cadastro_id:ids[4],acao:'analisar',destino:'Equipe de projetos',registro:'Confirmar disponibilidade.'};
const classification=await call(process,'POST',classify,owner);
assert.equal(classification.status,200,await classification.clone().text());
assert.equal((await call(process,'POST',classify,owner)).status,409);
assert.equal((await get(requests+'?fila=recebidos&busca='+ids[4])).total,0);
const inAnalysis=(await get(requests+'?fila=pendentes&busca='+ids[4])).items[0];
assert.equal(inAnalysis.formulario_geral,1);
assert.equal(inAnalysis.destino_formulario,classify.destino);
const caseId=(await classification.json()).id;
const casePath='/api/admin/crm/casos/'+caseId;
const ongoing=await get(casePath);
assert.equal(ongoing.cadastro.mensagem,payloads[4].mensagem);
assert.match(ongoing.historico[0].texto,/Equipe de projetos/);
const finish={id:caseId,atualizado_em:ongoing.item.atualizado_em,acao:'concluir',registro:'Retorno enviado com as orientações.'};
assert.equal((await call(process,'POST',{...finish,registro:''},owner)).status,400);
assert.equal((await call(process,'POST',finish,owner)).status,200);
assert.equal((await call(process,'POST',finish,owner)).status,409);
const closed=await get(casePath);
assert.equal(closed.item.etapa,'concluido');
assert.deepEqual(closed.realizacoes,[]);
assert.equal((await get(requests+'?fila=concluidos&busca='+ids[4])).total,1);
assert.equal((await get(requests+'?fila=todos&busca='+ids[4])).total,1);
assert.equal((await call(process,'POST',{cadastro_id:ids[2],acao:'concluir',registro:'Encerramento indevido de um apoio.'},owner)).status,409);
for(const path of ['/api/impacto','/api/configuracao-publica']){const text=await (await call(path)).text();assert.ok(!text.includes('ficticio@example.org'));assert.ok(!text.includes(payloads[0].dados_formulario.habilidades));}
const roster='/api/admin/crm/voluntarios/integrantes',evaluate='/api/admin/crm/voluntarios/avaliar';
assert.equal((await call(roster)).status,403);
const volunteerReview=await call(evaluate,'POST',{cadastro_id:ids[0],decisao:'em_avaliacao'},owner);
assert.equal(volunteerReview.status,200,await volunteerReview.clone().text());
const volunteerCase=(await volunteerReview.json()).id;
assert.equal((await get(roster)).total,0);
assert.equal((await get(requests+'?fila=recebidos&busca='+ids[0])).total,0);
const candidate=await get('/api/admin/crm/casos/'+volunteerCase);
assert.equal(candidate.voluntario.etapa,'em_avaliacao');
const conversation={conversa_data:'2026-11-25',area_atuacao:'Ações sociais',
 disponibilidade:'Sábados de manhã',primeira_atividade:'Ajudar a organizar a entrega de cestas'};
const decision={id:volunteerCase,atualizado_em:candidate.item.atualizado_em,decisao:'aprovado'};
assert.equal((await call(evaluate,'POST',decision,owner)).status,409);
const conversationAttempt={...decision,decisao:'em_avaliacao',conversa:conversation};
assert.equal((await call(evaluate,'POST',{...conversationAttempt,conversa:{...conversation,primeira_atividade:''}},owner)).status,400);
const discussed=await call(evaluate,'POST',conversationAttempt,owner);
assert.equal(discussed.status,200,await discussed.clone().text());
const assessment=await get('/api/admin/crm/casos/'+volunteerCase);
assert.equal(assessment.voluntario.primeira_atividade,conversation.primeira_atividade);
assert.match(assessment.historico[0].texto,/Conversa inicial registrada/);
const approve={...decision,atualizado_em:assessment.item.atualizado_em};
const approval=await call(evaluate,'POST',approve,owner);
assert.equal(approval.status,200,await approval.clone().text());
assert.equal((await call(evaluate,'POST',approve,owner)).status,409);
const {items:rosterItems}=await get(roster+'?busca='+encodeURIComponent('Ações sociais'));
assert.equal(rosterItems.length,1);
assert.equal(rosterItems[0].area_atuacao,'Ações sociais');
assert.equal((await call('/api/admin/crm/voluntarios/area','POST',{...rosterItems[0],area_atuacao:'Comunicação'},owner)).status,200);
assert.equal((await get(roster)).items[0].area_atuacao,'Comunicação');
const otherVolunteer=(await phone.json()).protocolo;
const declined=await call(evaluate,'POST',{cadastro_id:otherVolunteer,decisao:'nao_aprovado',registro:'Disponibilidade incompatível para a atividade.'},owner);
assert.equal(declined.status,200,await declined.clone().text());
assert.equal((await get(roster)).total,1);
assert.equal((await get(requests+'?fila=concluidos&busca='+otherVolunteer)).total,1);
const currentSignup={...payloads[0],formulario_versao:'2026-12-01.1',
 dados_formulario:{...payloads[0].dados_formulario,profissao:'Estudante',motivacao:'Quero ajudar a organizar as entregas.'}};
assert.equal((await call('/api/cadastros','POST',{...currentSignup,dados_formulario:{...currentSignup.dados_formulario,motivacao:''}})).status,400);
const newSignup=await call('/api/cadastros','POST',currentSignup);
assert.equal(newSignup.status,201,await newSignup.clone().text());
const protocol=(await newSignup.json()).protocolo;
const newReceipt=(await get(receipt+'?id='+protocol)).item;
assert.equal(JSON.parse(newReceipt.dados_formulario).profissao,'Estudante');
assert.equal(JSON.parse(newReceipt.dados_formulario).motivacao,currentSignup.dados_formulario.motivacao);

const manual='/api/admin/crm/voluntarios/cadastrar',document='/api/admin/crm/voluntarios/documento';
const fakeCpf='123.456.789-09',fakeDigits=fakeCpf.replace(/[^0-9]/g,'');
const manualInput={...conversation,id:crypto.randomUUID(),nome:'Integrante manual de teste',regiao:'Samambaia, Brasília',
 profissao:'Estudante',motivacao:'Apoiar a organização das atividades do Instituto.',contato:'manual@example.org',cpf:fakeCpf};
assert.equal((await call(manual,'POST',manualInput)).status,403);
assert.equal((await call(manual,'POST',{...manualInput,cpf:'123.456.789-00'},owner)).status,400);
assert.equal((await get(roster)).total,1);
const createdMember=await call(manual,'POST',manualInput,owner);
assert.equal(createdMember.status,201,await createdMember.clone().text());
const memberId=(await createdMember.json()).id;
assert.equal((await call(manual,'POST',manualInput,owner)).status,200);
assert.equal((await get(roster)).total,2);
assert.ok(!(await get(roster)).items.some(row=>Object.hasOwn(row,'cpf_final')));
const member=(await get('/api/admin/crm/voluntarios/ficha?id='+memberId)).item;
assert.equal(member.cpf_final,fakeDigits.slice(-4));
assert.equal(member.primeira_atividade,conversation.primeira_atividade);
assert.equal(JSON.parse(member.dados_formulario).profissao,manualInput.profissao);
assert.equal((await call(document,'POST',{id:memberId,revelar:true})).status,403);
assert.equal((await call(document,'POST',{id:memberId,revelar:true},{...owner,Origin:'https://untrusted.test'})).status,403);
const reveal=await call(document,'POST',{id:memberId,revelar:true},owner);
assert.equal(reveal.status,200);
assert.equal(reveal.headers.get('Cache-Control'),'no-store');
assert.equal((await reveal.json()).cpf,fakeDigits);
const firstCipher=db.prepare('SELECT cpf_cifrado FROM voluntario_documentos WHERE voluntario_id=?').get(memberId).cpf_cifrado;
assert.ok(!firstCipher.includes(fakeDigits));
const updateDocument=await call(document,'POST',{id:memberId,cpf:fakeCpf,versao:member.documento_versao},owner);
assert.equal(updateDocument.status,200,await updateDocument.clone().text());
assert.equal((await call(document,'POST',{id:memberId,cpf:fakeCpf,versao:member.documento_versao},owner)).status,409);
assert.notEqual(db.prepare('SELECT cpf_cifrado FROM voluntario_documentos WHERE voluntario_id=?').get(memberId).cpf_cifrado,firstCipher);
assert.ok(!JSON.stringify(await get(requests+'?fila=todos&busca='+encodeURIComponent(manualInput.nome))).includes(fakeDigits));
const viaPhone={...payloads[3],contato:'(61) 98888-0000',canal_retorno:'whatsapp'};
assert.equal((await call('/api/cadastros','POST',{...viaPhone,email:''})).status,400);
assert.equal((await call('/api/cadastros','POST',{...viaPhone,email:'sem-arroba'})).status,400);
const withEmail=await (await call('/api/cadastros','POST',{...viaPhone,email:' parceiro@example.org '})).json();
assert.equal(db.prepare('SELECT email FROM cadastros WHERE id=?').get(withEmail.protocolo).email,'parceiro@example.org');
const supportNoEmail=await call('/api/cadastros','POST',{...payloads[2],dados_formulario:{destinatario:'para_mim',apoio_principal:'utensilios'},formulario_versao:'2026-12-01.1',contato:'(61) 97777-0000',canal_retorno:'telefone',email:''});
assert.equal(supportNoEmail.status,201,JSON.stringify(await supportNoEmail.clone().json()));
const byEmail=await (await call('/api/cadastros','POST',{...payloads[3],email:'outro@example.org'})).json();
assert.equal(db.prepare('SELECT email FROM cadastros WHERE id=?').get(byEmail.protocolo).email,base.contato);
assert.throws(()=>db.prepare('UPDATE cadastros SET email=? WHERE id=?').run('troca@example.org',withEmail.protocolo),/formulario_original_somente_leitura/);
assert.equal((await (await call('/api/admin/formularios?busca=parceiro%40example.org','GET',undefined,owner)).json()).total,1);
console.log('PASS: 5 separate profiles, conditional validation, structured persistence, safe migration, contact preference, private access, filters, complete details, CRM support routing, preserved answers after staff edits, pagination and legacy records. All fixtures stayed in memory.');
