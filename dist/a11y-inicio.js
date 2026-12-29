// Script comum no <head>, sem defer e sem type="module", para a página não piscar.
(function () {
  var raiz = document.documentElement, p = {};
  try { p = JSON.parse(localStorage.getItem('ima-acessibilidade')) || {}; } catch (e) {}
  if (p.parado === undefined) {
    try { p.parado = localStorage.getItem('ima-animacoes') === 'pausadas'; } catch (e) {}
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) p.parado = true;
  }
  window.imaAcessibilidade = {
    pref: p,
    aplicar: function () {
      var liga = function (nome, valor) {
        if (valor) raiz.setAttribute('data-a11y-' + nome, valor === true ? '' : valor);
        else raiz.removeAttribute('data-a11y-' + nome);
      };
      liga('letra', [1, 2, 3].indexOf(p.letra) >= 0 && String(p.letra));
      ['espaco', 'fonte', 'contraste', 'calmo', 'links'].forEach(function (n) { liga(n, p[n] === true); });
      liga('parado', p.parado === true || p.calmo === true);
      // O cinema.js lê esta chave ao iniciar.
      try { localStorage.setItem('ima-animacoes', raiz.hasAttribute('data-a11y-parado') ? 'pausadas' : 'ativas'); } catch (e) {}
    },
    salvar: function () { try { localStorage.setItem('ima-acessibilidade', JSON.stringify(p)); } catch (e) {} }
  };
  window.imaAcessibilidade.aplicar();
})();
