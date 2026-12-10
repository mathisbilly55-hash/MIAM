// MIAM - amis (identifiant à 6 chiffres, demandes, liste) et page d'administration.
// Un ami voit seulement ton nom, ta photo, ton rang et tes réussites : jamais ton journal.
import { h, icon, iconBtn, sheet, toast, ask, fmt, fmtDay } from './ui.js';
import * as A from './account.js';
import * as S from './state.js';
import * as R from './rank.js';
import { photoOf, ME } from './photo.js';
import { pop } from './sfx.js';

export const net = { code: null, list: [], ok: false, error: null };
let last = 0, busy = null, picSrc = null, picSmall = null;
const redraw = () => document.dispatchEvent(new Event('miam'));
const friends = () => net.list.filter(x => x.st === 'ami'), asked = () => net.list.filter(x => x.st === 'recue'), sent = () => net.list.filter(x => x.st === 'demande');
export const counts = () => ({ friends: friends().length, asked: asked().length });
export const spaced = c => c ? c.slice(0, 3) + ' ' + c.slice(3) : '';

async function api(a, body = {}) {
  let r;
  try { r = await fetch(A.BASE + '/api/social', { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await A.fresh() }, body: JSON.stringify({ a, ...body }) }); }
  catch { throw new Error('Connexion impossible. Vérifie ton réseau.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 404 && !j.error) throw new Error('Les amis arrivent bientôt sur cette adresse.');
  if (!r.ok) throw new Error({ connexion: 'Reconnecte-toi à ton compte.', membre: 'Ce membre n\'existe plus.', interdit: 'Réservé à l\'administrateur.' }[j.error] || 'Le service ne répond pas. Réessaie dans un moment.');
  return j;
}
// Petite photo (96 px) pour les listes d'amis, faite à partir de la photo du profil.
async function smallPic() {
  const d = photoOf(ME);
  if (!d) return null;
  if (d === picSrc) return picSmall;
  try {
    const im = new Image(); im.src = d; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), k = Math.max(96 / im.naturalWidth, 96 / im.naturalHeight);
    g.drawImage(im, (96 - im.naturalWidth * k) / 2, (96 - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
    picSrc = d; picSmall = c.toDataURL('image/jpeg', .7); return picSmall;
  } catch { return null; }
}
// Met à jour ma fiche (nom, photo, rang) et récupère mes amis et mes demandes. Au plus une fois par minute, sauf si on insiste.
export function sync(force) {
  if (!A.session() || A.session().ended) return Promise.resolve();
  if (busy) return busy;
  if (!force && Date.now() - last < 60e3) return Promise.resolve();
  last = Date.now();
  busy = (async () => {
    try {
      const j = await api('me', { name: S.profile().name || A.session().name || '', card: R.shareCard(), pic: await smallPic() });
      const before = JSON.stringify([net.code, net.list.map(x => x.uid + x.st)]);
      net.code = j.code; net.list = j.list || []; net.ok = true; net.error = null;
      if (JSON.stringify([net.code, net.list.map(x => x.uid + x.st)]) !== before) redraw();
      notice();
    } catch (e) { net.error = e.message; }
    finally { busy = null; }
  })();
  return busy;
}
// Une seule fois par demande : une fenêtre prévient qu'un membre veut être ami.
function notice() {
  const key = 'miam-req-' + A.session()?.id, fresh = asked();
  let seen = []; try { seen = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* rien */ }
  const add = fresh.filter(x => !seen.includes(x.uid));
  try { localStorage.setItem(key, JSON.stringify(fresh.map(x => x.uid))); } catch { /* rien */ }
  if (!add.length || document.querySelector('.wrap, .hello, .evo')) return;
  pop();
  const sh = sheet({ title: add.length > 1 ? 'Nouvelles demandes d\'ami' : 'Nouvelle demande d\'ami', body: [h('p', { class: 'lead' }, add.length > 1 ? `${add.length} membres veulent devenir tes amis sur MIAM.` : `${add[0].name} veut devenir ton ami sur MIAM.`), h('div', { class: 'ppl' }, add.map(x => person(x, () => sh.close())))],
    foot: h('button', { class: 'btn ghost', onClick: () => sh.close() }, 'Plus tard') });
}

/* ---------- Affichage d'un membre, façon liste d'abonnés ---------- */
const face = (x, size = 48) => x.pic ? h('img', { class: 'pp', src: x.pic, alt: '', width: size, height: size }) : h('span', { class: 'pp', style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true' }, (x.name || '?').trim()[0]?.toUpperCase() || '?');
const rankText = x => x.rank && x.rank.r >= 0 ? `${R.RANKS[x.rank.r][1]}, ${fmt(x.rank.pts)} pts` : x.rank ? `Unranked, ${fmt(x.rank.pts)} pts` : `ID ${spaced(x.code)}`;
async function act(fn, ok) { try { await fn(); if (ok) toast(ok); await sync(true); } catch (e) { toast(e.message); } }
// Bouton d'état : Ajouter, Demandé (annuler), M'abonner en retour, Ami (retirer).
function action(x, after) {
  const done = () => { after?.(); redraw(); };
  if (x.st === 'ami') return h('button', { class: 'pill', onClick: async e => { e.stopPropagation(); if (await ask(`Retirer ${x.name} de tes amis ?`, 'Vous ne verrez plus vos rangs. Tu pourras le rajouter plus tard.', 'Retirer', true)) act(() => api('remove', { uid: x.uid }), 'Ami retiré').then(done); } }, 'Ami');
  if (x.st === 'demande') return h('button', { class: 'pill-t', onClick: async e => { e.stopPropagation(); if (await ask('Annuler ta demande ?', `${x.name} ne la verra plus.`, 'Annuler la demande')) act(() => api('unfollow', { uid: x.uid }), 'Demande annulée').then(done); } }, 'Demandé');
  if (x.st === 'recue') return h('span', { class: 'acts' }, h('button', { class: 'pill on', onClick: e => { e.stopPropagation(); pop(); act(() => api('follow', { uid: x.uid }), `${x.name} est ton ami`).then(done); } }, 'M\'abonner en retour'), iconBtn('close', `Refuser la demande de ${x.name}`, e => { e.stopPropagation(); act(() => api('decline', { uid: x.uid }), 'Demande refusée').then(done); }, 'sm'));
  return h('button', { class: 'pill on', onClick: e => { e.stopPropagation(); pop(); act(() => api('follow', { uid: x.uid }), 'Demande envoyée').then(done); } }, 'Ajouter');
}
function person(x, after) {
  return h('div', { class: 'pr' }, h('button', { class: 'pr-b', onClick: () => openMember(x) }, face(x), h('span', { class: 'pr-t' }, h('strong', null, x.name), h('span', { class: 'hint' }, rankText(x)))), action(x, after));
}

/* ---------- Mes amis : deux onglets, comme les listes d'abonnés ---------- */
export function openFriends(tab = asked().length ? 'asked' : 'friends') {
  const body = h('div', { class: 'fr' });
  const draw = () => {
    const f = friends(), a = asked(), s = sent();
    const tabs = h('div', { class: 'utabs', role: 'tablist' }, [['friends', `Mes amis (${f.length})`], ['asked', `Mes demandes${a.length ? ` (${a.length})` : ''}`]].map(([id, t]) => h('button', { role: 'tab', 'aria-selected': String(tab === id), class: tab === id ? 'on' : '', onClick: () => { tab = id; draw(); } }, t)));
    const list = tab === 'friends'
      ? [f.length ? h('div', { class: 'ppl' }, f.map(x => person(x, draw))) : h('p', { class: 'empty' }, 'Pas encore d\'amis. Cherche un membre avec la loupe, par son nom ou son identifiant.'),
        s.length ? [h('p', { class: 'sec' }, 'En attente de réponse'), h('div', { class: 'ppl' }, s.map(x => person(x, draw)))] : null]
      : [a.length ? [h('p', { class: 'sec' }, 'Membres qui veulent devenir tes amis'), h('div', { class: 'ppl' }, a.map(x => person(x, draw)))] : h('p', { class: 'empty' }, 'Aucune demande pour l\'instant.')];
    body.replaceChildren(tabs, ...[list].flat(2).filter(Boolean), net.code ? h('p', { class: 'hint center' }, `Ton identifiant : ${spaced(net.code)}`) : null);
  };
  const sh = sheet({ title: 'Mes amis', full: true, body });
  sh.head.insertBefore(iconBtn('search', 'Chercher un membre', () => openSearch()), sh.head.querySelector('.x'));
  draw();
  const again = () => draw(); document.addEventListener('miam', again);
  new MutationObserver((_, o) => { if (!body.isConnected) { document.removeEventListener('miam', again); o.disconnect(); } }).observe(document.body, { childList: true });
  sync(true);
}
// Recherche par nom ou par identifiant à 6 chiffres.
export function openSearch() {
  if (!A.session()) return import('./login.js').then(m => m.openAuth());
  const input = h('input', { type: 'search', class: 'in', placeholder: 'Nom ou identifiant à 6 chiffres', 'aria-label': 'Chercher un membre', autocomplete: 'off', enterkeyhint: 'search' });
  const out = h('div', { class: 'ppl', 'aria-live': 'polite' });
  let t = 0, n = 0;
  const run = async () => {
    const q = input.value.trim(), k = ++n;
    if (q.replace(/\s/g, '').length < 2) return out.replaceChildren(h('p', { class: 'hint pad' }, net.code ? `Donne ton identifiant ${spaced(net.code)} à tes amis pour qu'ils te trouvent.` : 'Tape au moins 2 lettres.'));
    try { const j = await api('search', { q }); if (k !== n) return; out.replaceChildren(...(j.list.length ? j.list.map(x => person(x, run)) : [h('p', { class: 'hint pad' }, 'Aucun membre trouvé.')])); }
    catch (e) { if (k === n) out.replaceChildren(h('p', { class: 'err' }, e.message)); }
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 280); });
  sheet({ title: 'Chercher un membre', full: true, body: [h('div', { class: 'srch' }, icon('search', 20), input), out] });
  run(); setTimeout(() => input.focus(), 350);
}
// Fiche d'un membre : pour un ami, son rang et ses réussites ; sinon, juste de quoi l'ajouter.
async function openMember(x) {
  const top = h('div', { class: 'mem' }, face(x, 84), h('div', null, h('h2', null, x.name), h('p', { class: 'hint' }, `ID ${spaced(x.code)}`)));
  const box = h('div', { class: 'rk-page' }, h('p', { class: 'hint pad' }, 'Chargement...'));
  const sh = sheet({ title: x.name, full: true, body: [top, h('div', { class: 'mem-a' }, action(x, () => sh.close())), box] });
  try {
    const j = await api('view', { uid: x.uid });
    if (j.card) box.replaceChildren(...R.friendRank(j.card));
    else if (j.st === 'ami') box.replaceChildren(h('p', { class: 'empty' }, `${x.name} n'a pas encore de rang à montrer.`));
    else box.replaceChildren(h('p', { class: 'empty' }, j.st === 'demande' ? 'Ta demande est envoyée. Son rang s\'affichera quand vous serez amis.' : 'Ajoutez-vous mutuellement pour voir vos rangs et vos réussites.'));
  } catch (e) { box.replaceChildren(h('p', { class: 'err' }, e.message)); }
}

/* ---------- Administration ---------- */
const ago = t => { if (!t) return 'jamais'; const m = Math.max(0, (Date.now() - new Date(t)) / 6e4); return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${Math.floor(m)} min` : m < 1440 ? `il y a ${Math.floor(m / 60)} h` : `il y a ${Math.floor(m / 1440)} j`; };
export async function openAdmin() {
  const body = h('div', null, h('p', { class: 'hint pad' }, 'Chargement des comptes...'));
  const sh = sheet({ title: 'Administrateur', full: true, body });
  let all = [];
  const filter = h('input', { type: 'search', class: 'in', placeholder: 'Nom ou adresse', 'aria-label': 'Filtrer les comptes', autocomplete: 'off' });
  const list = h('div', { class: 'ppl' });
  const draw = () => {
    const q = filter.value.trim().toLowerCase(), l = all.filter(u => !q || (u.name + ' ' + u.email).toLowerCase().includes(q));
    list.replaceChildren(...l.map(u => {
      const last = u.seen && (!u.signIn || u.seen > Date.parse(u.signIn)) ? u.seen : u.signIn, mine = u.uid === A.session()?.id;
      return h('div', { class: 'pr adm' }, h('span', { class: 'pr-b' }, face({ name: u.name || u.email }), h('span', { class: 'pr-t' }, h('strong', null, u.name || 'Sans nom', u.admin ? h('small', { class: 'tag' }, 'admin') : null), h('span', { class: 'hint' }, u.email),
        h('span', { class: 'hint' }, `Connecté ${ago(last)}` + (u.created ? `, inscrit le ${fmtDay(new Date(u.created), { day: 'numeric', month: 'short', year: 'numeric' })}` : '')))),
        mine ? h('span', { class: 'hint' }, 'Toi') : iconBtn('trash', `Supprimer le compte de ${u.name || u.email}`, async () => {
          if (!await ask(`Supprimer le compte de ${u.name || u.email} ?`, 'Son accès, son journal sauvegardé, sa fiche et ses liens d\'amis seront effacés définitivement. Ce n\'est pas réversible.', 'Supprimer le compte', true)) return;
          try { await api('delete', { uid: u.uid }); all = all.filter(x => x.uid !== u.uid); draw(); toast('Compte supprimé'); } catch (e) { toast(e.message); }
        }));
    }), l.length ? '' : h('p', { class: 'empty' }, 'Aucun compte ne correspond.'));
  };
  filter.addEventListener('input', draw);
  try {
    const j = await api('users');
    all = j.list.sort((a, b) => (Date.parse(b.signIn || 0) || b.seen || 0) - (Date.parse(a.signIn || 0) || a.seen || 0)).map(u => ({ ...u, last: Math.max(u.seen || 0, Date.parse(u.signIn || 0) || 0) })).sort((a, b) => b.last - a.last);
    const day = all.filter(u => Date.now() - u.last < 864e5).length;
    body.replaceChildren(h('div', { class: 'figs adm-f' }, h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, all.length), h('p', { class: 'hint' }, all.length > 1 ? 'comptes' : 'compte')), h('div', { class: 'fig-c' }, h('p', { class: 'fv' }, day), h('p', { class: 'hint' }, 'actifs depuis 24 h'))),
      h('div', { class: 'srch' }, icon('search', 20), filter), list, h('p', { class: 'hint pad' }, icon('lock', 14), ' Les mots de passe ne sont jamais visibles : MIAM ne les connaît pas, seul le service de comptes en garde une empreinte.'));
    draw();
  } catch (e) { body.replaceChildren(h('p', { class: 'err' }, e.message), h('p', { class: 'hint' }, 'Si tu viens de devenir administrateur, déconnecte-toi puis reconnecte-toi.')); }
  return sh;
}
export const cleanup = () => { net.code = null; net.list = []; net.ok = false; last = 0; };
