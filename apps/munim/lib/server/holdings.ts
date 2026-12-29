// The public list of what each fund holds (server only, D-184): one row in Supabase, filled each month by jobs/fund_holdings.
// It isn't in this repo, which is public. Without the store or the row there is no list, and the X-ray shows its same-kind card.
import type { FundBook } from '@core/portfolio/fundBook';

export async function readFundBook(): Promise<FundBook | null> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const r = await fetch(`${url}/rest/v1/fund_holdings?id=eq.current&select=body`, { headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) }, cache: 'no-store' });
    if (!r.ok) { console.error('[holdings] store refused', r.status); return null; }
    const b = ((await r.json()) as { body?: FundBook }[])[0]?.body;
    return b?.v === 1 && Array.isArray(b.funds) && b.companies ? b : null;
  } catch { console.error('[holdings] store unreachable'); return null; }
}
