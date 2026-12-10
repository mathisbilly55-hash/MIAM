// MIAM - questions fréquentes posées aux données.
import * as db from './db.js';
import * as C from './calc.js';

export const VERSION = '2.4.0';
export const GITHUB = 'mathisbilly55-hash';
export const MEALS = [['pdj', 'Petit-déjeuner'], ['dej', 'Déjeuner'], ['din', 'Dîner'], ['col', 'Collation']];
export const mealName = id => MEALS.find(m => m[0] === id)?.[1] || 'Repas';
// Le bouton + ajoute au jour affiché dans le Journal ; depuis les autres onglets, toujours à aujourd'hui.
export const addDay = () => ui.tab === 'journal' ? ui.day : today();
export const ui = { tab: 'journal', day: null, month: null, foodsTab: 'fav', period: 'week' };

export const today = () => C.todayStr(new Date(), db.settings().dayEnd || 0);
export function mealNow() { const n = new Date(), t = n.getHours() + n.getMinutes() / 60; return t < 4 ? 'din' : t < 10.75 ? 'pdj' : t < 15 ? 'dej' : t < 18 ? 'col' : 'din'; }
export const profile = () => db.get('profile', 'me') || { id: 'me', name: '', health: {} };
// Calcul refait seulement si une des tables citées a changé.
const memo = (stores, fn) => { let key, val; return () => { const k = stores.map(db.version).join(); if (k !== key) { val = fn(); key = k; } return val; }; };
const byId = (a, b) => a.id < b.id ? -1 : 1;
const allKg = memo(['weights'], () => db.all('weights').filter(w => w.kg > 0).sort(byId).map(w => ({ ...w, day: w.id })));
export const weights = () => [...allKg()];
export const lastKg = () => allKg().at(-1)?.kg ?? null;
export const safe = () => C.safety(profile(), lastKg(), today());
export const noNum = () => { const p = profile(); return p.noNumbers ?? !!p.health?.ed; };
export const calcTarget = (p = profile(), kg = lastKg()) => C.computeTarget(p, kg, today());

const allTargets = memo(['targets'], () => db.all('targets').sort(byId));
export function targetFor(day) {
  if (!safe().canTarget) return null;
  const l = allTargets();
  return l.findLast(t => t.id <= day) || l[0] || null;
}
export function saveTarget(t) {
  return db.put('targets', { id: today(), kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f), fiber: t.fiber || 25, manual: !!t.manual });
}

const byDay = memo(['entries'], () => {
  const m = new Map();
  for (const e of db.all('entries')) { const l = m.get(e.day); if (l) l.push(e); else m.set(e.day, [e]); }
  for (const l of m.values()) l.sort((a, b) => (a.order || 0) - (b.order || 0));
  return m;
});
export const entriesOf = (day, meal) => (byDay().get(day) || []).filter(e => !meal || e.meal === meal);
export const nutr = e => e.n || C.scale(e.per, e.grams || 0);
export const totals = day => C.sum(entriesOf(day).map(nutr));
export const isClosed = day => !!db.get('days', day)?.closed;
export const closedSet = memo(['days'], () => new Set(db.all('days').filter(d => d.closed).map(d => d.id)));
const kcalOf = e => Number(e.n ? e.n.kcal : (e.per?.kcal ?? 0) * (e.grams || 0) / 100) || 0;
export const dayKcal = (d, l = entriesOf(d)) => l.reduce((a, e) => a + kcalOf(e), 0);
export const kcalByDay = memo(['entries'], () => { const m = new Map(); for (const [d, l] of byDay()) m.set(d, dayKcal(d, l)); return m; });

// État d'une journée : calories respectées (au plus la cible), dépassées, ou simplement notées (sans cible ou sans chiffres).
// Rien de noté : aucun état.
export function calState(day) {
  if (!entriesOf(day).length) return null;
  const t = noNum() ? null : targetFor(day);
  return !t ? 'noted' : (kcalByDay().get(day) || 0) <= t.kcal ? 'ok' : 'over';
}
export const kept = day => { const s = calState(day); return s === 'ok' || (s === 'noted' && noNum()); };
let order = Date.now();
export function addEntry(e) { return db.put('entries', { order: ++order, ...e }); }

/* ---------- Catalogue ---------- */
let ciqual = null, loading = null, ciqMap = new Map();
export const ciqualState = { n: 0, error: null };
export function loadCiqual() {
  return loading ||= fetch('./data/ciqual.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
    // Boissons, laits, jus et soupes : notés en litres.
    const dry = /poudre|moulu|feuille|déshydrat|lyophilis|cube|tablette|concentré sucré/i, wet = r => (r[2] === 1 || /^(lait|jus|nectar|soupe|velouté|bouillon|smoothie|boisson|eau|sirop|soda|bière|vin|cidre)\b/i.test(r[1])) && !dry.test(r[1]);
    ciqual = j.rows.map(r => ({ id: 'ciq:' + r[0], name: r[1], brand: '', src: 'ciqual', base: wet(r) ? 'ml' : 'g',
      per: { kcal: r[3], p: r[4], c: r[5], sugars: r[6], f: r[7], sat: r[8], fiber: r[9], salt: r[10], alcohol: r[11], polyols: r[12] } }));
    ciqMap = new Map(ciqual.map(f => [f.id, f]));
    ciqualState.n = ciqual.length; ciqualState.error = null;
  }).catch(e => { ciqualState.error = e; loading = null; });
}
export const recipeFood = r => {
  const { per, total } = C.recipePer(r.items || [], r.cookedG);
  return { id: 'rec:' + r.id, recipeId: r.id, name: r.name, brand: 'Recette', src: 'recipe', base: 'g', per,
    portions: r.servings > 0 && total > 0 ? [{ name: 'portion', g: total / r.servings }] : [], lastUsed: r.lastUsed, uses: r.uses, fav: r.fav };
};
export const findFood = id => id?.startsWith('rec:') ? (r => r && recipeFood(r))(db.get('recipes', id.slice(4))) : db.get('foods', id) || ciqMap.get(id) || null;
// Un même produit peut être lu avec ou sans zéros devant (UPC et EAN) : on compare sans eux.
const bare = c => String(c || '').replace(/^0+/, '');
export const byCode = (code, notId) => bare(code) ? db.all('foods').find(f => f.id !== notId && f.code && bare(f.code) === bare(code)) || null : null;
export function keepFood(f) { const { complete, key, ...clean } = f; return byCode(f.code) || db.put('foods', clean); }
const allSleep = memo(['sleep'], () => db.all('sleep').filter(x => x.min > 0).sort(byId).map(x => ({ ...x, day: x.id })));
export const sleeps = () => [...allSleep()];
export function recents() {
  return [...db.all('foods').filter(f => f.lastUsed), ...db.all('recipes').filter(r => r.lastUsed).map(recipeFood)]
    .sort((a, b) => a.lastUsed < b.lastUsed ? 1 : -1).slice(0, 25);
}
const words = new WeakMap(); // mots de chaque aliment, préparés une seule fois
export function search(q) {
  const key = f => { let w = words.get(f); if (!w) { const k = C.norm(f.name + ' ' + (f.brand || '')); w = k.split(' '); w.size = k.length; words.set(f, w); } return w; };
  const mine = [...db.all('foods'), ...db.all('recipes').map(recipeFood)], have = new Set(mine.map(f => f.id));
  const pool = [...mine.map(f => [f, 14 + Math.min(f.uses || 0, 10) + (f.fav ? 6 : 0)]), ...(ciqual || []).filter(f => !have.has(f.id)).map(f => [f, 0])];
  const nq = C.norm(q).replace(/[sx]$/, '');
  const head = f => { const x = C.norm(f.name.split(',')[0]).replace(/[sx]$/, ''); return x === nq || (nq.length > 4 && C.near(x, nq)) ? 7 : 0; };
  const run = fuzzy => pool.map(([f, b]) => { const v = C.score(q, key(f), fuzzy); return v > 0 ? [f, v + b + head(f)] : null; }).filter(Boolean);
  let r = run(false);
  if (r.length < 4) r = run(true);
  return r.sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]);
}
export function touchFood(f, qty, unit) {
  const patch = { lastUsed: new Date().toISOString(), uses: (f.uses || 0) + 1 };
  if (f.recipeId) { const r = db.get('recipes', f.recipeId); if (r) db.put('recipes', { ...r, ...patch }); return f; }
  const { key, ...clean } = f;
  return db.put('foods', { ...clean, ...patch, lastQty: qty, lastUnit: unit });
}
// Une journée clôturée sans rien de noté ne compte pas dans les moyennes.
export function closedDays() { const k = kcalByDay(); return [...closedSet()].map(day => ({ day, kcal: k.get(day) || 0 })).filter(d => d.kcal > 0); }
// Moyennes : toutes les journées notées. Celle d'aujourd'hui compte seulement une fois clôturée, car elle n'est pas finie.
export function notedDays() { const t = today(), c = closedSet(); return [...kcalByDay()].map(([day, kcal]) => ({ day, kcal })).filter(d => d.kcal > 0 && (d.day < t || (d.day === t && c.has(t)))); }
export const pickPer = f => Object.fromEntries(C.NUTRIENTS.map(k => [k, f.per?.[k] ?? null]));
