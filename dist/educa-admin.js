// Área "Cursos do Educa" do painel: cursos, aulas, perguntas e certificados emitidos.
export function initEducaAdmin({api, el}) {
  const $ = selector => document.querySelector(selector);
  const form = $('#educa-form'), status = $('#educa-status'), formStatus = $('#educa-form-status');
  const lessons = $('#educa-lessons'), questions = $('#educa-questions');
  let courses = [], version = '', editing = '', dirty = false, serial = 0;
  const day = value => String(value).slice(0, 10).split('-').reverse().join('/');
  const button = (label, action, className = 'text-button') => { const b = el('button', label, className); b.type = 'button'; b.addEventListener('click', action); return b; };
  const field = (label, name, value, options = {}) => {
    const wrap = el('label', label), input = document.createElement(options.rows ? 'textarea' : 'input');
    input.dataset.f = name; input.value = value ?? '';
    for (const [key, v] of Object.entries(options)) input[key] = v;
    wrap.append(input); return wrap;
  };
  const renumber = () => {
    [...lessons.children].forEach((box, i) => { box.querySelector('legend').textContent = 'Aula ' + (i + 1); });
    [...questions.children].forEach((box, i) => { box.querySelector('legend').textContent = 'Pergunta ' + (i + 1); });
  };
  const box = parent => {
    const set = el('fieldset', undefined, 'educa-admin-box'), tools = el('div', undefined, 'educa-admin-tools');
    set.append(el('legend', ''), tools);
    tools.append(
      button('Subir', () => { set.previousElementSibling?.before(set); dirty = true; renumber(); }),
      button('Descer', () => { set.nextElementSibling?.after(set); dirty = true; renumber(); }),
      button('Tirar', () => { if (confirm('Tirar este item do curso?')) { set.remove(); dirty = true; renumber(); } }));
    parent.append(set); return set;
  };
  const addLesson = (a = {titulo: '', minutos: 8, texto: '', video_url: '', materiais: []}) => {
    const set = box(lessons), row = el('div', undefined, 'educa-admin-row');
    row.append(field('Título', 'titulo', a.titulo, {maxLength: 120, required: true}), field('Minutos', 'minutos', a.minutos, {type: 'number', min: 1, max: 240, required: true}));
    set.append(row, field('Texto da aula', 'texto', a.texto, {rows: 10, maxLength: 12000}),
      field('Link do vídeo (YouTube ou Vimeo, se tiver)', 'video_url', a.video_url, {type: 'url', maxLength: 300}),
      field('Materiais: um por linha, no formato Nome | https://link', 'materiais', a.materiais.map(m => m.titulo + ' | ' + m.url).join('\n'), {rows: 2}));
    renumber(); return set;
  };
  const addQuestion = (q = {pergunta: '', opcoes: ['', '', ''], certa: 0, explicacao: ''}) => {
    const set = box(questions), group = 'educa-certa-' + (++serial);
    set.append(field('Pergunta', 'pergunta', q.pergunta, {maxLength: 300, required: true}));
    for (let i = 0; i < Math.max(4, q.opcoes.length); i++) {
      const row = el('div', undefined, 'educa-admin-option'), radio = document.createElement('input'), text = document.createElement('input');
      radio.type = 'radio'; radio.name = group; radio.checked = i === q.certa; radio.setAttribute('aria-label', 'Resposta ' + (i + 1) + ' é a certa');
      text.value = q.opcoes[i] || ''; text.maxLength = 200; text.placeholder = 'Resposta ' + (i + 1); text.setAttribute('aria-label', 'Resposta ' + (i + 1));
      row.append(radio, text); set.append(row);
    }
    set.append(field('Explicação que aparece depois', 'explicacao', q.explicacao, {rows: 2, maxLength: 400}));
    renumber(); return set;
  };
  const open = course => {
    if (dirty && !confirm('Há mudanças que ainda não foram salvas. Abrir outro curso mesmo assim?')) return;
    editing = course?.id || '';
    const c = course || {titulo: '', resumo: '', publico: '', ordem: Math.max(0, ...courses.map(item => item.ordem)) + 10, fontes: [], publicado: false, certificado: false, aulas: [], perguntas: []};
    for (const name of ['titulo', 'resumo', 'publico', 'ordem']) form[name].value = c[name];
    form.fontes.value = c.fontes.join('\n'); form.publicado.checked = c.publicado; form.certificado.checked = c.certificado;
    lessons.replaceChildren(); questions.replaceChildren();
    c.aulas.forEach(addLesson); c.perguntas.forEach(addQuestion); if (!course) addLesson();
    $('#educa-form-title').textContent = course ? 'Editar: ' + c.titulo : 'Novo curso';
    $('#educa-remove').hidden = !course; formStatus.textContent = ''; dirty = false; form.hidden = false;
    $('#educa-form-title').focus();
  };
  const read = () => {
    const value = (set, name) => set.querySelector('[data-f="' + name + '"]').value;
    return {
      titulo: form.titulo.value, resumo: form.resumo.value, publico: form.publico.value, ordem: Number(form.ordem.value),
      publicado: form.publicado.checked, certificado: form.certificado.checked,
      fontes: form.fontes.value.split('\n').map(v => v.trim()).filter(Boolean),
      aulas: [...lessons.children].map(set => ({
        titulo: value(set, 'titulo'), minutos: Number(value(set, 'minutos')), texto: value(set, 'texto'), video_url: value(set, 'video_url'),
        materiais: value(set, 'materiais').split('\n').map(v => v.trim()).filter(Boolean).map(line => { const cut = line.lastIndexOf('|'); return {titulo: line.slice(0, Math.max(0, cut)).trim(), url: line.slice(cut + 1).trim()}; })})),
      perguntas: [...questions.children].map(set => {
        // Respostas em branco são ignoradas; a certa continua sendo a mesma.
        const rows = [...set.querySelectorAll('.educa-admin-option')].map(row => ({text: row.lastChild.value.trim(), right: row.firstChild.checked})).filter(row => row.text);
        return {pergunta: value(set, 'pergunta'), opcoes: rows.map(row => row.text), certa: rows.findIndex(row => row.right), explicacao: value(set, 'explicacao')};
      }),
    };
  };
  const paint = () => {
    const list = $('#educa-list'); list.replaceChildren();
    if (!courses.length) list.append(el('li', 'Nenhum curso ainda.'));
    for (const c of courses) {
      const item = el('li'), text = el('div'), tools = el('div', undefined, 'educa-admin-tools');
      text.append(el('strong', c.titulo), el('span', c.aulas.length + ' aulas · ' + c.perguntas.length + ' perguntas · ' + (c.publicado ? 'no site' : 'rascunho')));
      const link = el('a', c.publicado ? 'Ver no site' : 'Ver prévia', 'text-button');
      link.href = '/curso-' + c.id + '.html' + (c.publicado ? '' : '?preview=1'); link.target = '_blank'; link.rel = 'noopener';
      tools.append(button('Editar', () => open(c), 'button secondary'), link); item.append(text, tools); list.append(item);
    }
  };
  const loadCertificates = async (q = '') => {
    const data = await api('/api/admin/educa/certificados?q=' + encodeURIComponent(q)), rows = $('#educa-certs-rows');
    $('#educa-certs-total').textContent = !data.ativo ? 'A tabela de certificados ainda não foi criada no banco.' : data.total ? data.total + (data.total === 1 ? ' certificado emitido.' : ' certificados emitidos.') + ' A lista mostra até 100, do mais novo para o mais antigo.' : 'Nenhum certificado emitido ainda.';
    rows.replaceChildren();
    for (const c of data.items) {
      const tr = el('tr'), code = el('td'), link = el('a', c.codigo), action = el('td');
      link.href = '/certificado.html?codigo=' + c.codigo; link.target = '_blank'; link.rel = 'noopener'; code.append(link);
      action.append(button('Excluir', async () => {
        if (!confirm('Excluir o certificado de ' + c.nome + '? O código deixa de funcionar e não dá para desfazer.')) return;
        try { await api('/api/admin/educa/certificados/excluir', {codigo: c.codigo}); await loadCertificates(q); } catch (error) { status.textContent = error.message; }
      }));
      tr.append(el('td', c.nome), el('td', c.curso_titulo), el('td', day(c.concluido_em)), code, action); rows.append(tr);
    }
  };
  const load = async () => {
    if (dirty) return;
    try { const data = await api('/api/admin/educa/cursos'); courses = data.items; version = data.versao; paint(); await loadCertificates(); } catch (error) { status.textContent = error.message; }
  };
  $('#educa-new').addEventListener('click', () => open());
  $('#educa-add-lesson').addEventListener('click', () => { dirty = true; addLesson().querySelector('input').focus(); });
  $('#educa-add-question').addEventListener('click', () => { dirty = true; addQuestion().querySelector('input').focus(); });
  $('#educa-cancel').addEventListener('click', () => { if (dirty && !confirm('Fechar sem salvar as mudanças?')) return; dirty = false; form.hidden = true; });
  form.addEventListener('input', () => { dirty = true; });
  window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
  $('#educa-remove').addEventListener('click', async () => {
    if (!confirm('Excluir este curso? As aulas e perguntas serão apagadas. Os certificados já emitidos continuam valendo.')) return;
    try { await api('/api/admin/educa/cursos/excluir', {id: editing, versao: version}); dirty = false; form.hidden = true; status.textContent = 'Curso excluído.'; await load(); } catch (error) { formStatus.textContent = error.message; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault(); const save = form.querySelector('[type=submit]'); save.disabled = true; formStatus.textContent = 'Salvando…';
    try {
      const published = form.publicado.checked;
      await api('/api/admin/educa/cursos', {...read(), id: editing || undefined, versao: version});
      dirty = false; form.hidden = true; await load(); status.textContent = published ? 'Curso salvo e publicado.' : 'Rascunho salvo.';
    } catch (error) { formStatus.textContent = error.message; }
    save.disabled = false;
  });
  $('#educa-certs-search').addEventListener('submit', event => { event.preventDefault(); loadCertificates(event.target.q.value).catch(error => { status.textContent = error.message; }); });
  return {load};
}
