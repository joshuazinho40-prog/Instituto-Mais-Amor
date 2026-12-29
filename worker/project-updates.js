// Project news uses the existing action records, so a report is counted once.
const updateDate = () => new Date(Date.now()-10800000).toISOString().slice(0,10);
const updateId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const UPDATE_TYPES={relato:'Relato',aula:'Aula'};
// Vídeo das aulas: só YouTube ou Vimeo. Guarda o endereço normalizado e monta o player sem cookies.
function updateVideo(raw){
 const value=String(raw||'').trim();if(!value)return {url:''};
 let u;try{u=new URL(value);}catch{return {error:'Cole o link completo do vídeo, começando com https://.'};}
 if(u.protocol!=='https:'||u.username||u.password)return {error:'O link do vídeo precisa começar com https://.'};
 const host=u.hostname.toLowerCase().replace(/^(?:www\.|m\.)/,'');
 if(['youtube.com','youtu.be','youtube-nocookie.com'].includes(host)){
  const id=host==='youtu.be'?u.pathname.slice(1).split('/')[0]:u.pathname==='/watch'?u.searchParams.get('v'):(/^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)||[])[1];
  if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return {error:'Não encontramos o vídeo neste link do YouTube. Copie o link pelo botão Compartilhar do vídeo.'};
  return {url:'https://www.youtube.com/watch?v='+id,provider:'YouTube',embed:'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&autoplay=1',thumb:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'};
 }
 if(host==='vimeo.com'||host==='player.vimeo.com'){
  const m=/^\/(?:video\/)?(\d{5,12})(?:\/([a-f0-9]{6,20}))?\/?$/.exec(u.pathname);if(!m)return {error:'Não encontramos o vídeo neste link do Vimeo.'};
  const hash=m[2]||(/^[a-f0-9]{6,20}$/.test(u.searchParams.get('h')||'')?u.searchParams.get('h'):'');
  return {url:'https://vimeo.com/'+m[1]+(hash?'/'+hash:''),provider:'Vimeo',embed:'https://player.vimeo.com/video/'+m[1]+'?dnt=1&autoplay=1'+(hash?'&h='+hash:''),thumb:''};
 }
 return {error:'Use um link do YouTube ou do Vimeo.'};
}
function updateMaterials(raw){
 if(raw===undefined||raw===null)return [];
 if(!Array.isArray(raw)||raw.length>8)return null;
 const list=[];
 for(const item of raw){
  if(!item||typeof item.titulo!=='string'||typeof item.url!=='string'||item.titulo.trim().length<2||item.titulo.length>120||item.url.length>500)return null;
  let u;try{u=new URL(item.url.trim());}catch{return null;}
  if(u.protocol!=='https:'||u.username||u.password)return null;
  list.push({titulo:item.titulo.trim(),url:u.href});
 }
 return list;
}
const updateMaterialList=value=>{try{const list=JSON.parse(value||'[]');return Array.isArray(list)?list:[];}catch{return [];}};
async function updatePhotos(env,id){return (await env.DB.prepare('SELECT caminho,descricao,legenda,ordem FROM acoes_fotos WHERE acao_id=? ORDER BY ordem,caminho').bind(id).all()).results;}
async function updateRow(env,row){
 const url=updateHref(row),visible=row.publicada&&(!row.projeto_publico_id||row.projeto_publicado);
 return {...row,tipo:row.tipo||'relato',video_url:row.video_url||'',ministrante:row.ministrante||'',duracao_minutos:row.duracao_minutos??null,materiais:updateMaterialList(row.materiais),publicada:!!row.publicada,fotos_autorizadas:!!row.fotos_autorizadas,fotos:await updatePhotos(env,row.id),url:visible?url:null,preview_url:url+'?preview=1'};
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
   // The versioned delete owns the gallery cascade. Only a successful
   // delete can create an audit entry, and both operations commit together.
   const result=await env.DB.batch([
    env.DB.prepare('DELETE FROM acoes WHERE id=? AND versao=?').bind(b.id,b.versao),
    env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE changes()=1').bind(auditId,req.headers.get('oai-authenticated-user-id'),'excluir_acao',b.id,now)
   ]);
   if(!result[0].meta.changes)return json({error:'Este post foi alterado em outra edição. Reabra o post antes de excluir.'},409);
   return json({ok:true,id:b.id,periodo:old.data_realizacao.slice(0,7)});
  }
  if(path!=='/api/admin/atualizacoes')return json({error:'Recurso não encontrado.'},404);
  if(req.method==='GET'){
   const id=url.searchParams.get('id');
   if(id){if(!updateId.test(id))return json({error:'Ação não encontrada.'},404);const row=await env.DB.prepare('SELECT a.*,p.titulo AS projeto_titulo,p.publicada AS projeto_publicado FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id WHERE a.id=?').bind(id).first();return row?json({item:await updateRow(env,row)}):json({error:'Ação não encontrada.'},404);}
   const tipo=url.searchParams.get('tipo')||'',project=url.searchParams.get('projeto')||'',state=url.searchParams.get('situacao')||'',q=(url.searchParams.get('busca')||'').slice(0,150),page=Math.max(1,Math.min(10000,parseInt(url.searchParams.get('pagina'),10)||1));
   if(project&&!PROJECT_ID.test(project)||!['','publicado','rascunho'].includes(state)||(tipo&&!Object.hasOwn(UPDATE_TYPES,tipo)))return json({error:'Filtro inválido.'},400);
   const where=" WHERE (?='' OR a.projeto_publico_id=?) AND (?='' OR a.publicada=?) AND (?='' OR a.titulo LIKE ?) AND (?='' OR a.tipo=?)",args=[project,project,state,state==='publicado'?1:0,q,'%'+q+'%',tipo,tipo];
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
  const tipo=b.tipo===undefined?'relato':b.tipo;
  if(!Object.hasOwn(UPDATE_TYPES,tipo))return json({error:'Escolha se a postagem é um relato ou uma aula.'},400);
  const video=updateVideo(tipo==='aula'?b.video_url:'');if(video.error)return json({error:video.error},400);
  if(b.ministrante!==undefined&&!validText(b.ministrante,120))return json({error:'O nome de quem ministra pode ter até 120 caracteres.'},400);
  const duration=b.duracao_minutos===undefined||b.duracao_minutos===null||b.duracao_minutos===''?null:b.duracao_minutos;
  if(duration!==null&&(!Number.isSafeInteger(duration)||duration<1||duration>600))return json({error:'Informe a duração da aula em minutos, entre 1 e 600.'},400);
  const materials=updateMaterials(tipo==='aula'?b.materiais:[]);if(!materials)return json({error:'Confira os materiais: até 8, cada um com nome e link começando com https://.'},400);
  if(b.publicada&&tipo==='aula'&&!video.url)return json({error:'Para publicar uma aula, cole o link do vídeo no YouTube ou no Vimeo. Se a aula foi presencial, publique como relato.'},400);
  const id=b.id||crypto.randomUUID(),now=new Date().toISOString(),auditId=crypto.randomUUID();
  const auditValues=[auditId,req.headers.get('oai-authenticated-user-id'),b.publicada?'publicar_acao':'salvar_rascunho',id,now];
  const lesson=tipo==='aula';
  const values=[b.titulo.trim(),b.resumo.trim(),b.conteudo.trim(),b.data_realizacao,b.publicada?1:0,project,b.fotos_autorizadas?1:0,tipo,video.url,lesson?String(b.ministrante||'').trim():'',lesson?duration:null,JSON.stringify(materials),now,b.publicada?now:null];
  const statements=[];
  if(b.id){
   if(!await env.DB.prepare('SELECT id FROM acoes WHERE id=?').bind(id).first())return json({error:'Ação não encontrada.'},404);
   statements.push(env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM acoes WHERE id=? AND versao=?)').bind(...auditValues,id,b.versao));
   statements.push(env.DB.prepare('UPDATE acoes SET titulo=?,resumo=?,conteudo=?,data_realizacao=?,publicada=?,projeto_publico_id=?,fotos_autorizadas=?,tipo=?,video_url=?,ministrante=?,duracao_minutos=?,materiais=?,atualizado_em=?,publicado_em=COALESCE(publicado_em,?),versao=versao+1 WHERE id=? AND versao=?').bind(...values,id,b.versao));
  }else{
   statements.push(env.DB.prepare('INSERT INTO acoes(id,titulo,resumo,conteudo,data_realizacao,publicada,projeto_publico_id,fotos_autorizadas,tipo,video_url,ministrante,duracao_minutos,materiais,atualizado_em,publicado_em,criado_em) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,...values,now));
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
// ---------- Páginas públicas das postagens (relatos e aulas) ----------
const updatesPerPage = 9;
const UPDATE_ICON = {
 play:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10.2-6.4c.6-.4.6-1.3 0-1.7L9.6 4.7C8.9 4.3 8 4.8 8 5.6z" fill="currentColor"/></svg>',
 calendar:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 clock:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 person:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="3.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 20c.9-3.8 3.9-5.8 7.5-5.8s6.6 2 7.5 5.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 file:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 external:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 5h5v5M19 5l-8 8M17 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 arrow:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 back:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 link:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 whatsapp:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8.6c.2-.4.5-.4.7-.4h.5c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3 0 .5.4.7 1.4 1.8 2.6 2.3.2.1.4.1.5 0l.6-.7c.2-.2.4-.2.6-.1l1.6.7c.3.1.3.3.3.5 0 .7-.6 1.6-1.6 1.7-.9.1-2.6-.3-4.5-2.1-1.8-1.7-2.4-3.4-2.4-4.3 0-.6.3-1.1.5-1.3z" fill="currentColor"/></svg>',
 photos:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="5" width="17" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="M5 17l4.5-4.5 3 3 2.5-2.5 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
};
const UPDATE_MONTHS=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function updateLongDate(value){const [y,m,d]=String(value).split('-').map(Number);return d+' de '+UPDATE_MONTHS[m-1]+' de '+y;}
function updateDateMarkup(value){
 return '<time datetime="'+projectEscape(value)+'">'+projectEscape(updateLongDate(value))+'</time>';
}
function updateDuration(minutes){if(!minutes)return '';const h=Math.floor(minutes/60),m=minutes%60;return h?(h+' h'+(m?' '+m+' min':'')):m+' min';}
function updateHref(row){
 const slug=row.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72).replace(/-$/,'');
 return '/acao-'+(slug||'relato')+'-'+row.id+'.html';
}
function updateSummary(row){
 const summary=(row.resumo.trim()||row.conteudo.trim()||row.titulo).replace(/\*\*/g,'').replace(/\s+/g,' ');
 return summary.length<=160?summary:summary.slice(0,157).replace(/\s+\S*$/,'')+'…';
}
// Corpo do relato/aula na página pública: parágrafos como os das páginas de
// projeto, com três reforços de leitura — **negrito** simples (a mesma regra
// das aulas do Educa), linha-título toda em CAIXA ALTA em negrito e abertura
// em caixa alta terminada em "." ou ":" (ex.: "IMPORTANTE: AINDA NÃO É LEI.")
// também em negrito. O escape vem sempre primeiro: HTML digitado no painel
// nunca é interpretado; só estas regras geram <strong>.
const updateInline = v => projectEscape(v).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');
function updateCapsLead(line){
 const plain=line.trim();
 if(plain.length>=3&&plain.length<=120&&/\p{L}/u.test(plain)&&!/\p{Ll}/u.test(plain))return 'full';
 const lead=/^([\p{Lu}0-9][\p{Lu}0-9 .ºª:;()\/'’-]{10,118}[.:])\s+/u.exec(line);
 if(lead&&(lead[1].match(/\p{Lu}{2,}/gu)||[]).length>=3)return lead[1].length;
 return null;
}
const updateParagraphs = value => String(value||'').split(/\n\s*\n/).filter(v=>v.trim()).map(v=>'<p>'+v.split('\n').map(line=>{
 const caps=updateCapsLead(line);
 if(caps==='full')return '<strong>'+updateInline(line)+'</strong>';
 if(caps)return '<strong>'+updateInline(line.slice(0,caps))+'</strong>'+updateInline(line.slice(caps));
 return updateInline(line);
}).join('<br>')+'</p>').join('');
// Capa do card: primeira foto autorizada, depois a miniatura do vídeo da aula.
function updateCover(row,preview){
 if(row.foto_capa&&(preview||row.fotos_autorizadas))return {src:row.foto_capa,alt:row.foto_capa_descricao||''};
 const video=row.tipo==='aula'?updateVideo(row.video_url):{};
 if(video.thumb)return {src:video.thumb,alt:''};
 return null;
}
function updateCard(row,{preview=false,showProject=false,heading='h3',newsCover=null}={}){
 // Mais Amor News: notícia com rótulo próprio, "Publicado em" e capa do News quando não tem foto.
 const E=projectEscape,tipo=row.tipo==='aula'?'aula':'relato',href=updateHref(row)+(preview?'?preview=1':''),isNews=String(row.projeto_publico_id||'')===NEWS_PROJECT_ID&&tipo==='relato',cover=updateCover(row,preview)||(isNews&&newsCover?{src:newsCover,alt:''}:null);
 const media='<div class="pst-card-media'+(cover?'':' is-empty')+'">'
  +(cover?'<img src="'+E(cover.src)+'" alt="" loading="lazy" decoding="async" width="640" height="400">':'<span class="pst-card-mark">'+(tipo==='aula'?UPDATE_ICON.play:UPDATE_ICON.photos)+'</span>')
  +(tipo==='aula'&&cover?'<span class="pst-card-play">'+UPDATE_ICON.play+'</span>':'')+'</div>';
 const meta='<p class="pst-meta"><span class="pst-type" data-tipo="'+tipo+'">'+(isNews?'Notícia':UPDATE_TYPES[tipo])+'</span>'+(isNews?'<span>Publicado em '+updateDateMarkup(row.data_realizacao)+'</span>':updateDateMarkup(row.data_realizacao))
  +(preview?'<span class="status">'+(row.publicada?'Publicada':'Rascunho · somente na prévia')+'</span>':'')+'</p>';
 return '<article class="pst-card project-update" id="acao-'+row.id+'" data-tipo="'+tipo+'">'+media+'<div class="pst-card-body">'+meta
  +'<'+heading+'><a href="'+href+'">'+E(row.titulo)+'</a></'+heading+'>'
  +'<p class="pst-card-text">'+E(updateSummary(row))+'</p>'
  +(showProject&&row.projeto_titulo?'<p class="pst-card-project">'+E(row.projeto_titulo)+'</p>':'')
  +'<span class="pst-card-cta" aria-hidden="true">'+(tipo==='aula'?'Assistir à aula':isNews?'Ler a notícia':'Ler o relato')+UPDATE_ICON.arrow+'</span></div></article>';
}
const updateCardSelect='SELECT a.id,a.titulo,a.resumo,a.conteudo,a.data_realizacao,a.criado_em,a.publicada,a.fotos_autorizadas,a.tipo,a.video_url,a.projeto_publico_id,'
 +'(SELECT f.caminho FROM acoes_fotos f WHERE f.acao_id=a.id ORDER BY f.ordem,f.caminho LIMIT 1) AS foto_capa,'
 +'(SELECT f.descricao FROM acoes_fotos f WHERE f.acao_id=a.id ORDER BY f.ordem,f.caminho LIMIT 1) AS foto_capa_descricao';
function updatePager({page,pages,href,label}){
 if(pages<=1&&page<=1)return '';
 return '<div role="navigation" class="pst-pages project-updates-pages" aria-label="'+label+'">'
  +(page>1?'<a class="pst-page-link" href="'+href(page-1)+'">'+UPDATE_ICON.back+'<span>Postagens mais recentes</span></a>':'<span></span>')
  +'<span class="pst-page-count">Página '+page+(pages?' de '+pages:'')+'</span>'
  +(page<pages?'<a class="pst-page-link" href="'+href(page+1)+'"><span>Postagens anteriores</span>'+UPDATE_ICON.arrow+'</a>':'<span></span>')+'</div>';
}

async function projectUpdatesHtml(env,project,preview,url){
 const tipoParam=url.searchParams.get('tipo'),tipo=Object.hasOwn(UPDATE_TYPES,tipoParam||'')?tipoParam:'';
 const base='a.projeto_publico_id=?'+(preview?'':' AND a.publicada=1');
 const counts=(await env.DB.prepare('SELECT a.tipo,count(*) AS total FROM acoes a WHERE '+base+' GROUP BY a.tipo').bind(project.id).all()).results;
 const countOf=t=>Number(counts.find(c=>c.tipo===t)?.total||0),all=countOf('relato')+countOf('aula');
 const where=base+(tipo?' AND a.tipo=?':''),args=tipo?[project.id,tipo]:[project.id];
 const total=tipo?countOf(tipo):all;
 let page=Math.max(1,Math.min(10000,parseInt(url.searchParams.get('pagina'),10)||1));
 const selectedId=url.searchParams.get('acao');
 if(selectedId&&updateId.test(selectedId)){const chosen=await env.DB.prepare('SELECT a.data_realizacao,a.criado_em,a.id FROM acoes a WHERE '+where+' AND a.id=?').bind(...args,selectedId).first();if(chosen){const before=await env.DB.prepare('SELECT count(*) AS total FROM acoes a WHERE '+where+' AND (a.data_realizacao>? OR (a.data_realizacao=? AND a.criado_em>?) OR (a.data_realizacao=? AND a.criado_em=? AND a.id>?))').bind(...args,chosen.data_realizacao,chosen.data_realizacao,chosen.criado_em,chosen.data_realizacao,chosen.criado_em,chosen.id).first();page=Math.floor(before.total/updatesPerPage)+1;}}
 const rows=(await env.DB.prepare(updateCardSelect+' FROM acoes a WHERE '+where+' ORDER BY a.data_realizacao DESC,a.criado_em DESC,a.id DESC LIMIT ? OFFSET ?').bind(...args,updatesPerPage,(page-1)*updatesPerPage).all()).results;
 const pages=Math.ceil(total/updatesPerPage);
 const query=(extra)=>{const q=new URLSearchParams();if(tipo)q.set('tipo',tipo);for(const [k,v] of Object.entries(extra))if(v)q.set(k,v);if(preview)q.set('preview','1');const s=q.toString();return projectHref(project.id)+(s?'?'+s:'')+'#acoes-do-projeto';};
 const tabs=countOf('aula')&&countOf('relato')?'<div role="navigation" class="pst-filter" aria-label="Filtrar postagens do projeto">'
  +[['','Tudo',all],['relato','Relatos',countOf('relato')],['aula','Aulas',countOf('aula')]].map(([value,label,n])=>{
   const q=new URLSearchParams();if(value)q.set('tipo',value);if(preview)q.set('preview','1');const s=q.toString();
   return '<a href="'+projectHref(project.id)+(s?'?'+s:'')+'#acoes-do-projeto"'+(value===tipo?' aria-current="page"':'')+'>'+label+' <span>'+n+'</span></a>';
  }).join('')+'</div>':'';
 const lessons=countOf('aula');
 const intro=lessons&&!countOf('relato')?'Aulas e conteúdos publicados pelo projeto. Assista quando e onde quiser.'
  :lessons?'Relatos das atividades e aulas publicadas pelo projeto, das mais recentes para as mais antigas.'
  :'Relatos das atividades e dos caminhos que estamos construindo juntos.';
 const cards=rows.map(row=>updateCard(row,{preview})).join('');
 return '<section class="section pst-section project-updates-section" id="acoes-do-projeto" aria-labelledby="project-updates-title"><div class="wrap">'
  +'<div class="pst-section-head"><div><h2 id="project-updates-title">Acompanhe o projeto</h2><p>'+intro+'</p></div>'+tabs+'</div>'
  +(cards?'<div class="pst-grid project-updates-list">'+cards+'</div>':'<div class="pst-empty"><span class="pst-empty-mark">'+UPDATE_ICON.photos+'</span><p><strong>As primeiras postagens deste projeto vão aparecer aqui.</strong></p><p>Relatos com fotos e aulas em vídeo são publicados pela equipe do Instituto.</p></div>')
  +updatePager({page,pages,href:number=>query({pagina:number>1?String(number):''}),label:'Páginas de postagens do projeto'})+'</div></section>';
}

const publicUpdateFrom = ' FROM acoes a LEFT JOIN projetos_publicos p ON p.id=a.projeto_publico_id';
const publicUpdateVisible = 'a.publicada=1 AND (a.projeto_publico_id IS NULL OR p.publicada=1)';
const updatesIndex = '/acoes.html', newsIndex = '/noticias.html';
// Ações e novidades não mostra as notícias: elas ficam em /noticias.html.
const notNews = " AND (a.projeto_publico_id IS NULL OR a.projeto_publico_id<>'"+NEWS_PROJECT_ID+"')";

function updateGallery(photos,title){
 if(!photos.length)return '';
 const E=projectEscape;
 const figures=photos.map((photo,index)=>'<figure class="pst-photo'+(index===0&&photos.length>2&&photos.length%2?' is-wide':'')+'">'
  +'<a href="'+E(photo.caminho)+'" data-pst-photo="'+index+'" aria-label="Ampliar foto '+(index+1)+' de '+photos.length+': '+E(photo.descricao)+'">'
  +'<img src="'+E(photo.caminho)+'" alt="'+E(photo.descricao)+'" '+(index===0?'fetchpriority="high"':'loading="lazy"')+' decoding="async" width="1200" height="800"></a>'
  +(photo.legenda?'<figcaption>'+E(photo.legenda)+'</figcaption>':'')+'</figure>');
 return '<section class="pst-gallery" aria-labelledby="pst-gallery-title"><h2 id="pst-gallery-title">Fotos <span>'+photos.length+'</span></h2>'
  +'<div class="pst-gallery-grid project-update-gallery public-update-gallery" data-pst-gallery data-title="'+E(title)+'">'+figures.join('')+'</div></section>';
}

function updatePageTemplate({title,description,canonical,content,article,photos=[],preview=false,extraHead=''}){
 const E=projectEscape,fullTitle=title+' | Instituto Mais Amor';
 const meta=(attr,key,value)=>'<meta '+attr+'="'+key+'" content="'+E(value)+'">';
 let extra=canonical?'<link rel="canonical" href="'+E(canonical)+'">'+meta('property','og:url',canonical):'';
 if(article&&!preview){
  const origin=new URL(canonical).origin;
  const publisher={'@type':'Organization',name:'Instituto Mais Amor',url:origin+'/'};
  const images=photos.map(photo=>new URL(photo.caminho,origin).href);
  const video=article.tipo==='aula'?updateVideo(article.video_url):{};
  const markup={
   '@context':'https://schema.org','@type':'Article',headline:article.titulo,description,
   mainEntityOfPage:{'@type':'WebPage','@id':canonical},url:canonical,inLanguage:'pt-BR',
   datePublished:article.publicado_em||article.criado_em,dateModified:article.atualizado_em,
   author:publisher,publisher
  };
  if(!images.length&&video.thumb)images.push(video.thumb);
  if(images.length){
   markup.image=images;
   extra+=meta('property','og:image',images[0])+meta('property','og:image:alt',photos[0]?.descricao||article.titulo);
  }
  if(video.url)markup.video={'@type':'VideoObject',name:article.titulo,description,embedUrl:video.embed.replace(/[?&]autoplay=1/,''),url:video.url,uploadDate:article.publicado_em||article.criado_em,...(video.thumb?{thumbnailUrl:video.thumb}:{})};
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
  .replace('</head>',()=>extra+'<link rel="stylesheet" href="/postagens.css">'+extraHead+'</head>')
  .replace(' href="projetos.html" aria-current="page"',' href="projetos.html"')
  .replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="conteudo" tabindex="-1">'+content+'</main>');
}

async function publicUpdateSitemap(env,origin){
 const rows=(await env.DB.prepare('SELECT a.id,a.titulo,a.atualizado_em'+publicUpdateFrom+' WHERE '+publicUpdateVisible+' ORDER BY a.id').all()).results;
 const location=path=>'<loc>'+projectEscape(origin+path)+'</loc>';
 return '<url>'+location(updatesIndex)+'</url><url>'+location(newsIndex)+'</url>'+rows.filter(row=>updateId.test(row.id))
  .map(row=>'<url>'+location(updateHref(row))+'<lastmod>'+row.atualizado_em.slice(0,10)+'</lastmod></url>').join('');
}

function updateVideoPlayer(row,photos){
 const video=updateVideo(row.video_url);if(!video.url)return '';
 const E=projectEscape,poster=video.thumb||photos[0]?.caminho||'';
 return '<figure class="pst-video">'
  +'<div class="pst-video-frame" data-pst-video="'+E(video.embed)+'" data-title="'+E(row.titulo)+'">'
  +(poster?'<img src="'+E(poster)+'" alt="" decoding="async" width="1280" height="720">':'')
  +'<a class="pst-video-play" href="'+E(video.url)+'" target="_blank" rel="noopener"><span class="pst-video-button">'+UPDATE_ICON.play+'</span><span class="pst-video-label">Assistir à aula</span></a></div>'
  +'<figcaption>Vídeo no '+video.provider+'. <a href="'+E(video.url)+'" target="_blank" rel="noopener">Abrir no '+video.provider+UPDATE_ICON.external+'</a></figcaption></figure>';
}

function updateMaterialsHtml(list){
 if(!list.length)return '';
 const E=projectEscape;
 return '<section class="pst-materials" aria-labelledby="pst-materials-title"><h2 id="pst-materials-title">Material de apoio</h2><ul>'
  +list.map(item=>{let host='';try{host=new URL(item.url).hostname.replace(/^www\./,'');}catch{}
   return '<li><a href="'+E(item.url)+'" target="_blank" rel="noopener">'+UPDATE_ICON.file+'<span><strong>'+E(item.titulo)+'</strong><small>'+E(host)+'</small></span>'+UPDATE_ICON.external+'</a></li>';}).join('')
  +'</ul></section>';
}

async function updateNeighbors(env,row){
 const scope=row.projeto_publico_id?'a.projeto_publico_id=?':'a.projeto_publico_id IS NULL',args=row.projeto_publico_id?[row.projeto_publico_id]:[];
 const pick=async(cmp,order)=>env.DB.prepare('SELECT a.id,a.titulo,a.tipo'+publicUpdateFrom+' WHERE '+publicUpdateVisible+' AND '+scope+' AND a.id<>? AND (a.data_realizacao'+cmp+'? OR (a.data_realizacao=? AND (a.criado_em'+cmp+'? OR (a.criado_em=? AND a.id'+cmp+'?)))) ORDER BY a.data_realizacao '+order+',a.criado_em '+order+',a.id '+order+' LIMIT 1')
  .bind(...args,row.id,row.data_realizacao,row.data_realizacao,row.criado_em,row.criado_em,row.id).first();
 return {newer:await pick('>','ASC'),older:await pick('<','DESC')};
}

async function publicUpdatesPage(req,env,url){
 const path=url.pathname,detail=/^\/acao-[a-z0-9-]+-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.html$/.exec(path);
 if(!detail&&path!==updatesIndex&&path!==newsIndex)return null;
 const E=projectEscape;
 const missing=()=>projectHtml(req,updatePageTemplate({
  title:'Postagem não disponível',description:'Veja as postagens publicadas pelo Instituto Mais Amor.',
  content:'<section class="section pst-missing"><div class="wrap"><h1>Postagem não disponível</h1><p>Ela pode ter sido retirada do site ou o endereço mudou. Veja as outras postagens do Instituto.</p><a class="button" href="'+updatesIndex+'">Ver ações e novidades</a></div></section>'
 }),404);
 if(detail){
  const preview=url.searchParams.get('preview')==='1'&&admin(req);
  const row=await env.DB.prepare('SELECT a.*,p.titulo AS projeto_titulo'+publicUpdateFrom+' WHERE a.id=?'+(preview?'':' AND '+publicUpdateVisible)).bind(detail[1]).first();
  if(!row)return missing();
  const canonical=url.origin+updateHref(row);
  if(path!==updateHref(row))return Response.redirect(canonical+(preview?'?preview=1':''),301);
  const tipo=row.tipo==='aula'?'aula':'relato';
  const photos=preview||row.fotos_autorizadas?await updatePhotos(env,row.id):[];
  const q=preview?'?preview=1':'';
  const isNewsPost=String(row.projeto_publico_id||'')===NEWS_PROJECT_ID;
  const projectLink=row.projeto_titulo?'<a href="'+projectHref(row.projeto_publico_id)+q+'">'+E(row.projeto_titulo)+'</a>':'';
  const facts=[['calendar',(tipo==='aula'?'Publicada em ':row.projeto_publico_id==='2'?'Publicado em ':'Realizada em ')+updateLongDate(row.data_realizacao)],
   ...(tipo==='aula'&&row.ministrante?[['person','Com '+row.ministrante]]:[]),
   ...(tipo==='aula'&&row.duracao_minutos?[['clock',updateDuration(row.duracao_minutos)]]:[])];
  const {newer,older}=preview?{}:await updateNeighbors(env,row);
  const neighbor=(item,label,cls)=>item?'<a class="pst-neighbor '+cls+'" href="'+updateHref(item)+'"><small>'+label+'</small><strong>'+E(item.titulo)+'</strong></a>':'<span></span>';
  const share='<div class="pst-share" data-pst-share data-url="'+E(canonical)+'" data-title="'+E(row.titulo)+'"><span class="pst-share-label">Compartilhe</span>'
   +'<a class="pst-share-button" href="https://wa.me/?text='+E(encodeURIComponent(row.titulo+' — '+canonical))+'" target="_blank" rel="noopener">'+UPDATE_ICON.whatsapp+'<span>WhatsApp</span></a>'
   +'<button class="pst-share-button" type="button" data-pst-copy hidden>'+UPDATE_ICON.link+'<span>Copiar link</span></button><span class="pst-share-feedback" role="status"></span></div>';
  const content=(preview?'<div class="project-preview-banner" role="status">Prévia administrativa · '+(row.publicada?'Postagem publicada':'Rascunho, visível somente à administração')+'</div>':'')
   +'<article class="pst-article" data-tipo="'+tipo+'"><header class="page-intro pst-hero"><div class="wrap">'
   +'<div role="navigation" class="breadcrumb" aria-label="Você está aqui"><a href="/">Início</a> / '+(isNewsPost?'<a href="'+newsIndex+'">Notícias</a>':projectLink?'<a href="/projetos.html">Projetos</a> / '+projectLink:'<a href="'+updatesIndex+'">Ações e novidades</a>')+'</div>'
   +'<p class="pst-meta"><span class="pst-type" data-tipo="'+tipo+'">'+(isNewsPost&&tipo==='relato'?'Notícia':UPDATE_TYPES[tipo])+'</span>'+(projectLink?'<span class="pst-meta-project">'+projectLink+'</span>':'')+'</p>'
   +'<h1>'+E(row.titulo)+'</h1>'
   +(row.resumo?'<p class="pst-lead">'+E(row.resumo)+'</p>':'')
   +'<ul class="pst-facts">'+facts.map(([icon,text])=>'<li>'+UPDATE_ICON[icon]+'<span>'+(icon==='calendar'?text.replace(updateLongDate(row.data_realizacao),updateDateMarkup(row.data_realizacao)):E(text))+'</span></li>').join('')+'</ul>'
   +'</div></header>'
   +'<div class="section pst-body"><div class="wrap pst-body-wrap public-update-body pst-reading-card">'
   +(tipo==='aula'?updateVideoPlayer(row,photos):'')
   +(row.conteudo?'<div class="pst-text">'+updateParagraphs(row.conteudo)+'</div>':'')
   +(tipo==='aula'?updateMaterialsHtml(updateMaterialList(row.materiais)):'')
   +updateGallery(photos,row.titulo)
   +share
   +(row.projeto_titulo?'<aside class="pst-cta"><div><h2>Quer participar do '+E(row.projeto_titulo)+'?</h2><p>Fale com a equipe para saber como participar, ser voluntário ou apoiar as próximas atividades.</p></div><div class="pst-cta-actions"><a class="button" href="/contato.html#formulario-contato">Falar com a equipe</a><a class="button light" href="'+projectHref(row.projeto_publico_id)+q+'">Ver o projeto</a></div></aside>':'')
   +(preview?'':'<div role="navigation" class="pst-neighbors" aria-label="Outras postagens'+(row.projeto_titulo?' do projeto':'')+'">'+neighbor(newer,'Postagem mais recente','is-newer')+neighbor(older,'Postagem anterior','is-older')+'</div>')
   +'<p class="pst-back"><a href="'+(isNewsPost?newsIndex:updatesIndex)+'">'+UPDATE_ICON.back+(isNewsPost?'Ver todas as notícias':'Ver todas as ações e novidades')+'</a></p>'
   +'</div></div></article>';
  // Notícia sem foto: a capa do Mais Amor News aparece quando o link é compartilhado.
  const newsShare=isNewsPost&&!photos.length?await env.DB.prepare('SELECT capa,capa_alt FROM projetos_publicos WHERE id=?').bind(NEWS_PROJECT_ID).first():null;
  const sharePhotos=newsShare?.capa?[{caminho:newsShare.capa,descricao:newsShare.capa_alt||row.titulo}]:photos;
  return projectHtml(req,updatePageTemplate({title:row.titulo,description:updateSummary(row),canonical:preview?null:canonical,content,article:row,photos:sharePhotos,preview,extraHead:'<script type="module" src="/postagem.js"></script>'}),200,preview);
 }
 const isNews=path===newsIndex,base=isNews?newsIndex:updatesIndex;
 if(!isNews&&url.searchParams.get('projeto')===NEWS_PROJECT_ID)return Response.redirect(url.origin+newsIndex,301);
 if(isNews&&url.searchParams.has('projeto'))return missing();
 const rawPage=url.searchParams.get('pagina'),tipoParam=url.searchParams.get('tipo')||'',projectParam=isNews?NEWS_PROJECT_ID:url.searchParams.get('projeto')||'';
 if(rawPage!==null&&!/^[1-9][0-9]{0,5}$/.test(rawPage))return missing();
 if(tipoParam&&!Object.hasOwn(UPDATE_TYPES,tipoParam)||projectParam&&!PROJECT_ID.test(projectParam))return missing();
 const filterQuery=extra=>{const q=new URLSearchParams();if(tipoParam)q.set('tipo',tipoParam);for(const [k,v] of Object.entries(extra))if(v)q.set(k,v);if(!isNews&&projectParam)q.set('projeto',projectParam);const s=q.toString();return base+(s?'?'+s:'');};
 const page=Number(rawPage||1),href=number=>filterQuery({pagina:number>1?String(number):''});
 if(rawPage==='1')return Response.redirect(url.origin+href(1),301);
 const scope=isNews?'':notNews,where=publicUpdateVisible+scope+(tipoParam?' AND a.tipo=?':'')+(projectParam?' AND a.projeto_publico_id=?':''),args=[...(tipoParam?[tipoParam]:[]),...(projectParam?[projectParam]:[])];
 const total=Number((await env.DB.prepare('SELECT count(*) AS total'+publicUpdateFrom+' WHERE '+where).bind(...args).first()).total);
 const pages=Math.ceil(total/updatesPerPage);
 if(page>1&&page>pages)return missing();
 const rows=(await env.DB.prepare(updateCardSelect+',p.titulo AS projeto_titulo'+publicUpdateFrom+' WHERE '+where+' ORDER BY a.data_realizacao DESC,a.criado_em DESC,a.id DESC LIMIT ? OFFSET ?').bind(...args,updatesPerPage,(page-1)*updatesPerPage).all()).results;
 const projects=(await env.DB.prepare('SELECT p.id,p.titulo,count(*) AS total'+publicUpdateFrom+' WHERE '+publicUpdateVisible+notNews+' AND p.id IS NOT NULL GROUP BY p.id,p.titulo,p.ordem ORDER BY p.ordem,p.titulo').all()).results;
 const types=(await env.DB.prepare('SELECT a.tipo,count(*) AS total'+publicUpdateFrom+' WHERE '+publicUpdateVisible+scope+(projectParam?' AND a.projeto_publico_id=?':'')+' GROUP BY a.tipo').bind(...(projectParam?[projectParam]:[])).all()).results;
 const chip=(params,label,current,n)=>{const q=new URLSearchParams(params);const s=q.toString();return '<a href="'+base+(s?'?'+s:'')+'"'+(current?' aria-current="page"':'')+'>'+E(label)+(n!==undefined?' <span>'+n+'</span>':'')+'</a>';};
 const typeCount=t=>Number(types.find(x=>x.tipo===t)?.total||0);
 const withProject=projectParam&&!isNews?{projeto:projectParam}:{};
 const filters=total||tipoParam||projectParam?'<div class="pst-filters">'
  +(typeCount('aula')?'<div role="navigation" class="pst-filter" aria-label="Tipo de postagem">'+chip(withProject,'Tudo',!tipoParam)+chip({...withProject,tipo:'relato'},'Relatos',tipoParam==='relato',typeCount('relato'))+chip({...withProject,tipo:'aula'},'Aulas',tipoParam==='aula',typeCount('aula'))+'</div>':'')
  +(!isNews&&projects.length>1?'<div role="navigation" class="pst-filter" aria-label="Projeto">'+chip(tipoParam?{tipo:tipoParam}:{},'Todos os projetos',!projectParam)+projects.map(p=>chip({...(tipoParam?{tipo:tipoParam}:{}),projeto:p.id},p.titulo,projectParam===String(p.id))).join('')+'</div>':'')
  +'</div>':'';
 const newsProject=isNews?await env.DB.prepare('SELECT titulo,capa FROM projetos_publicos WHERE id=? AND publicada=1').bind(NEWS_PROJECT_ID).first():null;
 const title=isNews?(newsProject?.titulo||'Notícias'):'Ações e novidades',description=isNews?'As notícias do Instituto Mais Amor, publicadas pela equipe.':'Acompanhe as atividades, entregas, aulas e iniciativas realizadas pelo Instituto Mais Amor.';
 const cards=rows.map(row=>updateCard(row,{showProject:!isNews,heading:'h2',newsCover:isNews?newsProject?.capa:null})).join('');
 const content='<div class="page-intro pst-index-hero"><div class="wrap"><div role="navigation" class="breadcrumb" aria-label="Você está aqui"><a href="/">Início</a></div><h1>'+E(title)
  +'</h1><p>'+description+'</p></div></div><section class="section pst-section"><div class="wrap">'+filters
  +(cards?'<div class="pst-grid project-updates-list">'+cards+'</div>':'<div class="pst-empty"><span class="pst-empty-mark">'+UPDATE_ICON.photos+'</span><p><strong>'+(isNews&&!tipoParam?'As primeiras notícias do Instituto serão publicadas aqui.':tipoParam||projectParam?'Nenhuma postagem com este filtro.':'Os próximos relatos serão publicados aqui.')+'</strong></p>'+(isNews&&!tipoParam?'<p>Enquanto isso, conheça os <a href="/projetos.html">projetos do Instituto</a>.</p>':tipoParam||projectParam?'<p><a href="'+base+'">Ver todas as postagens</a></p>':'<p>Acompanhe também os <a href="/projetos.html">projetos do Instituto</a>.</p>')+'</div>')
  +updatePager({page,pages,href,label:isNews?'Páginas de notícias':'Páginas de ações'})+'</div></section>';
 const canonical=url.origin+(tipoParam||projectParam&&!isNews?base:href(page));
 return projectHtml(req,updatePageTemplate({title:title+(page>1?' · Página '+page:''),description,canonical,content}));
}
