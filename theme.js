// Переключатель тёмной темы. Выбор помнится в браузере посетителя; без выбора сайт светлый, как задумано брендом.
(function () {
  const root = document.documentElement;
  const metaTc = document.querySelector('meta[name="theme-color"]');
  const buttons = document.querySelectorAll('.ks-theme, .ks-theme-link');
  const isDark = () => root.getAttribute('data-theme') === 'dark';
  const paint = () => {
    const dark = isDark();
    buttons.forEach((b) => { b.setAttribute('aria-pressed', dark ? 'true' : 'false'); b.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему'); });
    if (metaTc) metaTc.setAttribute('content', '#211D1B');
  };
  const apply = (dark) => {
    if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    try { localStorage.setItem('ks-theme', dark ? 'dark' : 'light'); } catch (e) { /* без хранилища тема просто не запомнится */ }
    paint();
  };
  buttons.forEach((b) => b.addEventListener('click', () => {
    const next = !isDark();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !calm) { try { document.startViewTransition(() => apply(next)); return; } catch (e) { /* ниже без анимации */ } }
    apply(next);
  }));
  paint();
})();
