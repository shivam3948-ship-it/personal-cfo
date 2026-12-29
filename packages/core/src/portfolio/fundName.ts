// A fund's name, as people see it and as a key. No imports, so the engine, the X-ray and the public fund list share one rule.

/** The name people see: no plan or option, and no old name ("(formerly …)", which CAS files print; same rule as fundName in cas.ts). */
export const shortName = (scheme: string) => scheme.replace(/\s*\(\s*formerly[^)]*\)/gi, '').replace(/\s*-\s*(Direct|Regular)\b.*$/i, '').replace(/\s*\((G|Growth)\)\s*$/i, '').trim();

const PLAN = 'direct|regular|growth|plan|option|idcw|dividend|payout|reinvestment|cumulative|bonus|demat|non|daily|weekly|monthly|quarterly|yearly|annual|of|and';
const TAIL = new RegExp(` (${PLAN})$`);
/** One spelling for a fund: "HDFC Flexi Cap Fund - Direct Plan - Growth Option" and "HDFC FLEXI CAP FUND" are the same. The job that
 *  builds the public list has the same rule (fund_key in jobs/fund_holdings/reader.py); tests/fixtures/fund-keys.json checks both. */
export function fundKey(name: string): string {
  let s = name.toLowerCase().replace(/\(([^)]*)\)?/g, (_, t: string) => (/\bplan\b/.test(t) && !/^\s*(formerly|erstwhile|ex\b)/.test(t) ? ` ${t} ` : ' ')) // "(Equity Plan)" tells two funds apart; other brackets don't
    .replace(/&/g, ' and ').replace(/\bprudential\b/g, 'pru').replace(/[^a-z0-9]+/g, ' ').trim();
  // plan and option words only at the end: "Dividend Yield Fund" and "Growth Mid Cap Fund" keep theirs
  for (let m; (m = TAIL.exec(s)); ) s = s.slice(0, m.index);
  // and "- Direct Plan - Hybrid": the plan goes, the word after it stays
  s = s.replace(/ (direct|regular)( plan)?(?= )/g, '');
  return s.replace(/\bfund of funds?\b/g, 'fof').replace(/\b(fund|scheme|the)\b/g, '').replace(/ /g, '');
}
/** The short name with any plan words shortName leaves behind ("Fund - Growth", "Fund-Growth-(Direct Plan)") taken off too. */
export function fundLabel(scheme: string): string {
  let s = shortName(scheme);
  const end = new RegExp(`[\\s\\-(]+(${PLAN})\\)?\\s*$`, 'i');
  if (/\bfund\b.*[\s\-(](direct|regular|growth|idcw|dividend|option|plan)\b/i.test(s) && !/\(\s*(?!direct|regular)\w+ plan\s*\)\s*$/i.test(s)) for (let m; (m = end.exec(s)); ) s = s.slice(0, m.index);
  return s.replace(/ Fund$/i, '').trim();
}
/** Names a fund had before, as printed: "(formerly X)", "(Erstwhile known as X)", "(Ex: X)". */
export const oldNames = (name: string) => [...name.matchAll(/\(\s*(?:formerly|erstwhile|ex\b)(?:\s+known\s+as)?\s*:?\s*([^)]+)\)?/gi)].map((m) => m[1].trim());
