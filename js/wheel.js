// MIAM - chiffres à faire rouler, comme le minuteur de l'iPhone.
import { h, icon, btn, sheet } from './ui.js';
import { parseNum } from './calc.js';
import { tick } from './sfx.js';
const H = 44, MID = 50, N = 110; // hauteur d'un chiffre ; onze tours de 0 à 9, on part de celui du milieu
const show = (v, d) => String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');

function column(digit, label, onTurn) {
  const el = h('div', { class: 'wcol', tabindex: '0', role: 'spinbutton', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 9, 'aria-valuenow': digit }, h('i'), Array.from({ length: N }, (_, k) => h('span', null, k % 10)), h('i'));
  let cur = MID + digit, t = 0;
  const put = k => { cur = k; el.scrollTop = k * H; };
  const roll = k => el.scrollTo({ top: k * H, behavior: 'smooth' });
  el.addEventListener('scroll', () => {
    if (!el.clientHeight) return;
    const k = Math.max(0, Math.min(N - 1, Math.round(el.scrollTop / H)));
    if (k !== cur) { cur = k; el.setAttribute('aria-valuenow', k % 10); tick(); onTurn(k % 10); }
    clearTimeout(t); t = setTimeout(() => { if (cur < 20 || cur >= 90) put(MID + cur % 10); }, 160);
  }, { passive: true });
  el.addEventListener('click', e => { if (e.target.tagName === 'SPAN') roll([...el.children].indexOf(e.target) - 1); });
  el.addEventListener('keydown', e => { const s = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (s) { e.preventDefault(); roll(cur + s); } else if (/^\d$/.test(e.key)) { roll(MID + Number(e.key)); el.nextElementSibling?.focus?.(); } });
  // À la première apparition, le chiffre de départ est mis au centre.
  new ResizeObserver(() => { if (el.clientHeight && Math.abs(el.scrollTop - cur * H) > 1) el.scrollTop = cur * H; }).observe(el);
  return { el, turn: d => put(MID + d) };
}
// i : chiffres avant la virgule, d : après, u : unité.
export function wheels(value, cfg, onInput) {
  const el = h('div', { class: 'wheels noswipe', role: 'group', 'aria-label': 'Choisir un nombre' });
  let c, digits, cols;
  const read = () => Number(digits.join('')) / 10 ** c.d;
  const dim = () => { const first = digits.findIndex(x => x > 0), end = first < 0 ? c.i - 1 : Math.min(first, c.i - 1); cols.forEach((k, n) => k.el.classList.toggle('zero', n < end)); };
  const split = v => String(Math.min(10 ** (c.i + c.d) - 1, Math.max(0, Math.round((v || 0) * 10 ** c.d)))).padStart(c.i + c.d, '0').split('').map(Number);
  const NAMES = ['unités', 'dizaines', 'centaines', 'milliers'];
  el.set = (v, next) => {
    if (next && (!c || next.i !== c.i || next.d !== c.d || next.u !== c.u)) {
      c = { d: 0, u: '', ...next }; digits = split(v);
      cols = digits.map((x, n) => column(x, n < c.i ? NAMES[c.i - 1 - n] : 'décimale', y => { digits[n] = y; dim(); onInput?.(read()); }));
      el.replaceChildren(h('div', { class: 'wband', 'aria-hidden': 'true' }), ...cols.flatMap((k, n) => n === c.i ? [h('b', null, ','), k.el] : [k.el]), c.u ? h('em', null, c.u) : '');
    } else { digits = split(v); cols.forEach((k, n) => k.turn(digits[n])); }
    dim();
  };
  el.read = read;
  el.set(value, cfg);
  return el;
}
// Champ de nombre : un appui ouvre les molettes. Le clavier reste possible.
export function numIn(value, { w = {}, ...p } = {}) {
  const cfg = { i: 3, d: 0, u: '', ...w };
  const el = h('input', { type: 'text', inputmode: 'decimal', class: 'in num', autocomplete: 'off', readonly: true, value: value === null || value === undefined || value === '' ? '' : show(value, 2), ...p,
    onClick: () => { if (el.readOnly) open(); }, onKeydown: e => { if (el.readOnly && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } }, onBlur: () => { el.readOnly = true; } });
  const put = v => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  function open() {
    let v = parseNum(el.value) || 0;
    const name = el.labels?.[0]?.textContent || el.getAttribute('aria-label') || 'Valeur';
    const wh = wheels(v, cfg, x => { v = x; });
    const keys = () => { sh.close(); el.readOnly = false; setTimeout(() => { el.focus(); el.select(); }, 60); };
    const sh = sheet({ title: name, body: [wh, h('div', { class: 'chips' }, h('button', { class: 'chip', onClick: keys }, icon('keys', 16), 'Clavier'), el.value ? h('button', { class: 'chip', onClick: () => { put(''); sh.close(); } }, 'Effacer') : null)],
      foot: btn('Valider', () => { put(show(wh.read(), cfg.d)); sh.close(); }, 'primary') });
  }
  return el;
}
