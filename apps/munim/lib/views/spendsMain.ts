// Spends tab view model: the data blocks the compiled Spends screen (designs/Spends) reads, from @munim/core.
// Buckets (D-038/D-039): everyday = spend-group categories except rent; fixed = rent, loan EMIs, insurance; family = family support;
// invested = investments and taxes = tax paid from the bank, each in the total under its own name (D-142); not counted = self
// transfers and card bill payments, because that money hasn't left you or is counted as card purchases. So every rupee is in once.
import type { Dataset, Txn } from '@core/types';
import { shiftText } from '@core/sampleClock';
import { bankHeld, asOfDate, coverage, refundCategory, leaks, recurring } from '@core/finance/picture';
import { groupOf } from '@core/finance/categorize';
import { compareRefinance } from '@core/finance/loans';
import { billWithoutStatement } from '@core/finance/cards';
import { inr } from '@core/money';
import { daysBetween } from '@core/dates';
import { cleanMerchant, pastMonths } from './spends';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const day = (d: string) => Number(d.slice(8, 10));

type Bucket = 'everyday' | 'fixed' | 'family' | 'uncat' | 'invest' | 'tax' | 'not' | 'income' | 'other_in' | 'skip';
export function bucketOf(cat: string, dir: Txn['dir']): Bucket {
  const g = groupOf(cat);
  if (dir === 'credit') return g === 'income' || g === 'other_in' ? g : 'skip';
  if (cat === 'Other' || cat === 'Paid to people') return 'uncat'; // paid to a person: we know who, not what for (D-078)
  if (cat === 'Rent' || cat === 'Loan EMI' || cat === 'Insurance' || cat === 'Regular payments') return 'fixed'; // not tax: a once-a-year payment isn't a month's fixed cost
  if (cat === 'Family support') return 'family';
  if (g === 'spend') return 'everyday';
  if (cat === 'Investments') return 'invest'; // it left the account, so it is in the total, tagged as invested (D-142)
  if (cat === 'Tax') return 'tax';
  return 'not'; // self transfers, card bill payments
}

/** One period's buckets: everyday by category (refunds netted into the category they came from), daily cumulative everyday spend. */
function period(ds: Dataset, from: string, to: string) {
  const ev: Record<string, number> = {}; let fx = 0, fam = 0, unc = 0, iv = 0, tx = 0, nc = 0, inc = 0, cb = 0;
  const oi: Record<string, number> = {}; // came in, but isn't shown to be income (D-158)
  const y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const daily = new Array(new Date(Date.UTC(y, m, 0)).getUTCDate()).fill(0); // one slot per day of this month
  for (const t of ds.txns.filter((x) => x.date >= from && x.date <= to)) {
    const cat = t.category ?? 'Other';
    if (t.dir === 'credit' && cat === 'Refund') { const rc = refundCategory(ds, t); const b = bucketOf(rc, 'debit');
      if (b === 'everyday') { ev[rc] = (ev[rc] ?? 0) - t.amount; daily[day(t.date) - 1] -= t.amount; } else if (b === 'fixed') fx -= t.amount; else unc -= t.amount; // as in monthPictures: every refund lowers the total (D-142)
      continue; }
    const b = bucketOf(cat, t.dir);
    if (billWithoutStatement(ds, t)) cb += t.amount; // paid, but on no card statement: said beside what's left, and taken off it (D-160)
    if (b === 'everyday') { ev[cat] = (ev[cat] ?? 0) + t.amount; daily[day(t.date) - 1] += t.amount; }
    else if (b === 'fixed') fx += t.amount; else if (b === 'family') fam += t.amount; else if (b === 'uncat') unc += t.amount;
    else if (b === 'invest') iv += t.amount; else if (b === 'tax') tx += t.amount; else if (b === 'not') nc += t.amount; else if (b === 'income') inc += t.amount;
    else if (b === 'other_in') oi[cat] = (oi[cat] ?? 0) + t.amount;
  }
  const cum: number[] = []; daily.reduce((a, v, i) => (cum[i] = a + v), 0);
  const top = ds.txns.filter((t) => t.dir === 'debit' && t.date >= from && t.date <= to && bucketOf(t.category ?? 'Other', 'debit') === 'everyday')
    .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date)).slice(0, 4).map((t) => [t.date, cleanMerchant(t.merchant ?? t.desc), t.category ?? 'Other', t.amount]);
  return { ev, fx, fam, unc, iv, tx, nc, inc, cb, oi, cum, top, total: sum(Object.values(ev)) };
}

// category pages the design knows by short name (ui/dc.js CATEGORY); others link straight to /spends/category/<name>
const SHORT: Record<string, string> = { 'Food delivery': 'Food', Dining: 'Dining', 'Quick commerce': 'Quick', Shopping: 'Shopping', Cabs: 'Cabs', Fuel: 'Fuel', Utilities: 'Utilities', 'Mobile & internet': 'Mobile', 'Cash withdrawal': 'Cash', Fitness: 'Fitness' };
const catHref = (c: string) => (SHORT[c] ? `Category${SHORT[c]}.dc.html` : `/spends/category/${encodeURIComponent(c)}`);
const dm = (iso: string) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}`;

/** The line under Subscriptions when one charge explains the month: a yearly plan, the first charge in the statements, or (with too little history to say "first") just one charge. */
function noteOf(yearly: Txn | undefined, one: Txn | undefined, first: boolean) {
  if (!one) return { subNote: '', subNoteHi: '', subTag: '', subTagHi: '' };
  const m = cleanMerchant(one.merchant ?? one.desc), a = inr(one.amount);
  if (yearly) return { subNote: `Includes ${m}’s yearly ${a}`, subNoteHi: `${m} का सालाना ${a} इसी महीने कटा`, subTag: 'yearly charge', subTagHi: 'सालाना चार्ज' };
  return first ? { subNote: `${m}: first ${a} charge in your statements`, subNoteHi: `${m}: आपके स्टेटमेंट में पहला ${a} चार्ज`, subTag: 'new charge', subTagHi: 'नया चार्ज' }
    : { subNote: `Includes one ${a} charge from ${m}`, subNoteHi: `इसमें ${m} का एक ${a} चार्ज है`, subTag: 'one charge', subTagHi: 'एक चार्ज' };
}

export interface SpendsOpts { reportFrom?: string | null }

export function buildSpendsMain(ds: Dataset, opts: SpendsOpts = { reportFrom: shiftText('September', ds.sampleShift ?? 0, true) }) {
  const asOf = asOfDate(ds), d = day(asOf);
  const cov0 = coverage(ds);
  // no statements yet (the empty frame for your own data, ?base=empty): one empty month, so the screen can show its get-started state
  const cov = cov0.length ? cov0 : [{ key: asOf.slice(0, 7), from: `${asOf.slice(0, 7)}-01`, to: asOf, complete: false }];
  // this month is the LATEST month in the statements (a partial first month, e.g. a statement starting 30 Oct last year, is
  // not "now"); past months are the complete ones before it (pastMonths, shared with Transactions)
  const cur = cov.at(-1)!, done = pastMonths(ds);
  const P = Object.fromEntries(done.map((c) => [c.key.slice(5), period(ds, c.from, c.to)]));
  const now = period(ds, cur.from, asOf);
  const keys = done.map((c) => c.key.slice(5)); // oldest first; Object.keys would put "10"–"12" before "09" (integer-like keys sort first)
  const by15 = (k: string, cat?: string) => { const c = done.find((x) => x.key.slice(5) === k)!; const p = period(ds, c.from, `${c.key}-${String(d).padStart(2, '0')}`); return cat ? p.ev[cat] ?? 0 : p.total; };
  const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2); };
  const cats = Object.keys(now.ev).filter((k) => now.ev[k] > 0).sort((a, b) => now.ev[b] - now.ev[a]);
  const recent = ds.txns.filter((t) => t.dir === 'debit' && t.date >= cur.from && t.date <= asOf && bucketOf(t.category ?? 'Other', 'debit') === 'everyday')
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)
    .map((t) => [`${day(t.date)} ${MON[Number(t.date.slice(5, 7)) - 1]}`, cleanMerchant(t.merchant ?? t.desc), t.category ?? 'Other', t.amount]);
  const lk = leaks(ds);
  const food = ds.txns.filter((t) => t.dir === 'debit' && t.category === 'Food delivery' && t.date >= cur.from && t.date <= asOf);
  const costliest = [...ds.loans].sort((a, b) => b.ratePct - a.ratePct)[0], offer = [...ds.offers].sort((a, b) => a.ratePct - b.ratePct)[0];
  const refi = costliest && offer ? compareRefinance(costliest, offer, asOf) : null;
  const usual15 = Object.fromEntries(cats.map((k) => [k, median(keys.map((m) => by15(m, k)))]));
  // a yearly charge, or the first one from a merchant, inside this month's subscriptions gets a note, so its jump isn't read as a habit
  const subsNow = ds.txns.filter((t) => t.dir === 'debit' && t.category === 'Subscriptions' && t.date >= cur.from && t.date <= asOf);
  const firstSeen = keys.length ? subsNow.filter((t) => !ds.txns.some((x) => x.dir === 'debit' && x.merchant === t.merchant && x.date < t.date)).sort((a, b) => b.amount - a.amount)[0] : undefined;
  const yearlyRec = subsNow.find((t) => recurring(ds).some((r) => r.cadence === 'yearly' && r.merchant === t.merchant));
  // "first" means something only when that same account's statements go back 60 days before it (a card added last week proves nothing)
  const isFirst = !!firstSeen && ds.txns.some((t) => t.account === firstSeen.account && daysBetween(t.date, firstSeen.date) >= 60);
  const oneOff = yearlyRec ?? (firstSeen && firstSeen.amount * 2 >= (now.ev.Subscriptions ?? 0) ? firstSeen : undefined);
  // ---- "What you can change": biggest pace overshoot, then what the statements show (double charges, first charges, bank charges), then a cheaper-rate ask when there is an offer ----
  const FIXES: Record<string, unknown>[] = [];
  const over = cats.filter((k) => !(oneOff && k === 'Subscriptions') && usual15[k] > 0 && now.ev[k] >= usual15[k] * 1.2).sort((a, b) => now.ev[b] / usual15[b] - now.ev[a] / usual15[a])[0];
  if (over) {
    const n = ds.txns.filter((t) => t.dir === 'debit' && t.category === over && t.date >= cur.from && t.date <= asOf).length || 1;
    const skip2 = 2 * Math.round(now.ev[over] / n);
    FIXES.push({ kind: 'pace', icon: '↑', title: `${over} up ${Math.round(((now.ev[over] - usual15[over]) / usual15[over]) * 100)}% this month`,
      sub: over === 'Food delivery' ? `Skip 2 orders, save ${inr(skip2)}` : `Spend a little less here, save ${inr(skip2)}`, gain: inr(skip2), href: catHref(over) });
  }
  // D-052: memberships with no matching orders, charges after you chose to cancel, yearly renewals within 30 days
  for (const l of lk.filter((x) => x.kind === 'still_charged')) FIXES.push({ icon: '!', title: `${l.merchant} charged after you cancelled`, sub: 'Check it was cancelled; ask for it back', gain: inr(l.amount) });
  for (const l of lk.filter((x) => x.kind === 'membership_no_orders')) FIXES.push({ icon: '!', title: l.title, sub: `${inr(l.amount)} each time · still using it?`, gain: `${inr(l.annualCost)}/yr` });
  for (const l of lk.filter((x) => x.kind === 'renewal')) FIXES.push({ icon: '↻', title: l.title, sub: 'Keep it, or turn off auto-renew first', gain: inr(l.amount) });
  for (const kind of ['duplicate', 'trial_charge'] as const) for (const l of lk.filter((x) => x.kind === kind)) {
    if (kind === 'duplicate') FIXES.push({ icon: '2×', title: `${l.merchant} charged twice`, sub: `${l.date ? dm(l.date) + ' · ' : ''}ask for a refund`, gain: inr(l.amount) });
    if (kind === 'trial_charge') FIXES.push({ icon: '₹', title: `${l.merchant} trial became paid`, sub: 'Cancel or ask for a refund', gain: inr(l.amount) });
  }
  if (firstSeen && isFirst) FIXES.push({ icon: '₹', title: `First ${cleanMerchant(firstSeen.merchant ?? firstSeen.desc)} charge in your statements`, sub: `${dm(firstSeen.date)} · did you start this?`, gain: inr(firstSeen.amount) });
  for (const l of lk.filter((x) => x.kind === 'fee')) FIXES.push({ icon: '₹', title: l.title, sub: 'Ask the bank to waive them', gain: inr(l.amount) });
  if (refi && refi.switchNetSaving < 0 && refi.matchSaving > 0) FIXES.push({ icon: '%', title: `Ask ${costliest.lender.split(' ')[0]} to match ${refi.offerRatePct}%`, sub: `Taking ${refi.offerLender.split(' ')[0]}’s offer loses ${inr(-refi.switchNetSaving)} after fees`, gain: inr(refi.matchSaving), tag: 'Munim earns nothing from this', kind: 'rate' });
  // ---- money in (salaried view): this month's credits, income by complete month, salary dates ----
  const curCredits = ds.txns.filter((t) => t.dir === 'credit' && t.date >= cur.from && t.date <= asOf && bucketOf(t.category ?? 'Other', 'credit') === 'income'); // bank interest too, as in past months
  const salary = ds.txns.filter((t) => t.dir === 'credit' && t.category === 'Salary');
  const curOther = ds.txns.filter((t) => t.dir === 'credit' && t.date >= cur.from && t.date <= asOf && bucketOf(t.category ?? 'Other', 'credit') === 'other_in');
  const INSAL = {
    credits: curCredits.map((t) => [t.date, t.category === 'Salary' || t.category === 'Interest' ? t.category : cleanMerchant(t.merchant ?? t.desc), t.category === 'Salary' ? 'salary' : t.category === 'Interest' ? 'interest' : 'side', t.amount]),
    hist: keys.map((k) => [MON[Number(k) - 1], P[k].inc]),
    salDates: salary.map((t) => t.date),
    ...(curOther.length ? { other: curOther.map((t) => [t.date, t.merchant === 'Person-to-person' ? '' : cleanMerchant(t.merchant ?? t.desc), t.category, t.amount]) } : {}),
  };
  const bankAcct = (salary.at(-1)?.account ?? ds.accounts.find((a) => a.kind === 'bank')?.id ?? '').split(':')[1] ?? '';
  // what the bank held at the end of the statements, all accounts together; null when any account's balance isn't printed (D-161).
  // The date only when every account ends on it.
  const held = bankHeld(ds).map((h) => (h.balance === null ? null : { bal: h.balance, date: h.date }));
  const deposit = sum(bankHeld(ds).map((h) => h.deposit)); // already set aside, so never offered as money to save (D-168); the screen says it is left out
  const known = held.length > 0 && held.every((x) => x !== null), endDays = new Set(held.map((x) => x?.date));
  const META = { ...(deposit ? { bankDeposit: deposit } : {}), bankHas: known ? sum(held.map((x) => x!.bal)) : null, bankHasOn: known && endDays.size === 1 ? held[0]!.date : '', cur: Number(cur.key.slice(5)) - 1, year: Number(cur.key.slice(0, 4)), day: d, pastN: keys.length, bank: bankAcct, files: null, reportFrom: opts.reportFrom ?? null, ...noteOf(yearlyRec, oneOff, isFirst) };
  return {
    META, FIXES, INSAL,
    CAT: Object.fromEntries(cats.map((k) => [k, now.ev[k]])),
    // "usual" = the middle month (median), as on the category pages, so one odd month doesn't move it
    USUAL15: usual15,
    PACE: keys.map((k) => ({ m: MON[Number(k) - 1], v: by15(k) })),
    USUALCUM: Array.from({ length: 31 }, (_, i) => (keys.length ? median(keys.map((k) => P[k].cum[Math.min(i, P[k].cum.length - 1)])) : 0)),
    OCTCUM: now.cum.slice(0, d),
    FIXED: now.fx, FAMILY: now.fam, UNCAT: now.unc + sum(Object.values(now.ev).filter((v) => v < 0)), // a category refunded below zero isn't in CAT, so it lowers the total here
    ...(now.cb ? { CARDBILLS: now.cb } : {}), INVESTED: now.iv, TAXES: now.tx, NOTCOUNTED: now.nc,
    RECENT: recent,
    INCOME: P[keys.at(-1)!]?.inc ?? 0,
    MONTHS: [...keys.map((k) => [MON[Number(k) - 1], P[k].total, P[k].fx, P[k].fam, true]), [MON[Number(cur.key.slice(5)) - 1], now.total, now.fx, now.fam, false]],
    FOOD: { amt: now.ev['Food delivery'] ?? 0, usual15: median(keys.map((k) => by15(k, 'Food delivery'))), orders: food.length },
    LEAK: (() => {
      const one = (k: string) => lk.find((l) => l.kind === k);
      const lingo = one('trial_charge')?.annualCost ?? 0;
      // yearly cost of every subscription, including the trial that turned paid
      return { dup: one('duplicate')?.amount ?? 0, lingo, subsYear: sum(lk.filter((l) => l.kind === 'subscription' && !l.title.endsWith('(once)')).map((l) => l.annualCost)) + lingo };
    })(),
    orbitMatch: refi?.matchSaving ?? 0, orbitSwitchNet: refi?.switchNetSaving ?? 0,
    PAST: Object.fromEntries(keys.map((k) => [k, { inc: P[k].inc, ...(Object.keys(P[k].oi).length ? { oi: P[k].oi } : {}), ev: P[k].ev, fx: P[k].fx, fam: P[k].fam, unc: P[k].unc, iv: P[k].iv, tx: P[k].tx, nc: P[k].nc, ...(P[k].cb ? { cb: P[k].cb } : {}), cum: P[k].cum, top: P[k].top }])),
  };
}
