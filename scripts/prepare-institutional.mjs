import {readFileSync,writeFileSync} from 'node:fs';
const article5='No cumprimento de suas finalidades, todas as atividades, atendimentos e terapias serão prestados de forma gratuita, contínua e sem qualquer distinção quanto à raça, cor, sexo, religião, condição social ou convicções políticas e filosóficas.';
const oldParagraph='Todas as atividades, atendimentos e terapias são prestados de forma gratuita, contínua e sem qualquer distinção de nacionalidade, raça, cor, sexo, crença ou orientação política.';
const items=[
 ['solidariedade-mochilas','Solidariedade que acolhe','Apoio material e vínculos de cuidado fazem parte da proposta de solidariedade.','Mulher entrega mochila a uma criança acompanhada por outra mulher.'],
 ['apoio-inclusivo','Cada pessoa tem seu lugar','A acessibilidade e a participação orientam os caminhos de inclusão.','Criança em cadeira de rodas participa de uma atividade em grupo.'],
 ['solidariedade-abraco','O cuidado começa no encontro','Escuta, respeito e apoio às famílias aproximam pessoas e comunidade.','Mulher e criança se abraçam em um encontro ao ar livre.'],
 ['amizade-inclusiva','Conviver, brincar e pertencer','Experiências compartilhadas representam possibilidades de convivência para todas as pessoas.','Três crianças brincam em um parque, entre elas uma menina em cadeira de rodas.']
];
const gallery='<section class="section soft" id="galeria-institucional"><div class="wrap"><div class="eyebrow">NOSSO PROPÓSITO EM IMAGENS</div><h2>Muitas formas de cuidar.<br>Muitas histórias para acolher.</h2><div class="institutional-gallery">'+items.map(([slug,title,desc,alt])=>'<figure><img src="assets/galeria/'+slug+'.webp" alt="'+alt+'" width="1600" height="893" loading="lazy" decoding="async"><figcaption><h3>'+title+'</h3><p>'+desc+'</p></figcaption></figure>').join('')+'</div></div></section>';
const mediaTitle='Galeria e vídeo de apresentação';
const mediaDescription='Conheça o Instituto Mais Amor pelo vídeo de apresentação e pela galeria.';
const mediaContent='<div class="page-intro"><div class="wrap"><h1>'+mediaTitle+'</h1><p>'+mediaDescription+'</p></div></div><section class="section" id="imagens-fornecidas"><div class="wrap"><div class="actions"><a class="button" href="index.html#inclusion-video">Assistir ao vídeo</a><a class="button light" href="instituto.html#galeria-institucional">Abrir a galeria</a><a class="text-link" href="acoes.html">Conhecer as ações publicadas</a></div></div></section>';
const organization='<section class="section" id="organizacao-institucional"><div class="wrap"><div class="eyebrow">NOSSO COMPROMISSO</div><h2>Um propósito social.<br>Um compromisso com as pessoas.</h2><div class="institutional-place"><p>Com sua proposta sediada no Gama, Distrito Federal, o Instituto Mais Amor conecta saúde, educação, assistência social e defesa de direitos. Acolhimento, inclusão e apoio às famílias orientam esse caminho, com compromisso com a gratuidade.</p></div><a class="text-link" href="finalidades.html">Conheça nossas finalidades e a gratuidade ↗</a></div></section>';
export function prepareInstitutional(){
 for(const name of ['index','instituto','transparencia','finalidades','midia']){
  const path='dist/'+name+'.html';let html=readFileSync(path,'utf8');
  if(!html.includes('href="institucional.css"'))html=html.replace('</head>','<link rel="stylesheet" href="institucional.css"></head>');
  if(name==='index'){
   html=html.replace(/<div class="wrap program-photo-context">[\s\S]*?<\/p><\/div>/g,'')
    .replace(/<p class="institutional-photo-note">[\s\S]*?<\/p>/g,'')
    .replace(/<figcaption>Imagem ilustrativa(?:\.[^<]*)?<\/figcaption>/g,'')
    .replace(/<p>Imagem ilustrativa criada com inteligência artificial\.[^<]*<\/p>/g,'');
   html=html.replace(/(<div class="editorial-photo"><img )src="[^"]*" alt="[^"]*"/,()=>'<div class="editorial-photo"><img src="assets/galeria/acolhimento-familias.webp" alt="Uma mulher conversa com outra mulher e uma criança em um espaço de acolhimento"');
   html=html.replace(/<div class="program-grid">[\s\S]*?<\/article><\/div>/,m=>m.replaceAll('assets/aprender-juntos.jpg','assets/galeria/brincar-aprender.webp').replaceAll('assets/educacao-diversa.jpg','assets/galeria/oficina-criativa.webp').replaceAll('assets/familia-inclusiva.jpg','assets/galeria/vinculos-familiares.webp'));
   html=html.replace(/(<div class="inclusion-image"><img )src="[^"]*" alt="[^"]*"/,()=>'<div class="inclusion-image"><img src="assets/galeria/convivencia-parque.webp" alt="Crianças brincam em um parque, incluindo uma criança com fones e uma menina em cadeira de rodas"');
  }
  if(name==='instituto'){
   html=html.replace(/<section class="section" id="organizacao-institucional">[\s\S]*?<\/section>/,()=>organization);
   if(!html.includes('id="organizacao-institucional"'))html=html.replace('</main>',organization+'</main>');
   if(html.includes('id="galeria-institucional"'))html=html.replace(/<section class="section soft" id="galeria-institucional">[\s\S]*?<\/section>/,()=>gallery);
   else html=html.replace('</main>',gallery+'</main>');
  }

  if(name==='finalidades'){
   html=html.replace('Artigo 4º — conteúdo integral das finalidades institucionais fornecidas para este portal.','Artigos 4º e 5º — finalidades e compromisso com a gratuidade, conforme o estatuto fornecido.').replace('Parágrafo único','Artigo 5º — Gratuidade').replace(oldParagraph,article5);
   html=html.replace(/<section class="section soft" id="fonte-estatuto">[\s\S]*?<\/section>/,'');
  }
  if(name==='midia')html=html
   .replaceAll('Imagens que representam possibilidades.',mediaTitle)
   .replaceAll('Créditos, descrição acessível e contexto das imagens ilustrativas deste portal.',mediaDescription)
   .replace(/(<main\b[^>]*>)[\s\S]*?<\/main>/,(_match,main)=>main+mediaContent+'</main>');
  writeFileSync(path,html);
 }
}
