// Карта точек: Leaflet + OpenStreetMap, подгружается, когда блок близко к экрану. Координаты — из site-data.json.
(function () {
  const box = document.getElementById('ksMap');
  if (!box) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const route = (p) => p.url || `https://yandex.by/maps/?rtext=~${p.lat},${p.lon}&rtt=pd`;
  let started = false;

  function fail() {
    box.classList.add('is-fail');
    box.innerHTML = '<p class="ks-map__fail">Карта не загрузилась. Маршрут к каждой точке — кнопкой «Маршрут» в списке выше.</p>';
  }
  function addScript(src, cb) { const s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = fail; document.head.appendChild(s); }

  function build(points) {
    const L = window.L;
    const pts = points.filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number');
    if (!pts.length) return fail();
    const touch = L.Browser.mobile;
    const map = L.map(box, {
      zoomControl: true, scrollWheelZoom: false, attributionControl: true,
      zoomSnap: 0.5, zoomDelta: 1, wheelPxPerZoomLevel: 120,
      markerZoomAnimation: false, fadeAnimation: false, inertia: true, tap: false,
      dragging: !touch, touchZoom: !touch, doubleClickZoom: false, boxZoom: false, bounceAtZoomLimits: false,   // щипок приближает только карту (страница не масштабируется); на телефоне карта не перехватывает прокрутку, пока по ней не нажали
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 3,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);

    pts.forEach((p) => {
      const icon = L.divIcon({ className: 'ks-pinwrap', html: `<span class="ks-pin${p.metro ? ' ks-pin--metro' : ''}${p.open ? '' : ' is-closed'}"></span>`, iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -18] });
      const addr = p.address && p.address !== p.title ? `<span class="ks-pop__a">${esc(p.address)}</span>` : '';
      const hrs = p.hours ? `<span class="ks-pop__a">${esc(p.hours)}</span>` : '';
      L.marker([p.lat, p.lon], { icon, title: p.title, keyboard: true, riseOnHover: false })
        .bindPopup(`<b class="ks-pop__t">${esc(p.metro ? 'м. ' + p.title : p.title)}</b>${addr}${hrs}<a class="ks-pop__go" href="${route(p)}" target="_blank" rel="noopener">Яндекс.Карты</a>`, { closeButton: false, autoPanPadding: [20, 20], maxWidth: 240 })
        .addTo(map);
    });
    map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])), { padding: [40, 40], maxZoom: 14 });

    if (touch) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ks-map__lock'; b.textContent = 'Нажмите, чтобы двигать карту';
      b.addEventListener('click', () => { map.dragging.enable(); map.touchZoom.enable(); b.remove(); });
      box.appendChild(b);
    }
    setTimeout(() => map.invalidateSize(), 250);
  }

  function start() {
    if (started) return; started = true;
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    fetch(document.documentElement.hasAttribute('data-static') ? 'site-data.json' : '/api/site', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      addScript('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', () => build(d.points || []));
    }).catch(fail);
  }

  // Строим карту заранее, пока страница простаивает, а не на лету при прокрутке (иначе рывок и просадка кадров при переходах по вкладкам).
  const idle = (fn) => { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 4000 }); else setTimeout(fn, 1500); };
  const kick = () => setTimeout(() => idle(start), 1200);
  if (document.readyState === 'complete') kick(); else addEventListener('load', kick, { once: true });
})();
