// MIAM - rangs, points et réussites. Tout est recalculé à partir du journal : chaque appareil trouve le même total.
import { h, s, icon, sheet, toast, fmt } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as C from './calc.js';
import { reached } from './gold.js';
import { gem, tick, chest } from './sfx.js';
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
function nutrition(d, r, streak) {
  const noted = S.entriesOf(d).length > 0, tg = S.targetFor(d), t = noted ? S.totals(d) : null, ok = !!(noted && tg && within(t, tg, tolOf(r)));
  return { noted, tg, t, ok, pts: ok ? streak ? 19 : 15 : noted ? 0 : -5 };
}
function sleep(d, streak) {
  const m = db.get('sleep', d)?.min > 0 ? db.get('sleep', d).min : null, ok = m >= 420;
  return { m, ok, pts: m === null ? -5 : ok ? streak ? 6 : 5 : m < 360 ? -5 : 0 };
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
    ns = n.ok ? ns + 1 : 0; ss = sl.ok ? ss + 1 : 0;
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
const METAL = { fer: ['#c3c8cf', '#737982', '#454a52', '#2f3338'], bronze: ['#f6c39a', '#c47a4a', '#8a4a26', '#5e3016'], argent: ['#ffffff', '#c9d0d8', '#8f98a3', '#646d78'], or: ['#fff3b0', '#f2b705', '#b37a00', '#7d5400'], platine: ['#ffffff', '#e3edf6', '#a9bccc', '#7f95a8'] };
const GEMS = { emeraude: [['#9cf0bf', '#5fd892', '#2aa65c', '#147a3c', '#1f9150', '#7ce5a7'], ['#8ff0b8', '#2bb062'], '#0f6a33'], ruby: [['#f28797', '#d0405a', '#a01c34', '#6c0b1b', '#8a1428', '#e2667b'], ['#ef6f85', '#9c1630'], '#55091a'] };
// Contour de chaque badge : sert pour le reflet et pour la version verrouillée.
const DROP = 'M50 5C61 20 84 41 84 63a34 32 0 0 1-68 0C16 41 39 20 50 5z';
const OUTLINE = k => METAL[k] ? s('polygon', { points: P(hex(44)) }) : k === 'ruby' ? s('path', { d: DROP }) : k === 'emeraude' ? s('polygon', { points: P(hex(45, .74)) }) : s('polygon', { points: '6,40 29,15 71,15 94,40 50,93' });
function art(k, id) {
  if (METAL[k]) {
    const [l, m, d, rim] = METAL[k], o = hex(40), n = hex(28);
    return [s('defs', null, grad(id + 'a', [l, m, d]), grad(id + 'b', [d, m, l]), grad(id + 'c', [l, m])),
      s('polygon', { points: P(o), fill: `url(#${id}a)`, stroke: `url(#${id}a)`, 'stroke-width': 9, 'stroke-linejoin': 'round' }),
      s('polygon', { points: P(hex(44.5)), fill: 'none', stroke: rim, 'stroke-opacity': .55, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
      s('polygon', { points: P(n), fill: `url(#${id}b)`, stroke: rim, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      s('polygon', { points: P(hex(23)), fill: `url(#${id}c)`, opacity: .9 }),
      s('path', { d: 'M33 40L55 27 62 31 38 52z', fill: '#fff', opacity: .28 }),
      k === 'fer' ? s('path', { d: 'M20 62l5 3M78 35l-4 4M60 80l3-4', stroke: rim, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .7 }) : null,
      k === 'or' ? s('path', { d: 'M65 30q1.500 7 8 8-6.500 1-8 8-1.500-7-8-8 6.500-1 8-8z', fill: '#fff' }) : null];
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
export function openRank() {
  const st = state(), r = st.r, R = r >= 0 ? RANKS[r] : null, next = RANKS[r + 1], from = R ? R[2] : 0, to = next?.[2], pct = next ? (st.pts - from) / (to - from) : 1;
  const now = st.now, todayPts = now.n + (now.s || 0), achs = achList(), color = (R || RANKS[0])[4];
  const head = h('section', { class: 'card rk-hero', style: { '--rc': color } },
    h('div', { class: 'rk-top' }, live(Math.max(r, 0), 112, r < 0, R ? `Badge ${R[1]}, touche pour l'entendre` : 'Fer, verrouillé'), h('div', null, h('p', { class: 'rk-n' }, R ? `Rang ${r + 1} sur ${RANKS.length}` : 'Pas encore de rang'), h('h3', { class: 'rk-name' }, R ? R[1] : 'Bientôt Fer'),
      h('p', { class: 'rk-pts' }, fmt(st.pts), h('small', null, next ? ` / ${fmt(to)} pts` : ' pts')), h('div', { class: 'rk-bar', role: 'progressbar', 'aria-valuenow': Math.round(pct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: Math.max(3, pct * 100) + '%' } })),
      h('p', { class: 'hint' }, next ? `${Math.round(pct * 100)} % du chemin vers ${next[1]}` : 'Rang le plus haut atteint'))),
    h('div', { class: 'chips' }, h('span', { class: 'chip on' }, icon('bolt', 16), `Aujourd'hui, en cours : ${sign(todayPts)} pts`), st.ns || st.ss ? h('span', { class: 'chip' }, 'Série active, gains x1,25') : null),
    next ? h('p', { class: 'rk-next' }, 'Prochain badge : ', h('strong', null, next[1]), ` dans ${fmt(to - st.pts)} pts`) : null);
  const mine = h('section', null, h('h3', { class: 'rk-h' }, 'Mes badges', h('small', null, ` ${st.maxR + 1} sur ${RANKS.length}`)), h('div', { class: 'rk-grid' }, RANKS.map((x, i) => h('div', { class: 'rk-it' + (i === r ? ' cur' : ''), style: { '--rc': x[4] } }, live(i, 64, i > st.maxR, i > st.maxR ? `${x[1]}, verrouillé` : `Badge ${x[1]}`), h('span', null, x[1]), h('small', null, `${fmt(x[2])} pts`)))));
  const friends = h('section', { class: 'card rk-share' }, h('div', null, h('h3', null, 'Défie tes amis'), h('p', { class: 'hint' }, 'Envoie-leur le lien de MIAM avec ton rang.')), h('button', { class: 'btn primary', onClick: () => share(st) }, icon('share', 18), 'Partager'));
  const sum = achs.reduce((a, [, l]) => a + l.length, 0), got = achs.reduce((a, [, l]) => a + l.filter(x => st.won[x[0]]).length, 0);
  const wins = h('section', null, h('h3', { class: 'rk-h' }, 'Mes réussites', h('small', null, ` ${got} sur ${sum}`)), h('div', { class: 'rk-list' }, achs.filter(x => x[1].length).map(([name, l]) => h('details', { class: 'rk-cat card' },
    h('summary', null, h('span', null, name), h('span', { class: 'hint' }, `${l.filter(x => st.won[x[0]]).length}/${l.length}`), icon('down', 18)),
    l.map(([id, t, pts, , prog]) => { const w = st.won[id], pr = !w && prog ? prog(st.c) : null; return h('div', { class: 'rk-a' + (w ? ' done' : '') }, h('span', { class: 'rk-ck' }, w ? icon('check', 16) : null), h('span', { class: 'rk-at' }, h('span', null, t), h('span', { class: 'hint' }, w ? `Obtenue le ${day(w).toLowerCase()}` : pr ? `En cours : ${Math.min(pr[0], pr[1])} sur ${pr[1]} jours` : 'Pas encore')), h('strong', { class: 'rk-ap' }, `+${pts}`)); })))));
  const rules = h('details', { class: 'rk-cat card' }, h('summary', null, h('span', null, 'Comment gagner des points'), icon('down', 18)), h('div', { class: 'rk-rules' },
    h('p', null, 'Chaque nuit à minuit, la journée finie est évaluée.'),
    h('p', null, h('strong', null, 'Repas : '), '+15 pts si tes calories et tes 3 macros restent proches de ta cible, +19 si c\'était déjà le cas la veille. Rien de noté : -5 pts.'),
    h('p', null, h('strong', null, 'Sommeil : '), '+5 pts à partir de 7 h, +6 si c\'était déjà le cas la veille. De 6 h à 6 h 59 : 0. Moins de 6 h, ou nuit non notée : -5 pts.'),
    h('p', null, 'Au mieux +25 pts par jour. Le total ne descend jamais sous 0. Plus ton badge est rare, plus il faut être précis.'),
    now.tg ? null : h('p', null, h('strong', null, 'Calcule ta cible dans Profil pour gagner les points des repas.'))));
  const hist = st.log.length ? h('details', { class: 'rk-cat card' }, h('summary', null, h('span', null, 'Derniers jours'), icon('down', 18)), st.log.map(x => h('div', { class: 'rk-day' }, h('span', null, day(x.d)), h('span', { class: 'hint' }, `Repas ${sign(x.n)}, sommeil ${sign(x.s)}${x.b ? `, réussite +${x.b}` : ''}`), h('strong', null, sign(x.n + x.s + x.b))))) : null;
  sheet({ title: 'Mon rang', full: true, body: h('div', { class: 'rk-page' }, head, mine, friends, wins, h('div', { class: 'rk-list' }, rules, hist)) });
}

/* ---------- Petits rappels du rang ailleurs dans MIAM ---------- */
export function rankRow() {
  if (!on()) return null;
  const st = state(), R = RANKS[st.r], next = RANKS[st.r + 1], from = R ? R[2] : 0, pct = next ? (st.pts - from) / (next[2] - from) : 1;
  return h('button', { class: 'card rank-b', style: { '--rc': (R || RANKS[0])[4] }, onClick: openRank }, badge(Math.max(st.r, 0), 54, !R), h('span', { class: 'rb-t' }, h('span', { class: 'hint' }, 'Rang'), h('strong', null, R ? R[1] : 'Pas encore'), h('span', { class: 'rk-bar sm' }, h('i', { style: { width: Math.max(3, pct * 100) + '%' } }))), h('span', { class: 'rb-p' }, fmt(st.pts), h('small', null, ' pts')), icon('right', 20));
}
export function rankTag() {
  if (!on()) return null;
  const st = state(), R = RANKS[st.r];
  return h('button', { class: 'me-rank', onClick: openRank, 'aria-label': R ? `Mon rang : ${R[1]}` : 'Mon rang' }, badge(Math.max(st.r, 0), 26, !R), h('span', null, R ? `${R[1]}, ${fmt(st.pts)} pts` : `Fer à 100 pts, ${fmt(st.pts)} pts`));
}
// Nouveau badge : sa silhouette apparaît sur fond noir. Un appui le fait trembler, puis il s'ouvre dans un éclair.
export function unlock(r) {
  document.querySelector('.reveal')?.remove();
  const R = RANKS[r], parts = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * Math.PI * 2 + Math.random() * .3, d = 130 + Math.random() * 140; return h('i', { class: 'rv-p', style: { '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d}px`, '--s': String(.4 + Math.random()) } }); });
  const q = h('p', { class: 'rv-q' }, 'Quel badge as-tu gagné ?'), sub = h('p', { class: 'rv-s' }, 'Touche-le pour le découvrir'), name = h('p', { class: 'rv-n', 'aria-live': 'polite' });
  const b = h('button', { class: 'rv-b', 'aria-label': 'Découvrir le badge' }, h('span', { class: 'rv-rays' }), parts, h('span', { class: 'rv-sil' }, badge(r, 170)), h('span', { class: 'rv-real' }, badge(r, 170)));
  const box = h('div', { class: 'reveal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Nouveau badge', style: { '--rc': R[4] } }, h('div', { class: 'rv-flash' }), h('div', { class: 'rv-stage' }, b, q, name, sub));
  let step = 0;
  const open = () => {
    step = 1; box.classList.add('go'); chest('open');
    setTimeout(() => { box.classList.add('shown'); q.textContent = 'Nouveau badge'; name.textContent = R[1]; sub.textContent = 'Touche pour continuer'; gem(R[0]); }, 1150);
    setTimeout(() => { step = 2; }, 1700);
  };
  const end = () => { step = 3; box.classList.add('bye'); setTimeout(() => box.remove(), 350); };
  box.addEventListener('click', () => step === 0 ? open() : step === 2 ? end() : null);
  box.addEventListener('keydown', e => { if (e.key === 'Escape' && step !== 1) end(); });
  document.body.append(box); chest('appear'); b.focus({ preventScroll: true });
}
export function watch() {
  if (!on() || document.querySelector('.hello')) return;
  const r = state().r, seen = db.settings().badgeSeen;
  if (seen === r) return;
  db.saveSettings({ badgeSeen: r }, true);
  if (r > (seen ?? -1)) unlock(r);
}
