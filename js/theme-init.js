/*
 * Aplica o tema salvo (ou a preferência do sistema) antes da primeira pintura.
 * Arquivo externo e síncrono para respeitar a CSP (sem scripts inline).
 */
(function () {
  var theme = null;
  try {
    var stored = window.localStorage.getItem('natalie:theme:v1');
    if (stored === 'light' || stored === 'dark') theme = stored;
  } catch (e) {
    theme = null;
  }
  if (!theme) {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();

