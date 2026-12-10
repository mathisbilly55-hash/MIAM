// MIAM - rangs, points et réussites. Tout est recalculé à partir du journal : chaque appareil trouve le même total.
import { h, s, icon, sheet, toast, fmt } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as C from './calc.js';
import { reached } from './gold.js';
import { gem, tick, evolve } from './sfx.js';
import { SITE } from './account.js';

// identifiant, nom, points pour l'obtenir, tolérance en %, couleur. Sous 100 points, pas encore de badge.
export const RANKS = [['fer', 'Fer', 100, 20, '#9aa0a8'], ['bronze', 'Bronze', 300, 18, '#cd7f4a'], ['argent', 'Argent', 600, 15, '#c3cbd4'], ['or', 'Or', 1100, 12, '#f2b705'],
  ['platine', 'Platine', 1800, 10, '#cfe3f2'], ['diamant', 'Diamant', 2500, 8, '#6ec8f0'], ['emeraude', 'Émeraude', 3300, 6, '#2fb866'], ['ruby', 'Ruby', 4300, 4, '#d8324e']];
export const rankAt = p => { let i = -1; while (i < RANKS.length - 1 && p >= RANKS[i + 1][2]) i++; return i; };
export const tolOf = r => r < 0 ? 20 : RANKS[r][3];
// Sans chiffres, ou avec un trouble alimentaire déclaré, il n'y a ni points ni rangs.
export const on = () => !S.noNum() && S.safe().streaks;

const ACH = [
  ['Nutrition et déficit calorique', [
    ['d500', 'Déficit de 500 kcal minimum sur 1 jour', 10, c => c.d500 >= 1, null, true],
    ['d300', 'Déficit de 300 kcal par jour minimum pendant 7 jours', 30, c => c.d300 >= 7, c => [c.d300, 7], true],
    ['d150', 'Déficit de 150 kcal par jour minimum pendant 30 jours', 50, c => c.d150 >= 30, c => [c.d150, 30], true],
    ['tol30', '30 jours d\'affilée proches de ta cible', 75, c => c.tol >= 30, c => [c.tol, 30]]]],
  ['Macronutriments', [
    ['p7', 'Remplir la jauge de protéines 7 jours d\'affilée', 30, c => c.p >= 7, c => [c.p, 7]],
    ['p30', 'Remplir la jauge de protéines 30 jours d\'affilée', 50, c => c.p >= 30, c => [c.p, 30]],
    ['all7', 'Valider les 3 jauges 7 jours d\'affilée', 40, c => c.all >= 7, c => [c.all, 7]]]],
  ['Sommeil et récupération', [
    ['s7', 'Dormir au moins 7 h pendant 7 jours d\'affilée', 15, c => c.s7 >= 7, c => [c.s7, 7]],
    ['s8', 'Dormir au moins 8 h pendant 7 jours d\'affilée', 30, c => c.s8 >= 7, c => [c.s8, 7]],
    ['s30', 'Dormir au moins 7 h pendant 30 jours d\'affilée', 50, c => c.s7 >= 30, c => [c.s7, 30]]]]];
// Les déficits ne comptent pas quand la perte de poids est déconseillée (profil santé).
const achList = () => ACH.map(([n, l]) => [n, l.filter(a => !a[5] || S.safe().canLose)]);

// Tolérance respectée : calories, protéines, glucides et lipides, chacun à ± X % de la cible.
const within = (t, tg, tol) => ['kcal', 'p', 'c', 'f'].every(k => tg[k] > 0 && Math.abs((t[k] || 0) - tg[k]) <= tg[k] * tol / 100);
// Journée corrigée après coup : ses points suivent la correction, mais la série (gains x1,25) reste celle du jour même.
// Avant la première modification d'un jour passé, on fige ce qui était noté à la fin de ce jour.
const sleepMin = d => db.get('sleep', d)?.min > 0 ? db.get('sleep', d).min : null;
function freeze(d) {
  if (!d || !/^\d{4}-\d\d-\d\d$/.test(d) || d >= S.today()) return;
  const x = db.get('days', d); if (x?.frozen) return;
  const t = S.totals(d);
  db.put('days', { ...(x || {}), id: d, frozen: { n: S.entriesOf(d).length, t: { kcal: t.kcal, p: t.p, c: t.c, f: t.f }, s: sleepMin(d) } });
}
db.beforeWrite((st, rec, old) => { if (st === 'entries') { freeze(rec?.day); if (old?.day !== rec?.day) freeze(old?.day); } else if (st === 'sleep') freeze(rec?.id || old?.id); });
function nutrition(d, r, streak) {
  const noted = S.entriesOf(d).length > 0, tg = S.targetFor(d), t = noted ? S.totals(d) : null, ok = !!(noted && tg && within(t, tg, tolOf(r)));
  const fz = db.get('days', d)?.frozen, kept = ok && (!fz || !!(fz.n > 0 && tg && within(fz.t, tg, tolOf(r))));
  return { noted, tg, t, ok, kept, pts: ok ? streak && kept ? 19 : 15 : noted ? 0 : -5 };
}
function sleep(d, streak) {
  const m = sleepMin(d), ok = m >= 420, fz = db.get('days', d)?.frozen, kept = ok && (!fz || fz.s >= 420);
  return { m, ok, kept, pts: m === null ? -5 : ok ? streak && kept ? 6 : 5 : m < 360 ? -5 : 0 };
}

let memo = null;
db.onChange(st => { if (st !== 'quiet') memo = null; });
// Évaluation jour par jour, de la première donnée jusqu'à hier : ce que ferait un calcul chaque nuit à minuit.
export function state() {
  const today = S.today();
  if (memo?.today === today) return memo;
  const firsts = [db.all('entries').reduce((a, e) => !a || e.day < a ? e.day : a, null), S.sleeps()[0]?.day].filter(Boolean).sort();
  const p = S.profile(), kg = S.lastKg(), base = C.profileReady(p, kg, today) ? C.computeTarget(p, kg, today) : null, achs = achList().flatMap(x => x[1]);
  let pts = 0, maxR = -1, ns = 0, ss = 0, days = 0; const c = { d500: 0, d300: 0, d150: 0, tol: 0, p: 0, all: 0, s7: 0, s8: 0 }, won = {}, log = [];
  let d = firsts[0] && firsts[0] < today ? (C.diffDays(firsts[0], today) > 730 ? C.addDays(today, -730) : firsts[0]) : null;
  for (; d && d < today; d = C.addDays(d, 1), days++) {
    const r = rankAt(pts), n = nutrition(d, r, ns), sl = sleep(d, ss);
    ns = n.kept ? ns + 1 : 0; ss = sl.kept ? ss + 1 : 0;
    const def = n.noted && base && n.t.kcal >= base.floor ? base.tdee - n.t.kcal : -Infinity, full = k => !!(n.tg && n.noted && reached(n.t, n.tg, k));
    c.d500 += def >= 500 ? 1 : 0; c.d300 = def >= 300 ? c.d300 + 1 : 0; c.d150 = def >= 150 ? c.d150 + 1 : 0; c.tol = n.ok ? c.tol + 1 : 0;
    c.p = full('p') ? c.p + 1 : 0; c.all = full('p') && full('c') && full('f') ? c.all + 1 : 0; c.s7 = sl.m >= 420 ? c.s7 + 1 : 0; c.s8 = sl.m >= 480 ? c.s8 + 1 : 0;
    pts = Math.max(0, pts + n.pts + sl.pts);
    let bonus = 0;
    for (const a of achs) if (!won[a[0]] && a[3](c)) { won[a[0]] = d; bonus += a[2]; }
    pts += bonus; maxR = Math.max(maxR, rankAt(pts));
    log.push({ d, n: n.pts, s: sl.pts, b: bonus, pts });
  }
  const r = rankAt(pts), tn = nutrition(today, r, ns), ts = sleep(today, ss);
  memo = { today, pts, r, maxR, won, c, log: log.slice(-7).reverse(), days, ns, ss, achs,
    now: { n: tn.ok ? tn.pts : 0, s: ts.m === null ? null : ts.pts, noted: tn.noted, slept: ts.m !== null, tg: !!tn.tg } };
  return memo;
}

/* ---------- Badges, dessinés ici ---------- */
let uid = 0;
const hex = (R, sx = 1) => [-90, -30, 30, 90, 150, 210].map(a => [50 + Math.cos(a * Math.PI / 180) * R * sx, 50 + Math.sin(a * Math.PI / 180) * R]);
const P = l => l.map(p => p.map(v => +v.toFixed(1)).join(',')).join(' ');
const grad = (id, stops, x2 = 1, y2 = 1) => s('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, stops.map((c, i) => s('stop', { offset: i / (stops.length - 1), 'stop-color': c })));
const METAL = { fer: ['#c9ced5', '#6d737b', '#3b4047', '#202428'], bronze: ['#f6c095', '#c47a46', '#8c4a22', '#552a10'], argent: ['#ffffff', '#d6dde4', '#9fa9b4', '#68727e'], or: ['#fff3b0', '#f6c42b', '#c48a07', '#865a00'], platine: ['#ffffff', '#e8f0f6', '#b4c3d1', '#8798aa'] };
const GEMS = { emeraude: [['#9cf0bf', '#5fd892', '#2aa65c', '#147a3c', '#1f9150', '#7ce5a7'], ['#8ff0b8', '#2bb062'], '#0f6a33'], ruby: [['#f28797', '#d0405a', '#a01c34', '#6c0b1b', '#8a1428', '#e2667b'], ['#ef6f85', '#9c1630'], '#55091a'] };
// Formes des cinq premiers badges.
const SHIELD = 'M13 20Q50 6 87 20C88 50 76 76 50 95C24 76 12 50 13 20z';
const ROCK = [[44, 5], [73, 11], [94, 35], [89, 67], [67, 93], [33, 95], [9, 74], [7, 33]], ROCK_IN = [[46, 29], [64, 31], [72, 47], [66, 66], [47, 72], [31, 64], [27, 47], [33, 33]];
const STAR = [[50, 2], [62.5, 37.5], [95, 50], [62.5, 62.5], [50, 98], [37.5, 62.5], [5, 50], [37.5, 37.5]];
// Contour de chaque badge : sert pour le reflet et pour la version verrouillée.
const DROP = 'M50 5C61 20 84 41 84 63a34 32 0 0 1-68 0C16 41 39 20 50 5z';
const OUTLINE = k => k === 'fer' ? s('path', { d: SHIELD }) : k === 'bronze' ? s('polygon', { points: P(ROCK) }) : k === 'or' ? s('circle', { cx: 50, cy: 50, r: 45 }) : k === 'platine' ? s('polygon', { points: P(STAR) })
  : k === 'argent' ? s('polygon', { points: P(hex(46)) }) : k === 'ruby' ? s('path', { d: DROP }) : k === 'emeraude' ? s('polygon', { points: P(hex(45, .74)) }) : s('polygon', { points: '6,40 29,15 71,15 94,40 50,93' });
// Éclairage venu d'en haut à gauche : une facette tournée vers la lumière prend la teinte claire, l'autre la sombre.
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const shade = (pal, ang, flip) => { let v = (Math.cos((ang + 135) * Math.PI / 180) + 1) / 2; if (flip) v = 1 - v; return v > .66 ? mix(pal[1], pal[0], (v - .66) * 3) : v > .33 ? mix(pal[2], pal[1], (v - .33) * 3) : mix(pal[3], pal[2], v * 3); };
const ring = (o, n, pal, flip) => o.map((p, i) => { const q = o[(i + 1) % o.length], ang = Math.atan2((p[1] + q[1]) / 2 - 50, (p[0] + q[0]) / 2 - 50) * 180 / Math.PI; return s('polygon', { points: P([p, q, n[(i + 1) % n.length], n[i]]), fill: shade(pal, ang, flip), stroke: shade(pal, ang, flip), 'stroke-width': .4, 'stroke-linejoin': 'round' }); });
const shrink = (l, k, cx = 50, cy = 50) => l.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
function art(k, id) {
  const pal = METAL[k];
  if (k === 'fer') {
    // Écu : bord à double chanfrein, puis deux plans biseautés séparés par une arête centrale.
    const inner = (sc, fill, extra = {}) => s('path', { d: SHIELD, transform: `translate(50 50) scale(${sc}) translate(-50 -50)`, fill, ...extra });
    return [s('defs', null, grad(id + 'a', [pal[0], pal[1], pal[2], pal[3]]), grad(id + 'b', [pal[3], pal[2], pal[1]]), grad(id + 'l', ['#7d848d', '#4d535b'], 0, 1), grad(id + 'r', ['#3a3f46', '#24282d'], 0, 1),
      s('clipPath', { id: id + 'h' }, s('rect', { x: 0, y: 0, width: 50, height: 100 }))),
      s('path', { d: SHIELD, fill: `url(#${id}a)`, stroke: pal[3], 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
      inner(.9, `url(#${id}b)`), inner(.8, `url(#${id}r)`),
      s('g', { 'clip-path': `url(#${id}h)` }, inner(.8, `url(#${id}l)`)),
      s('path', { d: 'M50 15.5V86', stroke: '#c9ced5', 'stroke-width': 1.6, opacity: .75 }), s('path', { d: 'M51.2 16V85', stroke: '#15181b', 'stroke-width': 1, opacity: .7 }),
      inner(.8, 'none', { stroke: '#9aa1aa', 'stroke-width': 1.2, 'stroke-opacity': .6 }), s('path', { d: 'M22 26Q35 19 46 18', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none', opacity: .35 })];
  }
  if (k === 'bronze') {
    // Roche brute à huit côtés : couronne de facettes irrégulières autour d'un plateau poli.
    const mid = ROCK.map((p, i) => [(p[0] * .55 + ROCK_IN[i][0] * .45), (p[1] * .55 + ROCK_IN[i][1] * .45)]);
    return [s('defs', null, grad(id + 'a', [pal[0], pal[1], pal[2]])), ring(ROCK, mid, pal), ring(mid, ROCK_IN, pal, true),
      s('polygon', { points: P(ROCK_IN), fill: `url(#${id}a)` }), s('polygon', { points: P(ROCK_IN), fill: 'none', stroke: pal[0], 'stroke-opacity': .5, 'stroke-width': 1 }),
      s('polygon', { points: P(ROCK), fill: 'none', stroke: pal[3], 'stroke-width': 2.4, 'stroke-linejoin': 'round' }), s('path', { d: 'M38 38l10-5 9 2', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', fill: 'none', opacity: .45 })];
  }
  if (k === 'argent') {
    // Hexagone à trois niveaux : bordure épaisse à facettes, cadre biseauté en relief, centre plat.
    return [s('defs', null, grad(id + 'a', [pal[0], pal[1], pal[2]])), ring(hex(46), hex(36), pal), ring(hex(33), hex(26), pal, true), ring(hex(36), hex(33), [pal[3], pal[3], pal[3], pal[3]]),
      s('polygon', { points: P(hex(26)), fill: `url(#${id}a)` }), s('polygon', { points: P(hex(46)), fill: 'none', stroke: pal[3], 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
      s('path', { d: 'M36 40L52 31', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .6 })];
  }
  if (k === 'or') {
    // Pièce : anneau épais et biseauté autour d'un disque lisse, sans motif.
    return [s('defs', null, grad(id + 'a', [pal[0], pal[1], pal[2], pal[3]]), grad(id + 'b', [pal[3], pal[2], pal[1], pal[0]]), grad(id + 'c', [pal[0], pal[1], pal[2]])),
      s('circle', { cx: 50, cy: 50, r: 45, fill: `url(#${id}a)` }), s('circle', { cx: 50, cy: 50, r: 44.2, fill: 'none', stroke: pal[3], 'stroke-width': 1.4 }),
      s('circle', { cx: 50, cy: 50, r: 34, fill: `url(#${id}b)` }), s('circle', { cx: 50, cy: 50, r: 30.5, fill: `url(#${id}c)` }),
      s('path', { d: 'M27 40A25 25 0 0 1 43 23', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none', opacity: .55 })];
  }
  if (k === 'platine') {
    // Étoile à quatre branches : quatre arêtes du centre vers les pointes, huit facettes biseautées.
    const c = [50, 50], tips = [0, 2, 4, 6].map(i => STAR[i]);
    const facets = tips.flatMap((tip, j) => [STAR[(j * 2 + 7) % 8], STAR[j * 2 + 1]].map((side, k) => { const ang = Math.atan2((tip[1] + side[1]) / 2 - 50, (tip[0] + side[0]) / 2 - 50) * 180 / Math.PI; return s('polygon', { points: P([c, tip, side]), fill: shade(pal, ang + (k ? 25 : -25)) }); }));
    return [facets, tips.map(t => s('path', { d: `M50 50L${t[0]} ${t[1]}`, stroke: '#fff', 'stroke-width': .9, opacity: .8 })),
      s('polygon', { points: P(STAR), fill: 'none', stroke: pal[3], 'stroke-width': 1.8, 'stroke-linejoin': 'round' }), s('circle', { cx: 50, cy: 50, r: 2.4, fill: '#fff' })];
  }
  if (k === 'ruby') {
    // Taille poire : facettes entre le contour et la table, en goutte d'eau
    const O = [[50, 5], [70, 30], [84, 63], [74, 86], [50, 95], [26, 86], [16, 63], [30, 30]], I = [[50, 31], [60, 45], [68, 63], [63, 75], [50, 80], [37, 75], [32, 63], [40, 45]];
    const sh = ['#f5a0ad', '#d0405a', '#a01c34', '#7a0e20', '#6c0b1b', '#8a1428', '#c4314c', '#e66d81'];
    return [s('defs', null, grad(id + 'a', ['#ff8fa0', '#d32b49', '#8e1229']), s('clipPath', { id: id + 'r' }, s('path', { d: DROP }))),
      s('path', { d: DROP, fill: '#8a1428' }),
      s('g', { 'clip-path': `url(#${id}r)` }, O.map((p, i) => s('polygon', { points: P([p, O[(i + 1) % 8], I[(i + 1) % 8], I[i]]), fill: sh[i] }))),
      s('path', { d: 'M50 31C56 40 68 50 68 63a18 17 0 0 1-36 0c0-13 12-23 18-32z', fill: `url(#${id}a)` }),
      s('path', { d: 'M50 31C56 40 68 50 68 63a18 17 0 0 1-36 0c0-13 12-23 18-32z', fill: 'none', stroke: '#fff', 'stroke-opacity': .35, 'stroke-width': 1.2 }),
      s('path', { d: DROP, fill: 'none', stroke: '#55091a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
      s('path', { d: 'M41 43l-6 11', stroke: '#fff', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: .75 }), s('circle', { cx: 60, cy: 70, r: 2.2, fill: '#fff', opacity: .55 })];
  }
  if (GEMS[k]) {
    const em = k === 'emeraude', [sh, tb, edge] = GEMS[k], o = hex(45, em ? .74 : 1), n = hex(em ? 28 : 26, em ? .62 : 1);
    return [s('defs', null, grad(id + 'a', tb)), o.map((p, k) => s('polygon', { points: P([p, o[(k + 1) % 6], n[(k + 1) % 6], n[k]]), fill: sh[k] })),
      s('polygon', { points: P(n), fill: `url(#${id}a)` }), s('polygon', { points: P(o), fill: 'none', stroke: edge, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
      s('polygon', { points: P(n), fill: 'none', stroke: '#fff', 'stroke-opacity': .35, 'stroke-width': 1.2 }), s('path', { d: `M${n[5][0] + 3} ${n[5][1] + 4}L${n[0][0]} ${n[0][1] + 5}`, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: .6 })];
  }
  return [s('polygon', { points: '6,40 29,15 38,40', fill: '#c8f3ff' }), s('polygon', { points: '29,15 71,15 62,40 38,40', fill: '#a6e6fb' }), s('polygon', { points: '71,15 94,40 62,40', fill: '#6fc6ee' }),
    s('polygon', { points: '6,40 38,40 50,93', fill: '#58b2e6' }), s('polygon', { points: '38,40 62,40 50,93', fill: '#9fdcf7' }), s('polygon', { points: '62,40 94,40 50,93', fill: '#3a8fd0' }),
    s('polygon', { points: '6,40 29,15 71,15 94,40 50,93', fill: 'none', stroke: '#2b7fc0', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }), s('path', { d: 'M6 40H94M29 15l9 25M71 15l-9 25', stroke: '#e6fbff', 'stroke-width': 1.1, opacity: .8, fill: 'none' }), s('path', { d: 'M33 22l-8 12', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' })];
}
export function badge(i, size = 56, locked = false) {
  const id = 'bg' + (++uid), k = RANKS[i][0];
  if (locked) return s('svg', { class: 'bdg-s off', viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true' }, OUTLINE(k), s('path', { class: 'lk lk-s', d: 'M41 49v-6a9 9 0 0 1 18 0v6' }), s('path', { class: 'lk lk-b', d: 'M37 49h26v17H37z' }));
  return s('svg', { class: 'bdg-s', viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true' }, s('defs', null, s('clipPath', { id: id + 'k' }, OUTLINE(k))), art(k, id),
    s('g', { 'clip-path': `url(#${id}k)` }, s('g', { transform: 'rotate(24 50 50)' }, s('rect', { class: 'glint', x: -70, y: -30, width: 26, height: 160, fill: '#fff' }))));
}
// Badge qui brille et sonne quand on le touche.
export function live(i, size, locked, label) {
  const b = h('button', { class: 'bdg' + (locked ? ' lock' : ''), 'aria-label': label, onClick: () => {
    if (locked) { tick(); return toast(`${RANKS[i][1]} : à partir de ${fmt(RANKS[i][2])} points`); }
    gem(RANKS[i][0]); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
  } }, badge(i, size, locked), locked ? null : [h('i', { class: 'spk s1' }), h('i', { class: 'spk s2' }), h('i', { class: 'spk s3' })]);
  return b;
}

/* ---------- Page du rang ---------- */
const sign = n => (n > 0 ? '+' : '') + fmt(n);
const day = d => { const x = C.toDate(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return x[0].toUpperCase() + x.slice(1); };
function gauge(tol) {
  const a = Math.min(1, (20 - tol) / 18 * .82 + .18), arc = (f, cls) => { const t = Math.PI * (1 - f), x = 50 + 40 * Math.cos(t), y = 52 - 40 * Math.sin(t); return s('path', { d: `M10 52A40 40 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`, class: cls }); };
  return s('svg', { viewBox: '0 0 100 58', class: 'rk-g', 'aria-hidden': 'true' }, s('path', { d: 'M10 52A40 40 0 0 1 90 52', class: 'rk-g0' }), arc(a, 'rk-g1'));
}
const shareText = st => st.r < 0 ? 'Je note mes repas avec MIAM : gratuit, sans publicité. Viens essayer !' : `Je suis rang ${RANKS[st.r][1]} sur MIAM, avec ${fmt(st.pts)} points. Viens me défier !`;
async function share(st) {
  const url = SITE + '/', text = shareText(st);
  if (navigator.share) { try { await navigator.share({ title: 'MIAM', text, url }); } catch { /* annulé */ } return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Lien copié, colle-le dans un message'); } catch { toast('Copie impossible ici. Profil, Partager MIAM.'); }
}
// Morceaux de la page du rang, partagés avec la page d'un ami.
function heroTop(st) {
  const r = st.r, R = r >= 0 ? RANKS[r] : null, next = RANKS[r + 1], from = R ? R[2] : 0, to = next?.[2], pct = next ? (st.pts - from) / (to - from) : 1;
  return h('div', { class: 'rk-top' }, live(Math.max(r, 0), 112, r < 0, R ? `Badge ${R[1]}, touche pour l'entendre` : 'Fer, verrouillé'), h('div', null, h('p', { class: 'rk-n' }, R ? `Rang ${r + 1} sur ${RANKS.length}` : 'Unranked'), h('h3', { class: 'rk-name' }, R ? R[1] : 'Fer'),
    h('p', { class: 'rk-pts' }, fmt(st.pts), h('small', null, next ? ` / ${fmt(to)} pts` : ' pts')), h('div', { class: 'rk-bar', role: 'progressbar', 'aria-valuenow': Math.round(pct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: Math.max(3, pct * 100) + '%' } })),
    h('p', { class: 'hint' }, next ? `${Math.round(pct * 100)} % du chemin vers ${next[1]}` : 'Rang le plus haut atteint')));
}
const badgeGrid = (st, title = 'Mes badges') => h('section', null, h('h3', { class: 'rk-h' }, title, h('small', null, ` ${st.maxR + 1} sur ${RANKS.length}`)), h('div', { class: 'rk-grid' }, RANKS.map((x, i) => h('div', { class: 'rk-it' + (i === st.r ? ' cur' : ''), style: { '--rc': x[4] } }, live(i, 64, i > st.maxR, i > st.maxR ? `${x[1]}, verrouillé` : `Badge ${x[1]}`), h('span', null, x[1]), h('small', null, `${fmt(x[2])} pts`)))));
function winsList(st, achs, title = 'Mes réussites') {
  const sum = achs.reduce((a, [, l]) => a + l.length, 0), got = achs.reduce((a, [, l]) => a + l.filter(x => st.won[x[0]]).length, 0);
  return h('section', null, h('h3', { class: 'rk-h' }, title, h('small', null, ` ${got} sur ${sum}`)), h('div', { class: 'rk-list' }, achs.filter(x => x[1].length).map(([name, l]) => h('details', { class: 'rk-cat card' },
    h('summary', null, h('span', null, name), h('span', { class: 'hint' }, `${l.filter(x => st.won[x[0]]).length}/${l.length}`), icon('down', 18)),
    l.map(([id, t, pts, , prog]) => { const w = st.won[id], pr = !w && prog ? prog(st.c) : null; return h('div', { class: 'rk-a' + (w ? ' done' : '') }, h('span', { class: 'rk-ck' }, w ? icon('check', 16) : null), h('span', { class: 'rk-at' }, h('span', null, t), h('span', { class: 'hint' }, w ? `Obtenue le ${day(w).toLowerCase()}` : pr ? `En cours : ${Math.min(pr[0], pr[1])} sur ${pr[1]} jours` : 'Pas encore')), h('strong', { class: 'rk-ap' }, `+${pts}`)); })))));
}
export function openRank() {
  const st = state(), r = st.r, R = r >= 0 ? RANKS[r] : null, next = RANKS[r + 1], to = next?.[2];
  const now = st.now, todayPts = now.n + (now.s || 0), color = (R || RANKS[0])[4];
  const head = h('section', { class: 'card rk-hero', style: { '--rc': color } }, heroTop(st),
    h('div', { class: 'chips' }, h('span', { class: 'chip on' }, icon('bolt', 16), `Aujourd'hui, en cours : ${sign(todayPts)} pts`), st.ns || st.ss ? h('span', { class: 'chip' }, 'Série active, gains x1,25') : null),
    next ? h('p', { class: 'rk-next' }, 'Prochain badge : ', h('strong', null, next[1]), ` dans ${fmt(to - st.pts)} pts`) : null);
  const friends = h('section', { class: 'card rk-share' }, h('div', null, h('h3', null, 'Défie tes amis'), h('p', { class: 'hint' }, 'Envoie-leur le lien de MIAM avec ton rang.')), h('button', { class: 'btn primary', onClick: () => share(st) }, icon('share', 18), 'Partager'));
  const rules = h('details', { class: 'rk-cat card' }, h('summary', null, h('span', null, 'Comment gagner des points'), icon('down', 18)), h('div', { class: 'rk-rules' },
    h('p', null, 'Chaque nuit à minuit, la journée finie est évaluée.'),
    h('p', null, h('strong', null, 'Repas : '), '+15 pts si tes calories et tes 3 macros restent proches de ta cible, +19 si c\'était déjà le cas la veille. Rien de noté : -5 pts.'),
    h('p', null, h('strong', null, 'Sommeil : '), '+5 pts à partir de 7 h, +6 si c\'était déjà le cas la veille. De 6 h à 6 h 59 : 0. Moins de 6 h, ou nuit non notée : -5 pts.'),
    h('p', null, 'Une journée corrigée après coup compte pour ses points, mais pas pour le bonus de série : il fallait y penser le jour même.'),
    h('p', null, 'Au mieux +25 pts par jour. Le total ne descend jamais sous 0. Plus ton badge est rare, plus il faut être précis.'),
    now.tg ? null : h('p', null, h('strong', null, 'Calcule ta cible dans Profil pour gagner les points des repas.'))));
  const hist = st.log.length ? h('details', { class: 'rk-cat card' }, h('summary', null, h('span', null, 'Derniers jours'), icon('down', 18)), st.log.map(x => h('div', { class: 'rk-day' }, h('span', null, day(x.d)), h('span', { class: 'hint' }, `Repas ${sign(x.n)}, sommeil ${sign(x.s)}${x.b ? `, réussite +${x.b}` : ''}`), h('strong', null, sign(x.n + x.s + x.b))))) : null;
  sheet({ title: 'Mon rang', full: true, body: h('div', { class: 'rk-page' }, head, badgeGrid(st), friends, winsList(st, achList()), h('div', { class: 'rk-list' }, rules, hist)) });
}

// Page du rang d'un ami : ses badges et ses réussites, rien de son journal.
export function friendRank(card) {
  const st = { r: card.r ?? -1, pts: card.pts || 0, maxR: card.maxR ?? -1, won: card.won || {}, c: card.c || {} };
  const achs = ACH.map(([n, l]) => [n, l.filter(a => !a[5] || card.lose)]);
  return [h('section', { class: 'card rk-hero', style: { '--rc': (RANKS[st.r] || RANKS[0])[4] } }, heroTop(st)), badgeGrid(st, 'Ses badges'), winsList(st, achs, 'Ses réussites')];
}
// Ce qu'un ami pourra voir de moi.
export const shareCard = () => { if (!on()) return null; const st = state(); return { r: st.r, pts: st.pts, maxR: st.maxR, won: st.won, c: st.c, lose: !!S.safe().canLose, days: st.days }; };

/* ---------- Petits rappels du rang ailleurs dans MIAM ---------- */
export function rankRow() {
  if (!on()) return null;
  const st = state(), R = RANKS[st.r], next = RANKS[st.r + 1], from = R ? R[2] : 0, pct = next ? (st.pts - from) / (next[2] - from) : 1;
  return h('button', { class: 'card rank-b', style: { '--rc': (R || RANKS[0])[4] }, onClick: openRank }, badge(Math.max(st.r, 0), 54, !R), h('span', { class: 'rb-t' }, h('span', { class: 'hint' }, 'Rang'), h('strong', null, R ? R[1] : 'Unranked'), h('span', { class: 'rk-bar sm' }, h('i', { style: { width: Math.max(3, pct * 100) + '%' } }))), h('span', { class: 'rb-p' }, fmt(st.pts), h('small', null, ' pts')), icon('right', 20));
}
export function rankTag() {
  if (!on()) return null;
  const st = state(), R = RANKS[st.r];
  return h('button', { class: 'me-rank', onClick: openRank, 'aria-label': R ? `Mon rang : ${R[1]}` : 'Mon rang' }, badge(Math.max(st.r, 0), 26, !R), h('span', null, R ? `${R[1]}, ${fmt(st.pts)} pts` : `Unranked, ${fmt(st.pts)} pts`));
}
// Nouveau rang : sur MIAM flouté, l'ancien badge blanchit, se tord dans un éclat de lumière et devient le nouveau.
// Un appui passe l'animation ; à la fin, le badge reste jusqu'au prochain appui.
export function unlock(r, from = r - 1) {
  document.querySelector('.evo')?.remove();
  const R = RANKS[r], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wrapA = h('div', { class: 'evo-a' }, from >= 0 ? badge(from, 170) : badge(0, 170, true)), wrapB = h('div', { class: 'evo-b' }, badge(r, 170));
  const burst = s('svg', { class: 'evo-x', viewBox: '0 0 100 100', width: 230, height: 230, 'aria-hidden': 'true' }, s('polygon', { points: P(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2, d = i % 2 ? 30 : 47; return [50 + Math.cos(a) * d, 50 + Math.sin(a) * d]; })), fill: '#fff' }));
  const edge = OUTLINE(R[0]); edge.setAttribute('fill', 'none'); edge.setAttribute('stroke', '#fff'); edge.setAttribute('stroke-width', '3.5'); edge.setAttribute('stroke-linejoin', 'round');
  const ringEl = s('svg', { class: 'evo-r', viewBox: '0 0 100 100', width: 170, height: 170, 'aria-hidden': 'true' }, edge);
  const parts = Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2 + Math.random() * .3, d = 120 + Math.random() * 130; return h('i', { class: 'evo-p', style: { '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d}px`, '--s': String(.4 + Math.random() * .9) } }); });
  const title = h('p', { class: 'evo-t' }, from >= 0 ? 'Nouveau rang' : 'Premier rang'), name = h('p', { class: 'evo-n' }, R[1]), sub = h('p', { class: 'evo-s' }, 'Touche pour continuer');
  const stage = h('div', { class: 'evo-st' }, h('span', { class: 'evo-rays' }), parts, wrapA, burst, wrapB, ringEl);
  const box = h('div', { class: 'evo', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Nouveau rang : ${R[1]}`, tabindex: '-1', style: { '--rc': R[4] } }, stage, title, name, sub);
  const T = 3300, anims = [], go = (el, k, o) => { const x = el.animate(k, { duration: T, fill: 'forwards', ...o }); anims.push(x); return x; };
  const WHITE = 'brightness(0) invert(1) drop-shadow(0 0 14px #fff)', PLAIN = 'brightness(1) invert(0) drop-shadow(0 0 0 rgba(255,255,255,0))';
  let ended = false;
  const finish = () => { anims.forEach(a => a.finish()); box.classList.add('done'); ended = true; };
  const close = () => { box.classList.add('bye'); setTimeout(() => box.remove(), 320); };
  box.addEventListener('click', () => { if (!ended) { finish(); close(); } else close(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); box.click(); } });
  document.body.append(box); box.focus({ preventScroll: true });
  if (calm) { finish(); gem(R[0]); return; }
  // 0-0,4 s : l'ancien badge arrive. 0,7-1,5 s : il blanchit. 1,5-2 s : il se tord. 2 s : éclat, le nouveau badge apparaît en blanc, puis reprend ses couleurs.
  go(wrapA, [{ transform: 'scale(.6)', opacity: 0, filter: PLAIN }, { transform: 'scale(1.04)', opacity: 1, filter: PLAIN, offset: .1 }, { transform: 'scale(1)', filter: PLAIN, offset: .2 },
    { transform: 'scale(1)', filter: WHITE, offset: .45 }, { transform: 'scale(1.08,.9) rotate(-5deg)', filter: WHITE, offset: .51 }, { transform: 'scale(.9,1.1) rotate(5deg)', filter: WHITE, offset: .55 },
    { transform: 'scale(1.12,.88) rotate(-7deg)', filter: WHITE, offset: .58, opacity: 1 }, { transform: 'scale(.82,1.16) rotate(8deg)', filter: WHITE, offset: .6, opacity: .6 }, { transform: 'scale(.5)', filter: WHITE, opacity: 0, offset: .62 }, { transform: 'scale(.5)', opacity: 0 }]);
  go(burst, [{ transform: 'scale(.3) rotate(0deg)', opacity: 0 }, { transform: 'scale(.3) rotate(0deg)', opacity: 0, offset: .56 }, { transform: 'scale(.95) rotate(25deg)', opacity: 1, offset: .61 }, { transform: 'scale(1.35) rotate(45deg)', opacity: 0, offset: .72 }, { opacity: 0 }]);
  go(wrapB, [{ transform: 'scale(.7)', opacity: 0, filter: WHITE }, { transform: 'scale(.7)', opacity: 0, filter: WHITE, offset: .6 }, { transform: 'scale(1.18)', opacity: 1, filter: WHITE, offset: .66 },
    { transform: 'scale(.96)', filter: WHITE, offset: .74 }, { transform: 'scale(1)', filter: PLAIN, offset: .9 }, { transform: 'scale(1)', opacity: 1, filter: PLAIN }]);
  go(ringEl, [{ transform: 'scale(.9)', opacity: 0 }, { transform: 'scale(.9)', opacity: 0, offset: .62 }, { transform: 'scale(1)', opacity: 1, offset: .65 }, { transform: 'scale(1.6)', opacity: 0, offset: .85 }, { opacity: 0 }]);
  [title, name, sub].forEach((el, i) => go(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 0, transform: 'translateY(10px)', offset: [.72, .78, .95][i] }, { opacity: 1, transform: 'none' }]));
  setTimeout(() => { if (!box.isConnected) return; box.classList.add('lit'); }, T * .62);
  evolve(); setTimeout(() => { if (box.isConnected && !ended) gem(R[0]); }, T * .7);
  anims[0].finished.then(() => { if (!ended) { ended = true; box.classList.add('done'); } }).catch(() => {});
}
export function watch() {
  if (!on() || document.querySelector('.hello')) return;
  const r = state().r, seen = db.settings().badgeSeen;
  if (seen === r) return;
  db.saveSettings({ badgeSeen: r }, true);
  if (r > (seen ?? -1)) unlock(r, seen ?? -1);
}
