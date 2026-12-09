import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const name of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()){
 if(name.startsWith('0022_'))db.prepare('INSERT INTO impacto_publicacoes VALUES(?,?,?,?,?,?,?,?,?,?)')
  .run('2026-09',500,500,500,500,500,500,'["Parceria histórica fictícia"]','Somente teste','2026-09-30T12:00:00Z');
 db.exec(readFileSync('drizzle/'+name,'utf8').replaceAll('--> statement-breakpoint',''));
}
db.exec('PRAGMA foreign_keys=ON');
class Q{
 constructor(sql){this.sql=sql;this.args=[];}
 bind(...args){this.args=args;return this;}
 async first(){return db.prepare(this.sql).get(...this.args)||null;}
 async all(){return {results:db.prepare(this.sql).all(...this.args)};}
 async run(){return /^\s*(SELECT|WITH)/i.test(this.sql)?this.all():{meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}};}
}
const env={DB:{prepare:sql=>new Q(sql),async batch(queries){
 db.exec('BEGIN');
 try{const results=[];for(const q of queries)results.push(await q.run());db.exec('COMMIT');return results;}
 catch(error){db.exec('ROLLBACK');throw error;}
}}};
const origin='https://impact.test',owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':'owner@example.test'};
const today=new Date(Date.now()-3*60*60*1000).toISOString().slice(0,10);
async function call(path,{body,headers=owner,expected=200}={}){
 const response=await worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...headers},
  body:body?JSON.stringify(body):undefined}),env);
 const result=await response.json();
 assert.equal(response.status,expected,JSON.stringify(result));
 return result;
}
const publicTotals=async()=> (await call('/api/impacto',{headers:{}})).totais;
assert.deepEqual(await publicTotals(),{cadastros:0,pessoas:0,atendimentos:0,cestas:0,voluntarios:0,acoes:0});
assert.deepEqual((await call('/api/impacto')).parcerias,[{nome:'Parceria histórica fictícia',logo:null}]);
const original={tipo:'acolhimento',nome:'Solicitante fictício',contato:'ficticio@example.org',mensagem:'Motivo privado de teste',organizacao:'',ciente:true};
const request=async(extra={})=> (await call('/api/cadastros',{headers:{},expected:201,body:{...original,...extra}})).protocolo;
const first=await request();
const second=await request({nome:'Mesmo solicitante com outro pedido'});
await call('/api/admin/entries',{expected:201,body:{...original,nome:'Cadastro interno'}});
assert.equal((await publicTotals()).cadastros,2);
await call('/api/admin/crm/ficha-recebida',{body:{id:first}});
assert.equal((await publicTotals()).atendimentos,0);
const base=await call('/api/admin/crm/base');
const service=base.servicos.find(item=>item.tipo==='cesta');
const identity=(await call('/api/admin/crm/pessoas',{body:{nome:original.nome,ativo:true,contatos:[]}})).id;
for(const id of [first,second])await call('/api/admin/crm/vinculos',{body:{cadastro_id:id,pessoa_id:identity}});
const classify=body=>call('/api/admin/crm/casos',{body:{iniciar_triagem:true,etapa:'em_analise',prioridade:'normal',servico_id:service.id,...body}});
const classified=await classify({cadastro_id:first});
assert.equal((await publicTotals()).atendimentos,1);
assert.equal((await publicTotals()).pessoas,0);
const close=record=>call('/api/admin/crm/casos/concluir',{body:{id:record.id,atualizado_em:record.atualizado_em,
 realizacao:{data_ocorrencia:'2026-09-16',quantidade:4,notas:'Confirmação fictícia'}}});
await close(classified);
assert.equal((await publicTotals()).pessoas,1);
await close(await classify({cadastro_id:second}));
assert.equal((await publicTotals()).pessoas,1);
assert.equal((await publicTotals()).atendimentos,2);
assert.equal((await publicTotals()).cestas,8,'Cestas confirmadas na conclusão dos pedidos entram na contagem');
const basket={id:crypto.randomUUID(),tipo:'cesta',data_ocorrencia:'2026-09-16',quantidade:4,notas:'Nota interna',descricao_tipo:'Entrega de teste'};
await call('/api/admin/operacoes',{body:basket});
await call('/api/admin/operacoes',{body:{...basket,quantidade:5}});
await call('/api/admin/operacoes',{body:{...basket,id:crypto.randomUUID(),data_ocorrencia:'2026-10-16',quantidade:3}});
assert.equal((await publicTotals()).cestas,16,'Registros manuais somam com as cestas dos pedidos');
await request({tipo:'voluntariado'});
assert.equal((await publicTotals()).voluntarios,0);
await call('/api/admin/crm/voluntarios/cadastrar',{expected:201,body:{id:crypto.randomUUID(),nome:'Integrante fictício',contato:'voluntario@example.org',
 regiao:'Samambaia, Brasília',motivacao:'Ajudar na organização de eventos',area_atuacao:'Ação social',
 disponibilidade:'Sábado de manhã',primeira_atividade:'Organizar doações',conversa_data:today}});
assert.equal((await publicTotals()).voluntarios,1);
assert.equal((await publicTotals()).cadastros,3);
const management=await call('/api/admin/impacto/gestao');
assert.equal(management.cestas.length,2);
assert.equal(management.projeto.titulo,'Ações Mais Amor');
assert.equal(management.projeto.publicada,0);
const catalog=await call('/api/admin/projetos-site');
let project=catalog.items.find(row=>row.id===management.projeto.id);
project=(await call('/api/admin/projetos-site',{body:{...project,publicada:true}})).item;
const action={projeto_publico_id:project.id,titulo:'Ação fictícia',resumo:'Resumo fictício de uma ação realizada.',conteudo:'',
 data_realizacao:'2026-09-16',fotos:[],fotos_autorizadas:false,publicada:false};
const draft=(await call('/api/admin/atualizacoes',{body:action,expected:201})).item;
await call('/api/admin/atualizacoes',{body:{...action,projeto_publico_id:'1',publicada:true},expected:201});
assert.equal((await publicTotals()).acoes,0);
await call('/api/admin/atualizacoes',{body:{...draft,publicada:true}});
assert.equal((await publicTotals()).acoes,1);
await call('/api/admin/projetos-site',{body:{...project,publicada:false}});
assert.equal((await publicTotals()).acoes,0);

const partner={id:crypto.randomUUID(),nome:'Parceiro fictício',contribuicao:'Coleta de doações',publicada:false,versao:0};
await call('/api/admin/impacto/parcerias',{body:partner,headers:{},expected:403});
await call('/api/admin/impacto/parcerias',{body:partner,headers:{...owner,Origin:'https://other.test'},expected:403});
await call('/api/admin/impacto/parcerias',{body:partner});
assert.equal((await call('/api/impacto')).parcerias.length,1);
await call('/api/admin/impacto/parcerias',{body:{...partner,versao:1,publicada:true}});
const visible=await call('/api/impacto');
assert.deepEqual(visible.parcerias.find(row=>row.nome===partner.nome),{nome:partner.nome,logo:null});
assert.deepEqual(visible,await call('/api/impacto?periodo=2026-11'));
assert.deepEqual(visible,await call('/api/admin/overview'));
assert.ok(!JSON.stringify(visible).includes(original.mensagem));
assert.ok(!JSON.stringify(visible).includes('familia'));
await call('/api/admin/impacto/parcerias',{body:{...partner,id:crypto.randomUUID()},expected:409});
await call('/api/admin/impacto/parcerias',{body:{...partner,versao:1},expected:409});
await call('/api/admin/impacto/parcerias',{body:{...partner,versao:2,publicada:false}});
assert.equal((await call('/api/impacto')).parcerias.length,1);
console.log('PASS: cumulative public and admin totals, request classification and deduplicated completed reach, donations, active approved volunteers, designated project, and partner publishing.');
{
 const years=await call('/api/transparencia/anual',{headers:{}}),totals=await publicTotals();
 assert.ok(years.anos.length>=1);assert.equal(years.anos[0].ano,years.ano_atual);
 for(const row of years.anos)assert.deepEqual(Object.keys(row).sort(),['acoes','cadastros','cestas','ano','pessoas','voluntarios'].sort());
 const sum=key=>years.anos.reduce((n,r)=>n+r[key],0);
 for(const key of ['cadastros','cestas','voluntarios','acoes'])assert.equal(sum(key),totals[key],key);
 assert.ok(sum('pessoas')>=totals.pessoas);
 console.log('PASS: yearly transparency matches the cumulative criteria and exposes only aggregate numbers.');
}
{
 // Campanhas com meta: só o admin cria; o site mostra só as ativas e dentro do prazo.
 assert.deepEqual((await call('/api/campanhas',{headers:{}})).campanhas,[]);
 await call('/api/admin/campanhas',{headers:{},expected:403});
 let state=await call('/api/admin/campanhas');assert.equal(state.versao,'');
 await call('/api/admin/campanhas',{body:{versao:'',titulo:'Cestas de Natal fictícias',descricao:'Teste.',unidade:'cestas',meta:0,alcancado:0,ativa:true},expected:400});
 const created=await call('/api/admin/campanhas',{body:{versao:'',titulo:'Cestas de Natal fictícias',descricao:'Teste.',unidade:'cestas',meta:200,alcancado:50,ativa:true}});
 await call('/api/admin/campanhas',{body:{versao:'',titulo:'Outra',unidade:'itens',meta:10,ativa:true},expected:409});
 await call('/api/admin/campanhas',{body:{versao:created.versao,titulo:'Oculta fictícia',unidade:'itens',meta:10,alcancado:20,ativa:false}});
 state=await call('/api/admin/campanhas');assert.equal(state.items.length,2);
 const past=await call('/api/admin/campanhas',{body:{versao:state.versao,titulo:'Encerrada fictícia',unidade:'reais',meta:1000,alcancado:10,prazo:'2020-01-01',ativa:true}});
 const pub=(await call('/api/campanhas',{headers:{}})).campanhas;
 assert.equal(pub.length,1);assert.equal(pub[0].titulo,'Cestas de Natal fictícias');assert.equal(pub[0].percentual,25);assert.equal(pub[0].unidade_rotulo,'cestas básicas');
 assert.equal(db.prepare("SELECT count(*) AS n FROM auditoria WHERE acao IN ('criar_campanha','atualizar_campanha')").get().n,3);
 await call('/api/admin/campanhas/excluir',{body:{versao:past.versao,id:created.id}});
 assert.equal((await call('/api/campanhas',{headers:{}})).campanhas.length,0);
 console.log('PASS: donation campaigns are admin-only, versioned, audited, and public bars show only active campaigns within the deadline.');
}
{
 // Agenda pública: só itens marcados, planejados e futuros; inscrição vira cadastro de voluntariado.
 const future=new Date(Date.now()+10*86400000).toISOString().slice(0,10),pastDay='2020-01-10';
 const make=async(titulo,data_local,extra={})=>{const criar_id=crypto.randomUUID();await call('/api/admin/operacao-calendario',{body:{criar_id,titulo,categoria:'evento',data_local,hora_local:'09:00',local:'Praça fictícia',descricao:'Ação fictícia.',situacao:'planejado',...extra}});return criar_id;};
 const open=await make('Mutirão fictício',future,{publico:true,vagas:2});
 await make('Reunião interna fictícia',future,{publico:false});
 await make('Ação passada fictícia',pastDay,{publico:true,vagas:0});
 let acoes=(await call('/api/agenda',{headers:{}})).acoes;
 assert.deepEqual(acoes.map(a=>a.titulo),['Mutirão fictício']);assert.equal(acoes[0].vagas_restantes,2);
 const signup=async(body,ip='203.0.113.5')=>{const r=await worker.fetch(new Request(origin+'/api/agenda/inscricao',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify(body)}),env);return{status:r.status,body:await r.json()};};
 const base={acao_id:open,nome:'Voluntária Fictícia',contato:'voluntaria@example.org',mensagem:'Levo luvas.',ciente:true};
 assert.equal((await signup({...base,ciente:false})).status,400);
 assert.equal((await signup({...base,acao_id:'nao-existe'})).status,404);
 const ok=await signup(base);assert.equal(ok.status,201);
 const row=db.prepare('SELECT * FROM cadastros WHERE id=?').get(ok.body.protocolo);
 assert.equal(row.tipo,'voluntariado');assert.equal(row.situacao,'novo');assert.match(row.mensagem,/Mutirão fictício/);assert.match(row.mensagem,/Levo luvas/);
 assert.equal(JSON.parse(row.dados_formulario).acao_agenda,open);
 assert.equal((await signup({...base,nome:'Outra Pessoa',contato:'(61) 98888-2222'},'203.0.113.6')).status,201);
 acoes=(await call('/api/agenda',{headers:{}})).acoes;assert.equal(acoes[0].vagas_restantes,0);
 assert.equal((await signup({...base,nome:'Terceira'},'203.0.113.7')).status,409);
 assert.ok(!JSON.stringify(acoes).includes('Voluntária'));
 const month=future.slice(0,7),cal=await call('/api/admin/operacao-agenda?mes='+month);const item=cal.items.find(i=>i.id===open);
 assert.equal(item.publico,true);assert.equal(item.inscritos,2);
 await call('/api/admin/operacao-calendario',{body:{id:open,versao:item.versao,titulo:item.titulo,categoria:'evento',data_local:future,hora_local:'09:00',local:item.local,descricao:item.descricao,situacao:'planejado',publico:false}});
 assert.equal((await call('/api/agenda',{headers:{}})).acoes.length,0);
 console.log('PASS: public agenda lists only marked future actions, signups enter the volunteer inbox, respect slots and expose no personal data.');
}
{
 const avisos=[];const spyEnv={...env,NOTIFY_NEW_REQUEST:async a=>{avisos.push(a);}};
 const r=await worker.fetch(new Request(origin+'/api/cadastros',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'198.51.100.77'},body:JSON.stringify({tipo:'acolhimento',nome:'Pessoa Aviso Fictícia',contato:'aviso@example.org',ciente:true})}),spyEnv);
 assert.equal(r.status,201);const {protocolo}=await r.json();
 assert.deepEqual(avisos,[{tipo:'acolhimento',codigo:protocolo.slice(0,8).toUpperCase()}]);
 console.log('PASS: a new request triggers the team alert with only type and code.');
}
