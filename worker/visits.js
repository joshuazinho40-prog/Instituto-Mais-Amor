// Visitas do site: contagem por dia, sem cookies e sem guardar IP, endereço,
// navegador detalhado ou qualquer identificador da pessoa. Só totais.
const VISIT_EVENTS={pagina:'Páginas vistas',doar:'Cliques em Doar',acolhimento:'Cliques em Pedir acolhimento',voluntario:'Cliques em Voluntariado',contato:'Cliques em Contato',whatsapp:'Cliques no WhatsApp',instagram:'Cliques no Instagram',aula:'Aulas assistidas',compartilhar:'Postagens compartilhadas'};
const VISIT_ORIGINS=[
 [/(^|\.)google\.[a-z.]+$|^com\.google\./,'Google'],[/(^|\.)bing\.com$/,'Bing'],
 [/(^|\.)instagram\.com$/,'Instagram'],[/(^|\.)(facebook\.com|fb\.com|fb\.me)$/,'Facebook'],
 [/(^|\.)(whatsapp\.com|wa\.me)$/,'WhatsApp'],[/(^|\.)(t\.co|x\.com|twitter\.com)$/,'X (Twitter)'],
 [/(^|\.)linkedin\.com$/,'LinkedIn'],[/(^|\.)(youtube\.com|youtu\.be)$/,'YouTube'],[/(^|\.)tiktok\.com$/,'TikTok'],
 [/(^|\.)(duckduckgo\.com|yahoo\.com|ecosia\.org|yandex\.[a-z]+)$/,'Outros buscadores'],
];
const VISIT_CAMPAIGNS=[[/^(ig|insta|instagram)/,'Instagram'],[/^(fb|facebook)/,'Facebook'],[/^(wpp|zap|whats|wa$)/,'WhatsApp'],[/^(qr|qrcode)/,'QR code'],[/^(email|e-mail|newsletter)/,'E-mail'],[/^google/,'Google']];
const visitDay=(offset=0)=>new Date(Date.now()-10800000-offset*86400000).toISOString().slice(0,10);
function visitOrigin(ref,utm,host){
 const campaign=String(utm||'').toLowerCase().normalize('NFD').replace(/[^a-z0-9_-]/g,'').slice(0,30);
 if(campaign)return VISIT_CAMPAIGNS.find(([pattern])=>pattern.test(campaign))?.[1]||'Campanha: '+campaign;
 let hostname='';try{const u=new URL(String(ref||''));hostname=u.protocol==='android-app:'?u.hostname:u.hostname;}catch{}
 hostname=hostname.toLowerCase().replace(/^(www\.|m\.|l\.|lm\.)/,'');
 if(!hostname)return 'Direto ou aplicativo';
 if(hostname===String(host||'').toLowerCase().replace(/^www\./,''))return 'Navegação no site';
 return VISIT_ORIGINS.find(([pattern])=>pattern.test(hostname))?.[1]||('Outros sites: '+hostname.slice(0,60));
}
// Só páginas públicas que existem; o resto não é contado.
function visitPath(raw){
 let path=String(raw||'').split(/[?#]/)[0];
 if(path==='/index.html'||path==='/index')path='/';
 if(path!=='/'&&!/^\/[a-z0-9-]{1,140}(\.html)?$/.test(path))return '';
 if(path!=='/'&&!path.endsWith('.html'))path+='.html';
 if(path==='/'||/^\/(projeto-\d{1,6}|acoes|noticias|educa|certificado|(?:curso|cartilha)-[a-z0-9-]{1,80})\.html$/.test(path)||/^\/acao-[a-z0-9-]+-[a-f0-9-]{36}\.html$/.test(path))return path;
 if(/^\/(admin|admin-pedidos|entrar|equipe|404)/.test(path))return '';
 return assets[path]?.type?.startsWith('text/html')?path:'';
}
function visitDevice(ua){return /iPad|Tablet/i.test(ua)?'tablet':/Mobi|Android|iPhone/i.test(ua)?'celular':'computador';}
const visitBot=/bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch/i;

async function handleVisitPublic(req,env,url){
 if(url.pathname!=='/api/visita')return null;
 if(req.method!=='POST')return json({error:'Método não permitido.'},405);
 if(!sameOrigin(req))return new Response(null,{status:204,headers:safeHeaders});
 const ua=req.headers.get('User-Agent')||'';
 if(!ua||visitBot.test(ua)||req.headers.get('Sec-GPC')==='1'||req.headers.get('DNT')==='1')return new Response(null,{status:204,headers:safeHeaders});
 const raw=await req.text();if(raw.length>1500)return new Response(null,{status:204,headers:safeHeaders});
 let b;try{b=JSON.parse(raw);}catch{return new Response(null,{status:204,headers:safeHeaders});}
 const path=visitPath(b?.p),event=Object.hasOwn(VISIT_EVENTS,b?.e)?b.e:'';
 if(!path||!event)return new Response(null,{status:204,headers:safeHeaders});
 // Limite por conexão a cada 10 minutos; a chave é um resumo que muda e expira, sem o IP.
 const slot=Math.floor(Date.now()/600000),ip=req.headers.get('CF-Connecting-IP')||'unknown';
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('visita:'+ip+':'+slot));
 const key='v'+Array.from(new Uint8Array(digest).slice(0,12),v=>v.toString(16).padStart(2,'0')).join('');
 const hit=await env.DB.prepare('INSERT INTO limites(chave,quantidade,expira_em) VALUES(?,1,?) ON CONFLICT(chave) DO UPDATE SET quantidade=limites.quantidade+1 RETURNING quantidade').bind(key,Date.now()+1200000).first();
 if(hit.quantidade>150)return new Response(null,{status:204,headers:safeHeaders});
 const origin=event==='pagina'?visitOrigin(b.r,b.u,url.hostname):'';
 await env.DB.prepare('INSERT INTO visitas_diarias(dia,caminho,origem,evento,dispositivo,total) VALUES(?,?,?,?,?,1) ON CONFLICT(dia,caminho,origem,evento,dispositivo) DO UPDATE SET total=visitas_diarias.total+1')
  .bind(visitDay(),path,origin,event,visitDevice(ua)).run();
 return new Response(null,{status:204,headers:safeHeaders});
}

async function visitTitle(env,path){
 if(path==='/')return 'Página inicial';
 const post=/^\/acao-[a-z0-9-]+-([a-f0-9-]{36})\.html$/.exec(path);
 if(post){const row=await env.DB.prepare('SELECT titulo FROM acoes WHERE id=?').bind(post[1]).first();return row?row.titulo:'Postagem retirada do site';}
 const project=/^\/projeto-(\d+)\.html$/.exec(path);
 if(project){const row=await env.DB.prepare('SELECT titulo FROM projetos_publicos WHERE id=?').bind(project[1]).first();if(row)return 'Projeto: '+row.titulo;}
 if(path==='/educa.html')return 'Projeto: Mais Amor Educa';
 if(path==='/certificado.html')return 'Conferir certificado';
 const course=/^\/curso-(.+)\.html$/.exec(path);if(course){const c=(await readEducaCourses(env)).items.find(c=>c.id===course[1]);return c?'Curso: '+c.titulo:'Curso retirado do site';}
 const book=/^\/cartilha-(.+)\.html$/.exec(path);if(book){const b=EDUCA_CONTENT.cartilhas.find(b=>b.id===book[1]);if(b)return 'Cartilha: '+b.titulo;}
 if(path==='/acoes.html')return 'Ações e novidades';
 if(path==='/noticias.html')return 'Notícias (Mais Amor News)';
 try{const title=/<title>([^<|]+)/.exec(projectAssetText(path))?.[1]?.trim();if(title)return title;}catch{}
 return path;
}

async function handleVisitsAdmin(req,env,path,url){
 if(path!=='/api/admin/visitas')return null;
 if(req.method!=='GET')return json({error:'Método não permitido.'},405);
 const days=[7,30,90,365].includes(Number(url.searchParams.get('dias')))?Number(url.searchParams.get('dias')):30;
 const since=visitDay(days-1),before=visitDay(days*2-1);
 await env.DB.prepare('DELETE FROM visitas_diarias WHERE dia<?').bind(visitDay(800)).run();
 const all=async(sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results.map(row=>({...row,total:Number(row.total)}));
 const sum=async(sql,...args)=>Number((await env.DB.prepare(sql).bind(...args).first())?.total||0);
 const pages=await all("SELECT caminho,SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND dia>=? GROUP BY caminho ORDER BY total DESC,caminho LIMIT 12",since);
 for(const page of pages)page.titulo=await visitTitle(env,page.caminho);
 const byDay=await all("SELECT dia,SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND dia>=? GROUP BY dia ORDER BY dia",since);
 const filled=[];for(let i=days-1;i>=0;i--){const day=visitDay(i);filled.push({dia:day,total:byDay.find(row=>row.dia===day)?.total||0});}
 const events=await all("SELECT evento,SUM(total) AS total FROM visitas_diarias WHERE evento<>'pagina' AND dia>=? GROUP BY evento ORDER BY total DESC",since);
 return json({
  dias:days,desde:since,ate:visitDay(),
  total:await sum("SELECT SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND dia>=?",since),
  anterior:await sum("SELECT SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND dia>=? AND dia<?",before,since),
  por_dia:filled,paginas:pages,
  origens:await all("SELECT origem,SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND origem<>'Navegação no site' AND dia>=? GROUP BY origem ORDER BY total DESC,origem LIMIT 10",since),
  dispositivos:await all("SELECT dispositivo,SUM(total) AS total FROM visitas_diarias WHERE evento='pagina' AND dia>=? GROUP BY dispositivo ORDER BY total DESC",since),
  acoes:Object.keys(VISIT_EVENTS).filter(key=>key!=='pagina').map(key=>({evento:key,nome:VISIT_EVENTS[key],total:events.find(row=>row.evento===key)?.total||0})),
 });
}

// Toda página pública sai com endereço oficial, dados de compartilhamento,
// a verificação do Google (quando configurada) e o contador de visitas.
async function publicSeoResponse(req,env,response){
 const url=new URL(req.url),type=response.headers.get('Content-Type')||'';
 if(req.method!=='GET'||response.status!==200||!type.startsWith('text/html'))return response;
 if(/^\/(admin|admin-pedidos|entrar|equipe)/.test(url.pathname)||(response.headers.get('X-Robots-Tag')||'').includes('noindex'))return response;
 let html=await response.text(),head='';
 const path=url.pathname==='/index.html'?'/':url.pathname,canonical=url.origin+path;
 const has=pattern=>pattern.test(html);
 if(!has(/<link rel="canonical"/))head+='<link rel="canonical" href="'+projectEscape(canonical)+'">';
 if(!has(/property="og:url"/))head+='<meta property="og:url" content="'+projectEscape(canonical)+'">';
 if(!has(/property="og:site_name"/))head+='<meta property="og:site_name" content="Instituto Mais Amor">';
 if(!has(/property="og:locale"/))head+='<meta property="og:locale" content="pt_BR">';
 if(!has(/property="og:image"/))head+='<meta property="og:image" content="'+url.origin+'/assets/compartilhar-instituto.jpg"><meta property="og:image:alt" content="Crianças sorrindo com a camiseta do Instituto Mais Amor">';
 if(!has(/name="twitter:card"/))head+='<meta name="twitter:card" content="summary_large_image">';
 try{
  const row=await env.DB.prepare('SELECT dados FROM configuracao_site WHERE id=?').bind('contatos').first();
  const token=row?JSON.parse(row.dados).google_verificacao:'';
  if(token&&/^[A-Za-z0-9_-]{20,100}$/.test(token))head+='<meta name="google-site-verification" content="'+token+'">';
 }catch{}
 if(!has(/src="\/?visitas\.js"/))head+='<script type="module" src="/visitas.js"></script>';
 if(head)html=html.replace('</head>',()=>head+'</head>');
 const headers=new Headers(response.headers);headers.delete('Content-Length');
 return new Response(html,{status:200,headers});
}
