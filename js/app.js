// MIAM - démarrage et navigation.
import { h, icon, anySheet, toast, hap } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as G from './sync.js';
import * as A from './add.js';
import * as J from './journal.js';
import * as St from './stats.js';
import * as F from './foods.js';
import * as P from './profile.js';
import * as L from './login.js';
import { avatar } from './photo.js';
import { check as gold } from './gold.js';
import * as R from './rank.js';
import * as Soc from './social.js';
import { tick, pop, setOn, setVib } from './sfx.js';

const TABS = ['journal', 'stats', 'foods', 'profile'], NAMES = { journal: 'Journal', stats: 'Stats', foods: 'Aliments', profile: 'Profil' };
const VIEWS = { journal: J.view, stats: St.view, foods: F.view, profile: P.view };
const main = document.getElementById('main'), nav = document.getElementById('nav');

/* ---------- Pages côte à côte ---------- */
const pages = Object.fromEntries(TABS.map(id => { const fix = h('div', { class: 'fix' }), scr = h('div', { class: 'scr' }); return [id, { fix, scr, el: h('section', { class: 'page off', 'data-page': id, 'aria-label': NAMES[id] }, fix, scr), dirty: true }]; }));
const track = h('div', { id: 'track' }, TABS.map(id => pages[id].el));
pages.journal.fix.append(J.strip()); pages.stats.fix.append(St.period());
let cur = null, pos = 0, queued = false, settleT = 0, ate = -1e4;
const setPos = p => { pos = p; track.style.setProperty('--p', p); };
function paint(id) {
  const pg = pages[id]; pg.dirty = false;
  let kids;
  try { kids = VIEWS[id]().flat(Infinity).filter(Boolean); }
  catch (e) { console.error(e); kids = [h('p', { class: 'empty' }, 'Cet écran n\'a pas pu s\'afficher. Tes données sont intactes : change d\'onglet, ou ferme puis rouvre MIAM.')]; }
  const y = pg.scr.scrollTop;
  pg.scr.replaceChildren(...kids);
  // Ne pas toucher au défilement s'il est déjà bon : sur iPhone, cela couperait l'élan du doigt.
  if (Math.abs(pg.scr.scrollTop - y) > 1) pg.scr.scrollTop = y;
  if (id === 'journal') J.syncStrip();
}
function light(id) { for (const b of nav.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === id; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); } }
// Pendant un glissement, toutes les pages sont visibles ; ensuite seule la page choisie le reste.
function open() { clearTimeout(settleT); for (const id of TABS) { if (pages[id].dirty) paint(id); pages[id].el.classList.remove('off'); } }
function settle() { for (const id of TABS) { pages[id].el.classList.toggle('off', id !== cur); pages[id].el.inert = id !== cur; } track.className = ''; }
function slideTo(id, anim) {
  cur = id; light(id);
  if (!anim) { setPos(TABS.indexOf(id)); return settle(); }
  open(); track.className = 'anim'; track.getBoundingClientRect(); setPos(TABS.indexOf(id));
  settleT = setTimeout(settle, 340);
}
function render() {
  queued = false;
  for (const id of TABS) pages[id].dirty = true;
  paint(S.ui.tab);
  try { R.watch(); } catch (e) { console.error(e); }
  if (cur !== S.ui.tab) slideTo(S.ui.tab, cur !== null);
  face(); rankHead(); tabCount();
}
// Demandes d'amis en attente : un petit nombre sur l'onglet Profil.
function tabCount() {
  const n = Soc.counts().asked, t = document.querySelector('[data-tab=profile]'); let b = t.querySelector('.tab-n');
  if (!n) return b?.remove();
  if (!b) { b = h('span', { class: 'tab-n' }); t.append(b); } b.textContent = n; t.setAttribute('aria-label', `Profil, ${n} ${n > 1 ? 'demandes' : 'demande'} d'ami`);
}
// En haut à droite : le badge du rang actuel (Fer grisé tant qu'aucun rang n'est atteint).
function rankHead() {
  const b = document.getElementById('rk'), on = R.on();
  b.hidden = !on; if (!on) return;
  const st = R.state(), key = st.r + ':' + db.version('settings');
  if (b.dataset.k === key) return; b.dataset.k = key;
  b.replaceChildren(R.badge(Math.max(st.r, 0), 34, st.r < 0)); b.setAttribute('aria-label', st.r >= 0 ? `Mon rang : ${R.RANKS[st.r][1]}` : 'Mon rang : Unranked');
}
const refresh = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
document.addEventListener('miam', refresh);
const go = (id, tap) => { if (id !== S.ui.tab) { S.ui.tab = id; if (tap && id === 'journal') S.ui.day = S.today(); } if (id !== cur) refresh(); else slideTo(id, true); };
const face = () => { const b = document.getElementById('me'); b.replaceChildren(avatar(S.profile().name)); };
// Un glissement ne doit pas compter en plus comme un appui.
addEventListener('click', e => { if (e.timeStamp - ate < 350 && e.isTrusted && e.target.closest('#app')) { e.preventDefault(); e.stopPropagation(); } }, true);

// Glisser la page vers la gauche ou la droite.
(() => {
  let s = null;
  main.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !e.isPrimary || anySheet() || e.target.closest('.entry, .chart, .noswipe, input, select')) return; s = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, on: false }; });
  main.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { s = null; return; }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      s.on = true; s.x0 = e.clientX; s.p0 = pos; try { main.setPointerCapture(e.pointerId); } catch { /* sans gravité */ }
      open(); track.className = '';
    }
    let p = s.p0 - (e.clientX - s.x0) / main.clientWidth;
    if (p < 0) p *= .3; else if (p > 3) p = 3 + (p - 3) * .3;
    setPos(p);
  });
  const end = e => {
    if (!s || e.pointerId !== s.id) return;
    const g = s; s = null; if (!g.on) return;
    ate = e.timeStamp;
    const i = TABS.indexOf(cur), dx = e.clientX - g.x0, fast = Math.abs(dx) / Math.max(1, e.timeStamp - g.t) > .35 && Math.abs(dx) > 30, step = e.type === 'pointerup' && (Math.abs(dx) > main.clientWidth * .24 || fast) ? -Math.sign(dx) : 0;
    const to = TABS[Math.max(0, Math.min(3, i + step))];
    if (to !== cur) tick();
    go(to);
  };
  main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
})();
// Glisser le doigt sur la barre du bas : les pages suivent.
(() => {
  let s = null;
  const at = x => { const r = nav.getBoundingClientRect(), c = (x - r.left) / r.width * 5 - .5; return Math.max(0, Math.min(3, c <= 1 ? c : c >= 3 ? c - 1 : 1 + (c - 1) / 2)); };
  nav.addEventListener('pointerdown', e => { if (e.isPrimary && !anySheet()) s = { x: e.clientX, id: e.pointerId, on: false, n: TABS.indexOf(cur) }; });
  nav.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    if (!s.on) { if (Math.abs(e.clientX - s.x) < 14) return; s.on = true; try { nav.setPointerCapture(e.pointerId); } catch { /* sans gravité */ } open(); track.className = 'follow'; }
    const p = at(e.clientX), n = Math.round(p); setPos(p);
    if (n !== s.n) { s.n = n; tick(); light(TABS[n]); }
  });
  const end = e => { if (!s || e.pointerId !== s.id) return; const g = s; s = null; if (!g.on) return; ate = e.timeStamp; go(e.type === 'pointerup' ? TABS[g.n] : cur); };
  nav.addEventListener('pointerup', end); nav.addEventListener('pointercancel', end);
})();

const tab = (id, label) => h('button', { class: 'tab', 'data-tab': id, onClick: () => { if (S.ui.tab !== id) return go(id, true); pages[id].scr.scrollTo({ top: 0, behavior: 'smooth' }); if (id === 'journal' && S.ui.day !== S.today()) { S.ui.day = S.today(); refresh(); } } }, icon(id, 24), h('span', null, label));
nav.append(tab('journal', 'Journal'), tab('stats', 'Stats'), h('div', { class: 'fab-w' }, hap(h('button', { class: 'fab', 'aria-label': 'Ajouter', onClick: () => { pop(); A.openPlus(); } }, icon('plus', 30)))), tab('foods', 'Aliments'), tab('profile', 'Profil'));
document.getElementById('me').addEventListener('click', () => go('profile'));
document.getElementById('rk').addEventListener('click', () => R.openRank());
// Le logo MIAM ramène toujours au Journal du jour.
for (const el of document.querySelectorAll('#top>img, #top>span')) { el.style.cursor = 'pointer'; el.addEventListener('click', () => { tick(); if (S.ui.day !== S.today()) S.ui.day = S.today(); go('journal'); pages.journal.scr.scrollTo({ top: 0, behavior: 'smooth' }); refresh(); }); }

// Après la fermeture du clavier, l'iPhone laisse parfois toute la page décalée : on la remet en place.
addEventListener('focusout', () => setTimeout(() => { if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) && (scrollX || scrollY)) scrollTo(0, 0); }, 120));

let day0;
function rollDay() { const t = S.today(); if (day0 && t !== day0) { if (S.ui.day === day0) S.ui.day = t; refresh(); } day0 = t; }
(async () => {
  await db.open();
  // Ouverture de MIAM : le logo croqué, sauf au tout premier lancement (l'accueil le montre déjà) et après une mise à jour automatique.
  let upd = false; try { upd = !!sessionStorage.getItem('miam-upd'); sessionStorage.removeItem('miam-upd'); } catch { /* rien */ }
  if (db.settings().welcomed && !upd && !navigator.webdriver) L.splash();
  db.purge();
  S.ui.day = day0 = S.today();
  setOn(!db.settings().mute); setVib(!db.settings().noVib);
  gold(true);
  db.onChange(st => { if (['entries', 'targets', 'profile', 'merged', 'days'].includes(st)) try { gold(st === 'merged'); } catch (e) { console.error(e); } });
  main.replaceChildren(track);
  db.onChange(st => { if (st === 'quiet') return; if (st === 'write-error') toast('Enregistrement impossible. Libère de la place sur l\'appareil et sauvegarde tes données.'); refresh(); });
  const badge = document.getElementById('sync');
  const mark = () => { const e = !!(G.cfg() && G.state.error); badge.className = e ? 'bad' : ''; badge.hidden = !e; badge.replaceChildren(...(e ? [icon('sync', 18), 'Non sauvegardé'] : [])); badge.setAttribute('aria-label', P.syncText()); };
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
  if (!P.framed) setTimeout(() => import('./account.js').then(m => m.welcome()), 4000);
  if (!P.framed) { const amis = () => import('./social.js').then(m => m.sync()); setTimeout(amis, 2500); setInterval(() => { if (!document.hidden) amis(); }, 10 * 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden) amis(); }); }
  setInterval(() => { J.tickFast(); rollDay(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollDay(); J.tickFast(); } });
  if ('serviceWorker' in navigator && !P.framed) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const had = !!navigator.serviceWorker.controller; let once = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || once) return; once = true; const again = () => { if (anySheet() || document.querySelector('.hello')) return setTimeout(again, 1500); try { sessionStorage.setItem('miam-upd', '1'); } catch { /* rien */ } location.reload(); }; again(); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    } catch { /* l'application fonctionne aussi sans */ }
  }
})();
