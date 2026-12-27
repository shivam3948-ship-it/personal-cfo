// SBI cuts UPI notes to a few letters (D-164). Every line here is made up.
import { describe, expect, it } from 'vitest';
import { finalise } from '../src/ingest/finalise';
import { counterpartyNames } from '../src/privacy/counterparties';
import { emptyDataset, type Txn } from '../src/types';

const acc = 'bank:1111';
const line = (name: string, note: string, handle = '9876543210') => `UPI/DR/612345678901/${name}/YESB/${handle}/${note}`;
const row = (desc: string, rupees = 84, x: Partial<Txn> = {}): Txn => ({ id: '1', date: '2026-08-03', desc, amount: rupees * 100, dir: 'debit', account: acc, source: 'bank_statement', ...x } as Txn);
const run = (...txns: Txn[]) => { const ds = { ...emptyDataset('x'), accounts: [{ id: acc, kind: 'bank' as const, last4: '1111', label: 'b' }], txns: txns.map((t, i) => ({ ...t, id: String(i) })) }; finalise(ds); return ds.txns; };
const one = (...a: Parameters<typeof row>) => { const t = run(row(...a))[0]; return [t.category, t.merchant]; };

describe('a cut note that can mean one thing', () => {
  it.each(['rapi', 'Rapi', 'RAPID', 'rapido'])('"%s" paid to a driver is a Rapido ride', (n) => expect(one(line('MOHAN DAS', n))).toEqual(['Cabs', 'Rapido']));
  it.each([['snac', 'Dining'], ['biry', 'Dining'], ['dinn', 'Dining'], ['groc', 'Groceries'], ['sabj', 'Groceries'], ['petr', 'Fuel']])('"%s" is %s, and the payee keeps their name', (n, cat) =>
    expect(one(line('MOHAN DAS', n))).toEqual([cat, 'MOHAN DAS']));
  it('a shop with a QR handle is placed too', () => expect(one(line('MOHAN STORE', 'snac', 'paytmqr2810'))[0]).toBe('Dining'));
});

describe('left where it was', () => {
  it.each(['ra', 'rap', 'ravi', 'raju', 'rapp', 'rapinder', 'UPI', 'Paym', 'auto', 'elec', 'medi', 'rech', 'kira', 'brea', ''])('a person paid with the note "%s"', (n) => expect(one(line('MOHAN DAS', n))).toEqual(['Paid to people', 'MOHAN DAS']));
  it('a person whose name starts like the app', () => expect(one(line('RAPINDER S', 'UPI'))).toEqual(['Paid to people', 'RAPINDER S']));
  it('too much money for a ride', () => expect(one(line('MOHAN DAS', 'rapi'), 5000)[0]).toBe('Paid to people'));
  it('money in, another bank, a card, and a note with a slash in it', () => {
    expect(one(line('MOHAN DAS', 'rapi').replace('/DR/', '/CR/'), 84, { dir: 'credit' })[1]).not.toBe('Rapido');
    expect(one('UPI-MOHAN DAS-9876543210@ybl-YESB0001234-612345678901-rapi')[0]).toBe('Paid to people');
    expect(one(line('MOHAN DAS', 'a/rapi'))[0]).toBe('Paid to people');
  });
  it('a word rule and a monthly payment win over the note', () => {
    expect(one(line('MAA', 'snac'))[0]).toBe('Family support');
    expect(run(row(line('SITA DEVI', 'lunc'), 3000), row(line('SITA DEVI', 'lunc'), 3000, { date: '2026-09-02' })).map((t) => t.category)).toEqual(['Regular payments', 'Regular payments']);
  });
});

it('the driver’s name still never reaches the AI', () => {
  expect(counterpartyNames(run(row(line('MOHAN DAS', 'rapi')), row(line('GEETA RAO', 'rapido'))))).toEqual(expect.arrayContaining(['MOHAN DAS', 'GEETA RAO']));
  expect(counterpartyNames(run(row('UPI/DR/612345678901/ROHIT-VERMA/YESB/9876543210/rapi')))).toEqual(expect.arrayContaining(['ROHIT', 'VERMA']));
  expect(counterpartyNames(run(row('UPI/DR/6123456 78901/MOHAN DAS/YESB/9876543210/rapi')))).toContain('MOHAN DAS'); // a reference broken across lines
  expect(counterpartyNames(run(row(line('MOHAN D', 'rapi', 'mohandas'))))).toEqual(expect.arrayContaining(['MOHAN D', 'mohandas']));
  expect(counterpartyNames(run(row('UPI-GEETA RAO-geetarao@okaxis-SBIN0001234-612345678901-rapido')))).toContain('GEETA RAO');
  expect(counterpartyNames(run(row('UPI/DR/612345678901/Uber India/HDFC/uber@hdfcbank/ride')))).toEqual([]);
});
