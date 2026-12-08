// MIAM - mails des comptes : code à 6 chiffres pour créer un compte ou changer de mot de passe.
// Réglages sur Netlify (Environment variables) : MAIL_USER, l'adresse Gmail qui envoie, et MAIL_PASS, son mot de passe d'application.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { admin } from '@netlify/identity';
import nodemailer from 'nodemailer';

export const config = { path: '/api/mail' };
const OLD = 'https://mathisbilly55-hash.github.io', LIFE = 10 * 6e4, HOUR = 36e5, TRIES = 5, PER_HOUR = 5, ALL_HOUR = 60;
const sha = s => createHash('sha256').update(s).digest('hex');
const no = (error, status) => Response.json({ error }, { status });
const codes = () => getStore({ name: 'codes', consistency: 'strong' });

async function find(email) {
  for (let page = 1; page <= 20; page++) {
    const l = await admin.listUsers({ page, perPage: 100 }), u = l.find(x => x.email?.toLowerCase() === email);
    if (u) return u;
    if (l.length < 100) return null;
  }
  return null;
}
// Enregistre seulement si personne d'autre n'a modifié la fiche : deux essais simultanés ne peuvent pas contourner la limite.
const keep = (st, key, rec, etag) => st.setJSON(key, rec, etag ? { onlyIfMatch: etag } : { onlyIfNew: true }).then(w => w.modified);
async function quota(st, now) {
  const x = await st.getWithMetadata('total', { type: 'json' }), l = (x?.data?.l || []).filter(t => now - t < HOUR);
  return l.length < ALL_HOUR && keep(st, 'total', { l: [...l, now] }, x?.etag);
}
function letter(code, why, exists) {
  const nice = code.slice(0, 3) + ' ' + code.slice(3), act = exists ? 'choisir un nouveau mot de passe' : 'créer votre compte';
  const first = why === 'signup' && exists ? 'Un compte MIAM existe déjà avec cette adresse. ' : '';
  return { subject: `Votre code MIAM : ${nice}`, text: `Bonjour,\n\n${first}Voici votre code pour ${act} :\n\n${nice}\n\nIl est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\nCordialement,\nL'équipe MIAM`,
    html: `<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:24px 12px;background:#f2f2f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111"><div style="max-width:440px;margin:auto;background:#fff;border-radius:20px;padding:32px 28px"><p style="margin:0 0 24px;font-size:22px;font-weight:800;color:#ff6400">MIAM</p><p style="margin:0 0 14px;font-size:16px">Bonjour,</p><p style="margin:0 0 20px;font-size:16px;line-height:1.5">${first}Voici votre code pour ${act} :</p><p style="margin:0 0 20px;padding:18px;border-radius:14px;background:#fff1e8;text-align:center;font-size:34px;font-weight:800;letter-spacing:4px">${nice}</p><p style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#555">Il est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p><p style="margin:0;font-size:15px">Cordialement,<br>L'équipe MIAM</p></div></body></html>` };
}
async function send(email, why, st, key) {
  const now = Date.now(), x = await st.getWithMetadata(key, { type: 'json' }), old = x?.data || {}, sent = (old.sent || []).filter(t => now - t < HOUR);
  if (sent.length && now - sent.at(-1) < 6e4) return no('attendre', 429);
  if (sent.length >= PER_HOUR) return no('trop', 429);
  const code = String(randomInt(0, 1e6)).padStart(6, '0'), salt = randomBytes(16).toString('hex'), user = await find(email);
  if (!await keep(st, key, { hash: sha(salt + code), salt, until: now + LIFE, tries: 0, sent: [...sent, now] }, x?.etag)) return no('attendre', 429);
  // Mot de passe oublié pour une adresse inconnue : même réponse, mais aucun mail.
  if (user || why === 'signup') {
    if (!await quota(st, now)) return no('trop', 429);
    const box = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS } });
    await box.sendMail({ from: { name: 'MIAM', address: process.env.MAIL_USER }, to: email, ...letter(code, why, !!user) });
  }
  return Response.json({ ok: true });
}
async function set(email, code, password, name, st, key) {
  if (password.length < 8 || password.length > 72) return no('passe', 400);
  const x = await st.getWithMetadata(key, { type: 'json' }), r = x?.data;
  if (!r?.hash || Date.now() > r.until || r.tries >= TRIES) return no('code', 400);
  const ok = timingSafeEqual(Buffer.from(sha(r.salt + code)), Buffer.from(r.hash));
  // L'essai est compté avant de répondre ; un bon code ne sert qu'une fois.
  if (!await keep(st, key, ok ? { sent: r.sent } : { ...r, tries: r.tries + 1 }, x.etag)) return no('code', 400);
  if (!ok) return no('code', 400);
  const user = await find(email);
  if (user) await admin.updateUser(user.id, { password, confirm: true });
  else await admin.createUser({ email, password, data: { user_metadata: { full_name: name } } });
  return Response.json({ ok: true });
}
async function handle(req) {
  if (req.method !== 'POST') return no('demande', 405);
  const from = req.headers.get('origin');
  if (from && from !== OLD && from !== new URL(process.env.URL || req.url).origin && from !== new URL(req.url).origin) return no('origine', 403);
  if (!/^application\/json/.test(req.headers.get('content-type') || '')) return no('demande', 415);
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) return no('reglage', 501);
  const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@<>"',;]{1,64}@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(email) || email.length > 120) return no('mail', 400);
  const st = codes(), key = 'c-' + sha(email);
  if (b.a === 'send') return send(email, b.why === 'signup' ? 'signup' : 'reset', st, key);
  if (b.a === 'set' && /^\d{6}$/.test(String(b.code))) return set(email, String(b.code), String(b.password || ''), String(b.name || '').slice(0, 40), st, key);
  return no('code', 400);
}
export default async req => {
  let r;
  if (req.method === 'OPTIONS') r = new Response(null, { status: 204 });
  else try { r = await handle(req); } catch (e) { console.error(e?.message); r = no('serveur', 502); }
  if (req.headers.get('origin') === OLD) for (const [k, v] of Object.entries({ 'access-control-allow-origin': OLD, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' })) r.headers.set(k, v);
  r.headers.set('cache-control', 'no-store'); r.headers.set('vary', 'origin');
  return r;
};
