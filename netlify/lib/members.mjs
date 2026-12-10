// MIAM - outils partagés par les fonctions : fichiers des membres et effacement complet d'un compte.
import { getStore } from '@netlify/blobs';

export const social = () => getStore({ name: 'social', consistency: 'strong' });
export const journaux = () => getStore({ name: 'journaux', consistency: 'strong' });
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
