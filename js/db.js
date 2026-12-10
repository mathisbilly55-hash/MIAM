// MIAM - données locales (IndexedDB). Tout est gardé en mémoire et recopié sur l'appareil à chaque changement.
export const SYNCED = ['profile', 'targets', 'foods', 'entries', 'recipes', 'templates', 'days', 'water', 'containers', 'weights', 'fasts', 'sleep', 'photos'];
const STORES = [...SYNCED, 'settings'];
export const SCHEMA = 3;
const mem = Object.fromEntries(STORES.map(s => [s, new Map()]));
let idb = null;
const listeners = new Set();
export const status = { durable: false, error: null };

export const uuid = () => crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
export const onChange = fn => { listeners.add(fn); };
// Appelé juste avant chaque écriture locale (pas lors d'une fusion venue d'un autre appareil).
const guards = new Set();
export const beforeWrite = fn => { guards.add(fn); };
const guard = (store, rec, old) => { for (const g of guards) try { g(store, rec, old); } catch (e) { console.error(e); } };
const ver = Object.fromEntries(STORES.map(s => [s, 0])), live = {};
export const version = store => ver[store];
const touch = store => { ver[store]++; live[store] = null; };
const emit = (store, rec) => { for (const fn of listeners) fn(store, rec); };

export async function open() {
  try {
    idb = await new Promise((ok, ko) => {
      const r = indexedDB.open('miam', SCHEMA);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
      r.onblocked = () => ko(new Error('bloqué'));
    });
    idb.onversionchange = () => idb.close();
    await new Promise((ok, ko) => {
      const t = idb.transaction(STORES);
      for (const s of STORES) t.objectStore(s).getAll().onsuccess = e => { for (const r of e.target.result) mem[s].set(r.id, r); };
      t.oncomplete = ok; t.onerror = () => ko(t.error);
    });
    status.durable = true;
    STORES.forEach(touch);
  } catch (e) { idb = null; status.error = e; }
}
function write(store, ...recs) {
  touch(store);
  if (!idb || !recs.length) return;
  try {
    const t = idb.transaction(store, 'readwrite');
    const os = t.objectStore(store); for (const r of recs) os.put(r);
    t.onerror = t.onabort = () => { status.error = t.error; emit('write-error', null); };
  } catch (e) { status.error = e; emit('write-error', null); }
}
// Liste gardée en mémoire jusqu'au prochain changement ; on en donne une copie, libre d'être triée.
export const all = store => [...(live[store] ||= [...mem[store].values()].filter(r => !r.deletedAt))];
export const raw = store => [...mem[store].values()];
export const get = (store, id) => { const r = mem[store].get(id); return r && !r.deletedAt ? r : null; };
// Horodatage toujours plus récent que la version précédente, même si l'horloge recule.
function stamp(prev) {
  let t = new Date().toISOString();
  if (prev && prev >= t) t = new Date(new Date(prev).getTime() + 1).toISOString();
  return t;
}
export function put(store, rec) {
  const old = rec.id ? mem[store].get(rec.id) : null;
  guard(store, rec, old);
  const t = stamp(old?.updatedAt);
  const r = { ...rec, id: rec.id || uuid(), createdAt: rec.createdAt || old?.createdAt || t, updatedAt: t };
  delete r.deletedAt;
  mem[store].set(r.id, r); write(store, r); emit(store, r);
  return r;
}
export function del(store, id) {
  const old = mem[store].get(id); if (!old) return;
  guard(store, null, old);
  const t = stamp(old.updatedAt), r = { ...old, deletedAt: t, updatedAt: t };
  mem[store].set(id, r); write(store, r); emit(store, r);
}
const okRec = r => r && typeof r === 'object' && !Array.isArray(r) && typeof r.id === 'string' && r.id.length < 120 &&
  typeof r.updatedAt === 'string' && !Number.isNaN(Date.parse(r.updatedAt));
// Fusion : pour chaque ligne, la plus récente gagne (suppressions comprises).
export function merge(store, list) {
  const fresh = [];
  if (!SYNCED.includes(store) || !Array.isArray(list)) return 0;
  for (const r of list) {
    if (!okRec(r)) continue;
    const mine = mem[store].get(r.id);
    if (!mine || r.updatedAt > mine.updatedAt) { mem[store].set(r.id, r); fresh.push(r); }
  }
  if (fresh.length) { write(store, ...fresh); emit('merged', null); }
  return fresh.length;
}
export function purge(days = 180) {
  const lim = new Date(Date.now() - days * 864e5).toISOString();
  for (const s of SYNCED) for (const r of raw(s)) if (r.deletedAt && r.deletedAt < lim) {
    mem[s].delete(r.id); touch(s);
    if (idb) idb.transaction(s, 'readwrite').objectStore(s).delete(r.id);
  }
}
export const settings = () => mem.settings.get('app') || { id: 'app' };
export function saveSettings(patch, quiet) {
  const r = { ...settings(), ...patch, id: 'app' };
  mem.settings.set('app', r); write('settings', r); emit(quiet ? 'quiet' : 'settings', r);
  return r;
}
// Réglage à part : l'état de synchronisation, réécrit souvent, ne ralentit pas les autres réglages.
export const syncInfo = () => mem.settings.get('sync') || { id: 'sync', seen: {} };
export function saveSyncInfo(r) { const x = { ...r, id: 'sync' }; mem.settings.set('sync', x); write('settings', x); }
export async function wipe(keepSettings = false) {
  const list = keepSettings ? SYNCED : STORES;
  for (const s of list) { mem[s].clear(); touch(s); }
  if (idb) await new Promise((ok, ko) => {
    const t = idb.transaction(list, 'readwrite');
    for (const s of list) t.objectStore(s).clear();
    t.oncomplete = ok; t.onerror = () => ko(t.error);
  });
}
export function exportAll() {
  return { app: 'MIAM', schema: SCHEMA, exportedAt: new Date().toISOString(), stores: Object.fromEntries(SYNCED.map(s => [s, raw(s)])) };
}
export function checkBackup(o) {
  if (!o || o.app !== 'MIAM' || typeof o.stores !== 'object' || !o.stores) throw new Error("Ce fichier n'est pas une sauvegarde MIAM.");
  if (o.schema > SCHEMA) throw new Error('Cette sauvegarde vient d\'une version plus récente de MIAM. Mets d\'abord l\'application à jour.');
  const c = {};
  for (const s of SYNCED) c[s] = Array.isArray(o.stores[s]) ? o.stores[s].filter(r => okRec(r) && !r.deletedAt).length : 0;
  return c;
}
