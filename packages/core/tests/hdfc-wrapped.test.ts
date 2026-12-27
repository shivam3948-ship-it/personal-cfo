// HDFC's wrapped descriptions, and sorting by payee and note (D-170). Every line here is made up.
import { describe, expect, it } from 'vitest';
import { hdfcNarration, readBank } from '../src/ingest/banks';
import { finalise } from '../src/ingest/finalise';
import { categorize, merchantOf } from '../src/finance/categorize';
import { counterpartyNames } from '../src/privacy/counterparties';
import { forLlm } from '../src/privacy/forLlm';
import { emptyDataset, type Txn } from '../src/types';

const HEAD = ['Account Branch : EXAMPLE', 'MR EXAMPLE PERSON', 'Account No : 50100000001111 OTHER', 'Statement From : 01/08/2026 To : 31/08/2026'];
const FOOT = ['HDFC BANK LIMITED', '*Closing balance includes funds earmarked for hold', 'Registered Office Address: Example Marg'];
const PDF = [
  'Page No .: 1 Statement of account', ...HEAD, 'Date Narration Chq./Ref.No. Value Dt Withdrawal Amt. Deposit Amt. Closing Balance',
  '01/08/26 UPI-MOHAN DAS-9876543210-2@YBL-SBIN00012 0000612345678901 01/08/26 100.00 900.00', '34-612345678901-RAPIDO',
  '02/08/26 UPI-GEETA RAO-PAYTM.S1ABCDE@PTY-YESB0MCH 0000612345678902 02/08/26 50.00 850.00',
  ...FOOT, '',
  'Page No .: 2 Statement of account', ...HEAD, 'UPI-612345678902-SAMOSA',
  '03/08/26 UPI-SITA 0000612345678903 03/08/26 75.00 775.00', 'DEVI-9876500000@AXL-HDFC0000001', '-612345678903-RAPIDO',
  'STATEMENT SUMMARY :-', 'Opening Balance Dr Count Cr Count Debits Credits Closing Bal', '1,000.00 3 0 225.00 0.00 775.00', 'Generated On: 01-SEP-2026', ...FOOT,
];

const acc = 'bank:1111';
const tx = (desc: string, rupees = 84, x: Partial<Txn> = {}): Txn => ({ id: '1', date: '2026-08-03', desc, amount: rupees * 100, dir: 'debit', account: acc, source: 'bank_statement', sourceFile: 's', ...x });
const run = (...txns: Txn[]) => { const ds = { ...emptyDataset('x'), accounts: [{ id: acc, kind: 'bank' as const, last4: '1111', label: 'b' }], txns: txns.map((t, i) => ({ ...t, id: String(i) })) }; finalise(ds); return ds.txns; };
const cat = (desc: string, rupees?: number) => run(tx(desc, rupees))[0].category;
const hdfc = (name: string, note: string, id = '9876543210@YBL') => `UPI-${name}-${id}-SBIN0001234-612345678901-${note}`;
const sbi = (name: string, note: string, id = '9876543210') => `UPI/DR/612345678901/${name}/YESB/${id}/${note}`;

describe('reading', () => {
  const r = readBank(PDF, 's.pdf')!;
  it('keeps the wrapped lines on every page, across a page break, and no page furniture', () => {
    expect(r.checks.every((c) => c.ok)).toBe(true);
    expect(r.txns.map((t) => t.desc)).toEqual([
      'UPI-MOHAN DAS-9876543210-2@YBL-SBIN0001234-612345678901-RAPIDO',
      'UPI-GEETA RAO-PAYTM.S1ABCDE@PTY-YESB0MCHUPI-612345678902-SAMOSA',
      'UPI-SITA DEVI-9876500000@AXL-HDFC0000001-612345678903-RAPIDO']);
    expect(r.txns.map((t) => t.ref)).toEqual(['612345678901', '612345678902', '612345678903']);
  });
  it('joins a word cut at 40 characters, and keeps the space when the cut fell on one', () => {
    expect(hdfcNarration(['UPI-A STORE-GPAY-1@OKBIZAXIS-UTIB0001234-', '612345678901-CHA'.padStart(40, 'X'), 'I PAANI'])).toMatch(/CHAI PAANI$/);
    expect(hdfcNarration([`${'X'.repeat(16)}-612345678901-PINEAPPLE`, 'JUICE'])).toMatch(/PINEAPPLE JUICE$/);
  });
});

describe('sorting', () => {
  it.each([['RAPIDO', 'Cabs'], ['CHICKEN BIRYANI', 'Dining'], ['PAANIPURI', 'Dining'], ['VEGGIES', 'Groceries'], ['BUS TICKET', 'Travel'], ['AUTO STATION', 'Cabs'],
    ['GAME ZONE', 'Paid to people'], ['METRO MART', 'Paid to people'], ['UPI', 'Paid to people']])('an HDFC note "%s" is %s', (note, c) => expect(cat(hdfc('MOHAN DAS', note))).toBe(c));
  it('a large "auto" is not a ride', () => expect(cat(hdfc('MOHAN DAS', 'AUTO'), 9000)).toBe('Paid to people'));
  it('the payee says more than the note', () => {
    expect(cat(sbi('Jio Prep', 'maa', 'paytm-jiom'))).toBe('Mobile & internet');
    expect(cat(sbi('Indian R', 'Pay', 'bdpg.iruts'))).toBe('Travel');
    expect(cat(hdfc('SAFEGOLD', 'UPI', 'SAFEGOLD@EXAMPLEBANK'))).toBe('Investments');
    expect(cat('IB BILLPAY DR-HDFC4U-400000XXXXXX0000', 5000)).toBe('Card bill payment');
  });
  it('a person whose name only starts like a business stays a person', () => expect(cat(sbi('Indian Rao', 'Pay'))).toBe('Paid to people'));
  it('one word in a note is not enough for a large phone bill, or for family on a shop’s QR', () => {
    expect(cat(sbi('MOHAN DAS', 'Jio'), 40000)).toBe('Paid to people');
    expect(cat(sbi('MOHAN DAS', 'Jio'), 299)).toBe('Mobile & internet');
    expect(cat(sbi('SHREE GAN', 'mom', 'paytm.s1ab'))).toBe('Shops & businesses');
    expect(cat(sbi('SITA DEVI', 'mom'))).toBe('Family support');
  });
  it('the same bill ID keeps one category; two kinds under one ID, or a masked ID, prove nothing', () => {
    const id = 'SV2512000000000000001111@EXAMPLEBANK', bill = (name: string, i = id) => tx(hdfc(name, 'PAYMENT FROM PHONE', i), 5000);
    expect(run(bill('BHARAT CONNECT INSU'), bill('PHONEPE')).map((t) => t.category)).toEqual(['Insurance', 'Insurance']);
    expect(run(bill('BHARAT CONNECT INSU'), bill('BHARAT CONNECT UTIL'), bill('PHONEPE'))[2].category).toBe('Other');
    const masked = '********************1111@EXAMPLEBANK';
    expect(run(bill('BHARAT CONNECT INSU', masked), bill('PHONEPE', masked))[1].category).toBe('Other');
  });
  it('money coming in is not sorted by payee', () => expect(categorize({ desc: hdfc('LICIOUS', 'UPI'), dir: 'credit' })).toBe('Other income'));
});

it('a longer line gives no new name to the AI: payee, ID and anyone in the note are all masked', () => {
  const names = counterpartyNames(run(tx(hdfc('MOHAN DAS', 'RAPIDO')), tx(hdfc('GEETA RAO', 'IRON SITA'))));
  expect(names).toEqual(expect.arrayContaining(['MOHAN DAS', 'GEETA RAO', 'IRON SITA']));
});

describe('a payee name with a digit or a sign in it stays out of what the AI sees (D-170)', () => {
  it.each(['GEETA 12345', 'A1 SHARMA', 'ROHIT&SONS', 'RAVI 9876543210', 'INDIA SHARMA', 'KIRAN(HUF)', 'R.K. VERMA', 'DR.SHARMA', 'CR.PATIL', 'OK.RAHIM'])('%s', (name) => {
    const desc = `UPI-${name}-9876500000@YBL-SBIN0001234-612345678901-IRON`;
    const t = { id: '1', date: '2026-08-01', desc, amount: 5000, dir: 'debit', account: 'bank:1', source: 'bank_statement', sourceFile: 's', merchant: merchantOf(desc), category: 'Paid to people' } as Txn;
    const sent = forLlm({ merchant: t.merchant, line: `${t.merchant}: ₹50` }, counterpartyNames([t]));
    expect(sent).toEqual({ merchant: '[NAME]', line: '[NAME]: ₹50' });
  });
  it.each(['GEETA 1234', 'ROHIT&SON', 'DR.SHARMA', 'RK'])('SBI: %s', (name) => {
    const desc = `UPI/DR/612345678901/${name}/YESB/9876500000/UPI`;
    const t = { id: '1', date: '2026-08-01', desc, amount: 5000, dir: 'debit', account: 'bank:1', source: 'bank_statement', sourceFile: 's', merchant: merchantOf(desc), category: 'Paid to people' } as Txn;
    expect(forLlm({ merchant: t.merchant }, counterpartyNames([t]))).toEqual({ merchant: '[NAME]' });
  });
});
