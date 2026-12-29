import type { Dataset, Paise, Txn } from '../types';
import { CATEGORIES, groupOf } from './categorize';
import { billWithoutStatement, cardBills, merchantKey } from './cards';
import { addDays, addMonths, daysBetween, monthKey, spokenDate } from '../dates';
import { groupIndian, inr, pct, sum } from '../money';
import { monthName } from '../dates';
const monthLabel = (k: string) => monthName(k, 'en');
import { loanStatus } from './loans';
import { annualPremium, nextDueDate } from './insurance';

// ---------- coverage ----------
export interface MonthCoverage { key: string; from: string; to: string; complete: boolean }

/** Months covered by bank-side data (statement or SMS); a month is complete if data spans day 1..last day. */
export function coverage(ds: Dataset): MonthCoverage[] {
  // bank-side data defines the months; with only card statements, the card rows do
  // (with bank SMS only (D-055) there's no statement to frame the month, so every row counts)
  const fromStatements = ds.accounts.some((a) => a.kind === 'bank' && a.opening !== undefined);
  const bankTx = fromStatements && ds.txns.some((t) => t.account.startsWith('bank:')) ? ds.txns.filter((t) => t.account.startsWith('bank:')) : ds.txns;
  if (!bankTx.length) return [];
  const dates = bankTx.map((t) => t.date).sort();
  const first = dates[0]; const last = dates[dates.length - 1];
  const stmtStart = ds.accounts.filter((a) => a.kind === 'bank' && a.opening !== undefined).length ? first.slice(0, 8) + '01' : first;
  const out: MonthCoverage[] = [];
  for (let k = monthKey(first); k <= monthKey(last); k = monthKey(addMonths(k + '-01', 1))) {
    const mStart = k + '-01'; const mEnd = addDays(addMonths(mStart, 1), -1);
    const from = mStart < stmtStart ? stmtStart : mStart; const to = mEnd > last ? last : mEnd;
    out.push({ key: k, from, to, complete: from === mStart && to === mEnd });
  }
  return out;
}

export const asOfDate = (ds: Dataset): string => (typeof process !== 'undefined' ? process.env?.DEMO_AS_OF : undefined) || ds.txns.map((t) => t.date).sort().at(-1) || new Date().toISOString().slice(0, 10);

// ---------- refunds net against the original category ----------
export function refundCategory(ds: Dataset, r: Txn): string {
  // the same merchant by name, or by its first meaningful word when the refund is worded differently ("TRAVELCO GROUP PRIVATE LIMITED" vs "TRAVELCO GROUP PVT LTD", D-092)
  const k = merchantKey(r);
  const prior = ds.txns.filter((t) => t.dir === 'debit' && (t.merchant === r.merchant || (!!k && merchantKey(t) === k)) && t.date <= r.date && groupOf(t.category ?? 'Other') === 'spend').sort((a, b) => b.date.localeCompare(a.date));
  return prior.find((t) => t.amount === r.amount)?.category ?? prior[0]?.category ?? 'Other';
}

// ---------- monthly money picture ----------
export interface MonthPicture {
  key: string; complete: boolean; from: string; to: string;
  /** income = money the statement shows you earned. otherIn = everything else that came into the bank, by kind (D-158).
   *  left = all of it minus all that went out: what the month added to the account, the "left" on Spends.
   *  saved = income minus spending and committed payments, investments aside (D-144): income goes into savings, consumption or taxes.
   *  invested is net of money taken out of investments in the month, so moving money from one fund to another saves nothing new.
   *  surplus = saved minus invested: what this month's income left over, which is what a goal can count on.
   *  incomeKnown is false when most of what came in, with no salary among it, is money the statement doesn't explain, or none of it is shown to be income.
   *  put = all that went into investments in the month, as Spends shows it.
   *  cardBills = card bills paid that no added card statement accounts for (D-160): in no category, but taken off left and saved. */
  income: Paise; otherIn: Record<string, Paise>; incomeKnown: boolean; spend: Paise; committed: Paise; left: Paise; surplus: Paise; put: Paise; invested: Paise; saved: Paise; savingsRatePct: number; cardBills: Paise;
  byCategory: Record<string, Paise>; nonSpendExcluded: Paise;
}

export function monthPictures(ds: Dataset): MonthPicture[] {
  const cov = coverage(ds);
  return cov.map((c) => {
    const tx = ds.txns.filter((t) => t.date >= c.from && t.date <= c.to);
    const byCategory: Record<string, Paise> = {};
    const otherIn: Record<string, Paise> = {};
    let income = 0, spend = 0, committed = 0, excluded = 0, cardBills = 0;
    for (const t of tx) {
      const cat = t.category ?? 'Other';
      const g = groupOf(cat);
      if (t.dir === 'credit') {
        if (g === 'income') { income += t.amount; byCategory[cat] = (byCategory[cat] ?? 0) + t.amount; }
        else if (g === 'other_in') otherIn[cat] = (otherIn[cat] ?? 0) + t.amount;
        else if (cat === 'Refund') { const rc = refundCategory(ds, t); byCategory[rc] = (byCategory[rc] ?? 0) - t.amount; spend -= t.amount; }
        else excluded += t.amount;
        continue;
      }
      if (g === 'spend') { spend += t.amount; byCategory[cat] = (byCategory[cat] ?? 0) + t.amount; }
      else if (g === 'committed') { committed += t.amount; byCategory[cat] = (byCategory[cat] ?? 0) + t.amount; }
      else excluded += t.amount;
      if (billWithoutStatement(ds, t)) cardBills += t.amount;
    }
    // Reconcile: spend + committed must equal the sum of their category subtotals.
    const catOutflow = sum(Object.entries(byCategory).filter(([k]) => groupOf(k) !== 'income').map(([, v]) => v));
    if (catOutflow !== spend + committed) throw new Error(`Category subtotals ${catOutflow} != spend+committed ${spend + committed} for ${c.key}`);
    const put = byCategory.Investments ?? 0, saved = income - spend - (committed - put) - cardBills, invested = Math.max(0, put - (otherIn['From investments'] ?? 0)), surplus = saved - invested;
    const left = income + sum(Object.values(otherIn)) - spend - committed - cardBills;
    const unexplained = (otherIn['From people'] ?? 0) + (otherIn['Unsorted money in'] ?? 0);
    const incomeKnown = !Object.keys(otherIn).length || !!byCategory.Salary || income > unexplained;
    return { key: c.key, complete: c.complete, from: c.from, to: c.to, income, otherIn, incomeKnown, spend, committed, left, surplus, put, invested, saved, savingsRatePct: pct(saved, income), cardBills, byCategory, nonSpendExcluded: excluded };
  });
}

// ---------- recurring & subscriptions ----------
export interface Recurring { merchant: string; category: string; amount: Paise; cadence: 'monthly' | 'yearly' | 'once'; count: number; lastDate: string; nextExpected: string | null; annualCost: Paise; account: string; ids: string[] }

export function recurring(ds: Dataset): Recurring[] {
  const debits = ds.txns.filter((t) => t.dir === 'debit');
  const byKey = new Map<string, Txn[]>();
  for (const t of debits) {
    const g = groupOf(t.category ?? 'Other');
    if (g === 'non_spend') continue;
    const key = `${t.merchant}|${t.category}`;
    byKey.set(key, [...(byKey.get(key) ?? []), t]);
  }
  const out: Recurring[] = [];
  for (const [, list] of byKey) {
    const cat = list[0].category ?? 'Other';
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    // Collapse same-day duplicates for cadence detection.
    const days = [...new Set(sorted.map((t) => t.date))];
    const amounts = sorted.map((t) => t.amount);
    const typical = median(amounts);
    const stable = amounts.every((a) => Math.abs(a - typical) <= typical * 0.1);
    const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d));
    const monthly = days.length >= 2 && gaps.every((g) => g >= 25 && g <= 35) && stable;
    const isSubLike = cat === 'Subscriptions' || cat === 'Fitness';
    if (!monthly && !(isSubLike)) continue;
    if (!monthly && isSubLike && days.length > 1 && !stable) continue;
    const last = days[days.length - 1];
    const latestAmt = sorted[sorted.length - 1].amount;
    const yearly = !monthly && isSubLike && /annual|yearly/i.test(sorted.map((t) => t.desc).join(' ') + ' ' + noticeText(ds, sorted[0].merchant ?? ''));
    const cadence: Recurring['cadence'] = monthly ? 'monthly' : yearly ? 'yearly' : 'once';
    out.push({
      merchant: sorted[0].merchant ?? sorted[0].desc, category: cat, amount: latestAmt, cadence, count: days.length, lastDate: last,
      nextExpected: cadence === 'monthly' ? addMonths(last, 1) : cadence === 'yearly' ? addMonths(last, 12) : null,
      annualCost: cadence === 'monthly' ? latestAmt * 12 : latestAmt, account: sorted[0].account, ids: sorted.map((t) => t.id),
    });
  }
  return out.sort((a, b) => b.annualCost - a.annualCost);
}
function noticeText(ds: Dataset, merchant: string) {
  return ds.notices.filter((n) => merchant && n.text.toLowerCase().includes(merchant.toLowerCase().split(' ')[0])).map((n) => n.subject + ' ' + n.text).join(' ');
}
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

export interface Duplicate { merchant: string; date: string; amount: Paise; count: number; extra: Paise; account: string; ids: string[] }

export function duplicates(ds: Dataset): Duplicate[] {
  const watch = new Set(['Subscriptions', 'Fitness', 'Utilities', 'Mobile & internet', 'Insurance', 'Loan EMI', 'Electronics', 'Travel', 'Shopping', 'Rent']);
  const m = new Map<string, Txn[]>();
  for (const t of ds.txns) {
    if (t.dir !== 'debit' || !watch.has(t.category ?? '')) continue;
    const k = `${t.account}|${t.date}|${t.merchant}|${t.amount}`;
    m.set(k, [...(m.get(k) ?? []), t]);
  }
  return [...m.values()].filter((l) => l.length > 1).map((l) => ({ merchant: l[0].merchant ?? l[0].desc, date: l[0].date, amount: l[0].amount, count: l.length, extra: l[0].amount * (l.length - 1), account: l[0].account, ids: l.map((t) => t.id) }));
}

export interface Leak { kind: 'subscription' | 'duplicate' | 'fee' | 'price_rise' | 'trial_charge' | 'membership_no_orders' | 'renewal' | 'still_charged'; title: string; titleHi: string; since?: string; date?: string; annualCost: Paise; amount: Paise; merchant: string; evidence: string[]; actionHint: string; deadline?: string }

export function leaks(ds: Dataset): Leak[] {
  const out: Leak[] = [];
  const asOf = asOfDate(ds);
  const rec = recurring(ds).filter((r) => r.category === 'Subscriptions' || r.category === 'Fitness');
  for (const n of ds.notices) {
    const merchant = String(n.data.merchant ?? '');
    if (n.kind === 'trial_charge') out.push({ kind: 'trial_charge', title: `${merchant} free trial turned into a paid plan`, titleHi: `${merchant} का फ़्री ट्रायल पेड प्लान बन गया`, amount: Number(n.data.amount), annualCost: Number(n.data.amount), merchant, evidence: [n.file], actionHint: 'cancel_and_refund', deadline: n.data.refundBy ? String(n.data.refundBy) : undefined });
    if (n.kind === 'price_change') {
      const oldP = Number(n.data.oldPrice), newP = Number(n.data.newPrice);
      out.push({ kind: 'price_rise', title: `${merchant} price rises from ₹${oldP / 100} to ₹${newP / 100} on ${n.data.effective ? spokenDate(String(n.data.effective)) : 'the next bill'}`, titleHi: `${merchant} का दाम ${n.data.effective ? `${spokenDate(String(n.data.effective), 'hi')} से` : 'अगले बिल से'} ₹${oldP / 100} से ₹${newP / 100} हो रहा है`, amount: newP - oldP, annualCost: (newP - oldP) * 12, merchant, evidence: [n.file], actionHint: 'review_plan', deadline: String(n.data.effective) });
    }
  }
  out.push(...membershipChecks(ds, rec, asOf));
  for (const d of duplicates(ds)) out.push({ kind: 'duplicate', date: d.date, title: `${d.merchant} charged ${d.count} times on ${spokenDate(d.date)}`, titleHi: `${d.merchant} ने ${spokenDate(d.date, 'hi')} को ${d.count} बार पैसे काटे`, amount: d.extra, annualCost: d.extra, merchant: d.merchant, evidence: d.ids, actionHint: 'dispute' });
  const fees = ds.txns.filter((t) => t.category === 'Fees & charges' && t.dir === 'debit');
  if (fees.length) {
    const total = sum(fees.map((t) => t.amount));
    const months = Math.max(1, coverage(ds).length);
    // Annualise each fee by its own cadence: an annual fee counts once, a quarterly charge four times.
    const annual = sum(fees.map((t) => (/annual|yearly/i.test(t.desc) ? t.amount : /qtr|quarter/i.test(t.desc) ? t.amount * 4 : Math.round((t.amount * 12) / months))));
    out.push({ kind: 'fee', title: `Bank and card charges: ${fees.length} in ${months} months`, titleHi: `बैंक और कार्ड चार्ज: ${months} महीनों में ${fees.length}`, amount: total, annualCost: annual, merchant: 'Bank charges', evidence: fees.map((t) => `${t.date} ${t.desc}`), actionHint: 'ask_waiver' });
  }
  // All active subscriptions, so "what am I subscribed to" has a complete answer.
  for (const r of rec) {
    if (out.some((l) => l.merchant.toLowerCase() === r.merchant.toLowerCase() && l.kind !== 'duplicate' && l.kind !== 'price_rise')) continue;
    if (r.cadence === 'once' && daysBetween(r.lastDate, asOf) > 60) continue;
    out.push({ kind: 'subscription', title: `${r.merchant} (${r.cadence})`, titleHi: `${r.merchant} (${({ monthly: 'मासिक', yearly: 'सालाना', once: 'एक बार' } as Record<string, string>)[r.cadence] ?? r.cadence})`, amount: r.amount, annualCost: r.annualCost, merchant: r.merchant, evidence: r.ids.slice(-3), actionHint: 'review' });
  }
  // Most money first; anything with a deadline in the next 14 days counts double.
  const score = (l: Leak) => l.annualCost * (l.deadline && daysBetween(asOf, l.deadline) <= 14 && daysBetween(asOf, l.deadline) >= 0 ? 2 : 1);
  return out.sort((a, b) => (a.kind === 'subscription' ? 1 : 0) - (b.kind === 'subscription' ? 1 : 0) || score(b) - score(a));
}

// ---------- memberships, renewals, your answers (D-052) ----------
// A statement shows that a charge recurs, never whether the service is used. Three things it CAN show:
// So no finding ever says a subscription is unused (D-146): it states the fact, and the user is asked "Still using it?".
//   1. a membership whose usage is itself a charge (Swiggy One → Swiggy orders): no orders in these statements for 60 days
//   2. a yearly charge coming up within 30 days: decide before the money goes
//   3. you said "No, I'll cancel" and it was charged again after that
/** Memberships whose use shows up as orders or rides in the same statements. */
export const MEMBERSHIP_USE: Record<string, { uses: string; what: string; whatHi: string }> = {
  'Swiggy One': { uses: 'Swiggy', what: 'Swiggy orders', whatHi: 'Swiggy ऑर्डर' },
  'Zomato Gold': { uses: 'Zomato', what: 'Zomato orders', whatHi: 'Zomato ऑर्डर' },
  'Uber One': { uses: 'Uber', what: 'Uber rides', whatHi: 'Uber राइड' },
  'Zepto Pass': { uses: 'Zepto', what: 'Zepto orders', whatHi: 'Zepto ऑर्डर' },
  'Flipkart VIP': { uses: 'Flipkart', what: 'Flipkart orders', whatHi: 'Flipkart ऑर्डर' },
};
const USE_WINDOW_DAYS = 60;
function membershipChecks(ds: Dataset, rec: Recurring[], asOf: string): Leak[] {
  const out: Leak[] = [];
  const said = ds.subAnswers ?? {};
  const now = ds.today ?? asOf; // quiet windows count from today on the phone, not from the last statement day
  const earliest = ds.txns.map((t) => t.date).sort()[0] ?? asOf;
  for (const r of rec) {
    const ans = said[r.merchant];
    // 3. still charged after "No"
    if (ans?.answer === 'no' && r.lastDate <= ans.at.slice(0, 10)) continue; // you're cancelling it: quiet unless it's charged again
    if (ans?.answer === 'no' && r.lastDate > ans.at.slice(0, 10)) {
      out.push({ kind: 'still_charged', date: r.lastDate, title: `${r.merchant} charged again on ${spokenDate(r.lastDate)}, after you decided to cancel`, titleHi: `${r.merchant} ने रद्द करने के फ़ैसले के बाद ${spokenDate(r.lastDate, 'hi')} को फिर पैसे काटे`,
        amount: r.amount, annualCost: r.annualCost, merchant: r.merchant, evidence: r.ids.slice(-1), actionHint: 'cancel' });
      continue;
    }
    if (ans?.answer === 'yes' && daysBetween(ans.at.slice(0, 10), now) < 90) continue; // you said you use it: don't nag for 90 days
    if (ans?.answer === 'later' && daysBetween(ans.at.slice(0, 10), now) < 7) continue; // "ask me later": a week of quiet
    // 1. membership with no matching orders
    const m = MEMBERSHIP_USE[r.merchant];
    const active = r.cadence === 'yearly' ? daysBetween(r.lastDate, asOf) <= 366 : r.cadence === 'monthly' && daysBetween(r.lastDate, asOf) <= 45;
    const from = addDays(asOf, -USE_WINDOW_DAYS);
    // proof needs the data: a real plan (not a one-off charge) AND statements reaching back the whole window; else just ask
    if (m && active && earliest <= from) {
      const uses = ds.txns.filter((t) => t.dir === 'debit' && t.merchant === m.uses);
      const recent = uses.filter((t) => t.date >= from && t.date <= asOf);
      if (!recent.length) {
        const lastUse = uses.map((t) => t.date).sort().at(-1);
        out.push({ kind: 'membership_no_orders', since: lastUse, title: `${r.merchant}, but no ${m.what} in your statements ${lastUse ? `since ${spokenDate(lastUse)}` : `in ${USE_WINDOW_DAYS} days`}`,
          titleHi: `${r.merchant} चालू है, पर आपके स्टेटमेंट में ${lastUse ? `${spokenDate(lastUse, 'hi')} से` : `${USE_WINDOW_DAYS} दिन से`} कोई ${m.whatHi} नहीं`,
          amount: r.amount, annualCost: r.annualCost, merchant: r.merchant, evidence: r.ids.slice(-1), actionHint: 'ask_if_used' });
        continue;
      }
    }
    // 2. a yearly renewal within 30 days
    if (r.cadence === 'yearly' && r.nextExpected && daysBetween(asOf, r.nextExpected) >= 0 && daysBetween(asOf, r.nextExpected) <= 30) {
      out.push({ kind: 'renewal', deadline: r.nextExpected, title: `${r.merchant} is due to renew around ${spokenDate(r.nextExpected)}, for about ${inr(r.amount)}`, titleHi: `${r.merchant} लगभग ${spokenDate(r.nextExpected, 'hi')} को करीब ${inr(r.amount)} में रिन्यू होगा`,
        amount: r.amount, annualCost: r.annualCost, merchant: r.merchant, evidence: r.ids.slice(-1), actionHint: 'decide' });
    }
  }
  return out;
}

/** Recurring charges to ask "Still using it?" about, most expensive first: not answered, "later" over 7 days ago, or "yes" over 90. */
export function subscriptionsToConfirm(ds: Dataset): Recurring[] {
  const said = ds.subAnswers ?? {}; const asOf = ds.today ?? asOfDate(ds);
  return recurring(ds).filter((r) => (r.category === 'Subscriptions' || r.category === 'Fitness') && r.cadence !== 'once')
    .filter((r) => { const a = said[r.merchant]; return !a || (a.answer === 'later' && daysBetween(a.at.slice(0, 10), asOf) >= 7) || (a.answer === 'yes' && daysBetween(a.at.slice(0, 10), asOf) >= 90); });
}

// ---------- unusual spending ----------
export interface Unusual { kind: 'category_spike' | 'large_txn' | 'new_merchant'; title: string; titleHi: string; amount: Paise; baseline?: Paise; changePct?: number; category: string; month?: string; date?: string; merchant?: string }

export function unusual(ds: Dataset): Unusual[] {
  const pics = monthPictures(ds).filter((p) => p.complete);
  const out: Unusual[] = [];
  if (pics.length >= 2) {
    const cur = pics[pics.length - 1]; const prev = pics.slice(0, -1);
    for (const [cat, v] of Object.entries(cur.byCategory)) {
      if (groupOf(cat) !== 'spend') continue;
      const base = Math.round(sum(prev.map((p) => p.byCategory[cat] ?? 0)) / prev.length);
      const delta = v - base;
      if (base > 0 && delta >= 200000 && v >= base * 1.4) out.push({ kind: 'category_spike', title: `${cat} up ${pct(delta, base)}% in ${monthLabel(cur.key)} vs the earlier average`, titleHi: `${monthName(cur.key, 'hi')} में ${categoryHi(cat)} पर खर्च पहले के औसत से ${pct(delta, base)}% ज़्यादा`, amount: v, baseline: base, changePct: pct(delta, base), category: cat, month: cur.key });
      if (base === 0 && v >= 500000) out.push({ kind: 'category_spike', title: `New spending on ${cat} in ${monthLabel(cur.key)}`, titleHi: `${monthName(cur.key, 'hi')} में ${categoryHi(cat)} पर नया खर्च`, amount: v, baseline: 0, category: cat, month: cur.key });
    }
  }
  const asOf = asOfDate(ds);
  const recentFrom = addDays(asOf, -60);
  const recIds = new Set(recurring(ds).filter((r) => r.cadence === 'monthly').flatMap((r) => r.ids));
  for (const t of ds.txns) {
    if (t.dir !== 'debit' || t.date < recentFrom || recIds.has(t.id)) continue;
    if (groupOf(t.category ?? 'Other') !== 'spend' || t.category === 'Rent') continue;
    if (t.amount >= 500000) out.push({ kind: 'large_txn', title: `${t.merchant} ₹${groupIndian(Math.round(t.amount / 100))} on ${spokenDate(t.date)}`, titleHi: `${spokenDate(t.date, 'hi')} को ${t.merchant} ₹${groupIndian(Math.round(t.amount / 100))}`, amount: t.amount, category: t.category ?? 'Other', date: t.date, merchant: t.merchant });
  }
  // A subscription-type merchant seen for the first time in the last 30 days.
  const first = new Map<string, string>();
  for (const t of [...ds.txns].sort((a, b) => a.date.localeCompare(b.date))) if (t.dir === 'debit' && !first.has(t.merchant ?? '')) first.set(t.merchant ?? '', t.date);
  for (const t of ds.txns) {
    if (t.dir === 'debit' && t.category === 'Subscriptions' && first.get(t.merchant ?? '') === t.date && daysBetween(t.date, asOf) <= 30 && !out.some((u) => u.merchant === t.merchant))
      out.push({ kind: 'new_merchant', title: `New subscription charge: ${t.merchant}`, titleHi: `नया सब्सक्रिप्शन चार्ज: ${t.merchant}`, amount: t.amount, category: 'Subscriptions', date: t.date, merchant: t.merchant });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

// ---------- upcoming dues ----------
export interface Due { date: string; title: string; titleHi: string; amount: Paise; kind: 'emi' | 'card' | 'premium' | 'subscription' | 'bill'; source: string; fromBank: boolean; note?: string }

export function upcoming(ds: Dataset, days = 21): Due[] {
  const asOf = asOfDate(ds); const until = addDays(asOf, days);
  const out: Due[] = [];
  for (const l of ds.loans) {
    const st = loanStatus(l, asOf);
    if (st.nextEmiDate && st.nextEmiDate > asOf && st.nextEmiDate <= until) out.push({ date: st.nextEmiDate, title: `${l.lender} EMI`, titleHi: `${l.lender} की EMI`, amount: l.emi, kind: 'emi', source: l.file, fromBank: true });
    // EMI dates that fall within the window but were already debited (asOf on the EMI date) are skipped by the > asOf check.
  }
  // each card's latest bill, matched to its own payments (cardBills): paid only when the whole bill is, so paying just the
  // minimum no longer hides it, and one card's payment no longer clears another's reminder (D-092)
  for (const b of cardBills(ds, asOf)) {
    if (b.dueDate < asOf || b.dueDate > until || b.status === 'paid_full') continue;
    out.push({ date: b.dueDate, title: 'Credit card bill', titleHi: 'क्रेडिट कार्ड बिल', amount: b.totalDue - b.paid, kind: 'card', source: b.file, fromBank: true, note: b.paid > 0 ? `₹${Math.round(b.paid / 100)} paid so far` : `minimum due ₹${Math.round(b.minDue / 100)}` });
  }
  for (const p of ds.policies) {
    const d = nextDueDate(p, asOf);
    if (d && d > asOf && d <= until) out.push({ date: d, title: `${p.insurer} premium (${p.kind})`, titleHi: `${p.insurer} प्रीमियम`, amount: p.premium, kind: 'premium', source: p.file, fromBank: true });
  }
  // an EMI or premium a paper already gives is not listed twice; one seen only in the statements is due as much as any bill (D-186)
  const word = (x: string) => x.toLowerCase().split(' ')[0];
  const onPaper = (r: { category: string; merchant: string; amount: Paise }) => ds.policies.some((p) => word(r.merchant) === word(p.insurer))
    || ds.loans.some((l) => word(r.merchant) === word(l.lender) || (r.category === 'Loan EMI' && Math.abs(l.emi - r.amount) <= 100));
  for (const r of recurring(ds)) {
    if (!r.nextExpected || r.nextExpected <= asOf || r.nextExpected > until) continue;
    if (r.category === 'Cash withdrawal' || onPaper(r)) continue;
    const price = ds.notices.find((n) => n.kind === 'price_change' && String(n.data.merchant).toLowerCase() === r.merchant.toLowerCase() && String(n.data.effective) <= r.nextExpected!);
    const amount = price ? Number(price.data.newPrice) : r.amount;
    const kind: Due['kind'] = r.category === 'Loan EMI' ? 'emi' : r.category === 'Insurance' ? 'premium' : r.category === 'Subscriptions' || r.category === 'Fitness' ? 'subscription' : 'bill';
    const title = kind === 'emi' ? `${r.merchant} EMI` : kind === 'premium' ? `${r.merchant} premium` : r.merchant === 'Person-to-person' ? r.category : kind === 'bill' && r.category !== r.merchant ? `${r.category}: ${r.merchant}` : r.merchant;
    const titleHi = kind === 'emi' ? `${r.merchant} की EMI` : kind === 'premium' ? `${r.merchant} प्रीमियम` : r.merchant === 'Person-to-person' ? categoryHi(r.category) : kind === 'bill' && r.category !== r.merchant ? `${categoryHi(r.category)}: ${r.merchant}` : r.merchant;
    out.push({ date: r.nextExpected, title, titleHi, amount, kind, source: 'recurring pattern in statements', fromBank: r.account.startsWith('bank:'), note: price ? `new price from ${price.data.effective}` : undefined });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- balances, cash flow, emergency fund ----------
export interface BankHeld { account: string; label: string; balance: Paise | null; date: string; deposit: Paise }
/** What each bank account held at the end of its own statements; null when no balance is printed. The statement's own closing
 *  balance comes first: rows of one day may be listed newest first. `deposit` is the linked deposit that same statement prints, else 0. */
export function bankHeld(ds: Dataset): BankHeld[] {
  const ids = new Set([...ds.accounts.filter((a) => a.kind === 'bank').map((a) => a.id), ...ds.txns.filter((t) => t.account.startsWith('bank:')).map((t) => t.account)]);
  return [...ids].map((id) => {
    const mine = ds.accounts.filter((a) => a.id === id), closed = mine.filter((a) => a.closing !== undefined).sort((x, y) => (x.closingDate ?? '').localeCompare(y.closingDate ?? '')).at(-1);
    const last = ds.txns.filter((t) => t.account === id && t.balance !== undefined).sort((x, y) => x.date.localeCompare(y.date)).at(-1);
    const label = mine[0]?.label ?? `Bank account ••${id.split(':')[1] ?? ''}`;
    if (closed && (!last || (closed.closingDate ?? '') >= last.date)) return { account: id, label, balance: closed.closing!, date: closed.closingDate ?? '', deposit: closed.linkedDeposit ?? 0 };
    return last ? { account: id, label, balance: last.balance!, date: last.date, deposit: 0 } : { account: id, label, balance: null, date: '', deposit: 0 };
  });
}

/** The bank money of every account added, linked deposits included (D-168); the date is the newest of their balances. It used to be the one account
 *  whose statement ended last, so a second account's money was left out of the starter buffer and the emergency fund. */
export function latestBankBalance(ds: Dataset): { balance: Paise; date: string } | null {
  const held = bankHeld(ds).filter((h) => h.balance !== null);
  return held.length ? { balance: sum(held.map((h) => h.balance! + h.deposit)), date: held.map((h) => h.date).sort().at(-1)! } : null;
}

export function nextSalaryDate(ds: Dataset): string | null {
  const sal = ds.txns.filter((t) => t.category === 'Salary').map((t) => t.date).sort();
  return sal.length ? addMonths(sal[sal.length - 1], 1) : null;
}

export function cashflowCheck(ds: Dataset) {
  const bal = latestBankBalance(ds);
  const asOf = asOfDate(ds);
  const salary = nextSalaryDate(ds);
  const horizon = salary ? Math.max(1, daysBetween(asOf, salary)) : 21;
  const dues = upcoming(ds, horizon).filter((d) => d.fromBank && (!salary || d.date < salary));
  const duesTotal = sum(dues.map((d) => d.amount));
  return { balance: bal?.balance ?? null, balanceDate: bal?.date ?? null, nextSalary: salary, dues, duesTotal, balanceAfterDues: bal ? bal.balance - duesTotal : null, note: 'Day-to-day spending (food, cabs, groceries) is not included in the dues.' };
}

// The old emergencyFund() lived here: the bank balance alone ÷ every outflow. Removed in D-112 so nothing can use that
// definition again; the starter buffer and the emergency fund are starterBuffer() and safetyNet() in ./essentials.

// ---------- credit ----------
export function creditView(ds: Dataset) {
  const c = ds.credit;
  if (!c) return null;
  const card = ds.accounts.find((a) => a.kind === 'card');
  const lastStmt = [...ds.cardStatements].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const limit = lastStmt?.limit ?? card?.limit;
  const utilLatest = lastStmt && limit ? pct(lastStmt.totalDue, limit) : null;
  const asOf = asOfDate(ds);
  const recentEnq = c.enquiries.filter((e) => daysBetween(e.date, asOf) <= 90);
  return {
    score: c.score, asOf: c.asOf, previousScore: c.previousScore ?? null, change: c.previousScore ? c.score - c.previousScore : null,
    utilisationReported: c.utilisationPct ?? null, utilisationPrevious: c.previousUtilisationPct ?? null,
    utilisationLatestStatement: utilLatest, latestStatementDate: lastStmt?.periodEnd ?? null,
    enquiriesLast90Days: recentEnq, factors: c.factors,
    latePayments: c.accounts.filter((a) => /\b30|60|90\b/.test(a.dpd) && /past due/i.test(a.dpd)).map((a) => `${a.lender}: ${a.dpd}`),
    steps: [
      'Pay the full card bill before the statement date, not just the due date, so a lower balance is reported.',
      'Avoid new loan or card applications for a few months; each one adds a hard enquiry.',
      'Keep every EMI and card payment on time; one 30-day delay stays on the report for years.',
    ],
  };
}

export const categoryHi = (c: string) => CATEGORIES[c]?.hi ?? c;
export { annualPremium };
