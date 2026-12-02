// Карта точек: Leaflet + OpenStreetMap, подгружается, когда блок близко к экрану. Координаты берём из site-data.json.
(function () {
  const box = document.getElementById('ksMap');
  if (!box) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const route = (p) => `https://yandex.by/maps/?rtext=~${p.lat},${p.lon}&rtt=pd`;
  let started = false;

  function fail() {
    box.classList.add('is-fail');
    box.innerHTML = '<p class="ks-map__fail">Карта не загрузилась. Маршрут к каждой точке — кнопкой «Маршрут» в списке выше.</p>';
  }
  function load(src, cb) { const s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = fail; document.head.appendChild(s); }

  function build(points) {
    const L = window.L;
    const map = L.map(box, { zoomControl: true, scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const pts = points.filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number');
    pts.forEach((p) => {
      const icon = L.divIcon({ className: '', html: `<span class="ks-pin${p.metro ? ' ks-pin--metro' : ''}${p.open ? '' : ' is-closed'}"></span>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
      const addr = p.address && p.address !== p.title ? `<br>${esc(p.address)}` : '';
      L.marker([p.lat, p.lon], { icon, title: p.title, keyboard: true })
        .bindPopup(`<b>${esc(p.metro ? 'м. ' + p.title : p.title)}</b>${addr}<br><a class="ks-map__go" href="${route(p)}" target="_blank" rel="noopener">Маршрут</a>`)
        .addTo(map);
    });
    if (pts.length) map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])), { padding: [34, 34], maxZoom: 14 });
    else map.setView([53.9, 27.56], 11);
    setTimeout(() => map.invalidateSize(), 300);
  }

  function start() {
    if (started) return; started = true;
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    fetch('site-data.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      load('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', () => build(d.points || []));
    }).catch(fail);
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '500px 0px' });
    io.observe(box);
  } else start();
})();
