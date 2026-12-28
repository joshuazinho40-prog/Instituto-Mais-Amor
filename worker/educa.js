// Mais Amor Educa: cursos em sequência, cartilhas para imprimir e certificado com código.
// Os cursos ficam em configuracao_site (id 'educa_cursos'). Enquanto ninguém salvar no painel,
// valem os cursos iniciais de educa-conteudo.json. Só os certificados têm tabela própria.
const EDUCA_CONTENT=/*EDUCA_CONTENT*/{cursos:[],cartilhas:[]};
const EDUCA_COURSE_COVERS=['/assets/familia-inclusiva.jpg','/assets/educacao-diversa.jpg','/assets/aprender-juntos.jpg'];
const EDUCA_NOTICE='Material de apoio, escrito com base em fontes públicas e ainda sem revisão de um profissional de saúde ou educação. Ele não faz diagnóstico e não substitui o acompanhamento de profissionais.';
const EDUCA_CODE='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EDUCA_CERT_OFF='Os certificados ainda não estão ativos. Tente novamente mais tarde.';
const educaCourseHref=id=>'/curso-'+id+'.html',educaBookHref=id=>'/cartilha-'+id+'.html';
const educaMinutes=c=>c.aulas.reduce((sum,a)=>sum+a.minutos,0);
const educaDate=value=>String(value).slice(0,10).split('-').reverse().join('/');
const educaPass=c=>Math.ceil(c.perguntas.length*.7);

async function readEducaCourses(env){
 const row=await env.DB.prepare('SELECT dados,atualizado_em FROM configuracao_site WHERE id=?').bind('educa_cursos').first();
 let items=EDUCA_CONTENT.cursos;if(row){try{items=JSON.parse(row.dados);}catch{items=[];}}
 return{items:(Array.isArray(items)?items:[]).slice().sort((a,b)=>a.ordem-b.ordem),versao:row?.atualizado_em||''};
}

// Texto simples das aulas: "## título", "- item", "! atenção", "> para fazer", "**negrito**".
function educaText(value,level=3){
 const inline=v=>projectEscape(v).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');
 const out=[];let list=[],text=[];
 const flush=()=>{if(list.length)out.push('<ul>'+list.map(v=>'<li>'+inline(v)+'</li>').join('')+'</ul>');if(text.length)out.push('<p>'+text.map(inline).join('<br>')+'</p>');list=[];text=[];};
 for(const raw of String(value||'').replace(/\r/g,'').split('\n')){
  const line=raw.trim(),mark=/^(##|-|!|>)\s+(.+)$/.exec(line);
  if(!line){flush();continue;}
  if(!mark){if(list.length)flush();text.push(line);continue;}
  if(mark[1]==='-'){if(text.length)flush();list.push(mark[2]);continue;}
  flush();
  if(mark[1]==='##')out.push('<h'+level+'>'+inline(mark[2])+'</h'+level+'>');
  if(mark[1]==='!')out.push('<p class="educa-alerta"><strong>Atenção.</strong> '+inline(mark[2])+'</p>');
  if(mark[1]==='>')out.push('<p class="educa-fazer"><strong>Para fazer hoje</strong>'+inline(mark[2])+'</p>');
 }
 flush();return out.join('');
}

// ---------- Páginas ----------
function educaPage(req,{titulo,descricao,main,noindex=false,status=200,css='',js=''}){
 const E=projectEscape,title=E(titulo)+' | Instituto Mais Amor';
 const html=projectAssetText('/projeto-1.html')
  .replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+title+'</title>')
  .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+E(descricao)+'">')
  .replace(/<meta property="og:title" content="[^"]*">/,()=>'<meta property="og:title" content="'+title+'">')
  .replace(/<meta property="og:description" content="[^"]*">/,()=>'<meta property="og:description" content="'+E(descricao)+'">')
  .replace('</head>',()=>css+'<link rel="stylesheet" href="/educa.css"><script type="module" src="/educa-curso.js"></script>'+js+'</head>')
  .replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="conteudo" tabindex="-1">'+main+'</main>');
 return projectHtml(req,html,status,noindex);
}
const educaCrumb=label=>'<div class="breadcrumb"><a href="/">Início</a> / <a href="/educa">Mais Amor Educa</a> / '+projectEscape(label)+'</div>';
const educaSources=list=>list?.length?'<details class="educa-fontes"><summary>Fontes consultadas</summary><ul>'+list.map(v=>'<li>'+projectEscape(v)+'</li>').join('')+'</ul></details>':'';
const educaPiece='<svg viewBox="-15 -15 150 150" aria-hidden="true"><path d="M10 10h38c-8-25 32-25 24 0h38v38c25-8 25 32 0 24v38H72c8 25-32 25-24 0H10V72c-25 8-25-32 0-24Z"/></svg>';
function educaMissing(req,what){return educaPage(req,{titulo:what+' não encontrado',descricao:'Conheça os cursos e as cartilhas do Mais Amor Educa.',status:404,noindex:true,main:'<section class="educa-topo"><div class="wrap">'+educaCrumb('Não encontrado')+'<h1>Não encontramos esta página</h1><p>O conteúdo pode ter mudado de endereço ou saído do ar.</p><p><a class="button" href="/educa">Ver cursos e cartilhas</a></p></div></section>'});}

function educaCoursePage(req,c,preview){
 const E=projectEscape,total=c.aulas.length,quiz=c.perguntas.length>0,cert=quiz&&c.certificado;
 const lesson=(a,i)=>'<article class="educa-aula" id="aula-'+(i+1)+'" data-aula><p class="educa-aula-num">Aula '+(i+1)+' de '+total+' · '+a.minutos+' min</p><h2 tabindex="-1">'+E(a.titulo)+'</h2>'
  +(updateVideo(a.video_url).url?updateVideoPlayer({video_url:a.video_url,titulo:a.titulo},[]):'')+educaText(a.texto)
  +(a.materiais.length?'<h3>Material de apoio</h3><ul>'+a.materiais.map(m=>'<li><a href="'+E(m.url)+'" target="_blank" rel="noopener">'+E(m.titulo)+'</a></li>').join('')+'</ul>':'')+'</article>';
 const questions=quiz?'<section class="educa-aula educa-perguntas" id="perguntas" data-aula><h2 tabindex="-1">Perguntas finais</h2><p>São '+c.perguntas.length+' perguntas. Acerte '+educaPass(c)+(cert?' para liberar o certificado.':' para concluir.')+' Pode tentar quantas vezes quiser.</p><noscript><p class="educa-alerta">Para responder às perguntas, ative o JavaScript do navegador.</p></noscript>'
  +'<form data-perguntas>'+c.perguntas.map((q,i)=>'<fieldset data-pergunta><legend>'+(i+1)+'. '+E(q.pergunta)+'</legend>'+q.opcoes.map((o,k)=>'<label><input type="radio" name="p'+i+'" value="'+k+'" required><span>'+E(o)+'</span></label>').join('')+'<p class="educa-retorno" hidden></p></fieldset>').join('')
  +'<button class="button" type="submit">Conferir respostas</button><p class="educa-situacao" role="status" data-resultado></p></form>'
  +(cert?'<form class="educa-emitir" data-certificado hidden><h3 tabindex="-1">Seu certificado</h3><p>Escreva seu nome do jeito que deve aparecer. Depois de emitido, ele não pode ser editado.</p><label class="educa-campo">Nome completo<input name="nome" autocomplete="name" required minlength="5" maxlength="100"></label><div hidden aria-hidden="true"><label>Site<input name="website" tabindex="-1" autocomplete="off"></label></div><label class="educa-ciente"><input type="checkbox" name="ciente" required><span>Tenho 18 anos ou mais e autorizo o Instituto a guardar meu nome, o curso e a data para emitir o certificado. Quem tiver o código poderá ver esses dados. <a href="/privacidade.html#certificados" target="_blank" rel="noopener">Como cuidamos dos dados</a></span></label><button class="button" type="submit">Emitir certificado</button><p class="educa-situacao" role="status" data-emissao></p></form>':'')+'</section>':'';
 const steps=[...c.aulas.map((a,i)=>[ 'aula-'+(i+1),a.titulo]),...(quiz?[['perguntas','Perguntas finais']]:[])];
 const main=(preview?'<div class="project-preview-banner" role="status">Prévia administrativa · '+(c.publicado?'Curso publicado':'Rascunho, visível somente à administração')+'</div>':'')
  +'<section class="educa-topo"><div class="wrap">'+educaCrumb('Cursos')+'<h1>'+E(c.titulo)+'</h1><p>'+E(c.resumo)+'</p><dl class="educa-dados"><div><dt>Para quem</dt><dd>'+E(c.publico)+'</dd></div><div><dt>Duração</dt><dd>'+total+(total===1?' aula':' aulas')+', '+educaMinutes(c)+' minutos</dd></div><div><dt>Valor</dt><dd>Gratuito, sem cadastro</dd></div></dl></div></section>'
  +'<section class="educa-curso" data-curso="'+E(c.id)+'"><div class="wrap"><nav class="educa-passos" aria-label="Aulas do curso"><ol>'+steps.map(([id,t])=>'<li><a href="#'+id+'">'+educaPiece+'<span>'+E(t)+'</span></a></li>').join('')+'</ol><p data-progresso>Leia no seu ritmo.</p></nav><div class="educa-aulas">'+c.aulas.map(lesson).join('')+questions
  +'<div class="educa-navega" data-navega hidden><button type="button" class="button light" data-voltar>Aula anterior</button><button type="button" class="button" data-seguir>Concluir e seguir</button></div><p class="educa-nota">'+EDUCA_NOTICE+'</p>'+educaSources(c.fontes)+'</div></div></section>';
 const video=c.aulas.some(a=>a.video_url);
 return educaPage(req,{titulo:c.titulo,descricao:c.resumo,main,noindex:preview,css:video?'<link rel="stylesheet" href="/postagens.css">':'',js:video?'<script type="module" src="/postagem.js"></script>':''});
}

const EDUCA_BOARD={
 'ÁGUA':'<path d="M28 18h44l-6 64H34Z"/><path d="M31 44h38"/>',
 'COMER':'<circle cx="54" cy="52" r="26"/><circle cx="54" cy="52" r="15"/><path d="M12 22v18m7-18v18m-7 0h7m-3.5 0v40M90 22c-7 8-7 22 0 28v30"/>',
 'BANHEIRO':'<path d="M26 14h20v32H26ZM22 46h52c0 18-10 26-22 27v13H34V70C26 66 22 58 22 46Z"/>',
 'BRINCAR':'<circle cx="50" cy="50" r="33"/><path d="M50 17c-14 20-14 46 0 66m0-66c14 20 14 46 0 66M18 42c20 8 44 8 64 0M20 64c18-6 42-6 60 0"/>',
 'PARAR':'<path d="M36 14h28l22 22v28L64 86H36L14 64V36Z"/><path d="M32 50h36"/>',
 'AJUDA':'<circle cx="34" cy="28" r="11"/><path d="M16 84V60c0-10 8-16 18-16s18 6 18 16v24M52 58l26-34m0 0-3 14m3-14L64 28"/>'};
function educaBookPage(req,b){
 const E=projectEscape;
 return educaPage(req,{titulo:'Cartilha: '+b.titulo,descricao:b.resumo,main:'<section class="educa-topo educa-cartilha-topo"><div class="wrap">'+educaCrumb('Cartilhas')+'<h1>'+E(b.titulo)+'</h1><p>'+E(b.resumo)+'</p><button type="button" class="button" data-imprimir hidden>Imprimir ou salvar em PDF</button></div></section>'
  +'<section class="educa-cartilha"><div class="wrap"><div class="educa-folha"><p class="educa-frase">'+E(b.frase)+'</p>'
  +b.paginas.map(p=>'<section><h2>'+E(p.titulo)+'</h2>'+educaText(p.texto)+'</section>').join('')
  +(b.prancha?'<section class="educa-prancha"><h2>Prancha para recortar</h2><p>O adulto recorta. Cole em papelão para durar mais.</p><ul>'+b.prancha.map(w=>'<li><svg viewBox="0 0 100 100" aria-hidden="true">'+EDUCA_BOARD[w]+'</svg><strong>'+E(w)+'</strong></li>').join('')+'</ul></section>':'')
  +(b.conferido?'<p class="educa-nota"><strong>Regras conferidas '+E(b.conferido)+'.</strong></p>':'')
  +'<p class="educa-nota">'+E(b.aviso)+' Texto escrito com base em fontes públicas, ainda sem revisão de um profissional.</p><div class="educa-fontes-lista"><h2>Fontes</h2><ul>'+b.fontes.map(v=>'<li>'+E(v)+'</li>').join('')+'</ul></div><p class="educa-assina"><img src="/assets/logo-instituto-mais-amor-480.webp" alt="Instituto Mais Amor" width="480" height="320"><span>Mais Amor Educa. Material gratuito, venda proibida.</span></p></div></div></section>'});
}

const educaCleanCode=raw=>String(raw||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const educaShowCode=code=>code.match(/.{4}/g).join('-');
async function educaCertificatePage(req,env,url){
 const E=projectEscape,asked=url.searchParams.has('codigo'),code=educaCleanCode(url.searchParams.get('codigo'));let row=null,off=false;
 if(code.length===12)try{row=await env.DB.prepare('SELECT * FROM educa_certificados WHERE codigo=?').bind(code).first();}catch{off=true;}
 const form='<form class="educa-consulta" action="/certificado.html" method="get"><label class="educa-campo">Código do certificado<input name="codigo" required maxlength="20" placeholder="ABCD-EFGH-JKLM" autocomplete="off" autocapitalize="characters" spellcheck="false" value="'+(asked&&!row?E(String(url.searchParams.get('codigo')).slice(0,20)):'')+'"></label><button class="button" type="submit">Conferir</button></form>';
 if(!row)return educaPage(req,{titulo:'Conferir certificado',descricao:'Confira se um certificado do Mais Amor Educa é verdadeiro.',noindex:asked,status:asked?(off?503:404):200,main:'<section class="educa-topo"><div class="wrap">'+educaCrumb('Certificado')+'<h1>Conferir certificado</h1><p>Digite o código que aparece no certificado para saber se ele foi emitido pelo Instituto.</p>'+form+(asked?'<p class="educa-alerta" role="alert">'+(off?EDUCA_CERT_OFF:'<strong>Código não encontrado.</strong> Confira as letras e os números e tente de novo.')+'</p>':'')+'</div></section>'});
 return educaPage(req,{titulo:'Certificado '+educaShowCode(code),descricao:'Certificado emitido pelo Instituto Mais Amor.',noindex:true,main:'<section class="educa-topo educa-cert-topo"><div class="wrap">'+educaCrumb('Certificado')+'<h1>Certificado válido</h1><p>Este certificado foi emitido pelo site do Instituto Mais Amor em '+educaDate(row.concluido_em)+'.</p><div class="actions"><button type="button" class="button" data-imprimir hidden>Imprimir ou salvar em PDF</button><a class="button light" href="/educa#cursos">Ver outros cursos</a></div></div></section>'
  +'<section class="educa-cert-area"><div class="wrap"><article class="educa-certificado"><div class="educa-cert-pecas" aria-hidden="true">'+educaPiece.repeat(4)+'</div><img src="/assets/logo-instituto-mais-amor-480.webp" alt="Instituto Mais Amor" width="480" height="320"><p class="educa-cert-tipo">Certificado de conclusão</p><h2>'+E(row.nome)+'</h2><p>concluiu o curso livre on-line <strong>'+E(row.curso_titulo)+'</strong>, com carga horária de '+Number(row.carga_minutos)+' minutos, em '+educaDate(row.concluido_em)+'.</p><p class="educa-cert-codigo">Código <strong>'+educaShowCode(code)+'</strong><span>Confira em '+E(url.host)+'/certificado</span></p><small>Curso livre de apoio. Não é formação técnica nem habilitação profissional.</small></article></div></section>'});
}

// ---------- Certificado ----------
function educaCorrect(c,raw){
 if(!Array.isArray(raw)||raw.length!==c.perguntas.length||raw.some((v,i)=>!Number.isInteger(v)||v<0||v>=c.perguntas[i].opcoes.length))return null;
 const itens=c.perguntas.map((q,i)=>({certo:raw[i]===q.certa,explicacao:q.explicacao})),acertos=itens.filter(i=>i.certo).length;
 return{itens,acertos,minimo:educaPass(c),aprovado:acertos>=educaPass(c)};
}
function educaNewCode(){return Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>EDUCA_CODE[v%32]).join('');}
async function educaPost(req,env,p){
 if(!sameOrigin(req))return json({error:'Origem não permitida.'},403);
 const raw=await req.text();if(raw.length>3000)return json({error:'Mensagem muito longa.'},413);
 let b;try{b=JSON.parse(raw);}catch{b=null;}if(!b||typeof b!=='object')return json({error:'Dados inválidos.'},400);
 const c=(await readEducaCourses(env)).items.find(c=>c.publicado&&c.id===b.curso_id&&c.perguntas.length);if(!c)return json({error:'Este curso não está disponível.'},404);
 const result=educaCorrect(c,b.respostas);if(!result)return json({error:'Responda a todas as perguntas. Se o curso mudou, recarregue a página.'},400);
 if(p==='/api/educa/conferir')return json(result);
 if(b.website)return json({error:'Não foi possível enviar.'},400);
 if(!c.certificado)return json({error:'Este curso não emite certificado.'},400);
 if(!result.aprovado)return json({error:'Responda às perguntas de novo para liberar o certificado.'},400);
 const nome=typeof b.nome==='string'?b.nome.normalize('NFC').trim().replace(/\s+/g,' '):'';
 if(nome.length>100||!/^\p{L}[\p{L}\p{M}.'’-]*( [\p{L}\p{M}.'’-]+)+$/u.test(nome))return json({error:'Escreva nome e sobrenome, só com letras.'},400);
 if(b.ciente!==true)return json({error:'Marque a autorização para emitir o certificado.'},400);
 // Limite maior que o dos formulários: em uma oficina, muita gente usa a mesma internet.
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('certificado:'+(req.headers.get('CF-Connecting-IP')||'unknown')+':'+Math.floor(Date.now()/600000)));
 const key='c'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const hit=await env.DB.prepare('INSERT INTO limites(chave,quantidade,expira_em) VALUES(?,1,?) ON CONFLICT(chave) DO UPDATE SET quantidade=limites.quantidade+1 RETURNING quantidade').bind(key,Date.now()+1200000).first();
 if(hit.quantidade>40)return json({error:'Muitos certificados em pouco tempo. Aguarde alguns minutos.'},429);
 const code=educaNewCode(),now=new Date().toISOString(),today=new Date(Date.now()-10800000).toISOString().slice(0,10);
 try{await env.DB.prepare('INSERT INTO educa_certificados(codigo,curso_id,curso_titulo,nome,carga_minutos,concluido_em,criado_em) VALUES(?,?,?,?,?,?,?)').bind(code,c.id,c.titulo,nome,educaMinutes(c),today,now).run();}
 catch{return json({error:EDUCA_CERT_OFF},503);}
 return json({ok:true,codigo:educaShowCode(code),url:'/certificado.html?codigo='+educaShowCode(code)},201);
}

async function handleEducaPublic(req,env,url){
 const p=url.pathname;
 if(p==='/api/educa/conferir'||p==='/api/educa/certificado')return req.method==='POST'?educaPost(req,env,p):json({error:'Método não permitido.'},405);
 const page=/^\/(curso|cartilha)-([a-z0-9-]{1,80})(?:\.html)?$/.exec(p),cert=/^\/certificado(?:\.html)?$/.test(p);
 if(!page&&!cert)return null;
 if(!['GET','HEAD'].includes(req.method))return json({error:'Método não permitido.'},405);
 if(cert)return educaCertificatePage(req,env,url);
 if(page[1]==='cartilha'){const book=EDUCA_CONTENT.cartilhas.find(b=>b.id===page[2]);return book?educaBookPage(req,book):educaMissing(req,'Material');}
 const preview=url.searchParams.get('preview')==='1'&&admin(req),c=(await readEducaCourses(env)).items.find(c=>c.id===page[2]&&(c.publicado||preview));
 return c?educaCoursePage(req,c,preview):educaMissing(req,'Curso');
}

// ---------- Partes da página do Educa ----------
async function educaSections(env){
 const E=projectEscape,courses=(await readEducaCourses(env)).items.filter(c=>c.publicado);
 let events=[];try{events=(await agendaPublicItems(env)).filter(i=>/palestra|oficina|capacita|curso|roda de conversa|treinamento|workshop/i.test(i.titulo+' '+i.descricao)).slice(0,6);}catch{}
 const day=d=>{const [y,m,n]=d.split('-');return '<time datetime="'+d+'"><b>'+Number(n)+'</b>'+['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][m-1]+(y===new Date().toISOString().slice(0,4)?'':' '+y)+'</time>';};
 return (courses.length?'<section class="educa-cursos" id="cursos"><div class="wrap"><h2>Cursos gratuitos</h2><p>Aulas curtas para ler no celular, no seu ritmo. No fim, você responde às perguntas e emite o certificado.</p><ul>'+courses.map((c,i)=>'<li><img src="'+EDUCA_COURSE_COVERS[i%3]+'" alt="" width="1200" height="800" loading="lazy"><div><h3><a href="'+educaCourseHref(c.id)+'">'+E(c.titulo)+'</a></h3><p>'+E(c.resumo)+'</p><p class="educa-linha">'+c.aulas.length+(c.aulas.length===1?' aula':' aulas')+' · '+educaMinutes(c)+' minutos'+(c.certificado&&c.perguntas.length?' · com certificado':'')+'<br>'+E(c.publico)+'</p><a class="button" href="'+educaCourseHref(c.id)+'" aria-label="Começar o curso '+E(c.titulo)+'">Começar o curso</a></div></li>').join('')+'</ul><p class="educa-linha"><a href="/certificado.html">Conferir um certificado</a></p></div></section>':'')
  +'<section class="educa-cartilhas" id="cartilhas"><div class="wrap"><h2>Cartilhas para ler e imprimir</h2><p>Leia na tela ou imprima em preto e branco. São um apoio para o dia a dia e não substituem o acompanhamento de profissionais.</p><ul>'+EDUCA_CONTENT.cartilhas.map(b=>'<li><a href="'+educaBookHref(b.id)+'"><span class="educa-capa" style="--capa:'+E(b.cor)+'"'+(b.cor==='#FDC300'?' data-clara':'')+'>'+educaPiece+'<strong>'+E(b.titulo)+'</strong></span><span>'+E(b.resumo)+'</span></a></li>').join('')+'</ul></div></section>'
  +'<section class="educa-encontros" id="encontros"><div class="wrap"><div><h2>Palestras e oficinas</h2>'+(events.length?'<p>Escolha uma data e faça sua inscrição pela agenda.</p>':'<p>Nenhuma palestra ou oficina com data marcada no momento. Quando houver, a data e a inscrição aparecem aqui.</p>')
  +'<div class="actions"><a class="button" href="/contato.html#formulario-contato">'+(events.length?'Pedir uma palestra':'Quero uma palestra ou oficina')+'</a><a class="button light" href="/agenda.html">Ver a agenda</a></div></div>'
  +(events.length?'<ul>'+events.map(i=>'<li>'+day(i.data)+'<div><h3>'+E(i.titulo)+'</h3><p>'+E([i.hora,i.local].filter(Boolean).join(' · '))+(i.vagas_restantes===null?'':i.vagas_restantes?' · '+i.vagas_restantes+(i.vagas_restantes===1?' vaga':' vagas'):' · vagas preenchidas')+'</p><a href="/agenda.html">Ver e fazer inscrição</a></div></li>').join('')+'</ul>':'')+'</div></section>';
}
async function educaSitemap(env,origin){
 const urls=[...(await readEducaCourses(env)).items.filter(c=>c.publicado).map(c=>educaCourseHref(c.id)),...EDUCA_CONTENT.cartilhas.map(b=>educaBookHref(b.id))];
 return urls.map(u=>'<url><loc>'+projectEscape(origin+u)+'</loc></url>').join('');
}

// ---------- Painel ----------
function educaCleanCourse(b){
 const fail=message=>{throw Object.assign(new Error(message),{status:400});};
 const text=(v,min,max,label)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail('Confira '+label+' ('+min+' a '+max+' letras).');return v.replace(/\r/g,'').trim();};
 const list=(v,max,label)=>{if(!Array.isArray(v)||v.length>max)fail('Confira '+label+' (até '+max+').');return v;};
 const aulas=list(b.aulas,30,'as aulas').map((a,i)=>{const n='da aula '+(i+1),video=updateVideo(a?.video_url),materiais=updateMaterials(a?.materiais);
  if(video.error)fail('Aula '+(i+1)+': '+video.error);if(!materiais)fail('Confira os materiais '+n+': cada linha precisa de nome e link https.');
  if(!Number.isInteger(a.minutos)||a.minutos<1||a.minutos>240)fail('Confira os minutos '+n+' (1 a 240).');
  return{titulo:text(a.titulo,3,120,'o título '+n),minutos:a.minutos,texto:text(a.texto??'',video.url?0:20,12000,'o texto '+n),video_url:video.url,materiais};});
 const perguntas=list(b.perguntas,20,'as perguntas').map((q,i)=>{const n='da pergunta '+(i+1),opcoes=list(q?.opcoes,5,'as respostas '+n).map(o=>text(o,1,200,'as respostas '+n));
  if(opcoes.length<2)fail('Escreva pelo menos 2 respostas '+n+'.');if(!Number.isInteger(q.certa)||q.certa<0||q.certa>=opcoes.length)fail('Marque a resposta certa '+n+'.');
  return{pergunta:text(q.pergunta,5,300,'o texto '+n),opcoes,certa:q.certa,explicacao:text(q.explicacao??'',0,400,'a explicação '+n)};});
 const publicado=b.publicado===true,certificado=b.certificado===true;
 if(publicado&&!aulas.length)fail('Escreva pelo menos uma aula antes de publicar.');
 if(certificado&&publicado&&perguntas.length<3)fail('Para dar certificado, escreva pelo menos 3 perguntas.');
 if(!Number.isInteger(b.ordem)||b.ordem<0||b.ordem>9999)fail('Confira a ordem.');
 return{titulo:text(b.titulo,5,120,'o nome do curso'),resumo:text(b.resumo,10,300,'o resumo'),publico:text(b.publico,3,120,'para quem é o curso'),publicado,certificado,ordem:b.ordem,fontes:list(b.fontes??[],20,'as fontes').map(f=>text(f,3,200,'as fontes')),aulas,perguntas};
}
async function handleEducaAdmin(req,env,p,url){
 if(!p.startsWith('/api/admin/educa/'))return null;
 const audit=(acao,id)=>env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),acao,id,new Date().toISOString()).run();
 if(p==='/api/admin/educa/cursos'&&req.method==='GET')return json(await readEducaCourses(env));
 if(p==='/api/admin/educa/certificados'&&req.method==='GET'){
  const q=(url.searchParams.get('q')||'').trim().slice(0,100),like='%'+q.toLowerCase().replace(/[%_]/g,'')+'%',code=educaCleanCode(q);
  try{const items=(await env.DB.prepare('SELECT codigo,curso_titulo,nome,concluido_em FROM educa_certificados WHERE ?=\'\' OR lower(nome) LIKE ? OR codigo=? ORDER BY criado_em DESC LIMIT 100').bind(q,like,code).all()).results;
   return json({ativo:true,total:Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM educa_certificados').first()).n),items:items.map(i=>({...i,codigo:educaShowCode(i.codigo)}))});}
  catch{return json({ativo:false,total:0,items:[]});}
 }
 if(req.method!=='POST')return json({error:'Método não permitido.'},405);
 const raw=await req.text();if(raw.length>200000)return json({error:'Curso muito longo.'},413);const b=JSON.parse(raw);
 if(p==='/api/admin/educa/certificados/excluir'){
  const code=educaCleanCode(b.codigo),done=await env.DB.prepare('DELETE FROM educa_certificados WHERE codigo=?').bind(code).run();
  if(!done.meta.changes)return json({error:'Certificado não encontrado.'},404);await audit('excluir_certificado',code.slice(0,4));return json({ok:true});
 }
 const remove=p==='/api/admin/educa/cursos/excluir';if(!remove&&p!=='/api/admin/educa/cursos')return json({error:'Recurso não encontrado.'},404);
 const stale=()=>json({error:'Os cursos mudaram em outra tela. Recarregue antes de salvar.'},409);
 const current=await readEducaCourses(env);if(b.versao!==current.versao)return stale();
 let items=current.items,id=b.id;const old=id?items.find(c=>c.id===id):null;if((id||remove)&&!old)return json({error:'Curso não encontrado.'},404);
 if(remove)items=items.filter(c=>c.id!==id);
 else{
  let clean;try{clean=educaCleanCourse(b);}catch(error){return json({error:error.message},error.status||400);}
  if(old)items=items.map(c=>c.id===id?{id,...clean}:c);
  else{
   if(items.length>=30)return json({error:'Limite de 30 cursos.'},400);
   const base=clean.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60).replace(/-$/,'')||'curso';
   id=base;for(let n=2;items.some(c=>c.id===id);n++)id=base+'-'+n;items=[...items,{id,...clean}];
  }
 }
 const now=new Date().toISOString(),data=JSON.stringify(items);
 const write=current.versao?env.DB.prepare('UPDATE configuracao_site SET dados=?,atualizado_em=? WHERE id=? AND atualizado_em=?').bind(data,now,'educa_cursos',current.versao):env.DB.prepare('INSERT INTO configuracao_site(id,dados,atualizado_em) VALUES(?,?,?)').bind('educa_cursos',data,now);
 const result=await write.run().catch(()=>null);if(!result||(current.versao&&!result.meta?.changes))return stale();
 await audit(remove?'excluir_curso':old?'atualizar_curso':'criar_curso',id);
 return json({ok:true,id,versao:now,url:remove?'':educaCourseHref(id)});
}
