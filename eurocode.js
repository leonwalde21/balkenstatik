/* Lastfälle, Kombinationen (EN 1990) und Querschnittsnachweise (EN 1992, 1993, 1995).
 * Empfohlene Werte der Eurocodes, nationale Anhänge können abweichen. */
(function (root) {
  const Statik = typeof module !== 'undefined' && module.exports ? require('./solver.js') : root.Statik;

  /* Einwirkungen: ψ0, ψ1, ψ2 nach EN 1990 Tab. A1.1; kled = Lasteinwirkungsdauer für Holz */
  const CATS = {
    G: { name: 'Ständig', psi: null, kled: 'staendig' },
    A: { name: 'Nutzlast Wohnen, Büro (A, B)', psi: [.7, .5, .3], kled: 'mittel' },
    C: { name: 'Nutzlast Versammlung, Verkauf (C, D)', psi: [.7, .7, .6], kled: 'mittel' },
    E: { name: 'Nutzlast Lager (E)', psi: [1, .9, .8], kled: 'lang' },
    H: { name: 'Nutzlast Dach (H)', psi: [0, 0, 0], kled: 'kurz' },
    S: { name: 'Schnee bis 1000 m', psi: [.5, .2, 0], kled: 'kurz' },
    S2: { name: 'Schnee über 1000 m', psi: [.7, .5, .2], kled: 'mittel' },
    W: { name: 'Wind', psi: [.6, .2, 0], kled: 'kurz' },
    T: { name: 'Temperatur (als Ersatzlast)', psi: [.6, .5, 0], kled: 'kurz' }
  };
  const DUR = ['staendig', 'lang', 'mittel', 'kurz'], DURNAME = { staendig: 'ständig', lang: 'lang', mittel: 'mittel', kurz: 'kurz' };
  const KMOD = { 1: [.6, .7, .8, .9], 2: [.6, .7, .8, .9], 3: [.5, .55, .65, .7] };
  const steel = (fy, fy2) => ({ art: 'stahl', E: 210000, fy, fy2, gM: 1, rho: 78.5 });
  const wood = (E, fm, ft, fc, fv, gM) => ({ art: 'holz', E, fm, ft, fc, fv, gM, rho: 4.2, kdef: { 1: .6, 2: .8, 3: 2 } });
  const conc = (E, fck, fctm) => ({ art: 'beton', E, fck, fctm, gM: 1.5, rho: 25 });
  const MATERIALS = {
    'Stahl S235': steel(235, 215), 'Stahl S275': steel(275, 255), 'Stahl S355': steel(355, 335),
    'Holz C24': wood(11000, 24, 14.5, 21, 4, 1.3), 'Holz C30': wood(12000, 30, 19, 24, 4, 1.3),
    'Holz GL24h': wood(11500, 24, 19.2, 24, 3.5, 1.25), 'Holz GL28h': wood(12600, 28, 22.3, 28, 3.5, 1.25),
    'Beton C25/30': conc(31000, 25, 2.6), 'Beton C30/37': conc(33000, 30, 2.9),
    'Aluminium 6082-T6': { art: 'elastisch', E: 70000, f: 250, gM: 1.1, rho: 27 },
    'Eigener Wert': { art: 'elastisch', E: 210000, f: 235, gM: 1, rho: 78.5 }
  };

  const num = v => String(Math.round(v * 1000) / 1000).replace('.', ',');
  const subsets = a => a.reduce((s, x) => [...s, ...s.map(t => [...t, x])], [[]]);

  /* Alle Kombinationen je Bemessungssituation. f = Faktor je Lastfall */
  function combinations(cases, used, kind, kdef = 0) {
    const idx = cases.map((c, i) => i).filter(i => cases[i].on && used.has(i));
    const G = idx.filter(i => cases[i].cat === 'G'), Q = idx.filter(i => cases[i].cat !== 'G');
    if (Q.length > 8) throw Error('Für die automatischen Kombinationen dürfen höchstens 8 veränderliche Lastfälle aktiv sein. Schalte einige aus.');
    const psi = (i, k) => CATS[cases[i].cat].psi[k], out = [], seen = new Set();
    const add = f => {
      const key = f.map(v => v.toFixed(4)).join(); if (seen.has(key) || !f.some(v => v)) return; seen.add(key);
      const name = f.map((v, i) => v ? `${v === 1 ? '' : num(v) + '·'}${cases[i].name}` : '').filter(Boolean).join(' + ');
      const dur = Math.max(0, ...f.map((v, i) => v ? DUR.indexOf(CATS[cases[i].cat].kled) : 0));
      out.push({ f, name, dur, kind });
    };
    const mk = (g, q) => cases.map((_, i) => G.includes(i) ? g : q[i] || 0);
    (kind === 'GZT' ? [1.35, 1] : [1]).forEach(g => subsets(Q).forEach(T => {
      if (!T.length) return add(mk(kind === 'fin' ? 1 + kdef : g, {}));
      if (kind === 'quasi') return add(mk(1, Object.fromEntries(T.map(i => [i, psi(i, 2)]))));
      T.forEach(lead => add(mk(kind === 'fin' ? 1 + kdef : g, Object.fromEntries(T.map(i => [i,
        kind === 'GZT' ? 1.5 * (i === lead ? 1 : psi(i, 0)) : kind === 'char' ? (i === lead ? 1 : psi(i, 0))
          : kind === 'freq' ? psi(i, i === lead ? 1 : 2) : (i === lead ? 1 : psi(i, 0)) + kdef * psi(i, 2)])))));
    }));
    return out;
  }

  /* Querschnittsklasse nach EN 1993-1-1 Tab. 5.2; comp = nennenswerter Druck, dann Steg wie voll gedrückt */
  function steelClass(s, fy, comp) {
    const e = Math.sqrt(235 / fy), d = s.dims, cl = (r, l) => r <= l[0] * e ? 1 : r <= l[1] * e ? 2 : r <= l[2] * e ? 3 : 4;
    const OUT = [9, 10, 14], IN = [33, 38, 42], WEB = comp ? IN : [72, 83, 124];
    switch (s.shape) {
      case 'rect': case 'circle': return 1;
      case 'I': return Math.max(cl((d.b - d.tw - 2 * d.r) / 2 / d.tf, OUT), cl((d.h - 2 * d.tf - 2 * d.r) / d.tw, WEB));
      case 'Iu': return Math.max(cl((d.bo - d.tw) / 2 / d.to, OUT), cl((d.bu - d.tw) / 2 / d.tu, OUT), cl((d.h - d.to - d.tu) / d.tw, IN));
      case 'box': return Math.max(cl((d.b - 3 * d.t) / d.t, IN), cl((d.h - 3 * d.t) / d.t, WEB));
      case 'tube': { const r = d.D / d.t, q = e * e; return r <= 50 * q ? 1 : r <= 70 * q ? 2 : r <= 90 * q ? 3 : 4; }
      case 'T': return Math.max(cl((d.b - d.tw) / 2 / d.tf, OUT), cl((d.h - d.tf) / d.tw, OUT));
      case 'U': return Math.max(cl((d.b - d.tw) / d.tf, OUT), cl((d.h - 2 * d.tf) / d.tw, WEB));
      case 'Lw': return Math.max(d.h, d.b) / d.t <= 15 * e && (d.h + d.b) / 2 / d.t <= 11.5 * e ? 3 : 4;
      default: return 0; // Polygon: unbekannt
    }
  }

  /* Liefert Nachweise {id, name, ref, stufe, note, eta(N,M,V,dur), formel(N,M,V,dur)}
   * stufe: 'voll' = Querschnittsnachweis wie in der Norm, 'vereinfacht' = auf der sicheren Seite bzw. verkürzt,
   *        'offen' = nicht nachweisbar. Schnittgrößen in kN, kNm */
  function designChecks(mat, s, opt = {}) {
    const f1 = v => (Math.round(v * 100) / 100).toLocaleString('de-AT', { maximumFractionDigits: 2 }), out = [];
    const open = (name, note) => out.push({ id: 'offen' + out.length, name, ref: '', stufe: 'offen', note, eta: () => 0, formel: () => '' });
    if (!s) { open('Querschnittsnachweise', 'Für ein frei eingegebenes I sind keine Querschnittsmaße bekannt.'); return out; }

    if (mat.art === 'stahl') {
      const d = s.dims, tmax = Math.max(...['tf', 'tw', 't', 'to', 'tu'].map(k => d[k] || 0), s.shape === 'rect' ? Math.min(d.b, d.h) : s.shape === 'circle' ? d.D : 0);
      const fy = tmax > 40 ? mat.fy2 : mat.fy, fyd = fy / mat.gM, tyd = fyd / Math.sqrt(3), Npl = s.A * fyd / 1e3;
      if (tmax > 80) open('Streckgrenze', 'Für Dicken über 80 mm ist keine Streckgrenze hinterlegt.');
      const cB = steelClass(s, fy, false), cN = steelClass(s, fy, true), cls = N => N < -.01 * Npl ? cN : cB;
      const plast = !['T', 'U', 'Lw', 'Iu', 'poly'].includes(s.shape);
      const W = N => plast && cls(N) <= 2 ? s.Wpl : s.Wel;
      let Av = 0;
      if (s.shape === 'I') Av = Math.max(s.rolled || d.r > 0 ? s.A - 2 * d.b * d.tf + (d.tw + 2 * d.r) * d.tf : 0, (d.h - 2 * d.tf) * d.tw);
      if (s.shape === 'Iu') Av = (d.h - d.to - d.tu) * d.tw;
      if (s.shape === 'box') Av = s.A * d.h / (d.b + d.h);
      if (s.shape === 'tube') Av = 2 * s.A / Math.PI;
      const VRd = Av ? Av * tyd / 1e3 : s.Iy * tyd / s.kmax / 1e3;
      const red = V => { const n = Math.abs(V) / VRd; return n > .5 ? Math.max(0, 1 - (2 * n - 1) ** 2) : 1; };
      const MRd = (N, V) => W(N) * fyd * red(V) / 1e6;
      const bad = N => cls(N) === 4;
      const kl = cB ? `Querschnittsklasse ${cB}${cN !== cB ? ` (bei Druck ${cN})` : ''}` : 'Klasse nicht geprüft';
      if (cB === 4) open('Querschnittsklasse 4', 'Dünnwandig: Beulen wird maßgebend und ist hier nicht enthalten.');
      const hw = s.shape === 'I' ? (d.h - 2 * d.tf) / d.tw : s.shape === 'Iu' ? (d.h - d.to - d.tu) / d.tw : 0;
      if (hw > 72 * Math.sqrt(235 / fy)) open('Schubbeulen', 'Der Steg ist so schlank, dass Schubbeulen nach EN 1993-1-5 nachzuweisen wäre.');
      const full = plast && cB > 0;
      out.push({ id: 'M', name: 'Biegung', ref: 'EN 1993-1-1, 6.2.5 und 6.2.8', stufe: full ? 'voll' : 'vereinfacht', note: kl + (full ? '. Querkrafteinfluss auf das ganze Profil angesetzt, sichere Seite' : ', elastisches Widerstandsmoment'),
        eta: (N, M, V) => bad(N) ? 9.99 : Math.abs(M) / MRd(N, V), formel: (N, M, V) => `M / (W·fy·Abminderung/γM0) = ${f1(Math.abs(M))} / ${f1(MRd(N, V))} kNm, W${W(N) === s.Wpl ? 'pl' : 'el'} = ${f1(W(N) / 1e3)} cm³` });
      out.push({ id: 'V', name: 'Querkraft', ref: 'EN 1993-1-1, 6.2.6', stufe: Av ? 'voll' : 'vereinfacht', note: Av ? `Wirksame Schubfläche Av = ${f1(Av / 100)} cm²` : 'Elastisch über die größte Schubspannung',
        eta: (N, M, V) => Math.abs(V) / VRd, formel: (N, M, V) => `V / V${Av ? 'pl' : 'el'},Rd = ${f1(Math.abs(V))} / ${f1(VRd)} kN` });
      out.push({ id: 'NM', name: 'Biegung und Normalkraft', ref: 'EN 1993-1-1, 6.2.1 (7)', stufe: 'vereinfacht', note: 'Lineare Addition, sichere Seite. Ohne Knicken', nurN: true,
        eta: (N, M, V) => bad(N) ? 9.99 : Math.abs(N) / (Npl * red(V)) + Math.abs(M) / MRd(N, V), formel: (N, M, V) => `N/NRd + M/MRd = ${f1(Math.abs(N))}/${f1(Npl * red(V))} + ${f1(Math.abs(M))}/${f1(MRd(N, V))}` });
      out.push({ id: 'S', name: 'Vergleichsspannung elastisch', ref: 'EN 1993-1-1, 6.2.1 (5)', stufe: 'vereinfacht', info: full && cB <= 2, note: full && cB <= 2 ? 'Zur Information: bei Klasse 1 und 2 darf plastisch bemessen werden' : 'Größte Vergleichsspannung aus σ und τ',
        eta: (N, M, V) => s.mises(N, M, V) / fyd, formel: (N, M, V) => `σv = ${f1(s.mises(N, M, V))} / ${f1(fyd)} N/mm²` });
    } else if (mat.art === 'holz') {
      if (!['rect', 'circle'].includes(s.shape)) { open('Holzquerschnitt', 'Holznachweise gibt es hier nur für Rechteck und Kreis.'); return out; }
      const km = dur => KMOD[opt.nkl || 1][dur] / mat.gM, kcr = .67;
      const sm = M => Math.abs(M) * 1e6 / s.Wel, sn = N => Math.abs(N) * 1e3 / s.A;
      out.push({ id: 'M', name: 'Biegung', ref: 'EN 1995-1-1, 6.1.6', stufe: 'voll', note: 'Höhenbeiwert kh = 1 (sichere Seite). Ohne Kippen',
        eta: (N, M, V, k) => sm(M) / (mat.fm * km(k)), formel: (N, M, V, k) => `σm / fm,d = ${f1(sm(M))} / ${f1(mat.fm * km(k))} N/mm², kmod = ${num(KMOD[opt.nkl || 1][k])}` });
      out.push({ id: 'V', name: 'Schub', ref: 'EN 1995-1-1, 6.1.7', stufe: 'voll', note: 'Mit Rissbeiwert kcr = 0,67',
        eta: (N, M, V, k) => s.tauMax(V) / kcr / (mat.fv * km(k)), formel: (N, M, V, k) => `τ / fv,d = ${f1(s.tauMax(V) / kcr)} / ${f1(mat.fv * km(k))} N/mm²` });
      out.push({ id: 'NM', name: 'Biegung und Normalkraft', ref: 'EN 1995-1-1, 6.2.3 und 6.2.4', stufe: 'vereinfacht', note: 'Ohne Knicken und Kippen', nurN: true,
        eta: (N, M, V, k) => (N > 0 ? sn(N) / (mat.ft * km(k)) : (sn(N) / (mat.fc * km(k))) ** 2) + sm(M) / (mat.fm * km(k)),
        formel: (N, M, V, k) => N > 0 ? `σt/ft,d + σm/fm,d = ${f1(sn(N))}/${f1(mat.ft * km(k))} + ${f1(sm(M))}/${f1(mat.fm * km(k))}` : `(σc/fc,d)² + σm/fm,d = (${f1(sn(N))}/${f1(mat.fc * km(k))})² + ${f1(sm(M))}/${f1(mat.fm * km(k))}` });
    } else if (mat.art === 'beton') {
      if (s.shape !== 'rect') { open('Betonquerschnitt', 'Stahlbetonnachweise gibt es hier nur für den Rechteckquerschnitt.'); return out; }
      const b = s.dims.b, h = s.dims.h, dd = h - (opt.d1 || 50), fcd = mat.fck / 1.5, fyd = 500 / 1.15; // B500, auch für B550 sicher
      if (dd <= 0) { open('Achsabstand', 'Der Achsabstand der Bewehrung ist größer als die Querschnittshöhe.'); return out; }
      const mu = M => Math.abs(M) * 1e6 / (b * dd * dd * fcd), lim = .295;
      const As = M => { const m = Math.min(mu(M), .4999), z = dd * (1 + Math.sqrt(1 - 2 * m)) / 2; return Math.max(Math.abs(M) * 1e6 / (z * fyd), M ? Math.max(.26 * mat.fctm / 500, .0013) * b * dd : 0) / 100; };
      const k = Math.min(2, 1 + Math.sqrt(200 / dd)), VRdc = .035 * k ** 1.5 * Math.sqrt(mat.fck) * b * dd / 1e3;
      const VRdmax = b * .9 * dd * .6 * (1 - mat.fck / 250) * fcd / 2 / 1e3;
      const asw = V => V <= VRdc ? .08 * Math.sqrt(mat.fck) / 500 * b * 10 : Math.max(V * 1e3 / (.9 * dd * fyd) * 10, .08 * Math.sqrt(mat.fck) / 500 * b * 10); // cm²/m, θ = 45°
      out.push({ id: 'M', name: 'Biegung', ref: 'EN 1992-1-1, 6.1', stufe: 'vereinfacht', note: `Rechteckiger Spannungsblock, αcc = 1,0, Betonstahl mit fyk = 500 N/mm², statische Höhe d = ${f1(dd)} mm. Ausnutzung bezogen auf die Grenze ohne Druckbewehrung`,
        eta: (N, M) => mu(M) / lim, formel: (N, M) => `μ = ${num(mu(M))} ≤ ${num(lim)}, erforderliche Bewehrung As = ${f1(As(M))} cm² ${M < 0 ? 'oben' : 'unten'}` });
      out.push({ id: 'V', name: 'Querkraft', ref: 'EN 1992-1-1, 6.2', stufe: 'vereinfacht', note: 'Ausnutzung der Betondruckstrebe bei θ = 45°. Bügel senkrecht',
        eta: (N, M, V) => Math.abs(V) / VRdmax, formel: (N, M, V) => `V = ${f1(Math.abs(V))} kN, ohne Bügel aufnehmbar ${f1(VRdc)} kN, Druckstrebe ${f1(VRdmax)} kN, Bügel asw = ${f1(asw(Math.abs(V)))} cm²/m` });
      out.push({ id: 'NM', name: 'Normalkraft im Beton', ref: '', stufe: 'offen', nurN: true, note: 'Eine Normalkraft wird im Betonnachweis nicht berücksichtigt.', eta: () => 0, formel: () => '' });
    } else {
      const fd = mat.f / mat.gM;
      out.push({ id: 'S', name: 'Vergleichsspannung elastisch', ref: 'Allgemeiner Spannungsnachweis', stufe: 'vereinfacht', note: 'Ohne Beulen, Knicken und Schweißnähte',
        eta: (N, M, V) => s.mises(N, M, V) / fd, formel: (N, M, V) => `σv = ${f1(s.mises(N, M, V))} / ${f1(fd)} N/mm²` });
    }
    return out;
  }

  /* Gesamte Berechnung: Lastfälle einzeln lösen, überlagern, Hüllkurven und Nachweise */
  function analyse({ model, cases, mat, sec, opt = {} }) {
    const loads = model.loads.slice(), cs = cases.slice();
    if (opt.self && sec) { cs.push({ name: 'Eigengewicht', cat: 'G', on: true, auto: true }); const g = sec.A * 1e-6 * mat.rho; loads.push({ type: 'q', a: 0, b: model.L, q1: g, q2: g, lc: cs.length - 1 }); }
    const used = new Set(loads.map(l => l.lc));
    const scaled = f => loads.map(l => { const k = f[l.lc] || 0; return l.type === 'q' ? { ...l, q1: l.q1 * k, q2: l.q2 * k } : l.type === 'F' ? { ...l, F: l.F * k, H: (l.H || 0) * k } : { ...l, M: l.M * k }; });
    const solve = f => Statik.solve({ ...model, loads: scaled(f) });
    const unit = cs.map((_, i) => used.has(i) && cs[i].on ? solve(cs.map((_, j) => +(i === j))) : null);
    const active = unit.map((u, i) => u ? i : -1).filter(i => i >= 0), base = unit[active[0]] || solve([]);
    const C = {}; ['GZT', 'char', 'freq', 'quasi'].forEach(k => { C[k] = combinations(cs, used, k); });
    if (mat.art === 'holz') C.fin = combinations(cs, used, 'fin', mat.kdef[opt.nkl || 1]);
    const n = opt.n || (C.GZT.length > 300 ? 10 : 24), pts = [];
    base.nodes.forEach((x, i) => { if (!i) return; const a = base.nodes[i - 1]; for (let j = 0; j <= n; j++) pts.push({ x: a + (x - a) * j / n, side: j === n ? 'l' : 'r' }); });
    const val = active.map(i => pts.map(p => unit[i].at(p.x, p.side)));
    const sum = (c, p, k) => { let v = 0; for (let a = 0; a < active.length; a++) v += c.f[active[a]] * val[a][p][k]; return v; };
    const react = (c, r, k) => active.reduce((v, i) => v + c.f[i] * unit[i].reactions[r][k], 0);

    const envelope = list => {
      const e = {};
      ['N', 'Q', 'M', 'w'].forEach(k => {
        const hi = pts.map(() => -Infinity), lo = pts.map(() => Infinity); let max = { v: -Infinity }, min = { v: Infinity };
        list.forEach((c, ci) => pts.forEach((p, i) => { const v = sum(c, i, k); if (v > hi[i]) hi[i] = v; if (v < lo[i]) lo[i] = v; if (v > max.v + 1e-9) max = { v, x: p.x, c: ci }; if (v < min.v - 1e-9) min = { v, x: p.x, c: ci }; }));
        if (list.length) [[max, 'max'], [min, 'min']].forEach(([m, s]) => { const g = solve(list[m.c].f).extrema[k][s]; m.v = g.v; m.x = g.x; });
        e[k] = { hi, lo, max, min };
      });
      e.R = model.supports.map((_, r) => ['V', 'H', 'M'].reduce((o, k) => { const v = list.map(c => react(c, r, k)); o[k] = { max: Math.max(...v), min: Math.min(...v), cmax: v.indexOf(Math.max(...v)), cmin: v.indexOf(Math.min(...v)) }; return o; }, {}));
      return e;
    };

    /* Tragfähigkeit */
    const defs = designChecks(mat, sec, opt), hasN = C.GZT.some(c => pts.some((_, i) => Math.abs(sum(c, i, 'N')) > 1e-6));
    const uls = defs.filter(d => !d.nurN || hasN).map(d => {
      if (d.stufe === 'offen') return { ...d, util: NaN };
      let best = { util: 0, x: 0, side: 'r', c: 0 };
      C.GZT.forEach((c, ci) => pts.forEach((p, i) => { const u = d.eta(sum(c, i, 'N'), sum(c, i, 'M'), sum(c, i, 'Q'), c.dur); if (u > best.util + 1e-9) best = { util: u, x: p.x, side: p.side, c: ci }; }));
      if (C.GZT.length) { // Umgebung und Extremstellen genau auswerten
        const c = C.GZT[best.c], r = solve(c.f), dx = model.L / 40;
        [...Array.from({ length: 81 }, (_, i) => best.x - dx + dx * i / 40), ...r.zeros('Q'), ...r.nodes].filter(x => x >= 0 && x <= model.L).forEach(x => ['l', 'r'].forEach(side => { const a = r.at(x, side), u = d.eta(a.N, a.M, a.Q, c.dur); if (u > best.util + 1e-9) best = { ...best, util: u, x, side }; }));
        const a = r.at(best.x, best.side); best.text = d.formel(a.N, a.M, a.Q, c.dur); best.S = a;
      }
      return { ...d, ...best, combo: C.GZT[best.c] };
    });

    /* Gebrauchstauglichkeit: Durchbiegung bezogen auf Feldlänge, Kragarm doppelte Länge */
    const S = model.supports.map(s => s.x).sort((a, b) => a - b), ref = x => x < S[0] ? 2 * S[0] : x > S[S.length - 1] ? 2 * (model.L - S[S.length - 1]) : (() => { for (let i = 1; i < S.length; i++) if (x <= S[i]) return S[i] - S[i - 1]; return model.L; })();
    const defl = (id, name, list, lim, factor, ref0, stufe, note) => {
      let best = { util: 0, w: 0, x: 0, c: 0, l: 1 };
      list.forEach((c, ci) => pts.forEach((p, i) => { const l = ref(p.x), w = sum(c, i, 'w') * factor; if (l > 0) { const u = Math.abs(w) / (l / lim); if (u > best.util + 1e-9) best = { util: u, w, x: p.x, c: ci, l }; } }));
      return { id, name, ref: ref0, stufe, note, ...best, combo: list[best.c], text: `w = ${num(Math.abs(best.w) * 1000)} mm ${best.util > 1 ? '>' : '≤'} ${num(best.l)} m / ${lim} = ${num(best.l / lim * 1000)} mm` };
    };
    const l1 = opt.lim1 || 300, l2 = opt.lim2 || 250, sls = [];
    if (mat.art === 'holz') sls.push(defl('w1', 'Anfangsdurchbiegung', C.char, l1, 1, 'EN 1995-1-1, 7.2', 'voll', 'Charakteristische Kombination'), defl('w2', 'Enddurchbiegung mit Kriechen', C.fin, l2, 1, 'EN 1995-1-1, 2.2.3', 'voll', `kdef = ${num(mat.kdef[opt.nkl || 1])}`));
    else if (mat.art === 'beton') sls.push(defl('w2', 'Durchbiegung mit Kriechen', C.quasi, l2, 3.5, 'EN 1992-1-1, 7.4', 'vereinfacht', 'Ungerissener Querschnitt, Kriechzahl 2,5. Im gerissenen Zustand ist die Durchbiegung deutlich größer'));
    else sls.push(defl('w1', 'Durchbiegung', C.char, l1, 1, 'EN 1990, A1.4', 'voll', 'Charakteristische Kombination, Grenzwert frei wählbar'));

    const rel = [...uls.filter(u => !u.info), ...sls], open = uls.some(u => u.stufe === 'offen');
    return { cases: cs, loads, used, unit, active, combos: C, pts, sum, solve, envelope, uls, sls, open, util: Math.max(0, ...rel.map(r => r.util || 0)), base };
  }

  const NICHT = ['Biegedrillknicken und Kippen', 'Knicken bei Normalkraft', 'Beulen und Klasse-4-Querschnitte', 'Auflagerpressung und Lasteinleitung', 'Schwingungen', 'Brandfall, Erdbeben, Ermüdung', 'Verbindungen und Anschlüsse', 'Feldweise ungünstige Laststellung innerhalb eines Lastfalls'];
  const api = { CATS, MATERIALS, KMOD, DUR, DURNAME, combinations, steelClass, designChecks, analyse, NICHT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Eurocode = api;
})(typeof self !== 'undefined' ? self : this);
