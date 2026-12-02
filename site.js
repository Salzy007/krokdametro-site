// Сайт KrokDaMetro. Меню, цены, точки, часы и ожидание — только с сервера (/api/site), обновляются сами:
// long-poll /api/wait (тот же сигнал «pub», что у mini app) + раз в минуту (открыта/закрыта меняется по часам).
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const isHome = !!$('ksMenu');
  // На GitHub Pages нет сервера: страница получена сборкой tools/build_pages.py (html[data-static]) и читает снимок site-data.json.
  const STATIC = document.documentElement.hasAttribute('data-static');
  // всегда открываемся сверху: браузер не должен возвращать прежнюю прокрутку, а ссылка с #якорем не должна уводить вниз
  try { history.scrollRestoration = 'manual'; } catch (e) { /* старые браузеры */ }
  if (isHome && location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (isHome) scrollTo(0, 0);
  addEventListener('pageshow', (e) => { if (e.persisted && isHome) scrollTo(0, 0); });
  let resolveData; const dataReady = new Promise((r) => { resolveData = r; });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (k) => (k / 100).toFixed(2);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clock = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Minsk' });

  let data = null;
  let v = 0;
  let lastSig = '', lastMenuSig = '', lastPtsSig = '';

  document.addEventListener('touchstart', () => {}, { passive: true });   // :active на iPhone

  function sizesInline(sizes) {
    if (sizes.length === 1) return money(sizes[0].price);
    return sizes.map((s) => `<i>${esc(s.label || s.id)}</i>${money(s.price)}`).join('');
  }

  function dogHtml(it) {
    const sizes = it.sizes || [];
    const tags = (arr) => arr.map((x) => `<span class="ks-tag">${esc(x)}</span>`).join('');
    return `<div class="ks-dogcard"><div class="ks-dogcard__art"><svg viewBox="0 0 300 190" aria-hidden="true">` +
      `<ellipse cx="150" cy="168" rx="104" ry="9" fill="#211D1B" opacity=".22"/>` +
      `<g transform="translate(18 -4) scale(1.15)" stroke="#F3EEE6" stroke-width="4" fill="none" stroke-linecap="round"><path class="ks-steam ks-steam--1" d="M176 34c-5-6 5-10 0-16s5-10 0-14"/><path class="ks-steam ks-steam--2" d="M194 30c-5-6 5-10 0-16s5-10 0-14"/><path class="ks-steam ks-steam--3" d="M212 34c-5-6 5-10 0-16s5-10 0-14"/></g>` +
      `<g class="ks-dogcard__dog"><use href="#ksDogArt" transform="translate(18 -4) scale(1.15)"/></g></svg></div>` +
      `<div class="ks-dogcard__body"><h3 class="ks-dogcard__name">${esc(it.name)}</h3>${it.desc ? `<p class="ks-dogcard__desc">${esc(it.desc)}</p>` : ''}` +
      `<div class="ks-sizes">${sizes.map((s) => `<div class="ks-sizecard"><span class="ks-sizecard__l">${esc(s.label || s.id)}</span><span class="ks-sizecard__p">${money(s.price)}<small>BYN</small></span></div>`).join('')}</div>` +
      (data.sausages?.length ? `<p class="ks-tags__h">Сосиска на выбор</p><div class="ks-tags">${tags(data.sausages.map((s) => s.name))}</div>` : '') +
      (data.sauces?.length ? `<p class="ks-tags__h">Соусы без доплаты</p><div class="ks-tags">${tags(data.sauces)}</div>` : '') +
      '</div></div>';
  }

  function itemHtml(it) {
    const sizes = it.sizes || [];
    if (!sizes.length) return '';
    if (it.kind === 'dog') return dogHtml(it);
    const longLabels = sizes.length > 1 && sizes.some((s) => String(s.label || s.id).length > 2);
    let h = '<div class="ks-item">';
    if (longLabels) {
      h += `<div class="ks-line"><span class="ks-line__name">${esc(it.name)}</span></div>`;
      if (it.desc) h += `<p class="ks-item__desc">${esc(it.desc)}</p>`;
      for (const s of sizes) {
        h += `<div class="ks-line ks-line--size"><span class="ks-line__name">${esc(s.label || s.id)}</span>` +
             `<span class="ks-line__price">${money(s.price)}</span></div>`;
      }
    } else {
      h += `<div class="ks-line"><span class="ks-line__name">${esc(it.name)}</span>` +
           `<span class="ks-line__price">${sizesInline(sizes)}</span></div>`;
      if (it.desc) h += `<p class="ks-item__desc">${esc(it.desc)}</p>`;
    }
    if (it.kind === 'dog') {
      if (data.sausages?.length) h += `<p class="ks-item__extra"><b>Сосиска:</b> ${data.sausages.map((s) => esc(s.name)).join(', ')}</p>`;
      if (data.sauces?.length) h += `<p class="ks-item__extra"><b>Соусы без доплаты:</b> ${data.sauces.map(esc).join(', ')}</p>`;
    }
    return h + '</div>';
  }

  // Меню: один раздел на экране, переключается плашками внутри блока (без прокрутки — перескакивать нечему).
  let activeMenu = '';
  function renderMenu() {
    const box = $('ksMenu');
    if (!data.categories.some((c) => c.id === activeMenu)) activeMenu = data.categories[0]?.id || '';
    box.innerHTML =
      '<div class="ks-chips" id="ksChips" role="tablist">' +
        data.categories.map((c) => `<button class="ks-chip2${c.id === activeMenu ? ' is-on' : ''}" type="button" role="tab" data-cat="${esc(c.id)}" aria-selected="${c.id === activeMenu}">${esc(c.title)}</button>`).join('') +
      '</div><div class="ks-panels">' +
      data.categories.map((c) =>
        `<div class="ks-cat${c.items.length <= 2 ? ' ks-cat--few' : ''}" data-cat="${esc(c.id)}" role="tabpanel"${c.id === activeMenu ? '' : ' hidden'}>${c.items.map(itemHtml).join('')}</div>`).join('') +
      '</div>';
    box.removeAttribute('aria-busy');
  }
  // Смена раздела: старый плавно гаснет (0.09 с), новый сразу проявляется, высота блока плавно подстраивается — пустого экрана нет.
  let swapToken = 0;
  function switchMenu(id) {
    const box = $('ksMenu');
    const panels = box.querySelector('.ks-panels');
    const old = panels.querySelector('.ks-cat:not([hidden])');
    const next = panels.querySelector(`.ks-cat[data-cat="${CSS.escape(id)}"]`);
    activeMenu = id;
    box.querySelectorAll('.ks-chip2').forEach((x) => { const on = x.dataset.cat === id; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', on); });
    if (!next) return;
    const my = ++swapToken;                                   // любой новый выбор отменяет ещё не завершённую смену
    if (next === old) { old.getAnimations().forEach((a) => { if (a.effect && a.effect.target === old && !a.animationName) a.cancel(); }); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const swap = () => {
      if (my !== swapToken) return;
      const h0 = panels.offsetHeight;
      panels.querySelectorAll('.ks-cat').forEach((x) => { x.hidden = x !== next; });
      const h1 = panels.offsetHeight;
      if (calm || !panels.animate || Math.abs(h1 - h0) < 2) return;
      panels.style.overflow = 'hidden';
      const a = panels.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
      a.onfinish = a.oncancel = () => { panels.style.overflow = ''; };
    };
    if (calm || !old || !old.animate) { swap(); return; }
    const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'ease-out', fill: 'forwards' });
    // после смены сбрасываем «удержание» прозрачности, иначе при возврате к этому разделу он останется невидимым
    fade.onfinish = () => { swap(); fade.cancel(); };
  }
  if ($('ksMenu')) $('ksMenu').addEventListener('click', (e) => {
    const b = e.target.closest('.ks-chip2'); if (b) switchMenu(b.dataset.cat);
  });

  // Плашки сверху на всей странице: три крупных блока. Подложка едет к активной; активная определяется по прокрутке.
  let activeCat = 'top';
  function tabItems() {
    return [{ id: 'top', title: 'Главная', short: 'Главная' }, { id: 'how', title: 'Как заказать', short: 'Заказ' }, { id: 'menu', title: 'Меню', short: 'Меню' }, { id: 'points', title: 'Где забрать', short: 'Точки' }];
  }
  function renderTabs() {
    const nav = $('ksTabs');
    if (!nav) return;
    const items = tabItems();
    nav.innerHTML = '<span class="ks-tabs__bg" id="ksTabBg"></span>' +
      items.map((c) => `<button class="ks-tab" type="button" data-id="${esc(c.id)}"><span class="ks-tab__f">${esc(c.title)}</span><span class="ks-tab__s">${esc(c.short || c.title)}</span></button>`).join('');
    if (!items.some((c) => c.id === activeCat)) activeCat = 'top';
    markTab(true);
  }
  function markTab(instant) {
    const nav = $('ksTabs'), bg = $('ksTabBg');
    if (!bg) return;
    let on = null;
    nav.querySelectorAll('.ks-tab').forEach((b) => { const is = b.dataset.id === activeCat; b.classList.toggle('is-on', is); if (is) on = b; });
    bg.style.opacity = on ? '1' : '0';
    if (!on) return;
    if (instant) bg.style.transition = 'none';
    bg.style.width = on.offsetWidth + 'px';
    bg.style.transform = `translateX(${on.offsetLeft}px)`;
    if (instant) { bg.offsetWidth; bg.style.transition = ''; }
    const want = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
    if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, want);      // без плавности: два плавных скролла сразу отменяют друг друга
  }
  // Свой плавный скролл: цель пересчитывается каждый кадр (если страница сдвинулась — едем уже к новому месту),
  // любое касание, колесо или клавиша сразу отдаёт управление пользователю. Никаких «доводок» прыжком.
  // Верх блока по самому блоку (не по заголовку: заголовок может быть липким и «убегать» от расчёта).
  const anchorY = (el) => el.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(el).paddingTop);
  let gliding = 0;
  // Основной путь: встроенная плавная прокрутка браузера (идёт на отдельном потоке, липкая шапка не дёргается, особенно на iPhone).
  // Ждём, пока страница остановится, и доводим до точной цели (если за время хода что-то сдвинулось). Свой ход ниже — запасной.
  function glide(goal) {
    if (!('scrollBehavior' in document.documentElement.style)) { glideJs(goal); return; }
    cancelAnimationFrame(gliding);
    lockSpy = Date.now() + 3200;
    const stop = () => { cancelAnimationFrame(gliding); lockSpy = 0; };
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, stop, { once: true, passive: true }));
    scrollTo({ top: goal(), behavior: 'smooth' });
    const t0 = performance.now(); let last = scrollY, still = 0, fixed = false;
    const watch = (now) => {
      const y = scrollY;
      if (Math.abs(y - last) < 0.5) still++; else { still = 0; last = y; }
      if (still >= 6 || now - t0 > 3000) {
        const g = goal();
        if (!fixed && Math.abs(g - y) > 2) { fixed = true; still = 0; scrollTo({ top: g, behavior: Math.abs(g - y) > 80 ? 'smooth' : 'auto' }); }
        else { lockSpy = Date.now() + 250; return; }
      }
      gliding = requestAnimationFrame(watch);
    };
    gliding = requestAnimationFrame(watch);
  }
  function glideJs(goal) {
    cancelAnimationFrame(gliding);
    const from = scrollY, t0 = performance.now(), dur = Math.min(1100, 550 + Math.abs(goal() - from) * 0.13);
    lockSpy = Date.now() + dur + 300;
    const stop = () => { cancelAnimationFrame(gliding); lockSpy = 0; };
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, stop, { once: true, passive: true }));
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, from + (goal() - from) * e);
      if (k < 1) gliding = requestAnimationFrame(step); else { scrollTo(0, goal()); lockSpy = Date.now() + 200; }
    };
    gliding = requestAnimationFrame(step);
  }
  let lockSpy = 0, spyTick = false;
  if ($('ksTabs')) {
    $('ksTabs').addEventListener('click', (e) => {
      const b = e.target.closest('.ks-tab'); if (!b) return;
      activeCat = b.dataset.id; markTab();
      const el = document.getElementById(activeCat);
      if (!el) return;
      if (activeCat === 'top') { glide(() => 0); return; }
      const goal = () => Math.max(0, anchorY(el) - $('ksTabs').closest('.ks-tabsbar').offsetHeight - 14);
      glide(goal);
    });
  }

  function renderPoints() {
    const box = $('ksPoints');
    box.innerHTML = data.points.map((p) => {
      const closed = !p.open;
      const addr = p.address && p.address !== p.title ? p.address : '';
      return `<li class="ks-pt${p.metro ? ' ks-pt--metro' : ''}${closed ? ' is-closed' : ''}">
        <i class="ks-pt__ln" aria-hidden="true"></i>
        <div class="ks-pt__main">
          <p class="ks-pt__title">${esc(p.metro ? 'м. ' + p.title : p.title)}</p>
          ${addr ? `<p class="ks-pt__addr">${esc(addr)}</p>` : ''}
          ${p.hours ? `<p class="ks-pt__hours">${esc(p.hours)}</p>` : ''}
          ${p.url ? `<a class="ks-pt__go" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="Открыть точку ${esc(p.title)} в Яндекс.Картах">Яндекс.Карты</a>` : ''}
        </div>
        ${STATIC ? '' : `<div class="ks-pt__wait">
          <span class="ks-pt__eta">${closed ? 'закрыто' : `~${p.eta} мин`}</span>
          <span class="ks-pt__lbl">${closed ? 'сейчас' : 'ожидание'}</span>
        </div>`}
      </li>`;
    }).join('');
    box.removeAttribute('aria-busy');
    if (STATIC) { const n = document.querySelector('#points .ks-note'); if (n) n.textContent = 'Актуальное время ожидания и заказ — в боте.'; }
  }

  function renderLive() {
    const dog = data.categories.flatMap((c) => c.items).find((i) => i.kind === 'dog');
    const min = dog && dog.sizes.length ? Math.min(...dog.sizes.map((s) => s.price)) : null;
    $('ksHeroPrice').textContent = min != null ? `от ${money(min)} BYN` : '';
    // Талон-пример: время по живой очереди первой открытой точки у метро — как посчитал бы бот.
    const p = data.points.find((x) => x.open && x.metro) || data.points.find((x) => x.open);
    $('ksTicketPoint').textContent = p ? (p.metro ? `м. ${p.title}` : p.title) : 'KrokDaMetro';
    $('ksTicketTime').textContent = clock.format(new Date(Date.now() + (p ? p.eta : 7) * 60000));
  }

  function renderFoot() {
    const box = $('ksFootHours');
    if (!box) return;
    const rows = data.points.filter((p) => p.hours);
    box.innerHTML = rows.length
      ? rows.map((p) => `<div class="ks-foot__hrow"><b>${esc(p.metro ? 'м. ' + p.title : p.title)}</b><span>${esc(p.hours)}</span></div>`).join('')
      : '<p class="ks-foot__p">Часы работы уточняем.</p>';
  }

  function render() {
    renderFoot();
    if (!isHome) return;
    renderLive();
    const menuSig = JSON.stringify([data.categories, data.sausages, data.sauces]);
    const ptsSig = JSON.stringify(data.points);
    if (menuSig !== lastMenuSig) { lastMenuSig = menuSig; renderMenu(); }       // меню перерисовываем, только если изменилось оно само (не очередь на точках)
    if (ptsSig !== lastPtsSig) { lastPtsSig = ptsSig; renderPoints(); }
  }

  async function load() {
    const r = await fetch(STATIC ? 'site-data.json' : '/api/site', { cache: 'no-store' });
    if (!r.ok) throw new Error('site ' + r.status);
    data = await r.json();
    v = data.v;
    render();
    resolveData();
    if (isHome) $('ksMenuNote').textContent = 'Цены в белорусских рублях, как в боте.';
  }

  async function loadSafe() {
    for (let i = 0; ; i++) {
      try { await load(); return; } catch (e) {
        if (!data && isHome) $('ksMenuNote').textContent = 'Меню загружается… если долго, проверьте интернет.';
        await sleep(Math.min(15000, 2000 * (i + 1)));
      }
    }
  }

  async function poll() {
    for (;;) {
      try {
        const r = await fetch('/api/wait?pub=' + v, { cache: 'no-store' });
        if (!r.ok) { await sleep(5000); continue; }
        const j = await r.json();
        if (j.pub !== v) await loadSafe();
      } catch (e) { await sleep(5000); }
    }
  }

  // ---------- ролик «Как это работает» ----------
  // Шесть сцен идут по таймеру, CSS анимирует по data-s. Звук синтезируется в браузере (WebAudio), включается кнопкой.
  // d кратно доле (231 мс ≈ 130 ударов в минуту), чтобы ритм не «спотыкался» на стыках сцен
  const BEAT = 231;
  const STEPS = [
    { s: 1, g: 1, d: BEAT * 14, snd: [['swipe', 220], ['tap', 1000], ['tok', 1010], ['swipe', 1650], ['tap', 2180], ['click', 2200], ['tok2', 2330]] },
    { s: 2, g: 2, d: BEAT * 12, snd: [['printer', 60], ['digits', 260], ['tear', 760], ['pop', 820], ['glint', 900]] },
    { s: 3, g: 3, d: BEAT * 12, snd: [['sizzle', 0], ['chop', 280], ['flip', 1250], ['clang', 1900]] },
    { s: 4, g: 3, d: BEAT * 10, snd: [['crinkle', 100], ['thump', 420], ['squish', 440], ['crinkle', 1000], ['stamp', 1480]] },
    { s: 5, g: 4, d: BEAT * 12, snd: [['buzz', 260], ['bell', 520], ['bell', 1180]] },
    { s: 6, g: 5, d: BEAT * 24, snd: [['knock', 350], ['whoosh', 1050], ['rustle', 1900], ['pos', 2650], ['coin', 3150], ['crunch', 3800]] },
  ];
  const clip = $('ksClip');
  let idx = 0, userPaused = false, inView = false, ctx = null, bus = null, soundOn = false, playing = false;
  let at = 0, lastTs = 0, timer = 0, fired = 0, beatN = 0, dly = 0, lastCheck = 0;      // «часы» ролика (мс внутри шага) и поправка на опережение звука

  // Звук собирается из «бытовых» шумов и ударов, а не из чистых тонов: каждый звук чуть отличается по высоте и громкости (живее, чем одинаковые сэмплы),
  // всё идёт через общий компрессор и короткое эхо «кухни», под сцены тихо подложен ритм (шейкер, глухой удар, обод).
  function audio() {
    if (!ctx) {
      try {
        const c = ctx = new (window.AudioContext || window.webkitAudioContext)();
        bus = c.createGain(); bus.gain.value = 0.9;
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.15;
        const dl = c.createDelay(0.3); dl.delayTime.value = 0.085;
        const fb = c.createGain(); fb.gain.value = 0.24;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
        const wet = c.createGain(); wet.gain.value = 0.17;
        bus.connect(comp); bus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(comp); comp.connect(c.destination);
      } catch (e) { ctx = null; bus = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const hz = (f) => f * (1 + (Math.random() - 0.5) * 0.07);
  const vv = (v) => v * (0.82 + Math.random() * 0.36);
  function tone(f, dur, type, vol, at = 0, f2 = null) {
    const c = ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + at + dly, v = vv(vol);
    o.type = type; o.frequency.setValueAtTime(hz(f), t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(hz(f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // шум через фильтр с огибающей: стуки, шорох, шипение, всплески
  function nz(dur, type, freq, q, vol, at = 0, freq2 = null) {
    const c = ctx; if (!c) return;
    const n = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + at + dly, v = vv(vol);
    s.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz(freq), t0);
    if (freq2) f.frequency.exponentialRampToValueAtTime(hz(freq2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.012, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(bus); s.start(t0);
  }
  // металлический звон: неточные обертоны, мгновенная атака, у каждого свой спад
  function ring(base, vol, decay) {
    [[1, 1, 1], [2.32, .55, .7], [3.86, .35, .5], [5.4, .2, .35]].forEach(([r, a, k]) => tone(base * r, decay * k, 'sine', vol * a));
  }
  const knockAt = (at, acc = 1) => { tone(250, 0.07, 'sine', 0.2 * acc, at, 130); nz(0.045, 'lowpass', 950, 0.8, 0.3 * acc, at); };
  const SOUNDS = {
    // 1. заказ
    swipe() { nz(0.24, 'bandpass', 500, 1, 0.07, 0, 2800); },
    tap() { tone(185, 0.08, 'sine', 0.22, 0, 95); nz(0.05, 'lowpass', 1200, 0.7, 0.32); },
    tok() { tone(640, 0.09, 'triangle', 0.15, 0, 390); nz(0.03, 'bandpass', 2400, 2, 0.16); },
    tok2() { tone(820, 0.11, 'triangle', 0.15, 0, 500); nz(0.03, 'bandpass', 2900, 2, 0.18); },
    click() { nz(0.012, 'highpass', 3500, 0.8, 0.28); nz(0.025, 'lowpass', 900, 0.7, 0.2, 0.012); },
    // 2. купон: принтер с трещоткой, отрыв, «пуф»
    printer() { nz(0.8, 'lowpass', 220, 0.7, 0.05); for (let i = 0; i < 17; i++) nz(0.02, 'bandpass', 2100 + i * 70, 2.5, 0.1, i * 0.042); },
    digits() { let t = 0, gap = 0.028; for (let i = 0; i < 17; i++) { nz(0.014, 'bandpass', 2300 + Math.random() * 500, 2.2, 0.1, t); t += gap; gap *= 1.13; } },
    tear() { nz(0.15, 'bandpass', 3200, 0.8, 0.17, 0, 900); },
    pop() { nz(0.09, 'bandpass', 1500, 1.3, 0.22); tone(430, 0.1, 'sine', 0.12, 0, 210); },
    glint() { for (let i = 0; i < 4; i++) tone(3000 + Math.random() * 1600, 0.05, 'sine', 0.02, i * 0.05); },
    // 3. гриль
    sizzle() {
      nz(2.6, 'highpass', 5200, 0.5, 0.03);
      nz(2.6, 'bandpass', 450, 0.8, 0.05);
      for (let i = 0; i < 38; i++) nz(0.012 + Math.random() * 0.03, 'bandpass', 2500 + Math.random() * 4500, 1.5, 0.07 + Math.random() * 0.1, 0.05 + Math.random() * 2.4);
    },
    chop() { [0, 0.22, 0.44, 0.66].forEach((d, i) => knockAt(d + (Math.random() - 0.5) * 0.015, i === 3 ? 1.25 : 1)); },
    flip() { nz(0.18, 'bandpass', 700, 1, 0.1, 0, 2000); tone(115, 0.1, 'sine', 0.25, 0.2, 60); nz(0.06, 'lowpass', 500, 0.7, 0.25, 0.2); },
    clang() { nz(0.01, 'highpass', 3000, 0.7, 0.15); ring(1180, 0.07, 0.5); },
    // 4. упаковка
    crinkle() { for (let i = 0; i < 7; i++) nz(0.03 + Math.random() * 0.03, 'bandpass', 3000 + Math.random() * 2500, 1.2, 0.08 + Math.random() * 0.08, i * 0.05 + Math.random() * 0.02); },
    thump() { tone(72, 0.2, 'sine', 0.4, 0, 45); nz(0.08, 'lowpass', 500, 0.7, 0.3); },
    squish() { nz(0.26, 'bandpass', 900, 1.4, 0.12, 0, 300); },
    stamp() { nz(0.02, 'highpass', 3000, 0.7, 0.3); tone(160, 0.1, 'sine', 0.3, 0.01, 80); },
    // 5. уведомление
    buzz() { for (let i = 0; i < 3; i++) { tone(155, 0.11, 'sine', 0.17, i * 0.17); nz(0.11, 'lowpass', 400, 0.7, 0.1, i * 0.17); } },
    bell() { nz(0.012, 'highpass', 4000, 0.7, 0.2); ring(2350, 0.09, 1.5); },
    // 6. выдача
    knock() { knockAt(0, 0.9); knockAt(0.13, 1.1); },
    whoosh() { nz(0.36, 'bandpass', 400, 0.9, 0.09, 0, 2200); },
    rustle() { [0, 0.09, 0.2, 0.31].forEach((d) => nz(0.14, 'bandpass', 2600 + Math.random() * 900, 0.7, 0.08, d)); },
    pos() { tone(1480, 0.07, 'sine', 0.05); tone(1480, 0.07, 'sine', 0.05, 0.1); },
    coin() { ring(3100, 0.05, 0.35); tone(120, 0.08, 'sine', 0.18, 0, 70); nz(0.03, 'highpass', 5000, 0.7, 0.12); },
    crunch() { for (let i = 0; i < 6; i++) nz(0.025 + Math.random() * 0.02, 'bandpass', 1800 + Math.random() * 2500, 1.1, 0.14, i * 0.045 + Math.random() * 0.02); tone(140, 0.06, 'sine', 0.12, 0, 90); },
  };
  // тихий ритм под сценами: шейкер на каждую долю, глухой удар на сильные, обод на слабые; тайминг и сила чуть «плавают»
  function groove(n) {
    nz(0.035, 'highpass', 7500, 0.6, n % 2 ? 0.018 : 0.034);
    if (n % 4 === 0) tone(108, 0.13, 'sine', 0.1, 0, 46);
    if (n % 8 === 6) { nz(0.04, 'bandpass', 1900, 1.2, 0.05); tone(420, 0.04, 'triangle', 0.03); }
  }

  const mark = () => { const st = STEPS[idx]; document.querySelectorAll('#ksSteps .ks-how__line').forEach((l) => l.classList.toggle('is-on', +l.dataset.g === st.g)); };
  // Смена сцены: старая уезжает влево, новая въезжает справа, поверх проезжает оранжевая полоса
  let outTimer = 0;
  function setScene(s, animate) {
    const next = clip.querySelector('.sc' + s), prev = clip.querySelector('.sc.is-on');
    clip.dataset.s = s;
    if (next === prev) return;
    clearTimeout(outTimer);
    clip.querySelectorAll('.sc.is-out').forEach((x) => x.classList.remove('is-out'));
    if (prev) { prev.classList.remove('is-on'); if (animate) prev.classList.add('is-out'); }
    if (next) next.classList.add('is-on');
    if (animate) {
      clip.classList.remove('is-wipe'); void clip.offsetWidth; clip.classList.add('is-wipe');
      outTimer = setTimeout(() => { clip.querySelectorAll('.sc.is-out').forEach((x) => x.classList.remove('is-out')); clip.classList.remove('is-wipe'); }, 700);
    }
  }
  // ---------- управление роликом: одни «часы» на всё ----------
  // Время шага, смена сцен, звуки и ритм идут от одного счётчика at. Пауза замораживает счётчик (и CSS-анимации классом is-paused),
  // «Играть» продолжает с того же места, звук включается и выключается на лету и ничего не перезапускает.
  const LEAD = 70;                                  // звук ставим в очередь Web Audio чуть заранее, чтобы ритм не плавал от таймера
  function enter(i) { idx = i; at = 0; fired = 0; beatN = 0; setScene(STEPS[i].s, true); mark(); }
  function loop() {
    const now = performance.now(), dt = Math.min(100, now - lastTs); lastTs = now;
    at += dt;
    const st = STEPS[idx];
    if (soundOn && ctx) {
      if (ctx.state !== 'running' && now - lastCheck > 800) { lastCheck = now; try { ctx.resume(); } catch (e) { /* не вышло — попробуем снова */ } }
      while (fired < st.snd.length && st.snd[fired][1] <= at + LEAD) {
        const [n, ms] = st.snd[fired++]; dly = Math.max(0, (ms - at) / 1000);
        try { SOUNDS[n](); } catch (e) { /* один звук не должен ронять остальные */ } dly = 0;
      }
      while (beatN * BEAT <= at + LEAD && beatN * BEAT < st.d) {
        dly = Math.max(0, (beatN * BEAT - at) / 1000);
        try { groove(beatN); } catch (e) { /* то же */ } dly = 0; beatN++;
      }
    } else {                                        // без звука просто пропускаем наступившие события — после включения прошлое не посыплется
      while (fired < st.snd.length && st.snd[fired][1] <= at) fired++;
      while (beatN * BEAT <= at && beatN * BEAT < st.d) beatN++;
    }
    if (at >= st.d) enter((idx + 1) % STEPS.length);
  }
  function setPlaying(on) {
    if (on === playing) return;
    playing = on;
    clearInterval(timer);
    if (on) {
      lastTs = performance.now();
      clip.classList.remove('is-paused');
      timer = setInterval(loop, 25);
      if (soundOn && ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* ничего */ } }
    } else clip.classList.add('is-paused');
  }
  const sync = () => setPlaying(inView && !userPaused && !document.hidden);
  const setLabel = () => { $('ksPlay').textContent = userPaused ? 'Играть' : 'Пауза'; };
  function toggle() { userPaused = !userPaused; setLabel(); sync(); }

  if (clip) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { userPaused = true; idx = 1; setLabel(); setScene(STEPS[1].s, false); mark(); }
    else { setScene(STEPS[0].s, false); mark(); }
    new IntersectionObserver((es) => { inView = es[0].isIntersecting; sync(); }, { threshold: 0.4 }).observe(clip);
    document.addEventListener('visibilitychange', sync);
    $('ksPlay').addEventListener('click', toggle);
    clip.addEventListener('click', toggle);                        // нажатие на сам ролик тоже ставит на паузу и снимает с неё
    $('ksSound').addEventListener('click', () => {
      soundOn = !soundOn;
      if (soundOn) audio();
      $('ksSound').setAttribute('aria-pressed', soundOn);
      $('ksSound').textContent = soundOn ? 'Звук включён' : 'Включить звук';
    });
    $('ksSteps').addEventListener('click', (e) => {
      const l = e.target.closest('.ks-how__line'); if (!l) return;
      userPaused = false; setLabel();
      enter(STEPS.findIndex((x) => x.g === +l.dataset.g));
      sync();
    });
  }

  const up = $('ksUp');
  if (up) up.addEventListener('click', (e) => { e.preventDefault(); activeCat = 'top'; markTab(); glide(() => 0); });

  // ---------- анимации появления (только transform/opacity; при reduced-motion выключены) ----------
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    const els = [...document.querySelectorAll('.ks-plate, .ks-note, .ks-clipbox, .ks-how__line, .ks-bag, .ks-foot__head, .ks-foot__cols > div')];
    els.forEach((e) => {
      e.classList.add('ks-rv');
      const sibs = [...e.parentElement.children].filter((x) => x.classList.contains('ks-rv') || x === e);
      e.style.setProperty('--d', (sibs.indexOf(e) * 80) + 'ms');
    });
    const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('is-in'); io.unobserve(x.target); } }), { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    els.forEach((e) => io.observe(e));
    setTimeout(() => els.forEach((e) => e.classList.add('is-in')), 7000);       // страховка: если наблюдатель не сработал
    const menuBox = $('ksMenu');
    if (menuBox) {
      const io3 = new IntersectionObserver((es) => { if (es[0].isIntersecting) { menuBox.classList.add('is-in'); io3.disconnect(); } }, { threshold: 0.12 });
      io3.observe(menuBox);
      setTimeout(() => menuBox.classList.add('is-in'), 7000);
    }
    const pts = $('ksPoints');
    if (pts) {
      const io2 = new IntersectionObserver((es) => { if (es[0].isIntersecting) { pts.classList.add('is-in'); io2.disconnect(); } }, { threshold: 0.2 });
      io2.observe(pts);
      setTimeout(() => pts.classList.add('is-in'), 7000);
    }
  } else { if ($('ksPoints')) $('ksPoints').classList.add('is-in'); if ($('ksMenu')) $('ksMenu').classList.add('is-in'); }
  const pauseIO = new IntersectionObserver((es) => es.forEach((x) => x.target.classList.toggle('is-off', !x.isIntersecting)));
  if ($('ksPoints')) pauseIO.observe($('ksPoints'));

  // ---------- прогресс прокрутки и подсветка разделов ----------
  // Геометрию (где начинаются блоки, высота ленты и страницы) считаем один раз и при изменении размеров, а на каждом скролле — только арифметика
  // и transform: чтение размеров и смена переменной на :root на каждый скролл заставляли Safari пересчитывать всю страницу (ползунок лагал).
  {
    const root = document.documentElement;
    const bar = document.querySelector('.ks-tabsbar');
    const prog = document.querySelector('.ks-prog');
    const fill = prog && prog.querySelector('b'), train = prog && prog.querySelector('i');
    const geo = { anchors: [], barH: 0, docH: 0, trackW: 0 };
    let mQueued = false, fQueued = false, lastP = -1;
    const measure = () => {
      mQueued = false;
      geo.docH = root.scrollHeight;
      if (bar) geo.barH = bar.offsetHeight;
      geo.anchors = tabItems().filter((i) => i.id !== 'top').map((i) => { const el = document.getElementById(i.id); return el ? { id: i.id, y: anchorY(el) } : null; }).filter(Boolean);
      if (prog) geo.trackW = Math.max(0, prog.clientWidth - 30);
      markTab(true);
      frame();
    };
    const askMeasure = () => { if (!mQueued) { mQueued = true; requestAnimationFrame(measure); } };
    const frame = () => {
      fQueued = false;
      const y = scrollY, room = geo.docH - innerHeight;
      const p = room > 2 ? Math.min(1, Math.max(0, y / room)) : 0;
      if (Math.abs(p - lastP) > 0.0004) {
        lastP = p;
        if (train) train.style.transform = `translate3d(${(p * geo.trackW).toFixed(1)}px, 0, 0)`;
        if (fill) fill.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      if (!bar || Date.now() < lockSpy) return;
      // блок активен, когда его верх выше линии «лента + 90 px»; у соседних блоков (меню в две колонки) верх может совпасть — тогда оставляем выбранный
      const line = y + geo.barH + 90;
      let best = -1e9, ties = [];
      for (const a of geo.anchors) {
        if (a.y > line) continue;
        if (a.y > best + 4) { best = a.y; ties = [a.id]; } else if (a.y > best - 4) ties.push(a.id);
      }
      let cur = ties.includes(activeCat) ? activeCat : (ties[0] || 'top');
      if (innerHeight + y >= geo.docH - 4 && cur === 'top') cur = 'points';
      if (cur !== activeCat) { activeCat = cur; markTab(); }
    };
    const askFrame = () => { if (!fQueued) { fQueued = true; requestAnimationFrame(frame); } };
    addEventListener('scroll', askFrame, { passive: true });
    let lastW = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; askMeasure(); } else askFrame(); });     // на iOS адресная строка меняет высоту при скролле — это не повод пересчитывать страницу
    addEventListener('orientationchange', askMeasure);
    addEventListener('load', askMeasure);
    if ('ResizeObserver' in window) new ResizeObserver(askMeasure).observe(document.body);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(askMeasure);
    measure();
  }

  // ---------- отклик на касание: кольцо под пальцем + «прожим» нажатого блока (мыши это не нужно: у неё есть наведение) ----------
  {
    const host = document.createElement('div'); host.className = 'ks-taps'; host.setAttribute('aria-hidden', 'true'); document.body.appendChild(host);
    const POP = '.ks-item, .ks-pt, .ks-tag, .ks-sizecard, .ks-how__line, .ks-plate, .ks-dogcard__art, .ks-dogcard__name, .ks-bag, .ks-foot__hrow, .ks-hero__img, .ks-clip, .ks-hero__title, .ks-hero__sub, .ks-note';
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const ring = document.createElement('i'); ring.className = 'ks-tap';
      ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
      host.appendChild(ring); ring.addEventListener('animationend', () => ring.remove(), { once: true });
      const t = e.target.closest && e.target.closest(POP);
      if (t) {
        // «прожим» делаем через WAAPI поверх текущей анимации/позы (composite: add), а не заменой CSS-анимации:
        // иначе после окончания прежняя анимация появления запускалась бы заново и блок мигал (пропадал и появлялся)
        const keep = t.classList.contains('ks-dogcard__art') ? 1700 : 520;
        t.classList.add('ks-pop'); clearTimeout(t._popT); t._popT = setTimeout(() => t.classList.remove('ks-pop'), keep);
        if (t.animate) { try { t.animate([{ transform: 'scale(1)' }, { transform: 'scale(.95) rotate(-.6deg)', offset: .35 }, { transform: 'scale(1.04) rotate(.4deg)', offset: .7 }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.2,.9,.3,1.3)', composite: 'add' }); } catch (err) { /* без composite — просто без прожима */ } }
      }
      if (navigator.vibrate && e.target.closest && e.target.closest('a, button')) { try { navigator.vibrate(8); } catch (err) { /* не везде есть */ } }
    }, { passive: true });
  }

  // ---------- защита: без копирования, масштаба и сдвигов шрифта ----------
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  // страница не ездит вбок и не масштабируется щипком: сдвиг по горизонтали гасим, кроме полосы вкладок и карты
  (function () {
    let sx = 0, sy = 0;
    const free = (t) => t && t.closest && t.closest('.ks-tabs, .leaflet-container');
    document.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (free(e.target)) return;
      if (e.touches.length > 1) { if (e.cancelable) e.preventDefault(); return; }
      const dx = Math.abs(e.touches[0].clientX - sx), dy = Math.abs(e.touches[0].clientY - sy);
      if (dx > dy && dx > 6 && e.cancelable) e.preventDefault();
    }, { passive: false });
    addEventListener('scroll', () => { if (window.scrollX) window.scrollTo(0, window.scrollY); }, { passive: true });
    // пока идёт прокрутка, ставим на паузу бесконечные «живые» анимации (см. html.is-scrolling в site.css)
    const rootEl = document.documentElement; let scrT = 0;
    addEventListener('scroll', () => {
      if (!rootEl.classList.contains('is-scrolling')) rootEl.classList.add('is-scrolling');
      clearTimeout(scrT); scrT = setTimeout(() => rootEl.classList.remove('is-scrolling'), 180);
    }, { passive: true });
  })();
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0', 'a', 'c', 'x', 's', 'u'].includes(e.key.toLowerCase())) e.preventDefault();
  });
  // никаких двойных нажатий: второй клик по той же кнопке или ссылке в течение 0.7 с игнорируется
  // (иначе «Заказать» открыл бы Telegram дважды, «Звук» и «Пауза» щёлкнули бы туда-обратно, а прокрутка стартовала бы заново)
  const lastClick = new WeakMap();
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('a, button');
    if (!b) return;
    const now = Date.now();
    if (now - (lastClick.get(b) || 0) < 700) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    lastClick.set(b, now);
  }, true);
  document.addEventListener('selectstart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  // страница показывается, когда шрифты готовы (максимум 1.6 с): иначе всё «подпрыгнет», когда они подгрузятся
  const showPage = () => document.documentElement.classList.remove('ks-wait');
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(showPage); else showPage();
  document.querySelectorAll('.ks-hero, .ks-band--menu').forEach((el) => new IntersectionObserver((es) => el.classList.toggle('is-off', !es[0].isIntersecting)).observe(el));

  // ---------- интро ----------
  const goLive = () => { const reel = $('ksReel'); if (reel) requestAnimationFrame(() => reel.classList.add('is-live')); };
  const intro = $('ksIntro');
  if (!intro) goLive();
  else {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;
    const KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '];
    const stop = (e) => e.preventDefault();
    const stopKeys = (e) => { if (KEYS.includes(e.key)) e.preventDefault(); };
    root.classList.add('ks-locked');
    addEventListener('wheel', stop, { passive: false });
    addEventListener('touchmove', stop, { passive: false });
    addEventListener('keydown', stopKeys);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const t0 = Date.now();
    const fonts = Promise.race([
      Promise.all(['800 40px Unbounded', '600 16px Unbounded', '400 16px "Golos Text"', '600 16px "Golos Text"'].map((f) => document.fonts.load(f))),
      wait(1300),
    ]).catch(() => {});
    const done = () => {
      removeEventListener('wheel', stop); removeEventListener('touchmove', stop); removeEventListener('keydown', stopKeys);
      root.classList.remove('ks-locked');
      intro.remove();
    };
    (async () => {
      await Promise.all([fonts, Promise.race([dataReady, wait(2600)])]);
      await wait(Math.max(0, (calm ? 150 : 1600) - (Date.now() - t0)));       // знак успевает дорисоваться
      scrollTo(0, 0);
      goLive();
      if (calm || !intro.animate) { done(); return; }
      try { intro.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-112%)' }], { duration: 650, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' }).onfinish = done; }
      catch (e) { done(); }
      setTimeout(() => { if (intro.isConnected) done(); }, 1800);            // запасной путь
    })();
  }
  renderTabs();

  loadSafe().then(STATIC ? () => {} : poll);
  setInterval(() => { if (data) loadSafe(); }, 60000);
})();
