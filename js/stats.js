// MIAM - onglet Stats.
import { h, s, icon, btn, iconBtn, sheet, fmt, fmtDay, cap, toast, ask, slider , swipeOut } from './ui.js';
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import { rankRow } from './rank.js';
import * as A from './add.js';

const go = day => { S.ui.day = day; S.ui.tab = 'journal'; document.dispatchEvent(new Event('miam')); };
// Calendrier : il suit la période choisie en haut (semaine, mois ou année).
const CW = { ok: 'calories respectées', over: 'calories dépassées', noted: 'repas notés', none: 'rien de noté', fut: 'à venir' };
const monday = d => C.addDays(d, -((C.toDate(d).getDay() + 6) % 7));
function calendar() {
  const t = S.today(), p = S.ui.period, ref = S.ui.calRef || t, R = C.toDate(ref), nums = !S.noNum();
  const move = k => { S.ui.calRef = p === 'week' ? C.addDays(ref, 7 * k) : p === 'month' ? C.dayStr(new Date(R.getFullYear(), R.getMonth() + k, 1)) : C.dayStr(new Date(R.getFullYear() + k, 0, 1)); redraw(); };
  const stOf = d => d > t ? 'fut' : S.calState(d) || 'none';
  const cell = (d, n) => { const st = stOf(d); return h('button', { class: `cell c-${st}${d === t ? ' now' : ''}`, disabled: st === 'fut', 'aria-label': `${long(d)} : ${CW[st]}`, onClick: () => go(d) }, h('span', null, n), st === 'ok' ? icon('check', 14) : null); };
  const head = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => h('span', { class: 'cal-d', 'aria-hidden': 'true' }, x));
  const monthDays = (y, m) => Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => C.dayStr(new Date(y, m, i + 1)));
  let title, grid, range, first;
  if (p === 'week') {
    const m0 = monday(ref); range = Array.from({ length: 7 }, (_, i) => C.addDays(m0, i)); first = m0;
    const a = C.toDate(range[0]), b = C.toDate(range[6]);
    title = a.getMonth() === b.getMonth() ? `Semaine du ${a.getDate()} au ${b.getDate()} ${fmtDay(b, { month: 'long' })}` : `Semaine du ${a.getDate()} ${fmtDay(a, { month: 'short' })} au ${b.getDate()} ${fmtDay(b, { month: 'short' })}`;
    grid = h('div', { class: 'cal' }, head, range.map(d => cell(d, C.toDate(d).getDate())));
  } else if (p === 'month') {
    const y = R.getFullYear(), m = R.getMonth(); range = monthDays(y, m); first = range[0];
    title = cap(fmtDay(new Date(y, m, 1), { month: 'long', year: 'numeric' }));
    grid = h('div', { class: 'cal' }, head, Array.from({ length: (new Date(y, m, 1).getDay() + 6) % 7 }, () => h('span')), range.map(d => cell(d, C.toDate(d).getDate())));
  } else {
    const y = R.getFullYear(); range = []; first = `${y}-01-01`; title = String(y);
    grid = h('div', { class: 'cal-y' }, Array.from({ length: 12 }, (_, m) => {
      const l = monthDays(y, m); range.push(...l);
      return h('button', { class: 'cal-m', disabled: l[0] > t, 'aria-label': `${cap(fmtDay(new Date(y, m, 1), { month: 'long' }))} : ouvrir le mois`, onClick: () => { S.ui.period = 'month'; S.ui.calRef = l[0]; redraw(); } },
        h('h3', null, cap(fmtDay(new Date(y, m, 1), { month: 'short' }).replace('.', ''))), h('span', { class: 'cal mini' }, Array.from({ length: (new Date(y, m, 1).getDay() + 6) % 7 }, () => h('i')), l.map(d => h('i', { class: `c-${stOf(d)}${d === t ? ' now' : ''}` }))));
    }));
  }
  const past = range.filter(d => d <= t), noted = past.filter(d => S.calState(d)), ok = noted.filter(d => S.calState(d) === 'ok'), over = noted.filter(d => S.calState(d) === 'over');
  const k = n => `${n} ${n > 1 ? 'jours' : 'jour'}`;
  return h('section', { class: 'card' }, h('header', { class: 'cal-h' }, iconBtn('left', 'Période précédente', () => move(-1)), h('h2', null, title), iconBtn('right', 'Période suivante', () => move(1), first > t ? 'off' : '')),
    grid,
    h('p', { class: 'legend' }, nums ? [h('span', null, h('i', { class: 'k c-ok' }, icon('check', 10)), 'calories respectées'), h('span', null, h('i', { class: 'k c-over' }), 'calories dépassées')] : null, h('span', null, h('i', { class: 'k c-noted' }), nums ? 'notée, sans cible' : 'repas notés')),
    past.length ? h('p', { class: 'hint' }, noted.length ? `${k(noted.length)} ${noted.length > 1 ? 'notés' : 'noté'} sur ${past.length}` + (nums && (ok.length || over.length) ? `, dont ${ok.length} avec les calories respectées et ${over.length} au-dessus.` : '.') : 'Rien de noté sur cette période.') : null);
}
/* ---------- Période commune à toute la page ---------- */
const SPAN = { week: [7, '7 jours'], month: [30, '30 jours'], year: [12, '12 mois'] };
const redraw = () => document.dispatchEvent(new Event('miam'));
export const period = () => slider([['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']], S.ui.period, v => { S.ui.period = v; redraw(); }, 'Période des graphiques');
// Premier jour de la période : 7 ou 30 jours glissants, ou les 12 derniers mois.
function since() { const t = S.today(); if (S.ui.period !== 'year') return C.addDays(t, 1 - SPAN[S.ui.period][0]); const [y, m] = t.split('-').map(Number); return C.dayStr(new Date(y, m - 12, 1)); }
const LET = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], long = d => cap(fmtDay(C.toDate(d), { weekday: 'long', day: 'numeric', month: 'long' })), monthName = d => cap(fmtDay(C.toDate(d), { month: 'long', year: 'numeric' }));
// Une case par jour, ou par mois sur l'année.
function slots() {
  const t = S.today(), p = S.ui.period;
  if (p !== 'year') return Array.from({ length: SPAN[p][0] }, (_, i) => { const d = C.addDays(since(), i); return { id: d, now: d === t, name: p === 'week' ? LET[C.toDate(d).getDay()] : i % 7 === 1 ? short(d) : '', full: long(d), days: [d] }; });
  const [y, m] = t.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => { const f = new Date(y, m - 12 + i, 1), d = C.dayStr(f), n = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate(); return { id: d, now: d.slice(0, 7) === t.slice(0, 7), name: fmtDay(f, { month: 'narrow' }), full: monthName(d), days: Array.from({ length: n }, (_, k) => C.addDays(d, k)) }; });
}
// Moyenne sur la période. Si rien d'autre n'est noté, la journée en cours sert de premier repère.
function mean() {
  const t = S.today(); let l = S.notedDays().filter(d => d.day >= since());
  if (!l.length && S.dayKcal(t) > 0) l = [{ day: t, kcal: S.dayKcal(t) }];
  if (!l.length) return null;
  const a = { kcal: 0, p: 0, c: 0, f: 0, n: l.length };
  for (const d of l) { const x = S.totals(d.day); a.kcal += d.kcal / l.length; for (const k of 'pcf') a[k] += (x[k] || 0) / l.length; }
  return a;
}
function figures() {
  const st = C.streak(S.closedSet(), S.today()), a = S.noNum() ? null : mean(), tg = S.targetFor(S.today());
  return h('section', { class: 'figs' }, S.safe().streaks ? h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, st, h('small', null, st > 1 ? ' jours' : ' jour')), h('p', { class: 'hint' }, 'Série de saisie, un joker par mois')) : null,
    S.noNum() ? null : [h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, fmt(S.dayKcal(S.today())), h('small', null, ' kcal')), h('p', { class: 'hint' }, tg ? `Aujourd'hui, cible ${fmt(tg.kcal)}` : 'Aujourd\'hui')), a ? h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, fmt(a.kcal), h('small', null, ' kcal')), h('p', { class: 'hint' }, `Moyenne sur ${SPAN[S.ui.period][1]}`)) : null]);
}
/* Deux graphiques simples, dessinés à la taille réelle. */
function chart(height, label, draw) {
  const svg = s('svg', { class: 'chart', height, role: 'img', 'aria-label': label }), tip = h('p', { class: 'tip', role: 'status' });
  const ro = new ResizeObserver(() => { const W = svg.clientWidth; if (W > 40) { svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${height}`); draw(svg, W, height, t => { tip.textContent = t; }); } });
  ro.observe(svg);
  return h('div', null, svg, tip);
}
const short = d => fmtDay(C.toDate(d), { day: 'numeric', month: 'short' });
function bars() {
  if (S.noNum()) return null;
  const k = S.kcalByDay(), tg = S.targetFor(S.today()), year = S.ui.period === 'year', l = slots(), head = h('h2', null, `Calories sur ${SPAN[S.ui.period][1]}`);
  // Sur l'année : moyenne des journées notées de chaque mois.
  for (const x of l) { const v = x.days.map(d => k.get(d) || 0).filter(v => v > 0); x.n = v.length; x.v = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }
  if (!l.some(x => x.v)) return h('section', { class: 'card' }, head, h('p', { class: 'empty' }, 'Note un repas : il apparaît ici tout de suite.'));
  return h('section', { class: 'card' }, head, tg ? h('p', { class: 'hint' }, `En pointillés, ta cible de ${fmt(tg.kcal)} kcal` + (year ? '. Moyenne par jour noté.' : '')) : null, chart(190, `Calories notées sur ${SPAN[S.ui.period][1]}`, (svg, W, H, tell) => {
    const T = 20, B = 24, max = Math.max(tg?.kcal || 0, ...l.map(x => x.v)) * 1.05, step = W / l.length, w = Math.min(26, step * .68), y = v => T + (H - T - B) * (1 - v / max), marks = [];
    svg.append(s('line', { x1: 0, x2: W, y1: H - B, y2: H - B, class: 'ax' }));
    const hit = i => { marks.forEach((m, j) => m.classList.toggle('hi', j === i)); const x = l[i]; tell(x.v ? `${x.full} : ${fmt(x.v)} kcal${year ? ` par jour, ${x.n} ${x.n > 1 ? 'jours notés' : 'jour noté'}` : ''}` : `${x.full} : rien de noté`); };
    l.forEach((d, i) => {
      const x = i * step + (step - w) / 2, b = y(0), tp = y(d.v), r = Math.min(5, w / 2, (b - tp) / 2);
      const m = d.v ? s('path', { d: `M${x} ${b}V${tp + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z`, class: 'col' + (d.now ? ' now' : '') }) : s('circle', { cx: x + w / 2, cy: b - 5, r: 1.8, class: 'ax-t' });
      svg.append(m); marks.push(m);
      if (d.name) svg.append(s('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle', class: 'ax-t' + (d.now ? ' ax-now' : '') }, d.name));
      svg.append(s('rect', { x: i * step, y: 0, width: step, height: H, fill: 'transparent', onClick: () => hit(i), onPointerenter: () => hit(i) }));
    });
    if (tg) svg.append(s('line', { x1: 0, x2: W, y1: y(tg.kcal), y2: y(tg.kcal), class: 'goal' }));
    tell('Touche une barre pour voir le détail.');
  }));
}
/* Radar : moyenne de la période comparée à la cible, ou aux repères des étiquettes européennes sans cible. */
const REFS = { p: 50, c: 260, f: 70 };
function radar() {
  if (S.noNum()) return null;
  const a = mean(), tg = S.targetFor(S.today()), ref = tg || REFS, head = h('h2', null, `Équilibre sur ${SPAN[S.ui.period][1]}`);
  if (!a) return h('section', { class: 'card' }, head, h('p', { class: 'empty' }, 'Note un repas : tes protéines, glucides et lipides s\'affichent ici.'));
  const AX = [['p', 'Protéines', -90], ['c', 'Glucides', 30], ['f', 'Lipides', 150]], pct = k => a[k] / Math.max(1, ref[k]);
  return h('section', { class: 'card' }, head, h('p', { class: 'hint' }, tg ? 'En orange ta moyenne par jour, en pointillés ta cible' : 'En orange ta moyenne par jour, en pointillés le repère général'), chart(292, AX.map(([k, n]) => `${n} ${fmt(a[k])} g pour ${fmt(ref[k])}`).join(', '), (svg, W, H, tell) => {
    const R = Math.min(118, W * .34), cx = W / 2, cy = R + 56, top = 1.5, at = (deg, v) => [cx + Math.cos(deg * Math.PI / 180) * R * v / top, cy + Math.sin(deg * Math.PI / 180) * R * v / top], poly = v => AX.map(([k, , d]) => at(d, typeof v === 'number' ? v : Math.max(.03, Math.min(top, v[k]))).map(x => x.toFixed(1)).join(',')).join(' ');
    for (const v of [.5, 1.5]) svg.append(s('polygon', { points: poly(v), class: 'rd-g' }));
    for (const [, , d] of AX) { const [x, y] = at(d, top); svg.append(s('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'rd-g' })); }
    svg.append(s('polygon', { points: poly({ p: pct('p'), c: pct('c'), f: pct('f') }), class: 'rd-v' }), s('polygon', { points: poly(1), class: 'rd-t' }));
    for (const [k, n, d] of AX) {
      const v = Math.max(.03, Math.min(top, pct(k))), [x, y] = at(d, v), up = d === -90, [lx, ly] = at(d, top), tx = up ? cx : d === 30 ? Math.min(lx, W - 52) : Math.max(lx, 52), ty = up ? ly - 30 : ly + 24, anchor = 'middle';
      svg.append(s('circle', { cx: x, cy: y, r: 5, class: 'rd-d' }), s('text', { x: tx, y: ty, 'text-anchor': anchor, class: 'rd-n' }, n), s('text', { x: tx, y: ty + 18, 'text-anchor': anchor, class: 'ax-t' }, `${fmt(a[k])} / ${fmt(ref[k])} g`));
    }
    tell(`Moyenne sur ${a.n} ${a.n > 1 ? 'jours notés' : 'jour noté'}.`);
  }));
}
const hm = m => `${Math.floor(m / 60)} h ${C.pad(Math.round(m) % 60)}`;
function sleepCard() {
  const all = S.sleeps(), t = S.today(), v = { value: true, goal: true, trend: false, smooth: true, ...(db.settings().sleepView || {}), by: S.ui.period === 'year' ? 'month' : 'day' };
  const set = patch => db.saveSettings({ sleepView: { ...v, ...patch } });
  const list = () => {
    const box = h('div', { class: 'nights' }), del = w => { db.del('sleep', w.id); draw(); toast('Nuit supprimée', 'Annuler', () => { db.put('sleep', w); draw(); }); };
    const draw = () => box.replaceChildren(h('p', { class: 'hint' }, 'Glisse une nuit vers la gauche pour la supprimer.'), ...S.sleeps().reverse().map(w => { const row = h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: () => { sh.close(); A.openSleep(w.day); } }, h('span', { class: 'food-t' }, cap(fmtDay(C.toDate(w.day), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))), hm(w.min)), iconBtn('trash', 'Supprimer', () => del(w))); return swipeOut(h('div', { class: 'sw-row' }, row), row, () => del(w)); }));
    draw(); const sh = sheet({ title: 'Toutes les nuits', full: true, body: box });
  };
  const head = h('header', { class: 'cal-h' }, h('h2', null, `Sommeil sur ${SPAN[S.ui.period][1]}`), btn('Nuit', () => A.openSleep(t), 'small', 'plus'));
  const more = all.length ? h('button', { class: 'link', onClick: list }, 'Voir toutes les nuits') : null;
  const from = since(), kept = all.filter(x => x.day >= from && x.day <= t), pts = v.by === 'day' ? kept.map(x => ({ day: x.day, min: x.min, n: 1 })) : C.sleepGroups(kept, 'month', t);
  if (!pts.length) return h('section', { class: 'card' }, head, h('p', { class: 'empty' }, all.length ? `Aucune nuit notée sur ${SPAN[S.ui.period][1]}.` : 'Objectif : 7 à 8 h. Note une nuit : elle apparaît ici tout de suite.'), more);
  const one = pts.length === 1;
  const name = d => fmtDay(C.toDate(d), v.by === 'year' ? { year: 'numeric' } : v.by === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
  const full = p => v.by === 'day' ? cap(fmtDay(C.toDate(p.day), { weekday: 'long', day: 'numeric', month: 'long' })) : v.by === 'week' ? `Semaine du ${name(p.day)}` : cap(fmtDay(C.toDate(p.day), v.by === 'month' ? { month: 'long', year: 'numeric' } : { year: 'numeric' }));
  const mean = pts.reduce((a, p) => a + p.min * p.n, 0) / pts.reduce((a, p) => a + p.n, 0);
  const plot = chart(240, `Courbe du sommeil, objectif 7 à 8 heures, moyenne ${hm(Math.round(mean))}`, (svg, W, H, tell) => {
    const L = 50, R = 8, T = 12, B = 26, vals = [...pts.map(p => p.min), ...(v.goal ? [C.SLEEP_GOAL] : [])];
    const st = Math.max(...vals) - Math.min(...vals) > 210 ? 60 : 30, lo = Math.floor((Math.min(...vals) - 10) / st) * st, hi = Math.ceil((Math.max(...vals) + 10) / st) * st;
    const span = C.diffDays(pts[0].day, pts.at(-1).day), x = d => one ? L + (W - L - R) / 2 : L + (W - L - R) * C.diffDays(pts[0].day, d) / span, y = m => T + (H - T - B) * (1 - (m - lo) / (hi - lo));
    svg.append(s('defs', null, s('linearGradient', { id: 'sleep-g', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, class: 'sg-a' }), s('stop', { offset: 1, class: 'sg-b' }))), s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, class: 'plot' }));
    for (let m = lo; m <= hi; m += st) svg.append(s('text', { x: L - 8, y: y(m) + 4, 'text-anchor': 'end', class: 'ax-t' }, m % 60 ? hm(m) : `${m / 60} h`));
    const n = Math.min(pts.length, W > 420 ? 5 : 4), at = new Set(Array.from({ length: n }, (_, i) => one ? 0 : Math.round(i * (pts.length - 1) / (n - 1))));
    let right = -99;
    for (const i of [...at].sort((a, b) => a - b)) { const px = x(pts[i].day), last = i === pts.length - 1; if (!last && (px - right < 58 || x(pts.at(-1).day) - px < 76)) continue; svg.append(s('text', { x: one ? px : last ? W - R : px, y: H - 6, 'text-anchor': one ? 'middle' : last ? 'end' : i ? 'middle' : 'start', class: 'ax-t' }, name(pts[i].day))); right = px; }
    const xy = pts.map(p => [x(p.day), y(p.min)]), d = v.smooth ? C.curve(xy) : 'M' + xy.map(q => q.map(c => c.toFixed(1)).join(' ')).join('L');
    if (v.value && one) svg.append(s('line', { x1: xy[0][0], x2: xy[0][0], y1: xy[0][1], y2: H - B, class: 'sl-line', opacity: .45 }), s('circle', { cx: xy[0][0], cy: xy[0][1], r: 6, class: 'sl-one' }));
    if (v.value && !one) svg.append(s('path', { d: `${d}L${xy.at(-1)[0]} ${H - B}L${xy[0][0]} ${H - B}Z`, class: 'area' }));
    if (v.goal) svg.append(s('line', { x1: L, x2: W - R, y1: y(C.SLEEP_GOAL), y2: y(C.SLEEP_GOAL), class: 'sl-goal' }));
    if (v.trend && !one) { const k = C.slope(pts.map(p => ({ day: p.day, kg: p.min }))), mx = pts.reduce((a, p) => a + C.diffDays(pts[0].day, p.day), 0) / pts.length, my = pts.reduce((a, p) => a + p.min, 0) / pts.length, in_ = m => y(Math.max(lo, Math.min(hi, m))); svg.append(s('line', { x1: L, x2: W - R, y1: in_(my - k * mx), y2: in_(my + k * (span - mx)), class: 'sl-trend' })); }
    if (v.value && !one) svg.append(s('path', { d, class: 'sl-line' }));
    const bar = s('line', { y1: T, y2: H - B, class: 'sl-bar', visibility: 'hidden' }), dot = s('circle', { r: 6, class: 'sl-dot', visibility: 'hidden' }); svg.append(bar, dot);
    const move = e => { const px = e.clientX - svg.getBoundingClientRect().left, i = xy.reduce((a, q, j) => Math.abs(q[0] - px) < Math.abs(xy[a][0] - px) ? j : a, 0); for (const el of [bar, dot]) el.setAttribute('visibility', 'visible'); bar.setAttribute('x1', xy[i][0]); bar.setAttribute('x2', xy[i][0]); dot.setAttribute('cx', xy[i][0]); dot.setAttribute('cy', xy[i][1]); tell(`${full(pts[i])} : ${hm(Math.round(pts[i].min))}${v.by === 'day' ? '' : ` en moyenne, ${pts[i].n} ${pts[i].n > 1 ? 'nuits' : 'nuit'}`}`); };
    svg.onpointerdown = move; svg.onpointermove = move;
    tell(one ? `${full(pts[0])} : ${hm(Math.round(mean))}. La courbe se trace à partir de deux points.` : `Moyenne : ${hm(Math.round(mean))}. Touche la courbe pour le détail.`);
  });
  const keys = h('div', { class: 'keys', role: 'group', 'aria-label': 'Afficher sur la courbe' }, [['value', 'Valeur'], ['goal', 'Objectif'], ['trend', 'Tendance'], ['smooth', 'Lissage']].map(([k, n]) => h('button', { class: 'key k-' + k, 'aria-pressed': String(v[k]), onClick: () => set({ [k]: !v[k] }) }, h('i', null), n)));
  return h('section', { class: 'card' }, head, plot, keys, more);
}
function adaptive() {
  if (S.noNum()) return null;
  const p = S.profile(), t = S.calcTarget(); if (t.none) return null;
  const r = C.adaptive({ weights: S.weights(), days: S.closedDays(), prev: t.tdee, theory: t.theory, today: S.today() });
  const recent = p.tdeeAt && C.diffDays(p.tdeeAt, S.today()) < 7;
  const body = `D'après tes 28 derniers jours, ta dépense réelle serait proche de ${fmt(r.obs)} kcal par jour.`;
  // Rien à afficher tant qu'il n'y a pas une vraie proposition.
  if (!r.ok || recent) return null;
  return h('section', { class: 'card' }, h('h2', null, 'Affiner ma cible'), h('p', { class: 'hint' }, body), btn('Proposer une nouvelle cible', async () => {
    const np = { ...p, tdee: r.next, tdeeAt: S.today() }, nt = S.calcTarget(np);
    if (await ask('Nouvelle cible', `Ta cible passerait de ${fmt(S.targetFor(S.today())?.kcal)} à ${fmt(nt.kcal)} kcal par jour.`, 'Adopter')) { db.put('profile', np); S.saveTarget(nt); toast('Cible ajustée'); }
  }, ''));
}
export const view = () => [h('h1', null, 'Stats'), rankRow(), figures(), calendar(), bars(), radar(), sleepCard(), adaptive()];
