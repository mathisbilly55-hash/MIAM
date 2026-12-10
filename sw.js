// MIAM - fonctionnement hors connexion. Changer V à chaque nouvelle version du code.
const V = 'miam-2.4.0';
const SHELL = ['./', './style.css', './manifest.webmanifest', './tests.html', './data/ciqual.json',
  ...['theme', 'app', 'ui', 'db', 'calc', 'state', 'add', 'journal', 'stats', 'foods', 'profile', 'off', 'scan', 'sync', 'account', 'login', 'sfx', 'wheel', 'photo', 'gold', 'rank', 'social', 'tests'].map(f => `./js/${f}.js`)];
const LAZY = ['./logo.png', './apple-touch-icon.png', './icon-192.png', './icon-512.png', './vendor/barcode-detector.js', './vendor/zxing_reader.wasm', './vendor/qrcode.js'];
self.addEventListener('install', e => e.waitUntil((async () => {
  // La nouvelle version remplace l'ancienne toute seule. La page se recharge d'elle-même, hors saisie en cours.
  const c = await caches.open(V);
  await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
  await Promise.allSettled(LAZY.map(u => c.add(new Request(u, { cache: 'reload' }))));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('miam-') && k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
const ICONS = /\/(logo|apple-touch-icon|icon-\d+|icon-maskable)\.png$/;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /^\/(api|\.netlify)\//.test(u.pathname) || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  const page = e.request.mode === 'navigate' && !u.pathname.endsWith('tests.html');
  const key = page ? './' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(key, { ignoreSearch: true });
    // Ce qui manque (cache effacé par le téléphone ou par un autre site du même compte) est repris et gardé.
    const load = () => fetch(page ? './' : e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!hit) return load();
    // Logo et icônes : affichés tout de suite, vérifiés en arrière-plan. On peut donc les remplacer sur GitHub.
    if (ICONS.test(u.pathname)) e.waitUntil(load().catch(() => {}));
    return hit;
  })());
});
