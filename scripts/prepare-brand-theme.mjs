import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Tema público: identidade azul-marinho + branco quente (marca.css) sobre a base existente.
// O acesso da equipe fica só no rodapé ("Área da equipe"), fora do cabeçalho público.
const {siteUrl, email, instagram} = JSON.parse(readFileSync('config.json', 'utf8'));

// Dados públicos e já confirmados do Instituto, para buscadores e ferramentas de IA.
// O endereço do site é trocado pelo domínio real no servidor (hostinger/app.cjs).
function organizationJsonLd() {
  const organization = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Organization', 'NGO'],
        '@id': siteUrl + '/#instituto',
        name: 'Instituto Mais Amor',
        url: siteUrl + '/',
        logo: siteUrl + '/assets/logo-instituto-mais-amor.jpeg',
        image: siteUrl + '/assets/galeria/alegria-inclusao-campo.webp',
        description: 'Organização da sociedade civil do Distrito Federal que trabalha pela inclusão de pessoas com deficiência e neurodivergentes e pelo apoio a mães atípicas, cuidadores e famílias em situação de vulnerabilidade.',
        slogan: 'Acolhimento, Inclusão e Esperança para Todos',
        email,
        sameAs: [instagram],
        areaServed: {'@type': 'AdministrativeArea', name: 'Distrito Federal, Brasil'},
        address: {'@type': 'PostalAddress', addressRegion: 'DF', addressCountry: 'BR'},
        contactPoint: {'@type': 'ContactPoint', contactType: 'atendimento', email, url: siteUrl + '/contato.html', availableLanguage: 'pt-BR'},
        knowsAbout: ['Inclusão de pessoas com deficiência', 'Neurodiversidade', 'Apoio a mães atípicas e cuidadores', 'Assistência social a famílias em vulnerabilidade'],
      },
      {'@type': 'WebSite', '@id': siteUrl + '/#site', url: siteUrl + '/', name: 'Instituto Mais Amor', inLanguage: 'pt-BR', publisher: {'@id': siteUrl + '/#instituto'}},
    ],
  };
  return '<script type="application/ld+json" data-ima>' + JSON.stringify(organization).replaceAll('<', '\\u003c') + '</script>';
}

export function prepareBrandTheme() {
  for (const name of readdirSync('dist').filter(name => name.endsWith('.html'))) {
    const path = 'dist/' + name;
    let html = readFileSync(path, 'utf8');
    if (!/<body\b[^>]*\bid="topo"/.test(html)) continue;
    html = html.replace(/<body\b([^>]*)>/, (tag, attributes) => {
      if (/\bclass="/.test(attributes)) {
        return tag.replace(/class="([^"]*)"/, (_, classes) =>
          'class="' + [...new Set([...classes.split(/\s+/), 'ima-blue-site'])].join(' ') + '"');
      }
      return '<body' + attributes + ' class="ima-blue-site">';
    });
    html = html.replace(/<link rel="stylesheet" href="(brand-blue|marca|cinema|tema-claro)\.css">/g, '');
    html = html.replace(/<script type="module" src="cinema\.js"><\/script>/g, '');
    html = html.replace(/<link rel="preload" href="assets\/fonts\/[^"]+" as="font"[^>]*>/g, '');
    html = html.replace('</head>',
      '<link rel="preload" href="assets/fonts/sora-var.woff2" as="font" type="font/woff2" crossorigin>' +
      '<link rel="preload" href="assets/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>' +
      '<link rel="stylesheet" href="brand-blue.css"><link rel="stylesheet" href="marca.css"><link rel="stylesheet" href="cinema.css"><link rel="stylesheet" href="tema-claro.css"></head>');
    // Visual cinematográfico: fundo em camadas que se movem, 3D e revelação ao rolar.
    html = html.replace('</body>', '<script type="module" src="cinema.js"></script></body>');
    html = html.replace(/<meta name="theme-color"[^>]*>/g, '').replace('</head>', '<meta name="theme-color" content="#0B47B8"></head>');
    // Painel fora do cabeçalho público.
    html = html.replace(/<div class="wrap site-admin-bar">[\s\S]*?<\/div>(?=<\/header>)/, '');
    html = html.replace(/<a href="\/admin">Área administrativa<\/a>/g, '<a href="/admin" rel="nofollow">Área da equipe</a>');
    // Acesso da equipe visível: faixa do topo (computador) e menu (celular), sem competir com pedir apoio e doar.
    html = html.replace(/<a [^>]*data-ima-equipe[^>]*>[\s\S]*?<\/a>/g, '');
    const lock = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    html = html.replace(/(<div class="utility"><div class="wrap">[\s\S]*?<a href="acessibilidade\.html">Acessibilidade<\/a>)/,
      '$1<a class="utility-team" data-ima-equipe href="/admin" rel="nofollow">' + lock + 'Área da equipe</a>');
    html = html.replace(/(<nav id="navigation"[^>]*>[\s\S]*?)(<\/nav>)/,
      '$1<a class="nav-team" data-ima-equipe href="/admin" rel="nofollow">' + lock + 'Área da equipe</a>$2');
    // Rodapé: transparência por ano e acompanhamento de pedido.
    html = html.replace(/<a data-ima-rodape[^>]*>[^<]*<\/a>/g, '');
    html = html.replace('<a href="contato.html#official-contacts">Canais oficiais</a>',
      '<a href="contato.html#official-contacts">Canais oficiais</a><a data-ima-rodape href="transparencia-anual.html">Transparência</a><a data-ima-rodape href="acompanhar.html">Acompanhar pedido</a>');
    html = html.replace('Participe</h2><a href="como-ajudar.html">Como ajudar</a><a href="voluntariado.html">Voluntariado</a>',
      'Participe</h2><a href="como-ajudar.html">Como ajudar</a><a href="voluntariado.html">Voluntariado</a><a data-ima-rodape href="agenda.html">Agenda de ações</a>');
    // Sem peças decorativas sobre a foto do topo.
    html = html.replace(/<div class="marca-pecas"[\s\S]*?<\/svg><\/div>/, '');
    // Endereço oficial da página, dados estruturados e resumo para ferramentas de IA.
    html = html.replace(/<link rel="canonical" data-ima[^>]*>|<script type="application\/ld\+json" data-ima>[\s\S]*?<\/script>|<link rel="alternate" type="text\/markdown"[^>]*>/g, '');
    if (!name.startsWith('projeto-')) {
      const pageUrl = siteUrl + (name === 'index.html' ? '/' : '/' + name);
      html = html.replace('</head>', '<link rel="canonical" data-ima href="' + pageUrl + '"></head>');
    }
    // Compartilhamento (WhatsApp, Facebook, Google): imagem, endereço e idioma.
    html = html.replace(/<meta (?:property="og:(?:image|image:width|image:height|image:alt|url|locale|site_name)"|name="twitter:card") data-ima[^>]*>/g, '');
    if (!name.startsWith('projeto-')) {
      const pageUrl = siteUrl + (name === 'index.html' ? '/' : '/' + name);
      html = html.replace('</head>',
        '<meta property="og:url" data-ima content="' + pageUrl + '">' +
        '<meta property="og:site_name" data-ima content="Instituto Mais Amor">' +
        '<meta property="og:locale" data-ima content="pt_BR">' +
        '<meta property="og:image" data-ima content="' + siteUrl + '/assets/compartilhar-instituto.jpg">' +
        '<meta property="og:image:width" data-ima content="1200"><meta property="og:image:height" data-ima content="630">' +
        '<meta property="og:image:alt" data-ima content="Crianças sorrindo com a camiseta do Instituto Mais Amor">' +
        '<meta name="twitter:card" data-ima content="summary_large_image"></head>');
    }
    // Política de privacidade: aviso sobre cookies (o site público não usa cookies de rastreamento).
    if (name === 'privacidade.html') {
      html = html.replace(/<section class="section" id="certificados">[\s\S]*?<\/section>/, '');
      html = html.replace('</main>', '<section class="section" id="certificados"><div class="wrap article"><h2>Cursos e certificados do Mais Amor Educa</h2><p>Os cursos podem ser feitos sem cadastro. O andamento das aulas fica guardado só no seu aparelho, e o Instituto não recebe essa informação.</p><p>Se você pedir o certificado, guardamos o nome que você escreveu, o curso, a carga horária, a data e o código. Usamos esses dados para emitir o certificado e permitir que ele seja conferido. A administração do Instituto tem acesso a eles, e qualquer pessoa que tiver o código também pode ver o certificado. As respostas das perguntas não são guardadas.</p><p>O certificado é para maiores de 18 anos e fica disponível até você pedir a exclusão. Para corrigir ou apagar, escreva para <a href="mailto:' + email + '">' + email + '</a> e informe o código. Depois de apagado, o código deixa de funcionar.</p></div></section></main>');
      html = html.replace(/<section class="section" id="cookies">[\s\S]*?<\/section>/, '');
      html = html.replace('</main>', '<section class="section" id="cookies"><div class="wrap article"><h2>Cookies</h2><p>As páginas públicas do site não usam cookies de publicidade, de análise de visitas nem de redes sociais. Por isso o site não mostra aviso de cookies.</p><p>Só a Área da equipe usa um cookie essencial de login, chamado <code>__Host-ima</code>. Ele mantém a pessoa da equipe conectada com segurança, não serve para rastrear ninguém e é apagado ao sair da conta ou quando a sessão expira.</p><p>Se no futuro o Instituto passar a usar uma ferramenta de estatísticas que dependa de cookies, esta página será atualizada e o site vai pedir a sua permissão antes.</p></div></section></main>');
    }
    if (name === 'index.html') {
      html = html.replace('</head>', '<link rel="alternate" type="text/markdown" href="/llms.txt" title="Resumo do site para ferramentas de IA">' + organizationJsonLd() + '</head>');
    }
    // Logo oficial em tamanho de tela (a arte é a mesma, só mais leve).
    html = html.replace(/<img src="assets\/logo-instituto-mais-amor\.jpeg"/g, '<img src="assets/logo-instituto-mais-amor-480.webp"');
    // Foto do topo com uma versão menor para celulares.
    html = html.replace(/srcset="assets\/galeria\/alegria-inclusao-campo[^"]*"/, 'srcset="assets/galeria/alegria-inclusao-campo-640.webp 640w, assets/galeria/alegria-inclusao-campo-800.webp 800w, assets/galeria/alegria-inclusao-campo-960.webp 960w, assets/galeria/alegria-inclusao-campo.webp 1672w"');
    // Títulos do rodapé na ordem certa para leitores de tela (antes eram h4 sem h3).
    html = html.replace(/(<div class="footer-grid">[\s\S]*?<\/div><div class="footer-bottom">)/, block =>
      block.replace(/<h4>([^<]*)<\/h4>/g, '<h2 class="footer-heading">$1</h2>'));
    // Contato que pessoas e ferramentas conseguem usar direto do rodapé.
    html = html.replace(/<p class="footer-contact">[\s\S]*?<\/p>/, '');
    html = html.replace(/(<div class="footer-grid"><div>[\s\S]*?<p>[^<]*<\/p>)/, '$1<p class="footer-contact"><a href="mailto:' + email + '">' + email + '</a><a href="' + instagram + '" rel="me noopener" target="_blank">Instagram @inst_maisamor</a></p>');
    // Rodapé: "Área da equipe" na linha final do rodapé, sem a faixa solta embaixo dele.
    html = html.replace(/<div class="wrap" style="padding-bottom:24px"><a href="\/admin"[^>]*>[^<]*<\/a><\/div>(?=<\/footer>)/g, '');
    html = html.replace(/<a class="footer-team"[^>]*>[^<]*<\/a>/g, '');
    html = html.replace(/(<div class="footer-bottom"><span>[^<]*)(<\/span>)/, '$1<a class="footer-team" href="/admin" rel="nofollow">Área da equipe</a>$2');
    // Foto do topo descrita para quem usa leitor de tela.
    if (name === 'index.html') {
      html = html.replace(/(<img src="assets\/galeria\/alegria-inclusao-campo\.webp"[^>]*?) alt="[^"]*"/, '$1 alt="Crianças sorrindo juntas em um campo de futebol, com camisetas do Instituto Mais Amor"');
    }
    writeFileSync(path, html);
  }
}
