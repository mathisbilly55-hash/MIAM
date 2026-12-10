// MIAM - ajouter un aliment : recherche, quantité, création, ajout rapide, sommeil, recettes, repas types.
import { h, icon, btn, iconBtn, field, text, seg, sheet, hap, toast, brief, ask, fmt, buzz } from './ui.js';
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import { numIn, wheels } from './wheel.js';
import { pop, done as chime } from './sfx.js';
import { photoField, thumb, savePhoto } from './photo.js';

/* ---------- Petites vues partagées ---------- */
export const macroLine = n => `P ${fmt(n.p)}, G ${fmt(n.c)}, L ${fmt(n.f)} g`;
const tags = f => [f.nutri ? 'Nutri-Score ' + f.nutri : null, f.nova ? 'NOVA ' + f.nova : null].filter(Boolean);
export function foodRow(f, onTap, end) {
  const sub = [C.impossible(f.per) ? 'Valeurs à vérifier' : '', f.brand || (f.src === 'ciqual' ? 'Aliment de base' : f.src === 'manual' ? 'Créé par toi' : ''), f.code].filter(Boolean).join(', ');
  return h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: onTap }, f.recipeId ? thumb('rec-' + f.recipeId) : null, h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, f.fav ? h('span', { class: 'fav', 'aria-label': 'Favori' }, '★ ') : null, f.name), sub ? h('span', { class: 'hint' }, sub) : null),
    S.noNum() ? null : h('span', { class: 'food-k' }, f.per?.kcal === null || f.per?.kcal === undefined ? '-' : fmt(f.per.kcal), h('small', null, ` kcal/100 ${f.base || 'g'}`))), end || null);
}
// Marque, enseigne et code-barres : de quoi reconnaître le bon produit et éviter les doublons.
function idCard(f) {
  const l = [['Marque', f.brand === 'Recette' ? '' : f.brand], ['Enseigne', f.store], ['Code-barres', f.code], ['Qualité', tags(f).join(', ')]].filter(x => x[1]);
  return l.length ? h('dl', { class: 'ids' }, l.map(([a, b]) => [h('dt', null, a), h('dd', null, b)])) : null;
}
const mealSeg = (value, onPick) => seg(S.MEALS.map(([id, n]) => [id, n === 'Petit-déjeuner' ? 'Matin' : n === 'Déjeuner' ? 'Midi' : n === 'Dîner' ? 'Soir' : n]), value, onPick, 'Repas');

/* ---------- Recherche ---------- */
export function openAdd({ meal = S.mealNow(), day = S.addDay(), focus = true, pick, from } = {}) {
  let m = meal;
  const input = h('input', { type: 'search', class: 'in', placeholder: 'Nom ou code-barres', 'aria-label': 'Chercher un aliment', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search' });
  const list = h('div', { class: 'list', 'aria-live': 'polite' });
  const choose = f => pick ? pick(f, sh) : openQty(f, { meal: m, day, after: () => { input.value = ''; draw(); } });
  const online = async () => {
    const q = input.value.trim(); if (q.length < 2) return;
    const box = h('div', null, h('p', { class: 'hint pad' }, 'Recherche sur Open Food Facts...'));
    list.replaceChildren(box);
    try {
      const { search } = await import('./off.js');
      const r = await search(q);
      if (input.value.trim() !== q) return;
      box.replaceChildren(h('p', { class: 'hint pad' }, (r.length ? `${r.length} produits trouvés en ligne` : 'Aucun produit trouvé en ligne.') + (r.removed ? ` ${r.removed} ${r.removed > 1 ? 'écartés' : 'écarté'} : valeurs nutritionnelles impossibles.` : '')), ...r.map(f => foodRow(f, () => fromOff(f, choose))),
        btn(`Créer « ${q} »`, () => openFoodForm({ name: q }, choose), '', 'edit'), btn('Retour à mes aliments', draw, 'ghost'));
    } catch (e) { box.replaceChildren(h('p', { class: 'err' }, e.message), btn('Réessayer', online, ''), btn('Retour à mes aliments', draw, 'ghost')); }
  };
  function draw() {
    const q = input.value.trim();
    if (!q) {
      const rec = S.recents(), fav = rec.filter(f => f.fav), rest = rec.filter(f => !f.fav);
      const tpl = pick ? [] : db.all('templates');
      list.replaceChildren(
        ...(tpl.length ? [h('h3', null, 'Repas types'), ...tpl.map(t => h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: () => { applyTemplate(t, m, day); sh.close(); } }, thumb('tpl-' + t.id), h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, t.name), h('span', { class: 'hint' }, t.items.map(i => i.name).join(', '))), icon('plus', 20))))] : []),
        ...(fav.length ? [h('h3', null, 'Favoris'), ...fav.map(f => foodRow(f, () => choose(f)))] : []),
        ...(rest.length ? [h('h3', null, 'Récents'), ...rest.map(f => foodRow(f, () => choose(f)))] : []),
        ...(!rec.length ? [h('p', { class: 'empty' }, S.ciqualState.n ? `${fmt(S.ciqualState.n)} aliments de base sont déjà là, même sans réseau. Tape un nom pour commencer.` : 'Tape un nom, ou scanne un produit.')] : []));
      return;
    }
    const r = S.search(q);
    list.replaceChildren(...r.map(f => foodRow(f, () => choose(f))),
      ...(r.length ? [] : [h('p', { class: 'empty' }, `Rien pour « ${q} » sur cet appareil.`)]),
      btn(`Chercher « ${q} » en ligne`, online, r.length ? '' : 'primary', 'search'), btn(`Créer « ${q} »`, () => openFoodForm({ name: q }, choose), 'ghost', 'edit'));
  }
  // Un numéro de code-barres tapé ou collé lance directement la recherche du produit.
  let t, lastCode = ''; input.addEventListener('input', () => { clearTimeout(t); const c = input.value.replace(/\s/g, ''); t = setTimeout(() => { if (/^\d{8,14}$/.test(c) && C.eanOk(c) && c !== lastCode) { if (c.length === 13) { lastCode = c; return lookup(c, choose); } } draw(); }, 90); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const c = input.value.replace(/\s/g, ''); input.blur(); if (C.eanOk(c)) lookup(c, choose); else if (!S.search(input.value).length) online(); } });
  const sh = sheet({ from, title: pick ? 'Choisir un ingrédient' : 'Ajouter un aliment', full: true, body: [pick ? null : mealSeg(m, v => { m = v; }),
    h('div', { class: 'inline' }, input, iconBtn('scan', 'Scanner un code-barres', () => scanThen(choose), 'box')),
    h('div', { class: 'chips' }, pick ? null : h('button', { class: 'chip', onClick: () => { pop(); openQuick({ meal: m, day }); } }, icon('bolt', 16), 'Ajout rapide'), h('button', { class: 'chip', onClick: () => openFoodForm({}, choose) }, icon('edit', 16), 'Créer un aliment')), list] });
  S.loadCiqual().then(draw); draw();
  // Ouverte depuis un repas : pas de clavier pendant l'animation, il s'ouvre quand on touche le champ.
  if (focus && !from) input.focus();
  return sh;
}
function fromOff(f, choose) {
  const mine = S.byCode(f.code); if (mine) return choose(mine);
  if (f.complete) return choose(f);
  import('./off.js').then(o => o.product(f.code)).then(full => full?.complete ? choose(full) : openFoodForm({ ...(full || f) }, choose, 'Cette fiche est incomplète. Recopie les valeurs de l\'étiquette.'))
    .catch(e => toast(e.message));
}
export async function scanThen(choose) {
  const { openScanner } = await import('./scan.js');
  openScanner(code => lookup(code, choose));
}
// Code-barres -> déjà connu ici, sinon Open Food Facts. Un nouveau produit complet est enregistré tout seul.
async function lookup(code, choose) {
  const mine = S.byCode(code); if (mine) return choose(mine);
  const wait = sheet({ title: 'Recherche du produit', body: h('p', { class: 'lead' }, `Code-barres ${code}`) });
  try {
    const { product } = await import('./off.js');
    const f = await product(code);
    if (!wait.el.isConnected) return;
    wait.close();
    if (!f) return openFoodForm({ code }, choose, 'Ce produit n\'est pas encore dans Open Food Facts. Recopie l\'étiquette une fois, MIAM s\'en souviendra.');
    if (!f.complete) return openFoodForm(f, choose, 'La fiche en ligne est incomplète. Complète-la avec l\'étiquette.');
    const saved = S.keepFood(f);
    choose(saved); toast(`Nouveau produit : ${brief(saved.name)}`);
  } catch (e) {
    wait.setBody(h('p', { class: 'lead' }, `Code-barres ${code}`), h('p', { class: 'err' }, e.message), btn('Réessayer', () => { wait.close(); lookup(code, choose); }), btn('Créer ce produit à la main', () => { wait.close(); openFoodForm({ code }, choose); }, 'primary'));
  }
}

/* ---------- Quantité ---------- */
export function openQty(food, { meal, day, entry, after, onPick } = {}) {
  const base = entry?.base || food.base || 'g', liquid = base === 'ml';
  // Boissons et liquides : en litres d'abord, en millilitres si on préfère, ou à la portion.
  const fixed = liquid ? [{ name: 'L', g: 1000 }, { name: 'ml', g: 1 }] : [{ name: base, g: 1 }], nf = fixed.length;
  const units = [...fixed, ...(food.portions || []).filter(p => p.g > 0)];
  const unitOf = name => Math.max(0, units.findIndex(x => x.name === name));
  let m = entry?.meal || meal, fav = !!food.fav;
  // Aliment déjà noté dans ce repas : on part de sa quantité actuelle et on l'ajuste, au lieu d'en créer un deuxième.
  const twin = mm => !entry && !onPick && day ? S.entriesOf(day, mm).find(e => e.foodId === food.id && !e.n) : null;
  let cur = entry || twin(m);
  let u = cur ? unitOf(cur.unit) : food.lastUnit && units.some(x => x.name === food.lastUnit) ? unitOf(food.lastUnit) : units[nf] ? nf : 0;
  const per = entry?.per || S.pickPer(food);
  const first = cur ? cur.qty : food.lastUnit === units[u].name && food.lastQty ? food.lastQty : u >= nf ? 1 : liquid ? .25 : 100;
  // Les molettes tiennent lieu de champ ; le clavier reste accessible d'un appui.
  const q = text(first === null ? '' : String(Math.round(first * 100) / 100).replace('.', ','), { class: 'in num big', inputmode: 'decimal', 'aria-label': 'Quantité', hidden: true });
  const cfg = () => { const v = C.parseNum(q.value) || 0, n = units[u].name; return n === 'L' ? { i: 2, d: 2, u: 'L' } : u >= nf ? { i: 2, d: 1, u: n } : { i: 4, d: v % 1 ? 1 : 0, u: base }; };
  const wh = wheels(C.parseNum(q.value), cfg(), v => { q.value = String(v).replace('.', ','); show(); });
  const out = h('div', { class: 'readout' }), err = h('p', { class: 'err', role: 'alert' }), bump = h('div', { class: 'chips' });
  const grams = () => { const v = C.parseNum(q.value); return v === null ? null : v * units[u].g; };
  const show = () => {
    const g = grams() || 0, n = C.scale(per, g);
    err.textContent = '';
    const soit = units[u].name === base ? '' : liquid ? (units[u].name === 'L' ? `soit ${fmt(g, 0)} ml` : `soit ${fmt(g / 1000, 2)} L`) : `soit ${fmt(g, 1)} ${base}`;
    out.replaceChildren(...(S.noNum() ? [h('p', { class: 'hint' }, soit)] : [h('p', { class: 'rk' }, fmt(n.kcal), h('small', null, ' kcal')), h('p', { class: 'hint' }, macroLine(n) + (soit ? `, ${soit}` : '')),
      h('p', { class: 'hint' }, [['Sucres', n.sugars, 1], ['saturés', n.sat, 1], ['fibres', n.fiber, 1], ['sel', n.salt, 2]].filter(x => x[1] !== null).map(x => `${x[0]} ${fmt(x[1], x[2])} g`).join(', '))]));
  };
  const drawBump = () => bump.replaceChildren(...(units[u].name === 'L' ? [.1, .25, .5] : u >= nf ? [.5, 1] : liquid ? [50, 100, 250] : [10, 50, 100]).map(x => h('button', { class: 'chip', onClick: () => { q.value = String(Math.round(((C.parseNum(q.value) || 0) + x) * 100) / 100).replace('.', ','); wh.set(C.parseNum(q.value), cfg()); pop(); show(); } }, '+' + fmt(x, 2))), q.hidden ? h('button', { class: 'chip', onClick: () => { q.hidden = false; wh.hidden = true; drawBump(); q.focus(); q.select(); } }, icon('keys', 16), 'Clavier') : '');
  q.addEventListener('input', show);
  const save = () => {
    const v = C.parseNum(q.value);
    if (!(v > 0) || v * units[u].g > 10000) { err.textContent = liquid ? 'Indique une quantité entre 0 et 10 L.' : 'Indique une quantité entre 0 et 10 000 ' + base + '.'; q.focus(); return; }
    const data = { qty: v, unit: units[u].name, grams: v * units[u].g };
    if (bad && !entry) { err.textContent = 'Ces valeurs sont impossibles : corrige la fiche avant de l\'ajouter.'; return; }
    if (onPick) { sh.close(); return onPick({ foodId: food.id, name: food.name, per, ...data }); }
    if (entry) { db.put('entries', { ...entry, ...data, meal: m }); sh.close(); toast('Modifié'); return; }
    const saved = S.touchFood({ ...food, fav }, v, units[u].name);
    if (cur) { db.put('entries', { ...cur, ...data, per, meal: m }); chime(); sh.close(); after?.(saved); return toast(`Quantité ajustée : ${brief(food.name)}`); }
    const e = S.addEntry({ day, meal: m, foodId: food.id, name: food.name, brand: food.brand || '', base, per, ...data });
    chime(); sh.close(); after?.(saved);
    toast(brief(food.name), 'Annuler', () => { db.del('entries', e.id); });
  };
  const known = !entry && db.get('foods', food.id);
  // Valeurs impossibles (souvent une erreur sur Open Food Facts) : on le dit clairement et on propose de corriger avec l'étiquette.
  const bad = S.noNum() ? null : C.impossible(per);
  const fixIt = () => { sh.close(); const base = db.get('foods', food.id) || (food.src === 'ciqual' || food.recipeId ? null : { ...food, id: undefined }); if (!base) return; openFoodForm(base, saved => { if (entry) { db.put('entries', { ...entry, per: S.pickPer(saved), name: saved.name }); toast('Valeurs corrigées'); } else openQty(saved, { meal: m, day, after, onPick }); }); };
  const star = h('button', { class: 'chip' + (fav ? ' on' : ''), 'aria-pressed': String(fav), onClick: () => { fav = !fav; star.classList.toggle('on', fav); star.setAttribute('aria-pressed', String(fav)); const f = db.get('foods', food.id); if (f) db.put('foods', { ...f, fav }); else if (food.recipeId) db.put('recipes', { ...db.get('recipes', food.recipeId), fav }); } }, icon('star', 16), 'Favori');
  const ids = entry ? { ...(db.get('foods', food.id) || food), brand: entry.brand } : food;
  const aw = !entry && !S.noNum() && per.kcal !== null ? C.atwater(food.per) : null;
  const same = h('p', { class: 'note' }, icon('info', 18), h('span', null, 'Déjà dans ce repas : la quantité actuelle est reprise, ajuste-la. Pour compléter autrement, utilise l\'ajout rapide.')); same.hidden = !cur || !!entry;
  let unitSeg = null;
  const sh = sheet({ title: food.name, body: [idCard(ids),
    onPick ? null : mealSeg(m, v => { m = v; if (entry) return; const t = twin(m); if (t) { u = unitOf(t.unit); q.value = String(t.qty).replace('.', ','); wh.set(t.qty, cfg()); } cur = t; same.hidden = !cur; unitSeg?.set?.(u); drawBump(); show(); }), same, wh, q, unitSeg = units.length > 1 ? seg(units.map((x, i) => [i, x.name]), u, i => { const g = grams(); u = i; if (g) q.value = String(Math.round(g / units[i].g * 100) / 100).replace('.', ','); wh.set(C.parseNum(q.value), cfg()); drawBump(); show(); }, 'Unité') : null, bump, out, err,
    bad ? h('div', { class: 'note bad' }, icon('info', 18), h('span', null, h('strong', null, 'Valeurs impossibles : '), `${bad}. Recopie l'étiquette du paquet, ou choisis plutôt un aliment de base.`), h('button', { class: 'link', onClick: fixIt }, 'Corriger')) : null,
    !bad && aw?.warn && food.src !== 'recipe' ? h('p', { class: 'note' }, icon('info', 18), h('span', null, `Les calories indiquées (${fmt(food.per.kcal)}) ne collent pas aux protéines, glucides et lipides (environ ${fmt(aw.calc)}). Vérifie l'étiquette.`)) : null,
    onPick || entry ? null : h('div', { class: 'chips' }, star, known && food.src !== 'ciqual' && !food.recipeId ? h('button', { class: 'chip', onClick: () => { sh.close(); openFoodForm(known, f => openQty(f, { meal: m, day, after })); } }, icon('edit', 16), 'Corriger la fiche') : null),
    entry ? h('div', { class: 'chips' }, h('button', { class: 'chip', onClick: () => { sh.close(); removeEntry(entry); } }, icon('trash', 16), 'Supprimer')) : null],
    foot: btn(entry ? 'Enregistrer' : onPick ? 'Ajouter à la recette' : cur ? 'Ajuster la quantité' : 'Ajouter', save, 'primary') });
  drawBump(); show();
}
export function removeEntry(e) { db.del('entries', e.id); toast(`Supprimé : ${brief(e.name)}`, 'Annuler', () => db.put('entries', e)); }
export function editEntry(e) {
  if (e.n) return openQuick({ entry: e });
  openQty({ ...(S.findFood(e.foodId) || {}), id: e.foodId, name: e.name, brand: e.brand, src: null }, { entry: e });
}

/* ---------- Ajout rapide ---------- */
const dayName = d => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(C.toDate(d));
export function openQuick({ meal = S.mealNow(), day = S.addDay(), entry } = {}) {
  let m = entry?.meal || meal; const n = entry?.n || {};
  const name = text(entry?.name || '', { placeholder: 'Restaurant, goûter...', maxlength: 80 }), k = wheels(n.kcal, { i: 4, d: 0, u: 'kcal' }), p = numIn(n.p, { w: { i: 3, u: 'g' } }), c = numIn(n.c, { w: { i: 3, u: 'g' } }), f = numIn(n.f, { w: { i: 3, u: 'g' } }), err = h('p', { class: 'err', role: 'alert' });
  const save = () => {
    const kcal = S.noNum() ? n.kcal ?? null : k.read();
    if (!S.noNum() && !(kcal > 0)) { err.textContent = 'Fais rouler les chiffres pour indiquer les calories.'; return; }
    const d = { meal: m, name: name.value.trim() || 'Ajout rapide', n: { kcal, p: C.parseNum(p.value), c: C.parseNum(c.value), f: C.parseNum(f.value), sugars: null, sat: null, fiber: null, salt: null } };
    if (entry) db.put('entries', { ...entry, ...d }); else { const e = S.addEntry({ day, ...d }); chime(); toast(brief(d.name), 'Annuler', () => db.del('entries', e.id)); }
    sh.close();
  };
  const sh = sheet({ title: entry ? 'Modifier' : 'Ajout rapide', body: [mealSeg(m, v => { m = v; }), S.noNum() ? null : k, field('Nom', name), S.noNum() ? null : [ h('div', { class: 'grid3' }, field('Protéines (g)', p), field('Glucides (g)', c), field('Lipides (g)', f))], err,
    entry ? h('div', { class: 'chips' }, h('button', { class: 'chip', onClick: () => { sh.close(); removeEntry(entry); } }, icon('trash', 16), 'Supprimer')) : null], foot: btn(entry ? 'Enregistrer' : 'Ajouter', save, 'primary') });
  if (S.noNum()) name.focus();
}

/* ---------- Fiche aliment ---------- */
export function openFoodForm(f = {}, then, intro) {
  const per = f.per || {}, name = text(f.name, { maxlength: 140 }), brand = text(f.brand, { maxlength: 60 });
  const defs = [['kcal', 'Calories (kcal)'], ['p', 'Protéines (g)'], ['c', 'Glucides (g)'], ['f', 'Lipides (g)'], ['sugars', 'dont sucres (g)'], ['sat', 'dont saturés (g)'], ['fiber', 'Fibres (g)'], ['salt', 'Sel (g)']];
  const ins = Object.fromEntries(defs.map(([k]) => [k, numIn(per[k], { w: k === 'kcal' ? { i: 3, u: 'kcal' } : k === 'salt' ? { i: 2, d: 2, u: 'g' } : { i: 3, d: 1, u: 'g' } })]));
  const code = text(f.code, { inputmode: 'numeric', maxlength: 14 });
  // Solide (valeurs pour 100 g) ou liquide (pour 100 ml, la quantité se notera ensuite en litres).
  const pn = text(f.portions?.[0]?.name || '', { placeholder: '1 pot, 1 tranche...', maxlength: 30 }), err = h('p', { class: 'err', role: 'alert' });
  let pg = numIn(f.portions?.[0]?.g, { w: { i: 4, u: f.base === 'ml' ? 'ml' : 'g' } });
  const pgBox = h('div', null, field(f.base === 'ml' ? 'Volume de la portion' : 'Poids de la portion', pg));
  const base = seg([['g', 'Solide, pour 100 g'], ['ml', 'Liquide, pour 100 ml']], f.base || 'g', v => { const was = pg.value; pg = numIn(C.parseNum(was), { w: { i: 4, u: v } }); pgBox.replaceChildren(field(v === 'ml' ? 'Volume de la portion' : 'Poids de la portion', pg)); pn.placeholder = v === 'ml' ? '1 verre, 1 canette...' : '1 pot, 1 tranche...'; }, 'Solide ou liquide');
  if (f.base === 'ml') pn.placeholder = '1 verre, 1 canette...';
  let warned = false, twin = false;
  const save = () => {
    const v = Object.fromEntries(defs.map(([k]) => [k, C.parseNum(ins[k].value)]));
    const bad = !name.value.trim() ? name : ['kcal', 'p', 'c', 'f'].map(k => v[k] === null || v[k] < 0 ? ins[k] : null).find(Boolean) || (v.kcal > 950 ? ins.kcal : v.p + v.c + v.f > 101 ? ins.c : null);
    if (bad) { err.textContent = bad === name ? 'Donne un nom à l\'aliment.' : bad === ins.kcal && v.kcal > 950 ? 'Plus de 950 kcal pour 100 g, c\'est impossible. As-tu recopié les kJ ?' : v.p + v.c + v.f > 101 ? 'Le total dépasse 100 g. Vérifie que les valeurs sont bien pour 100 g.' : 'Calories, protéines, glucides et lipides sont nécessaires. Mets 0 si c\'est 0.'; bad.focus(); return; }
    const cb = code.value.replace(/\D/g, '');
    if (cb && !C.eanOk(cb)) { err.textContent = 'Ce code-barres est incorrect. Vérifie les chiffres ou laisse vide.'; code.focus(); return; }
    const dup = S.byCode(cb, f.id) || (!twin && db.all('foods').find(x => x.id !== f.id && x.src !== 'ciqual' && C.norm(x.name + ' ' + (x.brand || '')) === C.norm(name.value + ' ' + brand.value)));
    if (dup) {
      twin = true;
      err.replaceChildren(`Doublon : « ${dup.name} »${dup.brand ? ` de ${dup.brand}` : ''} existe déjà. `, h('button', { class: 'link', onClick: () => { sh.close(); if (then) then(dup); else openFoodForm(dup); } }, 'Utiliser celui-là'), S.byCode(cb, f.id) ? '' : ' Sinon, appuie encore pour créer quand même.');
      return;
    }
    const a = C.atwater({ ...per, ...v });
    if (a.warn && !warned) { warned = true; err.textContent = `Les calories semblent incohérentes : environ ${fmt(a.calc)} kcal d'après les autres valeurs. Vérifie, puis appuie encore pour garder quand même.`; return; }
    const g = C.parseNum(pg.value);
    const { complete, key, ...keep } = f;
    const saved = db.put('foods', { ...keep, id: f.id || undefined, code: cb || null, name: name.value.trim(), brand: brand.value.trim(), base: base.value, per: { ...per, ...v }, src: f.src || 'manual', portions: g > 0 ? [{ name: pn.value.trim() || 'portion', g }] : [] });
    sh.close(); if (then) then(saved); else toast('Aliment enregistré');
  };
  const sh = sheet({ title: f.id && db.get('foods', f.id) ? 'Corriger la fiche' : 'Créer un aliment', full: true, body: [intro ? h('p', { class: 'note' }, icon('info', 18), h('span', null, intro)) : null, field('Nom', name), field('Marque ou enseigne', brand), h('div', { class: 'inline low' }, field('Code-barres', code), iconBtn('scan', 'Scanner le code-barres', async () => { const { openScanner } = await import('./scan.js'); openScanner(c => { code.value = c; }); }, 'box')), base, h('div', { class: 'grid2' }, defs.map(([k, l]) => field(l, ins[k]))), h('div', { class: 'grid2' }, field('Nom d\'une portion', pn), pgBox), err], foot: btn('Enregistrer', save, 'primary') });
  if (!f.name) name.focus();
}

/* ---------- Recettes ---------- */
export function openRecipe(r = { name: '', items: [] }) {
  const items = (r.items || []).map(x => ({ ...x }));
  const name = text(r.name, { maxlength: 80, placeholder: 'Curry de lentilles' }), cooked = numIn(r.cookedG, { w: { i: 4, u: 'g' } }), serv = numIn(r.servings || 4, { w: { i: 2, u: 'portions' } });
  const rid = r.id || db.uuid(), photo = photoField('rec-' + rid, 'Ajouter une photo');
  const list = h('div', { class: 'list' }), out = h('p', { class: 'hint' }), err = h('p', { class: 'err', role: 'alert' });
  const draw = () => {
    list.replaceChildren(...items.map((i, k) => h('div', { class: 'food' }, h('div', { class: 'food-b' }, h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, i.name), h('span', { class: 'hint' }, `${fmt(i.grams, 1)} g`))), iconBtn('trash', 'Retirer ' + i.name, () => { items.splice(k, 1); draw(); }))));
    const { per, total, raw } = C.recipePer(items, C.parseNum(cooked.value)), sv = C.parseNum(serv.value);
    out.textContent = !items.length ? '' : S.noNum() ? `${fmt(raw)} g d'ingrédients.` : `${fmt(raw)} g d'ingrédients crus` + (sv > 0 ? `, soit ${fmt(per.kcal * total / 100 / sv)} kcal par portion de ${fmt(total / sv)} g.` : '.');
  };
  cooked.addEventListener('input', draw); serv.addEventListener('input', draw);
  const save = () => {
    if (!name.value.trim() || !items.length) { err.textContent = !name.value.trim() ? 'Donne un nom à la recette.' : 'Ajoute au moins un ingrédient.'; return; }
    photo.save('rec-' + rid);
    db.put('recipes', { ...r, id: rid, name: name.value.trim(), items, cookedG: C.parseNum(cooked.value) || null, servings: C.parseNum(serv.value) || null });
    sh.close(); toast('Recette enregistrée');
  };
  const sh = sheet({ title: r.id ? 'Modifier la recette' : 'Nouvelle recette', full: true, body: [photo, field('Nom', name), h('h3', null, 'Ingrédients crus'), list, btn('Ajouter un ingrédient', () => openAdd({ pick: (f, s2) => openQty(f, { onPick: x => { items.push(x); s2.close(); draw(); } }) }), '', 'plus'),
    h('div', { class: 'grid2' }, field('Poids une fois cuit (g)', cooked, 'Pèse le plat. Vide : poids cru.'), field('Nombre de portions', serv)), out, err,
    r.id ? btn('Supprimer la recette', async () => { if (await ask('Supprimer la recette ?', 'Les repas déjà notés ne changent pas.', 'Supprimer', true)) { db.del('recipes', r.id); savePhoto('rec-' + r.id, ''); sh.close(); } }, 'ghost', 'trash') : null], foot: btn('Enregistrer', save, 'primary') });
  draw();
}

/* ---------- Repas types et copie ---------- */
const bare = ({ id, createdAt, updatedAt, deletedAt, order, day, meal, ...e }) => e;
export function copyEntries(list, meal, day) {
  const made = list.map(e => S.addEntry({ ...bare(e), meal: meal || e.meal, day }));
  toast(`${made.length} ${made.length > 1 ? 'aliments copiés' : 'aliment copié'}`, 'Annuler', () => made.forEach(e => db.del('entries', e.id)));
}
export const applyTemplate = (t, meal, day) => copyEntries(t.items, meal, day);
// Repas type : nouveau à partir d'un repas du journal, ou déjà enregistré.
export function saveTemplate(list) { editTemplate({ items: list.map(bare) }); }
export function editTemplate(x) {
  const id = x.id || db.uuid(), name = text(x.name || '', { placeholder: 'Petit-déjeuner de semaine', maxlength: 60 }), photo = photoField('tpl-' + id, 'Ajouter une photo');
  const sh = sheet({ title: x.id ? 'Modifier le repas type' : 'Nouveau repas type', full: true, body: [photo, field('Nom', name), h('p', { class: 'hint' }, x.items.map(e => e.name).join(', '))], foot: btn('Enregistrer', () => { if (!name.value.trim()) return name.focus(); photo.save('tpl-' + id); db.put('templates', { ...x, id, name: name.value.trim() }); sh.close(); toast('Repas type enregistré'); }, 'primary') });
}
export function copyTo(list, meal) {
  const d = h('input', { type: 'date', class: 'in', value: C.addDays(S.ui.day, 1) });
  const sh = sheet({ title: 'Copier ce repas', body: [field('Vers le', d)], foot: btn('Copier', () => { if (!d.value) return; sh.close(); copyEntries(list, meal, d.value); }, 'primary') });
}

/* ---------- Sommeil ---------- */
const hm = m => `${Math.floor(m / 60)} h ${C.pad(m % 60)}`;
export function openSleep(day = S.today()) {
  const now = db.get('sleep', day), last = now || S.sleeps().at(-1) || {};
  const d = h('input', { type: 'date', class: 'in', value: day, max: S.today() }), bed = h('input', { type: 'time', class: 'in', value: last.bed || '23:00' }), wake = h('input', { type: 'time', class: 'in', value: last.wake || '07:00' });
  const out = h('div', { class: 'readout', role: 'status' }), err = h('p', { class: 'err', role: 'alert' });
  const val = () => bed.value && wake.value ? C.sleepMin(bed.value, wake.value) : 0;
  const show = () => { const m = val(); out.replaceChildren(m ? h('p', { class: 'rk' }, hm(m)) : ''); };
  bed.addEventListener('input', show); wake.addEventListener('input', show);
  const sh = sheet({ title: 'Sommeil', body: [field('Nuit qui se termine le', d), h('div', { class: 'grid2' }, field('Couché à', bed), field('Levé à', wake)), out, err], foot: btn('Enregistrer', () => {
    const m = val(); if (!d.value || m < 30 || m > 16 * 60) { err.textContent = 'Vérifie les heures : la nuit doit durer entre 30 minutes et 16 heures.'; return; }
    const had = db.get('sleep', d.value); db.put('sleep', { id: d.value, min: m, bed: bed.value, wake: wake.value }); sh.close(); toast(had ? 'Nuit de ce jour remplacée' : 'Nuit enregistrée', had ? 'Annuler' : null, () => db.put('sleep', had));
  }, 'primary') });
  show();
}

/* ---------- Bouton + ---------- */
export function openPlus() {
  const go = fn => () => { sh.close(); fn(); };
  const tile = (ic, t, fn) => hap(h('button', { class: 'tile', onClick: () => { pop(); go(fn)(); } }, icon(ic, 28), h('span', null, t)));
  const day = S.addDay(), when = day === S.today() ? null : h('p', { class: 'hint when' }, `Pour le ${dayName(day)}`);
  const sh = sheet({ title: 'Ajouter', body: [when, h('div', { class: 'tiles' }, tile('scan', 'Scanner', () => scanThen(f => openQty(f, { meal: S.mealNow(), day }))), tile('search', 'Chercher', () => openAdd({ day })), tile('bolt', 'Ajout rapide', () => openQuick({ day })), tile('moon', 'Sommeil', () => openSleep(day > S.today() ? S.today() : day)))] });
}
