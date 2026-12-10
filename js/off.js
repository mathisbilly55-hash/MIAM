// MIAM - seul fichier qui parle à Open Food Facts (licence ODbL).
// Limites officielles : 15 produits et 10 recherches par minute. Jamais de recherche à chaque frappe.
import { parseNum, impossible } from './calc.js';
import { framed } from './ui.js';
const HOST = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_fr,brands,stores,nutriments,nutriscore_grade,nutrition_grades,nova_group,serving_size,serving_quantity,quantity';
const used = { product: [], search: [] }, MAX = { product: 14, search: 9 };
export class OffError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }
function slot(kind) {
  const now = Date.now();
  used[kind] = used[kind].filter(t => now - t < 60000);
  if (used[kind].length >= MAX[kind]) throw new OffError('limit', `Trop de demandes à Open Food Facts. Réessaie dans ${Math.ceil((60000 - (now - used[kind][0])) / 1000)} secondes.`);
  used[kind].push(now);
}
async function ask(url) {
  if (navigator.onLine === false) throw new OffError('offline', 'Pas de connexion. Tes aliments déjà utilisés restent disponibles.');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  let r;
  try { r = await fetch(url, { signal: ctl.signal, credentials: 'omit' }); }
  catch (e) { if (framed) throw new OffError('network', 'La recherche en ligne est bloquée dans l\'aperçu Claude. Elle marche une fois MIAM sur GitHub.'); throw new OffError('network', e.name === 'AbortError' ? 'Open Food Facts met trop de temps à répondre. Réessaie.' : 'Open Food Facts est injoignable pour le moment.'); }
  finally { clearTimeout(t); }
  if (r.status === 404) return null;
  if (r.status === 429 || r.status === 503) throw new OffError('limit', 'Open Food Facts est saturé. Réessaie dans une minute.');
  if (!r.ok) throw new OffError('http', `Open Food Facts a répondu par une erreur (${r.status}).`);
  try { return await r.json(); } catch { throw new OffError('http', 'Réponse illisible de Open Food Facts.'); }
}
const pos = v => { const n = parseNum(v); return n !== null && n >= 0 ? n : null; };
export function toFood(p, code) {
  const n = p.nutriments || {}, g = k => pos(n[k + '_100g']);
  let kcal = g('energy-kcal');
  if (kcal === null) { const kj = g('energy-kj') ?? g('energy'); if (kj !== null) kcal = kj / 4.184; }
  const sodium = g('sodium'), vol = g('alcohol');
  const ml = /\d\s*(ml|cl|l)\b/i.test(p.quantity || '');
  const f = {
    code: String(p.code || code || ''), name: String(p.product_name_fr || p.product_name || '').trim().slice(0, 140),
    brand: String(Array.isArray(p.brands) ? p.brands[0] || '' : (p.brands || '').split(',')[0]).trim().slice(0, 60), store: String(Array.isArray(p.stores) ? p.stores.join(', ') : p.stores || '').trim().slice(0, 60), src: 'off', base: ml ? 'ml' : 'g',
    per: { kcal, p: g('proteins'), c: g('carbohydrates'), sugars: g('sugars'), f: g('fat'), sat: g('saturated-fat'), fiber: g('fiber'),
      salt: g('salt') ?? (sodium !== null ? sodium * 2.5 : null), alcohol: vol !== null ? vol * .789 : null, polyols: g('polyols') },
    nutri: /^[a-e]$/.test(p.nutriscore_grade || p.nutrition_grades || '') ? (p.nutriscore_grade || p.nutrition_grades).toUpperCase() : null,
    nova: [1, 2, 3, 4].includes(Number(p.nova_group)) ? Number(p.nova_group) : null, portions: [],
  };
  f.id = 'off:' + f.code;
  const sq = pos(p.serving_quantity) ?? pos(/([\d.,]+)\s*(g|ml)\b/i.exec(p.serving_size || '')?.[1]);
  if (sq > 0 && sq < 2000) f.portions.push({ name: 'portion', g: sq });
  f.complete = [f.per.kcal, f.per.p, f.per.c, f.per.f].every(v => v !== null);
  return f;
}
export async function product(code) {
  slot('product');
  const q = `${encodeURIComponent(code)}.json?fields=${FIELDS}`;
  let j;
  try { j = await ask(`${HOST}/api/v2/product/${q}`); }
  catch (e) { if (e.kind !== 'http') throw e; j = await ask(`${HOST}/api/v3/product/${q}`); }
  if (!j || !j.product || j.status === 0) return null;
  return toFood(j.product, code);
}
// Essai réel de la connexion, lancé depuis Profil.
export async function check() {
  const out = [], go = async (name, fn) => { const t = performance.now(); try { const d = await fn(); out.push({ name, ok: true, d, ms: Math.round(performance.now() - t) }); } catch (e) { out.push({ name, ok: false, d: e.message }); } };
  await go('Code-barres', async () => { const f = await product('3017620422003'); if (!f) throw new OffError('http', 'Produit témoin introuvable.'); return f.name; });
  await go('Recherche par nom', async () => { const l = await search('yaourt'); if (!l.length) throw new OffError('http', 'Aucun résultat reçu.'); return `${l.length} produits reçus`; });
  return out;
}
export async function search(q) {
  slot('search');
  let list;
  try {
    const j = await ask(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=fr&page_size=24&fields=${FIELDS}`);
    if (Array.isArray(j?.hits)) list = j.hits;
  } catch (e) { if (e.kind === 'limit' || e.kind === 'offline') throw e; }
  if (!list) {
    const j = await ask(`${HOST}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`);
    list = j?.products || [];
  }
  // Produits aux valeurs impossibles (erreurs de saisie sur Open Food Facts) : écartés de la liste.
  const seen = new Set(), all = list.map(p => toFood(p)).filter(f => f.code && f.name && !seen.has(f.id) && seen.add(f.id)), out = all.filter(f => !impossible(f.per));
  out.removed = all.length - out.length;
  return out;
}
