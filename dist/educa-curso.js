// Curso do Educa: uma aula por vez, progresso guardado só neste aparelho, perguntas e certificado.
// Sem este arquivo as aulas continuam todas visíveis na página.
for (const button of document.querySelectorAll('[data-imprimir]')) {
  button.hidden = false;
  button.addEventListener('click', () => window.print());
}

const course = document.querySelector('[data-curso]');
if (course) {
  const lessons = [...course.querySelectorAll('[data-aula]')];
  const items = [...course.querySelectorAll('.educa-passos li')];
  const nav = course.querySelector('[data-navega]');
  const back = nav.querySelector('[data-voltar]'), next = nav.querySelector('[data-seguir]');
  const progress = course.querySelector('[data-progresso]');
  const quiz = course.querySelector('[data-perguntas]'), issue = course.querySelector('[data-certificado]');
  const id = course.dataset.curso, key = 'ima-educa-' + id;
  let done = new Set(), current = 0, busy = false;
  try { done = new Set(JSON.parse(localStorage.getItem(key)) || []); } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify([...done])); } catch {} };

  const paint = () => {
    items.forEach((item, i) => {
      const link = item.firstElementChild, finished = done.has(lessons[i].id);
      item.classList.toggle('feita', finished);
      if (i === current) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current');
      const name = item.querySelector('span').textContent;
      link.setAttribute('aria-label', name + (finished ? ' (concluída)' : ''));
      link.title = name;
    });
    const count = lessons.filter(lesson => done.has(lesson.id)).length;
    progress.textContent = count === lessons.length ? 'Curso concluído. Parabéns!' : count ? count + ' de ' + lessons.length + ' partes concluídas.' : 'Leia no seu ritmo.';
    back.hidden = current === 0;
    next.hidden = quiz ? current === lessons.length - 1 : done.has(lessons[current].id) && current === lessons.length - 1;
    next.textContent = current < lessons.length - 1 ? 'Concluir e seguir' : 'Concluir o curso';
  };
  const show = (index, move) => {
    current = Math.max(0, Math.min(lessons.length - 1, index));
    lessons.forEach((lesson, i) => { lesson.hidden = i !== current; });
    paint();
    if (!move) return;
    history.replaceState(null, '', '#' + lessons[current].id);
    lessons[current].scrollIntoView({block: 'start'});
    lessons[current].querySelector('h2').focus({preventScroll: true});
  };
  items.forEach((item, i) => item.firstElementChild.addEventListener('click', event => { event.preventDefault(); show(i, true); }));
  back.addEventListener('click', () => show(current - 1, true));
  next.addEventListener('click', () => {
    done.add(lessons[current].id); save();
    if (current < lessons.length - 1) show(current + 1, true); else paint();
  });
  window.addEventListener('hashchange', () => { const i = lessons.findIndex(l => '#' + l.id === location.hash); if (i >= 0) show(i, true); });

  course.classList.add('educa-passo-a-passo');
  nav.hidden = false;
  const linked = lessons.findIndex(lesson => '#' + lesson.id === location.hash);
  const pending = lessons.findIndex(lesson => !done.has(lesson.id));
  show(linked >= 0 ? linked : pending > 0 ? pending : 0, false);

  const post = async (path, data) => {
    const response = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(body.error || 'Não foi possível concluir. Tente novamente.');
    return body;
  };
  const answers = () => [...quiz.querySelectorAll('[data-pergunta]')].map(field => Number(field.querySelector('input:checked')?.value ?? -1));
  const run = async (form, status, task) => {
    if (busy) return;
    busy = true; status.textContent = 'Aguarde…';
    try { await task(); } catch (error) { status.textContent = error instanceof TypeError ? 'Sem conexão com a internet. Tente novamente.' : error.message; }
    busy = false;
  };
  quiz?.addEventListener('submit', event => {
    event.preventDefault();
    const status = quiz.querySelector('[data-resultado]');
    run(quiz, status, async () => {
      const result = await post('/api/educa/conferir', {curso_id: id, respostas: answers()});
      quiz.querySelectorAll('[data-pergunta]').forEach((field, i) => {
        const note = field.querySelector('.educa-retorno'), item = result.itens[i];
        note.hidden = false; note.dataset.certo = item.certo ? 'sim' : 'nao';
        note.textContent = (item.certo ? 'Certo. ' : 'Ainda não. ') + item.explicacao;
      });
      status.textContent = 'Você acertou ' + result.acertos + ' de ' + result.itens.length + '.' + (result.aprovado ? issue ? ' Agora é só emitir o certificado.' : ' Curso concluído!' : ' Leia as explicações e tente de novo.');
      if (result.aprovado) { done.add('perguntas'); save(); paint(); }
      if (issue) { issue.hidden = !result.aprovado; if (result.aprovado) issue.querySelector('h3').focus(); }
    });
  });
  quiz?.addEventListener('change', event => { const note = event.target.closest('[data-pergunta]')?.querySelector('.educa-retorno'); if (note) note.hidden = true; });
  issue?.addEventListener('submit', event => {
    event.preventDefault();
    const status = issue.querySelector('[data-emissao]');
    run(issue, status, async () => {
      const result = await post('/api/educa/certificado', {curso_id: id, respostas: answers(), nome: issue.nome.value, website: issue.website.value, ciente: issue.ciente.checked});
      status.textContent = 'Certificado emitido. Abrindo…';
      location.href = result.url;
    });
  });
}
