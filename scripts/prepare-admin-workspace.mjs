import {readFileSync,writeFileSync} from 'node:fs';
function sectionRange(html,id){
 const start=html.indexOf('<section id="'+id+'"');if(start<0)return null;
 const tags=/<\/?section\b[^>]*>/g;tags.lastIndex=start;let depth=0,match;
 while((match=tags.exec(html))){depth+=match[0].startsWith('</')?-1:1;if(depth===0)return [start,tags.lastIndex];}
 throw Error('Seção incompleta: '+id);
}
function upsertSection(html,id,content){
 const range=sectionRange(html,id),section=content.trimEnd();
 return range?html.slice(0,range[0])+section+html.slice(range[1]):html.replace('</main>',section+'</main>');
}
export function prepareAdminWorkspace(){
 let home=readFileSync('dist/index.html','utf8');
 home=home.replace(/<!--BRAND_MOTION_START-->[\s\S]*?<!--BRAND_MOTION_END-->/g,'').replace(/<section\b[^>]*class="(?:brand-motion|love-cinema)"[^>]*>[\s\S]*?<\/section>/g,'').replace(/<link\b[^>]*href="(?:brand-motion|cinema)\.css"[^>]*>/g,'').replace(/<script\b[^>]*src="(?:brand-motion|cinema)\.js"[^>]*><\/script>/g,'');
 writeFileSync('dist/index.html',home);
 let html=readFileSync('dist/admin.html','utf8');
 html=upsertSection(html,'voluntarios',readFileSync('scripts/templates/volunteers-admin.html','utf8'));
 html=upsertSection(html,'visao-geral',readFileSync('scripts/templates/impact-admin.html','utf8'));
 html=upsertSection(html,'inicio',readFileSync('scripts/templates/workspace-home.html','utf8'));
 html=upsertSection(html,'acoes-projetos',readFileSync('scripts/templates/updates-admin.html','utf8'));
 html=upsertSection(html,'visitas',readFileSync('scripts/templates/visits-admin.html','utf8'));
 html=upsertSection(html,'educa',readFileSync('scripts/templates/educa-admin.html','utf8'));
 html=html.replace(/<button[^>]*data-create="resultado"[^>]*>[\s\S]*?<\/button>/g,'')
  .replace('<option value="resultado">Resultados mensais</option>','')
  .replace('Comunique as ações e os resultados.','Consulte os relatos anteriores.')
  .replace('Escreva relatos de ações e informe os resultados mensais conferidos. Use Projetos do site para editar projetos com capa e descrição. Estatuto, atas e relatórios ficam em Documentos internos.','Os relatos podem ser editados em Ações e novidades. Os totais são atualizados pelos registros do Instituto.')
  .replace('<h2>Conteúdos e resultados</h2>','<h2>Relatos</h2>');
 const nav=`<nav aria-label="Administração"><a href="#inicio" data-view="inicio">Início</a><span class="nav-group-title">PUBLICAR NO SITE</span><a href="#projetos-site" data-view="projetos-site">Projetos do site</a><a href="#acoes-projetos" data-view="acoes-projetos">Ações e novidades</a><a href="#educa" data-view="educa">Cursos do Educa</a><a href="#visitas" data-view="visitas">Visitas do site</a><span class="nav-group-title">CUIDAR E ORGANIZAR</span><a href="#crm" data-view="crm">Pedidos e encaminhamentos</a><a href="/equipe.html">Acessos da equipe</a><a href="#voluntarios" data-view="voluntarios">Voluntários</a><a href="#acompanhamento" data-view="acompanhamento">Agenda</a><a href="#visao-geral" data-view="visao-geral">Resultados</a><details class="workspace-more"><summary>Administração e consultas</summary><a href="#video-chamada" data-view="video-chamada">Vídeo de abertura</a><a href="#documentos-internos" data-view="documentos-internos">Documentos internos</a><a href="#integracoes" data-view="integracoes">Configurações</a><details><summary>Registros anteriores</summary><a href="#cadastros" data-view="cadastros">Central de registros</a><a href="#todos-dados" data-view="todos-dados">Fichas completas</a><a href="#publicacoes" data-view="publicacoes">Publicações anteriores</a></details></details><a href="#ajuda" data-view="ajuda">Como usar o painel</a></nav>`;
 html=html.replace(/<nav aria-label="Administração">[\s\S]*?<\/nav>/,()=>nav);
 const help=`<section id="ajuda" class="view" hidden aria-label="Como usar"><div class="panel workspace-help"><span class="eyebrow">SEU GUIA DE USO</span><h2>Comece pela tarefa que você precisa fazer</h2><details open><summary>Postar fotos e contar o que o projeto fez</summary><ol><li>Abra <a href="#projetos-site">Projetos do site</a>.</li><li>Encontre o projeto e clique em <strong>Ações e fotos</strong>.</li><li>Clique em <strong>Registrar uma ação</strong>, informe título e data e escreva o relato.</li><li>Anexe até 8 fotos, descreva cada imagem e confira a autorização de publicação.</li><li>Use <strong>Salvar rascunho</strong> para continuar depois ou <strong>Publicar no projeto</strong> para divulgar.</li></ol><p>As ações aparecem por data, da mais recente para a mais antiga. Publicar um relato não registra atendimentos individuais; registre esses apoios em Pedidos e encaminhamentos.</p></details><details><summary>Criar ou alterar um projeto</summary><p>Em <a href="#projetos-site">Projetos do site</a>, abra a edição ou inclua um novo projeto. Informe o nome, o resumo, a descrição e a capa. Publique quando estiver revisado. Um projeto em rascunho e suas ações ficam fora do site público.</p></details><details><summary>Acompanhar uma pessoa ou uma solicitação</summary><p>Em <a href="#crm">Pedidos e encaminhamentos</a>, consulte os pedidos recebidos, confira a pessoa, defina o responsável e registre o próximo passo. Confirme a realização depois que o apoio acontecer.</p></details><details><summary>Trocar o vídeo e preparar as imagens</summary><table><thead><tr><th>Uso</th><th>Tamanho recomendado</th><th>Arquivo</th></tr></thead><tbody><tr><td>Vídeo de abertura</td><td>1920 × 1080 px, horizontal, 16:9</td><td>MP4 H.264, áudio AAC; até 50 MB</td></tr><tr><td>Capa de projeto</td><td>1600 × 1067 px, horizontal, 3:2</td><td>JPG, PNG ou WebP; o painel reduz e converte a imagem</td></tr><tr><td>Fotos das ações</td><td>1600 × 1200 px ou tamanho semelhante</td><td>JPG, PNG ou WebP; o painel reduz e converte cada foto</td></tr></tbody></table><p>O vídeo de abertura é exibido inteiro. Vídeos verticais aparecem inteiros, com fundo desfocado nas laterais. As fotos das ações também preservam o enquadramento. Para trocar o vídeo, abra <a href="#video-chamada">Vídeo de abertura</a>.</p></details><details><summary>Consultar registros anteriores</summary><p>Os registros e as consultas anteriores continuam disponíveis em <strong>Administração e consultas → Registros anteriores</strong>. Use as áreas de projetos e de acompanhamento para o trabalho do dia a dia.</p></details></div><details class="panel workspace-technical"><summary>Para estudar: estrutura e modelagem do sistema</summary>${readFileSync('scripts/templates/learning-admin.html','utf8')}${readFileSync('scripts/templates/crm-model-guide.html','utf8')}</details></section>`;
 html=upsertSection(html,'ajuda',help);
 html=html.replace('＋ Novo registro','Escolher tarefa').replace('Ver resultados públicos ↗','Ver site').replace('href="/impacto" target="_blank"','href="/" target="_blank"');
 html=html.replace('<h1 id="view-title">Visão geral</h1>','<h1 id="view-title">Início</h1>');
 html=html.replace('</head>','<link rel="stylesheet" href="workspace-admin.css"></head>').replace(/(?:<link rel="stylesheet" href="workspace-admin.css">){2,}/g,'<link rel="stylesheet" href="workspace-admin.css">');
 // Keep the workspace stylesheet last, after every prepared module stylesheet.
 html=html.replace(/<link rel="stylesheet" href="workspace-admin.css">/g,'').replace('</head>','<link rel="stylesheet" href="workspace-admin.css"></head>');
 writeFileSync('dist/admin.html',html);
}
