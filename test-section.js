const test = require('node:test'), assert = require('node:assert');
const { section, profile } = require('./section.js');
const near = (a, b, m, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${m}: ${a} statt ${b}`);
test('Rechteck', () => {
  const s = section('rect', { b: 100, h: 200 });
  near(s.A, 2e4, 'A'); near(s.Iy, 100 * 200 ** 3 / 12, 'Iy'); near(s.Iz, 200 * 100 ** 3 / 12, 'Iz'); near(s.Wel, 100 * 200 ** 2 / 6, 'Wel'); near(s.Wpl, 1e6, 'Wpl');
  near(s.tauMax(100), 1.5 * 100e3 / 2e4, 'τ = 1,5 V/A', 1e-4); near(s.zs, 100, 'zs'); near(s.alpha, 0, 'α');
});
test('Kreis und Rohr', () => {
  const s = section('circle', { D: 200 }); near(s.Iy, Math.PI * 200 ** 4 / 64, 'I', 1e-3); near(s.tauMax(100), 4 / 3 * 100e3 / s.A, 'τ = 4V/3A', 1e-3); near(s.Wpl, 200 ** 3 / 6, 'Wpl', 1e-3);
  const r = section('tube', { D: 168.3, t: 8 }); near(r.Iy, Math.PI * (168.3 ** 4 - 152.3 ** 4) / 64, 'Rohr', 1e-3);
});
test('Walzprofile gegen Tabellenwerte (A cm², Iy cm⁴, Wel, Wpl cm³, Iz cm⁴)', () => {
  for (const [n, A, Iy, Wel, Wpl, Iz] of [['IPE 80', 7.64, 80.1, 20.0, 23.2, 8.49], ['IPE 200', 28.5, 1943, 194, 221, 142], ['IPE 240', 39.1, 3892, 324, 367, 284], ['IPE 300', 53.8, 8356, 557, 628, 604], ['IPE 500', 116, 48200, 1930, 2194, 2142], ['HEA 200', 53.8, 3692, 389, 429, 1336], ['HEA 300', 112.5, 18260, 1260, 1383, 6310], ['HEB 200', 78.1, 5696, 570, 643, 2003], ['HEB 300', 149.1, 25170, 1680, 1869, 8563]]) {
    const s = profile(n);
    near(s.A / 100, A, n + ' A', .006); near(s.Iy / 1e4, Iy, n + ' Iy', .004); near(s.Wel / 1e3, Wel, n + ' Wel', .006); near(s.Wpl / 1e3, Wpl, n + ' Wpl', .006); near(s.Iz / 1e4, Iz, n + ' Iz', .006);
  }
});
test('Alle Tabellenprofile: Iy wie in der bisherigen Version', () => {
  const old = { 'IPE 100': 171, 'IPE 120': 318, 'IPE 140': 541, 'IPE 160': 869, 'IPE 180': 1317, 'IPE 220': 2772, 'IPE 270': 5790, 'IPE 330': 11770, 'IPE 360': 16270, 'IPE 400': 23130, 'IPE 450': 33740, 'HEB 100': 449.5, 'HEB 120': 864.4, 'HEB 140': 1509, 'HEB 160': 2492, 'HEB 180': 3831, 'HEB 220': 8091, 'HEB 240': 11260, 'HEB 260': 14920, 'HEB 280': 19270 };
  for (const n in old) near(profile(n).Iy / 1e4, old[n], n, .004);
  for (const [n, v] of [['HEA 100', 349.2], ['HEA 120', 606.2], ['HEA 140', 1033], ['HEA 160', 1673], ['HEA 180', 2510], ['HEA 220', 5410], ['HEA 240', 7763], ['HEA 260', 10450], ['HEA 280', 13670]]) near(profile(n).Iy / 1e4, v, n, .004);
});
test('Winkel: Hauptachsen unter 45°, I1 + I2 = Iy + Iz', () => {
  const s = section('Lw', { h: 100, b: 100, t: 10 }); near(Math.abs(s.alpha), Math.PI / 4, 'α'); near(s.I1 + s.I2, s.Iy + s.Iz, 'Invariante');
  const e = (100 * 10 * 50 + 90 * 10 * 5) / 1900; near(s.h - s.zs, e, 'Schwerpunkt'); near(s.Iy, 10 * 1e6 / 12 + 1000 * (50 - e) ** 2 + 90 * 1000 / 12 + 900 * (e - 5) ** 2, 'Iy');
  // starke Achse: Drehung des Tensors muss I1 ergeben
  const u = section('Lw', { h: 150, b: 75, t: 9 }), c = Math.cos(u.alpha), d = Math.sin(u.alpha);
  near(u.Iy * c * c + u.Iz * d * d - 2 * u.Iyz * c * d, u.I1, 'I1 um gedrehte Achse');
});
test('T-Profil: Schwerpunkt und Wo ≠ Wu', () => {
  const s = section('T', { h: 200, b: 200, tw: 12, tf: 15 }); const z = (3000 * 7.5 + 12 * 185 * 107.5) / (3000 + 12 * 185);
  near(s.zs, z, 'zs'); near(s.Wo, s.Iy / z, 'Wo'); near(s.Wu, s.Iy / (200 - z), 'Wu'); near(s.Smax, 12 * (200 - z) ** 2 / 2, 'Smax');
});
test('Spannungen: Resultierende der Spannungen ergeben wieder N, M, V', () => {
  const s = section('Iu', { h: 300, bo: 200, to: 15, bu: 120, tu: 10, tw: 8 }); let N = 0, M = 0, V = 0; const n = 30000, dz = s.h / n;
  for (let i = 0; i < n; i++) { const z = s.zt + dz * (i + .5), b = s.width(z), q = s.sigma(z, 50, 80) * b * dz; N += q / 1e3; M += q * z / 1e6; }
  near(N, 50, 'N', 1e-3); near(M, 80, 'M', 1e-3);
  const r = section('rect', { b: 80, h: 160 }); for (let i = 0; i < 2000; i++) { const z = r.zt + r.h * (i + .5) / 2000; V += r.tau(z, 30) * 80 * r.h / 2000 / 1e3; } near(V, 30, 'V', 2e-2);
});
test('Ungültige Querschnitte', () => {
  assert.throws(() => section('box', { b: 50, h: 50, t: 30 }), /passen nicht/); assert.throws(() => section('rect', { b: 50 }), /fehlt/);
  assert.throws(() => section('poly', { pts: [[0, 0], [10, 10], [10, 0], [0, 10]] }), /überschneidet/);
  near(section('poly', { pts: [[0, 0], [60, 90], [0, 90]] }).Iy, 60 * 90 ** 3 / 36, 'Dreieck');
});
