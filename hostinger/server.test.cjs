const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {once} = require('node:events');
const {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {after, before, test} = require('node:test');
const {PGlite} = require('@electric-sql/pglite');
const {createApp} = require('./app.cjs');
const {database} = require('./database.cjs');
const {bootstrapSql} = require('./bootstrap.cjs');
const {importRows} = require('./import.cjs');
const {initialSnapshot} = require('./inventario-inicial.cjs');
const definition = require('../hostinger-dist/hostinger/schema.json');

const publicOrigin = 'https://instituto.example.test';
const owner = {id: 'f051be9b-69ea-4e0f-8fe8-70a0c37420f3', email: 'owner@example.test', role: 'authenticated', email_confirmed_at: '2026-11-25'};
const importedProject = 'a31da3dc-eca9-445b-b380-542417598b8b';
const pg = new PGlite();
const query = (sql, args) => pg.query(sql, args).catch(error => {
  if (process.env.IMA_TEST_SQL === '1') console.error(error.code, error.message, sql);
  throw error;
});
const pool = {query, connect: async () => ({
  query,
  release() {},
})};
let server;
let origin;
let authCookie;

before(async () => {
  const migration = await pool.connect();
  await pg.exec('CREATE ROLE instituto_web LOGIN NOSUPERUSER NOBYPASSRLS; CREATE ROLE visitante LOGIN');
  // Instalação nova: inventário inicial sem dados da origem, mais um projeto de teste.
  const {tables} = initialSnapshot(definition, null, '2026-10-01T00:00:00.000Z');
  tables.projetos_publicos.push({
    id: importedProject, titulo: 'Projeto importado fictício', resumo: '', descricao: '',
    objetivos: '["Organizar oficinas","Preparar a agenda"]', publico_alvo: '', atividades: '',
    local: '', horarios: '', como_participar: '', data_inicio: null, data_fim: null,
    situacao: 'planejamento', capa: '', capa_alt: '', capa_credito: '', publicada: 0,
    destaque: 0, ordem: 0, versao: 1, criado_em: '2026-10-01', atualizado_em: '2026-10-01',
  });
  const bootstrap = readFileSync(join(__dirname, 'estrutura-inicial.sql'), 'utf8');
  assert.equal(bootstrap, bootstrapSql(definition));
  await pg.exec(bootstrap);
  const snapshot = {version: 1, tables, files: []};
  await importRows(migration, snapshot, definition, 'instituto_web');
  await assert.rejects(importRows(migration, snapshot, definition, 'instituto_web'), /instalação vazia compatível/);
  await pg.exec('SET ROLE visitante');
  await assert.rejects(pg.query('SELECT * FROM instituto.cadastros'), {code: '42501'});
  await assert.rejects(pg.query('SELECT * FROM instituto.cadastro_opcoes'), {code: '42501'});
  await pg.exec('SET ROLE instituto_web; SET search_path TO instituto');
  process.env.IMA_ADMIN_EMAIL = owner.email;
  const worker = (await import('../hostinger-dist/hostinger/site.mjs')).default;
  server = createApp({
    worker, origin: publicOrigin, env: {DB: database(pool), LOGIN_PATH: '/entrar', NORMALIZED_DATA: true},
    auth: {ownerId: owner.id, ownerEmail: owner.email, supabaseUrl: 'https://auth.example.test',
      publishableKey: 'public-test-key', request: async (url, options) => {
        if (url.pathname.endsWith('/token')) {
          const credentials = JSON.parse(options.body);
          if (credentials.email === owner.email && credentials.password === 'Senha fictícia') {
            return Response.json({user: owner, access_token: 'ficticio.validado.jwt', expires_in: 1800});
          }
        }
        if (url.pathname.endsWith('/user') && options.headers.Authorization === 'Bearer ficticio.validado.jwt') {
          return Response.json(owner);
        }
        return new Response(null, {status: 401});
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await pg.close();
});

async function api(path, {body, method = body ? 'POST' : 'GET', privateRoute = false, status = 200} = {}) {
  const response = await fetch(origin + path, {method,
    headers: {Origin: publicOrigin, 'Content-Type': 'application/json', ...(privateRoute ? {Cookie: authCookie} : {})},
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  const data = await response.json();
  assert.equal(response.status, status, path + ' ' + JSON.stringify(data));
  return data;
}

test('site público, formulários e sitemap usam o próprio servidor', async () => {
  assert.match(await (await fetch(origin + '/')).text(), /Instituto Mais Amor/);
  for (const path of ['/acolhimento', '/parcerias', '/voluntariado.html', '/contato', '/projetos', '/acoes']) {
    assert.equal((await fetch(origin + path, {redirect: 'manual'})).status, 200, path);
  }
  const sitemap = await (await fetch(origin + '/sitemap.xml')).text();
  assert.match(sitemap, /instituto\.example\.test/);
  assert.doesNotMatch(sitemap, /chatgpt\.site/);
  assert.equal((await fetch(origin + '/healthz')).status, 200);
});

test('ferramentas de IA encontram resumo, dados estruturados e o endereço correto', async () => {
  const home = await fetch(origin + '/');
  const html = await home.text();
  assert.match(home.headers.get('link'), /<\/llms\.txt>; rel="alternate"/);
  assert.match(html, /<link rel="canonical" data-ima href="https:\/\/instituto\.example\.test\/">/);
  assert.match(html, /"@type":\["Organization","NGO"\]/);
  assert.match(html, /href="mailto:/);
  assert.doesNotMatch(html, /chatgpt\.site/);
  const robots = await (await fetch(origin + '/robots.txt')).text();
  assert.match(robots, /^Content-Signal: /m);
  assert.match(robots, /^Sitemap: https:\/\/instituto\.example\.test\/sitemap\.xml$/m);
  const llms = await fetch(origin + '/llms.txt');
  assert.equal(llms.status, 200);
  assert.match(await llms.text(), /^# Instituto Mais Amor/);
  const markdown = await fetch(origin + '/', {headers: {Accept: 'text/markdown'}});
  assert.match(markdown.headers.get('content-type'), /^text\/markdown/);
  assert.match(await markdown.text(), /^# Instituto Mais Amor/);
  const css = html.match(/href="(site-[0-9a-f]{10}\.css)"/)[1];
  const style = await fetch(origin + '/' + css, {headers: {'Accept-Encoding': 'gzip'}});
  assert.equal(style.status, 200);
  assert.match(style.headers.get('cache-control'), /max-age=604800/);
  const page = await fetch(origin + '/contato', {headers: {'Accept-Encoding': 'gzip'}});
  assert.equal(page.headers.get('cache-control'), 'no-store');
  const script = await fetch(origin + '/crm-admin.js');
  assert.equal(script.status, 200);
  assert.equal(script.headers.get('cache-control'), 'no-cache', 'Correções do painel valem na próxima visita');
});

test('domínio secundário redireciona para o endereço oficial só quando ativado', async () => {
  const redirecting = createApp({worker: {fetch: async () => new Response('')}, origin: publicOrigin, env: {}, canonicalRedirect: true,
    auth: {supabaseUrl: 'https://auth.example.test', publishableKey: 'teste', ownerEmail: 'owner@example.test', ownerId: 'owner'}}).listen(0, '127.0.0.1');
  await once(redirecting, 'listening');
  try {
    const response = await fetch('http://127.0.0.1:' + redirecting.address().port + '/contato?x=1', {redirect: 'manual'});
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), publicOrigin + '/contato?x=1');
  } finally { redirecting.close(); }
  assert.equal((await fetch(origin + '/contato', {redirect: 'manual'})).status, 200);
});

test('contador soma a visita de navegador e ignora robôs no PostgreSQL', async () => {
  const visit = agent => fetch(origin + '/api/visita', {method: 'POST',
    headers: {Origin: publicOrigin, 'Content-Type': 'application/json', 'User-Agent': agent},
    body: JSON.stringify({p: '/contato', e: 'pagina', r: '', u: ''})});
  const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/604.1';
  for (const agent of [phone, phone, 'Googlebot/2.1']) assert.equal((await visit(agent)).status, 204);
  assert.deepEqual((await pg.query('SELECT caminho,evento,dispositivo,total::int AS total FROM visitas_diarias')).rows,
    [{caminho: '/contato.html', evento: 'pagina', dispositivo: 'celular', total: 2}]);
});

test('certificado do Educa é emitido, conferido e protegido no PostgreSQL', async () => {
  const curso = require('../educa-conteudo.json').cursos[0];
  const issue = nome => fetch(origin + '/api/educa/certificado', {method: 'POST', headers: {Origin: publicOrigin, 'Content-Type': 'application/json'},
    body: JSON.stringify({curso_id: curso.id, respostas: curso.perguntas.map(q => q.certa), nome, ciente: true})});
  assert.equal((await issue('Sozinho')).status, 400);
  const response = await issue('Pessoa Fictícia');
  assert.equal(response.status, 201);
  const {codigo, url} = await response.json();
  assert.match(await (await fetch(origin + url)).text(), /Pessoa Fictícia/);
  assert.equal((await fetch(origin + '/certificado.html?codigo=AAAA-AAAA-AAAA')).status, 404);
  assert.equal((await fetch(origin + '/api/admin/educa/certificados?q=pessoa')).status, 403);
  assert.equal((await pg.query("SELECT codigo FROM educa_certificados WHERE codigo=$1", [codigo.replaceAll('-', '')])).rows.length, 1);
});

test('login próprio valida a sessão e rejeita identidade fornecida pelo visitante', async () => {
  const redirect = await fetch(origin + '/admin', {redirect: 'manual'});
  assert.equal(redirect.headers.get('location'), publicOrigin + '/entrar?return_to=%2Fadmin');
  const spoofed = await fetch(origin + '/api/admin/overview',
    {headers: {'oai-authenticated-user-id': owner.id, 'oai-authenticated-user-email': owner.email}});
  assert.equal(spoofed.status, 403);
  const login = await fetch(origin + '/entrar', {
    method: 'POST', redirect: 'manual', headers: {Origin: publicOrigin},
    body: new URLSearchParams({email: owner.email, senha: 'Senha fictícia', destino: '/admin'}),
  });
  assert.equal(login.status, 303);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  authCookie = setCookie.split(';')[0];
  const admin = await fetch(origin + '/admin', {headers: {Cookie: authCookie}});
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Sair da conta/);
  const certificates = await (await fetch(origin + '/api/admin/educa/certificados?q=fict', {headers: {Cookie: authCookie}})).json();
  assert.equal(certificates.ativo, true);
  assert.equal(certificates.items[0].nome, 'Pessoa Fictícia');
});

test('formulário público segue da entrada até a conclusão no PostgreSQL', async () => {
  const mensagem = 'Mensagem fictícia sobre o projeto.';
  const {protocolo} = await api('/api/cadastros', {status: 201, body: {
    nome: 'Pessoa fictícia', contato: 'pessoa@example.test', organizacao: '', mensagem, ciente: true,
    tipo: 'contato', perfil: 'contato', regiao: '', canal_retorno: 'email', horario_retorno: 'tarde',
    formulario_versao: '2026-11-25.1', dados_formulario: {assunto: 'projetos'},
  }});
  const privateRoute = true;
  const list = '/api/admin/crm/pedidos';
  assert.equal((await api(list + '?fila=recebidos', {privateRoute})).items[0].cadastro_id, protocolo);
  assert.equal((await api('/api/admin/formularios?interesse=projetos', {privateRoute})).total, 1);
  assert.deepEqual((await pg.query('SELECT campo,codigo FROM cadastro_opcoes WHERE cadastro_id=$1', [protocolo])).rows,
    [{campo: 'assunto', codigo: 'projetos'}]);
  await assert.rejects(pg.query('UPDATE cadastros SET mensagem=$1 WHERE id=$2', ['Alterada', protocolo]),
    /formulario_original_somente_leitura/);
  await api('/api/admin/crm/ficha-recebida', {privateRoute, body: {id: protocolo}});
  // Resposta registrada antes do acompanhamento: marca o formulário como em contato no PostgreSQL.
  await api('/api/admin/crm/respostas', {privateRoute, body: {cadastro_id: protocolo, canal: 'email', modelo: 'recebido', registro: ''}});
  assert.equal((await pg.query('SELECT situacao FROM cadastros WHERE id=$1', [protocolo])).rows[0].situacao, 'em_contato');
  const path = '/api/admin/crm/formularios/andamento';
  const {id} = await api(path, {privateRoute, body: {
    cadastro_id: protocolo, acao: 'analisar', destino: 'Equipe de projetos', registro: 'Confirmar disponibilidade.',
  }});
  await api('/api/admin/crm/respostas', {privateRoute, body: {cadastro_id: protocolo, canal: 'email', modelo: 'informacoes', registro: 'Teste.'}});
  assert.equal((await api(list + '?fila=sem_responsavel', {privateRoute})).items[0].id, id);
  assert.equal((await api(list + '?fila=atrasados', {privateRoute})).total, 0);
  const ongoing = await api('/api/admin/crm/casos/' + id, {privateRoute});
  assert.equal(ongoing.cadastro.mensagem, mensagem);
  await api(path, {privateRoute, body: {
    id, atualizado_em: ongoing.item.atualizado_em, acao: 'concluir', registro: 'Orientações concluídas.',
  }});
  const complete = await api(list + '?fila=concluidos', {privateRoute});
  assert.equal(complete.items[0].id, id);
  assert.equal((await api('/api/impacto')).totais.cadastros, 1);
  // Relatório do período no PostgreSQL: conta o pedido concluído e não expõe contato nem mensagem.
  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const report = await api('/api/admin/crm/relatorio?inicio=2026-01-01&fim=' + hoje, {privateRoute});
  assert.equal(report.resumo.pedidos_recebidos, 1);
  assert.equal(report.resumo.concluidos_no_periodo, 1);
  assert.equal(report.items[0].destino, 'Equipe de projetos');
  assert.ok(!JSON.stringify(report).includes('pessoa@example.test') && !JSON.stringify(report).includes(mensagem));
  const full = await api('/api/admin/crm/relatorio?completo=1&inicio=2026-01-01&fim=' + hoje, {privateRoute});
  assert.equal(full.items[0].contato, 'pessoa@example.test');
  assert.equal(full.items[0].mensagem, mensagem);
  assert.ok(Number.isSafeInteger((await api('/api/admin/crm/resumo', {privateRoute})).retornos_vencidos));
  await api('/api/admin/crm/relatorio?inicio=2026-01-01&fim=2026-01-31', {status: 403});
});

test('agenda, voluntariado, parcerias e auditoria gravam no próprio banco', async () => {
  const privateRoute = true;
  const today = new Date().toISOString().slice(0, 10);
  const {id} = await api('/api/admin/operacao-calendario', {privateRoute, body: {
    criar_id: crypto.randomUUID(), titulo: 'Oficina fictícia', data_local: today, hora_local: '09:30',
    situacao: 'planejado', categoria: 'compromisso', local: 'Sala de teste', descricao: '',
  }});
  assert.ok(id);
  // A grade mensal da Agenda usa json_group_array, traduzido para o PostgreSQL.
  const month = await api('/api/admin/operacao-agenda?mes=' + today.slice(0, 7), {privateRoute});
  assert.ok(Array.isArray(month.items));
  const audit = await api('/api/admin/atividade', {privateRoute});
  assert.ok(audit.items.some(row => row.registro_id === id));
  const partnerPath = '/api/admin/impacto/parcerias';
  const partner = {id: crypto.randomUUID(), nome: 'Parceiro fictício', contribuicao: 'Doações', publicada: false, versao: 0};
  await api(partnerPath, {privateRoute, body: partner});
  await api(partnerPath, {privateRoute, body: {...partner, versao: 1, publicada: true}});
  assert.deepEqual((await api('/api/impacto')).parcerias, [{nome: partner.nome, logo: null}]);
  await api('/api/admin/crm/voluntarios/cadastrar', {privateRoute, status: 201, body: {
    id: crypto.randomUUID(), nome: 'Voluntário fictício', contato: 'voluntario@example.test',
    regiao: 'Samambaia, Brasília', motivacao: 'Ajudar na organização de eventos', area_atuacao: 'Ação social',
    disponibilidade: 'Sábado de manhã', primeira_atividade: 'Organizar doações', conversa_data: today,
  }});
  assert.equal((await api('/api/impacto')).totais.voluntarios, 1);
});

test('objetivos importados mantêm posição, chave composta e vínculo com o projeto', async () => {
  const privateRoute = true;
  const path = '/api/admin/projetos-site';
  const {items} = await api(path, {privateRoute});
  const project = items.find(item => item.id === importedProject);
  assert.deepEqual(project.objetivos, ['Organizar oficinas', 'Preparar a agenda']);
  assert.deepEqual((await pg.query('SELECT posicao,texto FROM projeto_objetivos WHERE projeto_id=$1 ORDER BY posicao', [importedProject])).rows,
    [{posicao: 1, texto: 'Organizar oficinas'}, {posicao: 2, texto: 'Preparar a agenda'}]);
  await assert.rejects(pg.query('INSERT INTO projeto_objetivos VALUES ($1,1,$2)', [importedProject, 'Outro objetivo']), {code: '23505'});
  await assert.rejects(pg.query('INSERT INTO projeto_objetivos VALUES ($1,1,$2)', [crypto.randomUUID(), 'Sem projeto']), {code: '23503'});
  const saved = await api(path, {privateRoute, body: {...project, objetivos: ['Novo objetivo']}});
  assert.deepEqual(saved.item.objetivos, ['Novo objetivo']);
  const rows = await pg.query('SELECT posicao,texto FROM projeto_objetivos WHERE projeto_id=$1', [importedProject]);
  assert.deepEqual(rows.rows, [{posicao: 1, texto: 'Novo objetivo'}]);
});

test('excluir post no PostgreSQL rejeita a versão antiga e preserva o projeto', async () => {
  const privateRoute = true;
  const path = '/api/admin/atualizacoes';
  const {item} = await api(path, {privateRoute, status: 201, body: {
    titulo: 'Relato fictício para excluir',
    resumo: '',
    conteudo: '',
    data_realizacao: '2026-10-01',
    projeto_publico_id: importedProject,
    fotos_autorizadas: false,
    publicada: false,
    fotos: [],
  }});
  const confirmation = {id: item.id, versao: item.versao, confirmacao: item.id};
  const deletionCount = async () => Number((await pg.query(
    "SELECT count(*) AS total FROM auditoria WHERE registro_id=$1 AND acao='excluir_acao'", [item.id]
  )).rows[0].total);
  await api(path + '/excluir', {privateRoute, status: 409, body: {...confirmation, versao: item.versao + 1}});
  assert.equal(await deletionCount(), 0);
  assert.equal((await api(path + '?id=' + item.id, {privateRoute})).item.id, item.id);
  await api(path + '/excluir', {privateRoute, body: confirmation});
  await api(path + '?id=' + item.id, {privateRoute, status: 404});
  const {items} = await api('/api/admin/projetos-site', {privateRoute});
  assert.ok(items.some(project => project.id === importedProject));
  assert.equal(await deletionCount(), 1);
});

test('confere os arquivos da migração localmente sem credenciais e rejeita alteração', () => {
  const root = mkdtempSync(join(tmpdir(), 'ima-conferencia-'));
  try {
    const files = join(root, 'files');
    mkdirSync(join(files, 'institucional'), {recursive: true});
    const key = 'institucional/estatuto-social.pdf';
    const document = Buffer.from('estatuto fictício');
    writeFileSync(join(files, key), document);
    const manifest = join(root, 'inventario.json');
    writeFileSync(manifest, JSON.stringify({
      version: 1,
      tables: Object.fromEntries(Object.keys(definition.tables).map(table => [table, []])),
      files: [{key, size: document.length, sha256: createHash('sha256').update(document).digest('hex')}],
    }));
    const args = [join(__dirname, 'import.cjs'), manifest, files, '--conferir'];
    const run = () => execFileSync(process.execPath, args, {env: {}, encoding: 'utf8', stdio: 'pipe'});
    assert.match(run(), /1 arquivos conferidos localmente/);
    document[0] ^= 1;
    writeFileSync(join(files, key), document);
    assert.throws(run, error => error.status === 1 && error.stderr.includes('Arquivo divergente da exportação.'));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('instalação nova prepara o catálogo de apoios do CRM no PostgreSQL', async () => {
  const base = await api('/api/admin/crm/base', {privateRoute: true});
  assert.ok(base);
  const [{total}] = (await pg.query('SELECT count(*)::int AS total FROM instituto.crm_servicos')).rows;
  assert.ok(total > 0);
  await api('/api/admin/crm/base', {privateRoute: true});
  assert.equal((await pg.query('SELECT count(*)::int AS total FROM instituto.crm_servicos')).rows[0].total, total);
});

test('ficha de acompanhamento: encerrar sem apoio e reabrir com histórico', async () => {
  const privateRoute = true;
  const {protocolo} = await api('/api/cadastros', {status: 201, body: {
    nome: 'Família fictícia para encerrar', contato: 'encerrar@example.test', organizacao: '', mensagem: 'Pedido fictício.',
    ciente: true, tipo: 'acolhimento', perfil: 'receber_apoio', regiao: 'Região fictícia', canal_retorno: 'email',
    horario_retorno: 'tarde', formulario_versao: '2026-11-25.1', dados_formulario: {destinatario: 'familia', apoio_principal: 'utensilios'},
  }});
  const base = await api('/api/admin/crm/base', {privateRoute});
  const {id} = await api('/api/admin/crm/casos', {privateRoute, body: {
    iniciar_triagem: true, cadastro_id: protocolo, servico_id: base.servicos[0].id, profissional_id: '', projeto_id: '',
    projeto_publico_id: '', etapa: 'em_analise', prioridade: 'normal', prazo: '', proxima_acao: '', notas: '',
  }});
  let ficha = await api('/api/admin/crm/casos/' + id, {privateRoute});
  await api('/api/admin/crm/casos/encerrar', {privateRoute, status: 400, body: {id, atualizado_em: ficha.item.atualizado_em, motivo: 'outro', registro: ''}});
  await api('/api/admin/crm/casos/encerrar', {privateRoute, body: {id, atualizado_em: ficha.item.atualizado_em, motivo: 'sem_retorno', registro: 'Três tentativas sem resposta.'}});
  ficha = await api('/api/admin/crm/casos/' + id, {privateRoute});
  assert.equal(ficha.item.etapa, 'arquivado');
  assert.ok(ficha.historico.some(row => /encerrado sem apoio\. Motivo: Sem retorno da pessoa/.test(row.texto)));
  assert.ok((await api('/api/admin/crm/pedidos?fila=concluidos', {privateRoute})).items.some(row => row.id === id));
  await api('/api/admin/crm/casos/encerrar', {privateRoute, status: 409, body: {id, atualizado_em: ficha.item.atualizado_em, motivo: 'sem_retorno'}});
  await api('/api/admin/crm/casos/reabrir', {privateRoute, status: 400, body: {id, atualizado_em: ficha.item.atualizado_em, registro: ''}});
  await api('/api/admin/crm/casos/reabrir', {privateRoute, body: {id, atualizado_em: ficha.item.atualizado_em, registro: 'A família voltou a fazer contato.'}});
  ficha = await api('/api/admin/crm/casos/' + id, {privateRoute});
  assert.equal(ficha.item.etapa, 'em_analise');
  assert.ok(ficha.historico.some(row => /reaberto\. Motivo: A família voltou/.test(row.texto)));
  assert.ok((await api('/api/admin/crm/pedidos?fila=pendentes', {privateRoute})).items.some(row => row.id === id));
});

test('arquivo ausente no Supabase (HEAD 400) não derruba a lista de documentos', async () => {
  const {privateBucket} = require('./storage.cjs');
  const calls = [];
  const bucket = privateBucket({supabaseUrl: 'https://storage.example.test', secretKey: 'chave-ficticia', bucket: 'teste',
    request: async (url, options) => { calls.push(options.method); return new Response(null, {status: 400}); }});
  assert.equal(await bucket.head('institucional/estatuto-social.pdf'), null);
  await assert.rejects(bucket.get('institucional/estatuto-social.pdf'), /Armazenamento indisponível \(400\)/);
  assert.deepEqual(calls, ['HEAD', 'GET']);
  const response = await fetch(origin + '/api/admin/documentos', {headers: {Origin: publicOrigin, Cookie: authCookie}});
  assert.equal(response.status, 200);
});

test('pedido de apoio é classificado e concluído com a entrega no PostgreSQL', async () => {
  const privateRoute = true;
  const {protocolo} = await api('/api/cadastros', {status: 201, body: {
    nome: 'Solicitante fictícia', contato: 'solicitante@example.test', organizacao: '', mensagem: 'Preciso de uma cesta, mensagem fictícia.', ciente: true,
    tipo: 'acolhimento', perfil: 'receber_apoio', regiao: 'Brasília - DF', canal_retorno: 'email', horario_retorno: 'tarde',
    formulario_versao: '2026-12-01.1', dados_formulario: {destinatario: 'para_mim', apoio_principal: 'alimentos'},
  }});
  await api('/api/admin/crm/servicos/iniciais', {privateRoute, body: {confirmado: true}});
  const base = await api('/api/admin/crm/base', {privateRoute});
  const cesta = base.servicos.find(s => s.tipo === 'cesta');
  const {id} = await api('/api/admin/crm/casos', {privateRoute, body: {cadastro_id: protocolo, iniciar_triagem: true,
    etapa: 'em_analise', servico_id: cesta.id, prioridade: 'normal', proxima_acao: 'Combinar a entrega', notas: ''}});
  const ficha = await api('/api/admin/crm/casos/' + id, {privateRoute});
  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  await api('/api/admin/crm/casos/concluir', {privateRoute, body: {id, atualizado_em: ficha.item.atualizado_em,
    realizacao: {data_ocorrencia: hoje, quantidade: 1, notas: 'Cesta entregue, registro fictício.'}}});
  const concluida = await api('/api/admin/crm/casos/' + id, {privateRoute});
  assert.equal(concluida.item.etapa, 'concluido');
  assert.ok(concluida.historico.some(m => /concluído/i.test(m.texto)));
  assert.equal(concluida.cadastro.mensagem, 'Preciso de uma cesta, mensagem fictícia.');
  const acompanhamento = await api('/api/acompanhar', {body: {codigo: protocolo.slice(0, 8).toUpperCase(), contato: 'SOLICITANTE@example.test'}});
  assert.equal(acompanhamento.passo, 'concluido');
  assert.equal(acompanhamento.etapa, 'Concluído');
  assert.ok(!JSON.stringify(acompanhamento).includes('solicitante'));
  await api('/api/acompanhar', {status: 404, body: {codigo: protocolo.slice(0, 8), contato: 'outra@example.test'}});
  const anual = await api('/api/transparencia/anual');
  const atual = anual.anos.find(r => r.ano === anual.ano_atual);
  assert.ok(atual.cadastros >= 1);
  assert.ok(atual.pessoas >= 1);
  assert.ok(atual.cestas >= 1);
  assert.ok((await api('/api/impacto')).totais.cestas >= 1);
});

test('campanha com meta é salva no PostgreSQL e aparece no site', async () => {
  const privateRoute = true;
  const estado = await api('/api/admin/campanhas', {privateRoute});
  const salvo = await api('/api/admin/campanhas', {privateRoute, body: {versao: estado.versao, titulo: 'Campanha fictícia', descricao: '', unidade: 'itens', meta: 40, alcancado: 10, ativa: true}});
  await api('/api/admin/campanhas', {privateRoute, status: 409, body: {versao: estado.versao, titulo: 'Outra fictícia', unidade: 'itens', meta: 5, ativa: true}});
  const {campanhas} = await api('/api/campanhas');
  assert.equal(campanhas.find(c => c.id === salvo.id).percentual, 25);
});

test('agenda pública e inscrição de voluntário funcionam no PostgreSQL', async () => {
  const privateRoute = true;
  const data = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const criar_id = require('node:crypto').randomUUID();
  await api('/api/admin/operacao-calendario', {privateRoute, body: {criar_id, titulo: 'Ação fictícia PG', categoria: 'evento', data_local: data,
    hora_local: '10:00', local: 'Local fictício', descricao: '', situacao: 'planejado', publico: true, vagas: 3}});
  const {acoes} = await api('/api/agenda');
  assert.equal(acoes.find(a => a.id === criar_id).vagas_restantes, 3);
  const {protocolo} = await api('/api/agenda/inscricao', {status: 201, body: {acao_id: criar_id, nome: 'Pessoa fictícia', contato: 'pessoa@example.test', ciente: true}});
  const depois = await api('/api/agenda');
  assert.equal(depois.acoes.find(a => a.id === criar_id).vagas_restantes, 2);
  const etapa = await api('/api/acompanhar', {body: {codigo: protocolo.slice(0, 8), contato: 'pessoa@example.test'}});
  assert.equal(etapa.tipo, 'Inscrição de voluntariado');
});

test('aviso por e-mail fica desligado sem configuração e não leva dados pessoais', async () => {
  const {newRequestNotifier} = require('./notify.cjs');
  assert.equal(newRequestNotifier({}, {origin: 'https://exemplo.test'}), null);
  assert.equal(newRequestNotifier({IMA_SMTP_USER: 'a@example.test', IMA_SMTP_PASS: 'x'}, {origin: 'https://exemplo.test'}), null);
  const enviados = [];
  let agora = 0;
  const avisar = newRequestNotifier({IMA_SMTP_USER: 'aviso@example.test', IMA_SMTP_PASS: 'senha-ficticia', IMA_ALERT_TO: 'equipe@example.test, invalido'},
    {origin: 'https://exemplo.test', sender: async m => enviados.push(m), now: () => agora});
  assert.equal(await avisar({tipo: 'acolhimento', codigo: 'A1B2C3D4'}), true);
  assert.deepEqual(enviados[0].to, ['equipe@example.test']);
  assert.equal(enviados[0].host, 'smtp.gmail.com');
  assert.match(enviados[0].text, /A1B2C3D4/);
  assert.match(enviados[0].text, /https:\/\/exemplo\.test\/admin#crm/);
  for (let i = 0; i < 25; i++) await avisar({tipo: 'contato', codigo: 'X'});
  assert.equal(enviados.length, 20);
  agora = 3600001;
  assert.equal(await avisar({tipo: 'contato', codigo: 'Y'}), true);
});
