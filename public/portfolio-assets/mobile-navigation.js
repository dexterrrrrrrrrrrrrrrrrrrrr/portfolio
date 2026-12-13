(() => {
 const menu = document.querySelector('.mobile-navigation');
 if (!menu) return;
 const trigger = menu.querySelector('.mobile-menu-toggle');
 const links = menu.querySelector('nav');
 function setOpen(open) {
  menu.dataset.open = String(open);
  trigger.setAttribute('aria-expanded', String(open));
  links.hidden = !open;
 }
 trigger.addEventListener('click', () => setOpen(menu.dataset.open !== 'true'));
 menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setOpen(false)));
 document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.dataset.open === 'true') { setOpen(false); trigger.focus(); }
 });
 document.addEventListener('click', event => { if (!menu.contains(event.target)) setOpen(false); });
 const breakpoint = window.matchMedia('(max-width: 850px)');
 if (breakpoint.addEventListener) breakpoint.addEventListener('change', () => setOpen(false));
 else breakpoint.addListener(() => setOpen(false));
 setOpen(false);
})();
