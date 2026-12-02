const status=document.getElementById('impact-status');
const partners=document.getElementById('impact-partners');
const emptyPartners=document.getElementById('impact-partners-empty');
const format=new Intl.NumberFormat('pt-BR');
function element(tag,value){
 const node=document.createElement(tag);
 node.textContent=value;
 return node;
}
async function updateResults(){
 try{
  const response=await fetch('/api/impacto',{cache:'no-store'});
  if(!response.ok)throw Error();
  const {totais,parcerias}=await response.json();
  for(const number of document.querySelectorAll('[data-metric]')){
   number.textContent=format.format(totais[number.dataset.metric]);
  }
  partners.replaceChildren();
  for(const {nome,logo} of parcerias){
   const card=element('li','');
   card.className='impact-partner';
   if(logo){
    const image=document.createElement('img');
    image.src=logo;
    image.alt='';
    image.loading='lazy';
    card.append(image);
   }
   card.append(element('strong',nome));
   partners.append(card);
  }
  emptyPartners.hidden=parcerias.length>0;
  status.textContent='';
 }catch{
  status.textContent='Resultados temporariamente indisponíveis. Tente novamente mais tarde.';
 }
}
updateResults();
window.addEventListener('focus',updateResults);
