const test = require('node:test'), assert = require('node:assert');
const EC = require('./eurocode.js'), { profile, section } = require('./section.js');
const near = (a, b, m, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${m}: ${a} statt ${b}`);
const M = EC.MATERIALS, q = (v, lc, a = 0, b = 6) => ({ type: 'q', a, b, q1: v, q2: v, lc });
const go = (loads, cases, mat, sec, opt, L = 6, sup = [[0, 'fest'], [6, 'los']]) => EC.analyse({ model: { L, EI: mat.E * sec.Iy / 1e9, supports: sup.map(([x, type]) => ({ x, type })), hinges: [], loads }, cases, mat, sec, opt });
const G = { name: 'G', cat: 'G', on: true }, A = { name: 'Q', cat: 'A', on: true }, S = { name: 'S', cat: 'S', on: true }, W = { name: 'W', cat: 'W', on: true };

test('Kombinationen nach Gl. 6.10', () => {
  const c = EC.combinations([G, A, S], new Set([0, 1, 2]), 'GZT').map(k => k.f.map(v => +v.toFixed(3)).join('/'));
  for (const k of ['1.35/0/0', '1/0/0', '1.35/1.5/0', '1.35/0/1.5', '1.35/1.5/0.75', '1.35/1.05/1.5', '1/1.05/1.5']) assert.ok(c.includes(k), k);
  assert.equal(c.length, 10);
  assert.deepEqual(EC.combinations([G, A, S], new Set([0, 1, 2]), 'quasi').map(k => k.f.map(v => +v.toFixed(3)).join('/')), ['1/0/0', '1/0.3/0']);
  assert.ok(EC.combinations([G, A, S], new Set([0, 1, 2]), 'freq').some(k => k.f[1] === .5 && k.f[2] === 0));
  assert.equal(EC.combinations([G, { ...A, on: false }], new Set([0, 1]), 'GZT').length, 2);
});
test('Hüllkurve: Einfeldträger mit G und Q', () => {
  const r = go([q(5, 0), q(10, 1)], [G, A], M['Stahl S235'], profile('IPE 240')), e = r.envelope(r.combos.GZT);
  near(e.M.max.v, (1.35 * 5 + 1.5 * 10) * 36 / 8, 'M'); near(e.R[0].V.max, (1.35 * 5 + 15) * 3, 'A max'); near(e.R[0].V.min, 15, 'A min');
  near(r.uls.find(u => u.id === 'M').util, 97.875 / (366.6 * .235), 'η Biegung', .003); // Wpl = 366,6 cm³
  near(r.uls.find(u => u.id === 'V').util, 65.25 / (19.14 * 23.5 / Math.sqrt(3)), 'η Querkraft', .003); // Av = 19,14 cm²
  near(r.sls[0].util, 5 * 15 * 6 ** 4 / (384 * 210e6 * 3892e-8) / .02, 'η Durchbiegung', .003);
});
test('Hüllkurve deckt jede Einzelkombination ab (Zweifeldträger, 4 Lastfälle)', () => {
  const r = go([q(4, 0, 0, 10), q(8, 1, 0, 5), q(8, 2, 5, 10), { type: 'F', x: 7, F: -9, lc: 3 }], [G, A, S, W], M['Stahl S235'], profile('IPE 240'), {}, 10, [[0, 'fest'], [5, 'los'], [10, 'los']]), e = r.envelope(r.combos.GZT);
  r.combos.GZT.forEach(c => { const s = r.solve(c.f); r.pts.forEach((p, i) => { const v = s.at(p.x, p.side).M; near(r.sum(c, i, 'M'), v, 'Überlagerung', 1e-7); assert.ok(v <= e.M.hi[i] + 1e-7 && v >= e.M.lo[i] - 1e-7); }); });
});
test('Querschnittsklassen', () => {
  assert.equal(EC.steelClass(profile('IPE 240'), 235, false), 1); assert.equal(EC.steelClass(profile('HEA 200'), 355, false), 2); assert.equal(EC.steelClass(profile('HEA 260'), 355, false), 3); assert.equal(EC.steelClass(profile('HEA 260'), 235, false), 1);
  assert.equal(EC.steelClass(section('box', { b: 200, h: 200, t: 4 }), 235, false), 4);
  assert.equal(EC.steelClass(profile('IPE 500'), 355, true), 4);
});
test('Stahl: Querkraft über 50 % mindert das Moment ab', () => {
  const s = profile('IPE 200'), c = EC.designChecks(M['Stahl S235'], s).find(u => u.id === 'M'), VRd = 1400 * 235 / Math.sqrt(3) / 1e3;
  near(c.eta(0, 20, VRd * .4), 20 / (220.6 * .235), 'ohne', .005); assert.ok(c.eta(0, 20, VRd * .8) > c.eta(0, 20, VRd * .4) * 1.4);
});
test('Holz C24 12/24', () => {
  const r = go([q(1, 0, 0, 4), q(3, 1, 0, 4)], [G, A], M['Holz C24'], section('rect', { b: 120, h: 240 }), { nkl: 1 }, 4, [[0, 'fest'], [4, 'los']]);
  const p = 1.35 + 4.5, fmd = 24 * .8 / 1.3, fvd = 4 * .8 / 1.3;
  near(r.uls.find(u => u.id === 'M').util, p * 16 / 8 * 1e6 / 1152000 / fmd, 'Biegung'); near(r.uls.find(u => u.id === 'V').util, 1.5 * p * 2e3 / (.67 * 28800) / fvd, 'Schub');
  const w = v => 5 * v * 4 ** 4 / (384 * 11e6 * 138240000e-12); near(r.sls[1].util, (w(1) * 1.6 + w(3) * (1 + .3 * .6)) / (4 / 250), 'Enddurchbiegung');
  const g = go([q(4, 0, 0, 4)], [G], M['Holz C24'], section('rect', { b: 120, h: 240 }), { nkl: 3 }, 4, [[0, 'fest'], [4, 'los']]); near(g.uls[0].util, 5.4 * 2e6 / 1152000 / (24 * .5 / 1.3), 'kmod ständig');
});
test('Stahlbeton: Bewehrung nach dem Rechteckblock', () => {
  const c = EC.designChecks(M['Beton C25/30'], section('rect', { b: 300, h: 500 }), { d1: 50 }), t = c[0].formel(0, 150, 0);
  // μ = 150e6/(300·450²·16,67) = 0,1481; z = 413,7 mm; As = 150e6/(413,7·434,8) = 8,34 cm²
  assert.match(t, /0,148/); assert.match(t, /8,3[34] cm²/); near(c[0].eta(0, 150, 0), .1481 / .295, 'η', .002);
});
test('Eigengewicht und nicht nachweisbare Fälle', () => {
  const r = go([], [G], M['Stahl S235'], profile('IPE 240'), { self: true }); near(r.envelope(r.combos.char).R[0].V.max, .307 * 3, 'g', .01);
  assert.ok(go([q(5, 0)], [G], M['Holz C24'], profile('IPE 240')).open); assert.ok(!go([q(5, 0)], [G], M['Stahl S235'], profile('IPE 240')).open);
  assert.ok(go([q(5, 0)], [G], M['Stahl S235'], section('box', { b: 200, h: 200, t: 4 })).open);
});
test('Leeres System und Tempo mit 8 veränderlichen Lastfällen', () => {
  go([], [G], M['Stahl S235'], profile('IPE 240'));
  const cs = [G, ...Array.from({ length: 8 }, (_, i) => ({ name: 'Q' + i, cat: 'A', on: true }))], t = Date.now();
  go(cs.map((_, i) => q(1 + i, i)), cs, M['Stahl S235'], profile('IPE 240')); assert.ok(Date.now() - t < 6000, `${Date.now() - t} ms`);
  assert.throws(() => go(cs.concat(A).map((_, i) => q(1, i)), cs.concat(A), M['Stahl S235'], profile('IPE 240')), /höchstens 8/);
});
