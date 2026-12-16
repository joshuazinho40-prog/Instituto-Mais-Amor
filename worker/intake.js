// Shared option values are inserted by the build; all structured answers stay private.
const intakeOptions=/*INTAKE_OPTIONS*/{};
function intakeValidate(body){
 const fail=message=>{throw new Error(message);};
 const blank={email:'',perfil:'',regiao:'',canal_retorno:'',horario_retorno:'',formulario_versao:'',dados_formulario:'{}'};
 if(body.formulario_versao===undefined&&body.perfil===undefined&&body.dados_formulario===undefined)return blank;
 if(![intakeOptions.version,intakeOptions.previousVersion,intakeOptions.legacyRecipientVersion].includes(body.formulario_versao))fail('Atualize a página para usar a versão atual do formulário.');
 if(!Object.hasOwn(intakeOptions.profiles,body.perfil)||intakeOptions.profiles[body.perfil].type!==body.tipo)fail('Escolha um perfil válido para este cadastro.');
 const text=(value,max,min,label)=>{if(typeof value!=='string'||value.length>max||value.trim().length<min)fail('Confira '+label+'.');return value.trim();};
 const pick=(value,options,label)=>{if(typeof value!=='string'||!Object.hasOwn(options,value))fail('Selecione '+label+'.');return value;};
 const data=body.dados_formulario;
 if(!data||typeof data!=='object'||Array.isArray(data))fail('Confira as respostas do formulário.');
 const answers={};
 const single=(key,options)=>answers[key]=pick(data[key],options,intakeOptions.fieldLabels[key].toLowerCase());
 const multi=(key,options)=>{const value=data[key];if(!Array.isArray(value)||value.length<1||value.length>Object.keys(options).length||value.some(v=>typeof v!=='string'||!Object.hasOwn(options,v))||new Set(value).size!==value.length)fail('Selecione '+intakeOptions.fieldLabels[key].toLowerCase()+'.');answers[key]=value;};
 const region=text(body.regiao,100,['contato','parceiro'].includes(body.perfil)?0:2,'a cidade ou região');
 const channel=pick(body.canal_retorno,intakeOptions.channels,'como prefere receber o retorno');
 if(channel==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contato))fail('Informe um e-mail para receber o retorno por e-mail.');
 if(channel!=='email'&&(!/^\+?[\d\s()\-]{10,25}$/.test(body.contato)||body.contato.replace(/\D/g,'').length<10||body.contato.replace(/\D/g,'').length>15))fail('Informe um telefone com DDD para receber o retorno por WhatsApp ou ligação.');
 let email=channel==='email'?body.contato.trim():'';
 if(channel!=='email'&&body.email!==undefined){if(typeof body.email!=='string'||body.email.length>150)fail('Confira o e-mail.');email=body.email.trim();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Informe um e-mail válido, como voce@exemplo.com.');if(!email&&body.perfil!=='receber_apoio')fail('Informe seu e-mail para a equipe poder responder.');}
 const time=body.horario_retorno===''?'':pick(body.horario_retorno,intakeOptions.contactTimes,'o melhor horário para retorno');
 if(body.perfil==='voluntario'){
  multi('areas_interesse',intakeOptions.areas);single('forma_participacao',intakeOptions.participation);multi('dias_disponiveis',intakeOptions.days);multi('turnos_disponiveis',intakeOptions.shifts);single('frequencia_voluntariado',intakeOptions.volunteerFrequency);
  answers.habilidades=text(data.habilidades??'',400,0,'as habilidades');
  if(body.formulario_versao===intakeOptions.version||Object.hasOwn(data,'profissao'))
   answers.profissao=text(data.profissao??'',100,0,'a profissão ou ocupação');
  if(body.formulario_versao===intakeOptions.version||Object.hasOwn(data,'motivacao'))
   answers.motivacao=text(data.motivacao,400,10,'o motivo para participar (de 10 a 400 caracteres)');

 }else if(body.perfil==='ajudante'){
  multi('formas_ajuda',intakeOptions.helpTypes);single('frequencia_ajuda',intakeOptions.helpFrequency);single('entrega',intakeOptions.delivery);
 }else if(body.perfil==='receber_apoio'){
  if(body.formulario_versao===intakeOptions.version&&data.destinatario==='familia')fail('Selecione a pessoa para quem você está buscando apoio.');
  single('destinatario',intakeOptions.recipients);single('apoio_principal',intakeOptions.supportTypes);
 }else if(body.perfil==='parceiro'){
  single('tipo_parceria',intakeOptions.partnerTypes);text(body.organizacao,150,2,'o nome da organização ou iniciativa');
 }else single('assunto',intakeOptions.subjects);
 if(Object.keys(data).some(key=>!Object.hasOwn(answers,key)))fail('O formulário contém respostas de outro perfil. Confira sua escolha.');
 text(body.mensagem??'',600,body.perfil==='voluntario'?0:10,'a descrição (de 10 a 600 caracteres)');
 return {email,perfil:body.perfil,regiao:region,canal_retorno:channel,horario_retorno:time,formulario_versao:body.formulario_versao,dados_formulario:JSON.stringify(answers)};
}
async function handleIntakeAdmin(req,env,path,url){
 if(path!=='/api/admin/formularios'||req.method!=='GET')return;
 const type=(url.searchParams.get('tipo')||'').slice(0,30),state=(url.searchParams.get('situacao')||'').slice(0,30),region=(url.searchParams.get('regiao')||'').trim().slice(0,100),interest=(url.searchParams.get('interesse')||'').slice(0,100),search=(url.searchParams.get('busca')||'').trim().slice(0,100),page=Math.max(1,Math.min(10000,Math.floor(Number(url.searchParams.get('pagina'))||1)));
 const interestFilter=env.NORMALIZED_DATA
  ?'SELECT 1 FROM cadastro_opcoes opcao WHERE opcao.cadastro_id=c.id AND opcao.codigo=?'
  :"SELECT 1 FROM json_tree(CASE WHEN json_valid(c.dados_formulario) THEN c.dados_formulario ELSE '{}' END) WHERE atom=?";
 const where=`WHERE c.tipo IN ('voluntariado','ajudante','acolhimento','parcerias','contato') AND (?='' OR c.tipo=?) AND (?='' OR c.situacao=?) AND (?='' OR c.regiao LIKE ?) AND (?='' OR EXISTS (${interestFilter})) AND (?='' OR c.nome LIKE ? OR c.contato LIKE ? OR c.email LIKE ? OR c.organizacao LIKE ?)`;
 const args=[type,type,state,state,region,'%'+region+'%',interest,interest,search,...Array(4).fill('%'+search+'%')];
 const rows=await env.DB.prepare('SELECT c.* FROM cadastros c '+where+' ORDER BY c.criado_em DESC,c.id LIMIT 30 OFFSET ?').bind(...args,(page-1)*30).all();
 const count=await env.DB.prepare('SELECT count(*) AS total FROM cadastros c '+where).bind(...args).first();
 const totals=await env.DB.prepare("SELECT tipo,situacao,count(*) AS total FROM cadastros WHERE tipo IN ('voluntariado','ajudante','acolhimento','parcerias','contato') GROUP BY tipo,situacao").all();
 return json({items:rows.results,total:count.total,pagina:page,por_pagina:30,totais:totals.results});
}
