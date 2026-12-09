// MIAM - petits sons et vibrations. Les sons sont fabriqués ici, aucun fichier n'est téléchargé.
let on = true, ctx = null, tickBuf = null, last = 0, lab = null;
export const setOn = v => { on = v; };
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Le son n'est permis qu'après un premier appui. « ambient » : ne coupe pas la musique et respecte le bouton silence.
function wake() {
  if (!on) return;
  try {
    if (!ctx) { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { ctx = null; }
}
for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
const ready = () => on && ctx?.state === 'running';
function tone(type, f0, f1, len, vol, at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len * .5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .02);
}
// L'iPhone n'a pas de vibration pour les sites. Ses versions 17.4 à 26.4 acceptaient ce contournement, les suivantes l'ignorent.
export function buzz(p) {
  if (!on) return;
  try {
    if (navigator.vibrate) { navigator.vibrate(p); return; }
    if (!IOS) return;
    if (!lab) { lab = document.createElement('label'); lab.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0'; lab.setAttribute('aria-hidden', 'true'); const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; lab.append(i); document.body.append(lab); }
    lab.click();
  } catch { /* sans gravité */ }
}
// Cran d'une molette : sec et très court.
export function tick() {
  const now = performance.now(); if (now - last < 16) return; last = now;
  buzz(5);
  if (!ready()) return;
  if (!tickBuf) {
    const r = ctx.sampleRate, n = Math.round(r * .014); tickBuf = ctx.createBuffer(1, n, r); const d = tickBuf.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / r; d[i] = (Math.sin(2 * Math.PI * 2600 * t) * .55 + Math.sin(2 * Math.PI * 1150 * t) * .35 + (Math.random() - .5) * .3) * Math.exp(-t * 420); }
  }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = tickBuf; g.gain.value = .22; s.connect(g).connect(ctx.destination); s.start();
}
// Bouton : une petite bulle ronde.
export function pop() { buzz(12); if (!ready()) return; tone('sine', 300, 820, .13, .22); tone('triangle', 1500, 1900, .05, .05, .045); }
// Aliment ajouté : deux notes qui montent.
export function done() { buzz([10, 30, 14]); if (!ready()) return; tone('sine', 523, 523, .16, .16); tone('sine', 784, 784, .26, .17, .08); }
// Objectif atteint : pièce qui tinte (harmoniques de métal, puis un rebond).
export function coin(at = 0) {
  buzz([20, 50, 30]);
  if (!ready()) return;
  const ring = (f, w, v) => [[1, 1], [2.76, .5], [5.4, .25], [8.93, .12]].forEach(([k, a]) => tone('sine', f * k, f * k, .9 / Math.sqrt(k), v * a, at + w));
  ring(1180, 0, .12); ring(1240, .11, .09); ring(1290, .19, .06); ring(1320, .25, .035);
}
// Badges : un son par matière (métal plus ou moins clair, verre, perle, cristal).
function ring(f, parts, len, vol, at = 0) { for (const [k, a] of parts) tone('sine', f * k, f * k, len / Math.sqrt(k), vol * a, at); }
function thud(at, len, f) {
  const r = ctx.sampleRate, n = Math.round(r * len), b = ctx.createBuffer(1, n, r), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / r * 40);
  const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = f; g.gain.value = .5;
  src.buffer = b; src.connect(lp).connect(g).connect(ctx.destination); src.start(ctx.currentTime + at);
}
const BELL = [[1, 1], [2.76, .45], [5.4, .2], [8.93, .08]];
export function gem(i) {
  buzz(i < 5 ? [18] : [10, 30, 10]);
  if (!ready()) return;
  [
    () => { thud(0, .12, 900); ring(196, [[1, 1], [2.32, .5], [4.25, .25]], .3, .12); },
    () => { thud(0, .06, 2200); ring(392, BELL, .9, .11); },
    () => ring(880, BELL, 1.1, .1),
    () => coin(),
    () => { ring(1568, [[1, 1], [2, .35], [3.01, .12]], 1.6, .08); ring(1576, [[1, .6]], 1.6, .05, .02); },
    () => [1319, 1760, 2093].forEach((f, k) => ring(f, [[1, 1], [2.4, .25]], .5, .08, k * .07)),
    () => { tone('sine', 360, 720, .28, .2); tone('sine', 720, 900, .18, .06, .05); },
    () => [2093, 2637, 3136, 4186, 5274].forEach((f, k) => tone('sine', f, f, .35, .07, k * .045)),
    () => { ring(659, [[1, 1], [2.4, .3]], 1, .1); ring(988, [[1, .7]], .9, .07, .09); },
    () => [523, 659, 784, 988, 1319].forEach((f, k) => { tone('sine', f, f * 1.004, 1.4, .05, k * .08); tone('triangle', f * 2, f * 2, .6, .015, k * .08); }),
  ][i]?.();
}
