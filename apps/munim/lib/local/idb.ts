'use client';
import { dataChanged } from '../viewCache';
// Tiny IndexedDB key-value store for data that lives on this phone only. Falls back to memory (private mode).
const DB = 'munim', STORE = 'local';
const mem = new Map<string, unknown>();
// usage counts are written on every screen; everything else here can change a figure on one (lib/viewCache.ts)
const wrote = (key: string) => { if (!/^(events_|install_id|munim_usage)/.test(key)) dataChanged(); };
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const q = fn(d.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export async function idbGet<T>(key: string): Promise<T | undefined> { try { const v = await tx('readonly', (s) => s.get(key)); return (v as T | undefined) ?? (mem.get(key) as T | undefined); } catch { return mem.get(key) as T | undefined; } }
export async function idbPut(key: string, value: unknown) { mem.set(key, value); try { await tx('readwrite', (s) => s.put(value, key)); } catch { /* memory only */ } wrote(key); }
/** Reads and rewrites one value in a single transaction, so two open tabs can't undo each other's change. Undefined deletes it. */
export async function idbUpdate<T>(key: string, fn: (v: T | undefined) => T | undefined): Promise<void> {
  try {
    const d = await db();
    await new Promise<void>((res, rej) => {
      const t = d.transaction(STORE, 'readwrite'), s = t.objectStore(STORE), q = s.get(key);
      q.onsuccess = () => { const v = fn(q.result as T | undefined); if (v === undefined) { mem.delete(key); s.delete(key); } else { mem.set(key, v); s.put(v, key); } };
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  } catch { const v = fn(mem.get(key) as T | undefined); if (v === undefined) mem.delete(key); else mem.set(key, v); }
  wrote(key);
}
/** Drops this tab's own copy only, after another tab deleted the stored value. */
export function idbDropCopy(key: string): void { mem.delete(key); }
export async function idbDel(key: string) { mem.delete(key); try { await tx('readwrite', (s) => s.delete(key)); } catch { /* nothing stored */ } wrote(key); }
