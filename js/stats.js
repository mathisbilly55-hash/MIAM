// MIAM - onglet Stats.
import { h, s, icon, btn, iconBtn, sheet, fmt, fmtDay, cap, toast, ask, seg } from './ui.js';
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import * as A from './add.js';

const go = day => { S.ui.day = day; S.ui.tab = 'journal'; document.dispatchEvent(new Event('miam')); };
function status(day, kcal) {
  if (!S.isClosed(day)) return kcal.has(day) ? 'part' : 'none';
  const t = S.targetFor(day);
  return t && !S.noNum() && Math.abs((kcal.get(day) || 0) - t.kcal) <= .1 * t.kcal ? 'near' : 'done';
}
function calendar() {
  const t = S.today(), m = S.ui.month || t.slice(0, 7), [Y, M] = m.split('-').map(Number), n = new Date(Y, M, 0).getDate(), lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7, kcal = S.kcalByDay();
  const move = d => { const x = new Date(Y, M - 1 + d, 1); S.ui.month = C.dayStr(x).slice(0, 7); document.dispatchEvent(new Event('miam')); };
  const cells = Array.from({ length: n }, (_, i) => {
    const day = `${m}-${C.pad(i + 1)}`, fut = day > t, st = fut ? 'fut' : status(day, kcal);
    const words = { near: 'clôturée, proche de la cible', done: 'clôturée', part: 'commencée', none: 'sans saisie', fut: 'à venir' }[st];
    return h('button', { class: `cell c-${st}${day === t ? ' now' : ''}`, disabled: fut, 'aria-label': `${i + 1} ${fmtDay(C.toDate(day), { month: 'long' })} : ${words}`, onClick: () => go(day) }, h('span', null, i + 1), st === 'near' ? icon('check', 14) : null);
  });
  const past = Array.from({ length: n }, (_, i) => `${m}-${C.pad(i + 1)}`).filter(d => d <= t), done = past.filter(S.isClosed), near = done.filter(d => status(d, kcal) === 'near');
  return h('section', { class: 'card' }, h('header', { class: 'cal-h' }, iconBtn('left', 'Mois précédent', () => move(-1)), h('h2', null, cap(fmtDay(new Date(Y, M - 1, 1), { month: 'long', year: 'numeric' }))), iconBtn('right', 'Mois suivant', () => move(1))),
    h('div', { class: 'cal' }, ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => h('span', { class: 'cal-d', 'aria-hidden': 'true' }, x)), Array.from({ length: lead }, () => h('span')), cells),
    h('p', { class: 'legend' }, S.noNum() ? null : h('span', null, h('i', { class: 'k c-near' }, icon('check', 10)), 'proche de la cible'), h('span', null, h('i', { class: 'k c-done' }), 'clôturée'), h('span', null, h('i', { class: 'k c-part' }), 'commencée')),
    past.length ? h('p', { class: 'hint' }, `${done.length} ${done.length > 1 ? 'jours clôturés' : 'jour clôturé'} sur ${past.length}` + (S.noNum() || !done.length ? '.' : `, dont ${near.length} à 10 % près de la cible.`)) : null);
}
const avg = n => { const from = C.addDays(S.today(), -n), l = S.notedDays().filter(d => d.day > from); return l.length ? { kcal: l.reduce((a, d) => a + d.kcal, 0) / l.length, p: l.reduce((a, d) => a + S.totals(d.day).p, 0) / l.length, n: l.length } : null; };
function figures() {
  const st = C.streak(S.closedSet(), S.today()), a7 = avg(7), a28 = avg(28), tg = S.targetFor(S.today());
  return h('section', { class: 'figs' }, S.safe().streaks ? h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, st, h('small', null, st > 1 ? ' jours' : ' jour')), h('p', { class: 'hint' }, 'Série de saisie, un joker par mois')) : null,
    S.noNum() ? null : [h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, fmt(S.dayKcal(S.today())), h('small', null, ' kcal')), h('p', { class: 'hint' }, tg ? `Aujourd'hui, cible ${fmt(tg.kcal)}` : 'Aujourd\'hui')), a7 ? h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, fmt(a7.kcal), h('small', null, ' kcal')), h('p', { class: 'hint' }, `Moyenne sur 7 jours${tg && Math.abs(a7.kcal - tg.kcal) <= .1 * tg.kcal ? ', proche de ta cible' : ''}`)) : null,
      a28 ? h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, fmt(a28.kcal), h('small', null, ' kcal')), h('p', { class: 'hint' }, `Moyenne sur 28 jours, ${fmt(a28.p)} g de protéines`)) : null]);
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
  const k = S.kcalByDay(), t = S.today(), days = Array.from({ length: 14 }, (_, i) => C.addDays(t, i - 13)), tg = S.targetFor(t);
  if (!days.some(d => k.get(d))) return h('section', { class: 'card' }, h('h2', null, 'Calories sur 14 jours'), h('p', { class: 'empty' }, 'Note un repas : il apparaît ici tout de suite.'));
  return h('section', { class: 'card' }, h('h2', null, 'Calories sur 14 jours'), tg ? h('p', { class: 'hint' }, `En pointillés, ta cible de ${fmt(tg.kcal)} kcal`) : null, chart(168, 'Calories notées par jour sur 14 jours', (svg, W, H, tell) => {
    const T = 20, B = 22, max = Math.max(tg?.kcal || 0, ...days.map(d => k.get(d) || 0)) * 1.05, step = W / 14, w = Math.min(18, step - 4), y = v => T + (H - T - B) * (1 - v / max);
    svg.append(s('line', { x1: 0, x2: W, y1: H - B, y2: H - B, class: 'ax' }));
    const marks = [];
    days.forEach((d, i) => {
      const v = k.get(d) || 0, x = i * step + (step - w) / 2, b = y(0), tp = y(v), r = Math.min(4, (b - tp) / 2);
      const m = v ? s('path', { d: `M${x} ${b}V${tp + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z`, class: 'col' + (d === t ? ' now' : '') }) : s('circle', { cx: x + w / 2, cy: b - 4, r: 1.5, class: 'ax-t' });
      svg.append(m); marks.push(m);
      if (i % 4 === 1 || (i === 13 && W > 300)) svg.append(s('text', { x: x + w / 2, y: H - 6, 'text-anchor': i === 13 ? 'end' : 'middle', class: 'ax-t' }, i === 13 ? 'auj.' : short(d)));
      svg.append(s('rect', { x: i * step, y: 0, width: step, height: H, fill: 'transparent', onClick: () => hit(i), onPointerenter: () => hit(i) }));
    });
    const hit = i => { marks.forEach((m, j) => m.classList.toggle('hi', j === i)); tell(`${cap(fmtDay(C.toDate(days[i]), { weekday: 'long', day: 'numeric', month: 'long' }))} : ${fmt(k.get(days[i]) || 0)} kcal`); };
    if (tg) svg.append(s('line', { x1: 0, x2: W, y1: y(tg.kcal), y2: y(tg.kcal), class: 'goal' }));
    tell('Touche une barre pour voir le détail.');
  }));
}
function weightCard() {
  if (S.noNum()) return null;
  const all = S.weights(), pts = all.slice(-90);
  const list = () => { const box = h('div'); const draw = () => box.replaceChildren(...S.weights().reverse().map(w => h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: () => { sh.close(); A.openWeight(w.day); } }, h('span', { class: 'food-t' }, cap(fmtDay(C.toDate(w.day), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))), `${fmt(w.kg, 1)} kg`), iconBtn('trash', 'Supprimer', () => { db.del('weights', w.id); draw(); toast('Pesée supprimée', 'Annuler', () => { db.put('weights', w); draw(); }); })))); draw(); const sh = sheet({ title: 'Toutes les pesées', full: true, body: box }); };
  const head = h('header', { class: 'cal-h' }, h('h2', null, 'Poids'), btn('Pesée', () => A.openWeight(S.today()), 'small', 'plus'));
  if (!pts.length) return h('section', { class: 'card' }, head, h('p', { class: 'empty' }, 'Ajoute une pesée : elle apparaît ici tout de suite.'));
  const one = pts.length === 1;
  const tr = C.trend(pts), d = tr.at(-1).kg - tr[0].kg;
  return h('section', { class: 'card' }, head, h('p', { class: 'fv' }, fmt(pts.at(-1).kg, 1), h('small', null, ' kg')), h('p', { class: 'hint' }, one ? `Première pesée, le ${short(pts[0].day)}` : `Tendance : ${d > 0 ? '+' : d < 0 ? '-' : ''}${fmt(Math.abs(d), 1)} kg depuis le ${short(pts[0].day)}`),
    chart(190, `Poids du ${short(pts[0].day)} au ${short(pts.at(-1).day)}`, (svg, W, H, tell) => {
      const L = 34, R = 10, T = 12, B = 24, lo = Math.floor(Math.min(...pts.map(p => p.kg)) - .5), hi = Math.ceil(Math.max(...pts.map(p => p.kg)) + .5), span = Math.max(1, C.diffDays(pts[0].day, pts.at(-1).day));
      const x = day => one ? L + (W - L - R) / 2 : L + (W - L - R) * C.diffDays(pts[0].day, day) / span, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), st = Math.max(1, Math.ceil((hi - lo) / 4));
      for (let v = lo; v <= hi; v += st) svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'ax' }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'ax-t' }, v));
      if (one) svg.append(s('text', { x: x(), y: H - 6, 'text-anchor': 'middle', class: 'ax-t' }, short(pts[0].day)));
      else svg.append(s('text', { x: L, y: H - 6, class: 'ax-t' }, short(pts[0].day)), s('text', { x: W - R, y: H - 6, 'text-anchor': 'end', class: 'ax-t' }, short(pts.at(-1).day)));
      pts.forEach(p => svg.append(s('circle', { cx: x(p.day), cy: y(p.kg), r: one ? 6 : 3, class: one ? 'pt one' : 'pt' })));
      if (!one) svg.append(s('path', { d: 'M' + tr.map(p => `${x(p.day).toFixed(1)} ${y(p.kg).toFixed(1)}`).join('L'), class: 'ln' }));
      const cur = s('circle', { r: 0, class: 'cur' }); svg.append(cur);
      const at = e => { const b = svg.getBoundingClientRect(), px = e.clientX - b.left; const i = pts.reduce((a, p, j) => Math.abs(x(p.day) - px) < Math.abs(x(pts[a].day) - px) ? j : a, 0); cur.setAttribute('r', 6); cur.setAttribute('cx', x(pts[i].day)); cur.setAttribute('cy', y(pts[i].kg)); tell(`${short(pts[i].day)} : ${fmt(pts[i].kg, 1)} kg, tendance ${fmt(tr[i].kg, 1)} kg`); };
      svg.onpointermove = at; svg.onpointerdown = at;
      tell(one ? 'La ligne de tendance commence à la pesée d\'un deuxième jour.' : 'Points : pesées. Ligne : tendance.');
    }), h('button', { class: 'link', onClick: list }, 'Voir toutes les pesées'));
}
const hm = m => `${Math.floor(m / 60)} h ${C.pad(Math.round(m) % 60)}`;
const PERIODS = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']];
function sleepCard() {
  const all = S.sleeps(), t = S.today(), v = { by: 'day', value: true, goal: true, trend: false, smooth: true, ...(db.settings().sleepView || {}) };
  const set = patch => db.saveSettings({ sleepView: { ...v, ...patch } });
  const list = () => { const box = h('div'); const draw = () => box.replaceChildren(...S.sleeps().reverse().map(w => h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: () => { sh.close(); A.openSleep(w.day); } }, h('span', { class: 'food-t' }, cap(fmtDay(C.toDate(w.day), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))), hm(w.min)), iconBtn('trash', 'Supprimer', () => { db.del('sleep', w.id); draw(); toast('Nuit supprimée', 'Annuler', () => { db.put('sleep', w); draw(); }); })))); draw(); const sh = sheet({ title: 'Toutes les nuits', full: true, body: box }); };
  const head = h('header', { class: 'cal-h' }, h('h2', null, 'Sommeil'), btn('Nuit', () => A.openSleep(t), 'small', 'plus'));
  const tabs = seg(PERIODS, v.by, by => set({ by }), 'Période'), more = all.length ? h('button', { class: 'link', onClick: list }, 'Voir toutes les nuits') : null;
  const pts = C.sleepGroups(all, v.by, t);
  if (!pts.length) return h('section', { class: 'card' }, head, all.length ? tabs : null, h('p', { class: 'empty' }, all.length ? 'Aucune nuit notée sur les 14 derniers jours.' : 'Objectif : 7 à 8 h. Note une nuit : elle apparaît ici tout de suite.'), more);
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
  return h('section', { class: 'card' }, head, tabs, plot, keys, more);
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
export const view = () => [h('h1', null, 'Stats'), figures(), calendar(), bars(), weightCard(), sleepCard(), adaptive()];
