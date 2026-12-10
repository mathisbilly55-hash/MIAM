// MIAM - sauvegarde des comptes. Chaque personne ne peut lire et écrire que ses propres fichiers.
import { getStore } from '@netlify/blobs';
import { admin } from '@netlify/identity';
import { erase } from '../lib/members.mjs';

export const config = { path: '/api/data' };
const FILE = /^(profile|foods)\.json$|^logs\/\d{4}-\d\d\.json$|^photos\/[\w-]{1,64}\.json$/;
const MAX = 3_000_000; // par fichier, en caractères
const MAX_FILES = 600; // vingt ans de journal et plus de trois cents photos
const OLD = 'https://mathisbilly55-hash.github.io'; // ancienne adresse de MIAM
const store = () => getStore({ name: 'journaux', consistency: 'strong' });

async function whoIs(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer [\w.-]{20,}$/.test(auth)) return null;
  // Netlify Identity vérifie lui-même le jeton : un faux jeton ou un compte supprimé est refusé.
  const r = await fetch(new URL('/.netlify/identity/user', process.env.URL || req.url), { headers: { authorization: auth } });
  if (r.status >= 500) throw new Error('identity ' + r.status);
  if (!r.ok) return null;
  const u = await r.json();
  return /^[\w-]{8,64}$/.test(u?.id || '') ? u : null;
}
async function handle(req) {
  const user = await whoIs(req);
  if (!user) return Response.json({ error: 'connexion' }, { status: 401 });
  const root = user.id + '/', f = new URL(req.url).searchParams.get('f'), st = store();
  if (f !== null && !FILE.test(f)) return Response.json({ error: 'fichier' }, { status: 400 });
  const mine = async () => (await st.list({ prefix: root })).blobs;
  if (req.method === 'GET' && f === null) return Response.json({ files: Object.fromEntries((await mine()).map(b => [b.key.slice(root.length), b.etag])) });
  if (req.method === 'GET') {
    const x = await st.getWithMetadata(root + f, { type: 'text' });
    return x ? new Response(x.data, { headers: { 'content-type': 'application/json; charset=utf-8', 'x-miam-etag': x.etag || '' } }) : Response.json({ error: 'absent' }, { status: 404 });
  }
  if (req.method === 'PUT' && f !== null) {
    const text = await req.text(), match = req.headers.get('x-miam-match') || '';
    if (text.length > MAX) return Response.json({ error: 'taille' }, { status: 413 });
    let j; try { j = JSON.parse(text); } catch { /* refusé ci-dessous */ }
    if (j?.app !== 'MIAM' || typeof j.stores !== 'object') return Response.json({ error: 'contenu' }, { status: 400 });
    if (!match && (await mine()).length >= MAX_FILES) return Response.json({ error: 'place' }, { status: 413 });
    // Écriture seulement si personne n'a changé le fichier entre-temps.
    const w = await st.set(root + f, text, match ? { onlyIfMatch: match } : { onlyIfNew: true });
    return w.modified ? Response.json({ etag: w.etag }) : Response.json({ error: 'conflit' }, { status: 409 });
  }
  if (req.method === 'DELETE' && f === null) {
    await erase(user.id); // journal, fiche d'ami, identifiant et liens
    await admin.deleteUser(user.id);
    return Response.json({ ok: true });
  }
  return Response.json({ error: 'demande' }, { status: 405 });
}
export default async req => {
  const open = req.headers.get('origin') === OLD ? { 'access-control-allow-origin': OLD, 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type, x-miam-match', 'access-control-expose-headers': 'x-miam-etag', 'access-control-max-age': '86400' } : {};
  let r;
  if (req.method === 'OPTIONS') r = new Response(null, { status: 204 });
  else try { r = await handle(req); } catch (e) { console.error(e?.message); r = Response.json({ error: 'serveur' }, { status: 502 }); }
  for (const [k, v] of Object.entries({ ...open, vary: 'origin, authorization', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })) r.headers.set(k, v);
  return r;
};
