// MIAM - outils partagés par les fonctions : fichiers des membres et effacement complet d'un compte.
import { getStore } from '@netlify/blobs';

// Toutes les données des comptes sont gardées en Europe (Francfort), et non plus aux États-Unis (région par défaut de Netlify).
const EU = 'eu-central-1', NAMES = ['journaux', 'social', 'codes'];
export const store = name => getStore({ name, consistency: 'strong', region: EU });
export const social = () => store('social');
export const journaux = () => store('journaux');
// Déménagement unique depuis la région par défaut (us-east-2) : chaque fichier est recopié à l'identique, la copie est vérifiée,
// puis l'ancienne est effacée. Toutes les fonctions l'attendent avant de répondre ; s'il échoue, il recommence à la demande suivante.
let moving = null;
export const ready = () => moving ||= move().catch(e => { moving = null; throw e; });
async function move() {
  const meta = store('meta');
  if (await meta.get('eu')) return;
  const us = name => getStore({ name, consistency: 'strong' });
  for (const name of NAMES) {
    const a = us(name), b = store(name), keys = (await a.list()).blobs.map(x => x.key);
    for (const k of keys) { const v = await a.get(k, { type: 'arrayBuffer' }); if (v !== null) await b.set(k, v, { onlyIfNew: true }); }
    const there = new Set((await b.list()).blobs.map(x => x.key));
    if (keys.some(k => !there.has(k))) throw new Error('copie incomplète : ' + name);
  }
  await meta.setJSON('eu', { at: new Date().toISOString() });
  for (const name of NAMES) { const a = us(name); for (const x of (await a.list()).blobs) await a.delete(x.key); }
}
// Index des membres pour la recherche : un seul fichier, mis à jour seulement quand un nom ou un identifiant change.
export async function indexSet(st, uid, entry) {
  for (let i = 0; i < 5; i++) {
    const x = await st.getWithMetadata('index', { type: 'json' }), list = { ...(x?.data?.list || {}) };
    if (entry) { if (JSON.stringify(list[uid]) === JSON.stringify(entry)) return; list[uid] = entry; } else { if (!list[uid]) return; delete list[uid]; }
    const w = await st.setJSON('index', { list }, x ? { onlyIfMatch: x.etag } : { onlyIfNew: true });
    if (w.modified) return;
  }
  throw new Error('index occupé');
}
export const keys = async (st, prefix) => (await st.list({ prefix })).blobs.map(b => b.key.slice(prefix.length));
export const cut = (st, a, b) => Promise.all([st.delete(`f/${a}/${b}`), st.delete(`r/${b}/${a}`)]);
// Effacement complet d'un membre : journal, fiche, identifiant, liens dans les deux sens.
export async function erase(uid) {
  const st = social(), j = journaux();
  for (const b of (await j.list({ prefix: uid + '/' })).blobs) await j.delete(b.key);
  const u = await st.get('u/' + uid, { type: 'json' });
  for (const x of await keys(st, `f/${uid}/`)) await cut(st, uid, x);
  for (const x of await keys(st, `r/${uid}/`)) await cut(st, x, uid);
  if (u?.code) await st.delete('code/' + u.code);
  await st.delete('u/' + uid); await indexSet(st, uid, null);
}
