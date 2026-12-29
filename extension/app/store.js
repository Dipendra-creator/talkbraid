// Everything is kept in this browser: meetings and speech models in IndexedDB, settings in the extension's storage.
const db = () => db.p ||= new Promise((ok, no) => {
  const r = indexedDB.open('talkbraid', 1); r.onupgradeneeded = () => { r.result.createObjectStore('meetings', { keyPath: 'id' }); r.result.createObjectStore('files'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { db.p = null; no(r.error); };
});
const run = async (name, mode, f) => { const t = (await db()).transaction(name, mode), q = f(t.objectStore(name)); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onabort = t.onerror = () => no(t.error); }); };

export const kept = name => run('files', 'readonly', s => s.get(name));
export const keep = (name, buf) => run('files', 'readwrite', s => s.put(buf, name));
export const meetings = () => run('meetings', 'readonly', s => s.getAll()).then(l => l.sort((a, b) => b.startedAt - a.startedAt));
export const meeting = id => run('meetings', 'readonly', s => s.get(id));
export const save = m => run('meetings', 'readwrite', s => s.put(m));
export const remove = id => run('meetings', 'readwrite', s => s.delete(id));

export const DEFAULTS = { lang: '', how: 'tab', me: 'You', ai: 'chrome', base: '', key: '', model: '', notion: '', page: '', pageName: '', auto: false, told: false };
export const settings = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings });
export const change = async part => { const s = { ...await settings(), ...part }; await chrome.storage.local.set({ settings: s }); return s; };
