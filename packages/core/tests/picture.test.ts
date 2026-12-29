import { describe, expect, it } from 'vitest';
import * as picture from '@core/finance/picture';
import { cashflowCheck, coverage, creditView, duplicates, latestBankBalance, leaks, monthPictures, recurring, subscriptionsToConfirm, unusual, upcoming } from '@core/finance/picture';
import { emailToNotice } from '@core/ingest/parsers';
import { groupOf } from '@core/finance/categorize';
import { pct } from '@core/money';
import { demo, demoWithPapers } from './helpers';

describe('money picture', () => {
  it('months: Jul–Sep complete, Oct partial; subtotals reconcile to totals', async () => {
    const ds = await demo();
    expect(coverage(ds).map((c) => [c.key, c.complete])).toEqual([['2026-07', true], ['2026-08', true], ['2026-09', true], ['2026-10', false]]);
    for (const m of monthPictures(ds)) {
      const out = Object.entries(m.byCategory).filter(([k]) => groupOf(k) !== 'income').reduce((s, [, v]) => s + v, 0);
      expect(out).toBe(m.spend + m.committed);
      expect(m.surplus).toBe(m.income - m.spend - m.committed);
      expect(m.saved).toBe(m.surplus + (m.byCategory.Investments ?? 0)); // money invested is saved, not spent (D-144)
      expect(m.savingsRatePct).toBe(pct(m.saved, m.income));
      // salary + bank interest is income; cashback and refunds are not (interest became income on 22 Oct, docs/42)
      expect(m.income).toBe(14500000 + (m.byCategory.Interest ?? 0));
      expect(m.byCategory.Cashback).toBeUndefined();
    }
  });
  it('card bill payments and self-transfers are excluded from spend (no double count)', async () => {
    const ds = await demo();
    const sep = monthPictures(ds).find((m) => m.key === '2026-09')!;
    expect(sep.byCategory['Card bill payment']).toBeUndefined();
    expect(sep.byCategory['Self transfer']).toBeUndefined();
    const billPaid = ds.txns.find((t) => t.date === '2026-09-22' && t.category === 'Card bill payment' && t.account.startsWith('bank:'))!;
    expect(sep.nonSpendExcluded).toBeGreaterThanOrEqual(billPaid.amount);
  });
  it('refunds net against the original category', async () => {
    const ds = await demo();
    const aug = monthPictures(ds).find((m) => m.key === '2026-08')!;
    const myntra = ds.txns.filter((t) => t.merchant === 'Myntra');
    expect(myntra.length).toBe(2);
    const shopping = ds.txns.filter((t) => t.date >= '2026-08-01' && t.date <= '2026-08-31' && t.category === 'Shopping').reduce((s, t) => s + t.amount, 0);
    expect(aug.byCategory.Shopping).toBe(shopping - 129900);
  });
  it('finds the duplicate Netflix debit and the bank charges, nothing only an email could show (D-153), and never calls the gym unused (D-146)', async () => {
    const ds = await demo();
    expect(duplicates(ds)).toEqual([expect.objectContaining({ merchant: 'Netflix', date: '2026-09-18', amount: 64900, extra: 64900 })]);
    const kinds = leaks(ds).map((l) => [l.kind, l.merchant]);
    expect(kinds).toEqual(expect.arrayContaining([['duplicate', 'Netflix'], ['fee', 'Bank charges'], ['subscription', 'LingoPro']]));
    expect(kinds.map(([k]) => k)).not.toEqual(expect.arrayContaining(['trial_charge'])); expect(kinds.map(([k]) => k)).not.toEqual(expect.arrayContaining(['price_rise']));
    expect(unusual(ds).some((u) => u.kind === 'new_merchant' && u.merchant === 'LingoPro')).toBe(true);
    expect(leaks(ds).find((l) => l.merchant === 'cult.fit')).toMatchObject({ kind: 'subscription', annualCost: 199900 * 12 });
    expect(subscriptionsToConfirm(ds)[0].merchant).toBe('cult.fit'); // the one Today asks about
    const mail = emailToNotice('From: cult.fit <hello@cult.example>\nSubject: We miss you\n\nYou have not booked a class since 12 July 2026. Rs 1,999/month.', 'x.eml');
    expect(leaks({ ...ds, notices: [...ds.notices, mail] }).map((l) => l.title).join()).not.toMatch(/unused|not booked/i); // not even from such an email
    expect(recurring(ds).find((r) => r.merchant === 'Netflix')!.cadence).toBe('monthly');
  });
  it('unusual spending: food delivery spike in September, Croma purchase', async () => {
    const ds = await demo();
    const u = unusual(ds);
    expect(u.some((x) => x.kind === 'category_spike' && x.category === 'Food delivery')).toBe(true);
    expect(u.some((x) => x.kind === 'large_txn' && x.merchant === 'Croma' && x.amount === 3899000)).toBe(true);
  });
  it('upcoming dues before the next salary', async () => {
    const ds = await demoWithPapers();
    const d = upcoming(ds);
    expect(d.find((x) => x.kind === 'emi')).toMatchObject({ date: '2026-10-20', amount: 1018100 });
    expect(d.find((x) => x.kind === 'card')).toMatchObject({ date: '2026-10-24', amount: 3634300 });
    expect(d.find((x) => x.title === 'Netflix')).toMatchObject({ date: '2026-10-18', amount: 64900 });
    expect(d.find((x) => x.kind === 'premium')).toMatchObject({ date: '2026-11-02', amount: 1450000 });
    const cf = cashflowCheck(ds);
    expect(cf.nextSalary).toBe('2026-11-01');
    expect(cf.balanceAfterDues).toBe(cf.balance! - cf.duesTotal);
    expect(cf.duesTotal).toBe(cf.dues.reduce((s, x) => s + x.amount, 0));
  });
  it('an EMI or premium seen only in the statements is due too, and counted before salary (D-186)', async () => {
    const seen = await demo(), paper = await demoWithPapers(), pick = (x: ReturnType<typeof upcoming>, k: string) => x.filter((d) => d.kind === k).map((d) => [d.date, d.amount]);
    expect(pick(upcoming(seen, 21), 'emi')).toEqual([['2026-10-20', 1018100], ['2026-11-05', 1260100]]);
    expect(pick(upcoming(seen, 21), 'emi')).toEqual(pick(upcoming(paper, 21), 'emi')); // the same two with the papers, never listed twice
    expect(pick(upcoming(seen, 30), 'premium')).toEqual([['2026-11-10', 500000]]);
    expect(cashflowCheck(seen).duesTotal).toBe(cashflowCheck(paper).duesTotal);
    // no lender's name is special: the same EMI under another name is still due
    const other = structuredClone(seen); for (const t of other.txns) if (t.merchant === 'Orbit Finserv') t.merchant = 'Some Bank';
    expect(cashflowCheck(other).duesTotal).toBe(cashflowCheck(seen).duesTotal);
  });
  it('bank balance and credit view; the old emergencyFund (bank ÷ every outflow) is gone for good (D-112)', async () => {
    const ds = await demo();
    expect(latestBankBalance(ds)).toEqual({ balance: 14176365, date: '2026-10-15' });
    // one definition each, in finance/essentials (starterBuffer, safetyNet): nothing may bring the old calculation back
    expect('emergencyFund' in picture).toBe(false);
    expect(creditView(ds)).toBeNull(); // no credit report in the sample (D-186)
    const c = creditView(await demoWithPapers())!;
    expect(c.change).toBe(-23); expect(c.utilisationReported).toBe(28.5); expect(c.enquiriesLast90Days.length).toBe(2);
  });
});
