// MIAM - onglet Aliments.
import { h, icon, btn, iconBtn, seg, fmt, toast, brief } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as A from './add.js';
import { thumb } from './photo.js';
const redraw = () => document.dispatchEvent(new Event('miam'));
const add = f => A.openQty(f, { meal: S.mealNow(), day: S.addDay() });
const byName = (a, b) => a.name.localeCompare(b.name, 'fr');
const remove = (store, r) => { db.del(store, r.id); toast(`Supprimé : ${brief(r.name)}`, 'Annuler', () => db.put(store, r)); };
const simple = (pic, title, sub, tap, del) => h('div', { class: 'food' }, h('button', { class: 'food-b', onClick: tap }, thumb(pic), h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, title), h('span', { class: 'hint' }, sub))), del);
function list() {
  const t = S.ui.foodsTab;
  if (t === 'fav') { const l = [...db.all('foods').filter(f => f.fav), ...db.all('recipes').filter(r => r.fav).map(S.recipeFood)].sort(byName); return l.length ? l.map(f => A.foodRow(f, () => add(f))) : [h('p', { class: 'empty' }, 'Appuie sur Favori en ajoutant un aliment : il apparaîtra ici.')]; }
  if (t === 'mine') { const l = db.all('foods').filter(f => f.src !== 'ciqual').sort(byName); return [btn('Créer un aliment', () => A.openFoodForm({}), '', 'plus'), ...(l.length ? l.map(f => A.foodRow(f, () => add(f), [iconBtn('edit', 'Corriger ' + f.name, () => A.openFoodForm(f)), iconBtn('trash', 'Supprimer ' + f.name, () => remove('foods', f))])) : [h('p', { class: 'empty' }, 'Les produits scannés et les aliments que tu crées sont rangés ici.')])]; }
  if (t === 'rec') { const l = db.all('recipes').sort(byName); return [btn('Nouvelle recette', () => A.openRecipe(), '', 'plus'), ...(l.length ? l.map(r => simple('rec-' + r.id, r.name, `${r.items.length} ${r.items.length > 1 ? 'ingrédients' : 'ingrédient'}` + (r.servings ? `, ${fmt(r.servings, 1)} portions` : ''), () => A.openRecipe(r), iconBtn('plus', 'Manger ' + r.name, () => add(S.recipeFood(r))))) : [h('p', { class: 'empty' }, 'Pèse les ingrédients une fois, MIAM calcule la portion.')])]; }
  const l = db.all('templates').sort(byName);
  return l.length ? l.map(x => simple('tpl-' + x.id, x.name, x.items.map(i => i.name).join(', '), () => { A.applyTemplate(x, S.mealNow(), S.addDay()); }, [iconBtn('edit', 'Modifier ' + x.name, () => A.editTemplate(x)), iconBtn('trash', 'Supprimer ' + x.name, () => remove('templates', x))])) : [h('p', { class: 'empty' }, 'Dans le journal, ouvre les options d\'un repas et choisis « Enregistrer comme repas type ».')];
}
export const view = () => [h('h1', null, 'Aliments'),
  h('div', { class: 'inline' }, h('button', { class: 'in fake', onClick: () => A.openAdd({}) }, icon('search', 18), 'Chercher un aliment'), iconBtn('scan', 'Scanner', () => A.scanThen(add), 'box')),
  seg([['fav', 'Favoris'], ['mine', 'Produits'], ['rec', 'Recettes'], ['tpl', 'Repas']], S.ui.foodsTab, v => { S.ui.foodsTab = v; redraw(); }, 'Catégorie'),
  h('div', { class: 'list' }, list()),
  h('p', { class: 'hint src' }, S.ciqualState.n ? `${fmt(S.ciqualState.n)} aliments de base : Anses, table Ciqual 2025. ` : '', 'Produits emballés : ', h('a', { href: 'https://fr.openfoodfacts.org', target: '_blank', rel: 'noopener' }, 'Open Food Facts'), ', licence ODbL.')];
