// Tiny namespaced localStorage wrapper that never throws (private mode, quota, disabled storage).
const NS = 'sl:';
const mem = new Map();

function ls() {
  try { return window.localStorage; } catch { return null; }
}

export const store = {
  get(key, fallback = null) {
    try {
      const s = ls();
      const raw = s ? s.getItem(NS + key) : mem.get(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try { const s = ls(); if (s) s.setItem(NS + key, raw); else mem.set(key, raw); } catch { mem.set(key, raw); }
  },
  remove(key) {
    try { ls()?.removeItem(NS + key); } catch { /* ignore */ }
    mem.delete(key);
  },
  update(key, fn, fallback) {
    const v = fn(store.get(key, fallback));
    store.set(key, v);
    return v;
  },
};
