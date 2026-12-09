// Acompanhar pedido: consulta a etapa com código + contato. Não guarda nada no navegador.
const form=document.getElementById('acomp-form'),status=document.getElementById('acomp-status'),button=document.getElementById('acomp-enviar');
const result=document.getElementById('acomp-resultado'),code=document.getElementById('acomp-codigo'),contact=document.getElementById('acomp-contato');
const order=['recebido','analise','encaminhado','concluido'];
const fromUrl=new URLSearchParams(location.search).get('codigo');if(fromUrl&&/^[A-Za-z0-9-]{8,36}$/.test(fromUrl)){code.value=fromUrl.slice(0,8).toUpperCase();history.replaceState(null,'',location.pathname);}
const date=value=>{const [y,m,d]=String(value).split('-');return d&&m&&y?d+'/'+m+'/'+y:'';};
function show(data){
 document.getElementById('acomp-tipo').textContent=data.tipo+' · código '+data.codigo;
 document.getElementById('acomp-titulo').textContent=data.etapa;
 document.getElementById('acomp-descricao').textContent=data.descricao;
 const steps=document.getElementById('acomp-etapas'),current=order.indexOf(data.passo);steps.hidden=current<0;
 for(const li of steps.children){const i=order.indexOf(li.dataset.passo);li.classList.toggle('feito',current>=0&&(i<current||(i===current&&data.passo==='concluido')));li.classList.toggle('atual',i===current&&data.passo!=='concluido');if(i===current)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');}
 document.getElementById('acomp-datas').textContent='Recebido em '+date(data.recebido_em)+'. Última atualização em '+date(data.atualizado_em)+'.';
 result.hidden=false;
}
form.addEventListener('submit',async event=>{event.preventDefault();result.hidden=true;
 const codigo=code.value.trim(),contato=contact.value.trim();
 if(!/^#?[A-Za-z0-9]{8}/.test(codigo)){status.textContent='Digite o código de 8 letras e números.';code.focus();return;}
 if(!contato){status.textContent='Digite o telefone ou e-mail usado no pedido.';contact.focus();return;}
 button.disabled=true;status.textContent='Consultando…';
 try{const response=await fetch('/api/acompanhar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({codigo,contato})});const data=await response.json().catch(()=>null);if(!response.ok||!data?.etapa)throw Error(data?.error||'Não foi possível consultar agora. Tente de novo.');status.textContent='';show(data);document.getElementById('acomp-titulo').setAttribute('tabindex','-1');document.getElementById('acomp-titulo').focus();}
 catch(error){status.textContent=error instanceof TypeError?'Falha de conexão. Confira a internet e tente de novo.':error.message;status.focus();}
 finally{button.disabled=false;}
});
