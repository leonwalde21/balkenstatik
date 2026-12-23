// Aufruf: node --test
const test = require('node:test');
const assert = require('node:assert');
const { solve, influence } = require('./solver.js');

const EI = 5000;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${msg}: ${a} statt ${b}`);
const run = (L, supports, loads, hinges = []) => solve({ L, EI, supports: supports.map(([x, type]) => ({ x, type })), loads, hinges });
const q = (a, b, q1, q2 = q1) => ({ type: 'q', a, b, q1, q2 });
const F = (x, F) => ({ type: 'F', x, F });

test('Einfeldträger mit Gleichlast', () => {
  const r = run(6, [[0, 'fest'], [6, 'los']], [q(0, 6, 10)]);
  near(r.reactions[0].V, 30, 'A'); near(r.reactions[1].V, 30, 'B');
  near(r.extrema.M.max.v, 45, 'qL²/8'); near(r.extrema.M.max.x, 3, 'Stelle');
  near(r.extrema.w.max.v, 5 * 10 * 6 ** 4 / (384 * EI), '5qL⁴/384EI');
  assert.equal(r.degree, 0);
});
test('Einfeldträger mit außermittiger Einzellast', () => {
  const r = run(6, [[0, 'fest'], [6, 'los']], [F(2, 12)]);
  near(r.reactions[0].V, 8, 'A'); near(r.extrema.M.max.v, 12 * 2 * 4 / 6, 'Fab/L');
  near(r.extrema.w.max.v, 12 * 2 * (36 - 4) ** 1.5 / (9 * Math.sqrt(3) * 6 * EI), 'w max');
});
test('Kragarm mit Einzellast', () => {
  const r = run(3, [[0, 'einspannung']], [F(3, 5)]);
  near(r.reactions[0].V, 5, 'A'); near(r.reactions[0].M, -15, 'Einspannmoment'); near(r.extrema.M.min.v, -15, '-FL');
  near(r.extrema.w.max.v, 5 * 27 / (3 * EI), 'FL³/3EI');
});
test('Dreieckslast', () => {
  const r = run(6, [[0, 'fest'], [6, 'los']], [q(0, 6, 0, 9)]);
  near(r.reactions[0].V, 9, 'qL/6'); near(r.reactions[1].V, 18, 'qL/3');
  near(r.extrema.M.max.v, 9 * 36 / (9 * Math.sqrt(3)), 'qL²/9√3'); near(r.extrema.M.max.x, 6 / Math.sqrt(3), 'Stelle');
});
test('Einzelmoment', () => {
  const r = run(4, [[0, 'fest'], [4, 'los']], [{ type: 'M', x: 2, M: 8 }]);
  near(r.reactions[0].V, -2, 'A'); near(r.reactions[1].V, 2, 'B');
  near(r.at(2, 'l').M, -4, 'links'); near(r.at(2, 'r').M, 4, 'rechts');
});
test('Zweifeldträger, 1-fach unbestimmt', () => {
  const r = run(8, [[0, 'fest'], [4, 'los'], [8, 'los']], [q(0, 8, 10)]);
  near(r.reactions[1].V, 1.25 * 40, '1,25qL'); near(r.extrema.M.min.v, -20, '-qL²/8');
  near(r.extrema.M.max.v, 9 * 10 * 16 / 128, '9qL²/128');
  assert.equal(r.degree, 1);
});
test('Beidseitig eingespannt', () => {
  const r = run(6, [[0, 'einspannung'], [6, 'einspannung']], [q(0, 6, 10)]);
  near(r.extrema.M.min.v, -30, '-qL²/12'); near(r.extrema.M.max.v, 15, 'qL²/24');
  near(r.extrema.w.max.v, 10 * 6 ** 4 / (384 * EI), 'qL⁴/384EI');
  assert.equal(r.degree, 3);
});
test('Gerberträger: Moment im Gelenk ist null', () => {
  const r = run(10, [[0, 'fest'], [4, 'los'], [10, 'los']], [q(0, 10, 10)], [6]);
  near(r.at(6).M, 0, 'Gelenk'); near(r.reactions[2].V, 20, 'C'); near(r.at(4).M, -(20 * 2 + 10 * 2 * 1), 'Stütze');
  assert.equal(r.degree, 0);
});
test('Zufallssysteme: Gleichgewicht und Randbedingungen', () => {
  let s = 7; const rnd = (a, b) => a + (b - a) * ((s = s * 16807 % 2147483647) / 2147483647);
  for (let i = 0; i < 200; i++) {
    const L = rnd(2, 15), a = rnd(0, L * .4), b = rnd(L * .5, L), x = rnd(0, L), xm = rnd(0, L), xs = rnd(L * .3, L * .7);
    const [q1, q2, P, M] = [rnd(-9, 20), rnd(-9, 20), rnd(-30, 30), rnd(-20, 20)];
    const r = run(L, [[0, 'einspannung'], [xs, 'los'], [L, 'los']], [q(a, b, q1, q2), F(x, P), { type: 'M', x: xm, M }]);
    const R = (q1 + q2) / 2 * (b - a), Rx = q1 * (b * b - a * a) / 2 + (q2 - q1) * (b - a) * (a / 2 + (b - a) / 3);
    near(r.reactions.reduce((t, k) => t + k.V, 0), R + P, 'ΣV');
    near(r.reactions.reduce((t, k) => t + k.M - k.V * k.x, 0) + Rx + P * x + M + 1000, 1000, 'ΣM');
    for (const p of [0, xs, L]) near(r.at(p, 'l').w * 1000, 0, 'w am Lager');
    near(r.at(L, 'l').M, 0, 'M am Ende');
  }
});
test('Kinematische Systeme und falsche Eingaben werden abgelehnt', () => {
  assert.throws(() => run(5, [[0, 'fest']], [F(2, 1)]), /verschieblich/);
  assert.throws(() => run(9, [[0, 'fest'], [9, 'los']], [F(2, 1)], [4]), /verschieblich/);
  assert.throws(() => run(9, [[0, 'einspannung'], [4, 'los'], [9, 'los']], [F(2, 1)], [5, 7]), /verschieblich/);
  assert.throws(() => run(5, [[0, 'fest'], [6, 'los']], []), /außerhalb/);
});
test('Normalkraft: schräge Last, Fest- und Loslager', () => {
  const r = run(6, [[0, 'fest'], [6, 'los']], [{ type: 'F', x: 2, F: 3, H: 4 }]);
  near(r.reactions[0].H, -4, 'A_H'); near(r.at(1).N, 4, 'N links'); near(r.at(3).N, 0, 'N rechts'); near(r.reactions[0].V, 2, 'A_V');
  const z = run(6, [[0, 'fest'], [6, 'fest']], [{ type: 'F', x: 2, F: 0, H: 9 }]); near(z.at(1).N, 6, 'Zug'); near(z.at(3).N, -3, 'Druck');
  assert.throws(() => run(6, [[0, 'los'], [6, 'los']], [{ type: 'F', x: 2, F: 3, H: 4 }]), /horizontal/);
});
test('Nullstellen', () => {
  const r = run(8, [[0, 'fest'], [6, 'los']], [q(0, 6, 10), F(8, 12)]);
  assert.deepEqual(r.zeros('M').map(x => +x.toFixed(6)), [5.2]); assert.deepEqual(r.zeros('Q').map(x => +x.toFixed(6)), [2.6, 6]);
  assert.deepEqual(run(10, [[0, 'fest'], [4, 'los'], [10, 'los']], [q(0, 10, 10)], [6]).zeros('M').map(x => +x.toFixed(4)), [1, 6]);
  const f = run(6, [[0, 'einspannung'], [6, 'einspannung']], [q(0, 6, 10)]); near(f.zeros('M')[0], 3 - 3 / Math.sqrt(3), 'L/2(1-1/√3)');
});
test('Einflusslinien Einfeldträger', () => {
  const m = { L: 8, EI, supports: [{ x: 0, type: 'fest' }, { x: 8, type: 'los' }], hinges: [], loads: [] }, val = (il, p) => il.filter(k => Math.abs(k[0] - p) < 1e-6).map(k => k[1]);
  near(val(influence(m, { kind: 'V', i: 0 }), 2)[0], .75, 'A'); near(val(influence(m, { kind: 'M', x: 3 }), 3)[0], 3 * 5 / 8, 'ab/L');
  const il = val(influence(m, { kind: 'Q', x: 3 }), 3); near(il[0], -3 / 8, 'Q links'); near(il[1], 5 / 8, 'Q rechts');
  const a = influence(m, { kind: 'Q', x: 0 }); near(a[1][1], 1, 'Q am Auflager'); near(influence(m, { kind: 'Q', x: 8 }).at(-1)[1], 0, 'Q rechts am Rand'); near(influence(m, { kind: 'Q', x: 8 }).at(-2)[1], -1, 'Q Rand');
  const n = val(influence(m, { kind: 'N', x: 3 }), 3); near(n[0], 0, 'N'); near(n[1], 1, 'N Sprung'); near(influence(m, { kind: 'H', i: 0 })[9][1], -1, 'H');
});
test('Einflusslinie Zweifeldträger und Auswertung für Gleichlast', () => {
  const m = { L: 8, EI, supports: [{ x: 0, type: 'fest' }, { x: 4, type: 'los' }, { x: 8, type: 'los' }], hinges: [], loads: [] };
  const il = influence(m, { kind: 'M', x: 4 }, 800); let s = 0; for (let i = 1; i < il.length; i++) s += (il[i][0] - il[i - 1][0]) * (il[i][1] + il[i - 1][1]) / 2;
  assert.ok(Math.abs(s * 10 + 20) < 1e-3, '∫η·q = -qL²/8'); // Trapezregel
  const p = il.find(k => Math.abs(k[0] - 2) < 1e-9)[1]; near(p, -3 * 4 / 32, '-3PL/32');
});
test('Selbstkontrolle meldet bei allen Zufallssystemen in Ordnung', () => {
  let s = 11; const rnd = (a, b) => a + (b - a) * ((s = s * 16807 % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const L = rnd(1, 40), n = 2 + Math.floor(rnd(0, 5)), sup = Array.from({ length: n }, (_, k) => [L * k / (n - 1), k ? 'los' : rnd(0, 1) < .5 ? 'fest' : 'einspannung']);
    const hin = n > 2 ? [L / (n - 1) * 1.3] : [];
    const r = run(L, sup, [q(rnd(0, L * .4), rnd(L * .5, L), rnd(-9, 20), rnd(-9, 20)), { type: 'F', x: rnd(0, L), F: rnd(-30, 30), H: rnd(-20, 20) }, { type: 'M', x: rnd(0, L), M: rnd(-20, 20) }], hin);
    r.checks().forEach(c => assert.ok(c.ok, `${i}: ${c.name} ${c.rel}`));
  }
});
