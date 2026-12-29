// The public list of what each fund holds (D-184), built monthly from the fund houses' own portfolio files by jobs/fund_holdings.
// Every phone gets the same list and matches its own funds here, on the phone. A fund that can't be matched for certain is
// simply not matched: the X-ray then says "Not checked yet".
import type { Holding } from './cas';
import { shortName } from './engine';

export interface FundBook { v: 1; funds: { name: string; asOf: string; w: Record<string, number> }[]; companies: Record<string, string> }

/** One spelling for a fund's name: "HDFC Flexi Cap Fund - Direct Plan - Growth Option" and "HDFC FLEXI CAP FUND" are the same. */
export function fundKey(name: string): string {
  let s = name.toLowerCase().replace(/\([^)]*\)?/g, ' ').replace(/&/g, ' and ').replace(/\bprudential\b/g, 'pru').replace(/[^a-z0-9]+/g, ' ').trim();
  // plan and option words only at the end: "Dividend Yield Fund" and "Growth Mid Cap Fund" keep theirs
  const tail = / (direct|regular|growth|plan|option|idcw|dividend|payout|reinvestment|cumulative|bonus|demat|non|daily|weekly|monthly|quarterly|yearly|annual|of|and)$/;
  for (let m; (m = tail.exec(s)); ) s = s.slice(0, m.index);
  return s.replace(/\b(fund|scheme|the)\b/g, '').replace(/fund of funds?|fof/g, 'fof').replace(/ /g, '');
}
/** Names a fund had before, as printed: "(formerly X)", "(Erstwhile known as X)", "(Ex: X)". */
const oldNames = (name: string) => [...name.matchAll(/\(\s*(?:formerly|erstwhile|ex\b)(?:\s+known\s+as)?\s*:?\s*([^)]+)\)?/gi)].map((m) => m[1]);

/** The part of the list your funds need: weights by the fund's short name, and the dates of the portfolios used. */
export function fromBook(holdings: Holding[], book: FundBook | null): { weights: Record<string, Record<string, number>>; names: Record<string, string>; dates: string[] } {
  const weights: Record<string, Record<string, number>> = {}, dates = new Set<string>();
  if (!book) return { weights, names: {}, dates: [] };
  type F = FundBook['funds'][number];
  const now = new Map<string, F | null>(), before = new Map<string, F | null>();
  const add = (m: Map<string, F | null>, k: string, f: F) => { if (k) m.set(k, m.has(k) && m.get(k) !== f ? null : f); }; // two funds with one name: neither is certain
  for (const f of book.funds) { add(now, fundKey(f.name), f); oldNames(f.name).forEach((o) => add(before, fundKey(o), f)); }
  for (const h of holdings) {
    const k = fundKey(h.scheme), f = now.has(k) ? now.get(k) : before.get(k);
    if (f) { weights[shortName(h.scheme)] = f.w; dates.add(f.asOf); }
  }
  return { weights, names: book.companies, dates: [...dates].sort() };
}
