(() => {
 const menu = document.querySelector('.mobile-navigation');
 if (!menu) return;
 const trigger = menu.querySelector('summary');
 menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { menu.open = false; }));
 document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.open) { menu.open = false; trigger.focus(); } });
 document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
 window.matchMedia('(max-width: 850px)').addEventListener('change', () => { menu.open = false; });
})();
