// Área "Visitas do site" do painel: totais sem dados pessoais.
export function initVisitsAdmin({api, el}) {
  const $ = selector => document.querySelector(selector);
  const number = value => Number(value || 0).toLocaleString('pt-BR');
  let loading = false;
  const list = (target, rows, label, total) => {
    target.replaceChildren();
    if (!rows.length) { target.append(el('li', 'Ainda sem dados neste período.', 'visits-empty')); return; }
    const max = Math.max(...rows.map(row => row.total), 1);
    for (const row of rows) {
      const item = el('li');
      const name = el('span', label(row), 'visits-name');
      const bar = el('span', undefined, 'visits-bar');
      bar.style.setProperty('--w', (row.total / max * 100).toFixed(1) + '%');
      const value = el('strong', number(row.total) + (total ? ' · ' + Math.round(row.total / total * 100) + '%' : ''));
      item.append(name, value, bar);
      target.append(item);
    }
  };
  const chart = days => {
    const target = $('#visits-chart');
    target.replaceChildren();
    const max = Math.max(...days.map(day => day.total), 1);
    const step = days.length > 60 ? 7 : days.length > 14 ? 5 : 1;
    days.forEach((day, index) => {
      const [y, m, d] = day.dia.split('-');
      const col = el('div', undefined, 'visits-col');
      col.title = d + '/' + m + '/' + y + ': ' + number(day.total) + ' página(s) vista(s)';
      const bar = el('span', undefined, 'visits-col-bar');
      bar.style.setProperty('--h', Math.max(day.total ? 3 : 0, day.total / max * 100).toFixed(1) + '%');
      col.append(bar);
      if (index % step === 0 || index === days.length - 1) col.append(el('small', d + '/' + m));
      target.append(col);
    });
    target.setAttribute('role', 'img');
    target.setAttribute('aria-label', 'Gráfico de páginas vistas por dia. Maior valor: ' + number(max) + '.');
  };
  async function load() {
    if (loading) return;
    loading = true;
    const days = $('#visits-period').value;
    $('#visits-status').textContent = 'Carregando visitas…';
    try {
      const data = await api('/api/admin/visitas?dias=' + days);
      $('#visits-body').hidden = false;
      $('#visits-total').textContent = number(data.total);
      const diff = data.anterior ? Math.round((data.total - data.anterior) / data.anterior * 100) : null;
      $('#visits-compare').textContent = diff === null ? 'Sem período anterior para comparar' : (diff >= 0 ? '+' : '') + diff + '% em relação aos ' + data.dias + ' dias anteriores';
      const action = key => data.acoes.find(row => row.evento === key)?.total || 0;
      $('#visits-doar').textContent = number(action('doar'));
      $('#visits-acolhimento').textContent = number(action('acolhimento'));
      $('#visits-aula').textContent = number(action('aula'));
      chart(data.por_dia);
      list($('#visits-pages'), data.paginas, row => row.titulo);
      const originTotal = data.origens.reduce((sum, row) => sum + row.total, 0);
      list($('#visits-origins'), data.origens, row => row.origem, originTotal);
      list($('#visits-actions'), data.acoes.filter(row => row.total), row => row.nome);
      const deviceNames = {celular: 'Celular', computador: 'Computador', tablet: 'Tablet'};
      list($('#visits-devices'), data.dispositivos, row => deviceNames[row.dispositivo] || row.dispositivo, data.total);
      $('#visits-status').textContent = data.total ? 'Período de ' + data.desde.split('-').reverse().join('/') + ' a ' + data.ate.split('-').reverse().join('/') + '.' : 'Ainda não há visitas contadas neste período. Os números começam a aparecer depois da publicação.';
    } catch (error) {
      $('#visits-status').textContent = error.message;
    } finally {
      loading = false;
    }
  }
  $('#visits-period').addEventListener('change', load);
  return {load};
}
