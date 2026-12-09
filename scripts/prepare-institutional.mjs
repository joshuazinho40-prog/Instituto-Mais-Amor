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
const mediaTitle='Mídia e imprensa';
const mediaDescription='Vídeo, imagens, logo e contatos para conhecer e divulgar o Instituto Mais Amor.';
const mediaPrevious=['Galeria e vídeo de apresentação','Conheça o Instituto Mais Amor pelo vídeo de apresentação e pela galeria.'];
const mediaContent='<div class="page-intro"><div class="wrap"><div class="breadcrumb"><a href="index.html">Início</a> <span aria-hidden="true"> / </span> Mídia e imprensa</div><h1>'+mediaTitle+'</h1><p>'+mediaDescription+'</p></div></div>'
 +'<section class="section" id="video"><div class="wrap media-video-grid"><div><div class="eyebrow">VÍDEO DE APRESENTAÇÃO</div><h2>Inclusão em oito segundos.</h2><p>Um vídeo curto, sem som, que apresenta o espírito do Instituto: crianças brincando livres, cada uma do seu jeito.</p><p class="media-note">As cenas são ilustrativas (banco de imagens Pexels) e não mostram pessoas atendidas pelo Instituto. Os créditos estão no fim desta página.</p></div>'
 +'<figure class="portal-video media-video"><div class="video-frame"><video controls muted playsinline preload="none" width="960" height="854" poster="assets/chamada-poster.jpg" aria-label="Vídeo de apresentação do Instituto Mais Amor"><source src="assets/chamada-inclusao.mp4" type="video/mp4"><track kind="captions" src="assets/chamada-inclusao.vtt" srclang="pt-BR" label="Português"></video></div></figure></div></section>'
 +'<section class="section soft" id="imagens"><div class="wrap"><div class="eyebrow">IMAGENS DO PORTAL</div><h2>Imagens que representam o nosso propósito.</h2><p>Estas imagens foram criadas com inteligência artificial para a comunicação do Instituto. Elas ilustram acolhimento, convivência e solidariedade, mas não registram pessoas atendidas, profissionais ou ações realizadas.</p><div class="institutional-gallery">'+items.map(([slug,title,_desc,alt])=>'<figure><img src="assets/galeria/'+slug+'.webp" alt="'+alt+'" width="1600" height="893" loading="lazy" decoding="async"><figcaption><h3>'+title+'</h3><p>Imagem ilustrativa</p></figcaption></figure>').join('')+'</div><p class="media-note">As fotos reais das ações aparecem nas publicações de cada projeto, sempre com autorização das pessoas retratadas. <a href="acoes.html">Ver as ações publicadas</a></p></div></section>'
 +'<section class="section" id="imprensa"><div class="wrap"><div class="eyebrow">PARA IMPRENSA E PARCEIROS</div><h2>Quer falar sobre o Instituto?</h2><div class="grid media-press">'
 +'<article class="card"><h3>Sobre o Instituto</h3><p>O Instituto Mais Amor é uma organização do Gama, no Distrito Federal, que acolhe famílias e promove a inclusão de pessoas com deficiência e neurodivergentes. Hoje entrega cestas básicas e itens para casa, organiza bazares sociais e apoia mães atípicas.</p><a class="text-link" href="instituto.html">Conhecer o Instituto <span aria-hidden="true">↗</span></a></article>'
 +'<article class="card"><h3>Contato</h3><p>Para entrevistas, reportagens e divulgação, fale com a equipe pelos canais oficiais.</p><p><a href="mailto:institutoima2026@gmail.com">institutoima2026@gmail.com</a><br><a href="https://www.instagram.com/inst_maisamor/" rel="noopener" target="_blank">Instagram @inst_maisamor</a></p></article>'
 +'<article class="card"><h3>Logo oficial</h3><p>Use a logo sem mudar cores, proporções ou elementos, sempre sobre fundo claro.</p><a class="text-link" href="assets/logo-oficial.png" download="logo-instituto-mais-amor.png">Baixar a logo (PNG) <span aria-hidden="true">↓</span></a></article>'
 +'</div></div></section>'
 +'<section class="section soft" id="creditos"><div class="wrap"><div class="article"><div class="eyebrow">CRÉDITOS</div><h2>Créditos de mídia</h2><ul class="list"><li>Vídeo de apresentação: montagem com cenas de RDNE Stock project (<a href="https://www.pexels.com/video/a-girl-out-on-a-windy-day-7402746/" rel="noopener">A Girl Out On A Windy Day</a>) e Pavel Danilyuk (<a href="https://www.pexels.com/video/a-little-boy-blowing-bubbles-8160571/" rel="noopener">A Little Boy Blowing Bubbles</a>), sob a <a href="https://www.pexels.com/license/" rel="noopener">licença Pexels</a>. O uso não indica apoio das pessoas retratadas ao Instituto.</li><li>Imagens da galeria acima: ilustrações criadas com inteligência artificial para a comunicação do Instituto.</li><li>Logo e identidade visual: Instituto Mais Amor. Os quebra-cabeças são elementos decorativos do site.</li></ul></div></div></section>';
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
   .replaceAll(mediaPrevious[0],mediaTitle).replaceAll(mediaPrevious[1],mediaDescription)
   .replace(/(<main\b[^>]*>)[\s\S]*?<\/main>/,(_match,main)=>main+mediaContent+'</main>');
  writeFileSync(path,html);
 }
}
