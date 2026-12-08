// MIAM - appareil photo : codes-barres des produits et QR code entre appareils.
// Tout est lu sur le téléphone. Aucune image n'est envoyée.
import { h, sheet, iconBtn, text, icon, buzz, framed } from './ui.js';
import { eanOk } from './calc.js';
const EAN = ['ean_13', 'ean_8', 'upc_a', 'upc_e'], cache = {};
const script = src => new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => ko(new Error('script')); document.head.append(sc); });
async function getDetector(formats) {
  const key = formats.join();
  if (cache[key]) return cache[key];
  if ('BarcodeDetector' in window) {
    try { const l = await BarcodeDetector.getSupportedFormats(); if (formats.every(f => l.includes(f))) return cache[key] = new BarcodeDetector({ formats }); } catch { /* repli ci-dessous, c'est le cas de l'iPhone */ }
  }
  if (!window.BarcodeDetectionAPI) await script('./vendor/barcode-detector.js');
  const A = window.BarcodeDetectionAPI, wasm = new URL('./vendor/zxing_reader.wasm', document.baseURI).href;
  A.prepareZXingModule({ overrides: { locateFile: (p, pre) => p.endsWith('.wasm') ? wasm : pre + p } });
  return cache[key] = new A.BarcodeDetector({ formats });
}
const readEan = list => list.map(b => String(b.rawValue || '').replace(/\D/g, '')).find(eanOk);
let count = 0;
const readQr = list => list.map(b => String(b.rawValue || '')).find(v => v.startsWith('MIAM1:'));

export function openScanner(onCode, { qr = false } = {}) {
  const formats = qr ? ['qr_code'] : EAN, read = qr ? readQr : readEan;
  let stream = null, alive = true, done = false, shut = false;
  const video = h('video', { class: 'cam', playsinline: true, autoplay: true }); video.muted = true;
  const msg = h('p', { class: 'cam-msg', role: 'status' }, 'Ouverture de l\'appareil photo...');
  const frame = h('div', { class: 'cam-box' }, video, h('div', { class: 'cam-frame' + (qr ? ' sq' : ''), 'aria-hidden': 'true' }), msg);
  const manual = qr ? null : text('', { inputmode: 'numeric', placeholder: 'Numéro du code-barres', 'aria-label': 'Numéro du code-barres', maxlength: 14 });
  const err = h('p', { class: 'err', role: 'alert' });
  const id = 'photo-' + (++count);
  const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr', id, 'aria-label': 'Photo du code' });
  const stop = () => { alive = false; stream?.getTracks().forEach(t => t.stop()); stream = null; };
  const away = () => { if (document.hidden && stream && !done) sh.close(); };
  // Le numéro lu s'inscrit tout seul dans le champ, puis la recherche part.
  const found = code => {
    if (done) return; done = true; buzz(40); err.textContent = '';
    if (manual) manual.value = code;
    msg.textContent = qr ? 'Code lu' : `Code lu : ${code}`; video.pause(); frame.classList.add('hit');
    setTimeout(() => { if (shut) return; stop(); sh.close(); onCode(code); }, 450);
  };
  const sh = sheet({ title: qr ? 'Scanner le QR code' : 'Scanner un code-barres', full: true, onClose: () => { shut = true; document.removeEventListener('visibilitychange', away); stop(); }, body: [frame, err, h('label', { class: 'btn', for: id }, icon('scan', 20), 'Prendre une photo du code'), photo,
    qr ? null : h('form', { class: 'inline', onSubmit: e => { e.preventDefault(); const c = manual.value.replace(/\D/g, ''); if (eanOk(c)) found(c); else err.textContent = 'Ce numéro ne correspond pas à un code-barres. Vérifie les chiffres.'; } }, manual, h('button', { class: 'btn primary', type: 'submit' }, 'Valider'))] });
  // Appel, verrouillage : la caméra est coupée plutôt que de rester figée.
  document.addEventListener('visibilitychange', away);
  photo.addEventListener('change', async () => {
    const f = photo.files[0]; if (!f) return;
    err.textContent = 'Lecture de la photo...';
    try {
      const d = await getDetector(formats), bmp = await createImageBitmap(f), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      let code = null;
      // Une photo d'iPhone fait 12 millions de points : on essaie plusieurs tailles, puis le centre seul.
      for (const [max, crop] of [[1600, 1], [1600, .5], [2600, 1], [900, 1]]) {
        const w = bmp.width * crop, hh = bmp.height * crop, k = Math.min(1, max / Math.max(w, hh));
        c.width = Math.round(w * k); c.height = Math.round(hh * k);
        x.drawImage(bmp, (bmp.width - w) / 2, (bmp.height - hh) / 2, w, hh, 0, 0, c.width, c.height);
        code = read(await d.detect(c));
        if (code) break;
      }
      if (code) found(code); else err.textContent = 'Aucun code trouvé sur la photo. Reprends-la bien nette, à 20 cm, ou tape le numéro.';
    } catch (e) { console.warn(e); err.textContent = 'Photo illisible. Tape le numéro du code-barres.'; }
    photo.value = '';
  });
  const noCam = t => { frame.classList.add('off'); video.remove(); msg.textContent = t; };
  if (framed || !navigator.mediaDevices?.getUserMedia) {
    noCam(framed ? 'Dans l\'aperçu, prends le code en photo. Une fois MIAM installée, la caméra le lit en direct.' : 'Caméra en direct indisponible ici. Prends le code en photo.');
    photo.click(); // ouvre tout de suite l'appareil photo du téléphone
    return;
  }
  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (!alive) return stop();
      video.srcObject = stream; await video.play();
      const track = stream.getVideoTracks()[0], cap = track.getCapabilities?.() || {};
      if (cap.zoom && cap.zoom.max >= 2 && !qr) track.applyConstraints({ advanced: [{ zoom: Math.max(cap.zoom.min, Math.min(1.6, cap.zoom.max)) }] }).catch(() => {});
      if (cap.torch) { let on = false; frame.append(iconBtn('torch', 'Lampe', () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }, 'torch')); }
      msg.textContent = 'Préparation du lecteur...';
      const d = await getDetector(formats);
      msg.textContent = qr ? 'Vise le QR code' : 'Vise le code-barres, à 15 ou 20 cm';
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      for (let n = 0; alive && !done; n++) {
        const W = video.videoWidth, H = video.videoHeight;
        if (video.readyState >= 2 && W) {
          const part = n % 3 === 2 ? 1 : .7, w = W * part, hh = H * part, k = Math.min(1, 1280 / Math.max(w, hh));
          c.width = Math.round(w * k); c.height = Math.round(hh * k);
          x.drawImage(video, (W - w) / 2, (H - hh) / 2, w, hh, 0, 0, c.width, c.height);
          try { const code = read(await d.detect(c)); if (code && alive) return found(code); } catch (e) { if (n > 20) throw e; }
        }
        await new Promise(r => setTimeout(r, 90));
      }
    } catch (e) {
      stop(); if (done) return;
      noCam(e.name === 'NotAllowedError' ? 'L\'appareil photo est refusé. Sur iPhone : Réglages, Apps, Safari, Appareil photo, Autoriser. Sinon, prends le code en photo.' : 'L\'appareil photo ne répond pas. Prends le code en photo ou tape son numéro.');
    }
  })();
}
