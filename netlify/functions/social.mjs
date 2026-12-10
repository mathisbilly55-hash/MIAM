// MIAM - amis et administration.
// Chaque membre a une fiche publique (nom, identifiant à 6 chiffres, petite photo, rang et réussites).
// Un ajout crée une demande ; quand l'autre ajoute en retour, vous êtes amis et chacun voit le rang de l'autre.
// L'administrateur voit les comptes (nom, adresse, dernière utilisation) et peut en supprimer un. Les mots de passe ne sont jamais lisibles.
import { randomInt } from 'node:crypto';
import { social, keys, cut, indexSet, erase, ready } from '../lib/members.mjs';
import { admin } from '@netlify/identity';

export const config = { path: '/api/social' };
const OLD = 'https://mathisbilly55-hash.github.io';
const no = (error, status) => Response.json({ error }, { status });
const UID = /^[\w-]{8,64}$/;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

async function whoIs(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer [\w.-]{20,4096}$/.test(auth)) return null;
  const r = await fetch(new URL('/.netlify/identity/user', process.env.URL || req.url), { headers: { authorization: auth } });
  if (r.status >= 500) throw new Error('identity ' + r.status);
  if (!r.ok) return null;
  const u = await r.json();
  return UID.test(u?.id || '') ? u : null;
}
const isAdmin = u => (u.app_metadata?.roles || []).includes('admin');

// Ce qu'un ami peut voir. Rien du journal : seulement le rang, les points et les réussites.
function cleanCard(c) {
  if (!c || typeof c !== 'object') return null;
  const n = v => Number.isFinite(v) ? Math.max(-1, Math.min(1e6, Math.round(v))) : 0;
  const won = {}; for (const [k, v] of Object.entries(c.won || {}).slice(0, 40)) if (/^\w{1,12}$/.test(k) && /^\d{4}-\d\d-\d\d$/.test(v)) won[k] = v;
  const cc = {}; for (const [k, v] of Object.entries(c.c || {}).slice(0, 20)) if (/^\w{1,12}$/.test(k)) cc[k] = n(v);
  return { r: n(c.r), pts: n(c.pts), maxR: n(c.maxR), won, c: cc, lose: !!c.lose, days: n(c.days) };
}
const cleanPic = p => typeof p === 'string' && p.startsWith('data:image/jpeg;base64,') && p.length < 40000 ? p : null;
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);

async function newCode(st, uid) {
  for (let i = 0; i < 20; i++) {
    const code = String(randomInt(100000, 1000000));
    const w = await st.setJSON('code/' + code, { uid }, { onlyIfNew: true });
    if (w.modified) return code;
  }
  throw new Error('identifiant');
}
async function links(st, me) {
  const [out, inn] = await Promise.all([keys(st, `f/${me}/`), keys(st, `r/${me}/`)]);
  return { out: new Set(out), inn: new Set(inn) };
}
const status = (l, uid) => l.out.has(uid) && l.inn.has(uid) ? 'ami' : l.out.has(uid) ? 'demande' : l.inn.has(uid) ? 'recue' : 'aucun';
const card = (u, l, full) => ({ uid: u.uid, name: u.name, code: u.code, pic: u.pic || null, st: status(l, u.uid), rank: u.card ? { r: u.card.r, pts: u.card.pts } : null, ...(full ? { card: u.card } : {}) });
async function profiles(st, uids) { return (await Promise.all([...uids].map(id => st.get('u/' + id, { type: 'json' })))).filter(Boolean); }

async function me(st, user, b) {
  const key = 'u/' + user.id, old = await st.get(key, { type: 'json' });
  const name = cleanName(b.name) || old?.name || cleanName(user.user_metadata?.full_name) || 'Membre MIAM';
  const code = old?.code || await newCode(st, user.id);
  const rec = { uid: user.id, name, code, pic: b.pic === undefined ? old?.pic || null : cleanPic(b.pic), card: b.card === undefined ? old?.card || null : cleanCard(b.card), seen: Date.now(), since: old?.since || Date.now() };
  await st.setJSON(key, rec);
  await indexSet(st, user.id, [name, code]);
  const l = await links(st, user.id), all = await profiles(st, new Set([...l.out, ...l.inn]));
  const reqAt = Object.fromEntries(await Promise.all([...l.inn].filter(x => !l.out.has(x)).map(async x => [x, (await st.get(`r/${user.id}/${x}`, { type: 'json' }))?.at || 0])));
  return Response.json({ code, list: all.map(u => ({ ...card(u, l), at: reqAt[u.uid] || 0 })) });
}
async function search(st, user, q) {
  const s = norm(q).slice(0, 40);
  if (s.length < 2) return Response.json({ list: [] });
  const idx = (await st.get('index', { type: 'json' }))?.list || {}, digits = s.replace(/\s/g, '');
  const hits = Object.entries(idx).filter(([uid, [name, code]]) => uid !== user.id && (/^\d{6}$/.test(digits) ? code === digits : norm(name).includes(s))).slice(0, 20).map(x => x[0]);
  const l = await links(st, user.id);
  return Response.json({ list: (await profiles(st, hits)).map(u => card(u, l)) });
}
async function follow(st, user, uid) {
  if (!UID.test(uid || '') || uid === user.id || !await st.get('u/' + uid)) return no('membre', 404);
  const at = Date.now();
  await st.setJSON(`f/${user.id}/${uid}`, { at }); await st.setJSON(`r/${uid}/${user.id}`, { at });
  return Response.json({ ok: true, st: status(await links(st, user.id), uid) });
}
async function view(st, user, uid) {
  if (!UID.test(uid || '')) return no('membre', 404);
  const l = await links(st, user.id), u = await st.get('u/' + uid, { type: 'json' });
  if (!u) return no('membre', 404);
  return Response.json(card(u, l, status(l, uid) === 'ami'));
}
async function users(st) {
  const all = [];
  for (let page = 1; page <= 50; page++) { const l = await admin.listUsers({ page, perPage: 100 }); all.push(...l); if (l.length < 100) break; }
  const recs = await Promise.all(all.map(u => st.get('u/' + u.id, { type: 'json' })));
  return Response.json({ list: all.map((u, i) => ({ uid: u.id, email: u.email || '', name: recs[i]?.name || u.name || '', created: u.createdAt || null, signIn: u.lastSignInAt || null, seen: recs[i]?.seen || null, admin: u.role === 'admin' || (u.roles || []).includes('admin'), code: recs[i]?.code || null })) });
}

async function handle(req) {
  if (req.method !== 'POST') return no('demande', 405);
  if (!(req.headers.get('content-type') || '').includes('application/json')) return no('demande', 415);
  await ready();
  const user = await whoIs(req);
  if (!user) return no('connexion', 401);
  const b = await req.json().catch(() => ({})), st = social();
  switch (b.a) {
    case 'me': return me(st, user, b);
    case 'search': return search(st, user, b.q);
    case 'follow': return follow(st, user, b.uid);
    case 'unfollow': if (!UID.test(b.uid || '')) return no('membre', 404); await cut(st, user.id, b.uid); return Response.json({ ok: true });
    case 'decline': if (!UID.test(b.uid || '')) return no('membre', 404); await cut(st, b.uid, user.id); return Response.json({ ok: true });
    case 'remove': if (!UID.test(b.uid || '')) return no('membre', 404); await Promise.all([cut(st, user.id, b.uid), cut(st, b.uid, user.id)]); return Response.json({ ok: true });
    case 'view': return view(st, user, b.uid);
    case 'users': if (!isAdmin(user)) return no('interdit', 403); return users(st);
    case 'delete':
      if (!isAdmin(user)) return no('interdit', 403);
      if (!UID.test(b.uid || '') || b.uid === user.id) return no('membre', 400);
      await erase(b.uid); await admin.deleteUser(b.uid);
      return Response.json({ ok: true });
    default: return no('demande', 400);
  }
}
export default async req => {
  const open = req.headers.get('origin') === OLD ? { 'access-control-allow-origin': OLD, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } : {};
  let r;
  if (req.method === 'OPTIONS') r = new Response(null, { status: 204 });
  else try { r = await handle(req); } catch (e) { console.error(e?.message); r = no('serveur', 502); }
  for (const [k, v] of Object.entries({ ...open, vary: 'origin, authorization', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })) r.headers.set(k, v);
  return r;
};
