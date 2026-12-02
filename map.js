// Карта точек: виджет Яндекс.Карт (без ключа), все точки метками. Координаты берём из site-data.json.
(function () {
  const box = document.getElementById('ksMap');
  if (!box) return;
  let started = false;

  function fail() {
    box.classList.add('is-fail');
    box.innerHTML = '<p class="ks-map__fail">Карта не загрузилась. Маршрут к каждой точке — кнопкой «Маршрут» в списке выше.</p>';
  }

  function build(points) {
    const pts = points.filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number');
    if (!pts.length) return fail();
    const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
    const padLat = 0.012, padLon = 0.02;
    const bbox = `${(Math.min(...lons) - padLon).toFixed(4)},${(Math.min(...lats) - padLat).toFixed(4)}~${(Math.max(...lons) + padLon).toFixed(4)},${(Math.max(...lats) + padLat).toFixed(4)}`;
    const marks = pts.map((p) => `${p.lon},${p.lat},${p.open ? (p.metro ? 'pm2dkm' : 'pm2orm') : 'pm2grm'}`).join('~');
    const f = document.createElement('iframe');
    f.src = `https://yandex.ru/map-widget/v1/?bbox=${encodeURIComponent(bbox).replace(/%2C/g, ',').replace(/%7E/g, '~')}&pt=${marks}&lang=ru_RU&scroll=false`;
    f.title = 'Карта точек KrokDaMetro';
    f.loading = 'lazy';
    f.referrerPolicy = 'no-referrer-when-downgrade';
    f.setAttribute('frameborder', '0');
    f.onerror = fail;
    box.appendChild(f);
    // На телефоне карта не перехватывает прокрутку страницы, пока по ней не нажали.
    if (matchMedia('(hover: none)').matches) {
      f.classList.add('is-locked');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ks-map__lock'; b.textContent = 'Нажмите, чтобы двигать карту';
      b.addEventListener('click', () => { f.classList.remove('is-locked'); b.remove(); });
      box.appendChild(b);
    }
  }

  function start() {
    if (started) return; started = true;
    fetch('site-data.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => build(d.points || [])).catch(fail);
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '500px 0px' });
    io.observe(box);
  } else start();
})();
