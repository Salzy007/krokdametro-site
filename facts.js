// Плашки «Что важно знать»: числа (цена, число соусов и точек) берём из данных, чтобы не расходились с меню и списком точек.
(function () {
  const els = document.querySelectorAll('[data-fill]');
  if (!els.length) return;
  const plural = (n, a, b, c) => { const m = n % 100, d = n % 10; return (m > 10 && m < 15) ? c : d === 1 ? a : (d > 1 && d < 5) ? b : c; };
  fetch(document.documentElement.hasAttribute('data-static') ? 'site-data.json' : '/api/site', { cache: 'no-store' })
    .then((r) => r.json()).then((d) => {
      const set = (k, v) => document.querySelectorAll('[data-fill="' + k + '"]').forEach((e) => { e.textContent = v; });
      const dog = (d.categories || []).flatMap((c) => c.items || []).find((i) => i.kind === 'dog');
      if (dog && dog.sizes && dog.sizes.length) set('minprice', 'от ' + (Math.min(...dog.sizes.map((s) => s.price)) / 100).toFixed(2) + ' ' + (d.currency || 'BYN'));
      const sc = (d.sauces || []).length;
      if (sc) set('sauces', sc + ' ' + plural(sc, 'соус', 'соуса', 'соусов'));
      const pc = (d.points || []).filter((p) => p.open !== false).length;
      if (pc) set('points', pc + ' ' + plural(pc, 'точка', 'точки', 'точек'));
    }).catch(() => {});
})();
