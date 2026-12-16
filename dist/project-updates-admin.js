import {optimizeImage,sizeLabel,ORIGINAL_LIMIT} from './image-optimize.js';
export function initProjectUpdates(){
 const $=selector=>document.querySelector(selector),root=$('#acoes-projetos'),dialog=$('#update-dialog'),form=$('#update-form'),filters=$('#updates-filters'),feedback=$('#update-feedback');
 let catalog=[],items=[],page=1,total=0,editing=null,photos=[],materials=[],step=0,dirty=false,busy=false,loaded=false,requestVersion=0,lastFocus;
 const today=()=>new Date(Date.now()-10800000).toISOString().slice(0,10);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const field=name=>form.elements.namedItem(name);
 const kind=()=>form.querySelector('input[name="tipo"]:checked')?.value==='aula'?'aula':'relato';
 // Mesmas regras do servidor: só YouTube ou Vimeo.
 function videoInfo(raw){
  const value=String(raw||'').trim();if(!value)return {empty:true};
  let u;try{u=new URL(value);}catch{return {error:'Cole o link completo, começando com https://.'};}
  if(u.protocol!=='https:')return {error:'O link precisa começar com https://.'};
  const host=u.hostname.toLowerCase().replace(/^(?:www\.|m\.)/,'');
  if(['youtube.com','youtu.be','youtube-nocookie.com'].includes(host)){const id=host==='youtu.be'?u.pathname.slice(1).split('/')[0]:u.pathname==='/watch'?u.searchParams.get('v'):(/^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)||[])[1];return /^[A-Za-z0-9_-]{11}$/.test(id||'')?{provider:'YouTube',thumb:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}:{error:'Não encontramos o vídeo neste link do YouTube. Use Compartilhar › Copiar link.'};}
  if(host==='vimeo.com'||host==='player.vimeo.com')return /^\/(?:video\/)?\d{5,12}(?:\/[a-f0-9]{6,20})?\/?$/.test(u.pathname)?{provider:'Vimeo'}:{error:'Não encontramos o vídeo neste link do Vimeo.'};
  return {error:'Use um link do YouTube ou do Vimeo.'};
 }
 function renderVideoCheck(){
  const target=$('#update-video-check'),info=videoInfo(field('video_url').value);
  target.replaceChildren();target.className=info.error?'is-error':info.provider?'is-ok':'';
  if(info.empty){target.textContent='Cole o link do YouTube ou do Vimeo. No YouTube, use Compartilhar › Copiar link. Vídeos “não listados” também funcionam.';return;}
  if(info.error){target.textContent=info.error;return;}
  if(info.thumb){const img=el('img');img.src=info.thumb;img.alt='';img.width=160;img.height=90;target.append(img);}
  target.append(el('span','Vídeo do '+info.provider+' reconhecido. Ele vai aparecer na página com um botão de assistir.'));
 }
 function applyType(){
  const lesson=kind()==='aula';
  for(const node of form.querySelectorAll('[data-lesson-only]'))node.hidden=!lesson;
  const text=(selector,value)=>{const node=form.querySelector(selector);if(node)node.textContent=value;};
  text('[data-label-title]',lesson?'Título da aula *':'Título da ação *');
  field('titulo').placeholder=lesson?'Ex.: Aula 1 — Como apoiar a rotina de estudos em casa':'Ex.: Entrega de cestas em Samambaia';
  text('[data-label-date]',lesson?'Data de publicação *':'Data da atividade *');
  text('[data-hint-date]',lesson?'Dia em que a aula fica disponível no site. Não pode ser uma data futura.':'Dia em que a atividade aconteceu. Não pode ser uma data futura.');
  text('[data-step-label]',lesson?'Vídeo e texto':'Texto');
  text('[data-legend-text]',lesson?'Vídeo e apresentação da aula':'O que você quer compartilhar?');
  text('[data-label-summary]',lesson?'Do que trata a aula? *':'Resumo *');
  field('resumo').placeholder=lesson?'Em uma ou duas frases: o tema e para quem a aula é indicada.':'Diga o que aconteceu e, quando fizer sentido, onde.';
  text('[data-label-content]',lesson?'Sobre a aula (opcional)':'Relato completo (opcional)');
  field('conteudo').placeholder=lesson?'O que será visto, em que ordem, e dicas para aproveitar a aula.':'O que aconteceu? Qual foi o propósito? O que essa ação tornou possível?';
  $('#update-title').textContent=editing?'Editar '+(lesson?'aula':'relato'):(lesson?'Nova aula':'Novo relato');
  $('#update-publish').textContent=lesson?'Publicar aula':'Publicar relato';
  renderVideoCheck();renderPreview();
 }
 function renderMaterials(){
  const target=$('#update-materials-list');target.replaceChildren();
  materials.forEach((item,index)=>{
   const row=el('div',undefined,'update-material');
   for(const [name,label,type,max,placeholder]of [['titulo','Nome do material','text',120,'Ex.: Apostila da aula 1'],['url','Link','url',500,'https://…']]){
    const wrapper=el('label',label),input=el('input');input.type=type;input.maxLength=max;input.placeholder=placeholder;input.value=item[name]||'';
    input.addEventListener('input',()=>{item[name]=input.value;dirty=true;renderPreview();});wrapper.append(input);row.append(wrapper);
   }
   const remove=el('button','Remover','text-button');remove.type='button';remove.setAttribute('aria-label','Remover material '+(index+1));
   remove.onclick=()=>{materials.splice(index,1);dirty=true;renderMaterials();renderPreview();};row.append(remove);target.append(row);
  });
  $('#update-material-add').disabled=materials.length>=8;
 }
 function checklist(){
  const lesson=kind()==='aula',video=videoInfo(field('video_url').value);
  const rows=[
   [!!field('projeto_publico_id').value,'Projeto escolhido','Escolha o projeto na etapa Básico.'],
   [field('titulo').value.trim().length>=3,'Título preenchido','Escreva um título com pelo menos 3 letras.'],
   [field('resumo').value.trim().length>=10,lesson?'Tema da aula descrito':'Resumo escrito','Escreva o resumo (mínimo de 10 caracteres).'],
  ];
  if(lesson)rows.push([!!video.provider,'Vídeo reconhecido',video.error||'Cole o link do vídeo na etapa Vídeo e texto.']);
  if(lesson&&materials.length)rows.push([materials.every(m=>m.titulo.trim().length>=2&&/^https:\/\//.test(m.url.trim())),'Materiais com nome e link','Cada material precisa de nome e de um link começando com https://.']);
  if(photos.length){rows.push([photos.every(p=>(p.descricao||'').trim().length>=3),'Fotos descritas','Descreva cada foto (é o que leitores de tela vão ler).']);rows.push([field('fotos_autorizadas').checked,'Uso das imagens autorizado','Marque a confirmação de autorização das imagens.']);}
  else if(!lesson)rows.push([true,'Sem fotos: o relato sai só com texto','']);
  return rows;
 }
 async function api(path,options={}){const response=await fetch(path,{cache:'no-store',...options});let data;try{data=await response.json();}catch{throw Error('Não foi possível confirmar a resposta. Reabra a ação antes de repetir o envio.');}if(!response.ok)throw Error(data.error||'Não foi possível concluir a operação.');return data;}
 async function projects(){const data=await api('/api/admin/projetos-site');catalog=data.items;for(const [select,label]of [[$('#updates-project-filter'),'Todos os projetos'],[field('projeto_publico_id'),'Escolha o projeto']]){const previous=select.value;select.replaceChildren(new Option(label,''));if(select===field('projeto_publico_id')){select.options[0].disabled=true;select.add(new Option('Ação geral do Instituto (sem projeto)','__geral'));}for(const p of catalog)select.add(new Option(p.titulo+(p.publicada?'':' · rascunho'),p.id));if([...select.options].some(o=>o.value===previous))select.value=previous;}}
 function isBusy(value){busy=value;for(const control of form.querySelectorAll('button,input,textarea,select'))control.disabled=value;$('#update-close').disabled=value;}
 function setStep(value){step=Math.max(0,Math.min(2,value));for(const section of form.querySelectorAll('[data-update-step]'))section.hidden=Number(section.dataset.updateStep)!==step;for(const [i,item]of [...form.querySelectorAll('.update-steps li')].entries()){if(i===step)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');}$('#update-back').hidden=step===0;$('#update-continue').hidden=step===2;$('#update-publish').hidden=step!==2;renderPreview();dialog.querySelector('.dialog-body').scrollTop=0;if(dialog.open){const heading=form.querySelector('[data-update-step="'+step+'"] legend');heading.tabIndex=-1;heading.focus();}}
 function validBasics(){for(const name of ['projeto_publico_id','titulo','data_realizacao'])if(!field(name).checkValidity()){setStep(0);field(name).reportValidity();return false;}return true;}
 function renderPreview(){
  const title=field('titulo').value.trim(),summary=field('resumo').value.trim().replace(/\s+/g,' ');
  $('#update-search-headline').textContent=(title||'Título da ação')+' | Instituto Mais Amor';
  $('#update-search-description').textContent=summary.length>160?summary.slice(0,157).replace(/\s+\S*$/,'')+'…':summary||'O resumo vai aparecer aqui.';
  const target=$('#update-preview');target.replaceChildren(el('h3',field('titulo').value||'Título da ação'),el('p',field('data_realizacao').value||''));for(const name of ['resumo','conteudo'])if(field(name).value)target.append(el('p',field(name).value,'update-preview-text'));const gallery=el('div',undefined,'update-preview-photos');for(const p of photos){const figure=el('figure'),image=el('img');image.src=p.caminho;image.alt=p.descricao||'Foto em revisão';figure.append(image);if(p.legenda)figure.append(el('figcaption',p.legenda));gallery.append(figure);}target.append(gallery);const list=$('#update-checklist');if(list){list.replaceChildren();for(const [ok,label,fix]of checklist()){const li=el('li',undefined,ok?'is-ok':'is-missing');li.append(el('strong',ok?'Pronto':'Falta'),el('span',ok?label:fix||label));list.append(li);}}}
 function renderPhotos(){const target=$('#update-photos');target.replaceChildren();photos.forEach((photo,index)=>{const card=el('article',undefined,'update-photo'),image=el('img');image.src=photo.caminho;image.alt=photo.descricao||'Foto '+(index+1)+' em revisão';image.width=500;image.height=375;card.append(image);for(const [name,label,max]of [['descricao','Descrição da imagem *',200],['legenda','Legenda (opcional)',300]]){const wrapper=el('label',label),input=el('input');input.type='text';input.value=photo[name]||'';input.maxLength=max;input.placeholder=name==='descricao'?'Ex.: Equipe preparando as cestas para entrega':'Uma frase para acompanhar a foto';input.addEventListener('input',()=>{photo[name]=input.value;dirty=true;if(name==='descricao')image.alt=input.value||'Foto em revisão';renderPreview();});wrapper.append(input);card.append(wrapper);}const actions=el('div',undefined,'actions');for(const [label,delta]of [['Subir',-1],['Descer',1]]){const button=el('button',label,'button secondary');button.type='button';button.disabled=index+delta<0||index+delta>=photos.length;button.onclick=()=>{[photos[index],photos[index+delta]]=[photos[index+delta],photos[index]];dirty=true;renderPhotos();renderPreview();};actions.append(button);}const remove=el('button','Remover foto','text-button');remove.type='button';remove.onclick=()=>{photos.splice(index,1);dirty=true;field('fotos_autorizadas').checked=false;renderPhotos();renderPreview();};actions.append(remove);card.append(actions);target.append(card);});if(!photos.length)target.append(el('p','Você pode publicar só o texto ou adicionar fotos da atividade.','update-hint'));$('.update-consent').hidden=!photos.length;}
 function renderList(){const target=$('#updates-list');target.replaceChildren();for(const item of items){const card=el('article',undefined,'panel update-card'),body=el('div');body.append(el('span',item.tipo==='aula'?'Aula':'Relato','badge update-kind'+(item.tipo==='aula'?' is-lesson':'')),el('span',item.publicada?(item.projeto_publico_id&&!item.projeto_publicado?'Projeto em rascunho · ação fora do site':'Publicada no site'):'Rascunho','badge '+(item.publicada?'published':'draft')),el('h3',item.titulo),el('p',(item.projeto_titulo||'Ação geral do Instituto')+' · '+item.data_realizacao.split('-').reverse().join('/')),el('p',item.resumo||'Resumo ainda não preenchido.'),el('small',(item.tipo==='aula'?(item.video_url?'Com vídeo · ':'Sem vídeo · '):'')+item.fotos.length+' foto(s) · Atualizada em '+new Date(item.atualizado_em).toLocaleString('pt-BR')));const actions=el('div',undefined,'actions'),edit=el('button',item.tipo==='aula'?'Editar aula':'Editar relato','button secondary');edit.type='button';edit.onclick=()=>open({id:item.id});actions.append(edit);const remove=el('button','Excluir post','button update-delete-control');remove.type='button';remove.setAttribute('aria-label','Excluir post '+item.titulo);remove.onclick=()=>removeUpdate(item);actions.append(remove);const link=el('a',item.url?'Ver no site':'Ver prévia','text-button');link.href=item.url||item.preview_url;link.target='_blank';link.rel='noopener';actions.append(link);body.append(actions);card.append(body);const thumb=item.fotos[0]?.caminho||(item.tipo==='aula'?videoInfo(item.video_url).thumb:'');if(thumb){const img=el('img');img.src=thumb;img.alt='';img.loading='lazy';card.append(img);}target.append(card);}if(!items.length)target.append(el('div','Nenhuma postagem nesta seleção. Use Relato de atividade ou Aula em vídeo para publicar.','panel empty-state'));$('#updates-status').textContent=total===1?'1 postagem nesta seleção':total+' postagens nesta seleção';$('#updates-page').textContent='Página '+page+' de '+Math.max(1,Math.ceil(total/20));$('#updates-prev').disabled=page<=1;$('#updates-next').disabled=page*20>=total;}
 async function load(){const ownVersion=++requestVersion;$('#updates-status').textContent='Carregando ações…';try{const params=new URLSearchParams(new FormData(filters));params.set('pagina',page);const data=await api('/api/admin/atualizacoes?'+params);if(ownVersion!==requestVersion)return false;items=data.items;total=data.total;renderList();loaded=true;return true;}catch(error){if(ownVersion===requestVersion)$('#updates-status').textContent=error.message;return false;}}
 async function ensureLoaded(){if(loaded)return;try{await projects();await load();}catch(error){$('#updates-status').textContent=error.message;}}
 async function open({id,projectId,tipo}={}){if(busy)return;if(dialog.open&&dirty&&!confirm('Há alterações não salvas. Deseja descartá-las?'))return;lastFocus=document.activeElement;feedback.textContent='';try{await projects();const item=id?(await api('/api/admin/atualizacoes?id='+encodeURIComponent(id))).item:null;form.reset();editing=item;photos=(item?.fotos||[]).map(p=>({...p}));for(const name of ['titulo','resumo','conteudo','video_url','ministrante'])field(name).value=item?.[name]||'';field('duracao_minutos').value=item?.duracao_minutos??'';materials=(item?.materiais||[]).map(m=>({...m}));const chosen=item?.tipo||tipo||'relato';for(const radio of form.querySelectorAll('input[name="tipo"]'))radio.checked=radio.value===chosen;renderMaterials();field('data_realizacao').max=today();field('data_realizacao').value=item?.data_realizacao||today();field('projeto_publico_id').value=item?(item.projeto_publico_id||'__geral'):(projectId||filters.elements.projeto.value||'');field('fotos_autorizadas').checked=!!item?.fotos_autorizadas;$('#update-delete').hidden=!item;applyType();$('#update-upload-status').textContent='';$('#update-files').value='';dirty=false;renderPhotos();setStep(0);if(!dialog.open)dialog.showModal();field('projeto_publico_id').focus();}catch(error){$('#updates-status').textContent=error.message;}}
 async function removeUpdate(item){
  if(!item||busy)return;
  const fromEditor=dialog.open&&editing?.id===item.id;
  const question=(fromEditor&&dirty?'Há alterações não salvas nesta edição. ':'')+'Excluir definitivamente o post “'+item.titulo+'”? O texto e a galeria sairão do site. O projeto será mantido.';
  if(!window.confirm(question))return;
  isBusy(true);root.setAttribute('aria-busy','true');
  const target=fromEditor?feedback:$('#updates-status');target.textContent='Excluindo post…';
  try{
   const result=await api('/api/admin/atualizacoes/excluir',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id,versao:item.versao,confirmacao:item.id})});
   if(editing?.id===item.id){dirty=false;editing=null;photos=[];dialog.close();$('#update-delete').hidden=true;}
   if(items.some(row=>row.id===item.id))page=Math.min(page,Math.max(1,Math.ceil(Math.max(0,total-1)/20)));
   const refreshed=await load();
   window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin:'project-updates',periodo:result.periodo}}));
   $('#updates-status').textContent=refreshed?'Post excluído. O projeto e os outros posts foram mantidos.':'Post excluído. Faça uma nova busca para atualizar a lista.';
   $('#update-new').focus();
  }catch(error){target.textContent=error.message;if(fromEditor)feedback.focus();}
  finally{isBusy(false);root.removeAttribute('aria-busy');}
 }
 function close(){if(busy)return;if(dirty&&!confirm('Há alterações não salvas. Deseja fechar a edição e descartá-las?'))return;dialog.close();dirty=false;editing=null;lastFocus?.focus();}
 $('#update-delete').onclick=()=>removeUpdate(editing);$('#update-close').onclick=close;dialog.addEventListener('cancel',event=>{event.preventDefault();close();});$('#update-new').onclick=()=>open({tipo:'relato'});$('#update-new-aula').onclick=()=>open({tipo:'aula'});for(const radio of form.querySelectorAll('input[name="tipo"]'))radio.addEventListener('change',applyType);field('video_url').addEventListener('input',renderVideoCheck);$('#update-material-add').onclick=()=>{if(materials.length>=8)return;materials.push({titulo:'',url:''});dirty=true;renderMaterials();renderPreview();$('#update-materials-list').lastElementChild?.querySelector('input')?.focus();};$('#update-back').onclick=()=>setStep(step-1);$('#update-continue').onclick=()=>{if(step===0&&!validBasics())return;setStep(step+1);};form.addEventListener('input',()=>{dirty=true;renderPreview();});
 $('#update-files').addEventListener('change',async event=>{const files=[...event.target.files],status=$('#update-upload-status');if(!files.length)return;if(files.length+photos.length>8){status.textContent='Adicione até 8 fotos por ação.';event.target.value='';return;}if(files.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>ORIGINAL_LIMIT)){status.textContent='Escolha fotos JPG, PNG ou WebP de até 25 MB cada.';event.target.value='';return;}isBusy(true);try{for(const [index,original]of files.entries()){status.textContent='Preparando foto '+(index+1)+' de '+files.length+'…';const file=await optimizeImage(original,{maxSide:1600});status.textContent='Enviando foto '+(index+1)+' de '+files.length+' ('+sizeLabel(file.size)+')…';const result=await api('/api/admin/atualizacoes/foto',{method:'POST',headers:{'Content-Type':file.type},body:file});photos.push({caminho:result.capa,descricao:'',legenda:''});dirty=true;field('fotos_autorizadas').checked=false;}status.textContent='Fotos enviadas. Descreva as imagens e salve o relato para guardar a galeria.';}catch(error){status.textContent=error.message;}finally{isBusy(false);event.target.value='';renderPhotos();renderPreview();}});
 form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!validBasics())return;const publish=event.submitter?.value==='publicar',project=field('projeto_publico_id').value,body={titulo:field('titulo').value,resumo:field('resumo').value,conteudo:field('conteudo').value,data_realizacao:field('data_realizacao').value,projeto_publico_id:project==='__geral'?null:project,publicada:publish,fotos_autorizadas:field('fotos_autorizadas').checked,fotos:photos.map(({caminho,descricao,legenda})=>({caminho,descricao,legenda})),tipo:kind()};const lesson=body.tipo==='aula';if(lesson){const minutes=field('duracao_minutos').value.trim();Object.assign(body,{video_url:field('video_url').value.trim(),ministrante:field('ministrante').value.trim(),duracao_minutos:minutes?Number(minutes):null,materiais:materials.filter(m=>m.titulo.trim()||m.url.trim()).map(m=>({titulo:m.titulo.trim(),url:m.url.trim()}))});const video=videoInfo(body.video_url);if(video.error||(publish&&!video.provider)){setStep(1);feedback.textContent=video.error||'Cole o link do vídeo da aula para publicar.';field('video_url').focus();return;}if(body.materiais.some(m=>m.titulo.length<2||!/^https:\/\//.test(m.url))){setStep(1);feedback.textContent='Cada material precisa de um nome e de um link começando com https://.';$('#update-materials-list').querySelector('input')?.focus();return;}}if(editing){body.id=editing.id;body.versao=editing.versao;}if(publish&&body.resumo.trim().length<10){setStep(1);feedback.textContent=body.tipo==='aula'?'Diga em pelo menos 10 caracteres do que trata a aula.':'Escreva um resumo com pelo menos 10 caracteres para publicar.';field('resumo').focus();return;}if(publish&&photos.some(photo=>photo.descricao.trim().length<3)){setStep(2);feedback.textContent='Descreva cada foto antes de publicar.';feedback.focus();return;}if(publish&&photos.length&&!body.fotos_autorizadas){setStep(2);feedback.textContent='Confirme a autorização de publicação das imagens.';field('fotos_autorizadas').focus();return;}if(!publish&&editing?.publicada&&!confirm('Salvar como rascunho retira este relato e suas fotos do site. Continuar?'))return;isBusy(true);feedback.textContent=publish?'Publicando…':'Salvando rascunho…';try{await api('/api/admin/atualizacoes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});dirty=false;dialog.close();editing=null;await load();window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin:'project-updates',periodo:body.data_realizacao.slice(0,7)}}));$('#updates-status').textContent=publish?(body.tipo==='aula'?'Aula publicada.':'Relato publicado.')+' Use “Ver no site” para abrir a página.':'Rascunho salvo. Ele só aparece no site quando você publicar.';lastFocus?.focus();}catch(error){feedback.textContent=error.message;feedback.focus();}finally{isBusy(false);renderPhotos();}});
 filters.onsubmit=event=>{event.preventDefault();page=1;load();};$('#updates-project-filter').onchange=()=>{page=1;load();};$('#updates-prev').onclick=()=>{page--;load();};$('#updates-next').onclick=()=>{page++;load();};
 window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
 window.addEventListener('public-projects-updated',()=>{loaded=false;if(!root.hidden)ensureLoaded();});
 window.addEventListener('admin-data-updated',event=>{if(event.detail?.origin==='project-updates')return;loaded=false;if(!root.hidden)ensureLoaded();});
 window.addEventListener('project-updates-open',async event=>{
  location.hash='acoes-projetos';
  try{
   await projects();
   filters.reset();
   filters.elements.projeto.value=event.detail?.projectId||'';
   page=1;
   if(await load())$('#updates-project-filter').focus();
  }catch(error){$('#updates-status').textContent=error.message;}
 });
 return {ensureLoaded,open};
}
