// MIAM - onglet Journal.
import { h, s, icon, btn, iconBtn, sheet, toast, fmt, fmtDay, cap, buzz, row, framed , swipeOut } from './ui.js';
import { cfg } from './sync.js';
import { reached } from './gold.js';
import { tick, crunch } from './sfx.js';
import { thumb } from './photo.js';
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import * as A from './add.js';

export function dayLabel(day) {
  const n = C.diffDays(S.today(), day);
  return n === 0 ? 'Aujourd\'hui' : n === -1 ? 'Hier' : n === 1 ? 'Demain' : cap(fmtDay(C.toDate(day), { weekday: 'long', day: 'numeric', month: 'long' }));
}
/* La jauge : vide et grise au réveil, elle se remplit d'orange à chaque repas, croquée bouchée après bouchée.
   Le bout droit est coupé en biais. Quand un aliment s'ajoute, elle avance en quatre coups de mâchoire. */
const GW = 320, GH = 34, CUT = 16, TRACK = `M11 0H${GW}L${GW - CUT} ${GH}H11A11 11 0 0 1 0 ${GH - 11}V11A11 11 0 0 1 11 0z`;
let shown = null, gid = 0;
// Position du front orange : la coupe en biais est suivie pour que la jauge pleine épouse le bout.
const frontX = f => Math.max(0, Math.min(1, f)) * GW;
function paintBar(svg, f, jaw = 0) {
  const x = frontX(f), full = f >= .999, m = svg.querySelector('mask'), fill = svg.querySelector('.bite-fg'), cr = svg.querySelector('.bite-cr');
  // Morsures : trois creux arrondis dans le bord avant, plus profonds quand la mâchoire se referme.
  const r = 7 + jaw * 2.5;
  m.replaceChildren(s('rect', { x: 0, y: 0, width: full ? GW : x, height: GH, fill: '#fff' }), ...(full || x < 4 ? [] : [6, 17, 28].map((y, i) => s('circle', { cx: x + r * .35 + (i % 2 ? 2 : 0), cy: y, r, fill: '#000' }))));
  fill.classList.toggle('over', f > 1.001);
  cr.replaceChildren(...(full || x < 6 || x > GW - 26 ? [] : [[10, 9, 2], [16, 22, 1.5], [7, 28, 1.2]].map(([dx, y, rr]) => s('circle', { cx: x + dx + jaw * 4, cy: y - jaw * 3, r: rr }))));
}
export function biteBar(fill, label, key = '') {
  const id = 'g' + (++gid), svg = s('svg', { class: 'bite', viewBox: `0 0 ${GW} ${GH}`, role: 'img', 'aria-label': label });
  svg.append(s('defs', null, s('clipPath', { id: id + 'c' }, s('path', { d: TRACK })), s('mask', { id: id + 'm' })),
    s('path', { d: TRACK, class: 'bite-bg' }), s('g', { 'clip-path': `url(#${id}c)` }, s('rect', { x: 0, y: 0, width: GW, height: GH, class: 'bite-fg', mask: `url(#${id}m)` })), s('g', { class: 'bite-cr' }));
  // Un nouvel affichage pendant l'animation la reprend là où elle en est, sans la recommencer.
  if (shown?.key === key && shown.run && Math.abs(shown.to - fill) < .002) { shown.svg = svg; paintBar(svg, shown.f); return svg; }
  const from = shown?.key === key ? shown.f : fill;
  shown = { key, f: from, to: fill, svg, run: false };
  paintBar(svg, from);
  if (Math.abs(fill - from) > .002 && !matchMedia('(prefers-reduced-motion: reduce)').matches) chomp(from, fill);
  else shown.f = fill;
  return svg;
}
// Quatre bouchées : la jauge avance d'un coup sec, la mâchoire se referme, une miette tombe, puis une courte pause.
function chomp(a, b) {
  const up = b > a, n = up ? 4 : 1, len = up ? 1700 : 450, t0 = performance.now(), me = shown; let k = -1;
  me.run = true;
  const step = now => {
    if (shown !== me) return;
    const svg = me.svg;
    const p = Math.min(1, (now - t0) / len), i = Math.min(n - 1, Math.floor(p * n)), u = p * n - i;
    const e = up ? (i + Math.min(1, u / .35) ** .6) / n : 1 - (1 - p) ** 3, f = a + (b - a) * e, jaw = up ? Math.max(0, 1 - Math.abs(u - .3) / .3) : 0;
    if (up && i !== k) { k = i; crunch(i); }
    me.f = f; paintBar(svg, f, jaw);
    if (p < 1) requestAnimationFrame(step); else { me.f = b; me.run = false; paintBar(svg, b); }
  };
  requestAnimationFrame(step);
}
// La jauge est toujours là. Sans cible personnelle, elle suit le repère des étiquettes européennes (2 000 kcal) ;
// sans chiffres ou sans cible possible, elle avance avec les repas notés.
const REF = 2000;
function mealBar(day) { const n = S.MEALS.filter(m => S.entriesOf(day, m[0]).length).length; return biteBar(n / 4, `${n} repas notés sur 4`, day); }
function hero(day) {
  const t = S.totals(day), tg = S.targetFor(day);
  if (S.noNum()) { const n = S.entriesOf(day).length; return h('section', { class: 'hero' }, h('p', { class: 'hero-t' }, n ? `${n} ${n > 1 ? 'aliments notés' : 'aliment noté'}` : 'Rien de noté pour l\'instant'), mealBar(day)); }
  if (!tg) return h('section', { class: 'hero' }, h('p', { class: 'hero-n' }, fmt(t.kcal)), h('p', { class: 'hero-t' }, 'kcal notées', S.safe().canTarget ? h('span', null, `repère général : ${fmt(REF)}`) : null), S.safe().canTarget ? biteBar(t.kcal / REF, `${fmt(t.kcal)} kcal notées, repère général de ${fmt(REF)} kcal`, day) : mealBar(day), macroRow(t, null), S.safe().canTarget ? btn('Calculer ma cible', () => import('./profile.js').then(m => m.openBody()), '', 'target') : null);
  const left = Math.round(tg.kcal - t.kcal);
  const label = left >= 0 ? `Il reste ${fmt(left)} kcal sur ${fmt(tg.kcal)}` : `${fmt(-left)} kcal au-dessus de la cible de ${fmt(tg.kcal)}`;
  return h('section', { class: 'hero' }, h('p', { class: 'hero-n' + (left < 0 ? ' over' : '') }, (left < 0 ? '+' : '') + fmt(Math.abs(left))), h('p', { class: 'hero-t' }, left >= 0 ? 'kcal restantes' : 'kcal au-dessus de ta cible', h('span', null, `${fmt(t.kcal)} sur ${fmt(tg.kcal)}`)), biteBar(t.kcal / tg.kcal, label, day), macroRow(t, tg));
}
function macroRow(t, tg) {
  return h('div', { class: 'macros' }, [['p', 'Protéines'], ['c', 'Glucides'], ['f', 'Lipides']].map(([k, n]) => h('div', { class: 'macro m-' + k + (reached(t, tg, k) ? ' gold' : '') }, h('p', null, n), h('p', { class: 'mv' }, h('span', null, fmt(t[k])), t.missing[k] ? '*' : null, h('small', null, tg ? ` / ${fmt(tg[k])} g` : ' g')), tg ? h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, t[k] / Math.max(1, tg[k]) * 100) + '%' } })) : null)),
    Object.keys(t.missing).some(k => 'pcf'.includes(k)) ? h('p', { class: 'hint wide' }, '* Total incomplet : certains aliments n\'ont pas cette valeur.') : null);
}

/* ---------- Jeûne ---------- */
const hm = ms => { const m = Math.max(0, Math.floor(ms / 6e4)); return `${Math.floor(m / 60)} h ${C.pad(m % 60)}`; };
const clock = d => fmtDay(d, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
export const fastNow = () => db.all('fasts').find(f => f.status === 'on');
function fastText(f) {
  const el = Date.now() - new Date(f.start), end = new Date(new Date(f.start).getTime() + f.hours * 36e5), rest = end - Date.now();
  return { t: hm(el), d: rest > 0 ? `Encore ${hm(rest)}, jusqu'à ${clock(end)}` : `Durée de ${f.hours} h atteinte`, p: Math.min(100, el / (f.hours * 36e5) * 100) };
}
function fastCard() {
  const p = S.profile(); if (!p.fasting || !S.safe().canFast) return null;
  const f = fastNow();
  if (!f) return h('section', { class: 'card water' }, h('div', { class: 'card-b' }, h('span', { class: 'wi' }, icon('clock')), h('span', { class: 'wt' }, h('span', null, 'Jeûne'), h('span', { class: 'hint' }, `${p.fastHours || 14} h prévues`))), h('button', { class: 'chip', onClick: () => db.put('fasts', { day: S.today(), hours: p.fastHours || 14, start: new Date().toISOString(), end: null, status: 'on' }) }, 'Démarrer'));
  const x = fastText(f);
  return h('section', { class: 'card water' }, h('button', { class: 'card-b', onClick: () => openFast(f) }, h('span', { class: 'wi' }, icon('clock')), h('span', { class: 'wt' }, h('span', { 'data-fast': 't' }, `Jeûne : ${x.t}`), h('span', { class: 'hint', 'data-fast': 'd' }, x.d), h('span', { class: 'bar' }, h('i', { style: { width: x.p + '%' } })))),
    h('button', { class: 'chip', onClick: () => stopFast(f) }, 'Arrêter'));
}
export function tickFast() { const f = fastNow(), a = document.querySelector('[data-fast=t]'); if (f && a) { const x = fastText(f); a.textContent = `Jeûne : ${x.t}`; document.querySelector('[data-fast=d]').textContent = x.d; } }
function stopFast(f) { db.put('fasts', { ...f, end: new Date().toISOString(), status: 'done' }); toast('Jeûne arrêté', 'Annuler', () => db.put('fasts', f)); }
function openFast(f) {
  const d = new Date(f.start), v = `${C.dayStr(d)}T${C.pad(d.getHours())}:${C.pad(d.getMinutes())}`, i = h('input', { type: 'datetime-local', class: 'in', value: v, 'aria-label': 'Heure de début' });
  const sh = sheet({ title: 'Corriger le début du jeûne', body: [i, h('p', { class: 'hint' }, 'Le passage vers l\'utilisation des graisses survient en général entre 12 et 36 h de jeûne, selon les personnes.')], foot: btn('Enregistrer', () => { const n = new Date(i.value); if (Number.isNaN(+n) || n > new Date()) return i.focus(); db.put('fasts', { ...f, start: n.toISOString(), day: C.dayStr(n) }); sh.close(); }, 'primary') });
}

/* ---------- Lignes du journal ---------- */
function entryRow(e) {
  const n = S.nutr(e);
  const L = v => `${fmt(v / 1000, 2)} L`, liq = e.base === 'ml';
  const q = e.n ? 'Ajout rapide' : `${liq && e.unit === 'ml' ? L(e.grams) : `${fmt(e.qty, 2)} ${e.unit}`}${e.unit !== 'g' && e.unit !== 'ml' && e.unit !== 'L' ? `, ${liq ? L(e.grams) : `${fmt(e.grams)} ${e.base || 'g'}`}` : ''}${e.brand && e.brand !== 'Recette' ? `, ${e.brand}` : ''}`;
  const odd = !S.noNum() && !e.n && C.impossible(e.per);
  const b = h('button', { class: 'entry-b' }, e.foodId?.startsWith('rec:') ? thumb('rec-' + e.foodId.slice(4)) : null, h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, e.name), h('span', { class: 'hint' }, q), odd ? h('span', { class: 'odd' }, icon('info', 14), 'Valeurs impossibles, touche pour corriger') : null), S.noNum() ? null : h('span', { class: 'food-k' }, fmt(n.kcal)));
  const el = swipeOut(h('div', { class: 'entry' }, b), b, () => A.removeEntry(e), () => moveEntry(e));
  b.addEventListener('click', () => A.editEntry(e));
  return el;
}
function moveEntry(e) {
  const sh = sheet({ title: 'Déplacer vers', body: S.MEALS.filter(m => m[0] !== e.meal).map(([id, n]) => row(null, n, null, () => { db.put('entries', { ...e, meal: id }); sh.close(); toast(`Déplacé vers ${n.toLowerCase()}`); })) });
}
function mealMenu(id, name, list) {
  const go = f => () => { sh.close(); f(); };
  const sh = sheet({ title: name, body: [row('copy', 'Copier vers un autre jour', null, go(() => A.copyTo(list, id))), row('star', 'Enregistrer comme repas type', 'Pour l\'ajouter ensuite en un appui', go(() => A.saveTemplate(list))),
    row('trash', 'Vider ce repas', null, go(() => { list.forEach(e => db.del('entries', e.id)); toast('Repas vidé', 'Annuler', () => list.forEach(e => db.put('entries', e))); }))] });
}
function mealCard([id, name], day) {
  const list = S.entriesOf(day, id), n = C.sum(list.map(S.nutr)), yd = C.addDays(day, -1), y = list.length ? [] : S.entriesOf(yd, id);
  return h('section', { class: 'card meal' }, h('header', null, h('h2', null, name), list.length ? [S.noNum() ? null : h('span', { class: 'meal-k' }, fmt(n.kcal), h('small', null, ' kcal')), iconBtn('dots', `Options : ${name}`, () => mealMenu(id, name, list))] : null),
    list.length && !S.noNum() ? h('p', { class: 'hint meal-m' }, A.macroLine(n)) : null, list.map(entryRow),
    h('div', { class: 'meal-f' }, h('button', { class: 'link', onClick: e => { const r = e.currentTarget.getBoundingClientRect(); A.openAdd({ meal: id, day, from: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }); } }, icon('plus', 18), 'Ajouter'), y.length ? h('button', { class: 'link dim', onClick: () => A.copyEntries(y, id, day) }, icon('copy', 18), day === S.today() ? 'Copier hier' : 'Copier la veille') : null));
}
function banner(day) {
  const st = db.settings(), y = C.addDays(S.today(), -1);
  if (!db.status.durable) return note('Cet appareil ne permet pas d\'enregistrer. Tes données disparaîtront à la fermeture.');
  if (day === S.today() && !S.isClosed(y) && S.entriesOf(y).length && st.skipClose !== y) return note('La journée d\'hier n\'est pas clôturée.', 'Voir', () => { S.ui.day = y; document.dispatchEvent(new Event('miam')); }, () => db.saveSettings({ skipClose: y }));
  if (!cfg() && !framed && st.skipAuto !== S.today().slice(0, 7) && S.entriesOf(S.today()).length) return note('Sauvegarde automatique à activer, une seule fois.', 'Activer', () => import('./profile.js').then(m => m.openSync()), () => db.saveSettings({ skipAuto: S.today().slice(0, 7) }));
  if (S.safe().answered || S.profile().sex) {
    const c = [1, 2, 3, 4, 5, 6, 7].map(i => C.addDays(S.today(), -i)).filter(S.isClosed).map(day => ({ kcal: S.dayKcal(day) })).filter(d => d.kcal > 0), t = S.calcTarget();
    if (c.length >= 7 && t.mb && c.reduce((a, d) => a + d.kcal, 0) / c.length < t.mb && st.skipLow !== S.today().slice(0, 7)) return note('Tes saisies semblent incomplètes ou basses cette semaine. Si ce n\'est pas un oubli, parles-en à un professionnel de santé.', null, null, () => db.saveSettings({ skipLow: S.today().slice(0, 7) }));
  }
  return null;
}
const note = (t, label, fn, skip) => h('div', { class: 'note bar-note' }, icon('info', 18), h('span', null, t), label ? h('button', { class: 'link', onClick: fn }, label) : null, skip ? iconBtn('close', 'Masquer', skip, 'sm') : null);

/* ---------- Frise des jours : elle roule sous le doigt, un cran par jour ---------- */
const LET = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], say = () => document.dispatchEvent(new Event('miam'));
let roll, days = [], idx = -1, built = '', rest = 0, title, sub, pick, head;
const w7 = () => roll.clientWidth / 7;
function mark(i) {
  roll.children[idx]?.classList.remove('sel'); idx = i; roll.children[i]?.classList.add('sel');
  const d = days[i]; title.textContent = dayLabel(d); sub.textContent = Math.abs(C.diffDays(S.today(), d)) < 2 ? cap(fmtDay(C.toDate(d), { weekday: 'long', day: 'numeric', month: 'long' })) : ''; sub.hidden = !sub.textContent; pick.value = d;
}
const jump = i => { mark(i); roll.scrollLeft = i * w7(); };
export function strip() {
  title = h('span'); sub = h('small');
  pick = h('input', { type: 'date', class: 'date-in', 'aria-label': 'Choisir un jour', onChange: e => { if (e.target.value) { S.ui.day = e.target.value; say(); } } });
  roll = h('div', { class: 'roll', role: 'group', 'aria-label': 'Jours' });
  roll.addEventListener('scroll', () => {
    if (!roll.clientWidth) return;
    const i = Math.max(0, Math.min(days.length - 1, Math.round(roll.scrollLeft / w7())));
    if (i !== idx) { mark(i); tick(); }
    clearTimeout(rest); rest = setTimeout(() => { rest = 0; if (days[idx] && days[idx] !== S.ui.day) { S.ui.day = days[idx]; say(); } }, 150);
  }, { passive: true });
  new ResizeObserver(() => { if (roll.clientWidth && idx >= 0) jump(idx); }).observe(roll);
  head = h('div', { class: 'day' }, title, sub, pick);
  return h('div', { class: 'strip noswipe' }, h('div', { class: 'week' }, h('div', { class: 'rollw' }, roll)));
}
export function syncStrip() {
  const t = S.today(), day = S.ui.day;
  if (built !== t || day < days[0] || day > days.at(-1)) {
    const from = C.addDays(day < t ? day : t, -90), to = C.addDays(day > t ? day : t, 7);
    days = Array.from({ length: C.diffDays(from, to) + 1 }, (_, i) => C.addDays(from, i)); built = t; idx = -1; clearTimeout(rest); rest = 0;
    roll.replaceChildren(...days.map((d, i) => h('button', { class: 'wd', onClick: () => roll.scrollTo({ left: i * w7(), behavior: 'smooth' }) }, h('span', { class: 'wl' }, LET[C.toDate(d).getDay()]), h('span', { class: 'wn' }, C.toDate(d).getDate()))));
  }
  days.forEach((d, i) => { const el = roll.children[i], ok = S.kept(d), c = 'wd' + (ok ? ' ok' : '') + (d === t ? ' now' : '') + (d > t ? ' fut' : '') + (i === idx ? ' sel' : ''); if (el.className !== c || !el.hasAttribute('aria-label')) { el.className = c; el.setAttribute('aria-label', cap(fmtDay(C.toDate(d), { weekday: 'long', day: 'numeric', month: 'long' })) + (ok ? S.noNum() ? ', repas notés' : ', calories respectées' : '')); } });
  const want = days.indexOf(day);
  if (!rest && want !== idx) jump(want); else if (idx >= 0) mark(idx);
}
export function view() {
  const day = S.ui.day, closed = S.isClosed(day), has = S.entriesOf(day).length > 0, future = day > S.today();
  return [head, banner(day), hero(day), day === S.today() ? fastCard() : null, S.MEALS.map(m => mealCard(m, day)),
    future ? null : h('div', { class: 'close-day' }, closed ? [h('p', null, icon('check', 20), 'Journée clôturée'), btn('Rouvrir', () => db.put('days', { ...db.get('days', day), id: day, closed: false }), 'ghost')]
      : [btn('Clôturer la journée', () => { db.put('days', { ...db.get('days', day), id: day, closed: true }); buzz(30); toast('Journée clôturée'); }, '', 'check'), h('p', { class: 'hint' }, has ? 'Quand tout est noté, clôture pour la compter dans tes statistiques.' : 'Rien de noté ce jour-là.')])];
}
