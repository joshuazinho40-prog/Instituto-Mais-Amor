// Project news uses the existing action records, so a report is counted once.
const updateDate = () => new Date(Date.now()-10800000).toISOString().slice(0,10);
const updateId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
async function updatePhotos(env,id){return (await env.DB.prepare('SELECT caminho,descricao,legenda,ordem FROM acoes_fotos WHERE acao_id=? ORDER BY ordem,caminho').bind(id).all()).results;}
async function updateRow(env,row){
 const url=updateHref(row),visible=row.publicada&&(!row.projeto_publico_id||row.projeto_publicado);
 return {...row,publicada:!!row.publicada,fotos_autorizadas:!!row.fotos_autorizadas,fotos:await updatePhotos(env,row.id),url:visible?url:null,preview_url:url+'?preview=1'};
}
async function handleProjectUpdates(req,env,path,url){
 if(!path.startsWith('/api/admin/atualizacoes'))return null;
 try{
  if(path==='/api/admin/atualizacoes/foto'&&req.method==='POST')return projectAdminApi(req,env,'/api/admin/projetos-site/capa');
  if(path==='/api/admin/atualizacoes/excluir'){
   if(req.method!=='POST')return json({error:'Método não permitido.'},405);
   const b=JSON.parse(new TextDecoder().decode(await boundedProjectBody(req,2000)));
   if(!b||typeof b.id!=='string'||!updateId.test(b.id)||b.confirmacao!==b.id||!Number.isSafeInteger(b.versao)||b.versao<1)return json({error:'Confirme o relato selecionado para excluir.'},400);
   const old=await env.DB.prepare('SELECT id,data_realizacao FROM acoes WHERE id=?').bind(b.id).first();
   if(!old)return json({error:'Este relato não foi encontrado. Atualize a lista de ações.'},404);
   const auditId=crypto.randomUUID(),now=new Date().toISOString();
   // All removals share the same version guard inside one transaction. A stale
   // editor cannot remove a newer report or its photos, nor leave a false audit.
   const result=await env.DB.batch([
    env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM acoes WHERE id=? AND versao=?)').bind(auditId,req.headers.get('oai-authenticated-user-id'),'excluir_acao',b.id,now,b.id,b.versao),
    env.DB.prepare('DELETE FROM acoes_fotos WHERE acao_id=? AND EXISTS(SELECT 1 FROM auditoria WHERE id=?)').bind(b.id,auditId),
    env.DB.prepare('DELETE FROM acoes WHERE id=? AND versao=? AND EXISTS(SELECT 1 FROM auditoria WHERE id=?)').bind(b.id,b.versao,auditId)
   ]);
   if(!result[2].meta.changes)return json({error:'Este relato foi alterado em outra edição. Feche e reabra o relato antes de excluir.'},409);
   return json({ok:true,id:b.id,periodo:old.data_realizacao.slice(0,7)});
  }
  if(path!=='/api/admin/atualizacoes')return json({error:'Recurso não encontrado.'},404);
  if(req.method==='GET'){
   const id=url.searchParams.get('id');
   if(id){if(!updateId.test(id))return json({error:'Ação não encontrada.'},404);const row=await env.DB.prepare('SELECT a.*,p.titulo AS projeto_titulo,p.publicada AS projeto_publicado FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id WHERE a.id=?').bind(id).first();return row?json({item:await updateRow(env,row)}):json({error:'Ação não encontrada.'},404);}
   const project=url.searchParams.get('projeto')||'',state=url.searchParams.get('situacao')||'',q=(url.searchParams.get('busca')||'').slice(0,150),page=Math.max(1,Math.min(10000,parseInt(url.searchParams.get('pagina'),10)||1));
   if(project&&!PROJECT_ID.test(project)||!['','publicado','rascunho'].includes(state))return json({error:'Filtro inválido.'},400);
   const where=" WHERE (?='' OR a.projeto_publico_id=?) AND (?='' OR a.publicada=?) AND (?='' OR a.titulo LIKE ?)",args=[project,project,state,state==='publicado'?1:0,q,'%'+q+'%'];
   const result=await env.DB.prepare('SELECT a.*,p.titulo AS projeto_titulo,p.publicada AS projeto_publicado FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id'+where+' ORDER BY a.data_realizacao DESC,a.criado_em DESC,a.id DESC LIMIT 20 OFFSET ?').bind(...args,(page-1)*20).all();
   const count=await env.DB.prepare('SELECT count(*) AS total FROM acoes a'+where).bind(...args).first();
   return json({items:await Promise.all(result.results.map(row=>updateRow(env,row))),total:count.total,pagina:page,por_pagina:20});
  }
  if(req.method!=='POST')return json({error:'Método não permitido.'},405);
  const b=JSON.parse(new TextDecoder().decode(await boundedProjectBody(req,50000)));
  const validText=(value,max,min=0)=>typeof value==='string'&&value.length<=max&&value.trim().length>=min;
  if(!validText(b.titulo,150,3)||!validText(b.resumo,500,b.publicada?10:0)||!validText(b.conteudo,10000)||typeof b.publicada!=='boolean'||typeof b.fotos_autorizadas!=='boolean'||!Array.isArray(b.fotos)||b.fotos.length>8)return json({error:'Confira o título, o resumo (mínimo de 10 caracteres para publicar) e o limite de 8 fotos.'},400);
  if(typeof b.data_realizacao!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(b.data_realizacao)||!Number.isFinite(Date.parse(b.data_realizacao))||new Date(b.data_realizacao).toISOString().slice(0,10)!==b.data_realizacao||b.data_realizacao>updateDate())return json({error:'Informe uma data válida, igual ou anterior a hoje.'},400);
  if(b.id!==undefined&&(!updateId.test(b.id)||!Number.isSafeInteger(b.versao)))return json({error:'Reabra a ação para carregar sua versão atual.'},400);
  if(b.projeto_publico_id!==null&&b.projeto_publico_id!==undefined&&typeof b.projeto_publico_id!=='string')return json({error:'Escolha um projeto válido.'},400);
  const project=b.projeto_publico_id||null;
  if(project){if(typeof project!=='string'||!PROJECT_ID.test(project))return json({error:'Escolha um projeto válido.'},400);const p=await env.DB.prepare('SELECT id,publicada FROM projetos_publicos WHERE id=?').bind(project).first();if(!p)return json({error:'O projeto não foi encontrado.'},400);if(b.publicada&&!p.publicada)return json({error:'Publique primeiro o projeto. Você pode guardar esta ação como rascunho.'},409);}
  const seen=new Set();
  for(const photo of b.fotos){
   if(!photo||!PROJECT_MEDIA.test(photo.caminho)||seen.has(photo.caminho)||!validText(photo.descricao,200,b.publicada?3:0)||!validText(photo.legenda,300)||!await env.DB.prepare('SELECT caminho FROM projetos_capas WHERE caminho=?').bind(photo.caminho).first())return json({error:'Confira as fotos e descreva cada imagem para acessibilidade antes de publicar.'},400);
   seen.add(photo.caminho);
  }
  if(b.publicada&&b.fotos.length&&!b.fotos_autorizadas)return json({error:'Confirme a autorização de uso das imagens antes de publicar as fotos.'},400);
  const id=b.id||crypto.randomUUID(),now=new Date().toISOString(),auditId=crypto.randomUUID();
  const auditValues=[auditId,req.headers.get('oai-authenticated-user-id'),b.publicada?'publicar_acao':'salvar_rascunho',id,now];
  const values=[b.titulo.trim(),b.resumo.trim(),b.conteudo.trim(),b.data_realizacao,b.publicada?1:0,project,b.fotos_autorizadas?1:0,now,b.publicada?now:null];
  const statements=[];
  if(b.id){
   if(!await env.DB.prepare('SELECT id FROM acoes WHERE id=?').bind(id).first())return json({error:'Ação não encontrada.'},404);
   statements.push(env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM acoes WHERE id=? AND versao=?)').bind(...auditValues,id,b.versao));
   statements.push(env.DB.prepare('UPDATE acoes SET titulo=?,resumo=?,conteudo=?,data_realizacao=?,publicada=?,projeto_publico_id=?,fotos_autorizadas=?,atualizado_em=?,publicado_em=COALESCE(publicado_em,?),versao=versao+1 WHERE id=? AND versao=?').bind(...values,id,b.versao));
  }else{
   statements.push(env.DB.prepare('INSERT INTO acoes(id,titulo,resumo,conteudo,data_realizacao,publicada,projeto_publico_id,fotos_autorizadas,atualizado_em,publicado_em,criado_em) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,...values,now));
   statements.push(env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(...auditValues));
  }
  // A per-request audit ID guards every gallery mutation in the same transaction.
  // A stale editor cannot remove or replace photos written by another editor.
  statements.push(env.DB.prepare('DELETE FROM acoes_fotos WHERE acao_id=? AND EXISTS(SELECT 1 FROM auditoria WHERE id=?)').bind(id,auditId));
  b.fotos.forEach((photo,order)=>statements.push(env.DB.prepare('INSERT INTO acoes_fotos(acao_id,caminho,descricao,legenda,ordem) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM auditoria WHERE id=?)').bind(id,photo.caminho,photo.descricao.trim(),photo.legenda.trim(),order,auditId)));
  const result=await env.DB.batch(statements);
  if(b.id&&!result[1].meta.changes)return json({error:'Esta ação foi alterada em outra edição. Feche e reabra a ação antes de salvar.'},409);
  const row=await env.DB.prepare('SELECT a.*,p.publicada AS projeto_publicado FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id WHERE a.id=?').bind(id).first();
  const item=await updateRow(env,row);
  return json({ok:true,item,url:item.url||item.preview_url},b.id?200:201);
 }catch(error){if(error instanceof RangeError)return json({error:error.message},413);if(error instanceof SyntaxError)return json({error:'Dados inválidos. Confira o formulário.'},400);throw error;}
}
async function projectUpdatesHtml(env,project,preview,url){
 let page=Math.max(1,Math.min(10000,parseInt(url.searchParams.get('pagina'),10)||1));
 const where='projeto_publico_id=?'+(preview?'':' AND publicada=1'),count=await env.DB.prepare('SELECT count(*) AS total FROM acoes WHERE '+where).bind(project.id).first();
 const selectedId=url.searchParams.get('acao');
 if(selectedId&&updateId.test(selectedId)){const chosen=await env.DB.prepare('SELECT data_realizacao,criado_em,id FROM acoes WHERE '+where+' AND id=?').bind(project.id,selectedId).first();if(chosen){const before=await env.DB.prepare('SELECT count(*) AS total FROM acoes WHERE '+where+' AND (data_realizacao>? OR (data_realizacao=? AND criado_em>?) OR (data_realizacao=? AND criado_em=? AND id>?))').bind(project.id,chosen.data_realizacao,chosen.data_realizacao,chosen.criado_em,chosen.data_realizacao,chosen.criado_em,chosen.id).first();page=Math.floor(before.total/10)+1;}}
 const rows=(await env.DB.prepare('SELECT id,titulo,resumo,conteudo,data_realizacao,publicada,fotos_autorizadas FROM acoes WHERE '+where+' ORDER BY data_realizacao DESC,criado_em DESC,id DESC LIMIT 10 OFFSET ?').bind(project.id,(page-1)*10).all()).results;
 const E=projectEscape;
 const articles=await Promise.all(rows.map(async row=>{
  const photos=preview||row.fotos_autorizadas?await updatePhotos(env,row.id):[];
  return '<article class="project-update" id="acao-'+row.id+'"><div class="project-update-heading"><time datetime="'+row.data_realizacao+'">'+row.data_realizacao.split('-').reverse().join('/')+'</time>'+(preview?'<span class="status">'+(row.publicada?'Publicada':'Rascunho · somente na prévia')+'</span>':'')+'<h3><a href="'+updateHref(row)+(preview?'?preview=1':'')+'">'+E(row.titulo)+'</a></h3></div>'+projectParagraphs(row.resumo)+projectParagraphs(row.conteudo)+updateGallery(photos)+'</article>';
 }));
 const pages=Math.ceil(count.total/10),href=number=>projectHref(project.id)+'?pagina='+number+(preview?'&preview=1':'')+'#acoes-do-projeto';
 const pagination=pages>1?'<nav class="project-updates-pages" aria-label="Páginas de ações do projeto">'+(page>1?'<a class="button light" href="'+href(page-1)+'">Ações mais recentes</a>':'')+'<span>Página '+page+' de '+pages+'</span>'+(page<pages?'<a class="button light" href="'+href(page+1)+'">Ações anteriores</a>':'')+'</nav>':'';
 return '<section class="section project-updates-section" id="acoes-do-projeto" aria-labelledby="project-updates-title"><div class="wrap"><div class="eyebrow">O PROJETO EM AÇÃO</div><h2 id="project-updates-title">Ações e novidades</h2><p>Registros das atividades e dos caminhos que estamos construindo juntos.</p><div class="project-updates-list">'+(articles.join('')||'<p class="empty">As próximas ações deste projeto serão compartilhadas aqui.</p>')+'</div>'+pagination+'</div></section>';
}

const publicUpdateFrom = ' FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id';
const publicUpdateVisible = 'a.publicada=1 AND (a.projeto_publico_id IS NULL OR p.publicada=1)';
const updatesIndex = '/acoes.html';

function updateHref(row){
 const slug=row.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72).replace(/-$/,'');
 return '/acao-'+(slug||'relato')+'-'+row.id+'.html';
}

function updateSummary(row){
 const summary=(row.resumo.trim()||row.conteudo.trim()||row.titulo).replace(/\s+/g,' ');
 return summary.length<=160?summary:summary.slice(0,157).replace(/\s+\S*$/,'')+'…';
}

function updateGallery(photos,featured=false){
 if(!photos.length)return '';
 const E=projectEscape;
 const figures=photos.map((photo,index)=>{
  const loading=featured&&index===0?'fetchpriority="high"':'loading="lazy"';
  return '<figure><a href="'+E(photo.caminho)+'" target="_blank" rel="noopener" aria-label="Ampliar foto: '+E(photo.descricao)+'">'
   +'<img src="'+E(photo.caminho)+'" alt="'+E(photo.descricao)+'" '+loading+' width="1200" height="800"></a>'
   +(photo.legenda?'<figcaption>'+E(photo.legenda)+'</figcaption>':'')+'</figure>';
 });
 return '<div class="project-update-gallery'+(featured?' public-update-gallery':'')+'">'+figures.join('')+'</div>';
}

function updatePageTemplate({title,description,canonical,content,article,photos=[],preview=false}){
 const E=projectEscape,fullTitle=title+' | Instituto Mais Amor';
 const meta=(attr,key,value)=>'<meta '+attr+'="'+key+'" content="'+E(value)+'">';
 let extra=canonical?'<link rel="canonical" href="'+E(canonical)+'">'+meta('property','og:url',canonical):'';
 if(article&&!preview){
  const origin=new URL(canonical).origin;
  const publisher={'@type':'Organization',name:'Instituto Mais Amor',url:origin+'/'};
  const images=photos.map(photo=>new URL(photo.caminho,origin).href);
  const markup={
   '@context':'https://schema.org','@type':'Article',headline:article.titulo,description,
   mainEntityOfPage:{'@type':'WebPage','@id':canonical},url:canonical,inLanguage:'pt-BR',
   datePublished:article.publicado_em||article.criado_em,dateModified:article.atualizado_em,
   author:publisher,publisher
  };
  if(images.length){
   markup.image=images;
   extra+=meta('property','og:image',images[0])+meta('property','og:image:alt',photos[0].descricao);
  }
  extra+=meta('name','twitter:card',images.length?'summary_large_image':'summary')
   +meta('name','robots','max-image-preview:large')
   +'<script type="application/ld+json">'+JSON.stringify(markup).replace(/</g,'\\u003c')+'</script>';
 }
 return projectAssetText('/projeto-1.html')
  .replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+E(fullTitle)+'</title>')
  .replace(/<meta name="description" content="[^"]*">/,()=>meta('name','description',description))
  .replace(/<meta property="og:title" content="[^"]*">/,()=>meta('property','og:title',fullTitle))
  .replace(/<meta property="og:description" content="[^"]*">/,()=>meta('property','og:description',description))
  .replace(/<meta property="og:type" content="[^"]*">/,()=>meta('property','og:type',article?'article':'website'))
  .replace('</head>',()=>extra+'</head>')
  .replace(' href="projetos.html" aria-current="page"',' href="projetos.html"')
  .replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="conteudo" tabindex="-1">'+content+'</main>');
}

function updateDateMarkup(value){
 return '<time datetime="'+projectEscape(value)+'">'+projectEscape(value.split('-').reverse().join('/'))+'</time>';
}

async function publicUpdateSitemap(env,origin){
 const rows=(await env.DB.prepare('SELECT a.id,a.titulo,a.atualizado_em'+publicUpdateFrom+' WHERE '+publicUpdateVisible+' ORDER BY a.id').all()).results;
 const location=path=>'<loc>'+projectEscape(origin+path)+'</loc>';
 return '<url>'+location(updatesIndex)+'</url>'+rows.filter(row=>updateId.test(row.id))
  .map(row=>'<url>'+location(updateHref(row))+'<lastmod>'+row.atualizado_em.slice(0,10)+'</lastmod></url>').join('');
}

async function publicUpdatesPage(req,env,url){
 const path=url.pathname,detail=/^\/acao-[a-z0-9-]+-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.html$/.exec(path);
 if(!detail&&path!==updatesIndex)return null;
 const E=projectEscape;
 const missing=()=>projectHtml(req,updatePageTemplate({
  title:'Ação não disponível',description:'Veja as ações publicadas pelo Instituto Mais Amor.',
  content:'<section class="section"><div class="wrap"><h1>Ação não disponível</h1><p>Veja os relatos publicados pelo Instituto.</p><a class="button" href="'+updatesIndex+'">Ver ações e novidades</a></div></section>'
 }),404);
 if(detail){
  const preview=url.searchParams.get('preview')==='1'&&admin(req);
  const row=await env.DB.prepare('SELECT a.*,p.titulo AS projeto_titulo'+publicUpdateFrom+' WHERE a.id=?'+(preview?'':' AND '+publicUpdateVisible)).bind(detail[1]).first();
  if(!row)return missing();
  const canonical=url.origin+updateHref(row);
  if(path!==updateHref(row))return Response.redirect(canonical+(preview?'?preview=1':''),301);
  const photos=preview||row.fotos_autorizadas?await updatePhotos(env,row.id):[];
  const related=row.projeto_titulo?'<a href="'+projectHref(row.projeto_publico_id)+(preview?'?preview=1':'')+'">'+E(row.projeto_titulo)+'</a>':'Instituto Mais Amor';
  const content=(preview?'<div class="project-preview-banner" role="status">Prévia administrativa</div>':'')
   +'<article><div class="page-intro"><div class="wrap"><nav class="breadcrumb" aria-label="Você está aqui">'
   +'<a href="/">Início</a> / <a href="'+updatesIndex+'">Ações e novidades</a></nav><h1>'+E(row.titulo)+'</h1>'
   +'<p>'+E(row.resumo)+'</p><p class="public-update-byline">'+related+' <span aria-hidden="true">·</span> Ação realizada em '
   +updateDateMarkup(row.data_realizacao)+'</p></div></div>'
   +'<section class="section"><div class="wrap public-update-body">'+projectParagraphs(row.conteudo)
   +updateGallery(photos,true)+'<div class="actions"><a class="button light" href="'+updatesIndex+'">Ver outras ações</a></div></div></section></article>';
  return projectHtml(req,updatePageTemplate({title:row.titulo,description:updateSummary(row),canonical:preview?null:canonical,content,article:row,photos,preview}),200,preview);
 }
 const rawPage=url.searchParams.get('pagina');
 if(rawPage!==null&&!/^[1-9][0-9]{0,5}$/.test(rawPage))return missing();
 const page=Number(rawPage||1),limit=12,href=number=>updatesIndex+(number>1?'?pagina='+number:'');
 if(rawPage==='1')return Response.redirect(url.origin+href(1),301);
 const rows=(await env.DB.prepare('SELECT a.id,a.titulo,a.resumo,a.conteudo,a.data_realizacao,p.titulo AS projeto_titulo'+publicUpdateFrom+' WHERE '+publicUpdateVisible+' ORDER BY a.data_realizacao DESC,a.criado_em DESC,a.id DESC LIMIT ? OFFSET ?').bind(limit+1,(page-1)*limit).all()).results;
 if(page>1&&!rows.length)return missing();
 const title='Ações e novidades',description='Acompanhe as atividades, entregas e iniciativas realizadas pelo Instituto Mais Amor.';
 const cards=rows.slice(0,limit).map(row=>'<article class="project-update"><div class="project-update-heading">'+updateDateMarkup(row.data_realizacao)
  +'<h2><a href="'+updateHref(row)+'">'+E(row.titulo)+'</a></h2></div><p>'+E(updateSummary(row))+'</p>'
  +(row.projeto_titulo?'<p class="public-update-byline">'+E(row.projeto_titulo)+'</p>':'')+'</article>').join('');
 const pagination=page>1||rows.length>limit?'<nav class="project-updates-pages" aria-label="Páginas de ações">'
  +(page>1?'<a class="button light" href="'+href(page-1)+'">Ações mais recentes</a>':'')
  +'<span>Página '+page+'</span>'+(rows.length>limit?'<a class="button light" href="'+href(page+1)+'">Ações anteriores</a>':'')+'</nav>':'';
 const content='<div class="page-intro"><div class="wrap"><nav class="breadcrumb" aria-label="Você está aqui"><a href="/">Início</a></nav><h1>'+title
  +'</h1><p>'+description+'</p></div></div><section class="section"><div class="wrap public-update-body">'
  +'<div class="project-updates-list">'+(cards||'<p class="empty">Os próximos relatos serão publicados aqui.</p>')+'</div>'+pagination+'</div></section>';
 return projectHtml(req,updatePageTemplate({title:title+(page>1?' · Página '+page:''),description,canonical:url.origin+href(page),content}));
}
