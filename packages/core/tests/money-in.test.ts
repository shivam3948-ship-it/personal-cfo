// What money in is (D-158): only what the line shows to be income counts as income. Made-up rows only.
import { describe, expect, it } from 'vitest';
import { finalise } from '../src/ingest';
import { emptyDataset, type Dataset, type Txn } from '../src/types';
import { monthPictures } from '../src/finance/picture';

type Row = [date: string, desc: string, rupees: number, dir?: 'credit' | 'debit'];
function bank(rows: Row[], today = '2026-08-31'): Dataset {
  const account = 'bank:4444';
  const txns: Txn[] = rows.map(([date, desc, r, dir = 'credit'], i) => ({ id: `${i}`, date, desc, amount: r * 100, dir, account, source: 'bank_statement' as const, sourceFile: 's.pdf' }));
  const ds: Dataset = { ...emptyDataset('t'), accounts: [{ id: account, kind: 'bank', last4: '4444', label: 'Bank' }], txns };
  finalise(ds); ds.today = today; return ds;
}
const kind = (desc: string) => bank([['2026-08-05', desc, 5000]]).txns[0].category;
const SALARY: Row = ['2026-08-01', 'NEFT*EMPLOYER PVT LTD*SALARY AUG', 50000], END: Row = ['2026-08-31', 'UPI/DR/5/Swiggy/ICIC/swiggy@icici/UPI', 100, 'debit'];

describe('each kind of money in', () => {
  it.each([
    ['NEFT ICCL MUTUAL FUND REDEMPTION', 'From investments'],
    ['NEFT EXAMPLE FINANCE LOAN DISBURSAL', 'Loan received'],
    ['UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI', 'From people'],
    ['ACH DIVIDEND EXAMPLE LTD', 'Other income'],
    ['INTEREST PAID TILL 31-AUG-2026', 'Interest'],
    ['NEFT*EMPLOYER PVT LTD*SALARY AUG', 'Salary'],
  ])('%s is %s', (desc, want) => expect(kind(desc)).toBe(want));
  it.each([
    ['NEFT CR-LOAN DISBURSAL NET OF INT', 'Loan received'], ['NEFT SALARY LOAN DISBURSAL', 'Loan received'], ['NEFT KRAZYBEE SERVICES PRIVATE LIMITED', 'Unsorted money in'], ['NEFT DHANI LOANS AND SERVICES LIMITED', 'Unsorted money in'],
    ['NEFT NEXTBILLION TECHNOLOGY PRIVATE LIMITED', 'From investments'], ['NEFT HDFC ASSET MANAGEMENT COMPANY LIMITED', 'From investments'], ['ACH C- SBI MF RED 12345', 'From investments'], ['UPI-ZERODHA-zerodha@okhdfc-123', 'From investments'],
    ['UPI-A FRIEND-afriend@okhdfc-ZERODHA MONEY', 'From people'],
  ])('%s is %s, not income', (desc, want) => expect(kind(desc)).toBe(want));
  it('a friend paying back a loan is money from a person, never a loan received', () => expect(kind('UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/LOAN RETURN')).toBe('From people'));
  it('a line that shows nothing is left unsorted, not called income', () => expect(kind('NEFT CR 000123456')).toBe('Unsorted money in'));
  it('the same sender paying about the same every month is income; a person or a one-off is not', () => {
    const three = (desc: string) => bank(['06', '07', '08'].map((m): Row => [`2026-${m}-03`, desc, 20000])).txns.map((t) => t.category);
    expect(three('NEFT CR SOMETHING ABC')).toEqual(['Other income', 'Other income', 'Other income']);
    expect(three('IMPS-123456-A FRIEND-HDFC-RENT SHARE')).not.toContain('Other income');
    expect(three('UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI')).toEqual(['From people', 'From people', 'From people']);
  });
});

describe('whether income is known', () => {
  const only = (...rows: Row[]) => monthPictures(bank([...rows, ['2026-08-01', 'NEFT RENT AUG', 20000, 'debit'], END])).find((p) => p.key === '2026-08')!.incomeKnown;
  it('not when only a loan came in, or most of it is unexplained', () => {
    expect(only(['2026-08-01', 'NEFT EXAMPLE FINANCE LOAN DISBURSAL', 90000])).toBe(false);
    expect(only(['2026-08-01', 'NEFT CR SOMETHING ABC', 50000], ['2026-08-05', 'ACH DIVIDEND EXAMPLE LTD', 100])).toBe(false);
    expect(only(SALARY, ['2026-08-05', 'UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI', 60000])).toBe(true);
  });
});

describe('a month with other money in it', () => {
  const aug = (...extra: Row[]) => monthPictures(bank([SALARY, ['2026-08-02', 'NEFT RENT AUG', 20000, 'debit'], ...extra, END])).find((p) => p.key === '2026-08')!;
  it('income and savings are the same with or without a loan, a fund sale or a friend’s money', () => {
    const plain = aug(), more = aug(['2026-08-10', 'NEFT EXAMPLE FINANCE LOAN DISBURSAL', 90000], ['2026-08-11', 'NEFT ICCL MUTUAL FUND REDEMPTION', 7000], ['2026-08-12', 'UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI', 3000]);
    expect([more.income, more.saved, more.savingsRatePct]).toEqual([plain.income, plain.saved, plain.savingsRatePct]);
    expect(more.otherIn).toEqual({ 'Loan received': 9000000, 'From investments': 700000, 'From people': 300000 });
    expect(more.left).toBe(plain.left + 10000000); // every rupee is still counted in what is left in the account
  });
});
