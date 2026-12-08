// MIAM - démarrage et navigation.
import { h, icon, anySheet, toast } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as G from './sync.js';
import * as A from './add.js';
import * as J from './journal.js';
import * as St from './stats.js';
import * as F from './foods.js';
import * as P from './profile.js';
import * as L from './login.js';

const VIEWS = { journal: J.view, stats: St.view, foods: F.view, profile: P.view };
const main = document.getElementById('main'), nav = document.getElementById('nav'), scroll = {};
let shown = null, queued = false;
function render() {
  queued = false;
  const key = S.ui.tab + (S.ui.tab === 'journal' ? S.ui.day : '');
  if (shown && shown !== key) scroll[shown] = main.scrollTop;
  const y = shown === key || (S.ui.tab === 'journal' && shown?.startsWith('journal')) ? main.scrollTop : scroll[key] || 0;
  let kids;
  try { kids = VIEWS[S.ui.tab]().flat(Infinity).filter(Boolean); }
  catch (e) { console.error(e); kids = [h('p', { class: 'empty' }, 'Cet écran n\'a pas pu s\'afficher. Tes données sont intactes : change d\'onglet, ou ferme puis rouvre MIAM.')]; }
  main.replaceChildren(...kids);
  shown = key;
  // Ne pas toucher au défilement s'il est déjà bon : sur iPhone, cela couperait l'élan du doigt.
  if (Math.abs(main.scrollTop - y) > 1) main.scrollTop = y;
  for (const b of nav.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === S.ui.tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
}
const refresh = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
document.addEventListener('miam', refresh);

const tab = (id, label) => h('button', { class: 'tab', 'data-tab': id, onClick: () => { if (S.ui.tab === id) return main.scrollTo({ top: 0, behavior: 'smooth' }); S.ui.tab = id; if (id === 'journal') S.ui.day = S.today(); refresh(); } }, icon(id, 24), h('span', null, label));
nav.append(tab('journal', 'Journal'), tab('stats', 'Stats'), h('div', { class: 'fab-w' }, h('button', { class: 'fab', 'aria-label': 'Ajouter', onClick: A.openPlus }, icon('plus', 30))), tab('foods', 'Aliments'), tab('profile', 'Profil'));

// Après la fermeture du clavier, l'iPhone laisse parfois toute la page décalée : on la remet en place.
addEventListener('focusout', () => setTimeout(() => { if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) && (scrollX || scrollY)) scrollTo(0, 0); }, 120));

let day0;
function rollDay() { const t = S.today(); if (day0 && t !== day0) { if (S.ui.day === day0) S.ui.day = t; refresh(); } day0 = t; }
(async () => {
  await db.open();
  db.purge();
  S.ui.day = day0 = S.today();
  db.onChange(st => { if (st === 'quiet') return; if (st === 'write-error') toast('Enregistrement impossible. Libère de la place sur l\'appareil et sauvegarde tes données.'); refresh(); });
  const badge = document.getElementById('sync');
  const mark = () => { const on = !!G.cfg(), e = G.state.error; badge.className = e ? 'bad' : G.state.busy ? 'busy' : ''; badge.hidden = !on; badge.replaceChildren(icon('sync', 18), e ? 'Non sauvegardé' : G.state.busy ? '' : G.state.dirty ? '' : 'Sauvegardé'); badge.setAttribute('aria-label', P.syncText()); };
  badge.addEventListener('click', P.openSync); mark();
  db.onChange(st => { if (st === 'settings') mark(); });
  G.onState(() => { mark(); if (S.ui.tab === 'profile' && !anySheet()) refresh(); });
  render();
  document.body.classList.add('ready');
  setTimeout(() => S.loadCiqual().then(() => { if (S.ui.tab === 'foods') refresh(); }), 700);
  navigator.storage?.persist?.().catch(() => {});
  if (!db.settings().welcomed) L.hello();
  G.start();
  L.fromMail();
  setInterval(() => { J.tickFast(); rollDay(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollDay(); J.tickFast(); } });
  if ('serviceWorker' in navigator && !P.framed) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const offer = w => toast('Nouvelle version disponible', 'Mettre à jour', () => { if (anySheet()) return toast('Termine ta saisie, puis réessaie.', 'Mettre à jour', () => w.postMessage('skip')); w.postMessage('skip'); });
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
      const had = !!navigator.serviceWorker.controller; let once = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    } catch { /* l'application fonctionne aussi sans */ }
  }
})();
