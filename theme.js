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
    if (calm || !b.animate) { apply(next); return; }
    // Своя волна вместо View Transitions: она не пропадает, если сразу листать страницу
    const d = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 2;
    const wave = document.createElement('div');
    wave.setAttribute('aria-hidden', 'true');
    wave.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;border-radius:50%;will-change:transform,opacity;background:' + (next ? '#161311' : '#F3EEE6') + ';width:' + d + 'px;height:' + d + 'px;left:' + (x - d / 2) + 'px;top:' + (y - d / 2) + 'px';
    document.body.appendChild(wave);
    const grow = wave.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    grow.onfinish = () => {
      apply(next);
      const out = wave.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
      out.onfinish = () => wave.remove();
    };
  }));
  paint();
})();
