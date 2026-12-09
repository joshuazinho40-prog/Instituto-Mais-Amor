// Cestas: registros manuais de entrega + cestas confirmadas na conclusão dos pedidos (CRM).
// Cada fonte guarda um fato diferente, então as duas são somadas sem repetir linhas.
const impactBasketRows=`SELECT data_ocorrencia,quantidade FROM registros_operacionais WHERE tipo='cesta'
 UNION ALL SELECT r.data_ocorrencia,r.quantidade FROM crm_realizacoes r JOIN crm_servicos s ON s.id=r.servico_id
 WHERE s.tipo='cesta' AND r.status='realizado' AND (r.agenda_id IS NULL OR EXISTS(SELECT 1 FROM op_agenda ag WHERE ag.id=r.agenda_id AND ag.situacao='realizado'))`;
async function impactResults(env){
 const [totais,{results:parcerias}]=await Promise.all([
  env.DB.prepare(`
  WITH apoios AS (
   SELECT a.id,a.cadastro_id,a.etapa,COALESCE('p:'||m.pessoa_id,'c:'||a.cadastro_id) AS pessoa
   FROM op_apoios a LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=a.cadastro_id WHERE a.formulario_geral=0
  )
  SELECT
   (SELECT count(*) FROM cadastros c WHERE c.tipo IN ('acolhimento','voluntariado','ajudante','parcerias','contato')
    AND (c.formulario_versao<>'' OR c.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11'))) AS cadastros,
   (SELECT count(DISTINCT pessoa) FROM apoios a WHERE a.etapa='concluido'
    OR EXISTS(SELECT 1 FROM crm_encaminhamentos e WHERE e.apoio_id=a.id AND e.status='concluido')) AS pessoas,
   (SELECT count(DISTINCT cadastro_id) FROM apoios a WHERE a.etapa NOT IN ('recebido','arquivado')
    OR (a.etapa='arquivado' AND EXISTS(SELECT 1 FROM crm_movimentos m WHERE m.apoio_id=a.id AND
      (m.tipo IN ('equipe_classificar_pedido','equipe_concluir_pedido','crm_concluir_pedido') OR m.texto LIKE 'Pedido enviado para análise.%')))) AS atendimentos,
   (SELECT COALESCE(sum(quantidade),0) FROM (${impactBasketRows}) cestas_unidas) AS cestas,
   (SELECT count(*) FROM op_voluntarios v WHERE ${crmVolunteerMembers}) AS voluntarios,
   (SELECT count(*) FROM acoes a JOIN projetos_publicos p ON p.id=a.projeto_publico_id WHERE a.publicada=1 AND p.publicada=1
    AND p.id=(SELECT valor FROM site_configuracoes WHERE chave='projeto_acoes_impacto')) AS acoes
  `).first(),
  env.DB.prepare('SELECT nome,logo FROM impacto_parcerias WHERE publicada=1 ORDER BY nome COLLATE NOCASE,id').all()
 ]);
 return {totais,parcerias};
}

async function impactManagement(req,env,path){
 if(path==='/api/admin/impacto/gestao'&&req.method==='GET'){
  const [baskets,partners,project]=await Promise.all([
   env.DB.prepare("SELECT id,cadastro_id,data_ocorrencia,quantidade,notas,descricao_tipo FROM registros_operacionais WHERE tipo='cesta' ORDER BY data_ocorrencia DESC,criado_em DESC,id LIMIT 12").all(),
   env.DB.prepare('SELECT id,nome,contribuicao,logo,publicada,versao FROM impacto_parcerias ORDER BY nome COLLATE NOCASE,id').all(),
   env.DB.prepare("SELECT p.id,p.titulo,p.publicada FROM projetos_publicos p JOIN site_configuracoes c ON c.chave='projeto_acoes_impacto' AND c.valor=p.id").first()
  ]);
  return json({cestas:baskets.results,parcerias:partners.results,projeto:project});
 }
 const base='/api/admin/impacto/parcerias';
 if(path===base+'/logo'&&req.method==='POST')return projectAdminApi(req,env,'/api/admin/projetos-site/capa');
 if(![base,base+'/excluir'].includes(path)||req.method!=='POST')return;
 let b;
 try{b=JSON.parse(new TextDecoder().decode(await boundedProjectBody(req,5000)));}
 catch(error){return json({error:error instanceof RangeError?'Dados da parceria muito longos.':'Informe os dados da parceria.'},error instanceof RangeError?413:400);}
 if(!b||typeof b.id!=='string'||!(/^[a-f0-9-]{36}$/.test(b.id)||/^historico-[a-f0-9]{4,1200}$/.test(b.id))
  ||!Number.isSafeInteger(b.versao)||b.versao<0)return json({error:'Confira o registro da parceria.'},400);
 const now=new Date().toISOString();
 if(path===base+'/excluir'){
  if(b.confirmacao!==b.id||b.versao<1)return json({error:'Confirme a parceria que deseja excluir.'},400);
  const [change]=await env.DB.batch([
   env.DB.prepare('DELETE FROM impacto_parcerias WHERE id=? AND versao=?').bind(b.id,b.versao),
   opsAudit(env,req,'excluir_parceria_impacto',b.id,now,' WHERE changes()=1')
  ]);
  if(!change.meta.changes)return json({error:'A parceria já foi excluída ou foi alterada. Atualize a lista antes de excluir.'},409);
  return json({ok:true,id:b.id});
 }
 if(!cleanText(b.nome,150,2)||!cleanText(b.contribuicao,350)||typeof b.publicada!=='boolean'
  ||(b.logo!=null&&(typeof b.logo!=='string'||!PROJECT_MEDIA.test(b.logo)
    ||!await env.DB.prepare('SELECT caminho FROM projetos_capas WHERE caminho=?').bind(b.logo).first()))){
  return json({error:'Confira o nome, os dados e a imagem escolhida para a parceria.'},400);
 }
 const name=b.nome.trim().replace(/\s+/g,' '),key=name.toLocaleLowerCase('pt-BR');
 const values=[name,key,b.contribuicao.trim(),b.publicada?1:0,now];
 const save=b.versao
  ?env.DB.prepare('UPDATE OR IGNORE impacto_parcerias SET nome=?,chave=?,contribuicao=?,publicada=?,atualizado_em=?,logo=CASE WHEN ? THEN ? ELSE logo END,versao=versao+1 WHERE id=? AND versao=?')
   .bind(...values,b.logo===undefined?0:1,b.logo??null,b.id,b.versao)
  :env.DB.prepare("INSERT OR IGNORE INTO impacto_parcerias(nome,chave,contribuicao,publicada,atualizado_em,logo,id) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM auditoria WHERE acao='excluir_parceria_impacto' AND registro_id=?)")
   .bind(...values,b.logo??null,b.id,b.id);
 const audit=opsAudit(env,req,'salvar_parceria_impacto',b.id,now,' WHERE changes()=1');
 const [result]=await env.DB.batch([save,audit]);
 if(!result.meta.changes){
  const same=!b.versao&&await env.DB.prepare('SELECT id FROM impacto_parcerias WHERE id=? AND chave=?').bind(b.id,key).first();
  if(!same)return json({error:'A parceria já existe ou foi alterada. Confira a lista antes de salvar.'},409);
 }
 return json({ok:true,id:b.id});
}

// Transparência: os mesmos critérios do painel de impacto, separados por ano.
// Só números agregados; nenhum nome, contato ou mensagem sai desta consulta.
async function impactYears(env){
 const year=new Date(Date.now()-3*3600000).getUTCFullYear();
 const queries={
  cadastros:`SELECT substr(c.criado_em,1,4) AS ano,count(*) AS total FROM cadastros c WHERE c.tipo IN ('acolhimento','voluntariado','ajudante','parcerias','contato')
   AND (c.formulario_versao<>'' OR c.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11')) GROUP BY substr(c.criado_em,1,4)`,
  pessoas:`SELECT substr(a.atualizado_em,1,4) AS ano,count(DISTINCT COALESCE('p:'||m.pessoa_id,'c:'||a.cadastro_id)) AS total FROM op_apoios a
   LEFT JOIN crm_cadastro_pessoas m ON m.cadastro_id=a.cadastro_id WHERE a.formulario_geral=0 AND (a.etapa='concluido'
   OR EXISTS(SELECT 1 FROM crm_encaminhamentos e WHERE e.apoio_id=a.id AND e.status='concluido')) GROUP BY substr(a.atualizado_em,1,4)`,
  cestas:`SELECT substr(data_ocorrencia,1,4) AS ano,COALESCE(sum(quantidade),0) AS total FROM (${impactBasketRows}) cestas_unidas GROUP BY substr(data_ocorrencia,1,4)`,
  voluntarios:`SELECT substr(v.criado_em,1,4) AS ano,count(*) AS total FROM op_voluntarios v WHERE v.etapa IN ('aprovado','vinculado','ativo') GROUP BY substr(v.criado_em,1,4)`,
  acoes:`SELECT substr(a.data_realizacao,1,4) AS ano,count(*) AS total FROM acoes a JOIN projetos_publicos p ON p.id=a.projeto_publico_id WHERE a.publicada=1 AND p.publicada=1
   AND p.id=(SELECT valor FROM site_configuracoes WHERE chave='projeto_acoes_impacto') GROUP BY substr(a.data_realizacao,1,4)`,
 };
 const keys=Object.keys(queries);
 const results=await Promise.all(keys.map(key=>env.DB.prepare(queries[key]).all()));
 const years={};
 results.forEach(({results:rows},i)=>{for(const row of rows){const ano=String(row.ano||'');if(!/^20\d\d$/.test(ano)||Number(ano)>year)continue;(years[ano]||={ano:Number(ano),cadastros:0,pessoas:0,cestas:0,voluntarios:0,acoes:0})[keys[i]]=Number(row.total)||0;}});
 if(!years[year])years[year]={ano:year,cadastros:0,pessoas:0,cestas:0,voluntarios:0,acoes:0};
 return{anos:Object.values(years).sort((a,b)=>b.ano-a.ano),ano_atual:year,
  criterio:'Cadastros recebidos contam os formulários enviados pelo site no ano. Pessoas alcançadas contam cada pessoa uma vez, no ano em que o apoio ou o encaminhamento foi concluído. Cestas somam os registros de entrega feitos pela equipe e as cestas confirmadas ao concluir pedidos. Voluntários contam quem foi aprovado, pelo ano da inscrição. Ações contam as ações publicadas, pelo ano em que aconteceram. O ano corrente ainda está em andamento.'};
}
