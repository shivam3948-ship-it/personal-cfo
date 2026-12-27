// Card bills seen only in the bank statement (D-160): they show on Credit without inventing a balance, and a payment through
// CRED, whose line never names the card, settles a card's bill only when the amount fits it. Made-up data.
import { describe, expect, it } from 'vitest';
import { finalise } from '../src/ingest/finalise';
import { creditPicture } from '../src/finance/credit';
import { cardBills } from '../src/finance/cards';
import { monthPictures } from '../src/finance/picture';
import { emptyDataset, type Dataset, type Txn } from '../src/types';

let n = 0;
const bank = (date: string, desc: string, rupees: number, dir: Txn['dir'] = 'debit'): Txn => ({ id: `t${++n}`, account: 'bank:4521', date, desc, amount: rupees * 100, dir, source: 'bank_statement', sourceFile: 'bank.pdf' });
const CRED = 'UPI/DR/600000000001/CRED Club/UTIB/cred.club@/pay';
const data = (...txns: Txn[]): Dataset => { const ds = emptyDataset('made up'); ds.accounts.push({ id: 'bank:4521', kind: 'bank', last4: '4521', label: 'Bank ••4521' }); ds.txns.push(...txns); finalise(ds); return ds; };

describe('card bills seen only in the bank statement', () => {
  it('are not spending, and Credit gets the latest month’s payments', () => {
    const ds = data(bank('2026-10-01', 'SALARY', 50000, 'credit'), bank('2026-10-06', CRED, 9000), bank('2026-11-05', CRED, 7000), bank('2026-11-06', CRED, 2500), bank('2026-11-07', 'UPI/DR/1/SBI CRED/HDFC/billdeskpg/SBIC', 1), bank('2026-11-09', 'UPI/ASHA KIRANA/groceries', 900));
    expect(creditPicture(ds).seenCardBills).toEqual({ payments: 3, last: '2026-11-06', lastMonth: { payments: 2, amount: 950000 } });
    // what they bought can't be seen, so it is in no category; but the money has gone, so it is never left or saved
    expect(monthPictures(ds).map((p) => [p.key, p.spend, p.cardBills, p.left, p.saved])).toEqual([['2026-10', 0, 900000, 4100000, 4100000], ['2026-11', 90000, 950100, -1040100, -1040100]]);
  });
  it('with the card statement added, its purchases count instead, and nothing is taken off twice', () => {
    const [p] = monthPictures(withCard(data(bank('2026-11-01', 'SALARY', 50000, 'credit'), bank('2026-11-02', CRED, 8000))));
    expect([p.cardBills, p.left]).toEqual([0, 5000000]);
  });
  it('one card’s statement does not hide another card’s bills', () => {
    const [, p] = monthPictures(withCard(data(bank('2026-10-01', 'SALARY', 50000, 'credit'), bank('2026-11-01', 'SALARY', 50000, 'credit'), bank('2026-11-02', CRED, 8000), bank('2026-11-03', CRED, 15000))));
    expect([p.cardBills, p.left]).toEqual([1500000, 3500000]);
  });
  it('a part payment to the only card, under its cut-short name, is seen', () => {
    expect(cardBills(withCard(data(bank('2026-11-01', 'UPI/DR/1/SBI CRED/HDFC/billdeskpg/SBIC', 3000), bank('2026-11-20', 'UPI/ASHA KIRANA/x', 90))), '2026-11-20')[0].status).toBe('paid_min');
  });
  it('nothing is said without a payment, or once a card statement is added', () => {
    expect(creditPicture(data(bank('2026-11-09', 'UPI/ASHA KIRANA/groceries', 900))).seenCardBills).toBeNull();
    expect(creditPicture(withCard(data(bank('2026-11-05', CRED, 7000)))).seenCardBills).toBeNull();
  });
  it('CRED settles the bill it fits, and never another card’s', () => {
    expect(cardBills(withCard(data(bank('2026-11-01', CRED, 8000), bank('2026-11-20', 'UPI/ASHA KIRANA/x', 90))), '2026-11-20')[0].status).toBe('paid_full');
    expect(cardBills(withCard(data(bank('2026-11-01', CRED, 20000), bank('2026-11-20', 'UPI/ASHA KIRANA/x', 90))), '2026-11-20')[0].status).toBe('not_seen');
  });
});
const withCard = (ds: Dataset): Dataset => ({ ...ds, cardStatements: [{ account: 'card:9012', file: 'card.pdf', periodStart: '2026-09-15', periodEnd: '2026-10-14', dueDate: '2026-11-03', prevBalance: 0, payments: 0, purchases: 800000, credits: 0, charges: 0, totalDue: 800000, minDue: 40000 }] });
