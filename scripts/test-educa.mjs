import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
// Cursos, cartilhas e certificados do Educa. Banco em memória e nomes fictícios.
const db=new DatabaseSync(':memory:');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8').replaceAll('--> statement-breakpoint',''));
class Q{constructor(sql){this.sql=sql;this.args=[];}bind(...args){this.args=args;return this;}async first(){return db.prepare(this.sql).get(...this.args)||null;}async all(){return{results:db.prepare(this.sql).all(...this.args)};}async run(){return{meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}};}}
const env={DB:{prepare:s=>new Q(s),async batch(qs){const out=[];for(const q of qs)out.push(await q.run());return out;}}};
const origin='https://educa.test',owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
const call=(path,body,headers={})=>worker.fetch(new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);
const text=async path=>(await call(path)).text();
const {cursos,cartilhas}=JSON.parse(readFileSync('educa-conteudo.json','utf8'));

await call('/projetos.html');db.prepare("UPDATE projetos_publicos SET titulo='Mais Amor Educa' WHERE id='3'").run();
const home=await text('/educa');
for(const c of cursos)assert.ok(home.includes('/curso-'+c.id+'.html'));
for(const b of cartilhas){assert.ok(home.includes('/cartilha-'+b.id+'.html'));const page=await call('/cartilha-'+b.id+'.html'),html=await page.text();assert.equal(page.status,200);assert.equal(html.match(/<h1/g).length,1);assert.ok(html.includes('sem revisão de um profissional'));assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)/);assert.doesNotMatch(html.match(/<main[\s\S]*<\/main>/)[0],/\*\*|undefined/);}
assert.match(home,/Nenhuma palestra ou oficina com data marcada/);
const c=cursos[0],page=await text('/curso-'+c.id+'.html');
assert.equal(page.match(/<article class="educa-aula"/g).length,c.aulas.length);assert.equal(page.match(/<h1/g).length,1);
assert.ok(!page.includes(c.perguntas[0].explicacao),'A resposta não vai no HTML');
assert.equal((await call('/curso-nao-existe.html')).status,404);assert.equal((await call('/cartilha-nao-existe.html')).status,404);
assert.match(await text('/sitemap.xml'),/curso-primeiros-passos\.html/);

// Correção e emissão no servidor.
const right=c.perguntas.map(q=>q.certa),wrong=right.map((v,i)=>(v+1)%c.perguntas[i].opcoes.length);
const check=async respostas=>(await call('/api/educa/conferir',{curso_id:c.id,respostas})).json();
assert.equal((await check(right)).aprovado,true);assert.equal((await check(wrong)).acertos,0);
assert.equal((await check([right[0],right[1],right[2],right[3],wrong[4]])).aprovado,true);assert.equal((await check([right[0],right[1],right[2],wrong[3],wrong[4]])).aprovado,false);
const cert={curso_id:c.id,respostas:right,nome:'Pessoa  Fictícia D’Ávila',ciente:true};
for(const bad of [{respostas:wrong},{respostas:right.slice(1)},{nome:'Sozinha'},{nome:'<b>Nome</b> Falso'},{nome:'Pessoa 123'},{ciente:false},{website:'x'}])assert.equal((await call('/api/educa/certificado',{...cert,...bad})).status,400,JSON.stringify(bad));
assert.equal((await call('/api/educa/certificado',cert,{Origin:'https://outro.test'})).status,403);
const made=await call('/api/educa/certificado',cert),done=await made.json();assert.equal(made.status,201);assert.match(done.codigo,/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){2}$/);
const row=db.prepare('SELECT * FROM educa_certificados').get();assert.deepEqual(Object.keys(row),['codigo','curso_id','curso_titulo','nome','carga_minutos','concluido_em','criado_em']);assert.equal(row.nome,'Pessoa Fictícia D’Ávila');
const valid=await call(done.url.toLowerCase().replace('certificado.html','certificado')),validHtml=await valid.text();assert.equal(valid.status,200);assert.match(validHtml,/Pessoa Fictícia/);assert.match(valid.headers.get('X-Robots-Tag'),/noindex/);
const unknown=await call('/certificado.html?codigo=AAAA-BBBB-CCCC');assert.equal(unknown.status,404);assert.doesNotMatch(await unknown.text(),/Fictícia/);
assert.ok(!(await text('/certificado.html?codigo=%22%3E%3Cscript%3E')).includes('"><script>'));

// Painel: só a administração; versão, validação e exclusão.
assert.equal((await call('/api/admin/educa/cursos')).status,403);assert.equal((await call('/api/admin/educa/certificados')).status,403);
let list=await(await call('/api/admin/educa/cursos',undefined,owner)).json();assert.equal(list.versao,'');assert.equal(list.items.length,cursos.length);
const draft={titulo:'Oficina de Prancha & Figuras',resumo:'Curso fictício de teste do painel.',publico:'Equipe',ordem:5,publicado:false,certificado:true,fontes:[],aulas:[{titulo:'Aula <um>',minutos:5,texto:'## Título\n- item **forte**\n\n<img src=x onerror=1> texto de teste',video_url:'https://youtu.be/abcdefghijk',materiais:[{titulo:'Guia',url:'https://example.org/guia.pdf'}]}],perguntas:[]};
const save=(b,h=owner)=>call('/api/admin/educa/cursos',b,h);
assert.equal((await save({...draft,versao:'errada'})).status,409);assert.equal((await save({...draft,versao:'',publicado:true})).status,400);
assert.equal((await save({...draft,versao:'',aulas:[{...draft.aulas[0],video_url:'https://exemplo.org/v'}]})).status,400);
const saved=await(await save({...draft,versao:''})).json();assert.equal(saved.id,'oficina-de-prancha-figuras');
assert.equal((await call('/curso-'+saved.id+'.html')).status,404);
const preview=await(await call('/curso-'+saved.id+'.html?preview=1',undefined,owner)).text();assert.match(preview,/Rascunho, visível/);assert.match(preview,/&lt;img src=x/);assert.match(preview,/youtube-nocookie\.com\/embed\/abcdefghijk/);assert.doesNotMatch(preview,/<img src=x/);
assert.equal((await save({...draft,id:saved.id,versao:''})).status,409);
await new Promise(r=>setTimeout(r,3));const published=await(await save({...draft,id:saved.id,versao:saved.versao,publicado:true,certificado:false})).json();assert.equal((await call('/curso-'+saved.id+'.html')).status,200);
await new Promise(r=>setTimeout(r,3));assert.equal((await call('/api/admin/educa/cursos/excluir',{id:saved.id,versao:published.versao},owner)).status,200);assert.equal((await call('/curso-'+saved.id+'.html')).status,404);
const certs=await(await call('/api/admin/educa/certificados?q=fict%C3%ADcia',undefined,owner)).json();assert.equal(certs.items.length,1);assert.equal((await(await call('/api/admin/educa/certificados?q=ninguem',undefined,owner)).json()).items.length,0);
assert.equal((await call('/api/admin/educa/certificados/excluir',{codigo:done.codigo})).status,403);
assert.equal((await call('/api/admin/educa/certificados/excluir',{codigo:done.codigo},owner)).status,200);assert.equal((await call(done.url)).status,404);

// Encontros vêm da agenda pública; sem a tabela, só o certificado para.
const limit=[];for(let i=0;i<42;i++)limit.push((await call('/api/educa/certificado',cert,{'CF-Connecting-IP':'10.0.0.9'})).status);assert.equal(limit.filter(s=>s===201).length,40);assert.equal(limit.at(-1),429);
db.exec('DROP TABLE educa_certificados');
assert.equal((await call('/api/educa/certificado',cert)).status,503);assert.equal((await call('/certificado.html?codigo=AAAA-BBBB-CCCC')).status,503);assert.equal((await call('/educa')).status,200);
assert.equal((await(await call('/api/admin/educa/certificados',undefined,owner)).json()).ativo,false);
console.log('PASS educa: cursos, cartilhas, correção no servidor, certificado com código, painel restrito e funcionamento sem a tabela.');
db.close();
