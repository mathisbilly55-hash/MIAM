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
// À chaque ouverture de MIAM (pas au retour d'arrière-plan) : le M se fait croquer, puis se dissipe vers le journal. Un appui l'écourte.
export function splash() {
  if (document.querySelector('.splash, .hello')) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, el = h('div', { class: 'splash', 'aria-hidden': 'true' }, h('div', { class: 'splash-l' }, bitten()));
  const end = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 650); };
  el.addEventListener('pointerdown', end);
  document.body.append(el); setTimeout(end, calm ? 350 : 1650);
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
  A.welcome(); import('./social.js').then(m => m.sync(true));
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
      if (up && await A.sendCode(v, 'signup', name.value.trim())) { const w = p.value, nm = name.value.trim(); sh.close(); return askCode(v, { password: w, name: nm }); }
      if (up && await A.signup(v, p.value, name.value.trim())) { const w = p.value; sh.close(); return waitMail(v, w); }
      await enter(await A.login(v, p.value));
    },
    under: up ? h('div', { class: 'swap' }, swap('Lire les règles de vie privée', openPrivacy), swap('J\'ai déjà un compte', other('login'))) : h('div', { class: 'swap' }, swap('Mot de passe oublié', () => { const v = m.value.trim(); sh.close(); openForgot(v); }), swap('Me connecter par mail, sans mot de passe', () => { const v = m.value.trim(); sh.close(); openLink(v); }), swap('Créer un compte', other('signup'))) });
}
// Le mail s'ouvre souvent dans le navigateur : ce bouton permet de continuer ici, dans l'application.
function waitMail(email, password) {
  form({ title: 'Regarde tes mails', label: 'C\'est validé, continuer', fields: [h('p', { class: 'lead' }, 'Un message vient de partir vers ', h('strong', null, email), '.'), h('ol', { class: 'steps' }, h('li', null, 'Ouvre-le et appuie sur le lien de confirmation (« Confirm your mail »).'), h('li', null, 'Reviens ici et appuie sur le bouton ci-dessous.')), h('p', { class: 'hint' }, 'Le message est en anglais et vient de Netlify, l\'hébergeur de MIAM. Regarde aussi dans les indésirables.')], go: async () => { await enter(await A.login(email, password)); } });
}
// « Renvoyer le code », disponible après une minute (le serveur refuse plus tôt).
function again(send) {
  const b = h('button', { type: 'button', class: 'link dim' }); let left = 60, t = 0;
  const tick = () => { b.disabled = left > 0; b.textContent = left > 0 ? `Renvoyer le code dans ${left} s` : 'Renvoyer le code'; if (left-- > 0) t = setTimeout(tick, 1000); };
  b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; try { await send(); toast('Nouveau code envoyé'); left = 60; tick(); } catch (e) { toast(e.message); b.disabled = false; } });
  tick(); new MutationObserver((_, o) => { if (!b.isConnected) { clearTimeout(t); o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
  return h('div', { class: 'swap' }, b);
}
// Code reçu par mail, puis mot de passe. Tout se passe dans l'application.
function askCode(email, known) {
  const c = h('input', { type: 'text', class: 'in big code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, 'aria-label': 'Code à 6 chiffres' }), p = known ? null : pass(true), num = () => c.value.replace(/\D/g, '');
  form({ title: 'Regarde tes mails', label: 'Valider', fields: [h('p', { class: 'lead' }, 'Un code à 6 chiffres vient de partir vers ', h('strong', null, email), '. Il est valable 10 minutes.'), field('Code', c), p ? field('Nouveau mot de passe', p, `Au moins ${MIN} caractères.`) : null, h('p', { class: 'hint' }, 'Rien reçu ? Regarde dans les indésirables.')],
    check: () => num().length !== 6 ? 'Recopie les 6 chiffres du mail.' : p ? badPass(p.value) : '',
    go: async () => { const w = p ? p.value : known.password; await A.useCode(email, num(), w, known?.name); await enter(await A.login(email, w)); if (p) toast('Mot de passe changé'); },
    under: again(() => A.sendCode(email, known ? 'signup' : 'reset', known?.name)) });
}
const mailSent = v => sheet({ title: 'Regarde tes mails', body: [h('p', { class: 'lead' }, `Si un compte existe pour ${v}, un lien vient de partir. Le message vient de Netlify, l'hébergeur de MIAM, et il est en anglais. Regarde aussi dans les indésirables.`)] });
const link = async v => { try { await A.recover(v); } catch (e) { if (!/Aucun compte/.test(e.message)) throw e; } };
function openForgot(email) {
  const m = mail(email);
  const sh = form({ title: 'Mot de passe oublié', label: 'Recevoir un mail', fields: [h('p', { class: 'lead' }, 'Tu vas recevoir un mail pour choisir un nouveau mot de passe.'), field('Adresse mail', m)], check: () => badMail(m.value.trim()), go: async () => {
    const v = m.value.trim();
    if (await A.sendCode(v, 'reset')) { sh.close(); return askCode(v); }
    await link(v); sh.close(); mailSent(v);
  } });
}
// Connexion par mail : le lien reçu ouvre MIAM déjà connecté.
function openLink(email) {
  const m = mail(email);
  const sh = form({ title: 'Me connecter par mail', label: 'Recevoir le lien', fields: [h('p', { class: 'lead' }, 'Ouvre le lien reçu : tu seras connecté sans taper de mot de passe.'), field('Adresse mail', m)], check: () => badMail(m.value.trim()), go: async () => { const v = m.value.trim(); await link(v); sh.close(); mailSent(v); } });
}
function newPassword(title, save, skip) {
  const p = pass(true);
  const sh = form({ title, label: 'Enregistrer', fields: [skip ? h('p', { class: 'lead' }, 'Ton adresse est vérifiée. Choisis un nouveau mot de passe, ou garde l\'ancien.') : null, field('Nouveau mot de passe', p, `Au moins ${MIN} caractères.`)], under: skip ? btn('Garder mon mot de passe et continuer', skip, '') : null, check: () => badPass(p.value), go: async () => { await save(p.value, sh); } });
}
// Liens reçus par mail : validation du compte, mot de passe oublié, invitation.
export async function fromMail() {
  if (location.hash === '#compte') { history.replaceState(history.state, '', location.pathname + location.search); return openAccount(); }
  const x = /^#(confirmation|recovery|invite)_token=([\w.-]+)/.exec(location.hash);
  if (!x) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (x[1] === 'invite') return newPassword('Choisis ton mot de passe', async v => { await enter(await A.verify('signup', x[2], v)); });
  toast('Vérification du lien...');
  try {
    const s = await A.verify(x[1] === 'recovery' ? 'recovery' : 'signup', x[2]);
    if (x[1] === 'recovery') return newPassword('Te voilà connecté', async v => { await A.setPassword(s, v); await enter(s); }, () => enter(s));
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
    btn('Changer mon mot de passe par mail', change, '', 'lock'),
    btn('Se déconnecter', leave), s.ended ? null : btn('Supprimer mon compte', erase, 'ghost')] });
}
// Un mail est envoyé à l'adresse du compte : code de MIAM si l'envoi est réglé, sinon lien de Netlify.
async function change() {
  const v = A.session().email;
  if (!await ask('Changer ton mot de passe ?', `Un mail va être envoyé à ${v}.`, 'Envoyer le mail')) return;
  try { if (await A.sendCode(v, 'reset')) return askCode(v); await link(v); mailSent(v); } catch (e) { toast(e.message); }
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
