// After all files are read: categorise, borrow categories for terse SMS rows, and check documents against each other
// (card payments vs bank debits, EMIs vs loan terms, premiums vs policies). Pure: runs on the phone and the server.
import type { Check, Dataset, Txn } from '../types';
import { categorizeAll, upiParts } from '../finance/categorize';
import { cutNotes, samePayee } from '../finance/cutNotes';
import { loanStatus } from '../finance/loans';
import { annualPremium } from '../finance/insurance';
import { daysBetween } from '../dates';
import { inr } from '../money';
import { BILL_PAY, isPurchase, merchantKey } from '../finance/cards';

/** Categorise, learn categories for terse SMS narrations from history, and run cross-document checks. */
export function finalise(ds: Dataset) {
  ds.txns = categorizeAll(ds.txns.map((t) => ({ ...t, category: undefined, merchant: undefined, matched: undefined })));
  // "UPI/RAJESH KUMAR" in an SMS: inherit the category of an earlier statement row with the same amount whose narration contains that counterparty.
  for (const t of ds.txns) {
    if (t.source !== 'sms' || !['Other', 'Other income', 'Unsorted money in', 'From people'].includes(t.category ?? '')) continue;
    const token = t.desc.split('/').pop()?.trim().toLowerCase() ?? '';
    if (token.length < 4) continue;
    const prior = ds.txns.find((p) => p !== t && p.source !== 'sms' && p.amount === t.amount && p.dir === t.dir && p.desc.toLowerCase().includes(token));
    if (prior) { t.category = prior.category; t.merchant = prior.merchant; }
  }
  ds.txns.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  samePayee(ds); // before regularPayments: a bill paid monthly is insurance, not "the same person every month"
  ownTransfers(ds); // before regularPayments: money sent to yourself every month is not a regular payment
  ownAccounts(ds); // after ownTransfers, which proves which UPI IDs are yours
  regularPayments(ds);
  cutNotes(ds);
  regularIncome(ds);
  cardRefunds(ds);
  cardPayments(ds);
  cardMoneyBack(ds);
  crossChecks(ds);
}

/** After the payment checks: a credit on a card from a merchant that is still read as income is money back (a refund or a
 *  reversal whose purchase is on an older statement), never income (D-096: a travel refund on an ICICI statement). */
function cardMoneyBack(ds: Dataset) {
  for (const t of ds.txns) {
    if (!t.account.startsWith('card:') || t.dir !== 'credit' || t.category !== 'Other income' || PAYMENT_WORDS.test(t.desc)) continue;
    const k = merchantKey(t); if (k && BILL_PAY.has(k)) continue;
    t.category = 'Refund';
  }
}

/** On a card, the bill payment is a credit ("BPPY CC PAYMENT…", "BBPS…", "NEFT…") that the word rules may read as income
 *  (found on a real HDFC card statement, 28 Oct). On a card account, a credit worded like a payment that isn't cashback
 *  or a refund IS the bill payment. Unworded credits are re-labelled only when they add up, to the paisa, to the payments
 *  total the statement prints (some cards print one combined Payments/Credits figure, so that alone can't be used). */
/** A credit on a card from a merchant you bought from before (same merchant, within a year, at least as much) is a refund,
 *  whatever the narration says: "TRAVELCO GROUP PRIVATE LIMITED" crediting part of an earlier booking (D-092). Labelled before
 *  the payment check below, which on cards printing one combined Payments/Credits figure would otherwise call it a payment. */
function cardRefunds(ds: Dataset) {
  for (const t of ds.txns) {
    if (!t.account.startsWith('card:') || t.dir !== 'credit' || ['Cashback', 'Refund', 'Card bill payment'].includes(t.category ?? '') || PAYMENT_WORDS.test(t.desc)) continue;
    const k = merchantKey(t); if (!k || BILL_PAY.has(k)) continue; // a credit from CRED, BillDesk, Paytm… is a payment
    // only a spending debit on a card can be the purchase: never a bank-side debit or a bill payment (review, 8 Nov)
    const bought = ds.txns.some((p) => isPurchase(p) && p.date <= t.date && daysBetween(p.date, t.date) <= 365 && p.amount >= t.amount && merchantKey(p) === k);
    if (bought) t.category = 'Refund';
  }
}
const PAYMENT_WORDS = /\b(bppy|bbps|payment|paymt|pymt|neft|imps|upi|autopay|auto ?debit|net ?banking|netbanking|thank you)\b/i;
function cardPayments(ds: Dataset) {
  const label = (t: Txn) => { if (t.category !== 'Card bill payment') { t.category = 'Card bill payment'; t.merchant = undefined; t.matched = 'card_payment'; } };
  const notCb = (t: Txn) => !['Cashback', 'Refund', 'Card bill payment'].includes(t.category ?? '');
  for (const t of ds.txns) if (t.account.startsWith('card:') && t.dir === 'credit' && notCb(t) && PAYMENT_WORDS.test(t.desc)) label(t);
  for (const s of ds.cardStatements) {
    if (!(s.payments > 0) || s.creditsInPayments) continue; // ICICI's total counts refunds too: adding up proves nothing (D-096: a travel refund was read as a bill payment)
    const credits = ds.txns.filter((t) => t.account === s.account && t.dir === 'credit' && t.sourceFile === s.file);
    const sum = (xs: Txn[]) => xs.reduce((a, t) => a + t.amount, 0);
    const paid = credits.filter((t) => t.category === 'Card bill payment');
    if (sum(paid) === s.payments) continue;
    const others = credits.filter(notCb), refunds = credits.filter((t) => t.category === 'Refund');
    // some cards print payments alone, some payments and credits together (ICICI): either total, to the paisa
    const cashback = credits.filter((t) => t.category === 'Cashback');
    // printed payments may include refunds (ICICI) and cashback (HDFC)
    const totals = [0, sum(refunds), sum(cashback), sum(refunds) + sum(cashback)].map((x) => sum(paid) + sum(others) + x);
    if (others.length && totals.includes(s.payments)) others.forEach(label);
  }
}

/** The 12-digit reference both banks print for one UPI or IMPS payment, from the row's own column or its text. */
const bankRefs = (t: Txn) => [...(t.desc.match(/(?<!\d)\d{12}(?!\d)/g) ?? []), ...(t.ref && /^\d{12}$/.test(t.ref) ? [t.ref] : [])];
const UNPLACED = new Set(['Paid to people', 'Shops & businesses', 'Other']);

/** Money moved between two bank accounts that are both added (D-168): the same reference and amount leaves one and reaches the other,
 *  so it is neither spending nor income. What it was for ("lic" in the note) belongs to the payment that follows. When that payment, of
 *  exactly the same amount and within 3 days, has no category of its own, it takes the transfer's; otherwise the money would lose its name. */
export function ownTransfers(ds: Dataset) {
  const bank = ds.txns.filter((t) => t.account.startsWith('bank:')), into = new Map<string, Txn[]>(), used = new Set<Txn>();
  for (const t of bank) if (t.dir === 'credit') for (const r of bankRefs(t)) into.set(r, [...(into.get(r) ?? []), t]);
  if (!into.size) return;
  for (const out of bank) {
    if (out.dir !== 'debit') continue;
    const back = bankRefs(out).flatMap((r) => into.get(r) ?? []).find((c) => !used.has(c) && c.account !== out.account && c.amount === out.amount && Math.abs(daysBetween(out.date, c.date)) <= 3);
    if (!back) continue;
    used.add(back);
    const purpose = out.category;
    for (const t of [out, back]) { t.category = 'Self transfer'; t.matched = 'own_transfer'; }
    if (!purpose || UNPLACED.has(purpose) || purpose === 'Self transfer') continue;
    const next = bank.filter((t) => t.account === back.account && t.dir === 'debit' && t.amount === back.amount && t.matched !== 'own_transfer' && daysBetween(back.date, t.date) >= 0 && daysBetween(back.date, t.date) <= 3);
    if (next.length === 1 && UNPLACED.has(next[0].category ?? '')) next[0].category = purpose; // two payments of that amount: can't tell which, so neither
  }
}

/** Money sent to, or received from, your own account at a bank that isn't added (D-188): neither spending nor income. Two proofs count: the
 *  statement prints the holder's own full name as the other side (Txn.own, set by the reader), or the UPI ID is one already seen on your own
 *  money, there or in a matched transfer. A name the bank cuts short ("RAVI K") proves nothing. A payment whose note says what it was
 *  for (rent, a card bill) keeps that: the money was spent, only from the other account. */
export function ownAccounts(ds: Dataset) {
  const idOf = (t: Txn) => {
    const h = upiParts(t.desc)?.handle ?? '', local = h.split('@')[0].replace(/-\d$/, '');
    if (/^[6-9]\d{9}$/.test(local)) return local; // a phone number is one person on every app, and SBI's 10 letters hold it whole
    return h.includes('@') && !h.includes('*') && !/^\s*UPI\//i.test(t.desc) ? h : null; // any other ID only where the bank prints it in full
  };
  const mine = new Set(ds.txns.filter((t) => t.own || t.matched === 'own_transfer').map(idOf).filter((x): x is string => !!x));
  for (const t of ds.txns) {
    if (!t.account.startsWith('bank:') || !(t.own || mine.has(idOf(t) ?? ''))) continue;
    if (t.dir === 'debit' ? UNPLACED.has(t.category ?? '') : ['From people', 'Unsorted money in'].includes(t.category ?? '')) t.category = 'Self transfer';
  }
}

/** Rent to a landlord, the maid, tuition: the same payee, about the same amount (±10%), once a month for 2+ months in a row, is a
 *  regular payment (a fixed cost), not unsorted spending (D-078). Only payees no rule placed; ₹500 and up. */
export function regularPayments(ds: Dataset) {
  const by = new Map<string, Txn[]>();
  for (const t of ds.txns) {
    if (t.dir !== 'debit' || !['Paid to people', 'Other'].includes(t.category ?? '') || t.amount < 50000) continue;
    const k = `${t.account}|${(t.merchant ?? '').trim().toLowerCase()}`;
    if ((t.merchant ?? '').trim().length < 3) continue;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  for (const xs of by.values()) for (const t of monthlySame(xs)) t.category = 'Regular payments';
}

/** The same sender, about the same amount (±10%), once a month for 2+ months in a row, is income even when no word says so: a salary
 *  worded "NEFT CR-…-INFOSYS-…" (D-158). Not for people: UPI and IMPS are how people pay each other, and a monthly one may be a flatmate's share of the rent. */
export function regularIncome(ds: Dataset) {
  const by = new Map<string, Txn[]>();
  for (const t of ds.txns) {
    if (t.dir !== 'credit' || t.category !== 'Unsorted money in' || t.amount < 50000 || /\bcash\b|\bcdm\b|^\s*(imps|upi)\b|\bimps\b|\bm(r|rs|s)\b/i.test(t.desc)) continue;
    const who = t.desc.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/\d/.test(w) && !/^(neft|imps|rtgs|upi|transfer|from|the|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)$/.test(w)).join(' ');
    if (who.length < 3) continue;
    const k = `${t.account}|${who}`;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  for (const xs of by.values()) for (const t of monthlySame(xs)) t.category = 'Other income';
}

/** The rows of about the same amount (±10% of the middle one), when they fall once a month in 2+ months in a row; else none. */
function monthlySame(xs: Txn[]): Txn[] {
  const amts = xs.map((t) => t.amount).sort((a, b) => a - b), med = amts[Math.floor(amts.length / 2)];
  const same = xs.filter((t) => Math.abs(t.amount - med) <= med * 0.1);
  const months = [...new Set(same.map((t) => t.date.slice(0, 7)))].sort();
  const mi = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7));
  const consecutive = months.every((k, i) => i === 0 || mi(k) - mi(months[i - 1]) === 1); // Aug and Dec is not "every month"
  return months.length >= 2 && consecutive && same.length === months.length ? same : [];
}

function crossChecks(ds: Dataset) {
  const checks: Check[] = [];
  const asOf = ds.txns.map((t) => t.date).sort().at(-1) ?? '';
  // 1. Card bill paid from the bank = payment received on the card statement (±3 days). A bank debit of exactly that
  //    amount in that window IS the bill payment, whatever its narration says ("UPI/CRED…", "IB BILLPAY…"): it is
  //    re-labelled so it isn't counted as spending on top of the card's own purchases (the double count).
  const used = new Set<Txn>();
  for (const s of ds.cardStatements) {
    const cardPay = ds.txns.filter((t) => t.account === s.account && t.category === 'Card bill payment' && t.dir === 'credit' && t.date >= s.periodStart && t.date <= s.periodEnd);
    for (const p of cardPay) {
      const near = (t: Txn) => t.account.startsWith('bank:') && t.dir === 'debit' && t.matched !== 'own_transfer' && t.amount === p.amount && !used.has(t) && Math.abs(daysBetween(t.date, p.date)) <= 3;
      let bankSide = ds.txns.find((t) => near(t) && t.category === 'Card bill payment');
      if (!bankSide) {
        const cands = ds.txns.filter(near);
        if (cands.length === 1) { bankSide = cands[0]; bankSide.category = 'Card bill payment'; bankSide.merchant = undefined; bankSide.matched = 'card_payment'; } // only an unambiguous match is re-labelled
      }
      if (bankSide) used.add(bankSide);
      const bankCovers = ds.txns.some((t) => t.account.startsWith('bank:') && t.date <= p.date) && ds.txns.some((t) => t.account.startsWith('bank:') && t.date >= p.date && t.source === 'bank_statement');
      if (bankCovers) checks.push({ id: 'card_payment_match', label: `Card payment ${p.date} matches a bank debit`, ok: !!bankSide, detail: bankSide ? `${inr(p.amount)} on ${bankSide.date}${bankSide.matched === 'card_payment' ? ' (matched by amount and date)' : ''}` : `no bank debit of ${inr(p.amount)} near ${p.date}` });
    }
  }
  // 2. Loans: stated EMI matches the terms; bank EMI debits equal the stated EMI.
  for (const l of ds.loans) {
    const st = loanStatus(l, asOf);
    checks.push({ id: 'emi_terms', label: `${l.lender}: stated EMI matches principal, rate and tenure`, ok: st.emiMatchesTerms, detail: `stated ${inr(l.emi, 'auto')}` });
    const key = l.lender.split(' ')[0].toLowerCase();
    const debits = ds.txns.filter((t) => t.dir === 'debit' && t.category === 'Loan EMI' && t.desc.toLowerCase().includes(key));
    if (debits.length) checks.push({ id: 'emi_debits', label: `${l.lender}: ${debits.length} EMI debits in the bank data equal the stated EMI`, ok: debits.every((t) => t.amount === l.emi), detail: debits.filter((t) => t.amount !== l.emi).map((t) => `${t.date} ${inr(t.amount, 'auto')}`).join(', ') || 'all match' });
    // 3. Credit report balance vs computed outstanding (±1%).
    const rep = ds.credit?.accounts.find((a) => a.lender && l.lender.toLowerCase().includes(a.lender.toLowerCase().split(' ')[0]) && a.balance !== undefined);
    if (rep && ds.credit) {
      const comp = loanStatus(l, ds.credit.asOf).outstanding;
      checks.push({ id: 'bureau_balance', label: `${l.lender}: credit report balance vs amortisation`, ok: Math.abs(comp - rep.balance!) <= comp * 0.01, detail: `report ${inr(rep.balance!)} vs computed ${inr(comp)}` });
    }
  }
  // 4. Policy premiums seen in the bank data equal the policy's premium.
  for (const p of ds.policies) {
    const key = p.insurer.split(' ')[0].toLowerCase();
    const debits = ds.txns.filter((t) => t.dir === 'debit' && t.category === 'Insurance' && t.desc.toLowerCase().includes(key));
    if (debits.length) checks.push({ id: 'premium_debits', label: `${p.insurer}: premium debits equal the policy premium`, ok: debits.every((t) => t.amount === p.premium), detail: `${debits.length} debit(s); policy ${inr(p.premium)} (${inr(annualPremium(p))}/yr)` });
  }
  if (checks.length) ds.log.push({ file: '(all documents)', kind: 'cross-check', parser: 'rule', ok: checks.every((c) => c.ok), summary: `${checks.filter((c) => c.ok).length}/${checks.length} cross-document checks pass`, checks });
}

