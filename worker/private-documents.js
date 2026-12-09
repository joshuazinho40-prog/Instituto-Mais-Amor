// This module is called only inside the server's existing administrator boundary.
// The build embeds these files separately from the public static asset map.
const privateDocuments=/*PRIVATE_DOCUMENTS*/{};
const institutionalStatute='institucional/estatuto-social.pdf';
async function privateStoredStatute(env){
 if(!env.LOGIN_PATH||!env.BUCKET||privateDocuments['estatuto-social'])return null;
 // A storage hiccup must not take the whole admin refresh down with it.
 const object=await env.BUCKET.head(institutionalStatute).catch(()=>null);
 if(!object?.size)return null;
 return {id:'estatuto-social',titulo:'Estatuto social e modelo de ata',descricao:'Documento interno do Instituto.',nome:'Estatuto Social - Instituto Mais Amor.pdf',
  mime:'application/pdf',tamanho:object.size};
}
async function privateDocumentCatalog(env){
 const uploaded=await env.DB.prepare('SELECT id,titulo,descricao,nome,mime,tamanho,criado_em,atualizado_em FROM anexos ORDER BY atualizado_em DESC LIMIT 200').all();
 const statute=await privateStoredStatute(env);
 const institutional=Object.entries(privateDocuments).map(([id,document])=>({id,...document.metadata}));
 if(statute)institutional.push(statute);
 return {items:[...institutional.map(({id,...document})=>({id,...document,origem:'institucional',consulta:'/api/admin/documentos/'+id,download:'/api/admin/documentos/'+id+'?download=1'})),...uploaded.results.map(row=>({...row,origem:'anexo',publico:0,consulta:'/api/anexos/'+row.id,download:'/api/anexos/'+row.id+'?download=1'}))]};
}
async function privateDocumentResponse(req,env,path,url){
 if(path==='/api/admin/documentos'&&req.method==='GET')return json(await privateDocumentCatalog(env));
 if(!path.startsWith('/api/admin/documentos/'))return;
 if(!['GET','HEAD'].includes(req.method))return json({error:'Método não permitido.'},405);
 const id=path.slice('/api/admin/documentos/'.length),document=Object.hasOwn(privateDocuments,id)?privateDocuments[id]:null;
 const metadata=document?.metadata||(id==='estatuto-social'&&await privateStoredStatute(env));
 if(!metadata)return json({error:'Documento não encontrado.'},404);
 const body=req.method==='HEAD'?null:document?Uint8Array.from(atob(document.data),c=>c.charCodeAt(0)):(await env.BUCKET.get(institutionalStatute))?.body;
 if(!body&&req.method!=='HEAD')return json({error:'Documento não encontrado.'},404);
 return new Response(body,{headers:{...safeHeaders,'Content-Type':metadata.mime,'Content-Length':String(metadata.tamanho),'Content-Disposition':(url.searchParams.get('download')==='1'?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(metadata.nome),'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox"}});
}
