// Health, hotels that are restaurants, small "water" notes, and money sent to your own account elsewhere (D-188). Every line here is made up.
import { describe, expect, it } from 'vitest';
import { categorize, merchantOf } from '../src/finance/categorize';
import { ESSENTIALS, HEALTH, essentialsByMonth } from '../src/finance/essentials';
import { markOwn } from '../src/ingest/banks';
import { finalise } from '../src/ingest/finalise';
import { counterpartyNames } from '../src/privacy/counterparties';
import { emptyDataset, type Txn } from '../src/types';

const hdfc = (name: string, note: string, id = 'Q000000001@EXAMPLEBANK') => `UPI-${name}-${id}-YESB0000001-000000000001-${note}`;
const sbi = (name: string, note: string, id = 'q000000001') => `UPI/DR/000000000001/${name}/YESB/${id}/${note}`;
let n = 0;
const row = (desc: string, rupees = 200, over: Partial<Txn> = {}): Txn => ({ id: String(++n), date: '2026-08-03', desc, amount: rupees * 100, dir: 'debit', account: 'bank:1111', source: 'bank_statement', sourceFile: 'a.pdf', ...over });
const run = (...txns: Txn[]) => { const ds = emptyDataset('t'); ds.txns = txns; finalise(ds); return ds.txns; };
const cat = (desc: string, rupees?: number, over?: Partial<Txn>) => run(row(desc, rupees, over))[0].category;

describe('Health', () => {
  it.each(['SHARMA MEDICALS', 'CITY PHARMACY', 'GREEN CROSS CHEMIST', 'LOTUS CLINIC', 'SUNRISE HOSPITAL', 'APOLLO PHARMACY', 'TATA 1MG', 'CITY DIAGNOSTICS'])('a payee called %s', (name) => expect(cat(hdfc(name, 'UPI'))).toBe('Health'));
  it('the pharmacy decides, whoever the medicine was for', () => expect(cat(sbi('SHARMA MEDICAL', 'maa'))).toBe('Health'));
  it('a brand SBI splits in two is still read, and named', () => { const [t] = run(row(sbi('PHARMEA SY', 'UPI', 'pharmeasy1'))); expect([t.category, t.merchant]).toEqual(['Health', 'PharmEasy']); });
  it('also on a card', () => expect(cat('POS APOLLO PHARMACY SECTOR 29', 300, { account: 'card:2222', source: 'card_statement' })).toBe('Health'));
  it.each(['MEDICINE', 'BLOOD TEST', 'DOCTOR FEES', 'CROCIN'])('a full note "%s"', (note) => expect(cat(hdfc('GEETA RAO', note))).toBe('Health'));
  it.each(['medi', 'phar', 'ECG', 'clin'])('a cut note "%s" at a shop', (note) => expect(cat(sbi('GEETA RA', note))).toBe('Health'));
  it('"medi" sent to a person stays unsorted: it may be money returned', () => expect(cat(sbi('GEETA RA', 'medi', '9876543210'))).toBe('Paid to people'));
  it.each([['HOSPITALITY PARTNERS PVT', 'UPI', 'Shops & businesses'], ['STAR HEALTH INSURANCE', 'PREMIUM', 'Insurance'], ['CITY MEDICAL COLLEGE', 'FEES', 'Education']])('%s is not Health', (name, note, c) => expect(cat(hdfc(name, note))).toBe(c));
});

describe('hotels and water', () => {
  it('a hotel with a food note is a meal', () => { expect(cat(hdfc('HOTEL SAGAR', 'MASALA DOSA'))).toBe('Dining'); expect(cat(sbi('HOTEL SA', 'lunc'))).toBe('Dining'); });
  it('a hotel with no food note stays Travel', () => { expect(cat(hdfc('HOTEL SAGAR', 'UPI'))).toBe('Travel'); expect(cat(hdfc('HOTEL SAGAR', 'ROOM 2 NIGHTS'), 4000)).toBe('Travel'); });
  it('other travel with a food note is untouched', () => expect(categorize(row(hdfc('OYO ROOMS', 'BREAKFAST')))).toBe('Travel'));
  it('a small "water" is a bottle, not a bill', () => { expect(cat(hdfc('ROSE BAKERY', 'WATER'), 20)).toBe('Dining'); expect(cat(hdfc('GEETA STORES', 'WATER'), 20)).toBe('Shops & businesses'); });
  it('a water bill is still a bill', () => { expect(cat(hdfc('GEETA STORES', 'WATER'), 600)).toBe('Utilities'); expect(cat(hdfc('GEETA STORES', 'WATER BILL'), 60)).toBe('Utilities'); expect(cat(hdfc('CITY WATER BOARD', 'WATER'), 60)).toBe('Utilities'); });
});

describe('money sent to your own account at a bank that is not added', () => {
  const top = ['Page No .: 1 Statement of account', 'MR ARJUN MEHTA', 'Account No : 50100012345678'];
  const read = (lines: string[], ...txns: Txn[]) => { markOwn(lines, txns); return run(...txns); };
  const me = (id = 'ARJUN@EXAMPLEBANK', note = 'SAVINGS') => hdfc('ARJUN MEHTA', note, id);
  it('the full name on the statement proves it, both ways', () => {
    const out = read(top, row(me()), row(me(), 900, { dir: 'credit' }));
    expect(out.map((t) => t.category)).toEqual(['Self transfer', 'Self transfer']);
  });
  it('keeps what the note says it was for', () => expect(read(top, row(me('ARJUN@EXAMPLEBANK', 'RENT AUG'), 9000))[0].category).toBe('Rent'));
  it('someone with only the same first name, or a shop QR in your name, is not you', () => {
    const out = read(top, row(hdfc('ARJUN MEHRA', 'UPI', 'ARJUNM@EXAMPLEBANK')), row(me('Q000000001@EXAMPLEBANK')));
    expect(out.map((t) => t.category)).toEqual(['Paid to people', 'Shops & businesses']);
  });
  it('one name alone proves nothing', () => expect(read(['MR ARJUN'], row(hdfc('ARJUN', 'UPI', 'ARJUN@EXAMPLEBANK')))[0].category).toBe('Paid to people'));
  it('a UPI ID proven yours in one bank is yours in the other, where the name is cut short', () => {
    const out = read(top, row(me('9876543210@EXAMPLEBANK'), 900, { dir: 'credit' }), row(sbi('ARJUN ME', 'mont', '9876543210'), 20000, { account: 'bank:3333' }), row(sbi('ARJUN ME', 'mont', '9123456789'), 20000, { account: 'bank:3333' }));
    expect(out.map((t) => t.category)).toEqual(['Self transfer', 'Self transfer', 'Paid to people']);
  });
  it('money coming back from your own SBI deposit is not money in', () => expect(read(['Mr. ARJUN MEHTA'], row('0040000000001 OF Mr. ARJUN MEHTA AT 00001 EXAMPLE', 5000, { dir: 'credit' }))[0].category).toBe('Self transfer'));
  it('keeps the mark, never the name, and still hides the payee from the AI', () => {
    const [t] = read(top, row(me()));
    expect(t.own).toBe(true); expect(Object.keys(t)).not.toContain('holder');
    expect(counterpartyNames([t])).toContain('ARJUN MEHTA');
  });
});

it('Health counts in essentials only when there is some', () => {
  const ds = emptyDataset('t');
  const month = (d: string) => [row('ATM WDL', 100, { date: `2026-07-${d}` }), row('ATM WDL', 100, { date: '2026-08-31' })];
  ds.txns = [...month('01'), row('ATM WDL', 100, { date: '2026-07-31' }), row('ATM WDL', 100, { date: '2026-09-02' }), row(hdfc('CITY PHARMACY', 'UPI'), 300, { date: '2026-07-10' })];
  finalise(ds);
  const m = essentialsByMonth(ds);
  expect(Object.values(m).some((r) => r[HEALTH] === 30000)).toBe(true);
  ds.txns = ds.txns.filter((t) => t.category !== 'Health');
  expect(Object.values(essentialsByMonth(ds)).every((r) => !(HEALTH in r))).toBe(true);
  expect(HEALTH in ESSENTIALS).toBe(false);
  expect(merchantOf(hdfc('CITY PHARMACY', 'UPI'))).toBe('CITY PHARMACY');
});
