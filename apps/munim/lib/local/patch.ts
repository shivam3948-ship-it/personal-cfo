'use client';
import { loadCas } from './cas';
import { pfFrom, xrayFrom, xrsFrom, gateXR } from '@/lib/views/portfolioBlocks';
import { DISCLAIMER, type AdviceMode } from '@/lib/advice';
import { buildCredit } from '@/lib/views/credit';

/** Your own data is never 'demo' (AGENTS 1a): guided, or private when the owner switched advice on for this browser (D-066).
 *  Before 7 Nov the X-ray on your CAS kept the sample's mode and its footer said 'Test build on sample data'. */
const ownMode = (v: View) => { const m: AdviceMode = v.MODE === 'private' ? 'private' : 'guided'; return { MODE: m, DISC: DISCLAIMER[m].en }; };
import { myDataset, loadStatements } from './statements';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import { buildTransactions, buildCategory } from '@/lib/views/spends';
import { buildToday } from '@/lib/views/today';
import { buildTodayMine, dateLineHi, dmTextHi, fixHi } from '@/lib/views/todayMine';
import { getProfile } from './profile';
import { emptyDataset } from '@core/types';
import { ownGrowth, vsBenchmarks } from '@core/portfolio/engine';
import { fromBook, type FundBook } from '@core/portfolio/fundBook';
import { latestBankBalance, leaks } from '@core/finance/picture';
import { essentialsByMonth, monthlyIncome } from '@core/finance/essentials';
import { moneyPathPaise } from '@/lib/views/moneyPath';
// Fold your on-phone CAS into the Invest and X-ray view models, in the browser, with the same code the server uses for the
// sample family. Overlap uses the public list of what each fund holds (D-184); without it, the same-kind card stands in.

type View = Record<string, unknown>;
export async function withMyCasInvest(v: View): Promise<View> {
  // v is the empty frame (?base=empty), never the sample family's view (15 Nov): the safety net comes from your bank statements
  const [c, ds] = await Promise.all([loadCas(), myDataset()]);
  if (!c && !ds) return { ...v, ...ownMode(v), _state: 'empty', NIFTY: null, _mine: true };
  const bank = ds ? latestBankBalance(ds) : null;
  // the emergency fund counts your bank balance and your CAS's liquid, debt and arbitrage funds together, exactly as Today
  // and Ask do (D-112): one dataset holding both, through the same engine functions
  const both = { ...(ds ?? emptyDataset('Your statements')), ...(c ? { portfolio: { asOf: c.asOf, holdings: c.holdings, checks: [], source: 'Your CAS' } } : {}) };
  const [series, x] = c ? await Promise.all([benchSeries(), myXray(c)]) : [{} as Series, null] as const;
  return { ...v, ...ownMode(v), ...(ds ? { ESSM: essentialsByMonth(ds), BANK: bank?.balance ?? 0, BANK_ASOF: bank?.date || null, INCOME_M: monthlyIncome(ds) } : {}), ...moneyPathPaise(both),
    ...(c && x ? { PF: pfFrom(c), XRS: xrsFrom(x, vsBenchmarks(c.holdings, series, c.asOf).rows.length), MISSING: c.midway ?? [] } : {}), CAS_SRC: 'yours', ...growthMine(c, series), _mine: true };
}
type Series = Parameters<typeof vsBenchmarks>[1];
/** Public index NAVs from the server; the request says nothing about you, and your funds never leave the phone. */
let bench: Promise<Series> | null = null; // 200 KB of prices: once a visit, unless it failed
const benchSeries = (): Promise<Series> => (bench ??= fetch('/api/benchmarks').then((r) => r.json()).then((j) => { if (!j.series) throw new Error('no prices'); return j.series as Series; })).catch(() => { bench = null; return {}; });
/** What each fund holds: one public list, the same for every phone, so the request says nothing about which funds are yours. */
let book: Promise<FundBook | null> | null = null;
const fundBook = (): Promise<FundBook | null> => (book ??= fetch('/api/holdings').then((r) => r.json()).then((j) => { if (!Array.isArray(j?.book?.funds)) throw new Error('no list'); return j.book as FundBook; })).catch(() => { book = null; return null; });
type Cas = NonNullable<Awaited<ReturnType<typeof loadCas>>>;
const myXray = async (c: Cas) => { const b = fromBook(c.holdings, await fundBook()); return xrayFrom(c, b.weights, 'fund houses', b.names, b.dates); };
/** Your growth chart (D-156), worked out on this phone from your CAS: its points, or why it can't be drawn yet. */
export function growthMine(c: Awaited<ReturnType<typeof loadCas>>, series: Series): View {
  if (!c) return { NIFTY: null };
  const g = ownGrowth(c.holdings, series.nifty50 ?? [], c.asOf);
  return 'why' in g ? { NIFTY: null, NIFTY_OWN: { why: g.why } } : { NIFTY: g.points.map((x) => [x.date, x.invested, x.value, x.index, x.estimated]), NIFTY_OWN: { sold: g.sold, mixed: g.mixed } };
}
export async function withMyCasXray(v: View): Promise<View> {
  const c = await loadCas(); if (!c) return v;
  // public index NAVs and the public list of fund holdings come from the server; your funds and dates never leave the phone
  const [x, series] = await Promise.all([myXray(c), benchSeries()]);
  const own = ownMode(v);
  const XR = { ...gateXR(x.XR, own.MODE), bench: vsBenchmarks(c.holdings, series, c.asOf) };
  return { ...v, ...own, PF: { ...pfFrom(c), left: c.skipped?.length ?? 0 }, XR, X3: x.X3, CAS_SRC: 'yours', MISSING: c.midway ?? [], _mine: true };
}

// ---- your bank and card statements → Spends, Transactions, Category (computed here, never sent) ----

const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = (iso?: string) => (iso ? `${+iso.slice(8, 10)} ${MON3[+iso.slice(5, 7) - 1]}` : '');
export async function withMyStatementsSpends(v: View): Promise<View> {
  const ds = await myDataset();
  if (!ds) { // chose your own data, none added yet: the get-started state, dated today rather than the sample's month
    const now = new Date();
    return getProfile()?.start === 'mine' ? { ...v, META: { ...(v.META as object), cur: now.getMonth(), day: now.getDate() }, _state: 'empty', _mine: true } : v;
  }
  const built = buildSpendsMain(ds, { reportFrom: null });
  const files = (await loadStatements()).sort((a, b) => (a.period?.from ?? '').localeCompare(b.period?.from ?? '')).map((s) => ({
    name: `${s.account.label} · ${dmy(s.period?.from)}–${dmy(s.period?.to)}`, what: `${s.txns.length} transactions`,
    nameHi: `${s.account.label} · ${dmTextHi(dmy(s.period?.from))}–${dmTextHi(dmy(s.period?.to))}`, whatHi: `${s.txns.length} लेन-देन`,
    checkHi: s.account.kind === 'bank' ? '✓ हर लाइन पर बैलेंस मिला · ओपनिंग + जमा − निकासी = क्लोज़िंग' : '✓ बिल का कुल बकाया मिला',
    check: s.account.kind === 'bank' ? '✓ Balance matches on every line · opening + credits − debits = closing' : '✓ The bill’s total due matches' }));
  // bank SMS rows (D-055): listed with the files, and the trust line stops claiming that everything balances
  const sms = ds.txns.filter((t) => t.source === 'sms').length;
  if (sms) files.push({ name: `Bank SMS · ${sms} payments`, what: 'Provisional: SMS have no totals to check', check: 'Replaced when a statement covers the same dates',
    nameHi: `बैंक SMS · ${sms} भुगतान`, whatHi: 'अस्थायी: SMS में जाँचने के लिए कुल रक़म नहीं होती', checkHi: 'उन्हीं तारीख़ों का स्टेटमेंट आते ही इसकी जगह वही गिना जाएगा' });
  // checks across statements (card bill paid from the bank ↔ card statement): what passed, and anything re-labelled
  const cross = ds.log.find((l) => l.kind === 'cross-check');
  if (cross?.checks?.length) {
    const relabelled = ds.txns.filter((t) => t.matched === 'card_payment').length;
    const bad = cross.checks.filter((c) => !c.ok);
    files.push({ name: 'Across your statements', what: cross.summary,
      check: bad.length ? `⚠ ${bad.map((c) => `${c.label}: ${c.detail}`).join(' · ')}` : `✓ Card bills paid from your bank match the card statements${relabelled ? ` · ${relabelled} payment${relabelled > 1 ? 's' : ''} not counted as spending` : ''}`,
      nameHi: 'आपके स्टेटमेंट आपस में', whatHi: bad.length ? 'कुछ मेल नहीं खाया' : 'कार्ड बिल और बैंक भुगतान मिलाए', checkHi: bad.length ? `⚠ ${bad.length} जाँच में फ़र्क़ मिला` : '✓ बैंक से भरे कार्ड बिल कार्ड स्टेटमेंट से मिलते हैं' });
  }
  const lk = leaks(ds), FIXES = built.FIXES.map((f) => ({ ...f, ...fixHi(f as { title: string; sub: string }, lk) })); // the Hindi of your own list
  return { ...v, ...built, FIXES, META: { ...built.META, files, sms }, _mine: true };
}
export async function withMyStatementsTx(v: View): Promise<View> { const ds = await myDataset(); return ds ? { ...v, ...buildTransactions(ds), RULES0: 0, _mine: true } : v; }
export async function withMyStatementsCat(v: View): Promise<View> { const ds = await myDataset(); return ds ? { ...v, ...buildCategory(ds), _mine: true } : v; }

// ---- Today on your data (D-049) ----
// `_mine` tells Screen this view now shows your data (no Sample tag); `_state: 'empty'` shows the get-started state.
export async function withMyToday(v: View): Promise<View> {
  const p = getProfile();
  const [ds, cas] = await Promise.all([myDataset(), loadCas()]);
  if (!ds && !cas) return p?.start === 'mine' ? { ...v, NAME: p.name ?? '', _state: 'empty', _mine: true } : v;
  const mine = ds ?? emptyDataset('Your statements');
  if (cas) mine.portfolio = { asOf: cas.asOf, holdings: cas.holdings, lastSale: cas.lastSale, checks: [], source: 'Your CAS' };
  const t = buildToday(mine, { kind: 'user', memberLabel: 'Me', displayName: p?.name ?? null });
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], now = new Date();
  const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  const td = buildTodayMine(ds ?? mine, today); // the phone's date decides whether a card's due date has passed
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (td.bill && td.bill.dueIso < todayIso) td.bill = null; // its due date has passed on this phone's calendar
  return { ...v, ...t, NAME: p?.name ?? '', TD: { ...td, inv: !!cas, dateLine: `${DAYS[now.getDay()]}, ${now.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][now.getMonth()]}`, dateLineHi: dateLineHi(now) }, _mine: true };
}

/** Credit on your own statements (D-094): cards, EMIs seen leaving your bank; the phone's date decides what's still ahead. */
export async function withMyStatementsCredit(v: View): Promise<View> {
  const ds = await myDataset();
  if (!ds) return getProfile()?.start === 'mine' ? { ...v, CR: { ...(v.CR as object), has: false, score: null }, _state: 'empty', _mine: true } : v;
  return { ...v, ...buildCredit(ds, undefined, ds.today), _mine: true };
}
