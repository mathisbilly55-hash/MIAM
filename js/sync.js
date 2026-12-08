// MIAM - sauvegarde automatique : dans le compte de la personne, ou dans un dépôt GitHub PRIVÉ.
import * as db from './db.js';
import * as A from './account.js';
const API = 'https://api.github.com';
export const state = { busy: false, last: null, error: null, dirty: false };
const subs = new Set();
export const onState = f => { subs.add(f); return () => subs.delete(f); };
const tell = patch => { Object.assign(state, patch); subs.forEach(f => f(state)); };
export const github = () => db.settings().github || null;
export const cfg = () => A.session() || github();
export class SyncError extends A.Known {}

const b64 = str => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const sorted = o => Array.isArray(o) ? o.map(sorted) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sorted(o[k])])) : o;
const text = stores => JSON.stringify(sorted({ app: 'MIAM', schema: db.SCHEMA, stores: Object.fromEntries(Object.entries(stores).map(([k, l]) => [k, [...l].sort((a, b) => a.id < b.id ? -1 : 1)])) }), null, 1);

async function call(c, method, path, body, rawText) {
  let r;
  try {
    r = await fetch(`${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path}`, { method, cache: 'no-store', credentials: 'omit',
      headers: { Authorization: 'Bearer ' + c.token, Accept: rawText ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new SyncError('GitHub est injoignable. Vérifie ta connexion.'); }
  if (r.status === 401) throw new SyncError('Le jeton GitHub est expiré ou incorrect. Crées-en un nouveau.');
  if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw new SyncError('GitHub demande de patienter. Nouvel essai plus tard.');
  if (r.status === 403) throw new SyncError('Le jeton n\'a pas le droit d\'écrire. Il lui faut « Contents : Read and write » sur ce dépôt.');
  return r;
}
export async function checkRepo(c) {
  const r = await call(c, 'GET', '');
  if (r.status === 404) throw new SyncError('Dépôt introuvable. Vérifie le nom, et que le jeton donne accès à ce dépôt.');
  if (!r.ok) throw new SyncError(`GitHub a répondu par une erreur (${r.status}).`);
  const j = await r.json();
  if (j.private !== true) throw new SyncError('Ce dépôt est public : tes données seraient visibles par tous. Choisis un dépôt privé.');
}
const LOGS = ['entries', 'days', 'water', 'weights', 'fasts', 'sleep'];
const FIXED = { 'profile.json': ['profile', 'targets', 'containers'], 'foods.json': ['foods', 'recipes', 'templates'] };
const month = r => /^\d{4}-\d\d/.test(r.day || r.id) ? (r.day || r.id).slice(0, 7) : '0000-00';
const PATHS = /^(profile|foods)\.json$|^logs\/\d{4}-\d\d\.json$|^photos\/[\w-]{1,64}\.json$/;
const pathOf = (s, r) => s === 'photos' ? `photos/${r.id}.json` : LOGS.includes(s) ? `logs/${month(r)}.json` : Object.keys(FIXED).find(p => FIXED[p].includes(s));
// Fichiers à renvoyer. Tout est vérifié au démarrage, puis seulement ce qui a changé.
let todo = new Set(), full = true;
export const markAll = () => { full = true; };
function localFiles(only) {
  const f = {}, want = p => !only || only.has(p);
  for (const p in FIXED) if (want(p)) f[p] = Object.fromEntries(FIXED[p].map(s => [s, db.raw(s)]));
  for (const s of [...LOGS, 'photos']) for (const r of db.raw(s)) { const p = pathOf(s, r); if (want(p)) ((f[p] ||= {})[s] ||= []).push(r); }
  return f;
}
// Empreinte courte d'un fichier, pour savoir s'il a changé sans le garder en double.
function print(str) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + str.length.toString(36); }
const breathe = () => new Promise(r => setTimeout(r));
async function list(c, dir) {
  const r = await call(c, 'GET', '/contents/' + dir);
  if (r.status === 404) return [];
  if (!r.ok) throw new SyncError(`Lecture impossible (${r.status}).`);
  const j = await r.json();
  return Array.isArray(j) ? j.filter(x => x.type === 'file' && x.name.endsWith('.json')) : [];
}
// Les deux destinations possibles. write renvoie la nouvelle version, ou null si un autre appareil a écrit entre-temps.
const inGitHub = c => ({
  key: `github:${c.owner}/${c.repo}`,
  async list() { await checkRepo(c); return new Map([...await list(c, ''), ...await list(c, 'logs'), ...await list(c, 'photos')].map(x => [x.path, x.sha])); },
  async read(path) { const r = await call(c, 'GET', '/contents/' + path, null, true); if (r.status === 404) return null; if (!r.ok) throw new SyncError(`Lecture de ${path} impossible (${r.status}).`); return { text: await r.text() }; },
  async write(path, t, sha) {
    const r = await call(c, 'PUT', '/contents/' + path, { message: `MIAM : ${path}`, content: b64(t), ...(sha ? { sha } : {}) });
    if (r.status === 409 || r.status === 422) return null;
    if (!r.ok) throw new SyncError(r.status === 404 ? 'Le jeton n\'a pas le droit d\'écrire dans ce dépôt.' : `Envoi de ${path} impossible (${r.status}).`);
    return (await r.json()).content.sha;
  },
});
const inAccount = s => ({
  key: 'compte:' + s.id,
  async list() { const r = await A.data('GET'); if (!r.ok) throw new SyncError(`La sauvegarde ne répond pas (${r.status}). Nouvel essai plus tard.`); return new Map(Object.entries((await r.json()).files)); },
  async read(path) { const r = await A.data('GET', path); if (r.status === 404) return null; if (!r.ok) throw new SyncError(`Lecture impossible (${r.status}). Nouvel essai plus tard.`); return { text: await r.text(), sha: r.headers.get('x-miam-etag') }; },
  async write(path, t, sha) {
    const r = await A.data('PUT', path, t, sha);
    if (r.status === 409) return null;
    if (!r.ok) throw new SyncError(r.status === 413 ? 'Ta sauvegarde est pleine.' : `Envoi impossible (${r.status}). Nouvel essai plus tard.`);
    return (await r.json()).etag;
  },
});
async function pass(box, only, reread) {
  const remote = await box.list();
  for (const p of reread) if (!remote.has(p)) remote.set(p, '');
  const info = db.syncInfo(), seen = info.box && info.box !== box.key ? {} : { ...info.seen }, theirs = {}, check = only && new Set([...only, ...reread]);
  for (const [path, sha] of remote) {
    if (!PATHS.test(path) || (seen[path]?.sha === sha && !reread.has(path))) continue;
    const x = await box.read(path);
    if (!x) { remote.delete(path); continue; }
    const t = x.text, now = x.sha || sha;
    remote.set(path, now);
    let j; try { j = JSON.parse(t); } catch { throw new SyncError(`Le fichier ${path} de la sauvegarde est abîmé.`); }
    if (j.schema > db.SCHEMA) throw new SyncError('La sauvegarde vient d\'une version plus récente de MIAM. Mets l\'application à jour.');
    for (const [s, l] of Object.entries(j.stores || {})) db.merge(s, l);
    theirs[path] = print(t); seen[path] = { sha: now, print: theirs[path] }; check?.add(path);
  }
  // Un fichier connu mais disparu du dépôt doit être renvoyé.
  for (const p of Object.keys(seen)) if (!remote.has(p)) { delete seen[p]; check?.add(p); }
  let changed = Object.keys(theirs).length > 0;
  for (const [path, stores] of Object.entries(localFiles(check))) {
    if (!Object.values(stores).some(l => l.length)) continue;
    await breathe();
    const t = text(stores), k = print(t);
    if (seen[path]?.print === k) continue;
    const v = await box.write(path, t, remote.get(path));
    if (!v) { reread.add(path); if (changed) db.saveSyncInfo({ seen, box: box.key }); return false; }
    seen[path] = { sha: v, print: k }; changed = true;
  }
  if (changed || info.box !== box.key) db.saveSyncInfo({ seen, box: box.key });
  db.saveSettings({ lastSync: new Date().toISOString() }, true);
  return true;
}
export async function run() {
  const s = A.session(), c = github();
  if ((!s && !c) || state.busy) return false;
  const box = s ? inAccount(s) : inGitHub(c), reread = new Set();
  if (navigator.onLine === false) { tell({ error: 'Hors connexion, envoi au retour du réseau' }); return false; }
  tell({ busy: true, error: null });
  state.dirty = false;
  const all = full, mine = todo; todo = new Set(); full = false;
  try {
    for (let i = 0; i < 3; i++) if (await pass(box, all ? null : mine, reread)) { tell({ busy: false, last: new Date().toISOString() }); return true; }
    throw new SyncError('Un autre appareil écrit en même temps. Réessaie dans un instant.');
  } catch (e) {
    for (const p of mine) todo.add(p);
    full ||= all;
    tell({ busy: false, dirty: true, error: e instanceof A.Known ? e.message : 'La synchronisation a échoué.' });
    if (!(e instanceof A.Known)) console.error(e);
    return false;
  }
}
// Sauvegarde automatique : quelques secondes après chaque changement, et relecture régulière
// tant que l'application est ouverte, pour recevoir ce qui vient des autres appareils.
const QUIET = 6e3, GAP = 20e3, POLL = 60e3;
let timer = 0, lastRun = 0;
const go = async () => { timer = 0; lastRun = Date.now(); await run(); if (state.dirty && !state.error) plan(); };
function plan() { if (!cfg()) return; clearTimeout(timer); timer = setTimeout(go, Math.max(QUIET, GAP - (Date.now() - lastRun))); }
export function now() { if (cfg()) { clearTimeout(timer); return go(); } }
export function start() {
  db.onChange((s, r) => {
    if (!db.SYNCED.includes(s)) return;
    if (r) todo.add(pathOf(s, r));
    if (!state.dirty) tell({ dirty: true });
    plan();
  });
  addEventListener('online', now);
  document.addEventListener('visibilitychange', () => { if (!document.hidden || state.dirty) now(); });
  setInterval(() => { if (!document.hidden && Date.now() - lastRun > POLL) now(); }, 15e3);
  if (cfg()) now();
}

/* ---------- Relier un autre appareil ---------- */
export const pairCode = () => { const c = github(); return c ? 'MIAM1:' + btoa(JSON.stringify([c.owner, c.repo, c.token])) : ''; };
export function readPair(v) {
  try {
    const [owner, repo, token] = JSON.parse(atob(String(v).trim().replace(/^MIAM1:/, '')));
    if (/^[\w-]+$/.test(owner) && /^[\w.-]+$/.test(repo) && /^[\w-]{20,}$/.test(token)) return { owner, repo, token };
  } catch { /* code illisible */ }
  throw new SyncError('Ce code n\'est pas un code MIAM.');
}
export function forget() { db.saveSyncInfo({ seen: {} }); full = true; }
// Attend la fin d'un envoi en cours, puis en fait un complet.
export async function settle() { for (let i = 0; state.busy && i < 100; i++) await new Promise(r => setTimeout(r, 200)); lastRun = Date.now(); full = true; return run(); }
export async function connect(c) {
  await checkRepo(c);
  db.saveSettings({ github: c }); forget();
  if (!await run()) { const e = state.error; db.saveSettings({ github: null }); throw new SyncError(e || 'La première sauvegarde a échoué. Réessaie.'); }
  lastRun = Date.now();
}
