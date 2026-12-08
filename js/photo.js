// MIAM - photos du profil, des recettes et des repas types. Réduites sur l'appareil avant d'être gardées.
import { h, icon, btn, sheet, toast, pickFile } from './ui.js';
import * as db from './db.js';
const good = d => typeof d === 'string' && d.startsWith('data:image/jpeg;base64,');
export const photoOf = id => { const d = db.get('photos', id)?.data; return good(d) ? d : null; };
export const savePhoto = (id, data) => { if (data || db.get('photos', id)) db.put('photos', { id, data: data || '' }); };
export const thumb = id => { const d = photoOf(id); return d ? h('img', { src: d, alt: '', class: 'thumb' }) : null; };
async function shrink(file, W, H) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, hh = im.naturalHeight * k, c = h('canvas', { width: W, height: H }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(im, (W - w) / 2, (H - hh) / 2, w, hh);
    for (const q of [.82, .65, .45]) { const d = c.toDataURL('image/jpeg', q); if (good(d) && d.length < 160e3) return d; }
    throw new Error('trop lourde');
  } finally { URL.revokeObjectURL(url); }
}
export async function choose(W, H) {
  const f = await pickFile('image/*'); if (!f) return null;
  try { return await shrink(f, W, H); } catch { toast('Cette image n\'a pas pu être lue. Essaie avec une autre.'); return null; }
}
// Grande zone photo d'un formulaire. value contient l'image, ou '' si elle a été retirée.
export function photoField(id, label) {
  const el = h('div', { class: 'photo-f' });
  el.value = photoOf(id) || ''; el.changed = false;
  const set = v => { el.value = v; el.changed = true; draw(); };
  const pick = async () => { const d = await choose(720, 480); if (d) set(d); };
  const draw = () => el.replaceChildren(el.value ? h('button', { class: 'photo-b', 'aria-label': 'Changer la photo', onClick: pick }, h('img', { src: el.value, alt: '' })) : h('button', { class: 'photo-b empty-p', onClick: pick }, icon('photo', 28), h('span', null, label)),
    ...(el.value ? [h('div', { class: 'chips' }, h('button', { class: 'chip', onClick: pick }, icon('photo', 16), 'Changer la photo'), h('button', { class: 'chip', onClick: () => set('') }, icon('trash', 16), 'Retirer'))] : []));
  el.save = to => { if (el.changed) savePhoto(to, el.value); };
  draw();
  return el;
}
export const ME = 'me';
export function openMyPhoto() {
  const pick = async () => { const d = await choose(320, 320); if (d) { savePhoto(ME, d); sh.close(); toast('Photo enregistrée'); } };
  const has = photoOf(ME), sh = sheet({ title: 'Ma photo', body: [has ? h('div', { class: 'center' }, h('img', { src: has, alt: 'Ma photo', class: 'ava big' })) : h('p', { class: 'lead' }, 'Elle apparaîtra dans ton profil et en haut du journal.')], foot: [btn(has ? 'Changer la photo' : 'Choisir une photo', pick, 'primary', 'photo'), has ? btn('Retirer la photo', () => { savePhoto(ME, ''); sh.close(); }, 'ghost') : null] });
}
export const avatar = (name, cls = '') => { const d = photoOf(ME); return d ? h('img', { src: d, alt: '', class: 'ava ' + cls }) : h('span', { class: 'ava ' + cls, 'aria-hidden': 'true' }, name ? name.trim()[0].toUpperCase() : icon('profile', cls === 'big' ? 44 : 20)); };
