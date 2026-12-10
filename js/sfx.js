// MIAM - petits sons et vibrations. Les sons sont fabriqués ici, aucun fichier n'est téléchargé.
let on = true, vib = true, ctx = null, tickBuf = null, last = 0, lab = null, lastBuzz = 0;
// Sons et vibrations se règlent séparément : sans le son (ou iPhone en silencieux), les vibrations restent.
export const setOn = v => { on = v; };
export const setVib = v => { vib = v; };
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
// Sur iPhone, Safari n'a pas d'API de vibration : seul le basculement d'un interrupteur (input switch) fait vibrer,
// et seulement pendant un vrai appui (Safari l'exige depuis iOS 18). Hors appui (défilement, minuteur), rien ne se passe.
export function buzz(p) {
  if (!vib) return;
  const now = performance.now(); if (now - lastBuzz < 45) return; lastBuzz = now;
  try {
    if (navigator.vibrate) { navigator.vibrate(p); return; }
    if (!IOS) return;
    if (!lab) { lab = document.createElement('label'); lab.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0'; lab.setAttribute('aria-hidden', 'true'); const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; lab.append(i); document.body.append(lab); }
    lab.click();
  } catch { /* sans gravité */ }
}
// Chaque appui sur un bouton donne un petit retour, même sans le son.
addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('button, [role=tab], [role=radio], a, summary, .row, .entry-b')) buzz(8); }, true);
// Cran d'une molette : un petit « toc » de bois, rond et doux (sans grésillement), à peine plus aigu quand on va vite.
export function tick() {
  const now = performance.now(), gap = now - last; if (gap < 16) return; last = now;
  buzz(5);
  if (!ready()) return;
  if (!tickBuf) {
    const r = ctx.sampleRate, n = Math.round(r * .03); tickBuf = ctx.createBuffer(1, n, r); const d = tickBuf.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / r, a = Math.min(1, t / .0015); d[i] = a * (Math.sin(2 * Math.PI * 1250 * t) * Math.exp(-t * 260) * .7 + Math.sin(2 * Math.PI * 620 * t) * Math.exp(-t * 160) * .45 + Math.sin(2 * Math.PI * 2480 * t) * Math.exp(-t * 520) * .12); }
  }
  const s = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  s.buffer = tickBuf; s.playbackRate.value = gap < 60 ? 1.06 : 1; g.gain.value = .16; s.connect(lp).connect(g).connect(ctx.destination); s.start();
}
// Bouchée dans la jauge : un vrai « crac » croustillant, fait d'une salve de petits craquements secs
// (comme une biscotte ou une chips qui cède sous la dent), avec un léger choc de mâchoire. Jamais deux fois le même.
export function crunch(i = 0) {
  if (i === 0) buzz(8);
  if (!ready()) return;
  const r = ctx.sampleRate, len = .17, n = Math.round(r * len), b = ctx.createBuffer(1, n, r), d = b.getChannelData(0);
  // Fond de miettes : un souffle granuleux qui retombe vite.
  for (let j = 0; j < n; j++) { const t = j / r; d[j] = (Math.random() * 2 - 1) * .18 * Math.exp(-t * 28) * (Math.random() < .35 ? 1 : .25); }
  // Craquements : 14 à 22 éclats très courts, serrés au début puis espacés.
  const k = 14 + Math.floor(Math.random() * 9);
  for (let g = 0; g < k; g++) {
    const at = Math.round(r * len * Math.pow(Math.random(), 1.7) * .85), gl = Math.round(r * (.0008 + Math.random() * .0035)), amp = (.45 + Math.random() * .55) * (1 - at / n * .7), sgn = Math.random() < .5 ? -1 : 1;
    for (let j = 0; j < gl && at + j < n; j++) d[at + j] += sgn * amp * (Math.random() * 2 - 1) * Math.exp(-j / gl * 4);
  }
  const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), pk = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = ctx.currentTime;
  hp.type = 'highpass'; hp.frequency.value = 900 + i * 120; pk.type = 'peaking'; pk.frequency.value = 3800 + Math.random() * 1500; pk.gain.value = 6; pk.Q.value = .9; g.gain.value = .55;
  src.buffer = b; src.playbackRate.value = .92 + Math.random() * .16; src.connect(hp).connect(pk).connect(g).connect(ctx.destination); src.start(t0);
  // Choc sourd des dents qui se referment.
  tone('sine', 170, 70, .07, .09);
}
// Validation : deux notes nettes qui montent, comme une case cochée.
export function valid(at = 0) {
  buzz([12, 40, 18]);
  if (!ready()) return;
  tone('sine', 880, 880, .12, .13, at); tone('triangle', 880, 880, .08, .03, at);
  tone('sine', 1320, 1320, .3, .14, at + .09); tone('sine', 2640, 2640, .18, .025, at + .09);
}
// Fenêtre recrachée par un bouton (true) ou aspirée dedans (false) : une bulle qui sort, ou un petit « slurp » qui descend.
export function slurp(out) {
  buzz(out ? 8 : 6);
  if (!ready()) return;
  if (out) { tone('sine', 220, 760, .16, .16); tone('sine', 1150, 1500, .06, .05, .06); return; }
  tone('sine', 900, 240, .2, .14); tone('triangle', 520, 180, .16, .04, .03);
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
const GEM = {
  fer: () => { thud(0, .12, 900); ring(196, [[1, 1], [2.32, .5], [4.25, .25]], .3, .12); },
  bronze: () => { thud(0, .06, 2200); ring(392, BELL, .9, .11); },
  argent: () => ring(880, BELL, 1.1, .1),
  or: () => coin(),
  platine: () => { ring(1568, [[1, 1], [2, .35], [3.01, .12]], 1.6, .08); ring(1576, [[1, .6]], 1.6, .05, .02); },
  diamant: () => [2093, 2637, 3136, 4186, 5274].forEach((f, k) => tone('sine', f, f, .35, .07, k * .045)),
  emeraude: () => [1319, 1760, 2093].forEach((f, k) => ring(f, [[1, 1], [2.4, .25]], .5, .08, k * .07)),
  ruby: () => { tone('sine', 900, 2200, .12, .12); ring(659, [[1, 1], [2.4, .35], [4.1, .12]], 1.3, .1, .06); ring(988, [[1, .7], [2.7, .2]], 1.1, .07, .14); [1319, 1760, 2637].forEach((f, k) => tone('sine', f, f, .5, .04, .28 + k * .07)); },
  lock: () => { thud(0, .05, 3000); tone('square', 1800, 1200, .05, .03, .01); thud(.09, .04, 2400); },
};
export function gem(k) {
  buzz(k === 'lock' ? 8 : [10, 30, 10]);
  if (ready()) GEM[k]?.();
}
// Souffle qui monte, pour la montée en tension avant l'ouverture.
function hiss(at, len, f0, f1, vol) {
  const r = ctx.sampleRate, n = Math.round(r * len), b = ctx.createBuffer(1, n, r), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * .95); g.gain.linearRampToValueAtTime(0, t + len);
  src.buffer = b; src.connect(bp).connect(g).connect(ctx.destination); src.start(t);
}
// Évolution de rang : un souffle de lumière qui monte, des battements qui s'accélèrent, puis l'éclat.
export function evolve() {
  buzz([20, 600, 20, 200, 20, 120, 20, 80, 60, 300, 120]);
  if (!ready()) return;
  hiss(.6, 1.4, 400, 6500, .22); tone('sine', 220, 880, 1.4, .05, .6);
  [.75, 1.1, 1.38, 1.6, 1.78, 1.9].forEach((t, k) => tone('triangle', 330 + k * 70, 300 + k * 70, .12, .07, t));
  thud(2, .55, 6000); thud(2, .6, 260); tone('sine', 90, 45, .5, .22, 2);
  [784, 988, 1175, 1568, 1976].forEach((f, k) => tone('sine', f, f, 1.1, .045, 2.05 + k * .05));
}
// Ouverture façon coffre magique : apparition, coups qui s'accélèrent, montée, éclat et fanfare.
export function chest(p) {
  if (p === 'appear') { buzz(20); if (!ready()) return; thud(0, .35, 160); [784, 988, 1175].forEach((f, k) => tone('sine', f, f, 1, .03, .12 + k * .09)); return; }
  buzz([30, 190, 40, 150, 50, 110, 70, 80, 300]);
  if (!ready()) return;
  [0, .22, .42, .6, .76, .9, 1.01].forEach((t, k) => { thud(t, .09, 500 + k * 380); tone('triangle', 170 + k * 55, 130 + k * 45, .14, .13, t); });
  hiss(.15, 1, 250, 7000, .3); tone('sawtooth', 110, 990, 1.9, .03, .15);
  thud(1.13, .6, 6000); thud(1.13, .7, 300); tone('sine', 80, 40, .6, .25, 1.13);
  [523, 659, 784, 1047, 1319, 1568].forEach((f, k) => { tone('triangle', f, f, 1.4, .055, 1.16 + k * .045); tone('sine', f * 2, f * 2, .7, .02, 1.16 + k * .045); });
  [2093, 2637, 3136, 4186, 3520, 4699].forEach((f, k) => tone('sine', f, f, .45, .025, 1.45 + k * .07));
}
