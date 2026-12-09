// MIAM - onglet Journal.
import { h, s, icon, btn, iconBtn, sheet, toast, fmt, fmtDay, cap, buzz, row, framed } from './ui.js';
import { cfg } from './sync.js';
import { reached } from './gold.js';
import { tick } from './sfx.js';
import { thumb } from './photo.js';
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import * as A from './add.js';

export function dayLabel(day) {
  const n = C.diffDays(S.today(), day);
  return n === 0 ? 'Aujourd\'hui' : n === -1 ? 'Hier' : n === 1 ? 'Demain' : cap(fmtDay(C.toDate(day), { weekday: 'long', day: 'numeric', month: 'long' }));
}
/* La barre croquée : ce qui reste est jaune, chaque repas en mange un bout. */
export function biteBar(left, label) {
  const W = 320, H = 34, x = Math.max(0, Math.min(1, left)) * W, r = 7.5;
  const svg = s('svg', { class: 'bite', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  svg.append(s('defs', null, s('clipPath', { id: 'bar-r' }, s('rect', { x: 0, y: 0, width: W, height: H, rx: 11 })),
    s('mask', { id: 'bar-m' }, s('rect', { x: 0, y: 0, width: x, height: H, fill: '#fff' }), ...(left < 1 && left > 0 ? [1, 12, 23, 33].map((y, i) => s('circle', { cx: x + (i % 2 ? 1.5 : -.5), cy: y, r, fill: '#000' })) : []))),
    s('rect', { x: 0, y: 0, width: W, height: H, rx: 11, class: 'bite-bg' }), s('g', { 'clip-path': 'url(#bar-r)' }, s('rect', { x: 0, y: 0, width: W, height: H, class: 'bite-fg', mask: 'url(#bar-m)' })));
  if (left < .95 && left > 0.02) svg.append(s('circle', { cx: x + 12, cy: 9, r: 2, class: 'bite-fg' }), s('circle', { cx: x + 17, cy: 21, r: 1.4, class: 'bite-fg' }), s('circle', { cx: x + 9, cy: 27, r: 1.2, class: 'bite-fg' }));
  return svg;
}
// La jauge est toujours là. Sans cible personnelle, elle suit le repère des étiquettes européennes (2 000 kcal) ;
// sans chiffres ou sans cible possible, elle avance avec les repas notés.
const REF = 2000;
function mealBar(day) { const n = S.MEALS.filter(m => S.entriesOf(day, m[0]).length).length; return biteBar(n / 4, `${n} repas notés sur 4`); }
function hero(day) {
  const t = S.totals(day), tg = S.targetFor(day);
  if (S.noNum()) { const n = S.entriesOf(day).length; return h('section', { class: 'hero' }, h('p', { class: 'hero-t' }, n ? `${n} ${n > 1 ? 'aliments notés' : 'aliment noté'}` : 'Rien de noté pour l\'instant'), mealBar(day)); }
  if (!tg) return h('section', { class: 'hero' }, h('p', { class: 'hero-n' }, fmt(t.kcal)), h('p', { class: 'hero-t' }, 'kcal notées', S.safe().canTarget ? h('span', null, `repère général : ${fmt(REF)}`) : null), S.safe().canTarget ? biteBar(1 - t.kcal / REF, `${fmt(t.kcal)} kcal notées, repère général de ${fmt(REF)} kcal`) : mealBar(day), macroRow(t, null), S.safe().canTarget ? btn('Calculer ma cible', () => import('./profile.js').then(m => m.openBody()), '', 'target') : null);
  const left = Math.round(tg.kcal - t.kcal);
  const label = left >= 0 ? `Il reste ${fmt(left)} kcal sur ${fmt(tg.kcal)}` : `${fmt(-left)} kcal au-dessus de la cible de ${fmt(tg.kcal)}`;
  return h('section', { class: 'hero' }, h('p', { class: 'hero-n' + (left < 0 ? ' over' : '') }, (left < 0 ? '+' : '') + fmt(Math.abs(left))), h('p', { class: 'hero-t' }, left >= 0 ? 'kcal restantes' : 'kcal au-dessus de ta cible', h('span', null, `${fmt(t.kcal)} sur ${fmt(tg.kcal)}`)), biteBar(left / tg.kcal, label), macroRow(t, tg));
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
  const q = e.n ? 'Ajout rapide' : `${fmt(e.qty, 2)} ${e.unit}${e.unit !== 'g' && e.unit !== 'ml' ? `, ${fmt(e.grams)} ${e.base || 'g'}` : ''}${e.brand && e.brand !== 'Recette' ? `, ${e.brand}` : ''}`;
  const b = h('button', { class: 'entry-b' }, e.foodId?.startsWith('rec:') ? thumb('rec-' + e.foodId.slice(4)) : null, h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, e.name), h('span', { class: 'hint' }, q)), S.noNum() ? null : h('span', { class: 'food-k' }, fmt(n.kcal)));
  const el = h('div', { class: 'entry' }, h('span', { class: 'entry-x', 'aria-hidden': 'true' }, icon('trash', 20)), b);
  let x0 = null, y0, dx = 0, moved = false, hold = 0;
  const reset = () => { clearTimeout(hold); x0 = null; b.style.transform = ''; b.classList.remove('drag'); };
  b.addEventListener('pointerdown', ev => { x0 = ev.clientX; y0 = ev.clientY; dx = 0; moved = false; hold = setTimeout(() => { if (x0 !== null && !moved) { moved = true; reset(); buzz(20); moveEntry(e); } }, 550); });
  b.addEventListener('pointermove', ev => {
    if (x0 === null) return;
    const ddx = ev.clientX - x0;
    if (!moved && Math.abs(ev.clientY - y0) > 10) return reset();
    if (!moved && Math.abs(ddx) > 10) { moved = true; clearTimeout(hold); b.classList.add('drag'); try { b.setPointerCapture(ev.pointerId); } catch { /* sans gravité */ } }
    if (moved) { dx = Math.min(0, ddx); b.style.transform = `translateX(${dx}px)`; }
  });
  b.addEventListener('pointerup', () => { const del = dx < -90; reset(); if (del) A.removeEntry(e); });
  b.addEventListener('pointercancel', reset);
  b.addEventListener('contextmenu', ev => ev.preventDefault());
  b.addEventListener('click', ev => { if (moved) { ev.preventDefault(); moved = false; return; } A.editEntry(e); });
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
    h('div', { class: 'meal-f' }, h('button', { class: 'link', onClick: () => A.openAdd({ meal: id, day }) }, icon('plus', 18), 'Ajouter'), y.length ? h('button', { class: 'link dim', onClick: () => A.copyEntries(y, id, day) }, icon('copy', 18), day === S.today() ? 'Copier hier' : 'Copier la veille') : null));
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
