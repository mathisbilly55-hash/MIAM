// MIAM - onglet Profil, premier lancement, sauvegarde, rappels.
import { h, s as svg, icon, iconBtn, btn, field, text, seg, toggle, row, sheet, toast, ask, fmt, giveFile, pickFile, closeAll, framed, isIOS } from './ui.js';
export { framed };
import * as db from './db.js';
import * as C from './calc.js';
import * as S from './state.js';
import * as G from './sync.js';
import * as A from './account.js';
import { rankTag } from './rank.js';
import * as F from './social.js';
import { numIn } from './wheel.js';
import { avatar, openMyPhoto } from './photo.js';
import { setOn, setVib, pop, buzz } from './sfx.js';
import { openAccount, openAuth } from './login.js';

const redraw = () => document.dispatchEvent(new Event('miam'));
export const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const logo = size => h('img', { src: './logo.png', alt: 'Logo MIAM', width: size, height: size, class: 'logo', style: { 'border-radius': size * .225 + 'px' } });

/* ---------- Formulaires ---------- */
function bodyForm(p) {
  const now = S.lastKg();
  const f = {
    name: text(p.name || '', { maxlength: 40, autocomplete: 'given-name' }), sex: seg([['F', 'Femme'], ['H', 'Homme']], p.sex, null, 'Sexe biologique'),
    birth: h('input', { type: 'date', class: 'in', value: p.birth || '', max: S.today(), min: '1910-01-01' }), height: numIn(p.height, { w: { i: 3, u: 'cm' } }), kg: numIn(now, { w: { i: 3, d: 1, u: 'kg' } }), fat: numIn(p.bodyfat, { w: { i: 2, d: 1, u: '%' } }),
    act: h('select', { class: 'in' }, [[1.2, 'Sédentaire : bureau, pas de sport'], [1.375, 'Légère : 1 à 3 séances par semaine'], [1.55, 'Modérée : 3 à 5 séances'], [1.725, 'Soutenue : 6 à 7 séances'], [1.9, 'Très soutenue : deux fois par jour']].map(([v, t]) => h('option', { value: v, selected: v === (p.activity || 1.2) }, t))),
  };
  const err = h('p', { class: 'err', role: 'alert' });
  return { el: [field('Prénom', f.name), h('div', { class: 'field' }, h('span', { class: 'lab' }, 'Sexe biologique'), f.sex, h('p', { class: 'hint' }, 'Utilisé seulement dans la formule de dépense.')), field('Date de naissance', f.birth), h('div', { class: 'grid2' }, field('Taille (cm)', f.height), field('Poids (kg)', f.kg)), field('Activité', f.act), field('Masse grasse en %, facultatif', f.fat), err],
    read() {
      const height = C.parseNum(f.height.value), kg = C.parseNum(f.kg.value), fat = f.fat.value.trim() ? C.parseNum(f.fat.value) : null, age = C.ageOn(f.birth.value, S.today());
      const e = !f.sex.value ? 'Choisis un sexe biologique.' : !(age >= 5 && age < 115) ? 'Indique ta date de naissance.' : !(height > 90 && height < 250) ? 'Indique ta taille en centimètres, par exemple 178.' : !(kg > 25 && kg < 350) ? 'Indique ton poids en kilos.' : fat !== null && !(fat >= 3 && fat <= 65) ? 'La masse grasse doit être entre 3 et 65 %.' : '';
      err.textContent = e; if (e) return null;
      const same = p.sex === f.sex.value && p.height === height && p.birth === f.birth.value && p.activity === Number(f.act.value);
      return { kg: Math.round(kg * 10) / 10, p: { name: f.name.value.trim(), sex: f.sex.value, birth: f.birth.value, height, bodyfat: fat, activity: Number(f.act.value), ...(same ? {} : { tdee: null, tdeeAt: null }) } };
    } };
}
const HEALTH = [['pregnant', 'Grossesse ou allaitement'], ['ed', 'Trouble alimentaire, actuel ou passé'], ['medical', 'Diabète traité, maladie rénale ou autre suivi médical']];
function healthForm(p) {
  const v = { ...(p.health || {}) };
  return { el: [h('p', { class: 'lead' }, 'MIAM adapte ses propositions. Ces réponses restent sur ton appareil et dans ta sauvegarde.'), ...HEALTH.map(([k, t]) => toggle(t, v[k], x => { v[k] = x; })), h('p', { class: 'hint' }, 'Si tu préfères ne pas répondre, MIAM reste sur une cible de maintien et ne propose pas le jeûne.')], read: () => ({ ...v, answered: true }) };
}
function applyHealth(health) {
  const p = S.profile(), was = !!p.health?.ed;
  db.put('profile', { ...p, health, ...(health.ed && !was ? { noNumbers: true } : {}) });
  const t = S.calcTarget(); if (!t.none && db.all('targets').length) S.saveTarget(t);
}
function saveBody(r) {
  db.put('profile', { ...S.profile(), ...r.p });
  if (r.kg !== S.lastKg()) db.put('weights', { id: S.today(), kg: r.kg });
}
const NOTES = { safety: 'La perte de poids n\'est pas proposée d\'après tes réponses santé. Cible de maintien.', floor: 'La cible est relevée au minimum conseillé pour ne pas trop restreindre.', floorOff: 'Ta dépense est déjà proche du minimum conseillé. Pour perdre du poids, demande l\'avis d\'un professionnel de santé.', protein: 'Les protéines sont ramenées à 1,2 g/kg pour garder assez de glucides.', medical: 'Fais valider cette cible par ton médecin.' };
const NONE = { minor: 'MIAM ne calcule pas de cible avant 18 ans. Le journal reste utilisable.', pregnant: 'MIAM ne calcule pas de cible pendant la grossesse ou l\'allaitement. Parles-en à ta sage-femme ou à ton médecin.', profile: 'Complète d\'abord tes informations.' };
function targetForm(p) {
  const d = { goal: p.goal || 'keep', rate: p.rate ?? 15, prot: p.prot || 1.2 }, box = h('div', { class: 'readout' }), rates = h('div');
  const sf = S.safe(), cur = () => C.computeTarget({ ...p, ...d }, S.lastKg(), S.today());
  const show = () => {
    const t = cur();
    if (t.none) return box.replaceChildren(h('p', { class: 'lead' }, NONE[t.none]));
    box.replaceChildren(...(S.noNum() ? [h('p', { class: 'lead' }, 'Mode sans chiffres actif : la cible reste cachée.')] : [h('p', { class: 'rk' }, fmt(t.kcal), h('small', null, ' kcal par jour')), h('p', { class: 'hint' }, `Protéines ${fmt(t.p)} g, glucides ${fmt(t.c)} g, lipides ${fmt(t.f)} g`), t.goal !== 'keep' ? h('p', { class: 'hint' }, t.goal === 'lose' ? `Déficit : ${fmt(t.tdee - t.kcal)} kcal par jour` : `Surplus : ${fmt(t.kcal - t.tdee)} kcal par jour`) : null, h('p', { class: 'hint' }, `Estimation : ${fmt(t.mb)} kcal au repos, ${fmt(t.tdee)} kcal avec ton activité.`)]), ...t.notes.map(n => h('p', { class: 'note' }, icon('info', 18), h('span', null, NOTES[n]))));
  };
  // Rythme : trois choix courants, et « + » pour régler son propre pourcentage (de 5 à 25 % pour perdre, de 3 à 20 % pour prendre).
  const RANGE = { lose: [5, 25], gain: [3, 20] };
  const drawRates = () => {
    rates.replaceChildren(); if (d.goal === 'keep' || (d.goal === 'lose' && !sf.canLose)) return;
    const base = d.goal === 'lose' ? [10, 15, 20] : [5, 10, 15], [lo, hi] = RANGE[d.goal];
    if (!(d.rate >= lo && d.rate <= hi)) d.rate = base[1];
    const o = base.includes(d.rate) ? base : [...base, d.rate].sort((a, b) => a - b);
    rates.append(h('div', { class: 'field' }, h('span', { class: 'lab' }, d.goal === 'lose' ? 'Déficit' : 'Surplus'), h('div', { class: 'inline rate' }, seg(o.map(x => [x, `${x} %`]), d.rate, v => { d.rate = v; show(); }, 'Rythme'), iconBtn('plus', 'Choisir mon pourcentage', customRate, 'box'))));
  };
  const customRate = () => {
    const [lo, hi] = RANGE[d.goal], n = numIn(d.rate, { w: { i: 2, u: '%' } }), out = h('p', { class: 'hint' });
    const tell = () => { const v = Math.round(C.parseNum(n.value) || 0); if (v < lo || v > hi) { out.textContent = `Entre ${lo} et ${hi} %.`; return; } const t = C.computeTarget({ ...p, ...d, rate: v }, S.lastKg(), S.today()); out.textContent = t.none ? '' : `Soit ${fmt(Math.abs(t.tdee - t.kcal))} kcal par jour ${d.goal === 'lose' ? 'en moins' : 'en plus'}, cible de ${fmt(t.kcal)} kcal.` + (t.notes.includes('floor') ? ' Le minimum conseillé limite ce déficit.' : ''); };
    n.addEventListener('input', tell); tell();
    const sh = sheet({ title: d.goal === 'lose' ? 'Mon déficit' : 'Mon surplus', body: [field('Pourcentage de ta dépense du jour', n, d.goal === 'lose' ? '15 % est un bon rythme. Au-delà de 20 %, la perte est plus dure à tenir.' : '10 % suffit en général.'), out],
      foot: btn('Utiliser ce pourcentage', () => { const v = Math.round(C.parseNum(n.value) || 0); if (v < lo || v > hi) return tell(); d.rate = v; sh.close(); drawRates(); show(); }, 'primary') });
  };
  const prot = seg([[.83, '0,83'], [1.2, '1,2'], [1.6, '1,6'], [2, '2,0']], d.prot, v => { d.prot = v; show(); }, 'Protéines');
  drawRates(); show();
  return { el: [h('div', { class: 'field' }, h('span', { class: 'lab' }, 'Objectif'), seg([['lose', 'Perdre'], ['keep', 'Maintenir'], ['gain', 'Prendre']], d.goal, v => { d.goal = v; drawRates(); show(); }, 'Objectif')), rates, h('div', { class: 'field' }, h('span', { class: 'lab' }, 'Protéines, en g par kg'), prot, h('p', { class: 'hint' }, '1,2 convient à la plupart. 1,6 avec de la musculation.')), box], read: () => ({ d, t: cur() }) };
}
export function openBody() {
  const f = bodyForm(S.profile());
  const sh = sheet({ title: 'Mes informations', full: true, body: f.el, foot: btn('Enregistrer', () => { const r = f.read(); if (!r) return; saveBody(r); sh.close(); openTarget(); }, 'primary') });
}
function openHealth() {
  const f = healthForm(S.profile());
  const sh = sheet({ title: 'Santé', body: f.el, foot: btn('Enregistrer', () => { applyHealth(f.read()); sh.close(); toast('Réponses enregistrées'); }, 'primary') });
}
export function openTarget() {
  const p = S.profile(), f = targetForm(p), t0 = f.read().t;
  const sh = sheet({ title: 'Ma cible', full: true, body: [...f.el, t0.none || S.noNum() ? null : btn('Ajuster les chiffres à la main', () => { const { d, t } = f.read(); sh.close(); openManual({ ...p, ...d }, t); }, 'ghost', 'edit')],
    foot: btn(t0.none === 'profile' ? 'Compléter mes informations' : t0.none ? 'Fermer' : 'Utiliser cette cible', () => { const { d, t } = f.read(); sh.close(); if (t.none === 'profile') return openBody(); if (t.none) return; db.put('profile', { ...S.profile(), ...d }); S.saveTarget(t); toast('Cible enregistrée'); }, 'primary') });
}
function openManual(p, t) {
  const cur = S.targetFor(S.today()) || t, k = numIn(Math.round(cur.kcal), { w: { i: 4, u: 'kcal' } }), [a, b, c] = ['p', 'c', 'f'].map(x => numIn(Math.round(cur[x]), { w: { i: 3, u: 'g' } })), err = h('p', { class: 'err', role: 'alert' });
  const min = Math.round(S.safe().canLose ? Math.min(t.tdee, t.floor) : t.tdee);
  // Les protéines, glucides et lipides suivent automatiquement les calories (même règle que la cible calculée). On peut ensuite les retoucher.
  const follow = () => {
    const v = C.parseNum(k.value); if (!(v > 0)) return;
    const kg = S.lastKg(), m = kg && p.height ? C.macros(v, kg, p.height, p.prot || 1.2) : { p: cur.p * v / cur.kcal, c: cur.c * v / cur.kcal, f: cur.f * v / cur.kcal };
    [[a, m.p], [b, m.c], [c, m.f]].forEach(([el, x]) => { el.value = String(Math.max(0, Math.round(x))); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
    err.textContent = '';
  };
  k.addEventListener('input', follow);
  const sh = sheet({ title: 'Ajuster ma cible', body: [field('Calories par jour', k, `Minimum ${fmt(min)} kcal. Les protéines, glucides et lipides suivent tout seuls.`), h('div', { class: 'grid3' }, field('Protéines (g)', a), field('Glucides (g)', b), field('Lipides (g)', c)), h('p', { class: 'hint' }, 'Tu peux ensuite les retoucher un par un.'), err], foot: btn('Enregistrer', () => {
    const v = [k, a, b, c].map(x => C.parseNum(x.value));
    if (v.some(x => x === null || x < 0)) { err.textContent = 'Remplis tous les champs.'; return; }
    if (v[0] < min || v[0] > 7000) { err.textContent = `Les calories doivent être entre ${fmt(min)} et 7 000.`; return; }
    const e = 4 * v[1] + 4 * v[2] + 9 * v[3]; if (Math.abs(e - v[0]) > .1 * v[0]) { err.textContent = `Ces macros donnent ${fmt(e)} kcal. Ajuste-les pour approcher ${fmt(v[0])}.`; return; }
    db.put('profile', { ...S.profile(), goal: p.goal, rate: p.rate, prot: p.prot }); S.saveTarget({ kcal: v[0], p: v[1], c: v[2], f: v[3], manual: true }); sh.close(); toast('Cible enregistrée');
  }, 'primary') });
}
function openFasting() {
  const sf = S.safe(), p = S.profile();
  if (!sf.canFast) return void sheet({ title: 'Jeûne', body: [h('p', { class: 'lead' }, sf.answered ? 'D\'après tes réponses, le jeûne n\'est pas proposé. Un professionnel de santé peut te conseiller.' : 'Réponds d\'abord aux questions de santé.'), sf.answered ? null : btn('Répondre', () => { closeAll(); openHealth(); }, 'primary')] });
  const hours = seg([[12, '12:12'], [14, '14:10'], [16, '16:8'], [18, '18:6']], p.fastHours || 14, v => db.put('profile', { ...S.profile(), fastHours: v }), 'Protocole');
  sheet({ title: 'Jeûne', body: [toggle('Afficher le minuteur dans le journal', p.fasting, v => db.put('profile', { ...S.profile(), fasting: v })), h('div', { class: 'field' }, h('span', { class: 'lab' }, 'Heures de jeûne et fenêtre de repas'), hours), h('p', { class: 'hint' }, 'Arrête si tu te sens mal. Le jeûne n\'est pas conseillé à tout le monde.')] });
}

/* ---------- Sauvegarde ---------- */
export async function exportJson() {
  if (await giveFile(`MIAM-sauvegarde-${S.today()}.json`, JSON.stringify(db.exportAll(), null, 1), 'application/json')) { db.saveSettings({ lastBackup: new Date().toISOString() }); toast('Sauvegarde créée'); }
}
function exportCsv() {
  const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t]/.test(t) && Number.isNaN(Number(t.replace(',', '.')))) t = '\'' + t; return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }, n = v => v === null || v === undefined ? '' : String(Math.round(v * 10) / 10).replace('.', ',');
  const rows = db.all('entries').sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.order || 0) - (b.order || 0)).map(e => { const x = S.nutr(e); return [e.day, S.mealName(e.meal), e.name, e.grams ? n(e.grams) : '', ...['kcal', 'p', 'c', 'sugars', 'f', 'sat', 'fiber', 'salt'].map(k => n(x[k]))]; });
  giveFile(`MIAM-journal-${S.today()}.csv`, '﻿' + [['Jour', 'Repas', 'Aliment', 'Quantité (g ou ml)', 'kcal', 'Protéines', 'Glucides', 'Sucres', 'Lipides', 'Saturés', 'Fibres', 'Sel'], ...rows].map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
}
export async function importJson() {
  const f = await pickFile('.json,application/json'); if (!f) return false;
  try {
    if (f.size > 30e6) throw new Error('Ce fichier est trop gros pour être une sauvegarde MIAM.');
    let o; try { o = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier est illisible.'); }
    const c = db.checkBackup(o);
    return await new Promise(done => {
      let ok = false;
      const sh = sheet({ title: 'Restaurer cette sauvegarde ?', onClose: () => done(ok), body: [h('p', { class: 'lead' }, `${fmt(c.entries)} aliments notés, ${fmt(c.foods)} fiches, ${fmt(c.recipes)} recettes, ${fmt(c.weights)} pesées.`), h('p', { class: 'hint' }, 'Elle s\'ajoute à ce qui est déjà ici. Si une ligne existe des deux côtés, la plus récente est gardée.')],
        foot: [btn('Restaurer', () => { let n = 0; for (const s of db.SYNCED) n += db.merge(s, o.stores[s]); G.markAll(); G.now(); ok = true; sh.close(); toast(n ? `${fmt(n)} éléments restaurés` : 'Tout était déjà à jour'); redraw(); }, 'primary'), btn('Annuler', () => sh.close(), 'ghost')] });
    });
  } catch (e) { toast(e.message); return false; }
}
function openBackup() {
  const d = db.settings().lastBackup;
  sheet({ title: 'Copie de secours', body: [h('p', { class: 'lead' }, 'Un fichier à garder dans Fichiers ou iCloud. Inutile si la sauvegarde automatique est active.'), d ? h('p', { class: 'hint' }, `Dernière copie le ${new Date(d).toLocaleDateString('fr-FR')}.`) : null, btn('Créer une copie', exportJson, 'primary', 'save'), btn('Restaurer une copie', importJson, '', 'sync'), btn('Exporter le journal pour Excel', exportCsv, 'ghost', 'share')] });
}
const ago = iso => { const m = Math.floor((Date.now() - Date.parse(iso)) / 6e4); return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.floor(m / 60)} h` : `le ${new Date(iso).toLocaleDateString('fr-FR')}`; };
export function syncText() {
  if (!G.cfg()) return 'À activer, une seule fois';
  if (A.session()?.ended) return 'Reconnecte-toi';
  return G.state.error || (G.state.busy ? 'Envoi en cours...' : db.settings().lastSync ? `À jour, ${ago(db.settings().lastSync)}` : 'En attente');
}
const link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
export function openSync() {
  if (A.session()) return openAccount();
  const c = G.github();
  if (!c) { const ch = sheet({ title: 'Sauvegarde automatique', body: [h('p', { class: 'lead' }, 'Avec un compte, tes données se sauvegardent toutes seules et te suivent sur tous tes appareils.'), btn('Créer un compte', () => { ch.close(); openAuth('signup'); }, 'primary'), btn('Se connecter', () => { ch.close(); openAuth('login'); }), btn('Utiliser mon dépôt GitHub', () => { ch.close(); openConnect(); }, 'ghost')] }); return; }
  const st = h('p', { class: 'lead', role: 'status' }), draw = () => { st.textContent = syncText(); };
  const off = G.onState(draw); draw();
  const sh = sheet({ title: 'Sauvegarde automatique', onClose: () => off(), body: [st, h('p', { class: 'hint' }, `Chaque changement part tout seul vers ${c.owner}/${c.repo}, ton dépôt privé. Tes autres appareils le reçoivent en une minute environ.`), btn('Relier un autre appareil', openPair, 'primary', 'share'), btn('Synchroniser maintenant', () => G.now(), '', 'sync'),
    btn('Arrêter sur cet appareil', async () => { if (await ask('Arrêter la sauvegarde ?', 'Cet appareil n\'enverra plus rien. Ce qui est déjà sur GitHub reste en place.', 'Arrêter', true)) { db.saveSettings({ github: null }); G.forget(); sh.close(); toast('Sauvegarde arrêtée sur cet appareil'); } }, 'ghost'), h('p', { class: 'hint' }, 'Téléphone perdu ? Supprime le jeton MIAM dans GitHub, Settings, Developer settings.')] });
}
// Partager le lien de MIAM : feuille de partage du téléphone, copie, ou QR code à scanner par un ami à côté.
async function qr(text, label) {
  if (!window.qrcode) await new Promise((ok, ko) => { const x = document.createElement('script'); x.src = './vendor/qrcode.js'; x.onload = ok; x.onerror = ko; document.head.append(x); }).catch(() => {});
  if (!window.qrcode) return null;
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return svg('svg', { class: 'qr', viewBox: `-2 -2 ${n + 4} ${n + 4}`, role: 'img', 'aria-label': label }, svg('rect', { x: -2, y: -2, width: n + 4, height: n + 4, fill: '#fff' }), svg('path', { d, fill: '#000', 'shape-rendering': 'crispEdges' }));
}
async function openShare() {
  const url = A.SITE + '/', text = 'Je note mes repas avec MIAM : gratuit, sans publicité, et ça marche sur iPhone et Android.';
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('Lien copié'); } catch { toast('Copie impossible ici. Fais scanner le QR code.'); } };
  const code = await qr(url, 'QR code du lien de MIAM');
  sheet({ title: 'Partager MIAM', body: [h('p', { class: 'lead' }, 'Envoie le lien à tes amis, ou fais-leur scanner ce code avec l\'appareil photo.'), code, h('p', { class: 'center share-u' }, url.replace('https://', '').replace(/\/$/, '')),
    navigator.share ? btn('Partager le lien', async () => { try { await navigator.share({ title: 'MIAM', text, url }); } catch { /* annulé */ } }, 'primary', 'share') : null, btn('Copier le lien', copy, navigator.share ? '' : 'primary', 'copy')] });
}
// L'autre appareil scanne ce QR code et reçoit tout, sans rien taper.
async function openPair() {
  if (!await ask('Relier un autre appareil', 'Le QR code qui va s\'afficher donne accès à tes données. Ne le montre et ne l\'envoie à personne.', 'Afficher')) return;
  if (!window.qrcode) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = './vendor/qrcode.js'; s.onload = ok; s.onerror = ko; document.head.append(s); }).catch(() => {});
  const code = G.pairCode(), body = [h('ol', { class: 'steps' }, h('li', null, 'Ouvre MIAM sur l\'autre appareil.'), h('li', null, 'Profil, Sauvegarde automatique, Utiliser mon dépôt GitHub, puis Je l\'ai déjà activée.'), h('li', null, 'Scanne ce QR code.'))];
  if (window.qrcode) {
    const q = window.qrcode(0, 'M'); q.addData(code); q.make();
    const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    body.push(svg('svg', { class: 'qr', viewBox: `-2 -2 ${n + 4} ${n + 4}`, role: 'img', 'aria-label': 'QR code de liaison' }, svg('rect', { x: -2, y: -2, width: n + 4, height: n + 4, fill: '#fff' }), svg('path', { d, fill: '#000', 'shape-rendering': 'crispEdges' })));
  }
  body.push(btn('Copier le code à la place', async () => { try { await navigator.clipboard.writeText(code); toast('Code copié. Colle-le sur l\'autre appareil.'); } catch { toast('Copie impossible ici. Scanne le QR code.'); } }, 'ghost', 'copy'));
  sheet({ title: 'Relier un autre appareil', full: true, body });
}
export function openJoin(done) {
  const i = text('', { placeholder: 'MIAM1:...', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Code de liaison' }), err = h('p', { class: 'err', role: 'alert' });
  const go = async v => { try { const c = G.readPair(v); err.textContent = 'Récupération de tes données...'; await G.connect(c); sh.close(); toast('Appareil relié. Tes données sont là.'); done?.(); redraw(); } catch (e) { err.textContent = e.message; } };
  const sh = sheet({ title: 'J\'ai déjà MIAM', full: true, body: [h('p', { class: 'lead' }, 'Sur ton premier appareil : Profil, Sauvegarde automatique, Relier un autre appareil.'), btn('Scanner le QR code', async () => { const { openScanner } = await import('./scan.js'); openScanner(go, { qr: true }); }, 'primary', 'scan'), h('h3', null, 'Ou colle le code'), h('div', { class: 'inline' }, i, btn('Relier', () => go(i.value))), err, done ? btn('Restaurer une copie de secours', async () => { if (await importJson()) { sh.close(); done(); } }, 'ghost') : null] });
}
function openConnect() {
  const owner = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1] || S.GITHUB, li = (...k) => h('li', null, ...k);
  const o = text(owner, { autocapitalize: 'off', spellcheck: 'false' }), r = text('miam-data', { autocapitalize: 'off', spellcheck: 'false' }), t = h('input', { type: 'password', class: 'in', autocomplete: 'off', placeholder: 'github_pat_...' }), err = h('p', { class: 'err', role: 'alert' });
  const pat = `https://github.com/settings/personal-access-tokens/new?name=MIAM&description=Sauvegarde+automatique+MIAM&target_name=${owner}&expires_in=365&contents=write`;
  const go = btn('Activer', async () => {
    const x = { owner: o.value.trim(), repo: r.value.trim(), token: t.value.trim() };
    if (!/^[\w-]+$/.test(x.owner) || !/^[\w.-]+$/.test(x.repo) || !/^[\w-]{20,}$/.test(x.token)) { err.textContent = 'Vérifie les trois champs. Le jeton commence par github_pat_.'; return; }
    go.disabled = true; err.textContent = 'Vérification et première sauvegarde...';
    try { await G.connect(x); sh.close(); toast('Sauvegarde automatique activée'); redraw(); } catch (e) { err.textContent = e.message; go.disabled = false; }
  }, 'primary');
  const sh = sheet({ title: 'Sauvegarde automatique', full: true, body: [h('p', { class: 'lead' }, 'À faire une seule fois. Ensuite, tout se sauvegarde seul et tes autres appareils se relient avec un QR code.'), btn('Je l\'ai déjà activée sur un autre appareil', () => { sh.close(); openJoin(); }, '', 'scan'),
    h('h3', null, 'Première activation'), h('ol', { class: 'steps' }, li(link('Crée le dépôt privé miam-data', 'https://github.com/new?name=miam-data&visibility=private'), ' sur GitHub.'), li(link('Crée le jeton MIAM', pat), ' : choisis « Only select repositories », coche miam-data, puis « Generate token ».'), li('Copie le jeton et colle-le ci-dessous.')),
    field('Jeton', t, 'Il reste sur tes appareils et n\'est jamais dans les copies.'), err, h('details', null, h('summary', null, 'Compte et dépôt'), field('Compte GitHub', o), field('Dépôt privé', r))], foot: go });
}

/* ---------- Rappels ---------- */
const z = C.pad;
export function makeIcs(list, now = new Date()) {
  const d = `${now.getFullYear()}${z(now.getMonth() + 1)}${z(now.getDate())}`, st = now.toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MIAM//Rappels//FR', 'CALSCALE:GREGORIAN', ...list.flatMap(([id, t, name]) => ['BEGIN:VEVENT', `UID:miam-${id}@miam`, `DTSTAMP:${st}`, `DTSTART:${d}T${t.replace(':', '')}00`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', `SUMMARY:${name}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${name}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
}
function openReminders() {
  const r = { pdj: '08:00', dej: '12:30', din: '19:30', end: '21:30', ...(db.settings().reminders || {}) }, names = { pdj: 'Petit-déjeuner', dej: 'Déjeuner', din: 'Dîner', end: 'Clôture de la journée' };
  const on = Object.fromEntries(Object.keys(names).map(k => [k, r['off_' + k] !== true])), ins = {};
  const line = k => { ins[k] = h('input', { type: 'time', class: 'in time', value: r[k], 'aria-label': `Heure : ${names[k]}` }); return h('div', { class: 'rem' }, toggle(names[k], on[k], v => { on[k] = v; }), ins[k]); };
  const sh = sheet({ title: 'Rappels', full: true, body: [h('p', { class: 'lead' }, 'Une application web ne peut pas sonner quand elle est fermée. MIAM ajoute donc les rappels à ton calendrier, qui sonne même hors connexion.'), Object.keys(names).map(line), h('p', { class: 'hint' }, 'Pour les modifier ensuite, supprime les événements MIAM du calendrier puis recommence.')],
    foot: btn('Ajouter à mon calendrier', async () => {
      const l = []; for (const k in names) { r[k] = ins[k].value || r[k]; r['off_' + k] = !on[k]; if (on[k]) l.push([k, r[k], k === 'end' ? 'MIAM : clôturer la journée' : `MIAM : noter le ${names[k].toLowerCase()}`]); }
      if (!l.length) return toast('Choisis au moins un rappel');
      db.saveSettings({ reminders: r }); if (await giveFile('MIAM-rappels.ics', makeIcs(l), 'text/calendar')) sh.close();
    }, 'primary', 'bell') });
}

/* ---------- Onglet ---------- */
function themeHours() {
  if (window.miamTheme.get() !== 'auto') return null;
  const [a, b] = window.miamTheme.hours(), time = (value, label) => h('input', { type: 'time', class: 'in', value, required: true, 'aria-label': label });
  const from = time(a, 'Clair à partir de'), to = time(b, 'Sombre à partir de'), err = h('p', { class: 'err', role: 'alert' });
  const save = () => { if (!from.value || !to.value) return; err.textContent = window.miamTheme.setHours(from.value, to.value) ? '' : 'Choisis deux heures différentes.'; };
  from.addEventListener('change', save); to.addEventListener('change', save);
  return h('div', { class: 'theme-h' }, h('div', { class: 'grid2' }, field('Clair à partir de', from), field('Sombre à partir de', to)), err);
}
export const openPrivacy = () => sheet({ title: 'Vie privée', full: true, body: [
  ['Sur ton téléphone', 'Tes repas, ton poids, ton sommeil et tes réponses santé sont enregistrés sur cet appareil. Sans compte, ils n\'en sortent pas. MIAM n\'a ni publicité, ni pisteur, ni statistiques d\'usage.'],
  ['Avec un compte', 'Une copie est gardée chez Netlify, l\'hébergeur de MIAM, dans un espace propre à ton compte, sur des serveurs situés en Europe (Francfort), chiffrés au repos et pendant le transfert. Ton mot de passe est géré par le service de comptes : ni MIAM ni l\'administrateur ne peuvent le voir.'],
  ['Tes amis', 'Les membres peuvent te trouver par ton nom ou ton identifiant à 6 chiffres, et voir ton nom et ta petite photo. Seuls tes amis (ajout dans les deux sens) voient ton rang, tes points et tes réussites. Personne ne voit tes repas, ton poids, ton sommeil ni tes réponses santé.'],
  ['L\'administrateur', 'Il voit la liste des comptes : nom, adresse mail, date d\'inscription et dernière utilisation, et peut supprimer un compte. Techniquement, la personne qui gère l\'hébergement pourrait aussi accéder aux copies enregistrées.'],
  ['Effacer', 'Tu peux supprimer ton compte à tout moment (Profil, Mon compte) : ton journal sauvegardé, ta fiche et tes liens d\'amis sont effacés.'],
  ['Ce qui part ailleurs', 'Une recherche en ligne n\'envoie que les mots ou le code-barres à Open Food Facts. Les images de la caméra ne quittent jamais le téléphone. Les mails de MIAM ne contiennent que ton prénom, ton adresse et un code.'],
  ['Hébergement du site', 'Le code de MIAM est public sur GitHub, mais ne contient aucune donnée des utilisateurs. Comme tout hébergeur, GitHub et Netlify enregistrent des données techniques de connexion, dont l\'adresse IP, pour la sécurité. MIAM, lui, ne garde aucun journal de visites.'],
  ['Sauvegarde sur GitHub (option)', 'Elle n\'accepte qu\'un dépôt privé. GitHub garde les anciennes versions : pour tout effacer, supprime ce dépôt.'],
].map(([k, v]) => h('div', { class: 'priv' }, h('h3', null, k), h('p', null, v))) });
const openAbout = () => sheet({ title: 'À propos de MIAM', body: [h('div', { class: 'center' }, logo(88)), h('p', { class: 'lead' }, 'Application d\'information. Ne remplace pas l\'avis d\'un professionnel de santé.'), h('p', { class: 'hint' }, `Version ${S.VERSION}. Aliments de base : Anses, table Ciqual 2025 (Licence Ouverte). Produits : Open Food Facts (ODbL). Lecteur de codes-barres : ZXing.`), framed ? null : btn('Vérifier les calculs', () => { location.href = './tests.html'; }, 'ghost')] });
async function openOffTest() {
  const box = h('div', { role: 'status' }); sheet({ title: 'Test Open Food Facts', body: [box] });
  const go = async () => {
    box.replaceChildren(h('p', { class: 'lead' }, 'Essai en cours...'));
    const l = await (await import('./off.js')).check();
    box.replaceChildren(...l.map(x => h('div', { class: 'food' }, h('div', { class: 'food-b' }, icon(x.ok ? 'check' : 'close', 20), h('span', { class: 'food-t' }, h('span', { class: 'food-n' }, `${x.name} : ${x.ok ? 'ça marche' : 'échec'}`), h('span', { class: 'wrap-h' }, x.ok ? `${x.d}, en ${fmt(x.ms / 1000, 1)} s` : x.d))))), btn('Recommencer', go, 'ghost', 'sync'));
  };
  go();
}
async function wipe() {
  if (!await ask('Effacer toutes tes données ?', 'Journal, poids, sommeil, recettes et réglages seront supprimés de cet appareil. Une sauvegarde déjà créée n\'est pas touchée.', 'Tout effacer', true)) return;
  await db.wipe(); location.reload();
}
export function view() {
  const p = S.profile(), t = S.targetFor(S.today()), sf = S.safe(), st = db.settings();
  const end = h('select', { class: 'in mini', 'aria-label': 'Ma journée se termine à', onChange: e => { db.saveSettings({ dayEnd: Number(e.target.value) }); S.ui.day = S.today(); redraw(); } }, [0, 1, 2, 3, 4, 5].map(x => h('option', { value: x, selected: (st.dayEnd || 0) === x }, x ? `${x} h du matin` : 'minuit')));
  const admin = A.session() ? A.isAdmin() : !!G.github();
  const g = { lose: 'Perdre', keep: 'Maintenir', gain: 'Prendre' }[p.goal || 'keep'];
  const ses = A.session(), fc = F.counts(), copyId = async () => { try { await navigator.clipboard.writeText(F.net.code); toast('Identifiant copié'); } catch { toast(`Ton identifiant : ${F.spaced(F.net.code)}`); } };
  // En-tête façon profil sportif : photo, nom, identifiant à 6 chiffres, amis et demandes, loupe pour chercher un membre.
  const idLine = ses ? F.net.code ? h('button', { class: 'me-id', onClick: copyId, 'aria-label': `Mon identifiant ${F.spaced(F.net.code)}, toucher pour copier` }, `ID ${F.spaced(F.net.code)}`, icon('copy', 14)) : h('p', { class: 'hint' }, F.net.error ? 'Identifiant indisponible pour l\'instant' : 'Identifiant en cours...')
    : h('button', { class: 'link me-id', onClick: openAccount }, 'Crée un compte pour ajouter des amis');
  const social = ses ? h('button', { class: 'me-c', onClick: () => F.openFriends() }, h('strong', null, fc.friends), fc.friends > 1 ? ' amis' : ' ami', h('span', { 'aria-hidden': 'true' }, ' • '), h('strong', null, fc.asked), fc.asked > 1 ? ' demandes' : ' demande', fc.asked ? h('i', { class: 'dot-n' }) : null) : null;
  return [h('section', { class: 'me' }, h('button', { class: 'ava-b', 'aria-label': 'Changer ma photo', onClick: openMyPhoto }, avatar(p.name, 'big'), h('span', { class: 'ava-e' }, icon('photo', 16))), h('div', { class: 'me-i' }, h('h1', null, p.name || (admin && !ses ? 'Mathis' : 'Mon profil')), idLine, social, admin ? h('p', { class: 'hint' }, 'Administrateur') : null, rankTag()),
      h('div', { class: 'me-tools' }, iconBtn('search', 'Chercher un membre', () => F.openSearch(), 'round'))),
    h('div', { class: 'rows' }, row('users', 'Mes amis', ses ? `${fc.friends} ${fc.friends > 1 ? 'amis' : 'ami'}${fc.asked ? `, ${fc.asked} ${fc.asked > 1 ? 'demandes' : 'demande'} en attente` : ''}` : 'Avec un compte, ajoute tes amis et compare vos rangs', () => ses ? F.openFriends() : openAccount(), fc.asked ? h('span', { class: 'count' }, fc.asked) : undefined),
      A.isAdmin() ? row('shield', 'Administrateur', 'Comptes, dernière utilisation, suppression', () => F.openAdmin()) : null),
    h('div', { class: 'rows' }, row('lock', 'Mon compte et mot de passe', ses ? ses.email : 'Se connecter ou créer un compte', openAccount), row('sync', 'Sauvegarde automatique', syncText(), openSync)),
    h('div', { class: 'rows' }, row('profile', 'Mes informations', p.height ? `${fmt(p.height)} cm` + (S.noNum() || !S.lastKg() ? '' : `, ${fmt(S.lastKg(), 1)} kg`) : 'À compléter', openBody), row('target', 'Ma cible', !sf.canTarget ? 'Non calculée' : t && !S.noNum() ? `${g}, ${fmt(t.kcal)} kcal par jour` : t ? g : 'À calculer', openTarget), row('heart', 'Santé', sf.answered ? 'Réponses enregistrées' : 'Quelques questions pour t\'éviter les mauvais conseils', openHealth), row('clock', 'Jeûne', p.fasting && sf.canFast ? `${p.fastHours || 14} h` : 'Désactivé', openFasting), row('bell', 'Rappels', 'Dans ton calendrier', openReminders)),
    h('div', { class: 'rows' }, row('share', 'Partager MIAM', 'Envoie le lien à tes amis', openShare)),
    h('div', { class: 'rows' }, row('save', 'Copie de secours', 'Fichier, en plus', openBackup), row('search', 'Tester Open Food Facts', 'Vérifie la recherche de produits en ligne', openOffTest)),
    h('div', { class: 'rows' }, h('div', { class: 'row theme' }, h('span', { class: 'row-i' }, icon('sun')), h('span', { class: 'row-t' }, 'Thème'), seg([['dark', 'Sombre'], ['light', 'Clair'], ['auto', 'Auto']], window.miamTheme.get(), v => { window.miamTheme.set(v); redraw(); }, 'Thème'), themeHours()), toggle('Sons', !st.mute, v => { db.saveSettings({ mute: !v }); setOn(v); if (v) setTimeout(pop, 60); }, 'Coupés aussi quand l\'iPhone est en silencieux'), toggle('Vibrations', !st.noVib, v => { db.saveSettings({ noVib: !v }); setVib(v); if (v) buzz(15); }, 'Gardées même sans le son'), toggle('Mode sans chiffres', S.noNum(), v => db.put('profile', { ...S.profile(), noNumbers: v }), 'Cache les calories, les macros et le poids'), h('div', { class: 'row' }, h('span', { class: 'row-t' }, 'Ma journée se termine à'), end)),
    h('div', { class: 'rows' }, row('lock', 'Vie privée', null, openPrivacy), row('info', 'À propos', `MIAM ${S.VERSION}`, openAbout), A.session() ? null : row('trash', 'Effacer toutes mes données', null, wipe))];
}

/* ---------- Premier lancement ---------- */
export function installHelp() {
  return isIOS ? h('ol', { class: 'steps' }, h('li', null, 'Dans Safari, appuie sur ', h('strong', null, 'Partager'), ' ', icon('share', 18), ' (parfois caché derrière les trois points)'), h('li', null, 'Fais défiler et choisis ', h('strong', null, 'Sur l\'écran d\'accueil')), h('li', null, 'Laisse activée l\'option d\'ouverture en app web, puis ', h('strong', null, 'Ajouter')), h('li', null, 'Ouvre MIAM depuis son icône orange'))
    : h('ol', { class: 'steps' }, h('li', null, 'Ouvre le menu de Chrome'), h('li', null, 'Choisis ', h('strong', null, 'Installer l\'application')));
}
// Questions du départ. done est appelé à la fin, ou si la personne préfère commencer tout de suite.
export function steps(done) {
  const sh = sheet({ title: 'Tes informations', full: true, locked: true, body: '', foot: btn('') });
  const title = x => { sh.head.querySelector('h2').textContent = x; sh.body.scrollTop = 0; };
  const end = () => { sh.close(); done(); };
  const health = () => { title('Ta santé'); const f = healthForm(S.profile()); sh.setBody(f.el); sh.setFoot(btn('Continuer', () => { applyHealth(f.read()); target(); }, 'primary'), btn('Ne pas répondre', target, 'ghost')); };
  const target = () => { title('Ta cible'); const f = targetForm(S.profile()); sh.setBody(f.el); sh.setFoot(btn('C\'est parti', () => { const { d, t } = f.read(); db.put('profile', { ...S.profile(), ...d }); if (!t.none) S.saveTarget(t); end(); }, 'primary')); };
  const f = bodyForm(S.profile());
  sh.setBody(f.el);
  sh.setFoot(btn('Continuer', () => { const r = f.read(); if (r) { saveBody(r); health(); } }, 'primary'), btn('Passer, juste le journal', end, 'ghost'));
}
