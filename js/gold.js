// MIAM - récompense quand les protéines, glucides ou lipides du jour sont atteints.
import { h, fmt } from './ui.js';
import * as db from './db.js';
import * as S from './state.js';
import { valid } from './sfx.js';
const NAMES = { p: 'Protéines', c: 'Glucides', f: 'Lipides' };
// Atteint : au moins la cible. Glucides et lipides ne brillent plus au-delà de 10 % en trop.
export function reached(t, tg, k) {
  if (!tg || !tg[k]) return false;
  const v = Math.round(t[k] || 0), g = Math.round(tg[k]);
  return v >= g && (k === 'p' || v <= Math.round(g * 1.1));
}
let prev = null;
export function check(quiet) {
  const day = S.today(), tg = S.noNum() ? null : S.targetFor(day), t = S.totals(day), now = Object.fromEntries(Object.keys(NAMES).map(k => [k, reached(t, tg, k)]));
  const fresh = prev?.day === day && prev.tg === tg?.kcal && !quiet ? Object.keys(NAMES).filter(k => now[k] && !prev[k]) : [];
  prev = { day, tg: tg?.kcal, ...now };
  if (fresh.length && S.safe().streaks) show(fresh, t, Object.values(now).every(Boolean));
}
function show(keys, t, all) {
  document.querySelector('.cheer')?.remove();
  const many = all ? 26 : 16, coins = Array.from({ length: many }, (_, i) => { const r = i / many * Math.PI * 2 + Math.random() * .4, d = 110 + Math.random() * (all ? 150 : 90); return h('i', { class: 'coin', style: { '--x': `${Math.cos(r) * d}px`, '--y': `${Math.sin(r) * d * .9}px`, '--s': String(.55 + Math.random() * .7), '--d': `${Math.random() * .12}s` } }); });
  const list = all ? Object.keys(NAMES) : keys;
  const box = h('div', { class: 'cheer', role: 'status' }, coins, h('div', { class: 'medal' }, h('p', { class: 'medal-t' }, all ? 'Les trois objectifs !' : keys.length > 1 ? 'Objectifs atteints' : 'Objectif atteint'), list.map(k => h('p', { class: 'medal-n gold-t' }, fmt(t[k]), h('small', null, ` g de ${NAMES[k].toLowerCase()}`)))));
  document.body.append(box);
  const n = all ? 3 : keys.length;
  for (let i = 0; i < n; i++) valid(.1 + i * .36);
  setTimeout(() => box.classList.add('bye'), all ? 2600 : 1900);
  setTimeout(() => box.remove(), all ? 3000 : 2300);
}
