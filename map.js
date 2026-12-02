// Карта точек: виджет Яндекс.Карт (без ключа) со всеми точками + ссылка «Открыть в Яндекс.Картах». Координаты — из site-data.json.
(function () {
  const box = document.getElementById('ksMap');
  if (!box) return;
  // Ключ JS API Яндекс.Карт (бесплатный, из кабинета разработчика). Пока пусто — работает виджет.
  const YMAPS_KEY = '';
  let started = false;
  const fmt = (n) => (Math.round(n * 1e5) / 1e5).toString();

  function fail() {
    box.classList.add('is-fail');
    box.innerHTML = '<p class="ks-map__fail">Карта не загрузилась. Маршрут к каждой точке — кнопкой «Маршрут» в списке выше.</p>';
  }

  function build(points) {
    const pts = points.filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number');
    if (!pts.length) return fail();
    const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
    const ll = `${fmt((Math.min(...lons) + Math.max(...lons)) / 2)},${fmt((Math.min(...lats) + Math.max(...lats)) / 2)}`;
    const z = box.clientWidth >= 420 ? 11 : 10;
    if (YMAPS_KEY) return buildApi(pts, ll, z).catch(() => buildWidget(pts, ll, z));
    buildWidget(pts, ll, z);
    addLink(pts, ll, z);
  }

  function buildApi(pts, ll, z) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = `https://api-maps.yandex.ru/v3/?apikey=${encodeURIComponent(YMAPS_KEY)}&lang=ru_RU`;
      s.onerror = no;
      s.onload = async () => {
        try {
          await ymaps3.ready;
          const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer, YMapMarker } = ymaps3;
          const lons = pts.map((p) => p.lon), lats = pts.map((p) => p.lat);
          const map = new YMap(box, { location: { bounds: [[Math.min(...lons) - 0.02, Math.min(...lats) - 0.012], [Math.max(...lons) + 0.02, Math.max(...lats) + 0.012]] }, behaviors: ['drag', 'pinchZoom', 'dblClick'] });
          map.addChild(new YMapDefaultSchemeLayer());
          map.addChild(new YMapDefaultFeaturesLayer());
          pts.forEach((p) => {
            const el = document.createElement('a');
            el.className = 'ks-pin' + (p.metro ? ' ks-pin--metro' : '');
            el.href = `https://yandex.by/maps/?rtext=~${p.lat},${p.lon}&rtt=pd`; el.target = '_blank'; el.rel = 'noopener';
            el.title = (p.metro ? 'м. ' : '') + p.title + ' — маршрут';
            map.addChild(new YMapMarker({ coordinates: [p.lon, p.lat] }, el));
          });
          addLink(pts, ll, z); ok();
        } catch (e) { no(e); }
      };
      document.head.appendChild(s);
    });
  }

  function buildWidget(pts, ll, z) {
    box.innerHTML = '';
    const marks = pts.map((p) => `${p.lon},${p.lat},${p.open ? (p.metro ? 'pm2dkm' : 'pm2orm') : 'pm2grm'}`).join('~');
    const f = document.createElement('iframe');
    f.src = `https://yandex.ru/map-widget/v1/?ll=${ll}&z=${z}&pt=${marks}&l=map&lang=ru_RU`;
    f.title = 'Карта точек KrokDaMetro';
    f.loading = 'lazy';
    f.setAttribute('frameborder', '0');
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

  function addLink(pts, ll, z) {
    const side = document.querySelector('.ks-contacts');
    if (side && !side.querySelector('.ks-contacts__map')) {
      const a = document.createElement('a');
      a.className = 'ks-contacts__row ks-contacts__map';
      a.href = `https://yandex.by/maps/?ll=${ll}&z=${z}&pt=${pts.map((p) => `${p.lon},${p.lat},pm2dkm`).join('~')}&l=map`;
      a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = '<b>Яндекс.Карты</b><span>все точки в приложении, с маршрутом</span>';
      side.insertBefore(a, side.querySelector('.ks-contacts__p'));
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
