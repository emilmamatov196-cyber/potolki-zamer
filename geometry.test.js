// Запуск без установки чего-либо (macOS), из этой папки:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc geometry.js geometry.test.js
const G = globalThis.Geo, say = globalThis.print || console.log;
const assert = (v, m) => { if (!v) throw new Error(m || 'проверка не прошла'); };
assert.equal = (a, b, m) => assert(a === b, `${m || ''} ${a} != ${b}`);
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} != ${b}`);
// Берём настоящую комнату, «измеряем» её и восстанавливаем по размерам
function measure(sketch, real) {
  const n = real.length, walls = real.map((p, i) => G.dist(p, real[(i + 1) % n]));
  const pl = G.plan(sketch, walls), d = {};
  for (const [i, j] of pl.diags) d[G.key(i, j)] = G.dist(real[i], real[j]);
  for (const c of pl.checks) d[G.key(c.i, c.j)] = G.dist(real[c.i], real[c.j]);
  return { walls, d, pl };
}
const S = {
  rect: [[0,0],[4,0],[4,3],[0,3]],
  L: [[0,0],[4,0],[4,2],[2,2],[2,4],[0,4]],
  T: [[0,0],[6,0],[6,2],[4,2],[4,5],[2,5],[2,2],[0,2]],
  U: [[0,0],[2,0],[2,2],[4,2],[4,0],[6,0],[6,4],[0,4]],
  bay: [[1,0],[4,0],[5,1],[5,4],[0,4],[0,1]],
};
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const caught = {}, tried = {};
for (const [name, sk] of Object.entries(S)) for (let t = 0; t < 200; t++) {
  assert(G.area(sk) > 0, name);
  const real = sk.map(([x, y]) => [x * 100 + rnd() * 16, y * 100 + rnd() * 16]);
  const { walls, d, pl } = measure(sk, real);
  assert.equal(pl.diags.length, sk.length - 3);
  const r = G.solve(sk, walls, d);
  assert(['ok', 'shape'].includes(r.state), name + ' ' + r.state);
  near(G.area(r.pts), G.area(real), 1e-3);
  for (let i = 0; i < real.length; i++) for (let j = 0; j < i; j++) near(G.dist(r.pts[i], r.pts[j]), G.dist(real[i], real[j]), 1e-3);
  // ошибка в одном размере на 10 см
  walls.forEach((_, i) => { if (pl.uncovered.includes(G.key(i, (i + 1) % walls.length))) return; const w = walls.slice(); w[i] += 10; tried[name] = (tried[name] || 0) + 1; const s = G.solve(sk, w, d).state; if (s === 'mismatch' || s === 'error' || s === 'draft') caught[name] = (caught[name] || 0) + 1; });
}
near(G.area(G.solve(S.rect, [400,300,400,300], {'0-2':500,'1-3':500}).pts), 120000);
assert.equal(G.solve(S.rect, [400,300,400,300], {'0-2':500,'1-3':503}).state, 'mismatch');
const main = G.key(...G.plan(S.rect, [400,300,400,300]).diags[0]);
assert.equal(G.solve(S.rect, [400,300,400,300], {[main]:500}).state, 'shape');
assert.equal(G.solve(S.rect, [400,300,400,300], {[main]:50}).state, 'error');
assert.equal(G.solve(S.rect, [400,300,400,300], {}).state, 'draft');
assert(!G.isSimple([[0,0],[4,4],[4,0],[0,4]]));
for (const [n, sk] of Object.entries(S)) { const p = measure(sk, sk.map(q => q.map(v => v*100))).pl; say(`${n}: обяз. ${p.diags.length}, контр. ${p.checks.length}, без контроля: ${p.uncovered.join(' ') || 'нет'}; ошибка 10 см поймана ${caught[n]} из ${tried[n]}`); }
say('OK');
