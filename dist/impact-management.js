import {optimizeImage} from './image-optimize.js';
export function initImpactManagement({api,openAction}){
 const root=document.getElementById('acoes-projetos');
 const $=selector=>root.querySelector(selector);
 const status=$('#impact-admin-status');
 const today=()=>new Date(Date.now()-3*60*60*1000).toISOString().slice(0,10);
 const dateFormatter=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'UTC'});
 let generation=0;

 function element(tag,text,className){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(className)node.className=className;
  return node;
 }
 const basket=setupEditor('basket','Registrar entrega de cestas','Editar entrega de cestas',{
  populate(form,row){
   form.elements.data_ocorrencia.max=today();
   form.elements.data_ocorrencia.value=row?.data_ocorrencia||today();
   form.elements.quantidade.value=row?.quantidade||'';
   form.elements.notas.value=row?.notas||'';
  },
  save(id,row,values){
   return api('/api/admin/operacoes',{
    ...values,id,tipo:'cesta',quantidade:Number(values.quantidade),
    descricao_tipo:row?.descricao_tipo||'Entrega de cestas básicas',cadastro_id:row?.cadastro_id||''
   });
  },
  success:'Entrega salva. O total de cestas foi atualizado.'
 });
 const partnerDialog=$('#impact-partner-dialog');
 const logoField=partnerDialog.querySelector('[name=logo_file]');
 const logoPreview=$('#impact-partner-logo-preview');
 const removeLogo=$('#impact-partner-logo-remove');
 let logoPath=null,uploadedFile=null,previewUrl=null;

 function showLogo(source){
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=source instanceof File?URL.createObjectURL(source):null;
  const url=previewUrl||source;
  if(url)logoPreview.src=url;
  else logoPreview.removeAttribute('src');
  logoPreview.hidden=!url;
  removeLogo.hidden=!url;
 }
 logoField.onchange=()=>{
  const file=logoField.files[0];
  if(file)showLogo(file);
  else showLogo(logoPath);
 };
 removeLogo.onclick=()=>{
  logoField.value='';
  logoPath=null;
  uploadedFile=null;
  showLogo(null);
 };
 partnerDialog.addEventListener('close',()=>showLogo(null));

 const partner=setupEditor('partner','Cadastrar parceria','Editar parceria',{
  populate(form,row){
   form.elements.nome.value=row?.nome||'';
   form.elements.contribuicao.value=row?.contribuicao||'';
   form.elements.publicada.checked=!!row?.publicada;
   logoPath=row?.logo||null;
   uploadedFile=null;
   showLogo(logoPath);
  },
  async save(id,row,{nome,contribuicao,publicada}){
   const logo_file=logoField.files[0];
   const values={nome,contribuicao,publicada};
   if(logo_file?.name&&logo_file!==uploadedFile){
    // Logos mantêm a transparência; ficam menores e sem dados extras da foto.
    const logo=await optimizeImage(logo_file,{maxSide:600,keepAlpha:true});
    const response=await fetch('/api/admin/impacto/parcerias/logo',{method:'POST',headers:{'Content-Type':logo.type},body:logo});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'Não foi possível enviar a logo.');
    logoPath=result.capa;
    uploadedFile=logo_file;
   }
   return api('/api/admin/impacto/parcerias',{...values,id,versao:row?.versao||0,logo:logoPath,publicada:values.publicada==='on'});
  },
  remove(row){return api('/api/admin/impacto/parcerias/excluir',{id:row.id,versao:row.versao,confirmacao:row.id});},
  success:'Parceria salva.'
 });

 function setupEditor(key,title,editTitle,config){
  const dialog=$('#impact-'+key+'-dialog'),form=dialog.querySelector('form');
  const feedback=form.querySelector('[role=status]');
  let row,id,saving=false;
  const remove=config.remove?$('#impact-'+key+'-delete'):null;
  function open(record){
   row=record;
   id=row?.id||crypto.randomUUID();
   form.reset();
   config.populate(form,row);
   feedback.textContent='';
   $('#impact-'+key+'-title').textContent=row?editTitle:title;
   if(remove)remove.hidden=!row;
   dialog.showModal();
  }
  $('#impact-'+key+'-new').onclick=()=>open();
  for(const button of form.querySelectorAll('[data-impact-close]'))button.onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  async function commit(action,working,success){
   if(saving)return;
   saving=true;
   for(const control of form.elements)control.disabled=true;
   feedback.textContent=working;
   try{
    await action();
    dialog.close();
    await refresh(success);
    window.dispatchEvent(new CustomEvent('admin-data-updated',{detail:{origin:'impact'}}));
   }catch(error){
    feedback.textContent=error.message;
   }finally{
    for(const control of form.elements)control.disabled=false;
    saving=false;
   }
  }
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const values=Object.fromEntries(new FormData(form));
   commit(()=>config.save(id,row,values),'Salvando…',config.success);
  });
  if(remove)remove.onclick=()=>{
   if(!row||saving||!window.confirm('Excluir a parceria “'+row.nome+'”? Ela será removida do painel e da página de Impacto.'))return;
   commit(()=>config.remove(row),'Excluindo…','Parceria excluída.');
  };
  return open;
 }

 function list(container,items,describe,edit,empty){
  container.replaceChildren();
  if(!items.length){container.append(element('p',empty));return;}
  for(const item of items){
   const row=element('div',null,'impact-admin-row');
   const button=element('button','Editar','button secondary');
   button.type='button';
   button.onclick=()=>edit(item);
   row.append(element('span',describe(item)),button);
   container.append(row);
  }
 }
 async function refresh(message=''){
  const attempt=++generation;
  try{
   const data=await api('/api/admin/impacto/gestao');
   if(attempt!==generation)return;
   const hint=$('#impact-project-hint');
   const project=data.projeto;
   hint.textContent=project
    ?'O número de ações vem dos relatos publicados no projeto '+project.titulo+'.'
    :'O projeto que alimenta o contador de ações está indisponível.';
   if(project){
    hint.append(' ');
    if(!project.publicada){
     const link=element('a','Publicar projeto em Projetos do site');
     link.href='#projetos-site';
     hint.append(link);
    }else{
     const action=element('button','Registrar ação neste projeto','text-button');
     action.type='button';
     action.onclick=()=>openAction({projectId:project.id});
     hint.append(action);
    }
   }
   list($('#impact-basket-list'),data.cestas,row=>{
    const date=dateFormatter.format(new Date(row.data_ocorrencia+'T00:00:00Z'));
    return date+' · '+row.quantidade+(row.quantidade===1?' cesta':' cestas');
   },basket,'Nenhuma entrega registrada.');
   list($('#impact-partner-list'),data.parcerias,row=>row.nome+' · '+(row.publicada?'Visível no Impacto':'Somente no painel'),partner,'Nenhuma parceria cadastrada.');
   status.textContent=message;
  }catch(error){
   if(attempt===generation)status.textContent=(message?message+' ':'')+error.message;
  }
 }
 return {refresh};
}
