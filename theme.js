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
    const r = b.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    root.style.setProperty('--tx', x + 'px'); root.style.setProperty('--ty', y + 'px');
    root.style.setProperty('--tr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    b.classList.add('is-spin'); setTimeout(() => b.classList.remove('is-spin'), 520);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || !document.startViewTransition) { apply(next); return; }
    // Настоящая смена: новая тема раскрывается кругом от кнопки. На время анимации (~0,6 с) прокрутка замирает,
    // иначе браузер обрывает переход.
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    const opts = { passive: false, capture: true };
    ['wheel', 'touchmove'].forEach((n) => addEventListener(n, stop, opts));
    const unlock = () => ['wheel', 'touchmove'].forEach((n) => removeEventListener(n, stop, opts));
    try {
      const vt = document.startViewTransition(() => apply(next));
      vt.finished.then(unlock, unlock);
      setTimeout(unlock, 1200);
    } catch (e) { unlock(); apply(next); }
  }));
  paint();
})();
