export function initIntegrationsAdmin(){
 const form=document.querySelector('#institutional-settings-form'),message=document.querySelector('#settings-feedback'),status=document.querySelector('#integration-status');let dirty=false;form.addEventListener('input',()=>dirty=true);
 async function request(data){const response=await fetch('/api/admin/integracoes',data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),body=await response.json();if(!response.ok)throw Error(body.error||'Não foi possível consultar a configuração.');return body;}
 function el(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
 async function refresh(){try{const data=await request();if(!dirty)for(const key of ['email','whatsapp','instagram','address','hours'])form.elements[key].value=data.contatos[key]||'';if(!dirty){const pix=data.contatos.pix;form.elements.pix_chave.value=pix?.chave||'';form.elements.pix_nome.value=pix?.nome||'';form.elements.pix_cidade.value=pix?.cidade||'';form.elements.cartao_link.value=data.contatos.cartao?.link||'';if(form.elements.google_verificacao)form.elements.google_verificacao.value=data.contatos.google_verificacao||'';}const items=[['Banco de dados','Conectado','Esta consulta foi respondida pelo banco do site.'],['Arquivos',data.arquivos==='configurado'?'Configurado':'Indisponível','Os arquivos são guardados no armazenamento da hospedagem.'],['WhatsApp',data.contatos.whatsapp?'Contato configurado':'Número não informado','Link para conversa. Não há envio automático.'],['Doações por Pix',data.contatos.pix?'Pix publicado':'Em breve',data.contatos.pix?'A página Doar mostra o QR Code e o copia e cola. Confira o recebedor no app do banco.':'Sem chave Pix. A página Doar mostra que as doações em dinheiro abrem em breve.'],['Doações com cartão',data.contatos.cartao?'Link publicado':'Não configurado',data.contatos.cartao?'O botão da página Doar leva ao '+data.contatos.cartao.servico+'. Teste o link antes de divulgar.':'Sem link de pagamento. O botão de cartão fica escondido.'],['Google Search Console',data.contatos.google_verificacao?'Código publicado':'Não configurado',data.contatos.google_verificacao?'A verificação está no site. Confirme no Search Console e envie o sitemap.xml.':'Cole o código de verificação para cadastrar o site no Google.'],['E-mail',data.contatos.email?'Contato configurado':'E-mail não informado','Endereço para contato. Não há serviço de disparos.'],['Notificações automáticas','Não configuradas','Exigem serviço e credenciais reais.'],['Agenda e equipe','Gestão interna','O cadastro de profissional não cria uma conta de acesso.']];const root=document.querySelector('#integration-cards');root.replaceChildren();for(const[title,value,description]of items){const card=document.createElement('article');card.className='metric-card';card.append(el('span',title),el('h3',value),el('small',description));root.append(card);}status.textContent='Configuração consultada às '+new Date().toLocaleTimeString('pt-BR');}catch(error){status.textContent=error.message;}}
 document.querySelector('#integration-refresh').onclick=refresh;form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity())return;const button=form.querySelector('button');button.disabled=true;message.textContent='Salvando…';try{await request(Object.fromEntries(new FormData(form)));dirty=false;message.textContent='Contatos salvos. A página pública consulta esta configuração ao abrir.';await refresh();window.dispatchEvent(new Event('admin-data-updated'));}catch(error){message.textContent=error.message;}finally{button.disabled=false;}};const campaigns=initCampaignsAdmin();return{refresh:async()=>{await refresh();await campaigns?.refresh();}};
}

// Campanhas com meta (painel → Integrações). Barra pública em campanhas.js.
export function initCampaignsAdmin(){
 const root=document.querySelector('#campanhas-panel');if(!root)return null;
 const list=root.querySelector('#campaign-list'),form=root.querySelector('#campaign-form'),status=root.querySelector('#campaign-status'),feedback=root.querySelector('#campaign-feedback');
 const units={reais:'R$',cestas:'cestas',itens:'itens'};const fmt=new Intl.NumberFormat('pt-BR');let state={items:[],versao:''},editing=null;
 const amount=(c,v)=>c.unidade==='reais'?'R$ '+fmt.format(v):fmt.format(v)+' '+units[c.unidade];
 async function send(path,body){const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Não foi possível salvar.');return data;}
 function render(){
  list.replaceChildren();
  if(!state.items.length){const p=document.createElement('p');p.textContent='Nenhuma campanha cadastrada.';list.append(p);return;}
  for(const c of state.items){
   const card=document.createElement('article');card.className='campaign-card';
   const h=document.createElement('h3');h.textContent=c.titulo;
   const badge=document.createElement('span');badge.className='campaign-badge'+(c.ativa?' is-on':'');badge.textContent=c.ativa?'No site':'Oculta';h.append(' ',badge);
   const pct=Math.min(100,Math.floor(c.alcancado*100/c.meta));
   const bar=document.createElement('div');bar.className='campaign-bar';bar.setAttribute('role','progressbar');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(pct));bar.setAttribute('aria-label','Progresso de '+c.titulo);const fill=document.createElement('span');fill.style.width=pct+'%';bar.append(fill);
   const info=document.createElement('p');info.textContent=amount(c,c.alcancado)+' de '+amount(c,c.meta)+' ('+pct+'%)'+(c.prazo?' · até '+c.prazo.split('-').reverse().join('/'):'');
   const edit=document.createElement('button');edit.type='button';edit.className='button secondary';edit.textContent='Editar ou atualizar valor';edit.onclick=()=>open(c);
   const del=document.createElement('button');del.type='button';del.className='button secondary';del.textContent='Excluir';del.onclick=async()=>{if(del.dataset.confirm!=='1'){del.dataset.confirm='1';del.textContent='Confirmar exclusão';return;}try{await send('/api/admin/campanhas/excluir',{id:c.id,versao:state.versao});status.textContent='Campanha excluída.';await refresh();}catch(error){status.textContent=error.message;}};
   const actions=document.createElement('div');actions.className='campaign-actions';actions.append(edit,del);
   card.append(h,bar,info,actions);list.append(card);
  }
 }
 function open(c){editing=c?.id||null;form.reset();root.querySelector('#campaign-form-title').textContent=c?'Editar campanha':'Nova campanha';
  if(c){for(const k of ['titulo','descricao','unidade','meta','alcancado','prazo'])form.elements[k].value=c[k]??'';form.elements.ativa.checked=!!c.ativa;}
  feedback.textContent='';form.hidden=false;form.elements.titulo.focus();}
 async function refresh(){try{state=await send('/api/admin/campanhas');render();}catch(error){status.textContent=error.message;}}
 root.querySelector('#campaign-new').onclick=()=>open(null);root.querySelector('#campaign-cancel').onclick=()=>{form.hidden=true;editing=null;};
 form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity())return;const f=form.elements,button=form.querySelector('[type=submit]');button.disabled=true;feedback.textContent='Salvando…';
  try{await send('/api/admin/campanhas',{id:editing||undefined,versao:state.versao,titulo:f.titulo.value,descricao:f.descricao.value,unidade:f.unidade.value,meta:Number(f.meta.value),alcancado:Number(f.alcancado.value),prazo:f.prazo.value,ativa:f.ativa.checked});
   form.hidden=true;editing=null;status.textContent='Campanha salva. O site mostra a nova barra ao abrir a página.';await refresh();}
  catch(error){feedback.textContent=error.message;}finally{button.disabled=false;}};
 refresh();return{refresh};
}
