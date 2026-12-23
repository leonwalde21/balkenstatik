/* PDF-Bericht (A4) mit jsPDF. Alle Zeichnungen als Vektorgrafik. Maße in mm */
(function (root) {
  function make({ S, A, model, sec, mat, secName, env, check, fmt, letter, STUFE }) {
    const doc = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (const st of ['normal', 'bold']) { doc.addFileToVFS(`dv-${st}.ttf`, root.PDF_FONTS[st]); doc.addFont(`dv-${st}.ttf`, 'dv', st); }
    const LM = 18, TW = 174, BOT = 278, BLUE = [31, 95, 191], RED = [200, 60, 0], GREY = [95, 100, 108], LINE = [205, 208, 213];
    let y = 20;
    const font = (sz = 9, b) => { doc.setFont('dv', b ? 'bold' : 'normal'); doc.setFontSize(sz); };
    const col = (c = [20, 21, 23]) => doc.setTextColor(...c), pen = (c, w = .3, dash = []) => { doc.setDrawColor(...c); doc.setLineWidth(w); doc.setLineDashPattern(dash, 0); };
    const need = h => { if (y + h > BOT) { doc.addPage(); y = 20; } };
    const head = (t, keep = 24) => { need(keep); y += 5; font(13, true); col(); doc.text(t, LM, y); y += 6; };
    const sub = (t, keep = 20) => { need(keep); y += 2; font(10, true); col(); doc.text(t, LM, y); y += 5; };
    const para = (t, c, sz = 9) => { font(sz); col(c); doc.splitTextToSize(t, TW).forEach(l => { need(5); font(sz); col(c); doc.text(l, LM, y); y += sz * .5; }); y += 1.5; };
    const table = (cols, rows, widths) => { // erste Spalte links, Rest rechts, außer cols[i][0] === '<'
      const sum = widths.reduce((a, b) => a + b), w = widths.map(v => v / sum * TW), left = cols.map((c, i) => !i || c[0] === '<');
      const line = (cells, hd) => {
        font(8, hd); const t = cells.map((c, i) => doc.splitTextToSize(String(c), w[i] - 3)), h = Math.max(...t.map(l => l.length)) * 3.7 + 2.4;
        if (y + h > BOT) { doc.addPage(); y = 20; if (!hd) line(cols.map(c => c.replace(/^</, '')), true); font(8, hd); }
        col(hd ? GREY : undefined); let x = LM;
        t.forEach((l, i) => { l.forEach((s, k) => doc.text(s, left[i] ? x : x + w[i] - 2, y + 3.6 + k * 3.7, { align: left[i] ? 'left' : 'right' })); x += w[i]; });
        y += h; pen(LINE, hd ? .4 : .15); doc.line(LM, y, LM + TW, y);
      };
      need(16); line(cols.map(c => c.replace(/^</, '')), true); rows.forEach(r => line(r)); y += 3;
    };
    const poly = (pts, style, close) => doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], style, close);
    const L = model.L, GX = LM + 14, GW = TW - 28, X = x => GX + x / L * GW;
    const arrow = (x0, y0, x1, y1, c, w = .5) => { const d = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / d, uy = (y1 - y0) / d, bx = x1 - ux * 2.2, by = y1 - uy * 2.2; pen(c, w); doc.line(x0, y0, bx, by); doc.setFillColor(...c); doc.triangle(x1, y1, bx - uy * 1, by + ux * 1, bx + uy * 1, by - ux * 1, 'F'); };
    const label = (t, x, yy, c, b) => { font(8, b); col(c); const h = doc.getTextWidth(t) / 2; doc.text(t, Math.min(LM + TW - h, Math.max(LM + h, x)), yy, { align: 'center' }); };

    /* Skizze eines Systems mit den Lasten eines Lastfalls */
    const sketch = (loads, title) => {
      if (!loads.length) y -= 14; need(62); if (title) { font(9, true); col(); doc.text(title, LM, y + 2); }
      const Y = y + 24, qs = loads.filter(l => l.type === 'q'), qm = Math.max(1e-9, ...qs.flatMap(l => [Math.abs(l.q1), Math.abs(l.q2)])), used = [];
      const lb = (x, t) => { font(8); const h = doc.getTextWidth(t) / 2 + 1, c = Math.min(LM + TW - h, Math.max(LM + h, x)); let r = 0; while (used.some(u => u.r === r && c + h > u.a && c - h < u.b)) r++; used.push({ r, a: c - h, b: c + h }); label(t, c, Y - 13.5 - r * 3.8); };
      qs.forEach(l => {
        const h = q => Math.abs(q) / qm * 9, a = X(l.a), b = X(l.b), top = Y - 1.5, up = l.q1 + l.q2 < 0; pen(RED, .3);
        poly([[a, top], [a, top - h(l.q1)], [b, top - h(l.q2)], [b, top]], 'S', true); const n = Math.max(2, Math.round((b - a) / 8));
        for (let i = 0; i <= n; i++) { const H = h(l.q1 + (l.q2 - l.q1) * i / n), x = a + (b - a) * i / n; if (H > 3) up ? arrow(x, top, x, top - H, RED, .25) : arrow(x, top - H, x, top, RED, .25); }
        lb((a + b) / 2, l.q1 === l.q2 ? `${fmt(Math.abs(l.q1))} kN/m` : `${fmt(Math.abs(l.q1))} bis ${fmt(Math.abs(l.q2))} kN/m`);
      });
      loads.filter(l => l.type === 'F').forEach(l => { const f = Math.hypot(l.F, l.H || 0); if (!f) return; const x = X(l.x), s = (l.H || 0) / f, c = Math.sqrt(1 - s * s), up = l.F < 0, k = 11.5, far = [x + (up ? s : -s) * k, Y - 1.5 - c * k], near = [x, Y - 1.5]; up ? arrow(...near, ...far, RED, .8) : arrow(...far, ...near, RED, .8); lb(x, `${fmt(f)} kN`); });
      loads.filter(l => l.type === 'M' && l.M).forEach(l => { const x = X(l.x), k = l.M > 0 ? 1 : -1, p = Array.from({ length: 21 }, (_, i) => { const a = Math.PI * (1.15 + i / 20 * .95); return [x + k * Math.cos(a) * 4, Y + Math.sin(a) * 4]; }); pen(RED, .5); poly(p, 'S'); arrow(...p[19], ...[p[20][0] + k * .3, p[20][1] + 1.2], RED, .5); lb(x, `${fmt(Math.abs(l.M))} kNm`); });
      pen([20, 21, 23], 1.1); doc.line(X(0), Y, X(L), Y); pen([20, 21, 23], .4); doc.setFillColor(255, 255, 255);
      model.supports.forEach((s, i) => { const x = X(s.x); if (s.type === 'einspannung') { const d = s.x > L / 2 ? 1 : -1; doc.setLineWidth(.8); doc.line(x, Y - 5, x, Y + 5); doc.setLineWidth(.2); for (let k = -4; k <= 4; k += 2) doc.line(x, Y + k, x + d * 2, Y + k + 1.7); doc.setLineWidth(.4); } else { doc.setFillColor(255, 255, 255); doc.triangle(x, Y + .6, x - 2.4, Y + 4.6, x + 2.4, Y + 4.6, 'FD'); if (s.type === 'los') doc.line(x - 3.2, Y + 5.6, x + 3.2, Y + 5.6); } label(letter(i), x, Y + 10, undefined, true); pen([20, 21, 23], .4); });
      model.hinges.forEach(x => { doc.setFillColor(255, 255, 255); pen([20, 21, 23], .5); doc.circle(X(x), Y, 1.2, 'FD'); });
      const pt = [...new Set([0, ...model.supports.map(s => s.x), ...model.hinges, L].map(v => +v.toFixed(4)))].sort((a, b) => a - b), D = Y + 14; pen(GREY, .2); doc.line(X(0), D, X(L), D);
      pt.forEach((x, i) => { doc.line(X(x), D - 1, X(x), D + 1); if (i) label(fmt(x - pt[i - 1]) + ' m', (X(x) + X(pt[i - 1])) / 2, D + 4, GREY); });
      y = D + 11;
    };
    /* Hüllkurvendiagramm */
    const diagram = (title, hi, lo, f, dir, marks) => {
      need(48); font(9, true); col(); doc.text(title, LM, y + 2);
      const a = Math.max(0, ...hi), b = Math.min(0, ...lo), sp = a - b, H = 28;
      if (sp * f < .005) { font(8); col(GREY); doc.text('überall null', LM, y + 7); y += 12; return; }
      const sc = H / sp, y0 = y + 9 + (dir > 0 ? -b : a) * sc, Yv = v => y0 + dir * v * sc, P = A.pts;
      doc.setFillColor(226, 234, 247); pen(BLUE, .4); poly([...P.map((p, i) => [X(p.x), Yv(hi[i])]), ...P.map((p, i) => [X(p.x), Yv(lo[i])]).reverse()], 'FD', true);
      pen([20, 21, 23], .3); doc.line(X(0), y0, X(L), y0);
      marks.forEach(m => { if (Math.abs(m.v) < sp * .02) return; const dn = (m.v > 0) === (dir > 0); doc.setFillColor(...BLUE); doc.circle(X(m.x), Yv(m.v), .7, 'F'); label(fmt(m.v * f), X(m.x), Yv(m.v) + (dn ? 4 : -1.8), undefined, true); });
      y += H + 18;
    };

    const now = new Date(), date = `${now.getDate()}.${now.getMonth() + 1}.${now.getFullYear()}`;
    font(20, true); col(); doc.splitTextToSize(S.name || 'Balken', TW).forEach(l => { doc.text(l, LM, y); y += 8; });
    para(`Statische Berechnung eines Balkens, erstellt am ${date} mit dem Balkenstatik Rechner`, GREY);
    const bad = A.util > 1; if (A.active.length) { font(11, true); col(bad || A.open ? [180, 30, 40] : [11, 110, 55]); y += 2; doc.text(bad ? `Querschnittsnachweise nicht erfüllt, Ausnutzung ${A.util >= 9.99 ? 'über 900' : fmt(A.util * 100, 0)} %` : A.open ? 'Nachweise unvollständig' : `Querschnittsnachweise erfüllt, Ausnutzung ${fmt(A.util * 100, 0)} %`, LM, y); y += 5; para('Stabilitätsnachweise sind nicht enthalten, siehe Abschnitt 8.', GREY); }

    head('1  System');
    const art = { fest: 'Festlager', los: 'Loslager', einspannung: 'Einspannung' };
    const used = [...new Set(A.loads.map(l => l.lc))].filter(i => A.unit[i]); sketch([]);
    para(`Länge ${fmt(L)} m, ${A.base.degree > 0 ? `${A.base.degree}-fach statisch unbestimmt` : 'statisch bestimmt'}. ${model.supports.map((s, i) => `${letter(i)}: ${art[s.type]} bei x = ${fmt(s.x)} m`).join(', ')}${model.hinges.length ? `. Gelenke bei x = ${model.hinges.map(h => fmt(h) + ' m').join(', ')}` : ''}.`);

    head('2  Material und Querschnitt', 70);
    const info = [['Material', S.mat], ['Elastizitätsmodul E', fmt(mat.E, 0) + ' N/mm²']];
    if (mat.fy) info.push(['Streckgrenze fy, γM0', `${mat.fy} N/mm², ${fmt(mat.gM)}`]); if (mat.fm) info.push(['fm,k / fv,k, γM', `${fmt(mat.fm)} / ${fmt(mat.fv)} N/mm², ${fmt(mat.gM)}`], ['Nutzungsklasse', S.opt.nkl]); if (mat.fck) info.push(['fck / fctm, γC', `${mat.fck} / ${fmt(mat.fctm)} N/mm², 1,5`]); if (mat.f) info.push(['Festigkeit, γM', `${fmt(mat.f)} N/mm², ${fmt(mat.gM)}`]);
    info.push(['Querschnitt', secName]);
    if (sec) info.push(['Fläche A', fmt(sec.A / 100) + ' cm²'], ['Schwerpunkt', `${fmt(sec.ys, 1)} mm von links, ${fmt(sec.zs, 1)} mm von oben`], ['Iy / Iz / Iyz', `${fmt(sec.Iy / 1e4, 1)} / ${fmt(sec.Iz / 1e4, 1)} / ${fmt(sec.Iyz / 1e4, 1)} cm⁴`], ['Hauptwerte I₁ / I₂', `${fmt(sec.I1 / 1e4, 1)} / ${fmt(sec.I2 / 1e4, 1)} cm⁴, Drehung ${fmt(sec.alpha * 180 / Math.PI, 1)}°`], ['Wel oben / unten', `${fmt(sec.Wo / 1e3, 1)} / ${fmt(sec.Wu / 1e3, 1)} cm³`], ['Wpl', fmt(sec.Wpl / 1e3, 1) + ' cm³']);
    info.push(['Biegesteifigkeit EI', fmt(model.EI, 0) + ' kNm²']);
    const y1 = y; info.forEach(([a, b]) => { font(8.5); col(GREY); doc.text(a, LM, y + 3); col(); doc.text(doc.splitTextToSize(b, 66)[0], LM + 42, y + 3); y += 5; });
    if (sec) { const k = Math.min(46 / sec.b, 50 / sec.h), cx = LM + 146 - (sec.yl + sec.yr) / 2 * k, cz = y1 + 27 - (sec.zt + sec.zb) / 2 * k, m = p => p.map(([a, b]) => [cx + a * k, cz + b * k]); doc.setFillColor(222, 225, 229); pen([20, 21, 23], .3); poly(m(sec.geo.outer), 'FD', true); doc.setFillColor(255, 255, 255); sec.geo.holes.forEach(h => poly(m(h), 'FD', true)); doc.setFillColor(...BLUE); doc.circle(cx, cz, .8, 'F'); pen(GREY, .15, [2, 1]); doc.line(cx + sec.yl * k - 4, cz, cx + sec.yr * k + 4, cz); doc.line(cx, cz + sec.zt * k - 3, cx, cz + sec.zb * k + 3); doc.setLineDashPattern([], 0); y = Math.max(y, y1 + 58); }

    head('3  Lastannahmen');
    const CAT = root.Eurocode.CATS;
    if (used.length) { table(['Lastfall', '<Einwirkung', 'ψ0', 'ψ1', 'ψ2'], used.map(i => { const c = A.cases[i], p = CAT[c.cat].psi; return [c.name, CAT[c.cat].name, ...(p ? p.map(v => fmt(v)) : ['–', '–', '–'])]; }), [50, 70, 15, 15, 15]); used.forEach(i => sketch(A.loads.filter(l => l.lc === i), A.cases[i].name)); } else para('Keine aktiven Lasten.');
    if (A.combos.GZT.length) para(`Kombinationen nach EN 1990: ${A.combos.GZT.length} für die Tragfähigkeit (Gl. 6.10, γG = 1,35 oder 1,0, γQ = 1,5), ${A.combos.char.length} charakteristische, ${A.combos.freq.length} häufige und ${A.combos.quasi.length} quasi-ständige.`);

    head('4  Auflagerreaktionen');
    if (used.length) {
      const clamp = model.supports.some(s => s.type === 'einspannung'), hz = used.some(i => A.unit[i].reactions.some(r => Math.abs(r.H) > .005)), rows = [];
      model.supports.forEach((s, r) => { const one = (k, n, u) => rows.push([`${letter(r)} ${n} (${u})`, ...used.map(i => fmt(A.unit[i].reactions[r][k])), fmt(env.GZT.R[r][k].max), fmt(env.GZT.R[r][k].min)]); one('V', 'vertikal', 'kN'); if (hz && s.type !== 'los') one('H', 'horizontal', 'kN'); if (clamp && s.type === 'einspannung') one('M', 'Moment', 'kNm'); });
      table(['Auflager', ...used.map(i => A.cases[i].name), 'GZT max', 'GZT min'], rows, [38, ...used.map(() => 100 / used.length), 22, 22]); para('Lastfälle charakteristisch. Positiv: nach oben, nach rechts, im Uhrzeigersinn.', GREY, 8);
      head('5  Schnittgrößen, Hüllkurven der Tragfähigkeit', 60);
      const e = env.GZT; if (Math.max(e.N.max.v, -e.N.min.v) > 1e-6) diagram('Normalkraft N (kN), Zug positiv', e.N.hi, e.N.lo, 1, -1, [e.N.max, e.N.min]);
      diagram('Querkraft Q (kN)', e.Q.hi, e.Q.lo, 1, -1, [e.Q.max, e.Q.min]); diagram('Moment M (kNm), Zugseite unten positiv', e.M.hi, e.M.lo, 1, 1, [e.M.max, e.M.min]);
      para(`Größtes Moment ${fmt(e.M.max.v)} kNm bei x = ${fmt(e.M.max.x)} m aus ${A.combos.GZT[e.M.max.c].name}. Kleinstes Moment ${fmt(e.M.min.v)} kNm bei x = ${fmt(e.M.min.x)} m aus ${A.combos.GZT[e.M.min.c].name}.`);
      head('6  Verformungen, charakteristische Hüllkurve', 60); const c = env.char; diagram('Durchbiegung w (mm), nach unten positiv', c.w.hi, c.w.lo, 1000, 1, [c.w.max, c.w.min]);
      head('7  Nachweise'); const row = q => [q.name + (q.info ? ' (Info)' : ''), [q.text, q.combo ? `${q.combo.name}, x = ${fmt(q.x)} m` : '', `${q.note}.`].filter(Boolean).join('\n'), `${STUFE[q.stufe]}${q.ref ? `, ${q.ref}` : ''}`, q.stufe === 'offen' ? 'offen' : q.util >= 9.99 ? 'nicht möglich' : fmt(q.util * 100, 0) + ' %'];
      sub('Tragfähigkeit (GZT)'); table(['Nachweis', '<Berechnung', '<Umfang', 'Ausnutzung'], A.uls.map(row), [38, 76, 36, 24]); sub('Gebrauchstauglichkeit (GZG)'); table(['Nachweis', '<Berechnung', '<Umfang', 'Ausnutzung'], A.sls.map(row), [38, 76, 36, 24]);
    } else para('Keine aktiven Lasten.');

    head('8  Nicht enthaltene Nachweise'); root.Eurocode.NICHT.forEach(t => para('•  ' + t));
    head('9  Kontrolle der Rechnung', 75); table(['Kontrolle (alle aktiven Lasten)', 'relativer Fehler', 'Ergebnis'], check.map(c => [c.name, c.rel < 1e-15 ? '0' : c.rel.toExponential(1).replace('.', ','), c.ok ? 'stimmt' : 'Fehler']), [90, 40, 40]);
    head('10  Formeln und Annahmen');
    ['Biegelinie: EI · w″ = −M, Querkraft Q = M′, Streckenlast q = −Q′', 'Lösung mit dem Weggrößenverfahren, K · u = F, je Abschnitt mit exakt integrierten Zustandslinien', 'Normalspannung: σ = N / A + M · z / Iy', 'Schubspannung: τ = Q · S(z) / (Iy · b(z)), Vergleichsspannung: σv = √(σ² + 3 τ²)', 'Hauptträgheitsmomente: I₁,₂ = (Iy + Iz) / 2 ± √(((Iy − Iz) / 2)² + Iyz²)',
      'GZT: Σ γG · G + 1,5 · Q₁ + Σ 1,5 · ψ0 · Qᵢ', 'Lineare Theorie, kleine Verformungen, ebene Querschnitte, EI konstant, ohne Schubverformung', 'Der Balken ist seitlich gehalten. Beiwerte nach den empfohlenen Werten der Eurocodes, der nationale Anhang kann abweichen', S.opt.self ? 'Das Eigengewicht ist berücksichtigt' : 'Das Eigengewicht ist nicht automatisch berücksichtigt'].forEach(t => para('•  ' + t.replace('Qᵢ', 'Q')));
    para('Dieser Bericht ersetzt keine Prüfung durch eine befugte Fachperson.', GREY);
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); font(8); col(GREY); doc.text((S.name || 'Balken').slice(0, 60), LM, 289); doc.text(`Seite ${i} von ${n}`, LM + TW, 289, { align: 'right' }); }
    return doc.output('blob');
  }
  root.Bericht = { make };
})(self);
