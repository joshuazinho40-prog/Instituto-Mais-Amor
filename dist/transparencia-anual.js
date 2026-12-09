// Transparência por ano: lê /api/transparencia/anual e mostra totais (sem dados pessoais).
const labels=[['cadastros','Cadastros recebidos','#0B47B8'],['pessoas','Pessoas alcançadas','#1F6B2E'],['cestas','Cestas básicas entregues','#C99700'],['voluntarios','Voluntários','#C8102E'],['acoes','Ações realizadas','#5B3FA6']];
const fmt=new Intl.NumberFormat('pt-BR');
const status=document.getElementById('tr-status'),years=document.getElementById('tr-anos'),panel=document.getElementById('tr-painel');
let data;
function select(year){
 const row=data.anos.find(r=>r.ano===year);if(!row)return;
 for(const b of years.children)b.setAttribute('aria-pressed',String(Number(b.dataset.ano)===year));
 document.getElementById('tr-titulo').textContent='Em '+year;
 document.getElementById('tr-andamento').hidden=year!==data.ano_atual;
 const list=document.getElementById('tr-numeros');
 list.replaceChildren(...labels.map(([key,label,color])=>{const li=document.createElement('li'),n=document.createElement('strong'),t=document.createElement('span');li.style.setProperty('--tr-color',color);n.textContent=fmt.format(row[key]||0);t.textContent=label;li.append(n,t);return li;}));
 panel.hidden=false;
}
try{
 const response=await fetch('/api/transparencia/anual');if(!response.ok)throw Error();data=await response.json();
 years.replaceChildren(...data.anos.map(r=>{const b=document.createElement('button');b.type='button';b.dataset.ano=r.ano;b.textContent=r.ano;b.addEventListener('click',()=>select(r.ano));return b;}));
 document.getElementById('tr-linhas').replaceChildren(...data.anos.map(r=>{const tr=document.createElement('tr'),th=document.createElement('th');th.scope='row';th.textContent=r.ano+(r.ano===data.ano_atual?' (em andamento)':'');tr.append(th,...labels.map(([key])=>{const td=document.createElement('td');td.textContent=fmt.format(r[key]||0);return td;}));return tr;}));
 document.getElementById('tr-tabela-box').hidden=data.anos.length<2;
 document.getElementById('tr-criterio').textContent=data.criterio;
 status.textContent='';select(data.anos[0].ano);
}catch{status.textContent='Não foi possível carregar os números agora. Tente de novo em alguns minutos.';}
