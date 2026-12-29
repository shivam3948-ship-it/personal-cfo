// The public list of what each fund holds (D-184), built monthly from the fund houses' own portfolio files by jobs/fund_holdings.
// Every phone gets the same list and matches its own funds here, on the phone. A fund that can't be matched for certain is
// simply not matched: the X-ray then says "Not checked yet".
import { classify, type Holding } from './cas';
import { fundKey, oldNames } from './fundName';

export interface FundBook { v: 1; funds: { name: string; asOf: string; w: Record<string, number> }[]; companies: Record<string, string>;
  /** funds seen in the files but left out: `hedged` ones sell shares forward, so their shares would overstate your money */
  others?: { name: string; hedged: boolean }[] }
/** What a fund holds, and which fund it is (Direct and Regular plans share one id); 'hedged' or null when it isn't in the list. */
export type FundLookup = (h: Holding) => { id: string; w: Record<string, number> } | 'hedged' | null;

export function fromBook(holdings: Holding[], book: FundBook | null): { find: FundLookup; names: Record<string, string>; dates: string[] } {
  if (!book) return { find: () => null, names: {}, dates: [] };
  type F = FundBook['funds'][number] | 'hedged' | null;
  const now = new Map<string, F>(), before = new Map<string, F>();
  const add = (m: Map<string, F>, k: string, f: F) => { if (k) m.set(k, m.has(k) && m.get(k) !== f ? null : f); }; // two funds with one name: neither is certain
  for (const f of book.funds) { add(now, fundKey(f.name), f); oldNames(f.name).forEach((o) => add(before, fundKey(o), f)); }
  // a fund seen but left out keeps its name, so nobody's old name can stand in for it
  for (const o of book.others ?? []) add(now, fundKey(o.name), o.hedged ? 'hedged' : null);
  const match = (h: Holding): F => {
    const k = fundKey(h.scheme); if (now.has(k)) return now.get(k)!;
    const f = before.get(k) ?? null; // by an old name, only when it is still the same kind of fund
    return f && f !== 'hedged' && classify(f.name).category === classify(h.scheme).category ? f : null;
  };
  const find: FundLookup = (h) => { const f = match(h); return f && f !== 'hedged' ? { id: f.name, w: f.w } : f as 'hedged' | null; };
  const dates = new Set<string>(); for (const h of holdings) { const f = match(h); if (f && f !== 'hedged' && h.value > 0) dates.add(f.asOf); }
  return { find, names: book.companies, dates: [...dates].sort() };
}
