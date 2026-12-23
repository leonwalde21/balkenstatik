/* Balkensolver nach dem Weggrößenverfahren (Euler-Bernoulli, EI konstant)
 *
 * Einheiten:    m, kN, kNm, kN/m, EI in kNm²
 * Vorzeichen:   w und Lasten positiv nach unten, Drehung/Moment positiv im Uhrzeigersinn
 *               M positiv = Zug an der Unterseite, Q = dM/dx, EI·w'' = -M
 * Eingabe:      { L, EI,
 *                 supports: [{x, type: 'fest'|'los'|'einspannung'}],
 *                 hinges:   [x, ...],
 *                 loads:    [{type:'F', x, F, H?}, {type:'M', x, M}, {type:'q', a, b, q1, q2}],
 *                 EA?: kN (nur für Längsverschiebungen; N ist bei konstantem EA davon unabhängig) }
 *               H ist der Horizontalanteil einer Einzellast, positiv nach rechts; N positiv = Zug
 */
(function (root) {
  const TOL = 1e-6;
  const same = (a, b) => Math.abs(a - b) < TOL;

  function validate({ L, EI, supports, hinges, loads }) {
    const inside = x => Number.isFinite(x) && x >= -TOL && x <= L + TOL;
    if (!(L > 0)) throw Error('Die Balkenlänge muss größer als 0 sein.');
    if (!(EI > 0)) throw Error('E und I müssen größer als 0 sein.');
    if (!supports.length) throw Error('Es fehlt ein Auflager.');
    supports.forEach((s, i) => {
      if (!inside(s.x)) throw Error('Ein Auflager liegt außerhalb des Balkens.');
      if (supports.some((t, j) => j > i && same(s.x, t.x))) throw Error('Zwei Auflager liegen an derselben Stelle.');
    });
    hinges.forEach((x, i) => {
      if (!(x > TOL && x < L - TOL)) throw Error('Ein Gelenk muss zwischen den Balkenenden liegen.');
      if (hinges.some((y, j) => j > i && same(x, y))) throw Error('Zwei Gelenke liegen an derselben Stelle.');
      if (supports.some(s => s.type === 'einspannung' && same(s.x, x))) throw Error('Ein Gelenk kann nicht direkt an einer Einspannung liegen.');
    });
    loads.forEach(l => {
      if (l.type === 'q') {
        if (!inside(l.a) || !inside(l.b)) throw Error('Eine Streckenlast reicht über den Balken hinaus.');
        if (!(l.b - l.a > TOL)) throw Error('Bei einer Streckenlast muss „bis“ größer als „von“ sein.');
        if (!Number.isFinite(l.q1) || !Number.isFinite(l.q2)) throw Error('Bei einer Streckenlast fehlt ein Wert.');
      } else {
        if (!inside(l.x)) throw Error('Eine Last liegt außerhalb des Balkens.');
        if (!Number.isFinite(l.type === 'F' ? l.F + (l.H || 0) : l.M)) throw Error('Bei einer Last fehlt ein Wert.');
        if (l.type === 'M' && hinges.some(x => same(x, l.x))) throw Error('Ein Einzelmoment direkt im Gelenk ist nicht eindeutig. Verschiebe es ein Stück.');
      }
    });
  }

  /* Rang über Gauß-Elimination mit vollständiger Pivotsuche */
  function rank(rows, cols) {
    const A = rows.map(r => r.slice());
    let r = 0;
    for (; r < Math.min(A.length, cols); r++) {
      let p = 0, pi = r, pj = r;
      for (let i = r; i < A.length; i++) for (let j = r; j < cols; j++)
        if (Math.abs(A[i][j]) > p) { p = Math.abs(A[i][j]); pi = i; pj = j; }
      if (p < 1e-7) break;
      [A[r], A[pi]] = [A[pi], A[r]];
      A.forEach(row => { [row[r], row[pj]] = [row[pj], row[r]]; });
      for (let i = r + 1; i < A.length; i++) {
        const f = A[i][r] / A[r][r];
        for (let j = r; j < cols; j++) A[i][j] -= f * A[r][j];
      }
    }
    return r;
  }

  /* Kinematik: jede Scheibe zwischen Gelenken hat eine Verschiebung und eine Drehung.
     Lager und Gelenke liefern Bindungen. Zu kleiner Rang = verschieblich. */
  function isStable({ L, supports, hinges }) {
    const h = [...hinges].sort((a, b) => a - b), n = 2 * (h.length + 1), rows = [];
    const row = f => { const r = Array(n).fill(0); f(r); rows.push(r); };
    h.forEach((x, i) => row(r => { r[2 * i] = 1; r[2 * i + 1] = x / L; r[2 * i + 2] = -1; r[2 * i + 3] = -x / L; }));
    supports.forEach(s => {
      const k = h.filter(x => x < s.x - TOL).length;
      row(r => { r[2 * k] = 1; r[2 * k + 1] = s.x / L; });
      if (s.type === 'einspannung') row(r => { r[2 * k + 1] = 1; });
    });
    return rank(rows, n) === n;
  }

  /* Gauß mit Zeilentausch, danach zwei Schritte Nachiteration gegen Rundungsfehler */
  function solveLinear(K, F) {
    const u = gauss(K, F);
    for (let k = 0; k < 2; k++) {
      const res = K.map((r, i) => r.reduce((s, v, j) => s - v * u[j], F[i]));
      gauss(K, res).forEach((d, i) => { u[i] += d; });
    }
    return u;
  }
  function gauss(K, F) {
    const n = F.length, s = K.map((r, i) => 1 / Math.sqrt(r[i]));
    const A = K.map((r, i) => [...r.map((v, j) => v * s[i] * s[j]), F[i] * s[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
      [A[c], A[p]] = [A[p], A[c]];
      for (let i = c + 1; i < n; i++) {
        const f = A[i][c] / A[c][c];
        if (f) for (let j = c; j <= n; j++) A[i][j] -= f * A[c][j];
      }
    }
    const u = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let v = A[i][n];
      for (let j = i + 1; j < n; j++) v -= A[i][j] * u[j];
      u[i] = v / A[i][i];
    }
    return u.map((v, i) => v * s[i]);
  }

  function solve(input) {
    validate(input);
    const { L, EI, supports, hinges, loads, EA = 1 } = input;
    const reactionsCount = supports.reduce((n, s) => n + { fest: 2, los: 1, einspannung: 3 }[s.type], 0);
    const degree = reactionsCount - 3 - hinges.length;
    if (!isStable(input)) throw Error('Das System ist verschieblich (kinematisch). Ergänze ein Auflager oder entferne ein Gelenk.');
    const horizontalFree = !supports.some(s => s.type !== 'los');
    if (horizontalFree && loads.some(l => l.H)) throw Error('Das System ist horizontal verschieblich. Mach aus einem Loslager ein Festlager.');

    /* Knoten an allen Unstetigkeiten */
    const pts = [0, L, ...supports.map(s => s.x), ...hinges];
    loads.forEach(l => l.type === 'q' ? pts.push(l.a, l.b) : pts.push(l.x));
    const X = pts.map(x => Math.min(L, Math.max(0, x))).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > TOL);
    X[X.length - 1] = L;
    const nodeAt = x => X.reduce((b, v, i) => Math.abs(v - x) < Math.abs(X[b] - x) ? i : b, 0);

    /* Freiheitsgrade: w je Knoten, Drehung links/rechts (am Gelenk getrennt) */
    let n = 0;
    const dof = X.map(x => {
      const w = n++, l = n++;
      return { w, l, r: hinges.some(h => same(h, x)) ? n++ : l };
    });
    const K = Array.from({ length: n }, () => Array(n).fill(0)), F = Array(n).fill(0);

    /* Rechnung mit EI = 1, Verformungen am Ende durch EI teilen */
    const els = [];
    for (let i = 0; i < X.length - 1; i++) {
      const h = X[i + 1] - X[i];
      let q1 = 0, q2 = 0;
      loads.forEach(l => {
        if (l.type !== 'q') return;
        const m = X[i] + h / 2;
        if (m < l.a || m > l.b) return;
        const q = x => l.q1 + (l.q2 - l.q1) * (x - l.a) / (l.b - l.a);
        q1 += q(X[i]); q2 += q(X[i + 1]);
      });
      const c = 1 / h ** 3;
      const k = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]].map(r => r.map(v => v * c));
      const f = [h * (7 * q1 + 3 * q2) / 20, h * h * (3 * q1 + 2 * q2) / 60, h * (3 * q1 + 7 * q2) / 20, -h * h * (2 * q1 + 3 * q2) / 60];
      const d = [dof[i].w, dof[i].r, dof[i + 1].w, dof[i + 1].l];
      d.forEach((a, r) => { F[a] += f[r]; d.forEach((b, s) => { K[a][b] += k[r][s]; }); });
      els.push({ x0: X[i], h, q1, q2, k, f, d });
    }
    loads.forEach(l => {
      if (l.type === 'F') F[dof[nodeAt(l.x)].w] += l.F;
      if (l.type === 'M') F[dof[nodeAt(l.x)].l] += l.M;
    });

    const fixed = new Set();
    supports.forEach(s => { const d = dof[nodeAt(s.x)]; fixed.add(d.w); if (s.type === 'einspannung') fixed.add(d.l); });
    const free = [...Array(n).keys()].filter(i => !fixed.has(i));
    const uf = solveLinear(free.map(i => free.map(j => K[i][j])), free.map(i => F[i]));
    const u = Array(n).fill(0);
    free.forEach((i, k) => { u[i] = uf[k]; });

    const react = i => K[i].reduce((s, v, j) => s + v * u[j], -F[i]);
    const reactions = supports.map(s => {
      const d = dof[nodeAt(s.x)];
      return { x: s.x, type: s.type, V: -react(d.w), M: s.type === 'einspannung' ? react(d.l) : 0, H: 0 }; // V nach oben +, M im Uhrzeigersinn +, H nach rechts +
    });

    /* Längsrichtung: Stabkette, Festlager und Einspannungen halten horizontal */
    const P = X.map(() => 0), ux = X.map(() => 0);
    loads.forEach(l => { if (l.H) P[nodeAt(l.x)] += l.H; });
    if (P.some(v => v)) {
      const held = new Set(supports.filter(s => s.type !== 'los').map(s => nodeAt(s.x)));
      const KA = X.map(() => X.map(() => 0));
      els.forEach((e, i) => { const k = 1 / e.h; KA[i][i] += k; KA[i + 1][i + 1] += k; KA[i][i + 1] -= k; KA[i + 1][i] -= k; });
      const fr = X.map((_, i) => i).filter(i => !held.has(i));
      if (fr.length) solveLinear(fr.map(i => fr.map(j => KA[i][j])), fr.map(i => P[i])).forEach((v, k) => { ux[fr[k]] = v; });
      reactions.forEach(r => { const i = nodeAt(r.x); if (held.has(i)) r.H = KA[i].reduce((s, v, j) => s + v * ux[j], -P[i]); });
    }

    /* Zustandslinien je Abschnitt, exakt integriert */
    els.forEach(e => {
      const ue = e.d.map(i => u[i]);
      const end = r => e.k[r].reduce((s, v, j) => s + v * ue[j], -e.f[r]);
      const V0 = -end(0), M0 = end(1), g = (e.q2 - e.q1) / e.h, q = e.q1;
      e.Q = t => V0 - q * t - g * t * t / 2;
      e.M = t => M0 + V0 * t - q * t * t / 2 - g * t ** 3 / 6;
      const Nx = (ux[els.indexOf(e) + 1] - ux[els.indexOf(e)]) / e.h;
      e.N = () => Nx;
      e.phi = t => (ue[1] - (M0 * t + V0 * t * t / 2 - q * t ** 3 / 6 - g * t ** 4 / 24)) / EI;
      e.w = t => (ue[0] + ue[1] * t - (M0 * t * t / 2 + V0 * t ** 3 / 6 - q * t ** 4 / 24 - g * t ** 5 / 120)) / EI;
    });

    const roots = (f, h) => { // Nullstellen per Abtastung und Bisektion
      const out = [], N = 40;
      for (let i = 0; i < N; i++) {
        let a = h * i / N, b = h * (i + 1) / N;
        if (f(a) === 0) { out.push(a); continue; }
        if (f(a) * f(b) >= 0) continue;
        for (let k = 0; k < 60; k++) { const m = (a + b) / 2; f(a) * f(m) <= 0 ? b = m : a = m; }
        out.push((a + b) / 2);
      }
      return out;
    };
    const extreme = (key, deriv) => {
      const c = els.flatMap(e => [0, ...(deriv ? roots(e[deriv], e.h) : []), e.h].map(t => ({ x: e.x0 + t, v: e[key](t) })));
      const size = Math.max(...c.map(p => Math.abs(p.v))), eps = size * 1e-9;
      return {
        max: c.reduce((a, b) => b.v > a.v + eps ? b : a),
        min: c.reduce((a, b) => b.v < a.v - eps ? b : a)
      };
    };
    const extrema = { Q: extreme('Q'), M: extreme('M', 'Q'), w: extreme('w', 'phi'), N: extreme('N') };

    const at = (x, side = 'r') => {
      let i = els.findIndex(e => side === 'r' ? x < e.x0 + e.h - TOL : x <= e.x0 + e.h + TOL);
      if (i < 0) i = els.length - 1;
      const e = els[i], t = Math.min(e.h, Math.max(0, x - e.x0));
      return { N: e.N(t), Q: e.Q(t), M: e.M(t), w: e.w(t), phi: e.phi(t) };
    };
    const curve = (key, N = 40) => els.flatMap(e => Array.from({ length: N + 1 }, (_, i) => [e.x0 + e.h * i / N, e[key](e.h * i / N)]));


    /* Nullstellen einer Zustandslinie im Feld (ohne Balkenenden) */
    const zeros = key => {
      const size = Math.max(Math.abs(extrema[key].max.v), Math.abs(extrema[key].min.v)), eps = size * 1e-7, out = [];
      if (size < 1e-9) return out;
      const s = v => Math.abs(v) <= eps ? 0 : Math.sign(v);
      els.forEach((e, i) => {
        if (![.1, .3, .5, .7, .9].some(k => s(e[key](e.h * k)))) return; // abschnittsweise null
        roots(t => { const v = e[key](t); return Math.abs(v) <= eps ? 0 : v; }, e.h).forEach(t => out.push(e.x0 + t));
        const nx = els[i + 1];
        if (nx) { const a = s(e[key](e.h)), b = s(nx[key](0)); if (a * b < 0 || (a === 0 && b === 0)) out.push(nx.x0); }
      });
      return out.filter(x => x > L * 1e-4 && x < L * (1 - 1e-4)).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > L * 1e-3);
    };

    /* Unabhängige Kontrollen am fertigen Ergebnis */
    const checks = () => {
      let V = 0, Mo = 0, Hs = 0, sv = 1e-9, sm = 1e-9, sh = 1e-9;
      const addV = (f, x) => { V += f; Mo += f * x; sv += Math.abs(f); sm += Math.abs(f) * L; };
      loads.forEach(l => {
        if (l.type === 'F') { addV(l.F, l.x); Hs += l.H || 0; sh += Math.abs(l.H || 0); }
        if (l.type === 'M') { Mo += l.M; sm += Math.abs(l.M); }
        if (l.type === 'q') { const c = l.b - l.a; addV(l.q1 * c / 2, l.a + c / 3); addV(l.q2 * c / 2, l.a + 2 * c / 3); }
      });
      reactions.forEach(r => { addV(-r.V, r.x); Mo += r.M; sm += Math.abs(r.M); Hs += r.H; });
      const ws = Math.max(1e-15, Math.abs(extrema.w.max.v), Math.abs(extrema.w.min.v)), ps = ws / L;
      let gapW = 0, gapP = 0, sup = 0, hin = 0, jump = 0;
      els.forEach((e, i) => {
        const nx = els[i + 1]; if (!nx) return;
        gapW = Math.max(gapW, Math.abs(e.w(e.h) - nx.w(0)));
        const atHinge = hinges.some(h => same(h, nx.x0));
        if (!atHinge) gapP = Math.max(gapP, Math.abs(e.phi(e.h) - nx.phi(0)));
        else hin = Math.max(hin, Math.abs(e.M(e.h)), Math.abs(nx.M(0)));
        const f = loads.reduce((t, l) => t + (l.type === 'F' && same(X[nodeAt(l.x)], nx.x0) ? l.F : 0), 0) - reactions.reduce((t, r) => t + (same(r.x, nx.x0) ? r.V : 0), 0);
        jump = Math.max(jump, Math.abs(e.Q(e.h) - nx.Q(0) - f));
      });
      supports.forEach(q => { const a = at(q.x, 'l'), b = at(q.x, 'r'); sup = Math.max(sup, Math.abs(a.w), Math.abs(b.w), q.type === 'einspannung' ? Math.max(Math.abs(a.phi), Math.abs(b.phi)) * L : 0); });
      const row = (name, err, ref, unit) => ({ name, err: Math.abs(err), rel: Math.abs(err) / ref, unit, ok: Math.abs(err) / ref < 1e-6 });
      return [
        row('Summe der Vertikalkräfte = 0', V, sv, 'kN'), row('Summe der Horizontalkräfte = 0', Hs, sh, 'kN'),
        row('Summe der Momente um x = 0', Mo, sm, 'kNm'), row('Querkraftsprung = Einzelkraft', jump, sv, 'kN'),
        row('Verschiebung stetig', gapW, ws, 'm'), row('Biegelinie ohne Knick (außer Gelenk)', gapP, ps, 'rad'),
        row('Auflager halten: w = 0, Einspannung φ = 0', sup, ws, 'm'), row('Moment im Gelenk = 0', hin, sm, 'kNm')
      ];
    };

    return { degree, horizontalFree, reactions, extrema, at, curve, nodes: X, zeros, checks };
  }

  /* Einflusslinie: Wert der Größe, wenn die Last 1 kN an der Stelle p steht.
   * what: {kind:'V'|'MA'|'H', i} Auflager i  oder  {kind:'Q'|'M'|'N', x} Schnitt bei x
   * Für H und N wirkt die Einheitslast horizontal nach rechts, sonst vertikal nach unten.
   * Rückgabe: [[p, η], ...]; bei Q und N mit Sprung 1 am Schnitt */
  function influence(input, what, N = 120) {
    const { L, supports, hinges } = input, axial = what.kind === 'H' || what.kind === 'N', cut = 'QMN'.includes(what.kind);
    const pos = [...Array.from({ length: N + 1 }, (_, i) => L * i / N), ...supports.map(s => s.x), ...hinges, ...(cut ? [what.x] : [])]
      .sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > L * 1e-5);
    if (cut) { const i = pos.reduce((b, v, k) => Math.abs(v - what.x) < Math.abs(pos[b] - what.x) ? k : b, 0); pos[i] = what.x; }
    const unit = p => ({ ...input, loads: [axial ? { type: 'F', x: p, F: 0, H: 1 } : { type: 'F', x: p, F: 1 }] });
    const end = cut && L - what.x < TOL;
    const value = p => {
      const r = solve(unit(p));
      if (what.kind === 'V') return r.reactions[what.i].V;
      if (what.kind === 'H') return r.reactions[what.i].H;
      if (what.kind === 'MA') return r.reactions[what.i].M;
      return r.at(what.x, end ? 'l' : 'r')[what.kind];
    };
    return pos.flatMap(p => {
      const v = value(p);
      if ((what.kind !== 'Q' && what.kind !== 'N') || !same(p, what.x)) return [[p, v]];
      return end ? [[p, v - 1], [p, v]] : [[p, v], [p, v + 1]]; // Last knapp links | knapp rechts vom Schnitt
    });
  }

  const api = { solve, influence };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Statik = api;
})(typeof self !== 'undefined' ? self : this);
