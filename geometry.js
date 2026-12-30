// Расчёт формы потолка. Все длины в сантиметрах.
// Форма задаётся наброском (sketch), точные размеры — стенами и диагоналями.
(function (root) {
  const TOL = 1.0; // допустимое расхождение контрольной диагонали, см

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const key = (i, j) => (i < j ? i + '-' + j : j + '-' + i);

  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      s += p[i][0] * q[1] - q[0] * p[i][1];
    }
    return s / 2;
  }

  // Обход всегда по часовой стрелке на экране (ось Y вниз => площадь > 0)
  const normalize = (p) => (area(p) < 0 ? [p[0], ...p.slice(1).reverse()] : p.slice());

  function onSeg(a, b, p) {
    return Math.abs(cross(a, b, p)) < 1e-9 * (1 + dist(a, b)) &&
      Math.min(a[0], b[0]) - 1e-9 <= p[0] && p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
      Math.min(a[1], b[1]) - 1e-9 <= p[1] && p[1] <= Math.max(a[1], b[1]) + 1e-9;
  }
  function segHit(a, b, c, d) {
    const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
    if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    return onSeg(a, b, c) || onSeg(a, b, d) || onSeg(c, d, a) || onSeg(c, d, b);
  }
  function isSimple(p) {
    const n = p.length;
    if (n < 3 || Math.abs(area(p)) < 1e-6) return false;
    for (let i = 0; i < n; i++) {
      if (dist(p[i], p[(i + 1) % n]) < 1e-6) return false;
      if (onSeg(p[i], p[(i + 1) % n], p[(i + 2) % n])) return false;
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (segHit(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false;
      }
    }
    return true;
  }

  // Предварительная форма: направления из наброска, длины настоящие
  function walk(sketch, walls) {
    const n = sketch.length, total = walls.reduce((a, b) => a + b, 0);
    let x = 0, y = 0;
    const raw = [];
    for (let i = 0; i < n; i++) {
      raw.push([x, y]);
      const a = sketch[i], b = sketch[(i + 1) % n], l = dist(a, b);
      x += ((b[0] - a[0]) / l) * walls[i];
      y += ((b[1] - a[1]) / l) * walls[i];
    }
    let run = 0;
    const pts = raw.map((p, i) => {
      const q = [p[0] - (x * run) / total, p[1] - (y * run) / total];
      run += walls[i];
      return q;
    });
    return { pts, gap: Math.hypot(x, y) };
  }

  function minAngle(a, b, c) {
    const ang = (p, q, r) => Math.abs(Math.atan2(cross(p, q, r), (q[0] - p[0]) * (r[0] - p[0]) + (q[1] - p[1]) * (r[1] - p[1])));
    return Math.min(ang(a, b, c), ang(b, c, a), ang(c, a, b));
  }

  // Лучшее разбиение на треугольники: штраф 1/угол² не даёт брать тонкие,
  // на них ошибка рулетки в полсантиметра превращается в большую ошибку формы.
  function triangulate(p) {
    const n = p.length, cost = {}, cut = {};
    for (let s = 1; s < n; s++) for (let i = 0; i + s < n; i++) {
      const j = i + s, k0 = i * n + j;
      cost[k0] = s === 1 ? 0 : Infinity;
      for (let k = i + 1; k < j; k++) {
        if (cross(p[i], p[k], p[j]) <= 1e-9) continue;
        const a = minAngle(p[i], p[k], p[j]);
        const c = cost[i * n + k] + cost[k * n + j] + 1 / (a * a);
        if (c < cost[k0]) { cost[k0] = c; cut[k0] = k; }
      }
    }
    if (!isFinite(cost[n - 1])) return null;
    const tris = [], diags = [];
    (function go(i, j) {
      if (j - i < 2) return;
      const k = cut[i * n + j];
      tris.push([i, k, j]);
      if (k - i > 1) diags.push([i, k]);
      if (j - k > 1) diags.push([k, j]);
      go(i, k); go(k, j);
    })(0, n - 1);
    return { tris, diags };
  }

  // Какие диагонали мерить: обязательные (задают форму) и контрольные (ловят ошибку)
  function plan(sketch, walls) {
    let base = walk(sketch, walls).pts;
    if (!isSimple(base) || area(base) <= 0) base = sketch;
    const t = triangulate(base);
    if (!t) return null;
    const n = base.length, used = new Set(t.diags.map(([i, j]) => key(i, j)));
    const all = new Set(used);
    base.forEach((_, i) => all.add(key(i, (i + 1) % n)));
    const cand = [];
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if ((i === 0 && j === n - 1) || used.has(key(i, j)) || !visible(base, i, j)) continue;
      const edges = new Set();
      for (const r of t.tris) if (passes(base, i, j, r)) {
        edges.add(key(r[0], r[1])); edges.add(key(r[1], r[2])); edges.add(key(r[0], r[2]));
      }
      cand.push({ i, j, edges: [...edges] });
    }
    // Берём диагонали, пока каждая новая закрывает ещё непроверенные размеры
    const checks = [], open = new Set(all);
    for (;;) {
      let best = null, gain = 0;
      for (const c of cand) {
        const g = c.edges.filter((e) => open.has(e)).length;
        if (g > gain || (g === gain && g && c.edges.length < best.edges.length)) { best = c; gain = g; }
      }
      if (!best) break;
      checks.push(best);
      best.edges.forEach((e) => open.delete(e));
    }
    return { ...t, checks, uncovered: [...open] };
  }

  // Можно ли протянуть рулетку из угла i в угол j, не задев стены
  function visible(p, i, j) {
    const n = p.length, a = p[i], b = p[j], d = dist(a, b);
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n;
      if (k !== i && k !== j) {
        const along = ((p[k][0] - a[0]) * (b[0] - a[0]) + (p[k][1] - a[1]) * (b[1] - a[1])) / d;
        if (along > 0 && along < d && Math.abs(cross(a, b, p[k])) / d < 0.02 * d) return false;
      }
      if (k !== i && k !== j && m !== i && m !== j && segHit(a, b, p[k], p[m])) return false;
    }
    return inside(p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  function inside(p, q) {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > q[1] !== p[j][1] > q[1] &&
        q[0] < ((p[j][0] - p[i][0]) * (q[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
    return r;
  }
  function passes(p, i, j, r) {
    for (let s = 1; s < 60; s++) {
      const q = [p[i][0] + ((p[j][0] - p[i][0]) * s) / 60, p[i][1] + ((p[j][1] - p[i][1]) * s) / 60];
      const [a, b, c] = r.map((v) => p[v]);
      if (cross(a, b, q) > 1e-9 && cross(b, c, q) > 1e-9 && cross(c, a, q) > 1e-9) return true;
    }
    return false;
  }

  function place(plan, len, sketch) {
    const pts = [], third = (p, q, r) => {
      const d = len[key(p, q)], a = len[key(p, r)], b = len[key(q, r)];
      const x = (a * a - b * b + d * d) / (2 * d), h2 = a * a - x * x;
      if (h2 <= 1e-9) return null;
      const even = (p < q) + (q < r) + (r < p) === 2, h = Math.sqrt(h2) * (even ? 1 : -1);
      const ux = (pts[q][0] - pts[p][0]) / d, uy = (pts[q][1] - pts[p][1]) / d;
      return [pts[p][0] + ux * x - uy * h, pts[p][1] + uy * x + ux * h];
    };
    const l = dist(sketch[0], sketch[1]), w = len[key(0, 1)];
    pts[0] = [0, 0];
    pts[1] = [((sketch[1][0] - sketch[0][0]) / l) * w, ((sketch[1][1] - sketch[0][1]) / l) * w];
    const left = plan.tris.slice();
    while (left.length) {
      const n = left.findIndex((t) => t.filter((v) => pts[v]).length >= 2);
      const t = left.splice(n, 1)[0];
      const r = t.find((v) => !pts[v]);
      if (r === undefined) continue;
      const [p, q] = t.filter((v) => v !== r);
      const pt = third(p, q, r);
      if (!pt) return { bad: [key(p, q), key(p, r), key(q, r)] };
      pts[r] = pt;
    }
    return { pts };
  }

  // walls: число или null; diag: { '0-2': число }
  // state: empty | draft | error | mismatch | shape | ok
  function solve(sketch, walls, diag) {
    const n = sketch.length;
    if (walls.some((w) => !w)) return { state: 'empty', pts: sketch, exact: false, plan: null, results: {} };
    const pl = plan(sketch, walls), w = walk(sketch, walls);
    const draftPts = isSimple(w.pts) && area(w.pts) > 0 ? w.pts : null;
    const out = { plan: pl, gap: w.gap, exact: false, results: {}, suspects: [], pts: draftPts || sketch, scaled: !!draftPts };
    if (!pl) return { ...out, state: 'error', suspects: walls.map((_, i) => key(i, (i + 1) % n)) };
    const len = {};
    walls.forEach((v, i) => (len[key(i, (i + 1) % n)] = v));
    const missing = pl.diags.filter(([i, j]) => !diag[key(i, j)]);
    if (missing.length) return { ...out, state: 'draft' };
    pl.diags.forEach(([i, j]) => (len[key(i, j)] = diag[key(i, j)]));
    const r = place(pl, len, sketch);
    if (r.bad) return { ...out, state: 'error', suspects: r.bad };
    if (!isSimple(r.pts)) return { ...out, state: 'error', suspects: Object.keys(len) };
    out.pts = r.pts; out.exact = true; out.scaled = true;
    const trusted = new Set(), failed = [];
    let done = 0;
    for (const c of pl.checks) {
      const k = key(c.i, c.j), m = diag[k];
      if (!m) continue;
      done++;
      const diff = m - dist(r.pts[c.i], r.pts[c.j]);
      out.results[k] = diff;
      if (Math.abs(diff) > TOL) failed.push([...c.edges, k]);
      else [...c.edges, k].forEach((e) => trusted.add(e));
    }
    if (failed.length) {
      const all = [...new Set(failed.flat())], few = all.filter((e) => !trusted.has(e));
      return { ...out, state: 'mismatch', suspects: few.length ? few : all };
    }
    return { ...out, state: pl.checks.length && done === pl.checks.length ? 'ok' : 'shape' };
  }

  root.Geo = { TOL, dist, cross, key, area, normalize, isSimple, walk, triangulate, plan, solve };
})(typeof window !== 'undefined' ? window : globalThis);
