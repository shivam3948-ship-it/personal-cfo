// Where events and sample-data traces go on the server (D-057). Supabase when SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are set (server-only key, inserts through PostgREST); otherwise nothing is stored and the
// app works exactly the same. Tables: supabase/migrations/20261026_events.sql.
import type { TelemetryEvent } from './telemetryCore';

const url = () => process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
export const storeConfigured = () => !!(url() && key());
/** The legacy service_role key is a JWT and also goes in Authorization; the newer sb_secret_ keys go in apikey only. */
const auth = (): Record<string, string> => ({ apikey: key()!, ...(key()!.startsWith('eyJ') ? { Authorization: `Bearer ${key()}` } : {}) });

async function insert(table: string, rows: unknown[]): Promise<boolean> {
  if (!storeConfigured() || !rows.length) return false;
  try {
    const r = await fetch(`${url()}/rest/v1/${table}`, {
      method: 'POST',
      headers: { ...auth(), 'content-type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!r.ok) console.error('[events] store refused', table, r.status); // status only: never the rows
    return r.ok;
  } catch { console.error('[events] store unreachable', table); return false; }
}

const old = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
let purged = 0;
/** The promised retention, even if the nightly database job (pg_cron) isn't running: events 180 days, sample questions 90. At most
 *  every 12 hours per server instance, when events arrive; the daily check sends one, so it runs every day. */
export async function purgeOld(now = Date.now()): Promise<void> {
  if (!storeConfigured() || now - purged < 12 * 3_600_000) return;
  purged = now;
  await Promise.all(([['events', 180], ['sample_traces', 90]] as const).map(async ([table, days]) => {
    const r = await fetch(`${url()}/rest/v1/${table}?at=lt.${old(days)}`, { method: 'DELETE', headers: { ...auth(), Prefer: 'return=minimal' } }).catch(() => null);
    if (!r?.ok) { purged = 0; console.error('[events] retention refused', table, r?.status ?? 'unreachable'); } // tried again with the next events
  }));
}

export function storeEvents(install: string, events: TelemetryEvent[]) {
  return insert('events', events.map((e) => ({ install, name: e.name, props: e.props, at: new Date(e.at).toISOString() })));
}

/** Sample family only: the redacted question and answer, and each tool call with its input, for debugging the agent. */
export interface SampleTrace { id: string; install: string; question: string; answer: string; engine: string; model: string; prompt: string; lang: string; ms: number; grounded: boolean; unverified: number; calls: { tool: string; input: string; ms: number }[] }
export function storeSampleTrace(t: SampleTrace) { return insert('sample_traces', [t]); }

/** Deletes everything one phone sent, events and saved sample questions ("Delete what this phone sent" on the You page, D-145). */
export async function deleteInstall(install: string): Promise<boolean> {
  if (!storeConfigured()) return false;
  const del = async (table: string) => {
    try {
      const r = await fetch(`${url()}/rest/v1/${table}?install=eq.${encodeURIComponent(install)}`, { method: 'DELETE', headers: { ...auth(), Prefer: 'return=minimal' } });
      if (!r.ok) console.error('[events] delete refused', table, r.status);
      return r.ok;
    } catch { console.error('[events] store unreachable', table); return false; }
  };
  const [a, b] = await Promise.all([del('events'), del('sample_traces')]);
  return a && b;
}

// ---- the owner's turn log (D-089): owner browsers only, checked by the route; table owner_turns ----
/** One row per answer: the whole cleaned record, and its flags for filtering. Sent again as the turn completes (spoken,
 *  voted), so it is an upsert on the answer's id. */
export async function upsertTurn(rec: unknown & { id: string }, flags: string[]): Promise<boolean> {
  if (!storeConfigured()) return false;
  try {
    const r = await fetch(`${url()}/rest/v1/owner_turns?on_conflict=id`, {
      method: 'POST', headers: { ...auth(), 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ id: rec.id, rec, flags }]),
    });
    if (!r.ok) console.error('[turns] store refused', r.status); // status only: never the turn
    return r.ok;
  } catch { console.error('[turns] store unreachable'); return false; }
}
/** Newest first. null when the store can't be read (not set up, or the table hasn't been created yet). */
export async function listTurns(limit = 300): Promise<{ rec: unknown; flags: string[] }[] | null> {
  if (!storeConfigured()) return null;
  try {
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString(); // older rows are deleted below even without pg_cron
    void fetch(`${url()}/rest/v1/owner_turns?at=lt.${since}`, { method: 'DELETE', headers: { ...auth(), Prefer: 'return=minimal' } }).catch(() => {});
    const r = await fetch(`${url()}/rest/v1/owner_turns?select=rec,flags&at=gte.${since}&order=at.desc&limit=${Math.min(1000, Math.max(1, limit))}`, { headers: auth(), cache: 'no-store' });
    if (!r.ok) { console.error('[turns] read refused', r.status); return null; }
    return (await r.json()) as { rec: unknown; flags: string[] }[];
  } catch { return null; }
}
export async function deleteTurns(): Promise<boolean> {
  if (!storeConfigured()) return false;
  try { const r = await fetch(`${url()}/rest/v1/owner_turns?at=gte.1970-01-01`, { method: 'DELETE', headers: { ...auth(), Prefer: 'return=minimal' } }); return r.ok; } catch { return false; }
}

// ---- the owner's dashboard (D-126): the route checks the owner; rows never leave the server ----
export const MAX_ROWS = 60_000;
/** Every usage event still kept (180 days), newest first, page by page. capped = there were more than MAX_ROWS, so older ones
 *  are missing from the totals and the page says so. null when the store can't be read. */
export async function readEvents(max = MAX_ROWS): Promise<{ rows: { at: string; install: string; name: string; props: Record<string, unknown> }[]; capped: boolean } | null> {
  if (!storeConfigured()) return null;
  const rows: { id: number; at: string; install: string; name: string; props: Record<string, unknown> }[] = [];
  try {
    while (rows.length < max) { // by id, not by offset: events that arrive while this reads can't shift a page
      const last = rows.at(-1)?.id;
      const r = await fetch(`${url()}/rest/v1/events?select=id,at,install,name,props&at=gte.${old(180)}&order=id.desc&limit=1000${last ? `&id=lt.${last}` : ''}`, { headers: auth(), cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!r.ok) { console.error('[events] read refused', r.status); return null; }
      const page = (await r.json()) as typeof rows;
      if (!page.length) return { rows, capped: false };
      rows.push(...page);
    }
    return { rows, capped: true };
  } catch { console.error('[events] store unreachable', 'read'); return null; }
}

// ---- the store's health check (D-123) ----
/** Not a phone: a fixed id for the check's own row, so usage totals can leave it out if a delete ever fails. */
export const PROBE_INSTALL = '00000000-0000-4000-8000-000000000000';
/** Writes one event row and deletes it (with any left by an earlier failed delete). null = both worked. */
export async function probeStore(ms: number): Promise<null | 'key_rejected' | 'write_refused' | 'delete_refused' | 'timeout' | 'unreachable'> {
  const signal = AbortSignal.timeout(ms), headers = { ...auth(), 'content-type': 'application/json', Prefer: 'return=minimal' };
  try {
    const w = await fetch(`${url()}/rest/v1/events`, { method: 'POST', headers, signal, body: JSON.stringify([{ install: PROBE_INSTALL, name: 'health_check', props: {} }]) });
    if (!w.ok) return w.status === 401 ? 'key_rejected' : 'write_refused';
    const d = await fetch(`${url()}/rest/v1/events?install=eq.${PROBE_INSTALL}`, { method: 'DELETE', headers, signal });
    return d.ok ? null : 'delete_refused';
  } catch (e) { return (e as Error).name === 'TimeoutError' ? 'timeout' : 'unreachable'; }
}
