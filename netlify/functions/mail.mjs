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
// Mail aux couleurs de MIAM : tableaux et styles en ligne, pour s'afficher pareil dans Gmail, Outlook et Mail.
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function letter(code, why, exists, name) {
  const site = (process.env.URL || 'https://mon-miam.netlify.app').replace(/\/$/, ''), nice = code.slice(0, 3) + ' ' + code.slice(3), first = (name || '').trim().split(/\s+/)[0].slice(0, 30);
  const hello = first ? `Bonjour ${first},` : 'Bonjour,', reset = exists;
  const title = reset ? 'Votre nouveau mot de passe' : 'Bienvenue dans MIAM';
  const lead = reset ? (why === 'signup' ? 'Un compte MIAM existe déjà avec cette adresse. Pour y accéder, choisissez un nouveau mot de passe avec ce code :' : 'Vous avez demandé à changer de mot de passe. Voici votre code :') : 'Plus qu\'une étape pour créer votre compte. Saisissez ce code dans MIAM :';
  const after = reset ? 'Vos repas, vos statistiques et votre rang restent intacts.' : 'Ensuite, vos repas se sauvegardent tout seuls et vous suivent sur tous vos appareils.';
  const F = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const digits = code.split('').map((d, i) => `<td style="padding:0 ${i === 2 ? 10 : 3}px 0 ${i === 3 ? 10 : 3}px"><div style="width:44px;height:58px;border-radius:12px;background:#fff4ee;border:2px solid #FC5200;text-align:center;font:800 30px/58px ${F};color:#111">${d}</div></td>`).join('');
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#ececec">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Votre code MIAM : ${nice}. Valable 10 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ececec"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:#FC5200;padding:26px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="vertical-align:middle"><img src="${site}/icon-192.png" width="48" height="48" alt="" style="display:block;border-radius:12px;border:2px solid rgba(255,255,255,.55)"></td>
  <td style="vertical-align:middle;padding-left:14px;font:900 26px ${F};color:#ffffff;letter-spacing:.5px">MIAM</td></tr></table>
</td></tr>
<tr><td style="padding:32px 28px 8px;font:400 16px/1.55 ${F};color:#1c1c1e">
  <p style="margin:0 0 6px;font:800 23px/1.25 ${F};color:#111">${esc(title)}</p>
  <p style="margin:0 0 18px;color:#6e6e73">${esc(hello)}</p>
  <p style="margin:0 0 22px">${esc(lead)}</p>
</td></tr>
<tr><td align="center" style="padding:0 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table></td></tr>
<tr><td style="padding:22px 28px 30px;font:400 15px/1.55 ${F};color:#1c1c1e">
  <p style="margin:0 0 18px;text-align:center;color:#6e6e73">Code valable 10 minutes.</p>
  <p style="margin:0 0 20px;padding:14px 16px;border-radius:14px;background:#f4f4f5">${esc(after)}</p>
  <p style="margin:0">À bientôt,<br><strong>L'équipe MIAM</strong></p>
</td></tr>
<tr><td style="padding:18px 28px 24px;border-top:1px solid #ececec;font:400 12px/1.5 ${F};color:#8e8e93">
  Vous recevez ce message car une demande a été faite avec cette adresse sur <a href="${site}" style="color:#FC5200;text-decoration:none;font-weight:600">${site.replace('https://', '')}</a>. Si ce n'est pas vous, ignorez-le : rien ne change sur votre compte.
</td></tr></table>
</td></tr></table></body></html>`;
  const text = `${hello}\n\n${title}\n\n${lead}\n\n${nice}\n\nCode valable 10 minutes.\n${after}\n\nÀ bientôt,\nL'équipe MIAM\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`;
  return { subject: `${nice} : votre code MIAM`, text, html };
}
async function send(email, why, name, st, key) {
  const now = Date.now(), x = await st.getWithMetadata(key, { type: 'json' }), old = x?.data || {}, sent = (old.sent || []).filter(t => now - t < HOUR);
  if (sent.length && now - sent.at(-1) < 6e4) return no('attendre', 429);
  if (sent.length >= PER_HOUR) return no('trop', 429);
  const code = String(randomInt(0, 1e6)).padStart(6, '0'), salt = randomBytes(16).toString('hex'), user = await find(email);
  if (!await keep(st, key, { hash: sha(salt + code), salt, until: now + LIFE, tries: 0, sent: [...sent, now] }, x?.etag)) return no('attendre', 429);
  // Mot de passe oublié pour une adresse inconnue : même réponse, mais aucun mail.
  if (user || why === 'signup') {
    if (!await quota(st, now)) return no('trop', 429);
    const box = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS } });
    await box.sendMail({ from: { name: 'MIAM', address: process.env.MAIL_USER }, to: email, ...letter(code, why, !!user, user?.user_metadata?.full_name || name) });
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
  if (b.a === 'send') return send(email, b.why === 'signup' ? 'signup' : 'reset', String(b.name || '').slice(0, 40), st, key);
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
