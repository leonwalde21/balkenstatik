/* Querschnittswerte aus dem Umrisspolygon (Einheit mm).
 * Koordinaten: y nach rechts, z nach unten. Ergebnisse auf den Schwerpunkt bezogen.
 * Bögen werden fein genug angenähert (Fehler unter 0,1 %). */
(function (root) {
  const arc = (cy, cz, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cy + r * Math.cos(a), cz + r * Math.sin(a)]; });
  const P = Math.PI, rect = (y0, z0, y1, z1) => [[y0, z0], [y1, z0], [y1, z1], [y0, z1]];

  /* Form -> {outer, holes} */
  const SHAPES = {
    rect: { name: 'Rechteck', dims: { b: 120, h: 240 }, make: d => ({ outer: rect(0, 0, d.b, d.h) }) },
    circle: { name: 'Kreis', dims: { D: 200 }, make: d => ({ outer: arc(0, 0, d.D / 2, 0, 2 * P, 180).slice(0, -1) }) },
    tube: { name: 'Rundrohr', dims: { D: 168.3, t: 8 }, ok: d => 2 * d.t < d.D, make: d => ({ outer: arc(0, 0, d.D / 2, 0, 2 * P, 180).slice(0, -1), holes: [arc(0, 0, d.D / 2 - d.t, 0, 2 * P, 180).slice(0, -1)] }) },
    box: { name: 'Rechteckrohr', dims: { b: 100, h: 200, t: 8 }, ok: d => 2 * d.t < Math.min(d.b, d.h), make: d => ({ outer: rect(0, 0, d.b, d.h), holes: [rect(d.t, d.t, d.b - d.t, d.h - d.t)] }) },
    I: {
      name: 'I-Profil', dims: { h: 240, b: 120, tw: 6.2, tf: 9.8, r: 15 }, ok: d => d.tw + 2 * d.r <= d.b && 2 * (d.tf + d.r) <= d.h,
      make: ({ h, b, tw, tf, r }) => {
        const a = (b - tw) / 2, e = (b + tw) / 2, f = (cy, cz, a0, a1) => r > 0 ? arc(cy, cz, r, a0, a1) : [[cy, cz]];
        return { outer: [[0, 0], [b, 0], [b, tf], ...f(e + r, tf + r, -P / 2, -P), ...f(e + r, h - tf - r, P, P / 2), [b, h - tf], [b, h], [0, h], [0, h - tf], ...f(a - r, h - tf - r, P / 2, 0), ...f(a - r, tf + r, 0, -P / 2), [0, tf]] };
      }
    },
    Iu: {
      name: 'I ungleich (geschweißt)', dims: { h: 300, bo: 200, to: 15, bu: 120, tu: 10, tw: 8 }, ok: d => d.to + d.tu < d.h && d.tw <= Math.min(d.bo, d.bu),
      make: ({ h, bo, to, bu, tu, tw }) => ({ outer: [[-bo / 2, 0], [bo / 2, 0], [bo / 2, to], [tw / 2, to], [tw / 2, h - tu], [bu / 2, h - tu], [bu / 2, h], [-bu / 2, h], [-bu / 2, h - tu], [-tw / 2, h - tu], [-tw / 2, to], [-bo / 2, to]] })
    },
    T: { name: 'T-Profil', dims: { h: 150, b: 150, tw: 12, tf: 15 }, ok: d => d.tf < d.h && d.tw <= d.b, make: ({ h, b, tw, tf }) => ({ outer: [[-b / 2, 0], [b / 2, 0], [b / 2, tf], [tw / 2, tf], [tw / 2, h], [-tw / 2, h], [-tw / 2, tf], [-b / 2, tf]] }) },
    U: { name: 'U-Profil', dims: { h: 200, b: 75, tw: 8.5, tf: 11.5 }, ok: d => 2 * d.tf < d.h && d.tw < d.b, make: ({ h, b, tw, tf }) => ({ outer: [[0, 0], [b, 0], [b, tf], [tw, tf], [tw, h - tf], [b, h - tf], [b, h], [0, h]] }) },
    Lw: { name: 'Winkel', dims: { h: 100, b: 100, t: 10 }, ok: d => d.t < Math.min(d.h, d.b), make: ({ h, b, t }) => ({ outer: [[0, 0], [t, 0], [t, h - t], [b, h - t], [b, h], [0, h]] }) },
    poly: { name: 'Eigenes Polygon', dims: {}, make: d => ({ outer: d.pts }) }
  };

  // h, b, tw, tf, r in mm
  const T = (fam, rows) => Object.fromEntries(rows.map(([n, h, b, tw, tf, r]) => [`${fam} ${n}`, { h, b, tw, tf, r }]));
  const PROFILES = {
    ...T('IPE', [[80, 80, 46, 3.8, 5.2, 5], [100, 100, 55, 4.1, 5.7, 7], [120, 120, 64, 4.4, 6.3, 7], [140, 140, 73, 4.7, 6.9, 7], [160, 160, 82, 5, 7.4, 9], [180, 180, 91, 5.3, 8, 9], [200, 200, 100, 5.6, 8.5, 12], [220, 220, 110, 5.9, 9.2, 12], [240, 240, 120, 6.2, 9.8, 15], [270, 270, 135, 6.6, 10.2, 15], [300, 300, 150, 7.1, 10.7, 15], [330, 330, 160, 7.5, 11.5, 18], [360, 360, 170, 8, 12.7, 18], [400, 400, 180, 8.6, 13.5, 21], [450, 450, 190, 9.4, 14.6, 21], [500, 500, 200, 10.2, 16, 21]]),
    ...T('HEA', [[100, 96, 100, 5, 8, 12], [120, 114, 120, 5, 8, 12], [140, 133, 140, 5.5, 8.5, 12], [160, 152, 160, 6, 9, 15], [180, 171, 180, 6, 9.5, 15], [200, 190, 200, 6.5, 10, 18], [220, 210, 220, 7, 11, 18], [240, 230, 240, 7.5, 12, 21], [260, 250, 260, 7.5, 12.5, 24], [280, 270, 280, 8, 13, 24], [300, 290, 300, 8.5, 14, 27]]),
    ...T('HEB', [[100, 100, 100, 6, 10, 12], [120, 120, 120, 6.5, 11, 12], [140, 140, 140, 7, 12, 12], [160, 160, 160, 8, 13, 15], [180, 180, 180, 8.5, 14, 15], [200, 200, 200, 9, 15, 18], [220, 220, 220, 9.5, 16, 18], [240, 240, 240, 10, 17, 21], [260, 260, 260, 10, 17.5, 24], [280, 280, 280, 10.5, 18, 24], [300, 300, 300, 11, 19, 27]])
  };

  function ring(p) { // Fläche, statische Momente, Trägheitsmomente um den Ursprung (Green)
    let A = 0, Sy = 0, Sz = 0, Iy = 0, Iz = 0, Iyz = 0;
    p.forEach(([y0, z0], i) => {
      const [y1, z1] = p[(i + 1) % p.length], c = y0 * z1 - y1 * z0;
      A += c / 2; Sz += (y0 + y1) * c / 6; Sy += (z0 + z1) * c / 6;
      Iy += (z0 * z0 + z0 * z1 + z1 * z1) * c / 12; Iz += (y0 * y0 + y0 * y1 + y1 * y1) * c / 12;
      Iyz += (y0 * z1 + 2 * y0 * z0 + 2 * y1 * z1 + y1 * z0) * c / 24;
    });
    const s = Math.sign(A) || 1;
    return { A: A * s, Sy: Sy * s, Sz: Sz * s, Iy: Iy * s, Iz: Iz * s, Iyz: Iyz * s };
  }
  const total = g => { const t = ring(g.outer); (g.holes || []).forEach(h => { const r = ring(h); for (const k in t) t[k] -= r[k]; }); return t; };
  const clip = (p, z) => { // Teil oberhalb von z (kleinere z)
    const out = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], ia = a[1] <= z, ib = b[1] <= z;
      if (ia) out.push(a);
      if (ia !== ib) { const t = (z - a[1]) / (b[1] - a[1]); out.push([a[0] + t * (b[0] - a[0]), z]); }
    });
    return out;
  };
  const crossing = (p) => { // schneidet sich das Polygon selbst?
    const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) {
      if (!i && j === p.length - 1) continue;
      const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % p.length];
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
    }
    return false;
  };

  function section(shape, dims) {
    const S = SHAPES[shape];
    if (!S) throw Error('Unbekannter Querschnitt.');
    if (shape === 'poly') {
      if (!dims.pts || dims.pts.length < 3 || dims.pts.flat().some(v => !Number.isFinite(v))) throw Error('Das Polygon braucht mindestens 3 Punkte mit je zwei Zahlen.');
      if (crossing(dims.pts)) throw Error('Das Querschnittspolygon überschneidet sich selbst.');
    }
    for (const k in S.dims) if (!(dims[k] > 0) && !(k === 'r' && dims[k] === 0)) throw Error('Beim Querschnitt fehlt ein Maß.');
    if (S.ok && !S.ok(dims)) throw Error('Die Querschnittsmaße passen nicht zusammen, z. B. ist eine Wand zu dick.');
    const raw = S.make(dims), t0 = total(raw);
    if (!(t0.A > 1e-6)) throw Error('Der Querschnitt hat keine Fläche.');
    const yo = Math.min(...raw.outer.map(p => p[0])), zo = Math.min(...raw.outer.map(p => p[1]));
    const ys = t0.Sz / t0.A, zs = t0.Sy / t0.A, mv = p => p.map(([y, z]) => [y - ys, z - zs]);
    const g = { outer: mv(raw.outer), holes: (raw.holes || []).map(mv) }, t = total(g), { A, Iy, Iz } = t;
    const Iyz = Math.abs(t.Iyz) < 1e-7 * (Iy + Iz) ? 0 : t.Iyz;
    const Y = g.outer.map(p => p[0]), Z = g.outer.map(p => p[1]);
    const zt = Math.min(...Z), zb = Math.max(...Z), yl = Math.min(...Y), yr = Math.max(...Y);
    const m = (Iy + Iz) / 2, R = Math.hypot((Iy - Iz) / 2, Iyz);
    const alpha = R < 1e-7 * m ? 0 : 0.5 * Math.atan2(-2 * Iyz, Iy - Iz); // Drehung der starken Achse aus y, in Richtung +z
    const above = z => total({ outer: clip(g.outer, z), holes: g.holes.map(h => clip(h, z)) });
    const S1 = z => z <= zt || z >= zb ? 0 : Math.abs(above(z).Sy);
    const width = z => {
      let b = 0; const eps = (zb - zt) * 1e-7;
      const zz = Math.min(zb - eps, Math.max(zt + eps, z));
      [[g.outer, 1], ...g.holes.map(h => [h, -1])].forEach(([p, s]) => {
        const c = [];
        p.forEach((a, i) => { const d = p[(i + 1) % p.length]; if ((a[1] <= zz) !== (d[1] <= zz)) c.push(a[0] + (zz - a[1]) / (d[1] - a[1]) * (d[0] - a[0])); });
        c.sort((x, y) => x - y); for (let i = 0; i + 1 < c.length; i += 2) b += s * (c[i + 1] - c[i]);
      });
      return b;
    };
    let lo = zt, hi = zb;
    for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; above(z).A < A / 2 ? lo = z : hi = z; }
    const Wpl = 2 * Math.abs(above((lo + hi) / 2).Sy);
    /* Schubverteilung τ = V·S/(I·b); fk = S/b an Stützstellen, an Kanten beidseitig */
    const zs2 = [...new Set([0, ...Z.map(v => +v.toFixed(6)), ...g.holes.flat().map(p => +p[1].toFixed(6)), ...Array.from({ length: 41 }, (_, i) => zt + (zb - zt) * i / 40)])].filter(z => z >= zt - 1e-6 && z <= zb + 1e-6).sort((a, b) => a - b);
    const e = (zb - zt) * 1e-6;
    const shear = zs2.flatMap(z => [z - e, z + e]).filter(z => z > zt && z < zb).map(z => ({ z, k: S1(z) / Math.max(width(z), 1e-9) }));
    const kmax = Math.max(...shear.map(q => q.k));
    return {
      shape, dims, geo: g, A, ys: ys - yo, zs: zs - zo, h: zb - zt, b: yr - yl, zt, zb, yl, yr, Iy, Iz, Iyz, I1: m + R, I2: m - R, alpha,
      Wo: Iy / -zt, Wu: Iy / zb, Wel: Iy / Math.max(-zt, zb), Wzel: Iz / Math.max(-yl, yr), Wpl, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A),
      Smax: Math.max(...zs2.map(S1)), shear, kmax, width,
      /* Spannungen in N/mm² für N in kN, M in kNm, V in kN (z ab Schwerpunkt, nach unten +) */
      sigma: (z, N, M) => N * 1e3 / A + M * 1e6 * z / Iy,
      tau: (z, V) => { const s = shear.reduce((b, q) => Math.abs(q.z - z) < Math.abs(b.z - z) ? q : b); return Math.abs(V) * 1e3 * s.k / Iy; },
      tauMax: V => Math.abs(V) * 1e3 * kmax / Iy,
      mises: (N, M, V) => Math.max(...shear.map(q => Math.hypot(N * 1e3 / A + M * 1e6 * q.z / Iy, Math.sqrt(3) * V * 1e3 * q.k / Iy)), Math.abs(N * 1e3 / A + M * 1e6 * zt / Iy), Math.abs(N * 1e3 / A + M * 1e6 * zb / Iy))
    };
  }
  const profile = name => { const s = section('I', PROFILES[name]); s.rolled = true; s.name = name; return s; };
  const api = { section, profile, SHAPES, PROFILES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Querschnitt = api;
})(typeof self !== 'undefined' ? self : this);
