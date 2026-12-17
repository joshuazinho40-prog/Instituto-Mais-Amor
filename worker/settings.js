const publicSettingKeys=['email','whatsapp','instagram','address','hours'];
const publicContactDefaults = /*PUBLIC_CONTACT_DEFAULTS*/{};
// Doações por Pix: a chave fica no banco (painel), nunca no código.
// O "Pix copia e cola" segue o padrão BR Code do Banco Central (EMV + CRC16).
const pixSettingKeys=['pix_chave','pix_nome','pix_cidade'];
const pixAscii=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 ]/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
function pixDigitsValid(d){
 if(!/^\d{14}$/.test(d)||/^(\d)\1+$/.test(d))return false;
 const check=len=>{let sum=0,weight=len-7;for(let i=0;i<len;i++){sum+=Number(d[i])*weight--;if(weight<2)weight=9;}const r=sum%11;return r<2?0:11-r;};
 return check(12)===Number(d[12])&&check(13)===Number(d[13]);
}
function cpfValid(d){if(!/^\d{11}$/.test(d)||/^(\d)\1+$/.test(d))return false;for(const len of [9,10]){let sum=0;for(let i=0;i<len;i++)sum+=Number(d[i])*(len+1-i);const r=(sum*10)%11%10;if(r!==Number(d[len]))return false;}return true;}
// Devolve {chave,tipo} ou {error}. CPF é recusado para não expor dado pessoal no site público.
function normalizePixKey(raw){
 const value=String(raw||'').trim();if(!value)return {chave:'',tipo:''};
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))return {chave:value.toLowerCase(),tipo:'aleatoria'};
 if(value.includes('@'))return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value.length<=77?{chave:value.toLowerCase(),tipo:'email'}:{error:'Informe uma chave Pix de e-mail válida.'};
 if(value.startsWith('+')){const phone='+'+value.replace(/\D/g,'');return /^\+55\d{10,11}$/.test(phone)?{chave:phone,tipo:'telefone'}:{error:'Informe o telefone da chave Pix como +55, DDD e número.'};}
 const digits=value.replace(/[.\-\/\s]/g,'');
 if(/^\d{14}$/.test(digits))return pixDigitsValid(digits)?{chave:digits,tipo:'cnpj'}:{error:'O CNPJ da chave Pix não é válido. Confira os números.'};
 if(/^\d{11}$/.test(digits))return cpfValid(digits)?{error:'Por segurança, o site não publica CPF. Use a chave do CNPJ do Instituto ou uma chave aleatória.'}:{error:'Chave Pix não reconhecida. Use CNPJ, e-mail, telefone com +55 ou chave aleatória.'};
 return {error:'Chave Pix não reconhecida. Use CNPJ, e-mail, telefone com +55 ou chave aleatória.'};
}
function pixCrc16(text){let crc=0xFFFF;for(const byte of new TextEncoder().encode(text)){crc^=byte<<8;for(let i=0;i<8;i++)crc=crc&0x8000?((crc<<1)^0x1021)&0xFFFF:(crc<<1)&0xFFFF;}return crc.toString(16).toUpperCase().padStart(4,'0');}
function pixPayload({chave,nome,cidade}){
 const f=(id,value)=>id+String(value.length).padStart(2,'0')+value;
 const body=f('00','01')+f('26',f('00','br.gov.bcb.pix')+f('01',chave))+f('52','0000')+f('53','986')+f('58','BR')+f('59',pixAscii(nome).slice(0,25))+f('60',pixAscii(cidade).slice(0,15))+f('62',f('05','***'))+'6304';
 return body+pixCrc16(body);
}
// Doações com cartão: link de pagamento criado no serviço escolhido (o site não recebe dados de cartão).
// Só aceita HTTPS de serviços conhecidos, para evitar link digitado errado ou página falsa.
const cardProviders=[
 [/^(mpago\.la|mpago\.li|link\.mercadopago\.com\.br|(www\.)?mercadopago\.com\.br)$/,'Mercado Pago'],
 [/^(www\.|sandbox\.)?asaas\.com$/,'Asaas'],
 [/^(pag\.ae|(www\.)?pagseguro\.uol\.com\.br|(www\.)?pagbank\.com\.br)$/,'PagBank'],
 [/^(buy|donate)\.stripe\.com$/,'Stripe'],
];
// Devolve {link,servico} ou {error}. Vazio = sem cartão.
function normalizeCardLink(raw){
 const value=String(raw||'').trim();if(!value)return {link:'',servico:''};
 let url;try{url=new URL(value);}catch{return {error:'Cole o link de pagamento completo, começando com https://.'};}
 if(url.protocol!=='https:'||url.username||url.password||url.port)return {error:'O link de pagamento precisa começar com https://.'};
 const provider=cardProviders.find(([host])=>host.test(url.hostname.toLowerCase()));
 if(!provider)return {error:'Use um link do Mercado Pago, Asaas, PagBank ou Stripe.'};
 if(url.pathname.length<2)return {error:'Esse endereço é a página inicial do serviço. Cole o link de pagamento da campanha.'};
 return {link:url.href,servico:provider[1]};
}
async function readPublicSettings(env) {
 const row = await env.DB.prepare('SELECT dados,atualizado_em FROM configuracao_site WHERE id=?').bind('contatos').first();
 const stored = row ? JSON.parse(row.dados) : {};
 return {
  email: stored.email || publicContactDefaults.email,
  whatsapp: stored.whatsapp || '',
  instagram: stored.instagram || publicContactDefaults.instagram,
  address: stored.address || publicContactDefaults.address || '',
  hours: stored.hours || '',
  pix: stored.pix_chave && stored.pix_nome && stored.pix_cidade ? {chave: stored.pix_chave, tipo: normalizePixKey(stored.pix_chave).tipo, nome: stored.pix_nome, cidade: stored.pix_cidade, copia_e_cola: pixPayload({chave: stored.pix_chave, nome: stored.pix_nome, cidade: stored.pix_cidade})} : null,
  cartao: stored.cartao_link && !normalizeCardLink(stored.cartao_link).error ? normalizeCardLink(stored.cartao_link) : null,
  google_verificacao: stored.google_verificacao || '',
  atualizado_em: row?.atualizado_em || null,
 };
}
async function handleSettingsPublic(req,env,path){if(path==='/api/configuracao-publica'&&req.method==='GET')return json(await readPublicSettings(env));if(path==='/api/campanhas')return handleCampaigns(req,env,path);}
async function handleSettingsAdmin(req,env,path){
 if(path.startsWith('/api/admin/campanhas'))return handleCampaigns(req,env,path);
 if(path==='/api/admin/integracoes'&&req.method==='GET')return json({contatos:await readPublicSettings(env),banco:'conectado',arquivos:env.BUCKET?'configurado':'indisponivel',notificacoes:'nao_configuradas'});
 if(path==='/api/admin/integracoes'&&req.method==='POST'){
  const raw=await req.text();if(raw.length>4000)return json({error:'Configuração muito longa.'},413);const b=JSON.parse(raw),clean={};
  for(const key of publicSettingKeys){if(typeof b[key]!=='string'||b[key].length>300)return json({error:'Confira os campos de contato.'},400);clean[key]=b[key].trim();}
  for(const key of pixSettingKeys){if(b[key]!==undefined&&(typeof b[key]!=='string'||b[key].length>100))return json({error:'Confira os campos do Pix.'},400);}
  const pixKey=normalizePixKey(b.pix_chave);if(pixKey.error)return json({error:pixKey.error},400);
  const pixName=pixAscii(b.pix_nome),pixCity=pixAscii(b.pix_cidade);
  if(pixKey.chave&&(!pixName||!pixCity))return json({error:'Para publicar o Pix, informe também o nome do recebedor e a cidade, como aparecem no banco.'},400);
  if(pixName.length>25||pixCity.length>15)return json({error:'O nome do recebedor pode ter até 25 letras e a cidade até 15.'},400);
  if(b.cartao_link!==undefined&&(typeof b.cartao_link!=='string'||b.cartao_link.length>300))return json({error:'Confira o link de pagamento com cartão.'},400);
  const card=normalizeCardLink(b.cartao_link);if(card.error)return json({error:card.error},400);clean.cartao_link=card.link;
  // Aceita o código ou a linha inteira que o Google Search Console mostra.
  if(b.google_verificacao!==undefined&&(typeof b.google_verificacao!=='string'||b.google_verificacao.length>300))return json({error:'Confira o código de verificação do Google.'},400);
  const googleCode=String(b.google_verificacao||'').trim(),googleToken=(/content=["']([^"']+)["']/.exec(googleCode)?.[1]||googleCode).trim();
  if(googleToken&&!/^[A-Za-z0-9_-]{20,100}$/.test(googleToken))return json({error:'Cole o código de verificação do Google Search Console (método Tag HTML).'},400);
  clean.google_verificacao=googleToken;
  clean.pix_chave=pixKey.chave;clean.pix_nome=pixKey.chave?pixName:'';clean.pix_cidade=pixKey.chave?pixCity:'';
  if(clean.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email))return json({error:'Informe um e-mail válido.'},400);
  clean.whatsapp=clean.whatsapp.replace(/[\s()+-]/g,'');if(clean.whatsapp&&!/^\d{10,15}$/.test(clean.whatsapp))return json({error:'Informe o WhatsApp com país e DDD, somente números.'},400);
  if(clean.instagram&&!/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/.test(clean.instagram))return json({error:'Informe o link HTTPS oficial do Instagram.'},400);
  const now=new Date().toISOString();await env.DB.batch([env.DB.prepare('INSERT INTO configuracao_site(id,dados,atualizado_em) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET dados=excluded.dados,atualizado_em=excluded.atualizado_em').bind('contatos',JSON.stringify(clean),now),env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),'atualizar_canais_oficiais','contatos',now)]);return json({ok:true});
 }
}

// Campanhas com meta: guardadas em configuracao_site (id 'campanhas'), sem tabela nova.
// O valor alcançado é registrado pela equipe; o site não soma doações sozinho.
const campaignUnits={reais:'reais',cestas:'cestas básicas',itens:'itens'};
async function readCampaigns(env){const row=await env.DB.prepare('SELECT dados,atualizado_em FROM configuracao_site WHERE id=?').bind('campanhas').first();let items=[];try{items=row?JSON.parse(row.dados):[];}catch{items=[];}return{items:Array.isArray(items)?items:[],versao:row?.atualizado_em||''};}
function publicCampaign(c){return{id:c.id,titulo:c.titulo,descricao:c.descricao,unidade:c.unidade,unidade_rotulo:campaignUnits[c.unidade],meta:c.meta,alcancado:c.alcancado,percentual:Math.min(100,Math.floor(c.alcancado*100/c.meta)),prazo:c.prazo||'',atualizado_em:c.atualizado_em};}
function cleanCampaign(b){
 const fail=message=>{throw Object.assign(new Error(message),{status:400});};
 const text=(v,max,min,label)=>{if(typeof v!=='string'||v.trim().length<min||v.length>max)fail('Confira '+label+'.');return v.trim();};
 const number=(v,label)=>{const n=Number(v);if(!Number.isFinite(n)||n<0||n>100000000||Math.round(n)!==n)fail('Informe '+label+' em números inteiros.');return n;};
 const unidade=Object.hasOwn(campaignUnits,b.unidade)?b.unidade:fail('Escolha a unidade da meta.');
 const meta=number(b.meta,'a meta');if(meta<1)fail('A meta precisa ser maior que zero.');
 const prazo=b.prazo?String(b.prazo):'';if(prazo&&!/^\d{4}-\d{2}-\d{2}$/.test(prazo))fail('Confira a data final.');
 return{titulo:text(b.titulo,80,3,'o nome da campanha (3 a 80 letras)'),descricao:text(b.descricao??'',300,0,'a descrição (até 300 letras)'),unidade,meta,alcancado:number(b.alcancado??0,'o valor alcançado'),prazo,ativa:b.ativa===true};
}
async function handleCampaigns(req,env,path){
 if(path==='/api/campanhas'&&req.method==='GET'){const today=new Date(Date.now()-3*3600000).toISOString().slice(0,10);const {items}=await readCampaigns(env);return json({campanhas:items.filter(c=>c.ativa&&c.meta>0&&(!c.prazo||c.prazo>=today)).map(publicCampaign)});}
 if(path==='/api/admin/campanhas'&&req.method==='GET')return json(await readCampaigns(env));
 if((path==='/api/admin/campanhas'||path==='/api/admin/campanhas/excluir')&&req.method==='POST'){
  const raw=await req.text();if(raw.length>4000)return json({error:'Campanha muito longa.'},413);let b;try{b=JSON.parse(raw);}catch{return json({error:'Dados inválidos.'},400);}
  const current=await readCampaigns(env);if(typeof b.versao!=='string'||b.versao!==current.versao)return json({error:'As campanhas mudaram em outra tela. Recarregue antes de salvar.'},409);
  const now=new Date().toISOString();let items=current.items,id=b.id,acao;
  if(path.endsWith('/excluir')){if(!items.some(c=>c.id===id))return json({error:'Campanha não encontrada.'},404);items=items.filter(c=>c.id!==id);acao='excluir_campanha';}
  else{let clean;try{clean=cleanCampaign(b);}catch(error){return json({error:error.message},error.status||400);}
   if(id){const old=items.find(c=>c.id===id);if(!old)return json({error:'Campanha não encontrada.'},404);items=items.map(c=>c.id===id?{...c,...clean,atualizado_em:now}:c);acao='atualizar_campanha';}
   else{if(items.length>=12)return json({error:'Limite de 12 campanhas. Exclua uma antiga antes.'},400);id=crypto.randomUUID();items=[{id,...clean,criado_em:now,atualizado_em:now},...items];acao='criar_campanha';}}
  const write=current.versao?env.DB.prepare('UPDATE configuracao_site SET dados=?,atualizado_em=? WHERE id=? AND atualizado_em=?').bind(JSON.stringify(items),now,'campanhas',current.versao):env.DB.prepare('INSERT INTO configuracao_site(id,dados,atualizado_em) VALUES(?,?,?)').bind('campanhas',JSON.stringify(items),now);
  const result=await write.run().catch(()=>null);if(!result)return json({error:'As campanhas mudaram em outra tela. Recarregue antes de salvar.'},409);
  if(current.versao&&!result?.meta?.changes)return json({error:'As campanhas mudaram em outra tela. Recarregue antes de salvar.'},409);
  await env.DB.prepare('INSERT INTO auditoria(id,ator,acao,registro_id,criado_em) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('oai-authenticated-user-id'),acao,id,now).run();
  return json({ok:true,id,versao:now});
 }
}
