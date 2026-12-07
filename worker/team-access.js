const teamMembership = 'e.conta_id=? AND e.ativo=1 AND p.ativo=1 AND p.somente_agenda=0';
const teamActiveStaff = 'SELECT 1 FROM op_profissionais WHERE id=? AND ativo=1 AND somente_agenda=0';
const teamCaseFields = 'a.id,a.etapa,a.atualizado_em,c.nome,s.nome AS apoio,s.tipo AS tipo_apoio,s.unidade_medida,a.formulario_geral,a.destino_formulario,c.tipo,c.perfil';
const teamAssignedPermission = `EXISTS(SELECT 1 FROM equipe_acessos e JOIN op_profissionais p ON p.id=e.profissional_id
 WHERE e.profissional_id=op_apoios.profissional_id AND ${teamMembership})`;
const teamTriagePermission = `EXISTS(SELECT 1 FROM equipe_acessos e JOIN op_profissionais p ON p.id=e.profissional_id
 WHERE ${teamMembership} AND e.recebe_triagem=1)`;
const teamCaseFrom = ` FROM op_apoios a
  JOIN equipe_acessos e ON e.profissional_id=a.profissional_id
  JOIN op_profissionais p ON p.id=e.profissional_id
  JOIN cadastros c ON c.id=a.cadastro_id
  LEFT JOIN crm_apoio_detalhes d ON d.apoio_id=a.id
  LEFT JOIN crm_servicos s ON s.id=d.servico_id`;

async function readTeamMember(req, env) {
 const account = req.headers.get('oai-authenticated-user-id');
 if (!account) return null;
 const lookup = () => env.DB.prepare(`SELECT p.id,p.nome,e.recebe_triagem FROM equipe_acessos e
   JOIN op_profissionais p ON p.id=e.profissional_id WHERE ${teamMembership}`)
  .bind(account).first();
 const existing = await lookup();
 const email = req.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
 if (existing || !email) return existing;
 await env.DB.prepare(`UPDATE equipe_acessos SET conta_id=?
   WHERE email=? AND ativo=1 AND conta_id IS NULL
   AND NOT EXISTS(SELECT 1 FROM equipe_acessos WHERE conta_id=? AND ativo=1)
   AND EXISTS(SELECT 1 FROM op_profissionais
     WHERE id=equipe_acessos.profissional_id AND ativo=1 AND somente_agenda=0)`)
  .bind(account,email,account).run();
 return lookup();
}

async function manageTeamAccess(req, env, path, url) {
 if (path === '/api/admin/acessos-equipe' && req.method === 'GET') {
  const {pagina,limite,offset} = crmPagination(url);
  const search = crmText(url.searchParams.get('busca'),120,'a busca');
  const items = await crmAll(env,`SELECT p.id,p.nome,p.funcao,p.ativo AS profissional_ativo,p.email AS contato_profissional,e.email,e.ativo,
     e.conta_id IS NOT NULL AS vinculada,e.versao,e.recebe_triagem
     FROM op_profissionais p LEFT JOIN equipe_acessos e ON e.profissional_id=p.id
     WHERE p.somente_agenda=0 AND (p.ativo=1 OR e.ativo=1)
     AND (p.nome LIKE ? ESCAPE '\\' OR COALESCE(e.email,p.email) LIKE ? ESCAPE '\\')
     ORDER BY p.nome,p.id LIMIT ? OFFSET ?`,[crmLike(search),crmLike(search),limite+1,offset]);
  return json({items:items.slice(0,limite),pagina,mais:items.length>limite});
 }
 if (path === '/api/admin/acessos-equipe' && req.method === 'POST') {
  const body = await crmBody(req);
  const id = crmID(body.profissional_id,'o integrante',true);
  const active = body.ativo === true;
  crmAssert(active || body.ativo === false,'Confira a situação do acesso.');
  const email = active ? crmEmail(body.email) : '';
  const existing = await env.DB.prepare('SELECT * FROM equipe_acessos WHERE profissional_id=?').bind(id).first();
  const triage = crmBool(body.recebe_triagem,'a permissão de triagem',Boolean(existing?.ativo&&existing.recebe_triagem));
  crmAssert((body.versao || null) === (existing?.versao || null),'A permissão mudou. Atualize a lista.',409);
  if (active) {
   crmAssert(email && email !== ADMIN_EMAIL,'Informe o e-mail individual do integrante.');
   crmAssert(await env.DB.prepare(teamActiveStaff).bind(id).first(),'Escolha um integrante ativo da equipe.');
   crmAssert(!existing?.ativo || existing.email === email,'Revogue o acesso anterior para usar outro e-mail.',409);
   crmAssert(!await env.DB.prepare('SELECT 1 FROM equipe_acessos WHERE email=? AND ativo=1 AND profissional_id<>?').bind(email,id).first(),'Este e-mail já tem acesso.',409);
  } else {
   crmAssert(existing?.ativo,'O acesso já está revogado.',409);
  }
  const version = crypto.randomUUID();
  const now = new Date().toISOString();
  const write = active
   ? env.DB.prepare(`INSERT INTO equipe_acessos(profissional_id,email,ativo,versao,atualizado_em,recebe_triagem)
       SELECT ?,?,1,?,?,? WHERE EXISTS(${teamActiveStaff})
       AND NOT EXISTS(SELECT 1 FROM equipe_acessos WHERE email=? AND ativo=1 AND profissional_id<>?)
       ON CONFLICT(profissional_id) DO UPDATE SET email=excluded.email,ativo=1,
       conta_id=CASE WHEN equipe_acessos.email=excluded.email THEN equipe_acessos.conta_id END,
       versao=excluded.versao,atualizado_em=excluded.atualizado_em,recebe_triagem=excluded.recebe_triagem
       WHERE equipe_acessos.versao=?
       AND NOT EXISTS(SELECT 1 FROM equipe_acessos AS outra WHERE outra.ativo=1
         AND outra.conta_id=equipe_acessos.conta_id AND outra.profissional_id<>equipe_acessos.profissional_id
         AND equipe_acessos.email=excluded.email)`)
      .bind(id,email,version,now,triage,id,email,id,body.versao || '')
   : env.DB.prepare('UPDATE equipe_acessos SET ativo=0,recebe_triagem=0,versao=?,atualizado_em=? WHERE profissional_id=? AND versao=? AND ativo=1')
      .bind(version,now,id,body.versao);
  const audit = crmGuardedInsert(env,'auditoria',['id','ator','acao','registro_id','criado_em'],
   [crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),active?'equipe_liberar_acesso':'equipe_revogar_acesso',id,now],
   'EXISTS(SELECT 1 FROM equipe_acessos WHERE profissional_id=? AND versao=?)',[id,version]);
  const [result] = await env.DB.batch([write,audit]);
  crmAssert(result.meta.changes===1,'A permissão mudou ou essa conta já está vinculada. Atualize a lista.',409);
  return json({ok:true});
 }
}

async function handleTeamAccess(req, env, path, url) {
 if (path.startsWith('/api/admin/acessos-equipe')) {
  try { return await manageTeamAccess(req,env,path,url); }
  catch (error) {
   if (error instanceof CrmInputError) return json({error:error.message},error.status);
   throw error;
  }
 }
 if (!['/equipe','/equipe/','/equipe.html','/api/equipe','/api/equipe/pedidos','/api/equipe/triagem','/api/equipe/triagem/servicos'].includes(path)) return;
 const isPage = !path.startsWith('/api/');
 if (isPage && !['GET','HEAD'].includes(req.method)) return json({error:'Método não permitido.'},405);
 if (path === '/equipe/') return Response.redirect(url.origin+'/equipe',302);
 const account = req.headers.get('oai-authenticated-user-id');
 if (!account) return isPage
  ? Response.redirect(url.origin+(env.LOGIN_PATH||'/signin-with-chatgpt')+'?return_to=%2Fequipe',302)
  : json({error:env.LOGIN_PATH?'Entre com sua conta do Instituto.':'Entre com sua conta do ChatGPT.'},401);
 if (!['GET','HEAD'].includes(req.method) && !sameOrigin(req)) return json({error:'Origem não permitida.'},403);
 const owner = admin(req);
 const member = owner ? null : await readTeamMember(req,env);
 if (!owner && !member) return isPage
  ? new Response('Acesso restrito. Entre com a conta autorizada pelo Instituto.',{status:403,headers:{...safeHeaders,'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex'}})
  : json({error:'Acesso restrito à equipe autorizada.'},403);
 if (isPage) {
  return new Response(req.method==='HEAD'?null:projectAssetText('/equipe.html'),{headers:{
   ...safeHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':projectCsp,'X-Robots-Tag':'noindex, nofollow',
  }});
 }
 if (path === '/api/equipe') return req.method === 'GET'
  ? json({administracao:owner,nome:member?.nome,triagem:!!member?.recebe_triagem})
  : json({error:'Método não permitido.'},405);
 if (!member) return json({error:'Esta área lista os pedidos atribuídos aos integrantes.'},403);
 try {
  if(path.startsWith('/api/equipe/triagem')){
   crmAssert(member.recebe_triagem,'A Caixa de entrada requer autorização específica da administração.',403);
   if(path.endsWith('/servicos')&&req.method==='GET'){
    await crmEnsureSupportCatalog(env);
    const items=await crmAll(env,'SELECT id,nome,tipo,unidade_medida FROM crm_servicos WHERE ativo=1 AND '+teamTriagePermission+' ORDER BY nome',[account]);
    return json({items});
   }
   if(path==='/api/equipe/triagem'){
    const receipt=url.searchParams.get('id');
    if(req.method==='GET'&&!receipt)return json(await crmReceivedList(env,url,account));
    if(req.method==='POST'&&receipt)return await crmReceipt(req,env,receipt,account);
    if(req.method==='POST'){
     const body=await crmBody(req),complete=body.acao==='concluir';
     if(body.candidatura===true)return await crmReviewVolunteer(req,env,{cadastro_id:body.cadastro_id,decisao:'em_avaliacao'},{account,triage:true});
     if(body.formulario_geral===true)return await crmProcessGeneral(req,env,{...body,id:null},{account,triage:true});
     crmEnum(body.acao,['analisar','concluir'],'a ação de triagem');
     return await crmSaveCase(req,env,{iniciar_triagem:true,cadastro_id:body.cadastro_id,
      servico_id:body.servico_id,etapa:complete?'concluido':'em_analise',prioridade:'normal',
      ...(complete?{realizacao:body.realizacao}:{}),
     },account);
    }
   }
   return json({error:'Método não permitido.'},405);
  }
  if (path === '/api/equipe/pedidos' && req.method === 'GET' && !url.searchParams.has('id')) {
   const {pagina,limite,offset} = crmPagination(url);
   const items = await crmAll(env,'SELECT '+teamCaseFields+teamCaseFrom+` WHERE ${teamMembership}
     ORDER BY a.atualizado_em DESC,a.id LIMIT ? OFFSET ?`,[account,limite+1,offset]);
   return json({items:items.slice(0,limite),pagina,mais:items.length>limite});
  }
  const id = crmID(url.searchParams.get('id'),'o pedido',true);
  const item = await env.DB.prepare('SELECT '+teamCaseFields+',c.contato,a.proxima_acao'+teamCaseFrom+` WHERE ${teamMembership} AND a.id=?`)
   .bind(account,id).first();
  crmAssert(item,'Pedido não encontrado entre os seus acompanhamentos.',404);
  if (req.method==='POST') {
   const body=await crmBody(req);
   if(item.formulario_geral)return await crmProcessGeneral(req,env,{...body,id,acao:body.acao||'acompanhar',registro:body.registro??body.nota},{account});
   if(body.acao==='concluir')return await crmCloseCase(req,env,{...body,id},account);
   return await saveTeamProgress(req,env,account,item,body);
  }
  if (req.method==='GET') {
   const historico = await crmAll(env,`SELECT m.texto,m.criado_em FROM crm_movimentos m
     JOIN op_apoios a ON a.id=m.apoio_id
     JOIN equipe_acessos e ON e.profissional_id=a.profissional_id
     JOIN op_profissionais p ON p.id=e.profissional_id
     WHERE ${teamMembership} AND m.apoio_id=? AND (m.tipo IN ('equipe_registrar_andamento','equipe_concluir_pedido') OR a.formulario_geral=1)
     ORDER BY m.criado_em DESC,m.id LIMIT 30`,[account,id]);
   const pode_concluir=await crmHasRealization(env,id);
   const formulario=await env.DB.prepare('SELECT '+crmReceiptFields+teamCaseFrom+` WHERE ${teamMembership} AND a.id=?`)
    .bind(account,id).first();
   return json({item,historico,pode_concluir,formulario});
  }
  return json({error:'Método não permitido.'},405);
 } catch (error) {
  if (error instanceof CrmInputError) return json({error:error.message},error.status);
  throw error;
 }
}

async function saveTeamProgress(req, env, account, item, body) {
 const note = crmText(body.nota,600,'a atualização',3);
 crmAssert(body.atualizado_em===item.atualizado_em,'O pedido foi atualizado. Recarregue antes de salvar.',409);
 const early = ['recebido','em_acolhimento','em_analise'];
 const closed = ['concluido','arquivado'];
 crmAssert(!closed.includes(item.etapa),'Este pedido foi encerrado.',409);
 crmAssert(typeof body.em_analise==='boolean' && (!body.em_analise || early.includes(item.etapa)),'Confira a etapa do pedido.');
 const etapa = body.em_analise ? 'em_analise' : item.etapa;
 const now = new Date(Math.max(Date.now(),Date.parse(item.atualizado_em)+1)).toISOString();
 const result = await env.DB.batch([
  env.DB.prepare(`UPDATE op_apoios SET etapa=?,atualizado_em=? WHERE id=? AND atualizado_em=?
   AND ${teamAssignedPermission}`)
   .bind(etapa,now,item.id,item.atualizado_em,account),
  env.DB.prepare(`INSERT INTO crm_movimentos(id,apoio_id,tipo,texto,ator,criado_em)
   SELECT ?,?,'equipe_registrar_andamento',?,?,? WHERE changes()=1`)
   .bind(crypto.randomUUID(),item.id,body.em_analise?'Em análise. '+note:note,account,now),
  env.DB.prepare(`INSERT INTO auditoria(id,ator,acao,registro_id,criado_em)
   SELECT ?,?,'equipe_registrar_andamento',?,? WHERE changes()=1`)
   .bind(crypto.randomUUID(),account,item.id,now),
 ]);
 crmAssert(result[0].meta.changes===1,'O pedido ou seu acesso mudou. Atualize a lista.',409);
 return json({ok:true});
}
