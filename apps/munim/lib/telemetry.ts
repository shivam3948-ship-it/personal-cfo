'use client';
// Sends usage events and answer metadata from the phone (D-057). Every event passes propsFor() first: only the props
// lib/eventNames.ts allows for that event, never question or answer text, amounts, names or identifiers. Events queue
// in this browser and go to /api/events in batches. Nothing is sent:
//   · before the notice on Welcome has been shown (events wait here until then),
//   · on a phone that turned usage counts off while Welcome had a switch (removed 23 Dec, D-140), or when the browser sends Global Privacy Control / Do Not Track,
//   · when the server has no store configured (it says so; the last 500 events stay here, for debugging).
import { idbDel, idbDropCopy, idbGet, idbPut, idbUpdate } from './local/idb';
import { propsFor, type Props, type TelemetryEvent, type TelemetryName } from './telemetryCore';

const QUEUE = 'events_queue', INSTALL = 'install_id', OFF = 'munim_usage_off', NOTICE = 'munim_usage_notice', FORGET = 'events_forget', KEEP = 500;
let queue: TelemetryEvent[] | null = null, storeless = false, timer: ReturnType<typeof setTimeout> | null = null;
// the switch and the notice are kept three ways (memory, localStorage, IndexedDB) so private mode can't lose an "off"
const mem: { off?: boolean; notice?: boolean } = {};
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } } };

function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
async function install(): Promise<string> {
  let id = '';
  await idbUpdate<string>(INSTALL, (v) => (id = v ?? uuid())); // in one step, so two open tabs can't make two ids
  return id;
}

/** The browser asks sites not to track (Global Privacy Control or Do Not Track): then no usage counts are sent. */
export function privacySignal(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !!nav.globalPrivacyControl || nav.doNotTrack === '1';
}

/** True when this phone sends nothing: turned off here before D-140, or the browser's privacy signal. */
/** Only the "usage counts off" choice Welcome used to offer (D-140), not the browser's general Do Not Track / Global Privacy Control signal: used for
 *  the owner's own turn log, which needs a deliberate #owner=<key> opt-in on that browser (D-089; 15 Nov: the owner's Chrome
 *  and phone send Do Not Track, so his own log stayed empty). */
export function usageSwitchedOff(): boolean {
  if (typeof window === 'undefined') return true;
  return mem.off ?? ls.get(OFF) === '1';
}
export function usageOff(): boolean {
  if (typeof window === 'undefined' || privacySignal()) return true;
  return mem.off ?? ls.get(OFF) === '1';
}
const noticeSeen = () => mem.notice ?? ls.get(NOTICE) === '1';

/** Welcome calls this when the line saying what is sent is on screen. Until then events only queue on the phone. */
export function noticeShown(): void {
  mem.notice = true; ls.set(NOTICE, '1'); void idbPut(NOTICE, true).catch(() => {});
  if (queue?.length && !timer) timer = setTimeout(() => { void flush(); }, 1000);
}

/** For /api/ask on the sample family: the install id when usage counts are on (so its saved question carries the same
 *  id as the rest), or null, which tells the server to keep nothing. */
export async function usageInstall(): Promise<string | null> {
  if (usageOff() || !noticeSeen()) return null;
  try { return await install(); } catch { return null; }
}

export function send(name: TelemetryName, props: Props = {}): void {
  if (usageOff()) return;
  const ev: TelemetryEvent = { name, props: propsFor(name, props), at: Date.now() };
  void (async () => {
    queue ??= (await idbGet<TelemetryEvent[]>(QUEUE)) ?? [];
    queue.push(ev); if (queue.length > KEEP) queue = queue.slice(-KEEP);
    await idbPut(QUEUE, queue);
    if (!storeless && !timer && noticeSeen()) timer = setTimeout(() => { void flush(); }, 4000);
  })().catch(() => { /* storage unavailable: drop the event */ });
}

let sending: Promise<void> | null = null;
/** One batch at a time: a second call while one is on its way joins it, so nothing is sent twice. */
export function flush(): Promise<void> {
  timer = null;
  return (sending ??= sendBatch().finally(() => { sending = null; }));
}
async function sendBatch(): Promise<void> {
  if (storeless || usageOff() || !noticeSeen() || !queue?.length) return;
  const batch = queue.slice(0, 50);
  try {
    const r = await fetch('/api/events', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ install: await install(), events: batch }), signal: AbortSignal.timeout?.(20_000) });
    if (r.headers.get('x-munim-store') === 'none') { storeless = true; return; } // nothing configured: keep them here
    if (r.ok) { queue = queue.filter((e) => !batch.includes(e)); await idbPut(QUEUE, queue); if (queue.length) timer ??= setTimeout(() => { void flush(); }, 1000); }
  } catch { /* offline: try again with the next event */ }
}

/** "Report this problem" on an upload that failed, for someone whose usage counts are off (D-124). Their tap is the permission, for this
 *  report only: the same fixed words, sent once under an id made for it and never kept, so it can't be tied to this phone. */
export async function reportOnce(reports: Props[]): Promise<boolean> {
  const events = reports.map((p) => ({ name: 'upload_failed' as const, props: propsFor('upload_failed', { ...p, via: 'report' }), at: Date.now() }));
  try {
    const r = await fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ install: uuid(), events }) });
    return r.status === 200;
  } catch { return false; }
}

// Phone ids whose data is to be deleted. A plain id hasn't been deleted yet. { id, again } has been, and is deleted once more on the
// first visit after `again`: a question still being answered, or a batch from another open tab, can land just after the first deletion.
type Forget = string | { id: string; again: number };
const AGAIN = 5 * 60_000, idOf = (f: Forget) => (typeof f === 'string' ? f : f.id);
const list = (v: Forget | Forget[] | undefined): Forget[] => (v ? [v].flat() : []); // before D-145 a single id was kept
const setForget = (id: string, to: Forget | null) => idbUpdate<Forget | Forget[]>(FORGET, (v) => {
  const next = [...list(v).filter((f) => idOf(f) !== id), ...(to ? [to] : [])]; return next.length ? next : undefined;
});
/** Deletes what is due, and keeps every id the server didn't confirm (offline, busy, no store) for the next visit. True when none failed. */
async function forgetDue(): Promise<boolean> {
  let ok = true;
  for (const f of list(await idbGet<Forget | Forget[]>(FORGET))) {
    if (typeof f !== 'string' && f.again > Date.now()) continue;
    const id = idOf(f);
    try {
      const r = await fetch('/api/events', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ install: id }), signal: AbortSignal.timeout?.(8000) });
      if (r.status === 400) await setForget(id, null); // not an id the server can use
      else if (r.status === 200) await setForget(id, typeof f === 'string' ? { id, again: Date.now() + AGAIN } : null);
      else ok = false; // 204 means no store is configured: nothing was deleted
    } catch { ok = false; }
  }
  return ok;
}

const tabs = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('munim_events') : null;
if (tabs) tabs.onmessage = () => { queue = []; idbDropCopy(QUEUE); idbDropCopy(INSTALL); }; // another tab deleted: stop using the old id here

/** "Delete what this phone sent" on the You page (D-145): its counts and saved sample questions so far, sent or still waiting here.
 *  Counting carries on, under a new random id. 'later': the server didn't confirm it, so it is tried again on the next visit. */
export async function deleteSent(): Promise<'deleted' | 'later' | 'none'> {
  // a batch already on its way would land after the deletion; if it is still stuck after 5 seconds, delete on the next visit instead
  const clear = sending ? await Promise.race([sending.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 5000))]) : true;
  if (timer) { clearTimeout(timer); timer = null; }
  queue = []; await idbDel(QUEUE);
  const id = await idbGet<string>(INSTALL);
  if (id) { await setForget(id, id); await idbDel(INSTALL); } // kept in the list first, so closing the page here can't lose it
  tabs?.postMessage('deleted');
  if (!list(await idbGet<Forget | Forget[]>(FORGET)).some((f) => typeof f === 'string')) return 'none';
  return clear && (await forgetDue()) ? 'deleted' : 'later';
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flush(); });
  void (async () => {
    const [off, notice] = await Promise.all([idbGet<boolean>(OFF), idbGet<boolean>(NOTICE)]);
    if (off !== undefined && mem.off === undefined) mem.off = off;
    if (notice && mem.notice === undefined) mem.notice = true;
    await forgetDue();
  })().catch(() => {});
}
