// Блок «Все точки на карте»: вместо встроенного виджета (реклама, нестабильная загрузка) — кнопка в Яндекс.Карты со всеми точками.
(function () {
  const box = document.getElementById('ksMap');
  if (!box) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  fetch('site-data.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
    const pts = (d.points || []).filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number');
    if (!pts.length) return;
    const url = `https://yandex.by/maps/?l=map&z=11&pt=${pts.map((p) => `${p.lon},${p.lat}`).join('~')}`;
    box.classList.add('ks-map--card');
    box.removeAttribute('role');
    box.innerHTML = `<p class="ks-map__t">Все точки на карте</p>
      <p class="ks-map__s">${pts.length} точки у метро Минска. Откроется в Яндекс.Картах: можно построить маршрут и посмотреть, как дойти.</p>
      <a class="ks-btn ks-btn--ink ks-cta ks-cta--big" href="${url}" target="_blank" rel="noopener">Открыть карту</a>`;
  }).catch(() => {});
})();
