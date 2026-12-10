// MIAM - mails des comptes : code à 6 chiffres (création, mot de passe), alerte après un changement de mot de passe, bienvenue à la première connexion.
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
// Mails aux couleurs de MIAM : tableaux et styles en ligne, pour s'afficher pareil dans Gmail, Outlook et Mail.
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const F = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", ORANGE = '#FC5200';
const site = () => (process.env.URL || 'https://mon-miam.netlify.app').replace(/\/$/, '');
const first = name => (name || '').trim().split(/\s+/)[0].slice(0, 30);
const p = (html, style = '') => `<p style="margin:0 0 16px;${style}">${html}</p>`;
const button = (label, href) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr><td style="border-radius:14px;background:${ORANGE}"><a href="${href}" style="display:inline-block;padding:15px 28px;font:700 16px ${F};color:#ffffff;text-decoration:none;border-radius:14px">${esc(label)}</a></td></tr></table>`;
const box = (html, bg = '#f4f4f5', bar = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="padding:14px 16px;border-radius:14px;background:${bg};${bar ? `border-left:4px solid ${bar};` : ''}font:400 15px/1.55 ${F};color:#1c1c1e">${html}</td></tr></table>`;
const digits = code => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px auto 14px"><tr>${code.split('').map((d, i) => `<td style="padding:0 ${i === 2 ? 10 : 3}px 0 ${i === 3 ? 10 : 3}px"><div style="width:44px;height:58px;border-radius:12px;background:#fff4ee;border:2px solid ${ORANGE};text-align:center;font:800 30px/58px ${F};color:#111">${d}</div></td>`).join('')}</tr></table>`;
// Une ligne « image + titre + texte », comme dans les mails de bienvenue des grandes marques.
const feature = (img, title, text) => `<tr><td style="padding:0 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td width="150" style="vertical-align:top;padding-right:16px"><img src="${site()}/mail/${img}" width="150" height="100" alt="" style="display:block;width:150px;height:100px;border-radius:12px"></td>
  <td style="vertical-align:top;font:400 15px/1.5 ${F};color:#3a3a3c"><p style="margin:2px 0 4px;font:700 16px ${F};color:#111">${esc(title)}</p>${esc(text)}</td></tr></table></td></tr>`;

function shell({ pre, title, hero, nav, body, why, email }) {
  const s = site(), host = s.replace('https://', '');
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#ececec">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ececec"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:${ORANGE};padding:22px 28px"><a href="${s}" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
  <td style="vertical-align:middle"><img src="${s}/icon-192.png" width="46" height="46" alt="" style="display:block;border-radius:12px;border:2px solid rgba(255,255,255,.6)"></td>
  <td style="vertical-align:middle;padding-left:13px;font:900 26px ${F};color:#ffffff;letter-spacing:.5px">MIAM</td></tr></table></a></td></tr>
${nav ? `<tr><td style="background:#1c1c1e;padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td align="center" width="50%" style="padding:13px 8px"><a href="${s}" style="font:700 15px ${F};color:#ffffff;text-decoration:none">Ouvrir MIAM</a></td>
  <td width="1" style="background:#3a3a3c"></td>
  <td align="center" width="50%" style="padding:13px 8px"><a href="${s}/#compte" style="font:700 15px ${F};color:#ffffff;text-decoration:none">Mon compte</a></td></tr></table></td></tr>` : ''}
${hero ? `<tr><td style="padding:0;line-height:0"><img src="${s}/mail/${hero}" width="560" alt="L'application MIAM sur iPhone" style="display:block;width:100%;max-width:560px;height:auto"></td></tr>` : ''}
<tr><td style="padding:32px 28px 12px;font:400 16px/1.6 ${F};color:#1c1c1e">${body}</td></tr>
<tr><td style="padding:18px 28px 26px;border-top:1px solid #ececec;font:400 12px/1.55 ${F};color:#8e8e93">
  ${esc(why)}${email ? ` Adresse : ${esc(email)}.` : ''}<br>
  <a href="${s}" style="color:${ORANGE};text-decoration:none;font-weight:600">${host}</a> &nbsp;·&nbsp; MIAM est gratuit et ne revend aucune donnée.
</td></tr></table>
</td></tr></table></body></html>`;
}
const sign = p('À bientôt,<br><strong>L\'équipe MIAM</strong>', 'margin:0');
const hello = name => first(name) ? `Bonjour ${first(name)},` : 'Bonjour,';

// Code à 6 chiffres : création de compte ou nouveau mot de passe.
function letter(code, why, exists, name, email) {
  const nice = code.slice(0, 3) + ' ' + code.slice(3), reset = exists;
  const title = reset ? 'Réinitialiser le mot de passe' : 'Confirmez votre adresse';
  const lead = !reset ? 'Plus qu\'une étape pour créer votre compte MIAM. Saisissez ce code dans l\'application :'
    : why === 'signup' ? 'Un compte MIAM existe déjà avec cette adresse. Pour y accéder, choisissez un nouveau mot de passe avec ce code :'
    : 'Quelqu\'un vient de demander à changer le mot de passe de votre compte MIAM. Si c\'est vous, saisissez ce code dans l\'application :';
  const ignore = reset ? 'Ce n\'est pas vous ? Ignorez simplement ce message : aucun changement ne sera fait sur votre compte.' : 'Vous n\'avez pas demandé à créer de compte ? Ignorez simplement ce message.';
  const after = reset ? 'Vos repas, vos statistiques et vos badges restent intacts.' : 'Ensuite, vos repas se sauvegardent tout seuls et vous suivent sur tous vos appareils.';
  const body = `<p style="margin:0 0 6px;font:800 24px/1.25 ${F};color:#111">${title}</p>${p(esc(hello(name)), 'color:#6e6e73')}${p(esc(lead))}${digits(code)}
${p('Ce code expire dans <strong>10 minutes</strong>.', 'text-align:center;color:#6e6e73')}${box(esc(after))}${p(esc(ignore))}${sign}`;
  const html = shell({ pre: `Votre code MIAM : ${nice}. Il expire dans 10 minutes.`, title, body, why: 'Vous recevez ce message car une demande a été faite avec cette adresse dans MIAM.', email });
  const text = `${hello(name)}\n\n${title}\n\n${lead}\n\n${nice}\n\nCe code expire dans 10 minutes.\n${after}\n\n${ignore}\n\nÀ bientôt,\nL'équipe MIAM\n${site()}`;
  return { subject: reset ? `${nice} : réinitialiser votre mot de passe MIAM` : `${nice} : confirmez votre adresse MIAM`, text, html };
}
// Prévenir après chaque changement de mot de passe : si ce n'est pas la personne, elle le voit tout de suite.
function changed(name, email) {
  const when = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const title = 'Votre mot de passe a été changé';
  const body = `<p style="margin:0 0 6px;font:800 24px/1.25 ${F};color:#111">${title}</p>${p(esc(hello(name)), 'color:#6e6e73')}
${p(`Le mot de passe de votre compte MIAM a été changé le <strong>${esc(when)}</strong> (heure de Paris).`)}
${p('Si c\'est vous, tout va bien : vous n\'avez rien à faire.')}
${box(`<strong>Ce n'est pas vous ?</strong> Ouvrez MIAM, touchez « Se connecter » puis « Mot de passe oublié » pour en choisir un nouveau. Répondez ensuite à ce mail pour nous prévenir.`, '#fff4ee', ORANGE)}
${button('Ouvrir MIAM', site())}${sign}`;
  const html = shell({ pre: `Le mot de passe de votre compte MIAM a été changé le ${when}.`, title, body, why: 'Ce message de sécurité est envoyé à chaque changement de mot de passe.', email });
  const text = `${hello(name)}\n\n${title}\n\nLe mot de passe de votre compte MIAM a été changé le ${when} (heure de Paris).\nSi c'est vous, vous n'avez rien à faire.\n\nCe n'est pas vous ? Ouvrez MIAM, touchez « Se connecter » puis « Mot de passe oublié », puis répondez à ce mail pour nous prévenir.\n\n${site()}\n\nÀ bientôt,\nL'équipe MIAM`;
  return { subject: 'Votre mot de passe MIAM a été changé', text, html };
}
// Bienvenue, envoyé une seule fois par compte, à la première connexion.
function welcomeMail(name, email) {
  const n = first(name), title = n ? `Bonjour ${n} et bienvenue dans MIAM !` : 'Bonjour et bienvenue dans MIAM !', s = site(), host = s.replace('https://', '');
  const body = `<p style="margin:0 0 18px;font:800 26px/1.25 ${F};color:#111">${esc(title)}</p>
${p('Votre compte est prêt, et <strong>vos repas se sauvegardent désormais tout seuls</strong>. Ils vous suivent sur tous vos appareils : téléphone, tablette ou ordinateur.')}
${p('Pour bien démarrer, voici l\'essentiel :')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 6px">
${feature('f-journal.jpg', 'Votre journal', 'Notez un repas en quelques secondes : recherche, scanner de code-barres ou ajout rapide. La jauge montre où vous en êtes dans la journée.')}
${feature('f-stats.jpg', 'Vos stats', 'Calories, macros et sommeil sur la semaine, le mois ou l\'année, avec des courbes faciles à lire.')}
${feature('f-badges.jpg', 'Vos badges', 'Chaque journée notée rapporte des points. Montez du Fer jusqu\'au Ruby, à votre rythme.')}
</table>
${box(`<strong>Astuce iPhone :</strong> ouvrez <a href="${s}" style="color:${ORANGE};font-weight:700;text-decoration:none">${host}</a> dans Safari, touchez le bouton Partager puis « Sur l'écran d'accueil ». MIAM s'ouvre alors comme une vraie app.`, '#fff4ee', ORANGE)}
${button('Ouvrir MIAM', s)}
${p('Une question ou une idée ? <strong>Répondez simplement à ce mail</strong>, nous lisons tout.')}${sign}`;
  const html = shell({ pre: 'Votre compte est prêt. Voici l\'essentiel pour bien démarrer.', title, hero: 'hero.jpg', nav: true, body, why: 'Vous recevez ce message car un compte MIAM vient d\'être créé avec cette adresse.', email });
  const text = `${title}\n\nVotre compte est prêt, et vos repas se sauvegardent désormais tout seuls. Ils vous suivent sur tous vos appareils.\n\nPour bien démarrer :\n- Votre journal : notez un repas en quelques secondes (recherche, scanner ou ajout rapide).\n- Vos stats : calories, macros et sommeil sur la semaine, le mois ou l'année.\n- Vos badges : chaque journée notée rapporte des points, du Fer jusqu'au Ruby.\n\nAstuce iPhone : ouvrez ${host} dans Safari, touchez Partager puis « Sur l'écran d'accueil ».\n\nOuvrir MIAM : ${s}\n\nUne question ou une idée ? Répondez simplement à ce mail.\n\nÀ bientôt,\nL'équipe MIAM`;
  return { subject: n ? `Bienvenue dans MIAM, ${n} !` : 'Bienvenue dans MIAM !', text, html };
}
const post = (to, m) => nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS } })
  .sendMail({ from: { name: 'MIAM', address: process.env.MAIL_USER }, to, ...m });
async function send(email, why, name, st, key) {
  const now = Date.now(), x = await st.getWithMetadata(key, { type: 'json' }), old = x?.data || {}, sent = (old.sent || []).filter(t => now - t < HOUR);
  if (sent.length && now - sent.at(-1) < 6e4) return no('attendre', 429);
  if (sent.length >= PER_HOUR) return no('trop', 429);
  const code = String(randomInt(0, 1e6)).padStart(6, '0'), salt = randomBytes(16).toString('hex'), user = await find(email);
  if (!await keep(st, key, { hash: sha(salt + code), salt, until: now + LIFE, tries: 0, sent: [...sent, now] }, x?.etag)) return no('attendre', 429);
  // Mot de passe oublié pour une adresse inconnue : même réponse, mais aucun mail.
  if (user || why === 'signup') {
    if (!await quota(st, now)) return no('trop', 429);
    await post(email, letter(code, why, !!user, user?.name || user?.userMetadata?.full_name || name, email));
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
  if (user) {
    await admin.updateUser(user.id, { password, confirm: true });
    await post(email, changed(user.name || user.userMetadata?.full_name || name, email)).catch(e => console.error(e?.message));
  }
  else await admin.createUser({ email, password, data: { user_metadata: { full_name: name } } });
  return Response.json({ ok: true });
}
// Bienvenue : la session prouve que le compte existe ; une fiche par compte empêche tout second envoi.
async function welcome(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer [\w.-]{20,4096}$/.test(auth)) return no('session', 401);
  const r = await fetch(new URL('/.netlify/identity/user', process.env.URL || req.url), { headers: { authorization: auth } });
  const u = r.ok ? await r.json().catch(() => null) : null;
  if (!u?.id || !u.email) return no('session', 401);
  const st = codes(), key = 'w-' + sha(u.id), now = Date.now();
  if (await st.get(key)) return Response.json({ ok: true, sent: false });
  if (!await quota(st, now)) return no('trop', 429);
  if (!await keep(st, key, { at: now })) return Response.json({ ok: true, sent: false });
  try { await post(u.email, welcomeMail(u.user_metadata?.full_name, u.email)); } catch (e) { await st.delete(key); throw e; }
  return Response.json({ ok: true, sent: true });
}
async function handle(req) {
  if (req.method !== 'POST') return no('demande', 405);
  const from = req.headers.get('origin');
  if (from && from !== OLD && from !== new URL(process.env.URL || req.url).origin && from !== new URL(req.url).origin) return no('origine', 403);
  if (!/^application\/json/.test(req.headers.get('content-type') || '')) return no('demande', 415);
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) return no('reglage', 501);
  const b = await req.json().catch(() => ({}));
  if (b.a === 'welcome') return welcome(req);
  const email = String(b.email || '').trim().toLowerCase();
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
  if (req.headers.get('origin') === OLD) for (const [k, v] of Object.entries({ 'access-control-allow-origin': OLD, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type, authorization' })) r.headers.set(k, v);
  r.headers.set('cache-control', 'no-store'); r.headers.set('vary', 'origin');
  return r;
};
