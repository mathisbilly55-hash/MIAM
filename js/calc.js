// MIAM - calculs. Fonctions pures : aucune lecture d'écran ni de base de données.

/* ---------- Dates (toujours en heure locale) ---------- */
export const pad = n => String(n).padStart(2, '0');
export const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return dayStr(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export function todayStr(now = new Date(), dayEnd = 0) { return dayStr(new Date(now.getTime() - dayEnd * 36e5)); }
export function ageOn(birth, day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(birth || '')) return null;
  const [y, m, d] = birth.split('-').map(Number), [Y, M, D] = day.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}

/* ---------- Nombres ---------- */
export function parseNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

/* ---------- Énergie ---------- */
export const ACTIVITY = { 1.2: 'Sédentaire', 1.375: 'Légère', 1.55: 'Modérée', 1.725: 'Soutenue', 1.9: 'Très soutenue' };
export function bmr({ sex, height, bodyfat }, kg, age) {
  if (bodyfat > 0 && bodyfat < 70) return 370 + 21.6 * kg * (1 - bodyfat / 100);
  return 10 * kg + 6.25 * height - 5 * age + (sex === 'H' ? 5 : -161);
}
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;

/* ---------- Garde-fous santé ---------- */
export function safety(p, kg, day) {
  const age = ageOn(p?.birth, day), h = p?.health || {};
  const minor = age !== null && age < 18;
  const thin = !!(kg && p?.height && bmi(kg, p.height) < 18.5);
  const r = { minor, thin, pregnant: !!h.pregnant, ed: !!h.ed, medical: !!h.medical, answered: !!h.answered };
  r.canTarget = !minor && !r.pregnant;
  r.canLose = r.canTarget && r.answered && !r.ed && !thin;
  r.canFast = r.canTarget && r.answered && !r.ed && !thin && !r.medical;
  r.streaks = !r.ed;
  return r;
}
export function profileReady(p, kg, day) {
  const a = ageOn(p?.birth, day);
  return !!(p && (p.sex === 'F' || p.sex === 'H') && a > 0 && a < 120 && p.height > 90 && p.height < 250 && kg > 25 && kg < 350);
}
export const minKcal = (sex, mb) => Math.max(mb, sex === 'H' ? 1500 : 1200);

/* ---------- Cible du jour ---------- */
export function computeTarget(p, kg, day) {
  if (!profileReady(p, kg, day)) return { none: 'profile', notes: [] };
  const s = safety(p, kg, day);
  if (!s.canTarget) return { none: s.minor ? 'minor' : 'pregnant', notes: [] };
  const notes = [], mb = bmr(p, kg, ageOn(p.birth, day));
  const theory = mb * (p.activity || 1.2);
  const tdee = p.tdee > 0 ? p.tdee : theory;
  const floor = minKcal(p.sex, mb), rate = (p.rate ?? 15) / 100;
  let goal = p.goal || 'keep', kcal = tdee;
  if (goal === 'lose' && !s.canLose) { goal = 'keep'; notes.push('safety'); }
  if (goal === 'lose') {
    if (tdee <= floor) { goal = 'keep'; notes.push('floorOff'); }
    else {
      const raw = tdee * (1 - Math.min(Math.max(rate, .05), .25));
      kcal = Math.min(tdee, Math.max(raw, floor));
      if (raw < floor) notes.push('floor');
    }
  } else if (goal === 'gain') kcal = tdee * (1 + Math.min(Math.max(rate, .03), .20));
  if (s.medical) notes.push('medical');
  return { goal, mb, theory, tdee, floor, kcal, ...macros(kcal, kg, p.height, p.prot || 1.2, notes), fiber: 25, notes };
}
export function macros(kcal, kg, height, gPerKg, notes = []) {
  const ref = Math.min(kg, 25 * (height / 100) ** 2);
  let g = Math.min(Math.max(gPerKg, .83), 2.2);
  let f = Math.max(.8 * ref, .2 * kcal / 9), p = g * ref;
  let c = (kcal - 4 * p - 9 * f) / 4;
  if (4 * c < .2 * kcal && g > 1.2) { g = 1.2; p = g * ref; c = (kcal - 4 * p - 9 * f) / 4; notes.push('protein'); }
  if (c < 0) { f = .2 * kcal / 9; c = Math.max(0, (kcal - 4 * p - 9 * f) / 4); }
  return { ref, p, f, c };
}

/* ---------- Aliments ---------- */
export const NUTRIENTS = ['kcal', 'p', 'c', 'sugars', 'f', 'sat', 'fiber', 'salt'];
export function scale(per, grams) {
  const n = {};
  for (const k of NUTRIENTS) { const v = per?.[k]; n[k] = v === null || v === undefined ? null : v * grams / 100; }
  return n;
}
export function sum(list) {
  const t = { missing: {} };
  for (const k of NUTRIENTS) {
    t[k] = 0;
    for (const n of list) { const v = n?.[k]; if (v === null || v === undefined) t.missing[k] = true; else t[k] += Number(v) || 0; }
  }
  return t;
}
export function atwater(per) {
  const v = k => Number(per?.[k]) || 0;
  const calc = 4 * v('p') + 4 * Math.max(0, v('c') - v('polyols')) + 2.4 * v('polyols') + 9 * v('f') + 2 * v('fiber') + 7 * v('alcohol');
  const gap = Math.abs(v('kcal') - calc);
  const ratio = v('kcal') > 0 ? gap / v('kcal') : (gap > 0 ? Infinity : 0);
  return { calc, gap, warn: gap > 20 && ratio > .15 };
}
// Valeurs impossibles pour 100 g : plus de 100 g de nutriments, plus de 900 kcal, ou des nutriments qui apportent
// déjà bien plus de calories que le total annoncé (ex. 50 g de protéines pour 110 kcal). Renvoie la raison, ou null.
export function impossible(per) {
  if (!per) return null;
  const v = k => Math.max(0, Number(per[k]) || 0), k = per.kcal;
  if (['p', 'c', 'f'].some(x => v(x) > 100) || v('p') + v('c') + v('f') > 102) return 'plus de 100 g de protéines, glucides et lipides pour 100 g';
  if (k !== null && k !== undefined && k > 900) return 'plus de 900 kcal pour 100 g';
  const min = 4 * v('p') + 4 * Math.max(0, v('c') - v('polyols')) + 9 * v('f');
  if (k !== null && k !== undefined && min > k * 1.3 + 20) return `les protéines, glucides et lipides indiqués font déjà ${Math.round(min)} kcal, alors que l'étiquette n'en annonce que ${Math.round(k)}`;
  return null;
}
export function recipePer(items, cookedG) {
  const raw = items.reduce((a, i) => a + (Number(i.grams) || 0), 0);
  const total = cookedG > 0 ? cookedG : raw;
  const s = sum(items.map(i => scale(i.per, Number(i.grams) || 0)));
  const per = {};
  for (const k of NUTRIENTS) per[k] = total > 0 && !(s.missing[k] && s[k] === 0) ? s[k] / total * 100 : null;
  return { per, total, raw };
}
export function eanOk(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = [...code].map(Number), check = d.pop();
  const s = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
  return (10 - s % 10) % 10 === check;
}

/* ---------- Recherche locale ---------- */
export const norm = s => String(s ?? '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
export function near(a, b) { // une faute de frappe au plus
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  return x - i < 1 && y - i < 1 || (x - i === 1 && y - i === 1 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}
export function score(query, key, fuzzy = false) {
  const typed = norm(query).split(' ').filter(Boolean), q = typed.map(t => t.length > 3 ? t.replace(/[sx]$/, '') : t);
  if (!q.length) return 0;
  const words = typeof key === 'string' ? key.split(' ') : key, size = typeof key === 'string' ? key.length : key.size;
  let s = 0;
  for (let i = 0; i < q.length; i++) {
    const t = q[i]; let best = 0;
    for (let w = 0; w < words.length; w++) {
      const W = words[w]; let v = 0;
      if (W === t || W === t + 's' || W === t + 'x') v = 30; else if (W.startsWith(t)) v = 16; else if (t.length > 2 && W.includes(t)) v = 5;
      else if (fuzzy && t.length > 3 && (near(t, W) || near(t, W.slice(0, t.length)))) v = 4;
      if (v && W === typed[i]) v += 3;
      if (v) v += Math.max(0, 8 - w * 2);
      if (v > best) best = v;
    }
    if (!best) return 0;
    s += best;
  }
  // À score égal, l'aliment brut passe avant sa version sèche, en poudre ou en conserve.
  for (const w of words) { if (/^(seche?s?|poudre|lyophilise.*|appertise.*|deshydrate.*|surgele.*)$/.test(w) && words[0] !== 'pates' && !q.some(x => w.startsWith(x))) s -= 12; else if (/^(crue?s?|cuite?s?|moyen)$/.test(w)) s += 2; }
  return Math.max(.01, s - size / 14);
}

/* ---------- Sommeil ---------- */
export const sleepMin = (bed, wake) => { const m = t => { const [a, b] = t.split(':').map(Number); return a * 60 + b; }; return (m(wake) - m(bed) + 1440) % 1440; };

export const SLEEP_GOAL = 450; // 7 h 30, milieu de l'objectif 7 à 8 h
// Regroupe les nuits : une par une, ou en moyenne par semaine, mois ou année.
export function sleepGroups(list, by, today) {
  if (by === 'day') { const from = addDays(today, -13); return list.filter(x => x.day >= from && x.day <= today).map(x => ({ day: x.day, min: x.min, n: 1 })); }
  const start = d => { if (by === 'year') return d.slice(0, 4) + '-01-01'; if (by === 'month') return d.slice(0, 7) + '-01'; return addDays(d, -((toDate(d).getDay() + 6) % 7)); };
  const m = new Map();
  for (const x of list) if (x.day <= today) { const k = start(x.day), g = m.get(k) || { day: k, sum: 0, n: 0 }; g.sum += x.min; g.n++; m.set(k, g); }
  return [...m.values()].sort((a, b) => a.day < b.day ? -1 : 1).slice(by === 'week' ? -10 : by === 'month' ? -12 : -10).map(g => ({ day: g.day, min: g.sum / g.n, n: g.n }));
}
// Courbe douce qui passe par tous les points sans jamais inventer de creux ni de bosse entre eux.
export function curve(p) {
  const n = p.length; if (n < 2) return '';
  const f = v => Math.round(v * 10) / 10, dx = [], s = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; s[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  t[0] = s[0]; t[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = s[i - 1] * s[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / s[i - 1] + (dx[i] + 2 * dx[i - 1]) / s[i]);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) d += `C${f(p[i][0] + dx[i] / 3)} ${f(p[i][1] + t[i] * dx[i] / 3)} ${f(p[i + 1][0] - dx[i] / 3)} ${f(p[i + 1][1] - t[i + 1] * dx[i] / 3)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`;
  return d;
}

/* ---------- Suivi ---------- */
export function trend(points, alpha = .25) { // points triés [{day, kg}]
  let t = null, last = null;
  return points.map(x => {
    if (t === null) t = x.kg; else t += (x.kg - t) * (1 - (1 - alpha) ** Math.max(1, diffDays(last, x.day)));
    last = x.day; return { day: x.day, kg: t };
  });
}
export function slope(points) { // kg par jour
  const n = points.length; if (n < 2) return 0;
  const x = points.map(p => diffDays(points[0].day, p.day)), y = points.map(p => p.kg);
  const mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; }
  return b ? a / b : 0;
}
export function adaptive({ weights, days, prev, theory, today }) {
  const from = addDays(today, -28);
  const w = weights.filter(x => x.day >= from && x.day < today).sort((a, b) => a.day < b.day ? -1 : 1);
  const d = days.filter(x => x.day >= from && x.day < today && x.kcal > 0);
  if (w.length < 10 || d.length < 21) return { ok: false, w: w.length, d: d.length };
  const avg = d.reduce((a, x) => a + x.kcal, 0) / d.length;
  const obs = avg - slope(w) * 7700;
  if (Math.abs(obs - theory) > .3 * theory) return { ok: false, odd: true, obs, w: w.length, d: d.length };
  const next = prev + Math.max(-150, Math.min(150, .25 * (obs - prev)));
  return { ok: true, obs, next, avg };
}
export function streak(closed, today) {
  let n = 0, d = closed.has(today) ? today : addDays(today, -1);
  const joker = new Set();
  for (let i = 0; i < 4000; i++) {
    if (closed.has(d)) n++;
    else { const m = d.slice(0, 7); if (n && !joker.has(m) && closed.has(addDays(d, -1))) joker.add(m); else break; }
    d = addDays(d, -1);
  }
  return n;
}
