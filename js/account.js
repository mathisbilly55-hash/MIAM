// MIAM - comptes avec adresse mail et mot de passe (Netlify Identity). MIAM ne garde jamais le mot de passe.
export const SITE = 'https://mon-miam.netlify.app';
export const BASE = /\.github\.io$/.test(location.hostname) ? SITE : '';
const ID = BASE + '/.netlify/identity', KEY = 'miam-account';
// Erreur dont le texte peut être montré tel quel.
export class Known extends Error { constructor(m, code) { super(m); this.code = code; } }

let memo = null, memoRaw = null;
export function session() {
  let raw = memoRaw;
  try { raw = localStorage.getItem(KEY); } catch { /* stockage refusé */ }
  if (raw !== memoRaw) { try { memo = JSON.parse(raw); } catch { memo = null; } memoRaw = raw; }
  return memo;
}
export function use(s) {
  memo = s; memoRaw = s ? JSON.stringify(s) : null;
  try { s ? localStorage.setItem(KEY, memoRaw) : localStorage.removeItem(KEY); } catch { /* gardé le temps de la visite */ }
}
export const isAdmin = () => !!session()?.roles?.includes('admin');

async function ask(path, { method = 'POST', form, json, token } = {}) {
  let r, j = {};
  try {
    r = await fetch(ID + path, { method, cache: 'no-store', credentials: 'omit', headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : json ? { 'Content-Type': 'application/json' } : {}) }, body: form ? new URLSearchParams(form) : json ? JSON.stringify(json) : undefined });
  } catch { throw new Known('Connexion impossible. Vérifie ton réseau.', 'net'); }
  try { j = await r.json(); } catch { /* réponse vide */ }
  if (r.ok) return j;
  const t = `${j.error || ''} ${j.error_description || ''} ${j.msg || ''}`.toLowerCase();
  if (r.status === 429) throw new Known('Trop d\'essais. Patiente quelques minutes.');
  if (t.includes('not confirmed')) throw new Known('Valide d\'abord ton adresse avec le lien reçu par mail.', 'confirm');
  if (t.includes('already been registered') || t.includes('already exists')) throw new Known('Un compte existe déjà avec cette adresse. Connecte-toi.', 'exists');
  if (t.includes('signups not allowed')) throw new Known('Les inscriptions sont fermées pour le moment.');
  if (t.includes('invalid_grant')) throw new Known(form?.grant_type === 'password' ? 'Adresse mail ou mot de passe incorrect.' : 'Session expirée.', 'grant');
  if (t.includes('validate email') || t.includes('invalid format')) throw new Known('Vérifie ton adresse mail.');
  if (t.includes('password')) throw new Known('Ce mot de passe n\'est pas accepté. Choisis-en un plus long.');
  if (r.status === 404 && path === '/recover') throw new Known('Aucun compte avec cette adresse.');
  if (r.status === 404 && !t.trim()) throw new Known('Les comptes ne sont pas encore disponibles à cette adresse.');
  throw new Known(`Le service des comptes a répondu par une erreur (${r.status}).`, r.status === 401 ? 'grant' : r.status);
}
const tokens = t => ({ access: t.access_token, refresh: t.refresh_token, until: Date.now() + (t.expires_in || 3600) * 1000 });
async function build(t) {
  const u = await ask('/user', { method: 'GET', token: t.access_token });
  return { id: u.id, email: u.email, name: u.user_metadata?.full_name || '', roles: u.app_metadata?.roles || [], ...tokens(t) };
}
export const login = async (email, password) => build(await ask('/token', { form: { grant_type: 'password', username: email, password } }));
// Renvoie vrai si un mail de validation est parti.
export const signup = async (email, password, name) => !(await ask('/signup', { json: { email, password, data: { full_name: name } } })).confirmed_at;
export const recover = email => ask('/recover', { json: { email } });
export const verify = async (type, token, password) => build(await ask('/verify', { json: { type, token, ...(password ? { password } : {}) } }));
export const setPassword = (s, password) => ask('/user', { method: 'PUT', json: { password }, token: s.access });

// Code à 6 chiffres envoyé par mail. Renvoie faux si l'envoi de mails de MIAM n'est pas encore réglé sur Netlify.
async function mail(json) {
  let r;
  try { r = await fetch(BASE + '/api/mail', { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }); }
  catch { throw new Known('Connexion impossible. Vérifie ton réseau.', 'net'); }
  if (r.ok) return true;
  if (r.status === 501 || r.status === 404) return false;
  const e = (await r.json().catch(() => ({}))).error;
  throw new Known({ attendre: 'Un code vient déjà de partir. Patiente une minute.', trop: 'Trop d\'essais. Réessaie dans une heure.', code: 'Ce code est incorrect ou expiré.', passe: 'Choisis un mot de passe plus long.' }[e] || 'L\'envoi a échoué. Réessaie dans un instant.');
}
export const sendCode = (email, why, name) => mail({ a: 'send', email, why, name });
export const useCode = (email, code, password, name) => mail({ a: 'set', email, code, password, name });
// Mail de bienvenue : demandé une fois par appareil, envoyé une seule fois par compte (le serveur vérifie).
export async function welcome() {
  const s = session(), k = 'miam-welcome-' + s?.id;
  if (!s || s.ended) return;
  try { if (localStorage.getItem(k)) return; } catch { return; }
  try {
    const r = await fetch(BASE + '/api/mail', { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await fresh() }, body: JSON.stringify({ a: 'welcome' }) });
    if (r.ok) localStorage.setItem(k, '1');
  } catch { /* nouvel essai à la prochaine ouverture */ }
}

const ENDED = 'Reconnecte-toi dans Profil, Mon compte.';
let going = null;
export async function fresh(force) {
  const s = session();
  if (!s || s.ended) throw new Known(ENDED, 'ended');
  if (!force && s.until - Date.now() > 6e4) return s.access;
  const job = async () => {
    const c = session(); // un autre onglet vient peut-être de le faire
    if (!c || c.ended) throw new Known(ENDED, 'ended');
    if (c.access !== s.access && c.until - Date.now() > 6e4) return c.access;
    try { const n = { ...c, ...tokens(await ask('/token', { form: { grant_type: 'refresh_token', refresh_token: c.refresh } })) }; if (session()?.id === c.id) use(n); return n.access; }
    catch (e) { if (e.code === 'grant' && session()?.refresh === c.refresh) { use({ ...c, ended: true }); throw new Known(ENDED, 'ended'); } throw e; }
  };
  if (navigator.locks) return navigator.locks.request('miam-account', job);
  return going ||= job().finally(() => { going = null; });
}
// Fichiers de sauvegarde de la personne connectée.
export async function data(method, file, body, match) {
  for (let i = 0; ; i++) {
    const token = await fresh(i > 0);
    let r;
    try { r = await fetch(BASE + '/api/data' + (file ? '?f=' + encodeURIComponent(file) : ''), { method, body, cache: 'no-store', credentials: 'omit', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(match ? { 'x-miam-match': match } : {}) } }); }
    catch { throw new Known('Connexion impossible. Nouvel essai au retour du réseau.', 'net'); }
    if (r.status !== 401) return r;
    if (i) { use({ ...session(), ended: true }); throw new Known(ENDED, 'ended'); }
  }
}
export async function remove() {
  const r = await data('DELETE');
  if (!r.ok) throw new Known('La suppression a échoué. Réessaie dans un instant.');
}
export async function logout() {
  const s = session();
  if (s && !s.ended) { try { await ask('/logout', { token: await fresh() }); } catch { /* la session finira d'elle-même */ } }
  use(null);
}
