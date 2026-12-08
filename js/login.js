// MIAM - page de bienvenue, connexion et compte.
import { h, s as svg, btn, field, text, sheet, toast, ask, closeAll, framed } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import * as G from './sync.js';
import * as A from './account.js';
import { steps, openPrivacy, syncText } from './profile.js';

const redraw = () => document.dispatchEvent(new Event('miam'));
const MIN = 8;

/* ---------- Bienvenue ---------- */
// Le M arrive entier, se fait croquer, puis laisse la place aux boutons.
const bitten = () => svg('svg', { class: 'hello-m', viewBox: '0 0 1024 1024', role: 'img', 'aria-label': 'Logo MIAM' },
  svg('rect', { width: 1024, height: 1024, rx: 232, class: 'hm-o' }),
  svg('path', { d: 'M268 768V326L512 606 756 326V768', class: 'hm-m' }),
  [[672, 290, 62], [726, 372, 66], [812, 428, 62], [800, 280, 120]].map(([cx, cy, r], i) => svg('circle', { cx, cy, r, class: 'hm-o bite-' + (i === 3 ? 0 : i + 1) })),
  svg('circle', { cx: 776, cy: 306, r: 30, class: 'crumb c1' }), svg('circle', { cx: 842, cy: 238, r: 18, class: 'crumb c2' }));
export function hello() {
  if (document.querySelector('.hello')) return;
  document.getElementById('app').append(h('section', { class: 'hello', 'aria-label': 'Bienvenue' },
    h('div', { class: 'hello-l' }, bitten()),
    h('div', { class: 'hello-t' }, h('h1', null, 'Bienvenue'), h('p', null, 'Note tes repas en quelques secondes et retrouve-les sur tous tes appareils.')),
    h('div', { class: 'hello-b' }, btn('Créer un compte', () => openAuth('signup'), 'primary'), btn('Se connecter', () => openAuth('login')), btn('Continuer sans compte', () => steps(done), 'ghost'))));
}
function done() {
  db.saveSettings({ welcomed: true, firstUse: db.settings().firstUse || new Date().toISOString() });
  closeAll();
  document.querySelector('.hello')?.remove();
  redraw();
}

/* ---------- Entrer dans un compte ---------- */
function choose(title, message, options) {
  return new Promise(ok => {
    let v = null;
    const sh = sheet({ title, onClose: () => ok(v), body: h('p', { class: 'lead' }, message), foot: options.map(([id, label, cls]) => btn(label, () => { v = id; sh.close(); }, cls)) });
  });
}
async function enter(s) {
  const owner = db.settings().owner, has = db.SYNCED.some(x => db.all(x).length);
  let clean = false;
  if (has && owner !== s.id) {
    const v = owner ? await choose('Changer de compte ?', 'Cet appareil contient les données d\'un autre compte. Elles seront retirées d\'ici, mais restent dans cet autre compte si elles y étaient sauvegardées.', [['new', 'Continuer', 'primary'], [null, 'Annuler', 'ghost']])
      : await choose('Des repas sont déjà notés ici', 'Veux-tu les ajouter à ton compte ?', [['keep', 'Les ajouter à mon compte', 'primary'], ['new', 'Repartir sans eux', ''], [null, 'Annuler', 'ghost']]);
    if (!v) return false;
    clean = v === 'new';
  }
  // La sauvegarde GitHub laisse la place au compte, après un dernier échange.
  if (G.github() && !A.session()) { await G.settle(); db.saveSettings({ github: null }, true); }
  if (clean) await db.wipe(true);
  db.saveSettings({ owner: s.id, welcomed: true, firstUse: db.settings().firstUse || new Date().toISOString() });
  A.use(s); G.forget();
  const ok = await G.settle();
  if (ok && s.name && !S.profile().name) db.put('profile', { ...S.profile(), name: s.name });
  const end = () => { done(); toast(ok ? 'Connecté' : 'Connecté. La sauvegarde se fera dans un instant.'); };
  closeAll();
  if (ok && !S.profile().sex) steps(end); else end();
  return true;
}

/* ---------- Formulaires ---------- */
const mail = v => h('input', { type: 'email', class: 'in', value: v || '', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', maxlength: 120, required: true });
const pass = fresh => h('input', { type: 'password', class: 'in', autocomplete: fresh ? 'new-password' : 'current-password', maxlength: 72, required: true });
const badMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Vérifie ton adresse mail.';
const badPass = v => v.length >= MIN ? '' : `Choisis un mot de passe d'au moins ${MIN} caractères.`;
// Fenêtre avec un vrai formulaire : le trousseau du téléphone peut proposer et retenir le mot de passe.
let n = 0;
function form({ title, fields, label, check, go, under }) {
  const id = 'form' + (++n), err = h('p', { class: 'err', role: 'alert' }), b = btn(label, null, 'primary');
  b.type = 'submit'; b.setAttribute('form', id);
  const el = h('form', { id, novalidate: true, onSubmit: async e => {
    e.preventDefault();
    if (b.disabled) return;
    err.textContent = check?.() || '';
    if (err.textContent) return;
    b.disabled = true; b.textContent = 'Un instant...';
    try { await go(sh); } catch (x) { if (!(x instanceof A.Known)) console.error(x); err.textContent = x instanceof A.Known ? x.message : 'Une erreur est survenue. Réessaie.'; }
    b.disabled = false; b.textContent = label;
  } }, fields, err, under);
  const sh = sheet({ title, full: true, body: el, foot: b });
  return sh;
}
export function openAuth(mode, email = '') {
  if (framed) return toast('Les comptes marchent sur le vrai site, pas dans cet aperçu.');
  const up = mode === 'signup', m = mail(email), p = pass(up), name = text('', { maxlength: 40, autocomplete: 'given-name' }), agree = h('input', { type: 'checkbox', class: 'check' });
  const swap = (t, f) => h('button', { class: 'link dim', onClick: f }, t);
  const other = x => () => { const v = m.value.trim(); sh.close(); openAuth(x, v); };
  const sh = form({ title: up ? 'Créer un compte' : 'Se connecter', label: up ? 'Créer mon compte' : 'Se connecter',
    fields: [up ? field('Prénom', name) : null, field('Adresse mail', m), field('Mot de passe', p, up ? `Au moins ${MIN} caractères.` : null),
      up ? h('label', { class: 'agree' }, agree, h('span', null, 'J\'ai au moins 15 ans et j\'accepte que mes données, y compris de santé, soient enregistrées dans mon compte.')) : null],
    check: () => badMail(m.value.trim()) || (up ? badPass(p.value) || (agree.checked ? '' : 'Coche la case pour créer ton compte.') : p.value ? '' : 'Indique ton mot de passe.'),
    go: async () => {
      const v = m.value.trim();
      if (up && await A.signup(v, p.value, name.value.trim())) { const w = p.value; sh.close(); return waitMail(v, w); }
      await enter(await A.login(v, p.value));
    },
    under: up ? h('div', { class: 'swap' }, swap('Lire les règles de vie privée', openPrivacy), swap('J\'ai déjà un compte', other('login'))) : h('div', { class: 'swap' }, swap('Mot de passe oublié', () => { const v = m.value.trim(); sh.close(); openForgot(v); }), swap('Créer un compte', other('signup'))) });
}
// Le mail s'ouvre souvent dans le navigateur : ce bouton permet de continuer ici, dans l'application.
function waitMail(email, password) {
  form({ title: 'Regarde tes mails', label: 'C\'est validé, continuer', fields: [h('p', { class: 'lead' }, 'Un message vient de partir vers ', h('strong', null, email), '.'), h('ol', { class: 'steps' }, h('li', null, 'Ouvre-le et appuie sur le lien de confirmation (« Confirm your mail »).'), h('li', null, 'Reviens ici et appuie sur le bouton ci-dessous.')), h('p', { class: 'hint' }, 'Le message est en anglais et vient de Netlify, l\'hébergeur de MIAM. Regarde aussi dans les indésirables.')], go: async () => { await enter(await A.login(email, password)); } });
}
function openForgot(email) {
  const m = mail(email);
  const sh = form({ title: 'Mot de passe oublié', label: 'Recevoir un lien', fields: [h('p', { class: 'lead' }, 'Tu vas recevoir un lien pour en choisir un nouveau.'), field('Adresse mail', m)], check: () => badMail(m.value.trim()), go: async () => {
    const v = m.value.trim();
    try { await A.recover(v); } catch (e) { if (!/Aucun compte/.test(e.message)) throw e; }
    sh.close(); sheet({ title: 'Regarde tes mails', body: [h('p', { class: 'lead' }, `Si un compte existe pour ${v}, un lien vient de partir. Le message vient de Netlify, en anglais. Regarde aussi dans les indésirables.`)] });
  } });
}
function newPassword(title, save) {
  const p = pass(true);
  const sh = form({ title, label: 'Enregistrer', fields: [field('Nouveau mot de passe', p, `Au moins ${MIN} caractères.`)], check: () => badPass(p.value), go: async () => { await save(p.value, sh); } });
}
// Liens reçus par mail : validation du compte, mot de passe oublié, invitation.
export async function fromMail() {
  const x = /^#(confirmation|recovery|invite)_token=([\w.-]+)/.exec(location.hash);
  if (!x) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (x[1] === 'invite') return newPassword('Choisis ton mot de passe', async v => { await enter(await A.verify('signup', x[2], v)); });
  toast('Vérification du lien...');
  try {
    const s = await A.verify(x[1] === 'recovery' ? 'recovery' : 'signup', x[2]);
    if (x[1] === 'recovery') return newPassword('Nouveau mot de passe', async v => { await A.setPassword(s, v); await enter(s); });
    await enter(s);
  } catch (e) { toast(e.code === 'net' ? e.message : 'Ce lien a déjà servi ou a expiré. Connecte-toi.'); if (!A.session()) openAuth('login'); }
}

/* ---------- Mon compte ---------- */
export function openAccount() {
  const s = A.session();
  if (!s) { const sh = sheet({ title: 'Mon compte', body: [h('p', { class: 'lead' }, 'Avec un compte, tes données se sauvegardent toutes seules et te suivent sur tous tes appareils.'), btn('Créer un compte', () => { sh.close(); openAuth('signup'); }, 'primary'), btn('Se connecter', () => { sh.close(); openAuth('login'); })] }); return; }
  const st = h('p', { class: 'hint', role: 'status' }), draw = () => { st.textContent = syncText(); }, off = G.onState(draw);
  draw();
  const sh = sheet({ title: 'Mon compte', onClose: () => off(), body: [h('p', { class: 'lead' }, s.email), st,
    s.ended ? btn('Se reconnecter', () => { sh.close(); openAuth('login', s.email); }, 'primary') : btn('Synchroniser maintenant', () => G.now(), 'primary', 'sync'),
    s.ended ? null : btn('Changer mon mot de passe', () => newPassword('Changer mon mot de passe', async (v, f) => { await A.fresh(); await A.setPassword(A.session(), v); f.close(); toast('Mot de passe changé'); })),
    btn('Se déconnecter', leave), s.ended ? null : btn('Supprimer mon compte', erase, 'ghost')] });
}
async function leave() {
  const ended = A.session()?.ended, ok = !ended && await G.settle();
  if (!await ask('Se déconnecter ?', ok ? 'Tes données sont sauvegardées dans ton compte. Elles seront retirées de cet appareil.' : 'Attention : tes derniers changements n\'ont pas pu être sauvegardés. Ils seront perdus si tu te déconnectes maintenant.', 'Se déconnecter', !ok)) return;
  await A.logout(); await db.wipe(); location.reload();
}
async function erase() {
  if (!await ask('Supprimer ton compte ?', 'Ton compte et toutes tes données seront effacés, ici et dans la sauvegarde. C\'est définitif.', 'Tout supprimer', true)) return;
  try { await A.remove(); } catch (e) { return toast(e.message); }
  A.use(null); await db.wipe(); location.reload();
}
