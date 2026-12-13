(() => {
  const buttons = document.querySelectorAll('.color-mode-switch button');
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = null;
  try { preference = localStorage.getItem('portfolio-color-mode'); } catch (_) {}
  if (preference !== 'light' && preference !== 'dark') preference = null;
  function apply(mode) {
    document.documentElement.dataset.colorMode = mode;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.colorMode === mode)));
  }
  apply(preference || (system.matches ? 'dark' : 'light'));
  buttons.forEach(button => button.addEventListener('click', () => {
    preference = button.dataset.colorMode;
    apply(preference);
    try { localStorage.setItem('portfolio-color-mode', preference); } catch (_) {}
  }));
  const followSystem = event => { if (!preference) apply(event.matches ? 'dark' : 'light'); };
  if (system.addEventListener) system.addEventListener('change', followSystem);
  else system.addListener(followSystem);
  window.addEventListener('storage', event => {
    if (event.key !== 'portfolio-color-mode' && event.key !== null) return;
    preference = event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : null;
    apply(preference || (system.matches ? 'dark' : 'light'));
  });
})();
