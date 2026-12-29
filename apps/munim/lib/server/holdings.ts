// The public list of what each fund holds (server only, D-184): one row in Supabase, filled each month by jobs/fund_holdings (D-185).
// It isn't in this repo, which is public. Without the store or the row there is no list, and the X-ray shows its same-kind card.
import type { FundBook } from '@core/portfolio/fundBook';

const store = () => {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: `${url}/rest/v1/fund_holdings`, headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) } } : null;
};

export async function readFundBook(): Promise<FundBook | null> {
  const s = store();
  if (!s) return null;
  try {
    const r = await fetch(`${s.url}?id=eq.current&select=body`, { headers: s.headers, cache: 'no-store' });
    if (!r.ok) { console.error('[holdings] store refused', r.status); return null; }
    const b = ((await r.json()) as { body?: FundBook }[])[0]?.body;
    return b?.v === 1 && Array.isArray(b.funds) && b.companies ? b : null;
  } catch { console.error('[holdings] store unreachable'); return null; }
}

const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Why a new list must not replace the old one, or null when it may (D-185). The job checks this too; this is the last gate. */
export function bookProblem(b: unknown, old: FundBook | null): string | null {
  if (!plain(b) || b.v !== 1 || !Array.isArray(b.funds) || !plain(b.companies) || !Array.isArray(b.others)) return 'not a fund list';
  const names = b.companies;
  if (!Object.values(names).every((n) => text(n, 200)) || !b.others.every((o) => plain(o) && text(o.name, 300) && typeof o.hedged === 'boolean')) return 'bad names';
  for (const f of b.funds as unknown[]) {
    if (!plain(f) || !text(f.name, 300) || !/^20\d\d-\d\d-\d\d$/.test(String(f.asOf)) || !plain(f.w)) return 'bad fund';
    const w = Object.entries(f.w), sum = w.reduce((a, [, x]) => a + (typeof x === 'number' ? x : NaN), 0);
    // shares can pass 100% for a few days while a fund owes money for purchases; the reader has checked that all its rows add up to 100
    if (!(sum > 0 && sum <= 110) || !w.every(([k, x]) => (x as number) >= 0 && text(names[k], 200))) return `bad weights in ${f.name}`;
  }
  if (b.funds.length < 100 || (old && b.funds.length < 0.8 * old.funds.length)) return `only ${b.funds.length} funds`;
  const newest = (x: { asOf: string }[]) => x.reduce((a, f) => (f.asOf > a ? f.asOf : a), '');
  return old && newest(b.funds as FundBook['funds']) < newest(old.funds) ? 'older than the list we have' : null;
}

export async function saveFundBook(book: FundBook): Promise<boolean> {
  const s = store();
  if (!s) return false;
  const r = await fetch(`${s.url}?on_conflict=id`, { method: 'POST', headers: { ...s.headers, 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ id: 'current', body: book, at: new Date().toISOString() }]), cache: 'no-store' }).catch(() => null);
  if (!r?.ok) console.error('[holdings] save refused', r?.status ?? 'unreachable');
  return !!r?.ok;
}
