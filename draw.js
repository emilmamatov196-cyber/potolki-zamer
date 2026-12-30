// Чертёж: один и тот же код рисует и на экране, и на картинке для Telegram
(function () {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ',');

  // o: {x,y,w,h, walls, diag, plan, active, suspects, size}
  function drawPlan(ctx, pts, o) {
    const s = o.size || 13, pad = s * 3.6, n = pts.length;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0;
    const k = Math.min((o.w - pad * 2) / W, (o.h - pad * 2) / H);
    const ox = o.x + (o.w - W * k) / 2, oy = o.y + (o.h - H * k) / 2;
    const P = pts.map((p) => [ox + (p[0] - x0) * k, oy + (p[1] - y0) * k]);
    const bad = new Set(o.suspects || []), color = (key, base) => (key === o.active ? '#0b66c3' : bad.has(key) ? '#b3261e' : base);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath();
    ctx.fillStyle = '#e8f1fa'; ctx.fill();

    const labels = [];
    const lines = o.plan ? [...o.plan.diags, ...o.plan.checks.map((c) => [c.i, c.j])] : [];
    for (const [i, j] of lines) {
      const key = Geo.key(i, j), on = key === o.active, a = P[i], b = P[j];
      if (o.hideEmpty && !o.diag[key]) continue;
      ctx.setLineDash(on ? [] : [s * 0.5, s * 0.45]);
      ctx.lineWidth = on ? s * 0.25 : s * 0.1; ctx.strokeStyle = color(key, '#7a8b99');
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      if (o.diag[key]) labels.push([a, b, fmt(o.diag[key]), color(key, '#44535f')]);
    }
    ctx.setLineDash([]);
    P.forEach((a, i) => {
      const b = P[(i + 1) % n], key = Geo.key(i, (i + 1) % n), on = key === o.active;
      ctx.lineWidth = on ? s * 0.42 : s * 0.2; ctx.strokeStyle = color(key, '#17324d');
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    });
    ctx.font = `${s}px sans-serif`;
    const tag = (x, y, t, c) => {
      const w = ctx.measureText(t).width + s * 0.5;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(x - w / 2, y - s * 0.62, w, s * 1.24);
      ctx.fillStyle = c; ctx.fillText(t, x, y);
    };
    // Подпись ставим туда, где она не накрывает другие
    const taken = [];
    labels.forEach(([a, b, t, c]) => {
      const w = ctx.measureText(t).width + s * 0.7, h = s * 1.4;
      const spots = [0.35, 0.65, 0.5, 0.25, 0.75, 0.42, 0.58, 0.3, 0.7].map((f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      const free = spots.find(([x, y]) => !taken.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < h)) || spots[0];
      taken.push([...free, w]);
      tag(...free, t, c);
    });
    const nrm = (i) => { const a = P[i], b = P[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; };
    ctx.font = `600 ${s}px sans-serif`;
    P.forEach((a, i) => {
      if (!o.walls[i]) return;
      const b = P[(i + 1) % n], [nx, ny] = nrm(i), t = fmt(o.walls[i]);
      const off = s * 0.95 + Math.abs(nx) * (ctx.measureText(t).width / 2 - s * 0.2);
      tag((a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + ny * off, t, color(Geo.key(i, (i + 1) % n), '#17242f'));
    });
    ctx.font = `700 ${s * 1.1}px sans-serif`;
    P.forEach((p, i) => {
      const u = nrm(i), v = nrm((i + n - 1) % n), x = u[0] + v[0], y = u[1] + v[1], d = Math.hypot(x, y) || 1;
      ctx.fillStyle = '#0b66c3'; ctx.fillText(L[i], p[0] + (x / d) * s * 1.15, p[1] + (y / d) * s * 1.15);
    });
  }
  window.Draw = { plan: drawPlan, L, fmt };
})();
