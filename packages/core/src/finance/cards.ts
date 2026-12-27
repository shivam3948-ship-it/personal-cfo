// Credit cards beyond "the bill adds up" (D-092, 8 Nov): where each card's latest bill stands, how much of the limit it
// uses, and which refunds go with which purchase. Asked for by the owner after comparing Munim with his Spend Analyser
// reports on two real card statements. Pure and deterministic: every figure is computed here, never by a model.
import type { CardStatement, Dataset, Paise, Txn } from '../types';
import { groupOf, merchantOf } from './categorize';

const RUPEE = 100; // paise: banks round the printed total to the rupee

export type BillStatus =
  | 'paid_full'    // payments at least the total due, by the due date
  | 'paid_min'     // at least the minimum, less than the total: interest on the whole bill, and new purchases lose their free days
  | 'paid_part'    // something, but less than the minimum: a late fee too
  | 'due'          // due date still ahead and no payment seen yet
  | 'not_seen'     // due date passed; your bank statements cover it, but no payment to this card is in them (it may have gone
                   //   from an account you didn't add, or through an app like CRED that the bank names differently)
  | 'unknown';     // due date passed, but your statements stop before it: can't tell
// No "missed": the bill shown is always the card's newest, so no later statement of that card can prove a payment didn't happen
// (an SMS purchase after the due date isn't proof either). A bill left unpaid shows on the next statement as carried-over debt,
// which the advice engine already flags (review, 8 Nov).
export interface CardBill {
  account: string; last4: string; file: string; periodEnd: string; dueDate: string;
  totalDue: Paise; minDue: Paise; paid: Paise; status: BillStatus;
  /** the due date is behind the last day your statements cover: interest and fees can only be said after this (review, 8 Nov) */
  pastDue: boolean;
  limit?: Paise; available?: Paise;
  /** the bill as a share of the limit, one decimal (from the statement's own limit; missing when it doesn't print one) */
  usedPct?: number;
}

/** CRED's own bill-payment line: it never says which card was paid. */
const VIA_CRED = /\bcred[ .]club\b/i;
const near = (a: string, b: string, n: number) => Math.abs(Date.parse(a) - Date.parse(b)) <= n * 86_400_000;
/** A card bill paid from the bank that no added card statement accounts for: what the card bought is in no statement, so the payment is
 *  the only sign of money that has gone. It isn't spending by category, but it is never "left" or "saved" either (D-160). A statement
 *  accounts for it when it shows the payment coming in, or the amount is its total or minimum due; a line that isn't CRED's may also
 *  be a part payment of a bill then due. */
export function billWithoutStatement(ds: Dataset, t: Txn): boolean {
  if (!t.account.startsWith('bank:') || t.dir !== 'debit' || t.category !== 'Card bill payment') return false;
  if (t.matched === 'card_payment') return false;
  return !ds.cardStatements.some((s) => {
    if (ds.txns.some((c) => c.account === s.account && c.dir === 'credit' && c.amount === t.amount && near(c.date, t.date, 3))) return true;
    if (t.date < s.periodEnd || t.date > s.dueDate && !near(t.date, s.dueDate, 30)) return false;
    if (Math.abs(t.amount - s.totalDue) <= RUPEE || Math.abs(t.amount - s.minDue) <= RUPEE) return true;
    return !VIA_CRED.test(t.desc) && t.amount <= s.totalDue && t.date <= s.dueDate;
  });
}

/** Payments to this card after the statement and by its due date: the card's own credits (a later statement shows them), else
 *  bank debits labelled as card bill payments. A bank payment is credited to this card only when it fits it: the same amount
 *  as its total or minimum due (to the rupee), or this is the only card bill falling due in that window. CRED's line never says
 *  which card it paid, so it always has to fit (D-160). */
function paidTowards(s: CardStatement, ds: Dataset, due: CardStatement[]): Paise {
  const inWindow = (t: Txn) => t.date >= s.periodEnd && t.date <= s.dueDate && t.category === 'Card bill payment'; // a payment on the statement day counts
  const own = ds.txns.filter((t) => t.account === s.account && t.dir === 'credit' && inWindow(t));
  if (own.length) return own.reduce((a, t) => a + t.amount, 0);
  const bank = ds.txns.filter((t) => t.account.startsWith('bank:') && t.dir === 'debit' && inWindow(t));
  const fits = (t: Txn) => Math.abs(t.amount - s.totalDue) <= RUPEE || Math.abs(t.amount - s.minDue) <= RUPEE;
  const others = due.filter((o) => o !== s && o.dueDate >= s.periodEnd && o.periodEnd <= s.dueDate);
  const mine = bank.filter((t) => fits(t) || (!others.length && !VIA_CRED.test(t.desc)));
  return mine.reduce((a, t) => a + t.amount, 0);
}

/** The latest bill of every card, newest due date first. `asOf` is the last day your statements cover; `today` (the phone's
 *  date, when later) decides whether the due date has passed, so an old statement never says "pay by 5 Nov" on 8 Nov. */
export function cardBills(ds: Dataset, asOf: string, today?: string): CardBill[] {
  const now = today && today > asOf ? today : asOf;
  const latest = new Map<string, CardStatement>();
  for (const s of ds.cardStatements) { if (!s.dueDate) continue; const p = latest.get(s.account); if (!p || s.periodEnd > p.periodEnd) latest.set(s.account, s); }
  const due = [...latest.values()];
  const bankTo = ds.txns.filter((t) => t.account.startsWith('bank:') && t.source !== 'sms').reduce( // statements only: an SMS isn't a full record
   (m, t) => (t.date > m ? t.date : m), '');
  return due.map((s): CardBill => {
    const paid = s.totalDue <= 0 ? 0 : paidTowards(s, ds, due);
    const status: BillStatus = s.totalDue <= 0 || paid >= s.totalDue - RUPEE ? 'paid_full'
      : paid > 0 ? (paid >= s.minDue - RUPEE ? 'paid_min' : 'paid_part')
      : s.dueDate >= now ? 'due' : bankTo >= s.dueDate ? 'not_seen' : 'unknown';
    const limit = s.limit ?? ds.accounts.find((x) => x.id === s.account)?.limit;
    const usedPct = limit && limit > 0 ? Math.round((Math.max(0, s.totalDue) / limit) * 1000) / 10 : undefined;
    return { account: s.account, last4: s.account.split(':')[1] ?? '', file: s.file, periodEnd: s.periodEnd, dueDate: s.dueDate, totalDue: s.totalDue, minDue: s.minDue, paid, status, pastDue: s.dueDate < now,
      ...(limit ? { limit } : {}), ...(s.available !== undefined ? { available: s.available } : {}), ...(usedPct !== undefined ? { usedPct } : {}) };
  }).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
}

// ---- refunds ----
export type RefundKind = 'full' | 'partial' | 'none';
export interface RefundMatch { credit: Txn; kind: RefundKind; purchase?: Txn }

const STOP = new Set(['pvt', 'ltd', 'private', 'limited', 'india', 'the', 'www', 'com', 'group', 'online', 'services', 'technologies', 'payments', 'retail', 'store', 'stores',
  'sri', 'shri', 'shree', 'sree', 'new', 'jai', 'om']); // generic first words: "SHREE GANESH STORES" ≠ "SHREE BALAJI FUEL"
/** The merchant's first meaningful word: "TRAVELCO GROUP PVT LTD" and "Travelco Group Private Limited" are both "travelco". */
export function merchantKey(t: Txn): string {
  const words = (t.merchant || merchantOf(t.desc)).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
  return words[0] ?? '';
}
const NOT_REFUND = new Set(['Card bill payment', 'Cashback', 'Salary', 'Interest', 'Self transfer', 'Family support']);
/** Rails that only pay bills: a credit from one is a payment, never a refund (review, 8 Nov). Amazon, Paytm and PhonePe are
 *  not here: they are also the shops refunds most often come from, and their bill payments are worded as payments. */
export const BILL_PAY = new Set(['cred', 'billdesk', 'bbps', 'bharatbillpay']);
/** What a refund can reverse: a spending debit (any account; the same account is preferred), never a bill payment or transfer. */
export const isPurchase = (t: Txn) => t.dir === 'debit' && groupOf(t.category ?? 'Other') === 'spend' && !BILL_PAY.has(merchantKey(t));
/** A credit that gives money back for a purchase: anything labelled Refund, and any other credit on a card that isn't the
 *  bill payment or cashback (a merchant crediting a card is a refund, whatever the narration says). */
export const isRefundCredit = (t: Txn) => t.dir === 'credit' && !BILL_PAY.has(merchantKey(t)) && (t.category === 'Refund' || (t.account.startsWith('card:') && !NOT_REFUND.has(t.category ?? '')));

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
/** Each refund with the purchase it most likely reverses: the same merchant, before it and within a year. The same amount is a
 *  full refund (each purchase used once); otherwise the nearest larger purchase is a likely part refund (a partial
 *  cancellation can't be proved from statements, so it is said as "probably"); none found is said as none. */
export function matchRefunds(ds: Dataset): RefundMatch[] {
  const credits = ds.txns.filter(isRefundCredit).sort((a, b) => a.date.localeCompare(b.date));
  const used = new Set<string>();
  return credits.map((c): RefundMatch => {
    const k = merchantKey(c);
    if (!k) return { credit: c, kind: 'none' };
    const pool = ds.txns.filter((t) => isPurchase(t) && !used.has(t.id) && t.date <= c.date && days(t.date, c.date) <= 365 && t.amount >= c.amount && merchantKey(t) === k)
      .sort((a, b) => Number(b.account === c.account) - Number(a.account === c.account) || b.date.localeCompare(a.date));
    const exact = pool.find((t) => t.amount === c.amount);
    if (exact) { used.add(exact.id); return { credit: c, kind: 'full', purchase: exact }; }
    const part = pool.length ? [...pool].sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date))[0] : undefined;
    return part ? { credit: c, kind: 'partial', purchase: part } : { credit: c, kind: 'none' };
  });
}
