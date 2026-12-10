// MIAM - briques d'interface. Aucun texte externe n'est jamais interprété comme du HTML.
import { buzz, tick, slurp } from './sfx.js';
// Vrai dans l'aperçu Claude, où caméra, téléchargements et accès en ligne sont bloqués.
export const framed = (() => { try { return window.top !== window; } catch { return true; } })();
const SVG = 'http://www.w3.org/2000/svg';
function fill(el, kids) {
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'playsInline', 'muted', 'srcObject'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button' && !props?.type) el.type = 'button';
  return fill(el, kids);
}
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) k.startsWith('on') ? el.addEventListener(k.slice(2).toLowerCase(), v) : el.setAttribute(k, v);
  return fill(el, kids);
}
const ICONS = {
  down: 'M6 9l6 6 6-6',
  keys: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M8 14h8', photo: 'M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z', sound: 'M4 10v4h3l5 4V6L7 10zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11',
  journal: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3', stats: 'M5 20V12M12 20V5M19 20v-6', foods: 'M12 7c-3-2.4-7-.8-7 4.2C5 16 8.500 20 10.500 20c.7 0 .9-.4 1.500-.4s.8.4 1.500.4C15.500 20 19 16 19 11.200 19 6.200 15 4.600 12 7zM12 7c0-2 1-3.500 3-4',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6', users: 'M9 11a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 9 11zM2.5 20c.6-3.600 3.200-5.500 6.500-5.500s5.900 1.900 6.500 5.500M15.500 4.200a3.400 3.400 0 0 1 0 6.600M18 14.800c2 .7 3.200 2.400 3.500 5.200', shield: 'M12 3l7.500 3v5.500c0 4.600-3.100 8.200-7.500 9.500-4.400-1.300-7.500-4.900-7.500-9.500V6zM9 12l2 2 4-4', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  scan: 'M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M8 9v6M11 9v6M13.500 9v6M16 9v6', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500', moon: 'M20 14.5A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z', sun: 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', water: 'M12 3.500c3.500 4.200 6 7.300 6 10.500a6 6 0 0 1-12 0c0-3.200 2.500-6.300 6-10.500z',
  weight: 'M4 8h16l-1.500 12h-13zM8.500 8a3.500 3.500 0 0 1 7 0M12 8l1.500-2', star: 'M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z', trash: 'M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13', check: 'M5 12.500l4.500 4.500L19 7.500', dots: 'M6 12h.01M12 12h.01M18 12h.01',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', torch: 'M8 3h8v4l-2 3v11h-4V10L8 7zM8 7h8', edit: 'M4 20l1-4L16 5l3 3L8 19z', share: 'M12 15V4M8 7.500L12 3.500l4 4M6 12H5v8h14v-8h-1', save: 'M12 4v11M8 11.500l4 4 4-4M5 20h14', sync: 'M20 7v5h-5M4 17v-5h5M19 12a7.500 7.500 0 0 0-13-4.500M5 12a7.500 7.500 0 0 0 13 4.500', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z', bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4', target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.500M12 7.500h.01', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
};
export const icon = (name, size = 22) => s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'dots' ? 3 : 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, s('path', { d: ICONS[name] }));
export const fmt = (n, dec = 0) => n === null || n === undefined || Number.isNaN(n) ? '-' : new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: dec }).format(n);
export const fmtDay = (d, o) => new Intl.DateTimeFormat('fr-FR', o).format(d);
export const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
export const btn = (label, onClick, cls = '', ic) => h('button', { class: 'btn ' + cls, onClick }, ic ? icon(ic, 20) : null, label);
export const iconBtn = (ic, label, onClick, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onClick }, icon(ic));
export { buzz };
export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Sur iPhone, seul un vrai appui sur un interrupteur vibre : on en pose un, invisible, sur le bouton.
export function hap(b) {
  if (!isIOS) return b;
  const sw = h('input', { type: 'checkbox', switch: true, tabindex: '-1' }), lab = h('label', { class: 'hap-l', 'aria-hidden': 'true' }, sw);
  lab.addEventListener('click', e => { e.stopPropagation(); if (e.target !== sw) setTimeout(() => b.click()); });
  return h('span', { class: 'hap' }, b, lab);
}

/* ---------- Champs ---------- */
let uid = 0;
export function field(label, input, hint) {
  const id = 'f' + (++uid);
  input.id = input.id || id;
  return h('div', { class: 'field' }, h('label', { for: input.id }, label), input, hint ? h('p', { class: 'hint' }, hint) : null);
}
export const text = (value, p = {}) => h('input', { type: 'text', class: 'in', value: value ?? '', autocomplete: 'off', ...p });
export function seg(options, value, onPick, label) { // options [[valeur, libellé]]
  const el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const draw = () => el.replaceChildren(...options.map(([v, t]) => h('button', { role: 'radio', 'aria-checked': String(v === el.value), class: v === el.value ? 'on' : '', onClick: () => { el.value = v; draw(); onPick?.(v); } }, t)));
  el.value = value; draw();
  return el;
}
// Choix dans une bulle : le curseur se touche ou se glisse.
export function slider(options, value, onPick, label) {
  const n = options.length, thumb = h('i', { class: 'sl-th' }), opts = options.map(([v, t], i) => h('button', { role: 'radio', onClick: () => go(i) }, t));
  const el = h('div', { class: 'slide noswipe', role: 'radiogroup', 'aria-label': label, style: { '--n': n } }, thumb, opts);
  let cur = options.findIndex(o => o[0] === value), near = cur, x0 = null, drag = false, skip = false;
  const paint = p => { el.style.setProperty('--p', p); near = Math.round(p); opts.forEach((b, i) => { b.classList.toggle('on', i === near); b.setAttribute('aria-checked', String(i === cur)); }); };
  const go = i => { if (skip) return; const ch = i !== cur; cur = i; paint(i); if (ch) { tick(); onPick(options[i][0]); } };
  const at = e => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, (e.clientX - r.left) / r.width * n - .5)); };
  el.addEventListener('pointerdown', e => { x0 = e.clientX; drag = false; });
  el.addEventListener('pointermove', e => { if (x0 === null) return; if (!drag && Math.abs(e.clientX - x0) > 8) { drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* sans gravité */ } el.classList.add('drag'); } if (drag) { const was = near; paint(at(e)); if (near !== was) tick(); } });
  const up = e => { if (x0 === null) return; x0 = null; if (!drag) return; el.classList.remove('drag'); skip = true; setTimeout(() => { skip = false; }, 60); const ch = near !== cur; cur = near; paint(cur); if (ch && e.type === 'pointerup') onPick(options[cur][0]); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  paint(cur);
  return el;
}
// Glisser vers la gauche pour supprimer : la ligne suit le doigt ; au-delà d'un tiers, ou d'un coup rapide, elle part et se replie.
export function swipeOut(row, b, onDel, hold) {
  row.classList.add('sw'); row.prepend(h('span', { class: 'sw-x', 'aria-hidden': 'true' }, icon('trash', 22)));
  let x0 = null, y0 = 0, dx = 0, moved = false, lx = 0, lt = 0, v = 0, timer = 0;
  const reset = anim => { clearTimeout(timer); x0 = null; b.style.transition = anim ? 'transform .32s cubic-bezier(.2,1.25,.4,1)' : ''; b.style.transform = ''; row.classList.remove('drag', 'arm'); };
  b.addEventListener('pointerdown', ev => { if (ev.button > 0) return; x0 = lx = ev.clientX; y0 = ev.clientY; lt = ev.timeStamp; dx = v = 0; moved = false; if (hold) timer = setTimeout(() => { if (x0 !== null && !moved) { moved = true; reset(); buzz(20); hold(); } }, 550); });
  b.addEventListener('pointermove', ev => {
    if (x0 === null) return;
    const ddx = ev.clientX - x0, ddy = ev.clientY - y0;
    if (!moved) { if (Math.abs(ddy) > 10 && Math.abs(ddy) > Math.abs(ddx)) return reset(); if (ddx > -8 || Math.abs(ddx) < Math.abs(ddy)) return; moved = true; clearTimeout(timer); b.style.transition = 'none'; row.classList.add('drag'); try { b.setPointerCapture(ev.pointerId); } catch { /* sans gravité */ } }
    v = (ev.clientX - lx) / Math.max(1, ev.timeStamp - lt); lx = ev.clientX; lt = ev.timeStamp;
    dx = ddx > 0 ? ddx / 5 : ddx; b.style.transform = `translate3d(${dx}px,0,0)`;
    const arm = dx < -row.offsetWidth * .33; if (arm !== row.classList.contains('arm')) { row.classList.toggle('arm', arm); tick(); }
  });
  b.addEventListener('pointerup', () => {
    if (x0 === null) return;
    const W = row.offsetWidth;
    if (!moved || !(dx < -W * .33 || (v < -.5 && dx < -40))) return reset(moved);
    x0 = null; b.style.transition = 'transform .2s ease-in'; b.style.transform = `translate3d(${-W - 20}px,0,0)`;
    setTimeout(() => { row.style.height = row.offsetHeight + 'px'; void row.offsetHeight; row.classList.add('gone'); setTimeout(onDel, 190); }, 190);
  });
  b.addEventListener('pointercancel', () => reset(true));
  // Un glissement ne doit pas ouvrir la fiche.
  b.addEventListener('click', ev => { if (moved) { ev.preventDefault(); ev.stopImmediatePropagation(); moved = false; } }, true);
  b.addEventListener('contextmenu', ev => ev.preventDefault());
  return row;
}
export function toggle(label, value, onFlip, hint, disabled) {
  const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!value), disabled, onClick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); onFlip(v); } },
    h('span', { class: 'switch-t' }, h('span', null, label), hint ? h('span', { class: 'hint' }, hint) : null), h('span', { class: 'knob', 'aria-hidden': 'true' }));
  return b;
}
export const row = (ic, title, sub, onClick, end) => h('button', { class: 'row', onClick }, ic ? h('span', { class: 'row-i' }, icon(ic)) : null, h('span', { class: 'row-t' }, h('span', null, title), sub ? h('span', { class: 'hint' }, sub) : null), end ?? h('span', { class: 'chev' }, icon('right', 18)));

/* ---------- Fenêtres ---------- */
// Le clavier de l'iPhone réduit la zone visible : les fenêtres s'y adaptent.
if (window.visualViewport) {
  const fit = () => { const v = visualViewport, st = document.documentElement.style; st.setProperty('--vh', v.height + 'px'); st.setProperty('--vt', v.offsetTop + 'px'); st.setProperty('--kb', Math.max(0, innerHeight - v.height - v.offsetTop) + 'px'); };
  visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); fit();
}
const stack = [];
let guard = false, pending = false, timer = 0;
function settle() {
  if (pending) return;
  try {
    if (stack.length && !guard) { history.pushState({ miam: 1 }, ''); guard = true; }
    else if (!stack.length && guard) { pending = true; history.back(); setTimeout(() => { if (pending) { pending = false; guard = false; } }, 600); }
  } catch { guard = false; pending = false; }
}
const later = () => { clearTimeout(timer); timer = setTimeout(settle, 30); };
addEventListener('popstate', () => { guard = false; if (pending) pending = false; else if (!stack.at(-1)?.locked) stack.at(-1)?.close(); later(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !stack.at(-1)?.locked) stack.at(-1)?.close(); });
export const anySheet = () => stack.length > 0;
export function closeAll() { while (stack.length) stack.at(-1).close(); }
// Aspiration dans le bouton (fermeture). L'ouverture joue les mêmes étapes à l'envers.
const BUB = [{ transform: 'none', opacity: 1, offset: 0 }, { transform: 'scale(1.025)', opacity: .75, offset: .25 }, { transform: 'scale(.05)', opacity: 0, borderRadius: '40px', offset: 1 }];
export function sheet({ title, body, foot, full, onClose, locked, from }) {
  const prev = document.activeElement;
  // Ouverte depuis un bouton (Ajouter d'un repas) : pas de glissement pour fermer, seulement la croix, donc pas de poignée.
  const head = h('div', { class: 'sh-head' }, from ? null : h('span', { class: 'grip', 'aria-hidden': 'true' }), h('h2', { tabindex: '-1' }, title));
  const bodyEl = h('div', { class: 'sh-body' }, body);
  const footEl = h('div', { class: 'sh-foot' }, foot);
  if (!foot) footEl.hidden = true;
  const bubble = !!from && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const panel = h('div', { class: 'sheet' + (full ? ' full' : '') + (bubble ? ' bub' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, head, bodyEl, footEl);
  const wrap = h('div', { class: 'wrap' }, h('div', { class: 'scrim' }), panel);
  const me = {
    locked, el: panel, body: bodyEl, foot: footEl, head,
    close() {
      const i = stack.indexOf(me); if (i < 0) return;
      stack.splice(i, 1); wrap.inert = true;
      // Ouverte depuis un bouton : la fenêtre est aspirée dedans (sauf si on l'a glissée vers le bas).
      const suck = me.from && !panel.style.transform && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (suck) { aim(); panel.getAnimations().forEach(a => a.cancel()); panel.animate(BUB, { duration: 260, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' }); slurp(false); }
      wrap.classList.add(suck ? 'suck' : 'out');
      setTimeout(() => wrap.remove(), suck ? 280 : 220);
      (stack.at(-1)?.wrap || document.getElementById('app')).inert = false;
      if (prev?.isConnected) prev.focus({ preventScroll: true });
      onClose?.(); later();
    },
    setBody(...k) { bodyEl.replaceChildren(); fill(bodyEl, k); },
    setFoot(...k) { footEl.replaceChildren(); fill(footEl, k); footEl.hidden = !k.length; },
    wrap, from,
  };
  // Bulle de BD : la fenêtre grandit depuis le bouton qui l'a ouverte, et s'y referme.
  // Position mesurée sans les animations en cours (offsetLeft/Top), sinon le point de départ serait faux.
  const aim = () => { const w = wrap.getBoundingClientRect(); panel.style.transformOrigin = `${Math.round(from.x - w.left - panel.offsetLeft)}px ${Math.round(from.y - w.top - panel.offsetTop)}px`; };
  if (!locked) head.append(iconBtn('close', 'Fermer', () => me.close(), 'x'));
  if (!locked && !from) {
    wrap.firstChild.addEventListener('click', () => me.close());
    const scrim = wrap.firstChild;
    let d = null;
    const begin = (y, ts) => { d = { y, ly: y, lt: ts, v: 0, p: 0, on: false }; };
    const follow = (y, ts) => {
      if (!d) return false;
      const dy = y - d.y;
      if (!d.on) { if (dy < 7) { if (dy < -7) d = null; return false; } d.on = true; d.y = y; panel.style.transition = scrim.style.transition = 'none'; }
      d.v = (y - d.ly) / Math.max(1, ts - d.lt); d.ly = y; d.lt = ts; d.p = Math.max(0, y - d.y);
      panel.style.transform = `translate3d(0,${d.p}px,0)`; scrim.style.opacity = String(Math.max(0, 1 - d.p / panel.offsetHeight));
      return true;
    };
    const finish = () => {
      const g = d; d = null;
      if (!g?.on) return;
      scrim.style.transition = 'opacity .25s';
      if (g.p > panel.offsetHeight * .22 || (g.v > .3 && g.p > 40)) { panel.style.transition = 'transform .24s cubic-bezier(.3,.6,.4,1)'; scrim.style.opacity = '0'; me.close(); }
      else { panel.style.transition = 'transform .36s cubic-bezier(.2,1.25,.4,1)'; panel.style.transform = ''; scrim.style.opacity = ''; }
    };
    head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; begin(e.clientY, e.timeStamp); head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', e => follow(e.clientY, e.timeStamp));
    head.addEventListener('pointerup', finish); head.addEventListener('pointercancel', finish);
    // Dans le contenu : seulement quand il est déjà tout en haut, et pas sur les molettes ni les listes qui défilent de côté.
    const SKIP = '.noswipe, .wheels, .wcol, textarea, select, input[type=range], .roll, .slide';
    bodyEl.addEventListener('touchstart', e => { if (e.touches.length === 1 && bodyEl.scrollTop <= 0 && !e.target.closest(SKIP)) begin(e.touches[0].clientY, e.timeStamp); else d = null; }, { passive: true });
    bodyEl.addEventListener('touchmove', e => { if (d && (d.on || bodyEl.scrollTop <= 0) && follow(e.touches[0].clientY, e.timeStamp)) e.preventDefault(); }, { passive: false });
    bodyEl.addEventListener('touchend', finish); bodyEl.addEventListener('touchcancel', finish);
  }
  // Le clavier se cache quand on fait défiler une liste.
  bodyEl.addEventListener('touchmove', () => { const a = document.activeElement; if (a?.tagName === 'INPUT' && bodyEl.contains(a) && a.type === 'search') a.blur(); }, { passive: true });
  clearTimeout(toastTimer); document.getElementById('toast').replaceChildren(); // une notification ne doit pas couvrir la fenêtre qui s'ouvre
  (stack.at(-1)?.wrap || document.getElementById('app')).inert = true;
  document.body.append(wrap); stack.push(me); later();
  // Une seule animation, l'inverse exact de l'aspiration : la fenêtre sort du bouton en grandissant.
  // La classe « bub » coupe l'entrée par le bas dès la création, et l'animation part dans la même tâche que l'ajout à la page,
  // donc aucune image de la fenêtre entière ne s'affiche avant.
  if (bubble) { aim(); panel.animate(BUB.map(k => ({ ...k, offset: 1 - k.offset })).reverse(), { duration: 320, easing: 'cubic-bezier(.25,.6,.5,1)', fill: 'backwards' }); slurp(true); }
  head.querySelector('h2').focus({ preventScroll: true });
  return me;
}
export function ask(title, message, okLabel, danger) {
  return new Promise(done => {
    let v = false;
    const sh = sheet({ title, body: h('p', { class: 'lead' }, message), foot: [btn(okLabel, () => { v = true; sh.close(); }, danger ? 'danger' : 'primary'), btn('Annuler', () => sh.close(), 'ghost')], onClose: () => done(v) });
  });
}
// Nom court d'un aliment, pour les petits messages : « Crème brûlée », sans la marque ni les détails.
export const brief = n => { const t = String(n).split(/,| - | \(/)[0].trim() || String(n); if (t.length <= 26) return t; let s = ''; for (const w of t.split(' ')) { if ((s + ' ' + w).length > 25) break; s += (s ? ' ' : '') + w; } return (s || t.slice(0, 24)).replace(/( (à|a|au|aux|de|du|des|et|en|la|le|les|l'|d'|avec|sans))+$/i, '') + '…'; };
let toastTimer;
export function toast(msg, label, fn) {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  box.replaceChildren(h('div', { class: 'toast' + (label ? ' act' : '') }, h('span', null, msg), label ? h('button', { onClick: () => { box.replaceChildren(); fn(); } }, label) : null));
  toastTimer = setTimeout(() => box.replaceChildren(), label ? 6000 : 3500);
}
/* ---------- Fichiers : partage iPhone, sinon téléchargement ---------- */
export async function giveFile(name, content, type) {
  if (framed) { toast('Indisponible dans l\'aperçu. Marche une fois MIAM sur GitHub.'); return false; }
  const f = new File([content], name, { type });
  try {
    if (/iP(hone|ad|od)|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return true; }
  } catch (e) { if (e.name === 'AbortError') return false; }
  const url = URL.createObjectURL(f), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
export function pickFile(accept) {
  return new Promise(done => { const i = h('input', { type: 'file', accept, class: 'sr', tabindex: '-1', 'aria-hidden': 'true' }); const end = f => { i.remove(); done(f); }; i.addEventListener('change', () => end(i.files[0] || null)); i.addEventListener('cancel', () => end(null)); document.body.append(i); i.click(); });
}
