(function () {
  const { L, fmt } = Draw, app = document.getElementById('app'), $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const STORE = 'potolki-zamer';
  let db = { objects: [] };
  try { db = JSON.parse(localStorage.getItem(STORE)) || db; } catch (e) { /* начинаем с чистого списка */ }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast('Не удалось сохранить замер в памяти телефона'); }
  }
  let tt;
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 4000); }

  const SHAPES = [
    ['Прямоугольник', [[0,0],[4,0],[4,3],[0,3]]],
    ['Г-образная', [[0,0],[4,0],[4,2],[2,2],[2,4],[0,4]]],
    ['Т-образная', [[0,0],[6,0],[6,2],[4,2],[4,5],[2,5],[2,2],[0,2]]],
    ['П-образная', [[0,0],[2,0],[2,2],[4,2],[4,0],[6,0],[6,4],[0,4]]],
    ['Срезан угол', [[0,0],[3,0],[4,1],[4,3],[0,3]]],
  ];
  const mirror = (p) => { const m = Math.max(...p.map((q) => q[0])); return Geo.normalize(p.map((q) => [m - q[0], q[1]])); };

  // ---- размеры ----
  function parse(v) {
    const t = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.');
    if (!t) return { v: null };
    if (!/^\d+(\.\d*)?$/.test(t)) return { v: null, err: 'Только число, например 423,5' };
    const x = parseFloat(t);
    if (x < 10) return { v: null, err: `Нужны сантиметры. Если это метры, то ${fmt(x * 100)}` };
    if (x > 3000) return { v: null, err: `Нужны сантиметры. Если это миллиметры, то ${fmt(x / 10)}` };
    return { v: x };
  }
  const num = (v) => parseFloat(String(v || '').replace(',', '.')) || 0;
  function calc(room) {
    const walls = room.sketch.map((_, i) => parse(room.walls[i]).v), diag = {};
    for (const k in room.diag) { const v = parse(room.diag[k]).v; if (v) diag[k] = v; }
    const r = Geo.solve(room.sketch, walls, diag);
    r.walls = walls; r.diag = diag;
    if (r.state !== 'empty') {
      r.perimeter = walls.reduce((a, b) => a + b, 0) / 100;
      if (r.scaled) r.area = Geo.area(r.pts) / 1e4;
    }
    return r;
  }
  const name = (k) => k.split('-').map((i) => L[i]);
  const label = (k, n) => { const [a, b] = k.split('-').map(Number); return a === 0 && b === n - 1 ? L[b] + '–' + L[a] : name(k).join('–'); };
  function status(r, n) {
    const sus = (r.suspects || []).map((k) => label(k, n).replace('–', '\u2060–\u2060')).sort().join(', ');
    switch (r.state) {
      case 'empty': return ['warn', `Осталось стен: ${r.walls.filter((w) => !w).length}`, 'Не готов'];
      case 'draft': return ['warn', 'Стены есть. Теперь диагонали', 'Нет диагоналей'];
      case 'error': return ['bad', `Такой комнаты не бывает. Перемерьте: ${sus}`, 'Ошибка'];
      case 'mismatch': {
        const d = Math.max(...Object.values(r.results).map(Math.abs));
        return ['bad', `Не сходится на ${fmt(d)} см. Перемерьте: ${sus}`, 'Не сходится'];
      }
      case 'shape': return ['warn', r.plan.checks.length ? 'Форма готова. Измерьте контрольные диагонали' : 'Форма готова, но проверить её нечем. Перемерьте всё ещё раз', 'Без проверки'];
      default: return ['ok', 'Размеры сходятся', 'Проверено'];
    }
  }
  function cost(room, r) {
    const auto = { area: r.area || 0, perimeter: r.perimeter || 0, corners: room.sketch.length };
    const rows = CONFIG.works.map((w) => ({ ...w, qty: w.auto ? auto[w.key] : num(room.extras[w.key]) }));
    const priced = rows.some((x) => x.price != null);
    return { rows, priced, total: Math.round(rows.reduce((a, x) => a + (x.price || 0) * x.qty, 0)), missing: rows.filter((x) => x.price == null && x.qty > 0) };
  }
  const rub = (v) => v.toLocaleString('ru-RU') + ' ₽';

  // ---- навигация ----
  function route() {
    const [, oid, rid] = location.hash.split('/');
    const obj = db.objects.find((o) => o.id === oid);
    window.scrollTo(0, 0);
    if (!obj) return home();
    if (rid === 'new') return shapes(obj);
    if (rid === 'draw') return sketch(obj);
    const room = obj.rooms.find((r) => r.id === rid);
    return room ? roomView(obj, room) : objectView(obj);
  }
  const go = (...p) => { const h = '#' + p.map((x) => '/' + x).join(''); if (location.hash === h) route(); else location.hash = h; };
  const head = (t, back) => `<header>${back ? '<button data-back aria-label="Назад">‹</button>' : ''}<h1>${esc(t)}</h1></header>`;
  const onBack = (...p) => { $('[data-back]').onclick = () => go(...p); };

  function home() {
    app.innerHTML = head(CONFIG.title) + `<section>${db.objects.length ? '' : '<h2>Замеров пока нет</h2><p class="hint">Создайте объект, добавьте комнаты, введите размеры и отправьте чертёж в Telegram.</p>'}
      ${db.objects.map((o) => `<button class="item" data-o="${o.id}"><span><b>${esc(o.address || 'Адрес не указан')}</b><small>${esc(o.client || 'Без имени')} · комнат: ${o.rooms.length} · ${new Date(o.created).toLocaleDateString('ru-RU')}</small></span></button>`).join('')}
      </section><div class="bar"><button class="btn main" id="add">Новый объект</button></div>`;
    app.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => go(b.dataset.o)));
    $('#add').onclick = () => { const o = { id: uid(), created: Date.now(), address: '', client: '', phone: '', note: '', rooms: [] }; db.objects.unshift(o); save(); go(o.id); };
  }

  function objectView(o) {
    app.innerHTML = head('Объект', 1) + `<section>
      <label class="f">Адрес<input data-k="address" autocomplete="off" value="${esc(o.address)}"></label>
      <div class="row"><label class="f">Клиент<input data-k="client" autocomplete="off" value="${esc(o.client)}"></label>
      <label class="f">Телефон<input data-k="phone" type="tel" autocomplete="off" value="${esc(o.phone)}"></label></div>
      <label class="f">Комментарий<textarea data-k="note" rows="2">${esc(o.note)}</textarea></label>
      <h2>Комнаты</h2>${o.rooms.length ? '' : '<p class="hint">Добавьте первую комнату.</p>'}
      ${o.rooms.map((r) => { const c = calc(r), s = status(c, r.sketch.length); return `<button class="item" data-r="${r.id}"><span><b>${esc(r.name)}</b><small>${c.area ? fmt(c.area, 2) + ' м²' : 'площадь пока не посчитана'}</small></span><span class="tag ${s[0]}">${s[2]}</span></button>`; }).join('')}
      <button class="btn" id="add">Добавить комнату</button>
      <button class="link" id="del">Удалить объект</button></section>
      <div class="bar"><button class="btn main" id="send" ${o.rooms.length ? '' : 'disabled'}>Отправить в Telegram</button></div>`;
    onBack();
    app.querySelectorAll('[data-k]').forEach((i) => (i.oninput = () => { o[i.dataset.k] = i.value; save(); }));
    app.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => go(o.id, b.dataset.r)));
    $('#add').onclick = () => go(o.id, 'new');
    $('#del').onclick = () => { if (confirm('Удалить объект и все его комнаты?')) { db.objects = db.objects.filter((x) => x !== o); save(); go(); } };
    $('#send').onclick = () => send(o);
  }

  const icon = (p) => { const m = Math.max(...p.flat()); return `<svg viewBox="-4 -4 68 68" aria-hidden="true"><polygon points="${p.map((q) => q.map((v) => (v / m) * 60).join()).join(' ')}"/></svg>`; };
  function addRoom(o, sk) {
    const r = { id: uid(), name: `Комната ${o.rooms.length + 1}`, sketch: sk, walls: sk.map(() => ''), diag: {}, extras: {}, note: '' };
    o.rooms.push(r); save(); go(o.id, r.id);
  }
  function shapes(o) {
    const list = SHAPES.flatMap(([t, p]) => (t === 'Г-образная' || t === 'Срезан угол' ? [[t, p], [t + ', зеркально', mirror(p)]] : [[t, p]]));
    app.innerHTML = head('Форма комнаты', 1) + `<section><p class="hint">Выберите похожую. Пропорции не важны, их зададут размеры.</p><div class="shapes">
      ${list.map(([t, p], i) => `<button data-i="${i}">${icon(p)}${t}</button>`).join('')}</div><br><button class="btn" id="own">Нарисовать свою</button></section>`;
    onBack(o.id);
    app.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => addRoom(o, list[b.dataset.i][1])));
    $('#own').onclick = () => go(o.id, 'draw');
  }

  function sketch(o) {
    const N = 12; let pts = [];
    app.innerHTML = head('Своя форма', 1) + `<section><p class="hint">Ставьте углы по порядку, обходя комнату по кругу. Рисуйте примерно, точные размеры введёте потом.</p>
      <canvas id="sk"></canvas><br><div class="row"><button class="btn" id="undo">Убрать угол</button><button class="btn main" id="done">Готово</button></div></section>`;
    onBack(o.id, 'new');
    const c = $('#sk'), ctx = c.getContext('2d'), w = c.clientWidth, d = devicePixelRatio || 1, g = w / N;
    c.width = c.height = w * d;
    const paint = () => {
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, w); ctx.fillStyle = '#b4c1cc';
      for (let x = 1; x < N; x++) for (let y = 1; y < N; y++) ctx.fillRect(x * g - 1.5, y * g - 1.5, 3, 3);
      if (pts.length > 1) { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0] * g, p[1] * g)); ctx.lineWidth = 3; ctx.strokeStyle = '#17324d'; ctx.stroke(); }
      ctx.font = '700 15px sans-serif';
      pts.forEach((p, i) => { ctx.fillStyle = '#0b66c3'; ctx.beginPath(); ctx.arc(p[0] * g, p[1] * g, 6, 0, 7); ctx.fill(); ctx.fillText(L[i], p[0] * g + 9, p[1] * g - 9); });
    };
    const finish = () => {
      const p = Geo.normalize(pts);
      if (pts.length < 3 || !Geo.isSimple(p)) return toast('Не получается контур: стены пересекаются или лежат на одной линии');
      addRoom(o, p);
    };
    c.onclick = (e) => {
      const b = c.getBoundingClientRect(), q = [e.clientX - b.left, e.clientY - b.top].map((v) => Math.min(N - 1, Math.max(1, Math.round(v / g))));
      const at = pts.findIndex((p) => p[0] === q[0] && p[1] === q[1]);
      if (at === 0 && pts.length > 2) return finish();
      if (at >= 0) return;
      if (pts.length >= 20) return toast('Больше 20 углов не поддерживается');
      pts.push(q); paint();
    };
    $('#undo').onclick = () => { pts.pop(); paint(); };
    $('#done').onclick = finish;
    paint();
  }

  // ---- комната ----
  function roomView(o, room) {
    const n = room.sketch.length; let active = null, planKey = null, r;
    const field = (k, val, t, sub) => `<div class="m" data-m="${k}"><b>${t}${sub ? `<small>${sub}</small>` : ''}</b><input inputmode="decimal" autocomplete="off" enterkeyhint="next" aria-label="${t}, сантиметры" value="${esc(val)}"><i>см</i><em></em></div>`;
    app.innerHTML = head(room.name, 1) + `<div class="plan"><canvas id="cv" role="img" aria-label="Чертёж комнаты"></canvas><div class="status" id="st" aria-live="polite"></div></div>
      <section><label class="f">Название комнаты<input id="nm" autocomplete="off" value="${esc(room.name)}"></label>
      <h2>Стены</h2><p class="hint">По порядку, в сантиметрах. Меряйте на высоте потолка.</p>
      ${room.sketch.map((_, i) => field(Geo.key(i, (i + 1) % n), room.walls[i], `${L[i]}–${L[(i + 1) % n]}`)).join('')}</section>
      <section id="dg"></section>
      <section><div class="sum" id="sum"></div></section>
      <section><h2>Дополнительно</h2>${CONFIG.works.filter((w) => !w.auto).map((w) => `<div class="cnt"><span>${w.label}${w.unit === 'шт' ? '' : ', ' + w.unit}</span><button data-d="-1" data-x="${w.key}" aria-label="Меньше">−</button><input inputmode="decimal" data-e="${w.key}" aria-label="${w.label}" value="${esc(room.extras[w.key] || '')}" placeholder="0"><button data-d="1" data-x="${w.key}" aria-label="Больше">+</button></div>`).join('')}
      <label class="f">Комментарий к комнате<textarea id="nt" rows="2">${esc(room.note)}</textarea></label>
      <div id="cost"></div><button class="link" id="del">Удалить комнату</button></section>
      <div class="bar"><button class="btn main" id="ok">Готово</button></div>`;
    onBack(o.id); $('#ok').onclick = () => go(o.id);
    const cv = $('#cv');
    const paint = () => {
      const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight, ctx = cv.getContext('2d');
      cv.width = w * d; cv.height = h * d; ctx.scale(d, d);
      Draw.plan(ctx, r.pts, { x: 0, y: 0, w, h, walls: r.walls, diag: r.diag, plan: r.plan, active, suspects: r.suspects });
    };
    const bind = (box) => box.querySelectorAll('.m').forEach((row) => {
      const k = row.dataset.m, i = $('input', row);
      i.onfocus = () => { active = k; paint(); };
      i.onblur = () => { active = null; paint(); };
      i.onkeydown = (e) => { if (e.key !== 'Enter') return; const a = [...app.querySelectorAll('.m input')], x = a[a.indexOf(i) + 1]; x ? x.focus() : i.blur(); };
      i.oninput = () => {
        const [a, b] = k.split('-').map(Number);
        if (b - a === 1) room.walls[a] = i.value; else if (a === 0 && b === n - 1) room.walls[b] = i.value; else room.diag[k] = i.value;
        refresh();
      };
    });
    function refresh() {
      save(); r = calc(room);
      const pk = r.plan ? JSON.stringify([r.plan.diags, r.plan.checks.map((c) => [c.i, c.j]), r.plan.uncovered]) : '';
      if (pk !== planKey) {
        planKey = pk; const g = $('#dg');
        const f = (i, j, s) => { const k = Geo.key(i, j); return field(k, room.diag[k], `${L[i]}–${L[j]}`, s); };
        g.innerHTML = r.plan && n > 3 ? `<h2>Диагонали</h2><p class="hint">Из угла в угол, на той же высоте. Контрольные нужны, чтобы поймать ошибку.</p>
          ${r.plan.diags.map(([i, j]) => f(i, j)).join('')}${r.plan.checks.map((c) => f(c.i, c.j, 'контроль')).join('')}
          ${r.plan.uncovered.length ? `<p class="hint">Проверить диагональю нельзя, измерьте дважды: ${r.plan.uncovered.map((k) => label(k, n)).join(', ')}.</p>` : ''}`
          : n > 3 ? '<h2>Диагонали</h2><p class="hint">Появятся, когда заполните все стены.</p>' : '';
        bind(g);
      }
      const s = status(r, n), st = $('#st'); st.className = 'status ' + s[0]; st.textContent = s[1];
      app.querySelectorAll('.m').forEach((row) => { row.classList.toggle('sus', (r.suspects || []).includes(row.dataset.m)); $('em', row).textContent = parse($('input', row).value).err || ''; });
      $('#sum').innerHTML = `<div><b>${r.area ? (r.exact ? '' : '≈ ') + fmt(r.area, 2) : '—'}</b>площадь, м²</div><div><b>${r.perimeter ? fmt(r.perimeter, 2) : '—'}</b>периметр, м</div><div><b>${n}</b>углов</div>`;
      const c = cost(room, r);
      $('#cost').innerHTML = c.priced ? `<h2>Стоимость: ${rub(c.total)}</h2>${c.missing.length ? `<p class="hint">Без цены: ${c.missing.map((x) => x.label.toLowerCase()).join(', ')}.</p>` : ''}` : '<p class="hint">Стоимость появится, когда зададим цены.</p>';
      paint();
    }
    bind(app);
    $('#nm').oninput = (e) => { room.name = e.target.value; $('header h1').textContent = room.name; save(); };
    $('#nt').oninput = (e) => { room.note = e.target.value; save(); };
    app.querySelectorAll('[data-e]').forEach((i) => (i.oninput = () => { room.extras[i.dataset.e] = i.value; refresh(); }));
    app.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { const i = $(`[data-e="${b.dataset.x}"]`), v = Math.max(0, num(i.value) + +b.dataset.d); i.value = v ? fmt(v) : ''; room.extras[b.dataset.x] = i.value; refresh(); }));
    $('#del').onclick = () => { if (confirm('Удалить комнату?')) { o.rooms = o.rooms.filter((x) => x !== room); save(); go(o.id); } };
    window.onresize = () => { if (cv.isConnected) paint(); };
    refresh();
  }

  // ---- отправка ----
  function lines(room, r) {
    const n = room.sketch.length, c = cost(room, r), out = [];
    out.push('Стены, см: ' + room.sketch.map((_, i) => `${L[i]}–${L[(i + 1) % n]} ${r.walls[i] ? fmt(r.walls[i]) : '?'}`).join('; '));
    const dk = r.plan ? [...r.plan.diags, ...r.plan.checks.map((x) => [x.i, x.j])].filter(([i, j]) => r.diag[Geo.key(i, j)]) : [];
    if (dk.length) out.push('Диагонали, см: ' + dk.map(([i, j]) => `${L[i]}–${L[j]} ${fmt(r.diag[Geo.key(i, j)])}`).join('; '));
    if (r.area) out.push(`Площадь ${r.exact ? '' : 'примерно '}${fmt(r.area, 2)} м², периметр ${fmt(r.perimeter, 2)} м, углов ${n}`);
    const ex = c.rows.filter((x) => !x.auto && x.qty > 0);
    if (ex.length) out.push(ex.map((x) => `${x.label}: ${fmt(x.qty, 2)} ${x.unit}`).join('; '));
    if (room.note) out.push('Комментарий: ' + room.note);
    if (c.priced) out.push(`Стоимость: ${rub(c.total)}${c.missing.length ? ' (не всё с ценой)' : ''}`);
    return out;
  }
  const objLines = (o) => [o.address && 'Адрес: ' + o.address, [o.client, o.phone].filter(Boolean).join(', '), o.note].filter(Boolean);
  function message(o) {
    return ['Замер потолка', ...objLines(o), ...o.rooms.flatMap((room) => { const r = calc(room); return ['', `${room.name} (${status(r, room.sketch.length)[2].toLowerCase()})`, ...lines(room, r)]; })].join('\n');
  }
  function picture(o, room) {
    const r = calc(room), s = status(r, room.sketch.length), W = 1200, m = 50, c = document.createElement('canvas'), ctx = c.getContext('2d');
    const wrap = (t, font) => { ctx.font = font; const res = []; for (const par of t.split('\n')) { let l = ''; for (const w of par.split(' ')) { const q = l ? l + ' ' + w : w; if (l && ctx.measureText(q).width > W - m * 2) { res.push(l); l = w; } else l = q; } res.push(l); } return res; };
    const F = '28px sans-serif', top = objLines(o).flatMap((t) => wrap(t, F)), bot = lines(room, r).flatMap((t) => wrap(t, F)), ttl = wrap(room.name, '700 44px sans-serif');
    const tag = wrap(s[0] === 'ok' ? 'Проверено: размеры сходятся' : s[1], '600 30px sans-serif');
    const h0 = 40 + ttl.length * 54 + top.length * 38 + tag.length * 42 + 20, H = 900;
    c.width = W; c.height = h0 + H + bot.length * 40 + 50;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, c.height); ctx.textBaseline = 'top';
    let y = 40; const put = (a, font, col, lh) => { ctx.font = font; ctx.fillStyle = col; a.forEach((t) => { ctx.fillText(t, m, y); y += lh; }); };
    put(ttl, '700 44px sans-serif', '#17242f', 54); put(top, F, '#566675', 38);
    put(tag, '600 30px sans-serif', { ok: '#16713f', bad: '#b3261e', warn: '#7a4d00' }[s[0]], 42);
    ctx.save(); Draw.plan(ctx, r.pts, { x: 20, y: h0, w: W - 40, h: H, walls: r.walls, diag: r.diag, plan: r.plan, suspects: r.suspects, hideEmpty: true, size: 30 }); ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; y = h0 + H + 10; put(bot, F, '#17242f', 40);
    const b = atob(c.toDataURL('image/png').split(',')[1]), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  async function send(o) {
    const bad = o.rooms.filter((r) => calc(r).state !== 'ok');
    if (bad.length && !confirm(`Не проверено: ${bad.map((r) => r.name).join(', ')}. Всё равно отправить?`)) return;
    const text = message(o), files = o.rooms.map((r, i) => new File([picture(o, r)], `zamer-${i + 1}.png`, { type: 'image/png' }));
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files, text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    files.forEach((f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); });
    let copied = false; try { await navigator.clipboard.writeText(text); copied = true; } catch (e) { /* нет доступа к буферу */ }
    toast(`Чертежи скачаны${copied ? ', текст скопирован' : ''}. Прикрепите их в Telegram`);
  }

  window.App = { calc, message, picture, get db() { return db; } };
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
