import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// Usage counts are said on Welcome and have no switch (D-140). A phone that turned them off earlier stays off.
const db = new Map<string, unknown>();
vi.mock('@/lib/local/idb', () => ({ idbGet: async (k: string) => db.get(k), idbPut: async (k: string, v: unknown) => { db.set(k, v); }, idbDel: async (k: string) => { db.delete(k); }, idbDropCopy: () => {},
  idbUpdate: async (k: string, fn: (v: unknown) => unknown) => { const v = fn(db.get(k)); if (v === undefined) db.delete(k); else db.set(k, v); } }));
let calls: [string, { install: string }][], online = true, reply: () => Response, store: Map<string, string>, nav: Record<string, unknown>;
const load = async () => { vi.resetModules(); vi.stubGlobal('navigator', nav); const m = await import('@/lib/telemetry'); await vi.advanceTimersByTimeAsync(10); return m; };
const wait = () => vi.advanceTimersByTimeAsync(6000);
beforeEach(() => {
  vi.useFakeTimers(); db.clear(); calls = []; online = true; reply = () => new Response('{}', { status: 200 }); store = new Map(); nav = {}; vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  vi.stubGlobal('window', { addEventListener: () => {} });
  vi.stubGlobal('fetch', async (_: string, o: { method: string; body: string }) => { if (!online) throw new Error('offline'); calls.push([o.method, JSON.parse(o.body)]); return o.method === 'DELETE' ? reply() : new Response('{}', { status: 200 }); });
});

describe('usage counts without a switch', () => {
  it('nothing is sent until the notice has been shown', async () => {
    const t = await load(); t.send('cas_add_opened'); await wait(); expect(calls).toHaveLength(0); expect(await t.usageInstall()).toBeNull();
    t.noticeShown(); await wait(); expect(calls.map((c) => c[0])).toEqual(['POST']);
  });
  it.each([['this browser', () => store.set('munim_usage_off', '1')], ['the phone’s own store', () => db.set('munim_usage_off', true)]])('a phone that turned counts off earlier stays off (%s)', async (_, off) => {
    off(); const t = await load(); t.noticeShown(); t.send('cas_add_opened'); await wait();
    expect(calls).toHaveLength(0); expect(await t.usageInstall()).toBeNull();
  });
  it('a deletion asked for earlier is still finished', async () => { db.set('events_forget', 'old-id'); await load(); expect(calls).toEqual([['DELETE', { install: 'old-id' }]]); });
  it.each([{ doNotTrack: '1' }, { globalPrivacyControl: true }])('a browser that asks not to be tracked sends nothing: %o', async (n) => {
    nav = n; const t = await load(); t.noticeShown(); t.send('cas_add_opened'); await wait(); expect(calls).toHaveLength(0);
  });
  it('Welcome keeps the notice and offers no switch, in both languages', () => {
    const w = readFileSync('ui/Welcome.tsx', 'utf8');
    expect(w).toContain('Munim sends counts of which screens'); expect(w).toContain('मुनीम यह गिनती भेजता है');
    expect(w).not.toMatch(/Turn off usage|usageOffBtn|setUsage\(/);
  });
});

describe('"Delete what this phone sent" (D-145)', () => {
  const sentOnce = async () => { const t = await load(); t.noticeShown(); t.send('cas_add_opened'); await wait(); return { t, id: calls[0][1].install }; };
  it('deletes under the id this phone used, then counting carries on under a new one', async () => {
    const { t, id } = await sentOnce(); expect(await t.deleteSent()).toBe('deleted'); expect(calls[1]).toEqual(['DELETE', { install: id }]);
    t.send('cas_add_opened'); await wait(); expect(calls[2][0]).toBe('POST'); expect(calls[2][1].install).not.toBe(id);
  });
  it('drops what was still waiting to be sent', async () => {
    const { t } = await sentOnce(); t.send('cas_add_opened'); await vi.advanceTimersByTimeAsync(10); await t.deleteSent(); await wait(); expect(calls.map((c) => c[0])).toEqual(['POST', 'DELETE']);
  });
  it('offline: says so and deletes on the next visit, even after two tries under two ids', async () => {
    const { t, id } = await sentOnce(); online = false; expect(await t.deleteSent()).toBe('later'); online = true;
    t.send('cas_add_opened'); await wait(); const second = calls[1][1].install; online = false; expect(await t.deleteSent()).toBe('later'); online = true;
    calls = []; await load(); expect(calls).toEqual([['DELETE', { install: id }], ['DELETE', { install: second }]]);
    calls = []; await load(); expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(5 * 60_000); await load(); expect(calls.map((c) => c[1].install)).toEqual([id, second]); // the second pass, for stragglers
    calls = []; await vi.advanceTimersByTimeAsync(5 * 60_000); await load(); expect(calls).toEqual([]); expect(db.has('events_forget')).toBe(false);
  });
  it('waits for a batch already on its way', async () => {
    const t = await load(); t.noticeShown(); const order: string[] = [];
    vi.stubGlobal('fetch', async (_: string, o: { method: string }) => { order.push(`${o.method} start`); await new Promise((r) => setTimeout(r, 500)); order.push(`${o.method} end`); return new Response('{}', { status: 200 }); });
    t.send('cas_add_opened'); await vi.advanceTimersByTimeAsync(4100); const d = t.deleteSent(); await vi.advanceTimersByTimeAsync(2000);
    expect(await d).toBe('deleted'); expect(order).toEqual(['POST start', 'POST end', 'DELETE start', 'DELETE end']);
  });
  it('nothing sent yet: nothing to delete', async () => { const t = await load(); expect(await t.deleteSent()).toBe('none'); expect(calls).toHaveLength(0); });
  it.each([['no store configured', 204], ['busy', 429], ['the database is down', 503]])('%s: never says "Deleted.", and keeps the id', async (_, status) => {
    const { t, id } = await sentOnce(); reply = () => new Response(null, { status, headers: status === 204 ? { 'x-munim-store': 'none' } : {} });
    expect(await t.deleteSent()).toBe('later'); expect(db.get('events_forget')).toEqual([id]); expect(db.has('install_id')).toBe(false);
  });
  it('a slow retry from an earlier visit can’t erase a newer deletion', async () => {
    db.set('events_forget', 'old-id'); let free = () => {}; const held = new Promise<void>((r) => { free = r; });
    vi.stubGlobal('fetch', async (_: string, o: { method: string; body: string }) => { const { install } = JSON.parse(o.body); if (o.method === 'POST') return new Response('{}', { status: 200 }); if (install === 'old-id') { await held; return new Response('{}', { status: 200 }); } return new Response('{}', { status: 429 }); });
    const t = await load(); t.noticeShown(); t.send('cas_add_opened'); await wait(); const id = db.get('install_id'); const d = t.deleteSent(); await vi.advanceTimersByTimeAsync(10); free(); await vi.advanceTimersByTimeAsync(10);
    expect(await d).toBe('later'); expect(db.get('events_forget')).toContain(id);
  });
  it('the id is in the list before it leaves its own place', async () => {
    const { t, id } = await sentOnce(); const del = db.delete.bind(db); let seen: unknown;
    db.delete = (k: string) => { if (k === 'install_id') seen = db.get('events_forget'); return del(k); };
    try { await t.deleteSent(); } finally { db.delete = del; } expect(seen).toEqual([id]);
  });
  it('one batch at a time; a stuck one means "later", never "Deleted."', async () => {
    const order: string[] = []; vi.stubGlobal('fetch', async (_: string, o: { method: string }) => { order.push(o.method); if (o.method === 'POST') await new Promise(() => {}); return new Response('{}', { status: 200 }); });
    const t = await load(); t.noticeShown(); t.send('cas_add_opened'); await wait(); t.send('cas_add_opened'); await wait(); expect(order).toEqual(['POST']);
    const d = t.deleteSent(); await vi.advanceTimersByTimeAsync(5100); expect(await d).toBe('later'); expect(order).toEqual(['POST']); await load(); expect(order).toEqual(['POST', 'DELETE']);
  });
  it('tells other open tabs, and drops its own queue when another tab deletes', async () => {
    const made: { onmessage?: () => void; sent: unknown[]; postMessage: (m: unknown) => void }[] = [];
    vi.stubGlobal('BroadcastChannel', class { sent: unknown[] = []; onmessage?: () => void; constructor() { made.push(this as never); } postMessage(m: unknown) { this.sent.push(m); } });
    const { t } = await sentOnce(); await t.deleteSent(); expect(made[0].sent).toEqual(['deleted']);
    calls = []; t.send('cas_add_opened'); await vi.advanceTimersByTimeAsync(10); made[0].onmessage!(); await wait(); expect(calls).toEqual([]);
  });
});
