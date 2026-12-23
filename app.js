/* Oberfläche: Zustand, Eingabe, Zeichnung. Gerechnet wird in solver.js, section.js, eurocode.js */
{
const $ = id => document.getElementById(id), KEY = 'balkenstatik-v2', KEY1 = 'balkenstatik-v1';
const { PROFILES, SHAPES } = Querschnitt, { CATS, MATERIALS } = Eurocode;
const num = s => { const t = String(s ?? '').trim().replace(/\s/g, '').replace(',', '.').replace('−', '-'); return t === '' ? NaN : Number(t); };
const fmt = (v, d = 2) => !Number.isFinite(v) ? '–' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('de-AT', { maximumFractionDigits: d }).replace('-', '−');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const copy = o => JSON.parse(JSON.stringify(o)), letter = i => String.fromCharCode(65 + i), str = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));

/* ---------- Zustand ---------- */
const sup = (x, t) => ({ x: String(x), t }), FF = (x, v, c = 0, ang = 0) => ({ t: 'F', x: String(x), v: String(v), d: 1, ang: String(ang), c }), QQ = (a, b, v, w = v, c = 0) => ({ t: 'q', a: String(a), b: String(b), v: String(v), w: String(w), d: 1, c }), MM = (x, v, c = 0) => ({ t: 'M', x: String(x), v: String(v), d: 1, c });
const CS = (name, cat) => ({ name, cat, on: true }), STD = [CS('Ständig', 'G'), CS('Nutzlast', 'A')];
const PRE = {
  'Einfeldträger mit Kragarm': { L: '8', sup: [sup(0, 'fest'), sup(6, 'los')], hin: [], load: [QQ(0, 6, 10), FF(8, 12, 1)], cases: STD },
  'Einfeldträger': { L: '6', sup: [sup(0, 'fest'), sup(6, 'los')], hin: [], load: [QQ(0, 6, 4), QQ(0, 6, 6, 6, 1)], cases: STD },
  'Kragarm': { L: '3', sup: [sup(0, 'einspannung')], hin: [], load: [FF(3, 10, 1)], cases: STD },
  'Zweifeldträger, feldweise belastet': { L: '10', sup: [sup(0, 'fest'), sup(5, 'los'), sup(10, 'los')], hin: [], load: [QQ(0, 10, 5), QQ(0, 5, 8, 8, 1), QQ(5, 10, 8, 8, 2)], cases: [CS('Ständig', 'G'), CS('Nutzlast Feld 1', 'A'), CS('Nutzlast Feld 2', 'A')] },
  'Gerberträger': { L: '12', sup: [sup(0, 'fest'), sup(5, 'los'), sup(12, 'los')], hin: ['7'], load: [QQ(0, 12, 8), FF(9.5, 15, 1)], cases: STD },
  'Beidseitig eingespannt': { L: '6', sup: [sup(0, 'einspannung'), sup(6, 'einspannung')], hin: [], load: [QQ(0, 6, 0, 15)], cases: STD },
  'Schräge Last mit Normalkraft': { L: '6', sup: [sup(0, 'fest'), sup(6, 'los')], hin: [], load: [QQ(0, 6, 3), FF(4, 20, 1, 30)], cases: STD },
  'Dachsparren mit Schnee und Wind': { L: '5', sup: [sup(0, 'fest'), sup(4.2, 'los')], hin: [], load: [QQ(0, 5, .6), QQ(0, 5, 1.4, 1.4, 1), QQ(0, 5, .5, .5, 2)], cases: [CS('Ständig', 'G'), CS('Schnee', 'S'), CS('Wind', 'W')], mat: 'Holz C24', shape: 'rect', dims: { rect: { b: '100', h: '200' } } }
};
const secBase = () => ({ shape: 'profile', prof: 'IPE 240', dims: Object.fromEntries(Object.entries(SHAPES).filter(([k]) => k !== 'poly').map(([k, s]) => [k, str(s.dims)])), pts: '0 0\n200 0\n200 20\n20 20\n20 200\n0 200' });
const fresh = () => ({ name: 'Mein Balken', mat: 'Stahl S235', E: '210000', f: '235', gM: '1', I: '3892', ...secBase(), opt: { self: false, nkl: '1', d1: '50', lim1: '300', lim2: '250' }, own: [], cmp: [], ...copy(PRE['Einfeldträger mit Kragarm']) });
let S = fresh(), U = { tab: 'erg', view: 'all', cmp: '', auto: true, scale: 2, level: 100, il: { kind: 'M', i: 0, x: '3', P: '10', p: 400 } };
let undo = [], redo = [], lastKey = null, A = null, model = null, sec = null, mat = null, V = null, V2 = null, phase = 1, playing = false, ilPlay = false, IL = null;

function migrate(o) { // Fassung 1: ein Lastfall, Maße in cm
  const m = { Stahl: 'Stahl S235', 'Beton C25/30': 'Beton C25/30', Aluminium: 'Aluminium 6082-T6' }, n = fresh(), mm = v => String(Math.round(num(v) * 1000) / 100);
  Object.assign(n, { L: o.L, sup: o.sup, hin: o.hin, mat: m[o.mat] || (MATERIALS[o.mat] ? o.mat : 'Stahl S235'), E: o.E, I: o.I, cases: [CS('Ständig', 'G')], load: o.load.map(l => ({ ...l, c: 0, ang: '0' })) });
  if (PROFILES[o.sec]) n.prof = o.sec; else if (o.sec === 'Rechteck') { n.shape = 'rect'; n.dims.rect = { b: mm(o.b), h: mm(o.h) }; } else n.shape = 'I0';
  return n;
}
function adopt(o) { // gespeicherten oder geladenen Stand prüfen und ergänzen
  if (!o || !Array.isArray(o.sup) || !Array.isArray(o.hin) || !Array.isArray(o.load)) return null;
  if (!Array.isArray(o.cases)) return migrate(o);
  const b = fresh(), n = { ...b, ...copy(o), opt: { ...b.opt, ...o.opt }, dims: { ...b.dims, ...o.dims } };
  if (!n.cases.length) n.cases = copy(STD);
  n.cases.forEach(c => { if (!CATS[c.cat]) c.cat = 'A'; c.name = String(c.name); c.on = !!c.on; });
  n.load = n.load.filter(l => 'FqM'.includes(l.t)); n.load.forEach(l => { if (!n.cases[l.c]) l.c = 0; l.d = l.d < 0 ? -1 : 1; });
  if (!MATERIALS[n.mat]) n.mat = b.mat; if (!PROFILES[n.prof]) n.prof = b.prof; if (!SHAPES[n.shape] && !['profile', 'I0'].includes(n.shape)) n.shape = 'profile';
  if (!Array.isArray(n.own)) n.own = []; if (!Array.isArray(n.cmp)) n.cmp = [];
  return n;
}
function remember(key) { if (key && key === lastKey) return; lastKey = key; undo.push(copy(S)); if (undo.length > 80) undo.shift(); redo = []; }
const travel = (from, to) => { if (!from.length) return; to.push(copy(S)); S = from.pop(); lastKey = null; panel(); update(); };
$('undo').onclick = () => travel(undo, redo); $('redo').onclick = () => travel(redo, undo);
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); } if (k === 'y') { e.preventDefault(); travel(redo, undo); } });

/* ---------- Rechnung ---------- */
function makeSec(d) {
  if (d.shape === 'I0') return null;
  if (d.shape === 'profile') return Querschnitt.profile(d.prof);
  if (d.shape === 'poly') return Querschnitt.section('poly', { pts: d.pts.trim().split(/\n+/).map(l => l.trim().split(/[\s;]+/).map(num)).map(p => p.length === 2 ? p : [NaN, NaN]) });
  return Querschnitt.section(d.shape, Object.fromEntries(Object.entries(d.dims[d.shape]).map(([k, v]) => [k, num(v)])));
}
const secName = d => d.shape === 'profile' ? d.prof : d.shape === 'I0' ? 'Eigenes I' : d.shape === 'poly' ? 'Eigenes Polygon' : `${SHAPES[d.shape].name} ${Object.values(d.dims[d.shape]).slice(0, 3).join('/')}`;
const theMat = () => S.mat === 'Eigener Wert' ? { ...MATERIALS[S.mat], E: num(S.E), f: num(S.f), gM: num(S.gM) } : MATERIALS[S.mat];
const theOpt = () => ({ self: S.opt.self, nkl: +S.opt.nkl, d1: num(S.opt.d1) || 50, lim1: num(S.opt.lim1) || 300, lim2: num(S.opt.lim2) || 250 });
const theModel = (m, s) => ({
  L: num(S.L), EI: m.E * (s ? s.Iy / 1e9 : num(S.I) * 1e-5), supports: S.sup.map(q => ({ x: num(q.x), type: q.t })), hinges: S.hin.map(num),
  loads: S.load.map(l => { const v = num(l.v), a = (num(l.ang) || 0) * Math.PI / 180; return l.t === 'q' ? { type: 'q', a: num(l.a), b: num(l.b), q1: v * l.d, q2: num(l.w) * l.d, lc: l.c } : l.t === 'F' ? { type: 'F', x: num(l.x), F: v * l.d * Math.cos(a), H: Math.abs(a) < 1e-9 ? 0 : v * Math.sin(a), lc: l.c } : { type: 'M', x: num(l.x), M: v * l.d, lc: l.c }; })
});
const runWith = (d, n) => { const s = makeSec(d), m = theMat(); return { s, a: Eurocode.analyse({ model: theModel(m, s), cases: S.cases, mat: m, sec: s, opt: { ...theOpt(), n } }) }; };

function views() { // auswählbare Lastsituationen
  const o = [['', [['all', 'Alle aktiven Lasten, Faktor 1']]]];
  if (!A) return o;
  o.push(['Einzelne Lastfälle', A.cases.map((c, i) => [`c:${i}`, c.name]).filter((_, i) => A.unit[i])]);
  o.push(['Hüllkurven', [['e:GZT', 'Hüllkurve Tragfähigkeit (GZT)'], ['e:char', 'Hüllkurve Gebrauch, charakteristisch']]]);
  if (S.own.length) o.push(['Eigene Kombinationen', S.own.map((c, i) => [`u:${i}`, c.name])]);
  const lim = (k, n) => { const c = A.combos[k]; if (c.length <= n) return c.map((_, i) => i); return [...new Set(governing(k).map(g => g.c))]; };
  o.push(['Kombinationen GZT', lim('GZT', 20).map(i => [`k:GZT:${i}`, A.combos.GZT[i].name])], ['Kombinationen GZG, charakteristisch', lim('char', 12).map(i => [`k:char:${i}`, A.combos.char[i].name])], ['Kombinationen GZG, quasi-ständig', lim('quasi', 8).map(i => [`k:quasi:${i}`, A.combos.quasi[i].name])]);
  return o.filter(g => g[1].length);
}
const envs = {}; const env = k => envs[k] ??= A.envelope(A.combos[k]);
function governing(k) { // maßgebende Kombinationen
  if (!A.combos[k].length) return [];
  const e = env(k), Q = Math.abs(e.Q.max.v) > Math.abs(e.Q.min.v) ? e.Q.max : e.Q.min, w = Math.abs(e.w.max.v) > Math.abs(e.w.min.v) ? e.w.max : e.w.min;
  return [['größtes M', e.M.max.c], ['kleinstes M', e.M.min.c], ['größte Querkraft', Q.c], ['größte Verformung', w.c], ...e.R.flatMap((r, i) => [[`größtes ${letter(i)}`, r.V.cmax], [`kleinstes ${letter(i)}`, r.V.cmin]])].map(([why, c]) => ({ why, c }));
}
function resolve(id) {
  if (!A || !id) return null;
  const lv = U.level / 100, [t, a, b] = id.split(':'), n = A.cases.length;
  if (t === 'e' && A.combos[a]?.length) return { id, env: env(a), lv, name: a === 'GZT' ? 'Hüllkurve GZT' : 'Hüllkurve charakteristisch', f: A.cases.map((_, i) => A.unit[i] ? 1 : 0) };
  let f, name;
  if (t === 'c' && A.unit[a]) { f = A.cases.map((_, i) => +(i === +a)); name = A.cases[a].name; }
  else if (t === 'k' && A.combos[a]?.[b]) ({ f, name } = A.combos[a][b]);
  else if (t === 'u' && S.own[a]) { const c = S.own[a]; name = c.name; f = A.cases.map((k, i) => !k.on ? 0 : num(k.auto ? c.g : c.f[i]) || 0); }
  else { id = 'all'; name = 'Alle aktiven Lasten'; f = A.cases.map(c => c.on ? 1 : 0); }
  const g = f.map(v => v * lv); while (g.length < n) g.push(0);
  return { id, name, f: g, r: A.solve(g), lv };
}
function update() {
  for (const k in envs) delete envs[k];
  let msg = '';
  try { mat = theMat(); sec = makeSec(S); if (!(mat.E > 0)) throw Error('E muss größer als 0 sein.'); model = theModel(mat, sec); A = Eurocode.analyse({ model, cases: S.cases, mat, sec, opt: theOpt() }); }
  catch (e) { A = null; msg = e.message; try { model ||= theModel(MATERIALS['Stahl S235'], null); model = { ...theModel({ E: 1 }, null) }; } catch {} }
  IL = null;
  $('err').textContent = msg; $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  show();
  save();
}
function show() { // Ansicht neu auswerten und alles zeichnen
  V = resolve(U.view); V2 = U.cmp ? resolve(U.cmp) : null; if (V) U.view = V.id;
  const list = views(), og = (l, v) => l.map(([g, o]) => g ? `<optgroup label="${esc(g)}">${opts(o, v)}</optgroup>` : opts(o, v)).join('');
  $('view').innerHTML = og(list, U.view); if ($('cmpview')) $('cmpview').innerHTML = '<option value="">Kein Vergleich</option>' + og(list, U.cmp);
  document.querySelectorAll('#panel input[data-p]').forEach(e => { if (e.inputMode === 'decimal') e.setAttribute('aria-invalid', !Number.isFinite(num(e.value))); });
  draw(); read(); outputs();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({ S, U })); } catch {} }

/* ---------- Eingabe ---------- */
const opts = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('');
const inp = (p, label, v, cls = '') => `<label class="f ${cls}">${label}<input id="i-${p}" data-p="${p}" inputmode="decimal" value="${esc(v)}"></label>`;
const text = (p, label, v, cls = 'wide') => `<label class="f ${cls}">${label}<input id="i-${p}" data-p="${p}" value="${esc(v)}" maxlength="60"></label>`;
const sel = (p, label, v, list, cls = '') => `<label class="f ${cls}">${label}<select id="i-${p}" data-p="${p}">${opts(list, v)}</select></label>`;
const chk = (p, label, v) => `<label class="c"><input type="checkbox" id="i-${p}" data-p="${p}"${v ? ' checked' : ''}><span>${label}</span></label>`;
const item = (kind, i, name, body) => `<div class="item"><div class="row">${body}</div><button class="del" data-del="${kind}.${i}" aria-label="${name} entfernen">×</button></div>`;
const btn = (a, t, x = '') => `<button data-act="${a}" ${x}>${t}</button>`;
const TABS = [['sys', 'System'], ['last', 'Lasten'], ['qs', 'Querschnitt'], ['erg', 'Ergebnisse'], ['nw', 'Nachweise'], ['il', 'Einfluss'], ['ber', 'Bericht']];
const DIM = { b: 'Breite b', h: 'Höhe h', D: 'Durchmesser D', t: 'Dicke t', tw: 'Steg tw', tf: 'Flansch tf', r: 'Radius r', bo: 'oben b', to: 'oben t', bu: 'unten b', tu: 'unten t' };
const DIR = [[1, '↓ ab'], [-1, '↑ auf']], ROT = [[1, '↻ UZS'], [-1, '↺ GUZ']];

const PANEL = {
  sys: () => `<h2>Balken</h2><div class="row">${text('name', 'Projektname', S.name)}${inp('L', 'Länge (m)', S.L)}</div>
<h2>Auflager und Gelenke</h2>${S.sup.map((s, i) => item('sup', i, 'Auflager', sel(`sup.${i}.t`, 'Auflager ' + letter(i), s.t, [['fest', 'Festlager'], ['los', 'Loslager'], ['einspannung', 'Einspannung']], 'wide') + inp(`sup.${i}.x`, 'x (m)', s.x))).join('')}
${S.hin.map((x, i) => item('hin', i, 'Gelenk', inp(`hin.${i}`, `Gelenk ${i + 1}, x (m)`, x))).join('')}<div class="bar">${btn('sup', '+ Auflager')}${btn('hin', '+ Gelenk')}</div><p id="degree" class="mut" style="margin:14px 0 0"></p>`,

  last: () => `<h2>Lastfälle</h2>${S.cases.map((c, i) => `<div class="item"><div class="row">${text(`cases.${i}.name`, 'Name', c.name)}${sel(`cases.${i}.cat`, 'Einwirkung', c.cat, Object.entries(CATS).map(([k, v]) => [k, v.name]), 'wide')}${chk(`cases.${i}.on`, 'aktiv', c.on)}</div><button class="del" data-del="cases.${i}" aria-label="Lastfall entfernen"${S.cases.length < 2 ? ' disabled' : ''}>×</button></div>`).join('')}
<div class="bar">${btn('case', '+ Lastfall')}${btn('dup', 'Letzten Lastfall kopieren')}</div>${chk('opt.self', 'Eigengewicht automatisch als ständige Last', S.opt.self)}
<h2>Lasten</h2>${S.load.map((l, i) => { const p = `load.${i}.`, cs = sel(p + 'c', 'Lastfall', l.c, S.cases.map((c, k) => [k, c.name]), 'wide'); return item('load', i, 'Last',
    l.t === 'q' ? inp(p + 'v', 'q Anfang (kN/m)', l.v) + inp(p + 'w', 'q Ende (kN/m)', l.w) + sel(p + 'd', 'Richtung', l.d, DIR) + inp(p + 'a', 'von x (m)', l.a) + inp(p + 'b', 'bis x (m)', l.b) + cs
      : l.t === 'F' ? inp(p + 'v', 'F (kN)', l.v) + sel(p + 'd', 'Richtung', l.d, DIR) + inp(p + 'x', 'x (m)', l.x) + inp(p + 'ang', 'Neigung (°)', l.ang) + cs
        : inp(p + 'v', 'M (kNm)', l.v) + sel(p + 'd', 'Richtung', l.d, ROT) + inp(p + 'x', 'x (m)', l.x) + cs); }).join('')}
<div class="bar">${btn('F', '+ Einzellast')}${btn('q', '+ Streckenlast')}${btn('M', '+ Moment')}</div><p class="mut" style="margin-top:8px">Einzellasten und Momente kannst du in der Skizze verschieben. Neigung: 0° ist senkrecht, positive Winkel drücken nach rechts.</p>
<h2>Eigene Kombinationen</h2>${S.own.map((o, i) => item('own', i, 'Kombination', text(`own.${i}.name`, 'Name', o.name) + S.cases.map((c, k) => inp(`own.${i}.f.${k}`, 'Faktor ' + esc(c.name), o.f[k] ?? '0')).join('') + (S.opt.self ? inp(`own.${i}.g`, 'Faktor Eigengewicht', o.g) : ''))).join('')}
${btn('own', '+ Kombination')}<p class="mut" id="combocount" style="margin-top:8px"></p>`,

  qs: () => `<h2>Material und Form</h2><div class="row">${sel('mat', 'Material', S.mat, Object.keys(MATERIALS).map(k => [k, k]), 'wide')}${S.mat === 'Eigener Wert' ? inp('E', 'E (N/mm²)', S.E) + inp('f', 'Festigkeit f (N/mm²)', S.f) + inp('gM', 'γM', S.gM) : ''}</div>
<div class="row">${sel('shape', 'Form', S.shape, [['profile', 'Walzprofil'], ...Object.entries(SHAPES).map(([k, s]) => [k, s.name]), ['I0', 'Nur I eingeben']], 'wide')}${S.shape === 'profile' ? sel('prof', 'Profil', S.prof, Object.keys(PROFILES).map(k => [k, k]), 'wide') : S.shape === 'I0' ? inp('I', 'I (cm⁴)', S.I) : ''}</div>
${S.shape === 'poly' ? `<label class="f">Eckpunkte in mm, je Zeile: y z (z nach unten)<textarea id="i-pts" data-p="pts" rows="6">${esc(S.pts)}</textarea></label>` : S.dims[S.shape] ? `<div class="row">${Object.keys(S.dims[S.shape]).map(k => inp(`dims.${S.shape}.${k}`, `${DIM[k]} (mm)`, S.dims[S.shape][k])).join('')}</div>` : ''}
<h2>Spannungen an der Stelle x</h2><div id="secdraw"></div><h2>Querschnittswerte</h2><dl id="secvals" class="g"></dl>
<h2>Querschnitte vergleichen</h2><div class="bar" style="margin-bottom:8px">${btn('addcmp', 'Aktuellen Querschnitt merken')}${S.shape === 'profile' && MATERIALS[S.mat].art === 'stahl' ? btn('find', 'Leichtestes Profil suchen') : ''}</div><div id="cmptab" class="scroll"></div>`,

  erg: () => `<h2>Darstellung</h2><label class="f">Vergleichen mit<select id="cmpview"></select></label>
<div class="bar" style="margin-top:10px">${btn('play', '▶ Verformung animieren', 'id="play"')}${btn('auto', 'Automatisch', 'id="auto"')}${btn('one', 'Maßstab 1:1', 'id="one"')}</div>
<label class="f" style="margin-top:8px">Verformung <span id="scaletext"></span><input type="range" id="scale" min="0" max="4" step="0.01" value="${U.scale}"></label>
<label class="f">Laststufe <span id="leveltext"></span><input type="range" id="level" min="0" max="200" step="5" value="${U.level}"></label>
<h2 id="sumhead">Ergebnisse</h2><dl id="sum" class="g big"></dl><h2>Nullstellen</h2><p id="zeros"></p><h2>Lastsituationen gegenüberstellen</h2><p class="mut">Zeile antippen, um sie anzuzeigen. Werte mit Laststufe 100 %.</p><div id="cases" class="scroll"></div>`,

  nw: () => `<div id="verdict"></div><div id="checks"></div><h2>Vorgaben</h2><div class="row">${mat?.art === 'holz' ? sel('opt.nkl', 'Nutzungsklasse', S.opt.nkl, [[1, '1, innen trocken'], [2, '2, überdacht'], [3, '3, bewittert']], 'wide') : ''}${mat?.art === 'beton' ? inp('opt.d1', 'Achsabstand d1 (mm)', S.opt.d1) : inp('opt.lim1', 'Durchbiegung L / …', S.opt.lim1)}${['holz', 'beton'].includes(mat?.art) ? inp('opt.lim2', 'Endwert L / …', S.opt.lim2) : ''}</div>
<h2>Nicht enthalten</h2><p class="mut">Diese Nachweise musst du gesondert führen:</p><ul class="mut">${Eurocode.NICHT.map(t => `<li>${t}</li>`).join('')}</ul><p class="mut" style="margin-top:10px">Beiwerte nach den empfohlenen Werten der Eurocodes. Der nationale Anhang kann abweichen.</p>`,

  il: () => `<h2>Einflusslinie</h2><div class="row"><label class="f wide">Größe<select id="ilkind">${opts([['V', 'Auflagerkraft vertikal'], ['MA', 'Einspannmoment'], ['H', 'Auflagerkraft horizontal'], ['Q', 'Querkraft'], ['M', 'Biegemoment'], ['N', 'Normalkraft']], U.il.kind)}</select></label><span id="ilwhere"></span><label class="f">Last P (kN)<input id="ilP" inputmode="decimal" value="${esc(U.il.P)}"></label></div>
<label class="f">Laststellung <span id="iltext"></span><input type="range" id="ilpos" min="0" max="1000" value="${U.il.p}"></label><div class="bar" style="margin:8px 0">${btn('drive', '▶ Last fahren lassen', 'id="drive"')}</div><dl id="ilout" class="g big"></dl><p class="mut" id="ilnote" style="margin-top:12px"></p>`,

  ber: () => `<h2>PDF-Bericht</h2><p>Mit Systemskizze, Lastannahmen, Schnittgrößen, Nachweisen, Kontrollen und Formeln.</p><div class="bar">${btn('pdf', 'PDF erstellen', 'id="pdf"')}</div><p id="pdfmsg" class="mut" role="status" style="margin-top:8px"></p>
<h2>Projekt sichern</h2><div class="bar">${btn('export', 'Als Datei speichern')}${btn('import', 'Datei öffnen')}${btn('reset', 'Neues Projekt')}</div><input type="file" id="file" accept=".json,application/json" hidden>
<h2>Kontrolle der Rechnung</h2><p class="mut">Geprüft am fertigen Ergebnis der gewählten Lastsituation.</p><div id="control"></div><h2>Annahmen</h2><ul class="mut"><li>Lineare Theorie, kleine Verformungen, Querschnitte bleiben eben</li><li>EI ist über die Länge konstant, keine Schubverformung</li><li>Moment positiv bei Zug an der Unterseite, Durchbiegung positiv nach unten, Normalkraft positiv als Zug</li><li>Der Balken ist seitlich gehalten</li></ul>`
};
function panel() {
  $('main').dataset.tab = U.tab;
  $('tabs').innerHTML = TABS.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === U.tab}">${n}</button>`).join('');
  $('panel').innerHTML = PANEL[U.tab]();
  if (U.tab === 'il') where();
  if (U.tab === 'ber') loadPdf().catch(() => {});
}
const put = (path, v) => { const k = path.split('.'), last = k.pop(); let o = S; k.forEach(p => { o = o[p]; }); o[last] = v; };
$('tabs').addEventListener('click', e => { const t = e.target.dataset.tab; if (!t) return; stop(); U.tab = t; panel(); show(); save(); document.querySelector('#tabs [aria-selected=true]').scrollIntoView({ block: 'nearest', inline: 'center' }); });
$('panel').addEventListener('input', e => {
  const t = e.target, p = t.dataset.p;
  if (!p) return uiInput(t);
  remember(t.tagName === 'INPUT' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' ? p : null);
  put(p, t.type === 'checkbox' ? t.checked : /^load\.\d+\.(d|c)$/.test(p) ? +t.value : t.value);
  if (['mat', 'shape', 'opt.self'].includes(p)) { mat = theMat(); panel(); $('i-' + p)?.focus(); }
  update();
});
function uiInput(t) {
  if (t.id === 'cmpview') U.cmp = t.value;
  else if (t.id === 'scale') { U.auto = false; U.scale = +t.value; }
  else if (t.id === 'level') U.level = +t.value;
  else if (t.id === 'ilkind') { U.il.kind = t.value; U.il.i = 0; IL = null; where(); }
  else if (t.id === 'ili') { U.il.i = +t.value; IL = null; }
  else if (t.id === 'ilx') { U.il.x = t.value; IL = null; }
  else if (t.id === 'ilP') U.il.P = t.value;
  else if (t.id === 'ilpos') U.il.p = +t.value;
  else return;
  show(); save();
}
function where() {
  const k = U.il.kind;
  $('ilwhere').innerHTML = 'QMN'.includes(k) ? `<label class="f">Schnitt x (m)<input id="ilx" inputmode="decimal" value="${esc(U.il.x)}"></label>` : `<label class="f">Auflager<select id="ili">${opts(S.sup.map((_, i) => [i, letter(i)]), U.il.i)}</select></label>`;
}
$('view').onchange = e => { U.view = e.target.value; show(); save(); };
$('preset').innerHTML += opts(Object.keys(PRE).map(k => [k, k]), '');
$('preset').onchange = e => { const p = PRE[e.target.value]; if (!p) return; remember(); const { dims, ...rest } = copy(p); Object.assign(S, rest, { own: [] }); if (dims) Object.assign(S.dims, dims); e.target.value = ''; U.view = 'all'; U.cmp = ''; U.level = 100; panel(); update(); };

$('panel').addEventListener('click', e => {
  const row = e.target.closest('tr[data-view]'); if (row) { U.view = row.dataset.view; show(); save(); return; }
  const b = e.target.closest('button'); if (!b) return;
  const { del, act } = b.dataset, L = num(S.L) > 0 ? num(S.L) : 1, r = v => String(Math.round(v * 100) / 100), last = S.cases.length - 1;
  const edit = f => { remember(); f(); panel(); update(); };
  if (del) return edit(() => {
    const [k, i] = del.split('.'); S[k].splice(+i, 1);
    if (k === 'cases') { S.load = S.load.filter(l => l.c !== +i); S.load.forEach(l => { if (l.c > +i) l.c--; }); S.own.forEach(o => o.f.splice(+i, 1)); U.view = 'all'; U.cmp = ''; }
    if (k === 'own') { U.view = 'all'; U.cmp = ''; }
  });
  const freeName = n => { let k = 2, t = n; while (S.cases.some(c => c.name === t)) t = `${n} ${k++}`; return t; };
  const acts = {
    sup: () => edit(() => { const spot = [L, 0, L / 2, L / 4, L * .75, L / 3].find(x => !S.sup.some(s => Math.abs(num(s.x) - x) < .01)); S.sup.push(sup(r(spot ?? L * .6), S.sup.length ? 'los' : 'fest')); }),
    hin: () => edit(() => S.hin.push(r(L * .5))), F: () => edit(() => S.load.push(FF(r(L / 2), 10, last))), q: () => edit(() => S.load.push(QQ(0, r(L), 5, 5, last))), M: () => edit(() => S.load.push(MM(r(L / 2), 10, last))),
    case: () => edit(() => { const n = [['S', 'Schnee'], ['W', 'Wind'], ['A', 'Nutzlast']].find(([c]) => !S.cases.some(k => k.cat === c)) || ['A', 'Nutzlast']; S.cases.push(CS(freeName(n[1]), n[0])); S.own.forEach(o => o.f.push('0')); }),
    dup: () => edit(() => { S.cases.push({ ...S.cases[last], name: freeName(S.cases[last].name) }); S.load.push(...copy(S.load.filter(l => l.c === last)).map(l => ({ ...l, c: last + 1 }))); S.own.forEach(o => o.f.push('0')); }),
    own: () => edit(() => S.own.push({ name: `Kombination ${S.own.length + 1}`, f: S.cases.map(c => c.cat === 'G' ? '1,35' : '1,5'), g: '1,35' })),
    addcmp: () => edit(() => S.cmp.push(copy({ shape: S.shape, prof: S.prof, dims: { [S.shape]: S.dims[S.shape] }, pts: S.pts }))),
    find: findProfile,
    play: () => { playing = !playing; tick0 = 0; if (playing) requestAnimationFrame(tick); else { phase = 1; deform(); } labels(); },
    auto: () => { U.auto = true; show(); }, one: () => { U.auto = false; U.scale = 0; $('scale').value = 0; show(); },
    drive: () => { ilPlay = !ilPlay; tick0 = 0; if (ilPlay) { if (U.il.p >= 1000) U.il.p = 0; requestAnimationFrame(tick); } show(); },
    pdf: makePdf, export: () => deliver(new Blob([JSON.stringify({ programm: 'balkenstatik', version: 2, S }, null, 1)], { type: 'application/json' }), fileName('json')),
    import: () => $('file').click(), reset: () => edit(() => { S = fresh(); U.view = 'all'; U.cmp = ''; })
  };
  if (b.dataset.take) { const i = +b.dataset.take; return edit(() => { const c = copy(S.cmp[i]); S.shape = c.shape; S.prof = c.prof; S.pts = c.pts; Object.assign(S.dims, c.dims[c.shape] ? c.dims : {}); }); }
  acts[act]?.();
});
$('panel').addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try { const o = JSON.parse(await e.target.files[0].text()), n = adopt(o.S || o); if (!n) throw 0; remember(); S = n; U.view = 'all'; U.cmp = ''; panel(); update(); $('pdfmsg').textContent = 'Projekt geladen.'; }
  catch { $('pdfmsg').textContent = 'Diese Datei ist kein Balkenstatik-Projekt.'; }
});
function findProfile() {
  const fam = Object.keys(PROFILES).map(p => ({ p, g: Querschnitt.profile(p).A })).sort((a, b) => a.g - b.g);
  for (const { p } of fam) { try { const { a } = runWith({ shape: 'profile', prof: p }, 8); if (!a.open && a.util <= 1) { remember(); S.prof = p; panel(); update(); return; } } catch { return; } }
  $('cmptab').insertAdjacentHTML('beforebegin', '<p role="status">Kein Profil aus der Liste erfüllt alle Nachweise.</p>');
}

/* ---------- Ausgaben ---------- */
const cell = (n, v, s = '') => `<div><dt>${n}</dt><dd>${v}</dd>${s ? `<small>${s}</small>` : ''}</div>`;
const X0 = () => { let x = $('pos').value / 1000 * model.L; const n = A.base.nodes.find(k => Math.abs(k - x) < model.L * .008); return n ?? x; };
const envAt = (k, x) => { let hi = -Infinity, lo = Infinity; const n = A.pts.reduce((b, p) => Math.min(b, Math.abs(p.x - x)), Infinity); A.pts.forEach((p, i) => { if (Math.abs(p.x - x) <= n + 1e-9) { hi = Math.max(hi, V.env[k].hi[i]); lo = Math.min(lo, V.env[k].lo[i]); } }); return [lo * V.lv, hi * V.lv]; };
const hasN = () => V && (V.env ? Math.max(V.env.N.max.v, -V.env.N.min.v) : Math.max(V.r.extrema.N.max.v, -V.r.extrema.N.min.v)) > 1e-6;
function read() {
  if (!V) { $('read').innerHTML = ''; return; }
  const x = X0(), rows = [['Stelle x', fmt(x) + ' m']], K = [['Q', 'Querkraft Q', 1, 'kN'], ['M', 'Moment M', 1, 'kNm'], ['w', 'Biegung w', 1000, 'mm']]; if (hasN()) K.unshift(['N', 'Normalkraft N', 1, 'kN']);
  if (V.env) K.forEach(([k, n, f, u]) => { const [a, b] = envAt(k, x); rows.push([n, `${fmt(a * f)} bis ${fmt(b * f)} ${u}`]); });
  else {
    const l = V.r.at(x, 'l'), r = V.r.at(x, 'r');
    K.forEach(([k, n, f, u]) => rows.push([n, (Math.abs(l[k] - r[k]) * f > .005 ? `${fmt(l[k] * f)} | ${fmt(r[k] * f)}` : fmt(r[k] * f)) + ' ' + u]));
    if (sec) { const s = Math.abs(l.M) > Math.abs(r.M) + 1e-9 ? l : r, q = Math.max(Math.abs(l.Q), Math.abs(r.Q)); rows.push(['σ oben', fmt(sec.sigma(sec.zt, s.N, s.M), 1) + ' N/mm²'], ['σ unten', fmt(sec.sigma(sec.zb, s.N, s.M), 1) + ' N/mm²'], ['τ max', fmt(sec.tauMax(q), 1) + ' N/mm²']); }
  }
  $('read').innerHTML = rows.map(([a, b]) => cell(a, b)).join('');
  const c = $('cur'); if (c) c.setAttribute('transform', `translate(${+c.dataset.l + x / model.L * c.dataset.w} 0)`);
}
const arrowV = v => Math.abs(v) < .005 ? '' : v > 0 ? '↑' : '↓', arrowH = v => Math.abs(v) < .005 ? '' : v > 0 ? '→' : '←', arrowM = v => Math.abs(v) < .005 ? '' : v > 0 ? '↻' : '↺';
function labels() {
  if (!$('play')) return;
  $('play').textContent = playing ? '■ Animation anhalten' : '▶ Verformung animieren'; $('play').disabled = !V;
  $('auto').setAttribute('aria-pressed', U.auto); $('one').setAttribute('aria-pressed', !U.auto && U.scale === 0);
  $('scaletext').textContent = `${fmt(factor(), factor() < 10 ? 1 : 0)}-fach vergrößert`; $('leveltext').textContent = `${U.level} %`;
}
function outputs() {
  const t = U.tab; labels();
  if (t === 'sys') $('degree').textContent = !A ? '' : (A.base.degree > 0 ? `Das System ist ${A.base.degree}-fach statisch unbestimmt.` : 'Das System ist statisch bestimmt.') + (A.base.horizontalFree ? ' Es ist horizontal nicht gehalten.' : '') + ` EI = ${fmt(model.EI, 0)} kNm².`;
  if (t === 'last') $('combocount').textContent = A ? `Automatisch gebildet: ${A.combos.GZT.length} Kombinationen für die Tragfähigkeit und ${A.combos.char.length + A.combos.freq.length + A.combos.quasi.length} für den Gebrauch, nach EN 1990 Gl. 6.10 und 6.14 bis 6.16.` : '';
  if (t === 'erg') results();
  if (t === 'nw') checksOut();
  if (t === 'qs') sectionOut();
  if (t === 'il') ilOut();
  if (t === 'ber') { $('pdf').disabled = !A; $('control').innerHTML = !A ? '' : (V.r || A.solve(V.f)).checks().map(c => `<p style="margin:0;padding:8px 0;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:12px"><span>${c.name}</span><b style="flex:none;color:var(--${c.ok ? 'ok' : 'bad'})">${c.ok ? '✓ stimmt' : '✗ Fehler ' + c.rel.toExponential(1)}</b></p>`).join(''); }
}
function results() {
  if (!V) { ['sum', 'zeros', 'cases'].forEach(i => { $(i).innerHTML = ''; }); return; }
  $('sumhead').textContent = V.name + (U.level !== 100 ? `, Laststufe ${U.level} %` : '');
  const sup = model.supports;
  if (V.env) {
    const e = V.env, k = V.lv, rg = (o, u, f = 1) => `${fmt(o.min * k * f)} bis ${fmt(o.max * k * f)} ${u}`;
    $('sum').innerHTML = e.R.map((r, i) => cell(`Auflager ${letter(i)} vertikal`, rg(r.V, 'kN'), [sup[i].type === 'einspannung' ? 'Moment ' + rg(r.M, 'kNm') : '', Math.max(r.H.max, -r.H.min) > .005 ? 'horizontal ' + rg(r.H, 'kN') : ''].filter(Boolean).join(', ') || (r.V.min < -.005 ? 'positiv nach oben, abhebend möglich' : 'positiv nach oben'))).join('')
      + cell('Größtes Moment', `${fmt(e.M.max.v * k)} kNm`, `bei x = ${fmt(e.M.max.x)} m`) + cell('Kleinstes Moment', `${fmt(e.M.min.v * k)} kNm`, `bei x = ${fmt(e.M.min.x)} m`) + cell('Querkraft', `${fmt(e.Q.min.v * k)} bis ${fmt(e.Q.max.v * k)} kN`) + cell('Durchbiegung', `${fmt(e.w.min.v * k * 1000)} bis ${fmt(e.w.max.v * k * 1000)} mm`, 'positiv nach unten');
    $('zeros').textContent = 'Nullstellen gibt es für einen Lastfall oder eine Kombination, nicht für die Hüllkurve.';
  } else {
    const x = V.r.extrema, wm = Math.abs(x.w.max.v) >= Math.abs(x.w.min.v) ? x.w.max : x.w.min, ratio = Math.abs(wm.v) > 1e-9 ? model.L / Math.abs(wm.v) : 0;
    $('sum').innerHTML = V.r.reactions.map((r, i) => cell(`Auflager ${letter(i)}`, `${fmt(Math.abs(r.V))} kN ${arrowV(r.V)}`, [`x = ${fmt(r.x)} m`, r.type === 'einspannung' ? `Moment ${fmt(Math.abs(r.M))} kNm ${arrowM(r.M)}` : '', Math.abs(r.H) > .005 ? `horizontal ${fmt(Math.abs(r.H))} kN ${arrowH(r.H)}` : ''].filter(Boolean).join(', '))).join('')
      + cell('Größtes Moment', `${fmt(x.M.max.v)} kNm`, `bei x = ${fmt(x.M.max.x)} m`) + cell('Kleinstes Moment', `${fmt(x.M.min.v)} kNm`, `bei x = ${fmt(x.M.min.x)} m`)
      + cell('Größte Durchbiegung', `${fmt(Math.abs(wm.v) * 1000)} mm ${ratio ? (wm.v > 0 ? '↓' : '↑') : ''}`, `${ratio ? 'L/' + fmt(ratio, 0) + ', ' : ''}x = ${fmt(wm.x)} m`);
    const z = k => V.r.zeros(k).map(v => fmt(v) + ' m').join(', ') || 'keine im Feld';
    $('zeros').innerHTML = `Moment: ${z('M')}<br>Querkraft: ${z('Q')}`;
  }
  const line = (id, name, f) => { const r = A.solve(f), x = r.extrema, a = p => Math.max(Math.abs(p.max.v), Math.abs(p.min.v)); return `<tr data-view="${id}"${id === U.view ? ' class="on"' : ''}><td>${esc(name)}</td><td>${fmt(x.M.max.v)}</td><td>${fmt(x.M.min.v)}</td><td>${fmt(a(x.Q))}</td><td>${fmt(a(x.w) * 1000)}</td>${r.reactions.map(q => `<td>${fmt(q.V)}</td>`).join('')}</tr>`; };
  const g = new Map(); governing('GZT').forEach(({ why, c }) => g.set(c, [...(g.get(c) || []), why]));
  const sf = id => { const lv = U.level; U.level = 100; const r = resolve(id); U.level = lv; return r.f; };
  $('cases').innerHTML = `<table><thead><tr><th>Situation</th><th>max M (kNm)</th><th>min M (kNm)</th><th>|Q| (kN)</th><th>|w| (mm)</th>${sup.map((_, i) => `<th>${letter(i)} (kN)</th>`).join('')}</tr></thead><tbody>${line('all', 'Alle aktiven Lasten', sf('all'))}${A.active.map(i => line(`c:${i}`, A.cases[i].name, sf(`c:${i}`))).join('')}${S.own.map((o, i) => line(`u:${i}`, o.name, sf(`u:${i}`))).join('')}${[...g].map(([c, why]) => line(`k:GZT:${c}`, `${A.combos.GZT[c].name} (${why.join(', ')})`, A.combos.GZT[c].f)).join('')}</tbody></table>`;
}
const STUFE = { voll: 'Vollständig', vereinfacht: 'Vereinfachter Nachweis', offen: 'Nicht nachweisbar' };
function checksOut() {
  if (!A) { $('verdict').innerHTML = '<p>Sobald das System vollständig ist, stehen hier die Nachweise.</p>'; $('checks').innerHTML = ''; return; }
  if (!A.active.length) { $('verdict').innerHTML = '<p>Es ist keine aktive Last vorhanden.</p>'; $('checks').innerHTML = ''; return; }
  const pct = u => fmt(u * 100, u < .1 ? 1 : 0) + ' %', bad = A.util > 1;
  $('verdict').innerHTML = `<p class="verdict" style="color:var(--${bad || A.open ? 'bad' : 'ok'})">${bad ? `Nicht erfüllt, Ausnutzung ${A.util >= 9.99 ? 'über 900 %' : pct(A.util)}` : A.open ? 'Unvollständig, ein Nachweis fehlt' : `Erfüllt, Ausnutzung ${pct(A.util)}`}</p><p class="mut">Gilt für die unten aufgeführten Querschnittsnachweise von ${esc(secName(S))} aus ${esc(S.mat)}. Stabilität und weitere Punkte sind nicht enthalten.</p>`;
  const one = c => c.stufe === 'offen' ? `<div class="chk over"><h3>${c.name}<span>offen</span></h3><p class="tag" style="margin:0">${STUFE.offen}. ${c.note}</p></div>`
    : `<div class="chk${c.util > 1 && !c.info ? ' over' : ''}"><h3>${c.name}<span>${c.util >= 9.99 ? 'nicht möglich' : pct(c.util)}</span></h3><div class="meter"><i style="width:${Math.min(100, c.util * 100)}%"></i></div><p style="margin:0">${c.text || ''}</p><p class="tag" style="margin:4px 0 0">${c.combo ? `${esc(c.combo.name)}, x = ${fmt(c.x)} m. ` : ''}${STUFE[c.stufe]}${c.ref ? ` (${c.ref})` : ''}. ${c.note}.</p></div>`;
  $('checks').innerHTML = `<h2>Tragfähigkeit (GZT)</h2>${A.uls.map(one).join('')}<h2>Gebrauchstauglichkeit (GZG)</h2>${A.sls.map(one).join('')}`;
}
function sectionOut() {
  const box = $('secdraw');
  if (!sec) { box.innerHTML = '<p class="mut">Ohne Querschnittsform gibt es keine Zeichnung und keine Spannungen.</p>'; $('secvals').innerHTML = cell('I', fmt(num(S.I)) + ' cm⁴'); }
  else {
    box.innerHTML = secSvg(box.clientWidth || 320);
    const a = sec.alpha * 180 / Math.PI;
    $('secvals').innerHTML = [['Fläche A', fmt(sec.A / 100) + ' cm²'], ['Masse', fmt(sec.A * 1e-6 * mat.rho * 100, 1) + ' kg/m'], ['Schwerpunkt y', fmt(sec.ys, 1) + ' mm von links'], ['Schwerpunkt z', fmt(sec.zs, 1) + ' mm von oben'], ['Iy', fmt(sec.Iy / 1e4, 1) + ' cm⁴'], ['Iz', fmt(sec.Iz / 1e4, 1) + ' cm⁴'], ['Iyz', fmt(sec.Iyz / 1e4, 1) + ' cm⁴'], ['I₁ (Hauptachse)', fmt(sec.I1 / 1e4, 1) + ' cm⁴'], ['I₂ (Hauptachse)', fmt(sec.I2 / 1e4, 1) + ' cm⁴'], ['Drehung Hauptachsen', fmt(a, 1) + '°'], ['Wel,y oben', fmt(sec.Wo / 1e3, 1) + ' cm³'], ['Wel,y unten', fmt(sec.Wu / 1e3, 1) + ' cm³'], ['Wel,z', fmt(sec.Wzel / 1e3, 1) + ' cm³'], ['Wpl,y', fmt(sec.Wpl / 1e3, 1) + ' cm³'], ['iy', fmt(sec.iy / 10) + ' cm'], ['iz', fmt(sec.iz / 10) + ' cm']].map(([n, v]) => cell(n, v)).join('');
  }
  if (!A) { $('cmptab').innerHTML = ''; return; }
  const row = (d, i) => { let c; try { const { s, a } = runWith(d, 8), w = Math.max(0, ...a.sls.map(q => Math.abs(q.w))); c = `<td>${s ? fmt(s.A * 1e-6 * mat.rho * 100, 1) : '–'}</td><td>${s ? fmt(s.Iy / 1e4, 0) : fmt(num(S.I), 0)}</td><td>${s ? fmt(s.Wel / 1e3, 0) : '–'}</td><td>${fmt(w * 1000, 1)}</td><td style="color:var(--${a.util > 1 || a.open ? 'bad' : 'ok'})">${a.open ? 'offen' : a.util > 9 ? '> 900' : fmt(a.util * 100, 0)}</td>`; } catch { c = '<td colspan="5">nicht berechenbar</td>'; }
    return `<tr><td>${esc(secName(d))}${i < 0 ? ' (aktuell)' : ''}</td>${c}<td>${i < 0 ? '' : `<button data-take="${i}">Nehmen</button> <button data-del="cmp.${i}" aria-label="Aus dem Vergleich entfernen">×</button>`}</td></tr>`; };
  $('cmptab').innerHTML = `<table><thead><tr><th>Querschnitt</th><th>kg/m</th><th>Iy (cm⁴)</th><th>Wel (cm³)</th><th>w (mm)</th><th>Ausnutzung (%)</th><th></th></tr></thead><tbody>${row(S, -1)}${S.cmp.map(row).join('')}</tbody></table>`;
}
function secSvg(W) { // Umriss, Achsen, σ- und τ-Verlauf
  const H = 262, single = V && !V.env, w1 = single ? W * .44 : W * .8, k = Math.min((w1 - 44) / sec.b, (H - 82) / sec.h), cx = w1 / 2 - (sec.yl + sec.yr) / 2 * k, cz = 42 + -sec.zt * k + (H - 82 - sec.h * k) / 2;
  const path = p => 'M' + p.map(([y, z]) => `${(cx + y * k).toFixed(1)} ${(cz + z * k).toFixed(1)}`).join('L') + 'z', R = Math.max(sec.b, sec.h) * k / 2 + 12;
  const ax = (a, n, c, dash) => { const l = Math.min(R, w1 / 2 - 4, H / 2 - 30), dx = Math.cos(a) * l, dz = Math.sin(a) * l; return `<path d="M${cx - dx} ${cz - dz}L${cx + dx} ${cz + dz}" stroke="${c}" stroke-dasharray="${dash}"/>` + (n ? `<text x="${cx + dx + (Math.abs(dx) > Math.abs(dz) ? -10 : 5)}" y="${cz + dz + (Math.abs(dx) > Math.abs(dz) ? -5 : 4)}">${n}</text>` : ''); };
  let o = `<path d="${path(sec.geo.outer)}${sec.geo.holes.map(path).join('')}" fill="var(--ink)" fill-opacity=".14" fill-rule="evenodd" stroke="var(--ink)" stroke-width="1.5"/>${ax(0, 'y', 'var(--mut)', '6 3 1 3')}${ax(Math.PI / 2, 'z', 'var(--mut)', '6 3 1 3')}`;
  if (Math.abs(sec.alpha) > .002) o += ax(sec.alpha, '1', 'var(--load)', '') + ax(sec.alpha + Math.PI / 2, '2', 'var(--load)', '');
  o += `<circle cx="${cx}" cy="${cz}" r="4" fill="var(--res)"/><text x="${cx}" y="${H - 6}" text-anchor="middle">${fmt(sec.b, 0)} × ${fmt(sec.h, 0)} mm</text>`;
  let note = '';
  if (single) {
    const x = X0(), l = V.r.at(x, 'l'), r = V.r.at(x, 'r'), s = Math.abs(l.M) > Math.abs(r.M) + 1e-9 ? l : r, q = Math.abs(l.Q) > Math.abs(r.Q) ? l.Q : r.Q, z = v => cz + v * k;
    const so = sec.sigma(sec.zt, s.N, s.M), su = sec.sigma(sec.zb, s.N, s.M), sm = Math.max(Math.abs(so), Math.abs(su), 1e-9), c1 = W * .63, hw = W * .12;
    if (sm > .001) { o += `<path d="M${c1} ${z(sec.zt)}H${c1 + so / sm * hw}L${c1 + su / sm * hw} ${z(sec.zb)}H${c1}z" fill="var(--res)" fill-opacity=".16" stroke="var(--res)" stroke-width="2"/>`; const n0 = -s.N * 1e3 / sec.A * sec.Iy / (s.M * 1e6); if (n0 > sec.zt && n0 < sec.zb) o += `<circle cx="${c1}" cy="${z(n0)}" r="4" fill="var(--card)" stroke="var(--res)" stroke-width="2"/>`; }
    o += `<path d="M${c1} ${z(sec.zt)}V${z(sec.zb)}" stroke="var(--ink)"/><text x="${c1}" y="14" text-anchor="middle" style="font-weight:600">σ (N/mm²)</text><text x="${c1}" y="${z(sec.zt) - 5}" text-anchor="middle">${fmt(so, 1)}</text><text x="${c1}" y="${z(sec.zb) + 16}" text-anchor="middle">${fmt(su, 1)}</text>`;
    const tm = sec.tauMax(q), c2 = W * .82, tw = W * .15;
    if (tm > .001) o += `<path d="M${c2} ${z(sec.zt)}${sec.shear.map(p => `L${(c2 + p.k / sec.kmax * tw).toFixed(1)} ${z(p.z).toFixed(1)}`).join('')}L${c2} ${z(sec.zb)}z" fill="var(--load)" fill-opacity=".14" stroke="var(--load)" stroke-width="2"/>`;
    o += `<path d="M${c2} ${z(sec.zt)}V${z(sec.zb)}" stroke="var(--ink)"/><text x="${c2 + tw / 2}" y="14" text-anchor="middle" style="font-weight:600">τ</text><text x="${c2 + tw / 2}" y="${z(sec.zb) + 16}" text-anchor="middle">max ${fmt(tm, 1)}</text>`;
    note = `${esc(V.name)}, x = ${fmt(x)} m. Größte Vergleichsspannung σv = ${fmt(sec.mises(s.N, s.M, q), 1)} N/mm². Zug ist positiv.`;
  } else note = 'Für den Spannungsverlauf oben statt der Hüllkurve einen Lastfall oder eine Kombination wählen.';
  if (Math.abs(sec.Iyz) > .01 * sec.Iy) note += ' Die Hauptachsen sind gedreht. Die Spannungen gelten nur, wenn der Balken seitlich gehalten ist.';
  return `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Querschnitt mit Schwerpunkt, Achsen und Spannungsverlauf">${o}</svg><p class="mut" style="margin:6px 0 0">${note}</p>`;
}

/* ---------- Zeichnung ---------- */
const GUT = 34, RS = 'var(--res)', LD = 'var(--load)', IN = 'var(--ink)', YB = 104, AMP = 26, PH = 120;
let geom = null, defo = null;
const arrow = (x, y1, y2, c, sw = 2) => { const s = Math.sign(y2 - y1); return `<path d="M${x} ${y1}V${y2 - s * 6}" stroke="${c}" stroke-width="${sw}"/><path d="M${x} ${y2}l-4.5 ${-s * 9}h9z" fill="${c}"/>`; };
const turn = (x, y, cw, c) => { const k = cw ? 1 : -1; return `<path d="M${x - k * 13} ${y + 8}A15 15 0 1 1 ${x + k * 13} ${y + 8}" fill="none" stroke="${c}" stroke-width="2"/><path d="M${x + k * 8} ${y + 14}l${k * 9.5} -1.5l${-k * 1.5} -9.5z" fill="${c}"/>`; };
const factor = () => { if (!defo || !U.auto) return 10 ** U.scale; return defo.max > 0 ? AMP / (defo.max * geom.w / geom.L) : 1; };
function deform() { // Biegelinie in der Skizze, phase = Anteil der Last in der Animation
  const g = $('defo'); if (!g || !defo) return;
  const k = factor() * phase * geom.w / geom.L;
  g.innerHTML = defo.lines.map(l => `<path d="M${l.map(([x, w]) => `${geom.X(x).toFixed(1)} ${(YB + Math.max(-95, Math.min(95, w * k))).toFixed(1)}`).join('L')}" fill="none" stroke="${RS}" stroke-width="3" stroke-linejoin="round"/>`).join('');
}
function sysSvg(loads, res, envR) {
  const svg = $('sys'), W = svg.clientWidth; if (!W) return;
  const L = model && model.L > 0 ? model.L : 1, w = W - 2 * GUT, X = x => GUT + x / L * w; geom = { W, L, w, X };
  const ok = v => Number.isFinite(v) && v >= -1e-9 && v <= L + 1e-6, clampT = (x, t) => { const h = t.length * 3.9; return Math.min(W - h - 2, Math.max(h + 2, x)); };
  const txt = (x, y, t) => `<text x="${clampT(x, t)}" y="${y}" text-anchor="middle">${t}</text>`;
  let o = '', deep = 80;
  if (model) {
    const used = [[], []], label = (x, t) => { const c = clampT(x, t), h = t.length * 4 + 4; let r = used.findIndex(u => u.every(([a, b]) => c + h < a || c - h > b)); if (r < 0) return ''; used[r].push([c - h, c + h]); return txt(x, 32 - r * 17, t); };
    const qs = loads.filter(l => l.type === 'q' && ok(l.a) && ok(l.b) && l.b > l.a && (l.q1 || l.q2)), qm = Math.max(1e-9, ...qs.flatMap(l => [Math.abs(l.q1), Math.abs(l.q2)]));
    qs.forEach(l => {
      const h = q => Math.abs(q) / qm * 32, a = X(l.a), b = X(l.b), top = YB - 5, up = l.q1 + l.q2 < 0, n = Math.max(2, Math.round((b - a) / 26));
      o += `<path d="M${a} ${top}V${top - h(l.q1)}L${b} ${top - h(l.q2)}V${top}z" fill="${LD}" fill-opacity=".11" stroke="${LD}" stroke-width="1.5"/>`;
      for (let i = 0; i <= n; i++) { const H = h(l.q1 + (l.q2 - l.q1) * i / n), x = a + (b - a) * i / n; if (H > 11) o += up ? arrow(x, top, top - H, LD, 1.3) : arrow(x, top - H, top, LD, 1.3); }
      o += label((a + b) / 2, Math.abs(l.q1 - l.q2) < 1e-9 ? `${fmt(Math.abs(l.q1))} kN/m` : `${fmt(Math.abs(l.q1))} bis ${fmt(Math.abs(l.q2))} kN/m`);
    });
    loads.filter(l => l.type !== 'q' && ok(l.x)).forEach(l => {
      const x = X(l.x);
      if (l.type === 'M') { if (l.M) o += turn(x, YB, l.M > 0, LD) + label(x, `${fmt(Math.abs(l.M))} kNm`); return; }
      const f = Math.hypot(l.F, l.H || 0); if (!(f > 1e-9)) return;
      const up = l.F < -1e-9, a = Math.asin((l.H || 0) / f) * 180 / Math.PI, y0 = Math.abs(a) > 40 ? 55 : 40;
      o += `<g transform="rotate(${up ? a : -a} ${x} ${YB - 5})">${up ? arrow(x, YB - 5, y0, LD, 3) : arrow(x, y0, YB - 5, LD, 3)}</g>` + label(x, `${fmt(f)} kN`);
    });
    o += `<path d="M${X(0)} ${YB}H${X(L)}" stroke="${IN}" stroke-width="5"${defo ? ' stroke-opacity=".35"' : ''}/><g id="defo"></g>`;
    model.supports.filter(s => ok(s.x)).forEach((s, i) => {
      const x = X(s.x);
      if (s.type === 'einspannung') { const d = s.x > L / 2 ? 1 : -1; o += `<path d="M${x} ${YB - 20}V${YB + 20}" stroke="${IN}" stroke-width="3"/>` + [-16, -8, 0, 8, 16].map(k => `<path d="M${x} ${YB + k}l${d * 8} 7" stroke="${IN}"/>`).join(''); }
      else o += `<path d="M${x} ${YB + 3}l-10 17h20z" fill="var(--card)" stroke="${IN}" stroke-width="2"/><path d="M${x - 14} ${YB + (s.type === 'los' ? 25 : 20)}h28" stroke="${IN}" stroke-width="2"/>`;
      const low = i % 2 && w / model.supports.length < 120 ? 34 : 0; deep = Math.max(deep, 80 + (envR ? low / 2 : low));
      if (envR) { const r = envR[i].V, t = `${letter(i)}: ${fmt(r.min * V.lv, 1)} bis ${fmt(r.max * V.lv, 1)} kN`; o += txt(x, YB + 71 + low / 2, t); }
      else if (res) {
        const r = res.reactions[i], hx = Math.abs(r.H) > .005, mx = Math.abs(r.M) > .005;
        if (Math.abs(r.V) > .005) o += r.V > 0 ? arrow(x, YB + 54, YB + 29, RS, 3) : arrow(x, YB + 29, YB + 54, RS, 3);
        o += txt(x, YB + 71 + low, `${letter(i)} = ${fmt(Math.abs(r.V))} kN`); if (hx || mx) { deep = Math.max(deep, 97 + low); o += txt(x, YB + 88 + low, [hx ? `H = ${fmt(Math.abs(r.H))} ${arrowH(r.H)}` : '', mx ? `M = ${fmt(Math.abs(r.M))} ${arrowM(r.M)}` : ''].filter(Boolean).join(', ')); }
      }
    });
    model.hinges.filter(ok).forEach(x => { o += `<circle cx="${X(x)}" cy="${YB}" r="5.5" fill="var(--card)" stroke="${IN}" stroke-width="2"/>`; });
  }
  const H = YB + deep; svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = o; deform();
}
/* Ein Diagramm. series: [{hi, lo?, dash?, soft?}], jeweils [[x, v], ...] */
function chart(top, W, { title, f = 1, dir = -1, series, marks = [], zeros = [], line = false }) {
  const L = model.L, w = W - 2 * GUT, X = x => GUT + x / L * w, all = series.flatMap(s => [...s.hi, ...(s.lo || [])]).map(p => p[1]), hi = Math.max(0, ...all), lo = Math.min(0, ...all), span = hi - lo, flat = span * f < .005;
  const sc = flat ? 0 : PH / span, y0 = top + 42 + (flat ? PH / 2 : dir > 0 ? -lo * sc : hi * sc), y = v => y0 + dir * v * sc, P = a => a.map(([x, v]) => `${X(x).toFixed(1)} ${y(v).toFixed(1)}`);
  const cl = (x, t) => { const h = t.length * 4.1; return Math.min(W - h - 2, Math.max(h + 2, x)); };
  let o = `<text x="4" y="${top + 12}" style="font-weight:600">${title}</text>`;
  if (!flat) series.forEach(s => {
    const c = s.dash ? LD : RS;
    if (s.lo) o += `<path d="M${P(s.hi).join('L')}L${P([...s.lo].reverse()).join('L')}z" fill="${c}" fill-opacity="${s.soft ? .1 : .14}" stroke="${c}" stroke-width="${s.soft ? 1 : 2}" ${s.dash || s.soft ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round"/>`;
    else o += `<path d="${line || s.dash ? 'M' + P(s.hi).join('L') : `M${X(0)} ${y0}L${P(s.hi).join('L')}L${X(L)} ${y0}`}" fill="${line || s.dash ? 'none' : c}" fill-opacity=".14" stroke="${c}" stroke-width="2" ${s.dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`;
  });
  o += `<path d="M${X(0)} ${y0}H${X(L)}" stroke="${IN}"/>`;
  if (!flat) {
    zeros.forEach(x => { o += `<circle cx="${X(x)}" cy="${y0}" r="4" fill="var(--card)" stroke="${IN}" stroke-width="2"><title>Nullstelle x = ${fmt(x)} m</title></circle>`; });
    marks.forEach(p => { if (Math.abs(p.v) <= span * .02) return; const below = (p.v > 0) === (dir > 0), t = fmt(p.v * f); o += `<circle cx="${X(p.x)}" cy="${y(p.v)}" r="4" fill="${RS}" stroke="var(--card)" stroke-width="2"/><text x="${cl(X(p.x), t)}" y="${y(p.v) + (below ? 18 : -8)}" text-anchor="middle" style="font-weight:600">${t}</text>`; });
  }
  return { o, X, y };
}
function draw() {
  if (U.tab === 'il') return drawIL();
  const plot = $('plot'), W = plot.clientWidth;
  defo = null;
  if (V) {
    if (V.env) { const c = k => A.pts.map((p, i) => [p.x, V.env.w[k][i] * V.lv]); defo = { lines: [c('hi'), c('lo')] }; } else defo = { lines: [V.r.curve('w', 24)] };
    defo.max = Math.max(...defo.lines.flat().map(p => Math.abs(p[1]))); if (defo.max < 1e-12) defo.max = 0;
  }
  sysSvg(model ? (A ? A.loads : model.loads.map((l, i) => l)).map(l => { const k = V ? (V.env ? V.f[l.lc] * V.lv : V.f[l.lc]) : 1; return l.type === 'q' ? { ...l, q1: l.q1 * k, q2: l.q2 * k } : l.type === 'F' ? { ...l, F: l.F * k, H: (l.H || 0) * k } : { ...l, M: l.M * k }; }) : [], V?.r, V?.env?.R);
  labels();
  if (!W) return;
  if (!V) { plot.innerHTML = ''; plot.setAttribute('height', 0); return; }
  const ser = (v, k, dash) => v.env ? { hi: A.pts.map((p, i) => [p.x, v.env[k].hi[i] * v.lv]), lo: A.pts.map((p, i) => [p.x, v.env[k].lo[i] * v.lv]), dash } : { hi: v.r.curve(k, 24), dash };
  let H = 0, o = '';
  if (V2) { const n = t => esc(t.length > W / 9 ? t.slice(0, W / 9 - 1) + '…' : t); o += `<path d="M4 9h22" stroke="${RS}" stroke-width="2"/><text x="32" y="14">${n(V.name)}</text><path d="M4 29h22" stroke="${LD}" stroke-width="2" stroke-dasharray="6 4"/><text x="32" y="34">${n(V2.name)}</text>`; H = 48; }
  [['N', 'Normalkraft N (kN), Zug positiv', 1, -1], ['Q', 'Querkraft Q (kN)', 1, -1], ['M', 'Moment M (kNm), Zugseite unten positiv', 1, 1], ['w', 'Biegelinie w (mm)', 1000, 1]].forEach(([k, title, f, dir]) => {
    if (k === 'N' && !hasN()) return;
    const x = V.env ? V.env[k] : V.r.extrema[k], m = [x.max, x.min].map(p => ({ x: p.x, v: p.v * (V.env ? V.lv : 1) }));
    o += chart(H, W, { title, f, dir, series: [ser(V, k), ...(V2 ? [ser(V2, k, true)] : [])], marks: m, zeros: V.env || !'QM'.includes(k) ? [] : V.r.zeros(k), line: k === 'w' }).o; H += PH + 74;
  });
  o += `<g id="cur" data-l="${GUT}" data-w="${W - 2 * GUT}"><path d="M0 ${V2 ? 50 : 18}V${H - 8}" stroke="${IN}" stroke-dasharray="3 3"/></g>`;
  plot.setAttribute('height', H); plot.setAttribute('viewBox', `0 0 ${W} ${H}`); plot.innerHTML = o;
}

/* ---------- Einflusslinien ---------- */
const isAx = () => 'HN'.includes(U.il.kind);
const moving = p => { const P = num(U.il.P) || 0; return isAx() ? { type: 'F', x: p, F: 0, H: P } : { type: 'F', x: p, F: P }; };
function buildIL() {
  if (IL || !A) return IL;
  try {
    const k = U.il.kind, what = 'QMN'.includes(k) ? { kind: k, x: num(U.il.x) } : { kind: k, i: Math.min(U.il.i, S.sup.length - 1) };
    if ('x' in what && !(what.x >= 0 && what.x <= model.L)) throw Error('Der Schnitt muss auf dem Balken liegen.');
    if (isAx() && A.base.horizontalFree) throw Error('Für eine horizontale Last braucht das System ein Festlager oder eine Einspannung.');
    const line = Statik.influence({ ...model, loads: [] }, what), unit = Array.from({ length: 121 }, (_, i) => Statik.solve({ ...model, loads: [{ ...(isAx() ? { F: 0, H: 1 } : { F: 1 }), type: 'F', x: model.L * i / 120 }] }));
    const keys = isAx() ? ['N'] : ['Q', 'M'], xs = Array.from({ length: 121 }, (_, i) => model.L * i / 120), lim = {};
    keys.forEach(q => { const v = xs.map(x => unit.flatMap(u => [u.at(x, 'l')[q], u.at(x, 'r')[q]])); lim[q] = { hi: xs.map((x, i) => [x, Math.max(...v[i])]), lo: xs.map((x, i) => [x, Math.min(...v[i])]) }; });
    IL = { what, line, lim, keys, wmax: Math.max(...unit.map(u => Math.max(u.extrema.w.max.v, -u.extrema.w.min.v))) };
  } catch (e) { IL = { err: e.message }; }
  return IL;
}
const ilAt = p => { const l = IL.line; for (let i = 1; i < l.length; i++) if (p <= l[i][0] + 1e-12 && l[i][0] > l[i - 1][0]) return l[i - 1][1] + (l[i][1] - l[i - 1][1]) * (p - l[i - 1][0]) / (l[i][0] - l[i - 1][0]); return l[l.length - 1][1]; };
function drawIL() {
  const plot = $('plot'), W = plot.clientWidth, I = buildIL(); defo = null;
  if (!I || I.err) { sysSvg([], null); plot.innerHTML = ''; plot.setAttribute('height', 0); return; }
  const p = U.il.p / 1000 * model.L, P = num(U.il.P) || 0, r = Statik.solve({ ...model, loads: [moving(p)] });
  defo = isAx() ? null : { lines: [r.curve('w', 24)], max: Math.max(I.wmax * Math.abs(P), 1e-12) };
  sysSvg([moving(p)], r);
  if (!W) return;
  const unit = { V: '', H: '', Q: '', N: '', M: ' (m)', MA: ' (m)' }[U.il.kind], hi = I.line.reduce((a, b) => b[1] > a[1] ? b : a), lo = I.line.reduce((a, b) => b[1] < a[1] ? b : a);
  const c = chart(0, W, { title: `Einflusslinie η${unit} für ${ilName()}`, dir: U.il.kind === 'M' ? 1 : -1, series: [{ hi: I.line }], marks: [hi, lo].map(([x, v]) => ({ x, v })) });
  let o = c.o, H = PH + 74; const e = ilAt(p);
  o += `<path d="M${c.X(p)} ${c.y(0)}V${c.y(e)}" stroke="${LD}" stroke-width="3"/><circle cx="${c.X(p)}" cy="${c.y(e)}" r="6" fill="${LD}" stroke="var(--card)" stroke-width="2"/>`;
  if ('x' in I.what) o += `<path d="M${c.X(I.what.x)} 20V${H - 14}" stroke="${IN}" stroke-dasharray="3 3"/>`;
  I.keys.forEach(k => {
    const s = a => a.map(([x, v]) => [x, v * P]), m = r.extrema[k];
    o += chart(H, W, { title: { Q: 'Querkraft Q (kN) mit Grenzlinien', M: 'Moment M (kNm) mit Grenzlinien', N: 'Normalkraft N (kN) mit Grenzlinien' }[k], dir: k === 'M' ? 1 : -1, series: [P >= 0 ? { hi: s(I.lim[k].hi), lo: s(I.lim[k].lo), soft: true } : { hi: s(I.lim[k].lo), lo: s(I.lim[k].hi), soft: true }, { hi: r.curve(k, 24) }], marks: [m.max, m.min] }).o; H += PH + 74;
  });
  plot.setAttribute('height', H); plot.setAttribute('viewBox', `0 0 ${W} ${H}`); plot.innerHTML = o;
}
const ilName = () => { const w = IL.what; return 'x' in w ? `${w.kind} bei x = ${fmt(w.x)} m` : `${{ V: '', H: 'H in ', MA: 'Einspannmoment ' }[w.kind]}${letter(w.i)}`; };
function ilOut() {
  const I = buildIL(); $('drive').textContent = ilPlay ? '■ Anhalten' : '▶ Last fahren lassen'; $('drive').disabled = !I || !!I.err; $('ilpos').value = U.il.p;
  if (!I || I.err) { $('ilout').innerHTML = ''; $('iltext').textContent = ''; $('ilnote').textContent = I?.err || ''; return; }
  const p = U.il.p / 1000 * model.L, P = num(U.il.P) || 0, e = ilAt(p), u = ['M', 'MA'].includes(U.il.kind) ? 'kNm' : 'kN', hi = I.line.reduce((a, b) => b[1] > a[1] ? b : a), lo = I.line.reduce((a, b) => b[1] < a[1] ? b : a), W = P >= 0 ? [hi, lo] : [lo, hi];
  $('iltext').textContent = `x = ${fmt(p)} m`;
  $('ilout').innerHTML = cell('Jetziger Wert', `${fmt(e * P)} ${u}`, `η = ${fmt(e, 3)}`) + cell('Größtwert', `${fmt(W[0][1] * P)} ${u}`, `Last bei x = ${fmt(W[0][0])} m`) + cell('Kleinstwert', `${fmt(W[1][1] * P)} ${u}`, `Last bei x = ${fmt(W[1][0])} m`);
  const zero = Math.max(hi[1], -lo[1]) < 1e-9;
  $('ilnote').textContent = zero ? 'Diese Größe ist für jede Laststellung null.' + (U.il.kind === 'MA' ? ' Das Auflager ist keine Einspannung.' : '') : isAx() ? 'Eine senkrechte Last erzeugt im geraden Balken keine Normalkraft. Deshalb wirkt P hier horizontal nach rechts.' : 'Es wirkt nur die fahrende Last P, die anderen Lasten sind ausgeblendet. Gestrichelt: Grenzwerte über alle Laststellungen.';
}

/* ---------- Bewegung ---------- */
let tick0 = 0;
function stop() { playing = ilPlay = false; phase = 1; }
function tick(t) {
  if (!playing && !ilPlay) return;
  if (!tick0) tick0 = t; const dt = Math.min(100, t - (tick.last || t)); tick.last = t;
  if (playing) { phase = (1 - Math.cos((t - tick0) / 2400 * 2 * Math.PI)) / 2; deform(); }
  if (ilPlay && A) { U.il.p += dt / 6000 * 1000; if (U.il.p > 1000) U.il.p = 0; drawIL(); ilOut(); }
  requestAnimationFrame(tick);
}

/* ---------- Zeiger: Stelle ablesen, Lasten verschieben ---------- */
const pick = e => { if (!V || U.tab === 'il') return; const b = $('plot').getBoundingClientRect(); $('pos').value = Math.round(1000 * Math.min(1, Math.max(0, (e.clientX - b.left - GUT) / (b.width - 2 * GUT)))); read(); if (U.tab === 'qs') sectionOut(); };
$('plot').addEventListener('pointerdown', pick); $('plot').addEventListener('pointermove', pick); $('plot').style.touchAction = 'pan-y';
$('pos').addEventListener('input', () => { read(); if (U.tab === 'qs') sectionOut(); });
let drag = null;
$('sys').addEventListener('pointerdown', e => {
  if (!geom || !model) return; const px = e.clientX - $('sys').getBoundingClientRect().left, py = e.clientY - $('sys').getBoundingClientRect().top; if (py > YB + 24) return;
  if (U.tab === 'il') drag = { il: true };
  else { let b = 24; S.load.forEach((l, i) => { if (l.t === 'q' || V && !V.f[l.c]) return; const d = Math.abs(geom.X(num(l.x)) - px); if (d < b) { b = d; drag = { i }; } }); if (drag) remember(); }
  if (drag) $('sys').setPointerCapture(e.pointerId);
});
$('sys').addEventListener('pointermove', e => {
  if (!drag) return; const f = Math.min(1, Math.max(0, (e.clientX - $('sys').getBoundingClientRect().left - GUT) / geom.w));
  if (drag.il) { U.il.p = f * 1000; drawIL(); ilOut(); return; }
  const st = geom.L > 4 ? .1 : .05, x = String(Math.round(Math.min(geom.L, Math.round(f * geom.L / st) * st) * 1000) / 1000); if (S.load[drag.i].x === x) return;
  S.load[drag.i].x = x; const i = $(`i-load.${drag.i}.x`); if (i) i.value = x; update();
});
const endDrag = () => { if (drag) save(); drag = null; }; $('sys').addEventListener('pointerup', endDrag); $('sys').addEventListener('pointercancel', endDrag);

/* ---------- Dateien und Bericht ---------- */
const fileName = ext => (S.name.replace(/[^\p{L}\d ._-]/gu, '').trim() || 'Balken').slice(0, 50) + '.' + ext;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Error(src)); }; document.head.append(s); });
let pdfLib = null; const loadPdf = () => pdfLib ??= Promise.all([script('vendor/jspdf.umd.min.js'), script('vendor/fonts.js'), script('report.js')]).catch(e => { pdfLib = null; throw e; });
const dl = Promise.resolve(window.claude?.use?.('downloads')).catch(() => null);
async function deliver(blob, name) {
  const msg = t => { if ($('pdfmsg')) $('pdfmsg').textContent = t; };
  try {
    if (window.claude?.use) { const d = await dl; if (!d) return msg('Speichern ist in dieser Ansicht nicht möglich.'); await d.save({ filename: name, data: blob }); return msg(`${name} ist bereit.`); }
    const file = new File([blob], name, { type: blob.type });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return msg(''); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); msg(`${name} wurde gespeichert.`);
  } catch (e) { msg(e?.name === 'AbortError' ? '' : 'Das Speichern wurde abgebrochen oder nicht erlaubt.'); }
}
async function makePdf() {
  $('pdfmsg').textContent = 'Bericht wird erstellt …';
  try {
    await loadPdf();
    const blob = Bericht.make({ S, A, model, sec, mat, secName: secName(S), env: { GZT: A.combos.GZT.length ? env('GZT') : null, char: A.combos.char.length ? env('char') : null }, check: A.solve(A.cases.map(c => c.on ? 1 : 0)).checks(), fmt, letter, STUFE });
    await deliver(blob, fileName('pdf'));
  } catch (e) { console.error(e); if ($('pdfmsg')) $('pdfmsg').textContent = 'Der Bericht konnte nicht erstellt werden. Prüfe die Verbindung und versuche es noch einmal.'; }
}

/* ---------- Start ---------- */
function start(d) {
  let s = d && d.S ? d : null;
  if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); if (!s) { const o = JSON.parse(localStorage.getItem(KEY1)); if (o) s = { S: o }; } } catch {}
  const n = adopt(s?.S); if (n) S = n;
  if (s?.U) U = { ...U, ...s.U, il: { ...U.il, ...s.U.il } }; if (!PANEL[U.tab]) U.tab = 'erg';
  panel(); update();
  const ro = new ResizeObserver(() => { draw(); read(); if (U.tab === 'qs') sectionOut(); }); ro.observe($('sysbox'));
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ S, U })); hot?.ready ? hot.ready(start) : start(hot?.data);
if ('serviceWorker' in navigator && /(^localhost$|\.github\.io$)/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
