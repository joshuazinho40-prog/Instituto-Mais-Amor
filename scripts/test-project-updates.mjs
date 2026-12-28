import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));
class Q{constructor(sql){this.sql=sql;this.args=[];}bind(...args){this.args=args;return this;}async first(){return db.prepare(this.sql).get(...this.args)||null;}async all(){return {results:db.prepare(this.sql).all(...this.args)};}async run(){return {meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}};}}
const objects=new Map();let failSave=false,failDelete=false;
const env={DB:{prepare:sql=>new Q(sql),async batch(queries){db.exec('BEGIN');try{const results=[];for(const query of queries){if((failSave&&query.sql.startsWith('INSERT INTO acoes_fotos'))||(failDelete&&query.args.includes('excluir_acao')))throw Error('simulated storage metadata failure');results.push(await query.run());}db.exec('COMMIT');return results;}catch(error){db.exec('ROLLBACK');throw error;}}},BUCKET:{async put(key,body){objects.set(key,{body});},async get(key){return objects.get(key)||null;},async head(key){return objects.get(key)||null;},async delete(key){objects.delete(key);}}};
const origin='https://updates.test',owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},other={'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.org'};
const call=(path,method='GET',body,headers={})=>worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);
const data=async response=>response.json();
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC8sAAAAASUVORK5CYII=','base64');
const upload=(body=png,headers=owner)=>worker.fetch(new Request(origin+'/api/admin/atualizacoes/foto',{method:'POST',headers:{Origin:origin,'Content-Type':'image/png',...headers},body}),env);
for(const headers of [{},other]){assert.equal((await call('/api/admin/atualizacoes','GET',undefined,headers)).status,403);assert.equal((await upload(png,headers)).status,403);}
assert.equal((await upload(png,{...owner,Origin:'https://other.test'})).status,403);
assert.equal((await upload(Buffer.from('<script>bad</script>'))).status,400);
const catalog=await data(await call('/api/admin/projetos-site','GET',undefined,owner));assert.equal(catalog.items.filter(item=>item.publicada).length,8);assert.ok(catalog.items.some(item=>!item.publicada&&item.titulo==="Ações Mais Amor"));
const image=await data(await upload());assert.ok(image.capa);assert.equal((await call(image.capa)).status,404);assert.equal((await call(image.capa,'HEAD')).status,404);assert.equal((await call(image.capa,'GET',undefined,owner)).status,200);
const body={titulo:'Atividade fictícia de teste',resumo:'',conteudo:'',data_realizacao:new Date(Date.now()-10800000).toISOString().slice(0,10),projeto_publico_id:'1',publicada:false,fotos_autorizadas:false,fotos:[{caminho:image.capa,descricao:'',legenda:''}]};
let result=await call('/api/admin/atualizacoes','POST',body,owner);assert.equal(result.status,201);let draft=(await data(result)).item;assert.equal(draft.fotos.length,1);assert.equal(draft.versao,1);
assert.equal((await call(image.capa)).status,404);assert.ok(!(await(await call('/projeto-1.html')).text()).includes(body.titulo));
assert.equal(draft.publicado_em,null);
assert.equal((await call(draft.preview_url)).status,404);
const adminPreview=await call(draft.preview_url,'GET',undefined,owner);
assert.equal(adminPreview.headers.get('X-Robots-Tag'),'noindex, nofollow');
assert.match(await adminPreview.text(),/Prévia administrativa/);
const preview=await(await call('/projeto-1.html?preview=1','GET',undefined,owner)).text();assert.ok(preview.includes(body.titulo));assert.ok(preview.includes('Rascunho · somente na prévia'));
assert.ok(!(await(await call('/projeto-1.html?preview=1','GET',undefined,other)).text()).includes(body.titulo));
assert.equal((await call('/api/admin/atualizacoes','POST',{...draft,publicada:true},owner)).status,400);
const publish={...draft,publicada:true,resumo:'Uma atividade fictícia, criada apenas no banco de teste.',conteudo:'Relato com <script>alert(1)</script>.',fotos:[{...draft.fotos[0],descricao:'Equipe organizando materiais',legenda:'Imagem de teste <b>apenas</b>'}]};
assert.equal((await call('/api/admin/atualizacoes','POST',publish,owner)).status,400);
assert.equal((await call('/api/admin/atualizacoes','POST',{...publish,fotos_autorizadas:true,fotos:[publish.fotos[0],publish.fotos[0]]},owner)).status,400);
result=await call('/api/admin/atualizacoes','POST',{...publish,fotos_autorizadas:true},owner);assert.equal(result.status,200);let published=(await data(result)).item;assert.equal(published.versao,2);
let page=await(await call('/projeto-1.html')).text();assert.ok(page.includes(body.titulo));assert.ok(page.includes(image.capa));assert.ok(!page.includes('<script>alert(1)</script>'));assert.ok(page.includes('data-tipo="relato"'));
assert.ok(page.includes('href="'+published.url+'"'));
assert.match(published.url,/^\/acao-atividade-ficticia-de-teste-/);
const readText=async path=>(await call(path)).text();
const article=await readText(published.url);
assert.ok(article.includes('<h1>'+body.titulo+'</h1>'));
assert.ok(article.includes('<link rel="canonical" href="'+origin+published.url+'">'));
assert.ok(article.includes('<meta name="description" content="'+publish.resumo+'">'));
assert.ok(article.includes('<meta property="og:image" content="'+origin+image.capa+'">'));
assert.ok(article.includes('alt="Equipe organizando materiais"'));
assert.ok(!article.includes('<script>alert(1)</script>'));assert.ok(article.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(article.includes('&lt;b&gt;apenas&lt;/b&gt;'));assert.ok(article.includes('data-pst-gallery'));
const articleData=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
const schema=articleData(article);
assert.equal(schema['@type'],'Article');
assert.equal(schema.mainEntityOfPage['@id'],origin+published.url);
assert.equal(schema.image[0],origin+image.capa);
assert.equal(schema.datePublished,published.publicado_em);
assert.equal((await call(published.url,'HEAD')).headers.get('X-Robots-Tag'),'all');
assert.ok((await readText('/acoes.html')).includes(published.url));
assert.ok((await readText('/sitemap.xml')).includes(origin+published.url));
assert.ok((await readText('/')).includes('href="/acoes.html"'));
{const news=(await data(await call('/api/admin/atualizacoes','POST',{titulo:'Notícia fictícia de teste',resumo:'Resumo fictício.',conteudo:'Texto fictício.',data_realizacao:body.data_realizacao,projeto_publico_id:'2',publicada:true,fotos_autorizadas:false,fotos:[]},owner))).item;
const newsPage=await readText('/noticias.html');assert.ok(newsPage.includes(news.url));assert.ok(newsPage.includes(published.url)); // ações do Instituto também são notícia
assert.ok(newsPage.includes('<h1>'+db.prepare("SELECT titulo FROM projetos_publicos WHERE id='2'").get().titulo+'</h1>'));assert.ok(newsPage.includes('<link rel="canonical" href="'+origin+'/noticias.html">'));
const actionsPage=await readText('/acoes.html');assert.ok(!actionsPage.includes(news.url));assert.ok(actionsPage.includes(published.url));
const old=await call('/acoes.html?projeto=2');assert.equal(old.status,301);assert.equal(old.headers.get('Location'),origin+'/noticias.html');
assert.equal((await call('/noticias.html?projeto=1')).status,404);
const newsArticle=await readText(news.url);assert.ok(newsArticle.includes('<a href="/noticias.html">Notícias</a>'));assert.ok(newsArticle.includes('Ver todas as notícias'));
const cards=await readText('/projetos.html');assert.ok(cards.includes('href="/noticias.html">Ler as notícias'));assert.ok(!cards.includes('href="/projeto-2.html"'));
assert.ok((await readText('/sitemap.xml')).includes(origin+'/noticias.html'));
db.prepare('DELETE FROM acoes WHERE id=?').run(news.id);}
const imagePublic=await call(image.capa);assert.equal(imagePublic.status,200);assert.equal(imagePublic.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await imagePublic.arrayBuffer()),png);
assert.equal((await call(image.capa,'HEAD')).status,200);assert.equal((await data(await call('/api/acoes'))).items.filter(a=>a.id===draft.id).length,1);
const metrics=await data(await call('/api/admin/overview?periodo='+body.data_realizacao.slice(0,7),'GET',undefined,owner));assert.equal(metrics.acoes.find(a=>a.publicada===1).total,1);
// A stale editor must not alter either the article or its gallery.
assert.equal((await call('/api/admin/atualizacoes','POST',{...publish,fotos_autorizadas:true,fotos:[]},owner)).status,409);
assert.equal(db.prepare('SELECT count(*) AS n FROM acoes_fotos WHERE acao_id=?').get(draft.id).n,1);
assert.equal(db.prepare('SELECT versao FROM acoes WHERE id=?').get(draft.id).versao,2);
assert.equal((await call('/api/admin/acoes','POST',{...body,id:draft.id,resumo:publish.resumo,publicada:true},owner)).status,409);
// An atomic save must roll back text, visibility, version and gallery together.
failSave=true;assert.equal((await call('/api/admin/atualizacoes','POST',{...published,titulo:'NÃO DEVE SER SALVO'},owner)).status,500);failSave=false;
assert.equal(db.prepare('SELECT titulo FROM acoes WHERE id=?').get(draft.id).titulo,body.titulo);assert.equal((await call(image.capa)).status,200);
const project=catalog.items.find(p=>p.id==='1');
let projectResult=await data(await call('/api/admin/projetos-site','POST',{...project,publicada:false},owner));assert.ok(projectResult.item);
assert.equal((await call('/projeto-1.html')).status,404);assert.equal((await call(image.capa)).status,404);
assert.equal((await call(published.url)).status,404);
assert.ok(!(await readText('/sitemap.xml')).includes(published.url));
assert.ok(!(await readText('/acoes.html')).includes(published.url));assert.ok(!(await data(await call('/api/acoes'))).items.some(a=>a.id===draft.id));
assert.equal((await call('/api/admin/atualizacoes','POST',{...published},owner)).status,409);
assert.equal((await call('/api/admin/projetos-site/excluir','POST',{id:'1',versao:projectResult.item.versao,confirmacao:'1'},owner)).status,409);
projectResult=await data(await call('/api/admin/projetos-site','POST',{...projectResult.item,publicada:true},owner));assert.ok(projectResult.item);
result=await call('/api/admin/atualizacoes','POST',{...published,publicada:false},owner);assert.equal(result.status,200);published=(await data(result)).item;assert.equal((await call(image.capa)).status,404);
result=await call('/api/admin/atualizacoes','POST',{...published,publicada:true,fotos:[],fotos_autorizadas:false},owner);assert.equal(result.status,200);published=(await data(result)).item;assert.equal((await call(image.capa)).status,404);
// Reports may be saved without photographs, edited and retrieved in bounded pages.
for(let index=0;index<21;index++)assert.equal((await call('/api/admin/atualizacoes','POST',{...body,titulo:'Histórico '+index,fotos:[],publicada:true,resumo:'Relato de teste da atividade '+index},owner)).status,201);
const first=await data(await call('/api/admin/atualizacoes?projeto=1','GET',undefined,owner)),second=await data(await call('/api/admin/atualizacoes?projeto=1&pagina=2','GET',undefined,owner));assert.equal(first.items.length,20);assert.equal(second.items.length,2);assert.equal(first.total,22);assert.ok(!first.items.some(a=>second.items.some(b=>a.id===b.id)));
assert.ok((await(await call('/projeto-1.html')).text()).includes('Página 1 de 3'));assert.ok((await(await call('/projeto-1.html?pagina=3')).text()).includes('Página 3 de 3'));
const selectedPage=await(await call('/projeto-1.html?acao='+published.id)).text();assert.ok(selectedPage.includes('id="acao-'+published.id+'"'));
assert.ok((await readText('/acoes.html?pagina=2')).includes('Postagens mais recentes'));
assert.equal((await call('/acoes.html?pagina=999')).status,404);
// Visitas: só totais, sem cookies; robôs, outra origem, Não rastrear e páginas inexistentes não contam.
{
 const browser={'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari'};
 const visit=(body,headers={})=>call('/api/visita','POST',body,{...browser,...headers});
 assert.equal((await visit({p:'/',e:'pagina',r:'https://l.instagram.com/',u:''})).status,204);
 await visit({p:'/projeto-1.html',e:'pagina',r:'',u:'whatsapp'});
 await visit({p:published.url,e:'pagina',r:'https://www.google.com/',u:''});
 await visit({p:published.url,e:'aula'});await visit({p:'/doar.html',e:'doar'});
 await visit({p:'/',e:'pagina'},{'User-Agent':'Googlebot/2.1'});await visit({p:'/',e:'pagina'},{Origin:'https://outro.test'});
 await visit({p:'/',e:'pagina'},{DNT:'1'});await visit({p:'/nao-existe.html',e:'pagina'});await visit({p:'/admin.html',e:'pagina'});await visit({p:'/',e:'hack'});
 assert.equal(db.prepare("SELECT sum(total) AS n FROM visitas_diarias WHERE evento='pagina'").get().n,3);
 assert.ok(!db.prepare('SELECT * FROM visitas_diarias').all().some(row=>JSON.stringify(row).match(/Mozilla|iPhone OS|\d+\.\d+\.\d+\.\d+/)));
 assert.equal((await call('/api/admin/visitas','GET',undefined,other)).status,403);
 const report=await data(await call('/api/admin/visitas?dias=7','GET',undefined,owner));
 assert.equal(report.total,3);assert.equal(report.por_dia.length,7);
 assert.deepEqual(report.origens.map(o=>o.origem).sort(),['Google','Instagram','WhatsApp']);
 assert.ok(report.paginas.some(page=>page.titulo===body.titulo));assert.ok(report.paginas.some(page=>page.titulo==='Página inicial'));
 assert.equal(report.acoes.find(a=>a.evento==='doar').total,1);assert.equal(report.dispositivos[0].dispositivo,'celular');
 // Páginas públicas saem com endereço oficial e contador; prévias e painel não.
 const home=await readText('/');assert.equal(home.match(/rel="canonical"/g).length,1);assert.ok(home.includes('src="/visitas.js"'));
 const contact=await readText('/contato.html');assert.equal(contact.match(/rel="canonical"/g).length,1);assert.equal(contact.match(/property="og:image"/g).length,1);assert.equal(contact.match(/property="og:locale"/g).length,1);
 assert.ok(!(await(await call(draft.preview_url,'GET',undefined,owner)).text()).includes('visitas.js'));
 assert.ok(!(await(await call('/admin','GET',undefined,owner)).text()).includes('src="/visitas.js"'));
 // Verificação do Google Search Console colada como linha inteira.
 const contacts=(await data(await call('/api/admin/integracoes','GET',undefined,owner))).contatos;
 const settings={email:contacts.email,whatsapp:contacts.whatsapp,instagram:contacts.instagram,address:contacts.address,hours:contacts.hours};
 assert.equal((await call('/api/admin/integracoes','POST',{...settings,google_verificacao:'<meta name="google-site-verification" content="abc"/>'},owner)).status,400);
 assert.equal((await call('/api/admin/integracoes','POST',{...settings,google_verificacao:'<meta name="google-site-verification" content="Ab12_cd-34EfGh56IjKl78MnOp" />'},owner)).status,200);
 assert.ok((await readText('/')).includes('<meta name="google-site-verification" content="Ab12_cd-34EfGh56IjKl78MnOp">'));
}
// Aulas: só YouTube ou Vimeo, player sem cookies carregado no clique, materiais com https e filtro por tipo.
{
 const lesson={...body,titulo:'Aula fictícia de teste',resumo:'Uma aula fictícia criada apenas no banco de teste.',fotos:[],publicada:true,tipo:'aula'};
 for(const video_url of ['','http://youtu.be/aqz-KE-bpKQ','https://exemplo.com/v.mp4','https://youtube.com/watch?v=curto','javascript:alert(1)'])assert.equal((await call('/api/admin/atualizacoes','POST',{...lesson,video_url},owner)).status,400,video_url);
 assert.equal((await call('/api/admin/atualizacoes','POST',{...lesson,tipo:'podcast',video_url:'https://youtu.be/aqz-KE-bpKQ'},owner)).status,400);
 assert.equal((await call('/api/admin/atualizacoes','POST',{...lesson,video_url:'https://youtu.be/aqz-KE-bpKQ',materiais:[{titulo:'Apostila',url:'http://exemplo.org/a.pdf'}]},owner)).status,400);
 assert.equal((await call('/api/admin/atualizacoes','POST',{...lesson,video_url:'https://youtu.be/aqz-KE-bpKQ',duracao_minutos:0},owner)).status,400);
 const saved=(await data(await call('/api/admin/atualizacoes','POST',{...lesson,video_url:'https://www.youtube.com/shorts/aqz-KE-bpKQ?feature=share',ministrante:'Pessoa <b>fictícia</b>',duracao_minutos:75,materiais:[{titulo:'Apostila <i>teste</i>',url:'https://exemplo.org/apostila.pdf'}]},owner))).item;
 assert.equal(saved.tipo,'aula');assert.equal(saved.video_url,'https://www.youtube.com/watch?v=aqz-KE-bpKQ');assert.equal(saved.materiais.length,1);
 const lessonPage=await call(saved.url),lessonHtml=await lessonPage.text();
 assert.match(lessonPage.headers.get('Content-Security-Policy'),/frame-src https:\/\/www\.youtube-nocookie\.com https:\/\/player\.vimeo\.com/);
 assert.ok(lessonHtml.includes('data-pst-video="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?rel=0&amp;autoplay=1"'));
 assert.ok(!lessonHtml.includes('<iframe'));assert.ok(lessonHtml.includes('src="/postagem.js"'));
 assert.ok(lessonHtml.includes('Com Pessoa &lt;b&gt;fictícia&lt;/b&gt;'));assert.ok(lessonHtml.includes('1 h 15 min'));
 assert.ok(lessonHtml.includes('Apostila &lt;i&gt;teste&lt;/i&gt;'));assert.ok(lessonHtml.includes('href="https://exemplo.org/apostila.pdf"'));
 assert.equal(articleData(lessonHtml).video.embedUrl,'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?rel=0');
 const lessons=await readText('/acoes.html?tipo=aula');assert.ok(lessons.includes(saved.url));assert.ok(!lessons.includes(published.url));
 assert.ok(lessons.includes('i.ytimg.com/vi/aqz-KE-bpKQ'));
 assert.equal((await call('/acoes.html?tipo=podcast')).status,404);
 assert.ok((await readText('/projeto-1.html?tipo=aula')).includes(saved.url));
 const vimeo=(await data(await call('/api/admin/atualizacoes','POST',{...saved,video_url:'https://vimeo.com/76979871/abc123def'},owner))).item;
 assert.equal(vimeo.video_url,'https://vimeo.com/76979871/abc123def');
 assert.ok((await readText(vimeo.url)).includes('player.vimeo.com/video/76979871?dnt=1&amp;autoplay=1&amp;h=abc123def'));
 // Voltar a ser relato apaga os dados da aula.
 const report=(await data(await call('/api/admin/atualizacoes','POST',{...vimeo,tipo:'relato'},owner))).item;
 assert.equal(report.video_url,'');assert.deepEqual(report.materiais,[]);assert.equal(report.duracao_minutos,null);
 assert.equal((await data(await call('/api/admin/atualizacoes?tipo=aula','GET',undefined,owner))).items.length,0);
}
const home=await(await call('/')).text();assert.ok(!home.includes('brand-motion.js'));assert.ok(!home.includes('identidade-em-movimento'));assert.ok(home.includes('hero-video.js'));
const adminHtml=await(await call('/admin','GET',undefined,owner)).text();assert.ok(adminHtml.includes('id="inicio"'));assert.ok(adminHtml.includes('id="acoes-projetos"'));assert.ok(adminHtml.includes('workspace-more'));assert.ok(adminHtml.includes('1920 × 1080'));
console.log('PASS project updates: authenticated uploads; draft and parent-project privacy; image consent; escaped public reports; ordered galleries; single-count actions; stale-editor protection; transactional rollback; unpublished photos denied by GET/HEAD; pagination; protected history; cinematic section removed. All data and media remained in memory.');

// Deletion removes one report atomically; shared images and parent projects survive.
const deletionEndpoint='/api/admin/atualizacoes/excluir';
const exclusive=await data(await upload()),shared=await data(await upload());
const deleteBody={...body,titulo:'Relato para excluir em memória',projeto_publico_id:'3',resumo:'Relato fictício usado apenas para testar a exclusão.',publicada:true,fotos_autorizadas:true,fotos:[{caminho:exclusive.capa,descricao:'Foto exclusiva do relato',legenda:''},{caminho:shared.capa,descricao:'Foto também usada em outro relato',legenda:''}]};
const toDelete=(await data(await call('/api/admin/atualizacoes','POST',deleteBody,owner))).item;
const keepBody={...deleteBody,titulo:'Outro relato que deve permanecer',projeto_publico_id:'2',fotos:[deleteBody.fotos[1]]};
const kept=(await data(await call('/api/admin/atualizacoes','POST',keepBody,owner))).item;
const confirmation={id:toDelete.id,versao:toDelete.versao,confirmacao:toDelete.id};
for(const headers of [{},other])assert.equal((await call(deletionEndpoint,'POST',confirmation,headers)).status,403);
assert.equal((await call(deletionEndpoint,'POST',confirmation,{...owner,Origin:'https://other.test'})).status,403);
assert.equal((await call(deletionEndpoint,'GET',undefined,owner)).status,405);
for(const bad of [null,{}, {...confirmation,confirmacao:'errada'},{...confirmation,versao:0},{...confirmation,id:7}])assert.equal((await call(deletionEndpoint,'POST',bad,owner)).status,400);
const snapshot=()=>({row:db.prepare('SELECT * FROM acoes WHERE id=?').get(toDelete.id),photos:db.prepare('SELECT * FROM acoes_fotos WHERE acao_id=? ORDER BY ordem').all(toDelete.id),audit:db.prepare('SELECT count(*) AS n FROM auditoria').get().n});
const beforeDelete=snapshot();
assert.equal((await call(deletionEndpoint,'POST',{...confirmation,versao:toDelete.versao+1},owner)).status,409);assert.deepEqual(snapshot(),beforeDelete);
failDelete=true;assert.equal((await call(deletionEndpoint,'POST',confirmation,owner)).status,500);failDelete=false;assert.deepEqual(snapshot(),beforeDelete);
const metricsBefore=await data(await call('/api/admin/overview?periodo='+body.data_realizacao.slice(0,7),'GET',undefined,owner));
const removedResponse=await call(deletionEndpoint,'POST',confirmation,owner);assert.equal(removedResponse.status,200);const removed=await data(removedResponse);assert.equal(removed.id,toDelete.id);assert.equal(removed.periodo,body.data_realizacao.slice(0,7));
assert.equal(db.prepare('SELECT id FROM acoes WHERE id=?').get(toDelete.id),undefined);assert.equal(db.prepare('SELECT count(*) AS n FROM acoes_fotos WHERE acao_id=?').get(toDelete.id).n,0);
assert.equal((await call('/api/admin/atualizacoes?id='+toDelete.id,'GET',undefined,owner)).status,404);
assert.ok(!(await data(await call('/api/acoes'))).items.some(row=>row.id===toDelete.id));assert.ok(!(await(await call('/projeto-3.html')).text()).includes(deleteBody.titulo));
for(const method of ['GET','HEAD'])assert.equal((await call(exclusive.capa,method)).status,404);
assert.equal((await call(shared.capa)).status,200);assert.equal((await call('/api/admin/atualizacoes?id='+kept.id,'GET',undefined,owner)).status,200);assert.equal((await call('/projeto-3.html')).status,200);
const metricsAfter=await data(await call('/api/admin/overview?periodo='+body.data_realizacao.slice(0,7),'GET',undefined,owner));assert.equal(metricsAfter.acoes.find(row=>row.publicada===1).total,metricsBefore.acoes.find(row=>row.publicada===1).total-1);
assert.equal(db.prepare("SELECT count(*) AS n FROM auditoria WHERE acao='excluir_acao' AND registro_id=? AND ator='owner'").get(toDelete.id).n,1);
assert.equal((await call(deletionEndpoint,'POST',confirmation,owner)).status,404);
assert.equal((await call('/api/admin/atualizacoes','POST',{...toDelete,titulo:'Tentativa de reabrir relato excluído'},owner)).status,404);
const draftToDelete=(await data(await call('/api/admin/atualizacoes','POST',{...body,titulo:'Rascunho para excluir',projeto_publico_id:'3',fotos:[]},owner))).item;
assert.equal((await call(deletionEndpoint,'POST',{id:draftToDelete.id,versao:draftToDelete.versao,confirmacao:draftToDelete.id},owner)).status,200);
console.log('PASS deletion: owner and origin checks, explicit confirmation, stale versions, atomic rollback, published and draft reports, public gallery removal, preserved shared photos and parent projects, updated metrics, single audit and no recreation of deleted reports. All records stayed in memory.');

// General actions also receive a public page. Renames retain a working old URL.
const actionEndpoint='/api/admin/atualizacoes';
const generalResponse=await call(actionEndpoint,'POST',{
 ...publish,id:undefined,versao:undefined,projeto_publico_id:null,titulo:'Ação geral com foto',fotos_autorizadas:true
},owner);
assert.equal(generalResponse.status,201);
const general=(await data(generalResponse)).item;
assert.equal((await call(general.url)).status,200);
assert.equal((await call(image.capa)).status,200);
const revisedTitle='Edição </script><script>fictícia</script>';
const editedResponse=await call(actionEndpoint,'POST',{...general,titulo:revisedTitle},owner);
assert.equal(editedResponse.status,200);
const edited=(await data(editedResponse)).item;
assert.equal(edited.publicado_em,general.publicado_em);
const redirect=await call(general.url);
assert.equal(redirect.status,301);
assert.equal(redirect.headers.get('Location'),origin+edited.url);
const revisedHTML=await readText(edited.url);
assert.equal(articleData(revisedHTML).headline,revisedTitle);
assert.ok(!revisedHTML.includes(revisedTitle));
const removeGeneral={id:edited.id,versao:edited.versao,confirmacao:edited.id};
assert.equal((await call(deletionEndpoint,'POST',removeGeneral,owner)).status,200);
assert.equal((await call(edited.url)).status,404);
assert.equal((await call(general.url)).status,404);
assert.ok(!(await readText('/sitemap.xml')).includes(edited.url));

// Partnership branding is optional and private until published.
const partnerBase='/api/admin/impacto/parcerias',partnerUpload=partnerBase+'/logo';
const uploadLogo=headers=>worker.fetch(new Request(origin+partnerUpload,{
 method:'POST',headers:{Origin:origin,'Content-Type':'image/png',...headers},body:png
}),env);
assert.equal((await uploadLogo(other)).status,403);
const uploadedLogo=await uploadLogo(owner);
assert.equal(uploadedLogo.status,201);
const {capa:logo}=await data(uploadedLogo);
const partner={id:crypto.randomUUID(),nome:'Parceria fictícia da loja',contribuicao:'Histórico exclusivo da equipe',versao:0,publicada:false,logo};
assert.equal((await call(logo)).status,404);
assert.equal((await call(partnerBase,'POST',{...partner,logo:'/projetos-media/arquivo-nao-enviado.png'},owner)).status,400);
assert.equal((await call(partnerBase,'POST',partner,owner)).status,200);
assert.equal((await call(logo)).status,404);
assert.equal((await call(partnerBase,'POST',{...partner,versao:1,publicada:true},owner)).status,200);
const publicPartners=async ()=>(await data(await call('/api/impacto'))).parcerias;
assert.deepEqual((await publicPartners()).find(item=>item.nome===partner.nome),{nome:partner.nome,logo});
assert.deepEqual(Buffer.from(await (await call(logo)).arrayBuffer()),png);
assert.equal((await call(partnerBase,'POST',{...partner,versao:2,publicada:true,logo:null},owner)).status,200);
assert.equal((await call(logo)).status,404);
assert.deepEqual((await publicPartners()).find(item=>item.nome===partner.nome),{nome:partner.nome,logo:null});
assert.equal((await call(partnerBase,'POST',{...partner,versao:3,publicada:true},owner)).status,200);
const removePartner={id:partner.id,versao:4,confirmacao:partner.id};
assert.equal((await call(partnerBase+'/excluir','POST',removePartner,other)).status,403);
assert.equal((await call(partnerBase+'/excluir','POST',{...removePartner,versao:3},owner)).status,409);
assert.equal((await call(partnerBase+'/excluir','POST',removePartner,owner)).status,200);
assert.equal((await call(logo)).status,404);
assert.ok(!(await publicPartners()).some(item=>item.nome===partner.nome));
assert.equal((await call(partnerBase,'POST',partner,owner)).status,409);
assert.equal(db.prepare("SELECT count(*) AS total FROM auditoria WHERE acao='excluir_parceria_impacto' AND registro_id=?").get(partner.id).total,1);
console.log('PASS: public action pages, indexing and sharing metadata, private drafts, URL redirects, partner logo visibility and versioned removal.');
