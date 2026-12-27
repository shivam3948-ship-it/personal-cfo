// Money moved between a person's own two banks is counted once (D-168). Every row is made up.
import { describe, expect, it } from 'vitest';
import { finalise } from '../src/ingest/finalise';
import { monthPictures } from '../src/finance/picture';
import { emptyDataset, type Dataset, type Txn } from '../src/types';

type Row = [string, string, number, 'credit' | 'debit', string, string?];
const A = 'bank:1111', B = 'bank:2222', REF = '700000000001';
const make = (rows: Row[]): Dataset => { const ds = { ...emptyDataset('two banks'), txns: rows.map(([date, desc, r, dir, account, ref], i): Txn => ({ id: `s#${i + 1}`, date, desc, amount: r * 100, dir, account, source: 'bank_statement', sourceFile: 's.pdf', ...(ref ? { ref } : {}) })) }; finalise(ds); return ds; };
const cats = (ds: Dataset) => ds.txns.map((t) => t.category);
const OUT: Row = ['2026-08-03', `UPI/DR/${REF}/ASHA RAO/HDFC/asha@ok/lic`, 9000, 'debit', A], IN: Row = ['2026-08-03', 'UPI-ASHA RAO-ASHA@OKSBI', 9000, 'credit', B, REF];

describe('transfers between two added accounts', () => {
  it('both sides become a transfer; the bill paid from it is counted once', () => {
    const ds = make([OUT, IN, ['2026-08-03', 'UPI-LIC OF INDIA-LIC@AXL-PREMIUM', 9000, 'debit', B]]);
    expect(cats(ds)).toEqual(['Self transfer', 'Self transfer', 'Insurance']);
    const m = monthPictures(ds)[0];
    expect([m.byCategory.Insurance, m.byCategory['From people'] ?? 0]).toEqual([900000, 0]);
  });
  it('what the note said goes to the payment that follows, when that has no category of its own', () => {
    expect(cats(make([OUT, IN, ['2026-08-04', 'UPI-QZX TRADERS-QZX@EXAMPLEBANK', 9000, 'debit', B]]))[2]).toBe('Insurance');
  });
  it('never guesses: another amount, a later day, or two payments of that amount keep their own', () => {
    const rest = (rows: Row[]) => cats(make([OUT, IN, ...rows])).slice(2);
    expect(rest([['2026-08-04', 'UPI-QZX TRADERS-QZX@EXAMPLEBANK', 8900, 'debit', B]])).not.toContain('Insurance');
    expect(rest([['2026-08-09', 'UPI-QZX TRADERS-QZX@EXAMPLEBANK', 9000, 'debit', B]])).not.toContain('Insurance');
    expect(rest([['2026-08-04', 'UPI-QZX TRADERS-QZX@EXAMPLEBANK', 9000, 'debit', B], ['2026-08-04', 'UPI-VVW TRADERS-VVW@EXAMPLEBANK', 9000, 'debit', B]])).not.toContain('Insurance');
  });
  it('needs the same reference, the same amount and another account', () => {
    expect(cats(make([OUT, ['2026-08-03', 'UPI-ASHA RAO-ASHA@OKSBI', 9000, 'credit', B, '700000000002']]))).toEqual(['Insurance', 'From people']);
    expect(cats(make([OUT, ['2026-08-03', 'UPI-ASHA RAO-ASHA@OKSBI', 8000, 'credit', B, REF]]))[0]).toBe('Insurance');
    expect(cats(make([OUT, ['2026-08-03', `UPI/CR/${REF}/REVERSAL`, 9000, 'credit', A]]))[0]).toBe('Insurance');
  });
  it('a card bill paid through the second bank is one bill, and reading the data again changes nothing', () => {
    const ds = make([['2026-08-03', `UPI/DR/${REF}/ASHA RAO/HDFC/asha@ok/cc bill`, 9000, 'debit', A], IN, ['2026-08-03', 'IB BILLPAY DR-HDFCCC-XXXX', 9000, 'debit', B]]);
    expect(monthPictures(ds)[0].cardBills).toBe(900000);
    const once = cats(ds); finalise(ds); expect(cats(ds)).toEqual(once);
  });
});
