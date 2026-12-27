import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { readAnyBank } from '@core/ingest/anyBank';
import { detectFormat } from '@core/ingest/banks';
import { pdfLines } from '@core/ingest/pdfLines';
import { LAYOUTS, openingOf, statementPdf, truth, type Layout, type Opts } from './synth/anyBankPdf';
import type { Row } from './synth/statements';

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const read = async (layout: Layout, rows: Row[], o: Opts = {}) => { const { lines, rows: placed } = await pdfLines(await statementPdf(layout, rows, o)); expect(detectFormat(lines)).toBeNull(); return readAnyBank(placed, 'x.pdf'); };
const key = (x: { date: string; dir: string; amount: number; balance?: number }) => [x.date, x.dir, x.amount, x.balance].join('|');

describe.each(LAYOUTS)('any-bank reader: %s', (layout) => {
  it.each([true, false])('reads every row, value and payee (opening and closing printed: %s)', async (ends) => {
    for (const seed of SEEDS) {
      const rows = truth(seed), r = (await read(layout, rows, { ends }))!;
      expect(r.failed, `seed ${seed}`).toEqual([]);
      expect(r.read.txns.map(key), `seed ${seed}`).toEqual(rows.map(key));
      // every payee, except that the last row on a page keeps only its own line (a footer may follow it)
      const full = rows.map((x, i) => `UPI/${x.dir === 'debit' ? 'DR' : 'CR'}/61234${String(i).padStart(4, '0')} ${x.payee}`), cut = full.filter((d, i) => r.read.txns[i].desc !== d);
      full.forEach((d, i) => expect(d.startsWith(r.read.txns[i].desc), `seed ${seed} row ${i}`).toBe(true)); expect(cut.length).toBeLessThanOrEqual(2);
      expect(r.read.account).toMatchObject({ last4: '4321', kind: 'bank', opening: openingOf(rows), closing: rows.at(-1)!.balance });
    }
  });
  it('never uses a statement with a row it could not read, wherever the row is', async () => {
    for (const seed of SEEDS.slice(0, 8)) for (const ends of [true, false]) {
      const rows = truth(seed);
      for (const i of [0, rows.length >> 1, rows.length - 1]) for (const o of [{ garbleDate: [i] }, { garbleAmount: [i] }]) expect((await read(layout, rows, { ends, ...o }))!.ok, `seed ${seed} ends ${ends} ${JSON.stringify(o)}`).toBe(false);
    }
  }, 60000);
  it('a row missing from the middle, a wrong year', async () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const rows = truth(seed), mid = rows.length >> 1;
      expect((await read(layout, rows, { drop: [mid] }))!.failed).toContain('walk');
      expect((await read(layout, rows, { date: { row: mid, to: `${+rows[mid].date.slice(0, 4) - 1}${rows[mid].date.slice(4)}` } }))!.ok).toBe(false);
    }
  });
  it('a first or last row missing from the file is caught when the bank prints both balances', async () => {
    for (const seed of SEEDS.slice(0, 8)) { const rows = truth(seed); for (const i of [0, rows.length - 1]) expect((await read(layout, rows, { ends: true, drop: [i] }))!.ok, `seed ${seed} row ${i}`).toBe(false); }
  });
});

describe('what the running balance alone would let through', () => {
  const row = (date: string, dir: 'debit' | 'credit', amount: number, balance: number): Row => ({ date, dir, amount, balance, payee: 'SWIGGY' });
  it('a missed first credit, twice the debit after it: the debit would pass as a credit', async () => {
    const rows = [row('2026-09-02', 'credit', 4400000, 5400000), row('2026-09-03', 'debit', 2200000, 3200000), row('2026-09-04', 'debit', 100000, 3100000)];
    for (const l of LAYOUTS) expect((await read(l, rows, { ends: true, drop: [0] }))!.failed, l).toContain('direction');
  });
  it('two missed rows that cancel out', async () => {
    const rows = [row('2026-09-02', 'credit', 4400000, 5400000), row('2026-09-03', 'debit', 50000, 5350000), row('2026-09-03', 'credit', 50000, 5400000), row('2026-09-04', 'debit', 100000, 5300000)];
    for (const l of LAYOUTS) expect((await read(l, rows, { ends: true, garbleAmount: [1, 2] }))!.failed, l).toContain('unread');
  });
  it('headings the wrong way round, or one amount with nothing saying in or out', async () => {
    expect((await read('two_columns', truth(3), { swapHeads: true }))!.failed).toContain('direction');
    expect((await read('one_amount_newest_first', truth(3), { noMark: true, ends: true }))!.failed).toContain('direction');
    expect((await read('mark_on_amount', truth(3), { noMark: true, ends: true }))!.failed).toContain('direction');
  });
  it('a printed closing balance that does not match', async () => { expect((await read('two_columns', truth(3), { ends: true, closing: '1.00' }))!.failed).toContain('ends'); });
});

describe('not a savings account', () => {
  it.each(['Example Bank Credit Card Statement', 'Loan Account Statement', 'Overdraft Account'])('%s', async (title) => { expect((await read('two_columns', truth(2), { title }))!.failed).toContain('savings'); });
  it('a balance marked Dr is money owed', async () => { expect((await read('two_columns', truth(2), { balanceMark: ' Dr' }))!.failed).toContain('savings'); expect((await read('two_columns', truth(2), { balanceMark: ' Cr' }))!.failed).toEqual([]); });
  it('no table with a balance column: not tried', () => { expect(readAnyBank([], 'x')).toBeNull(); expect(readAnyBank([{ page: 1, y: 1, words: [{ s: 'Hello', l: 0, r: 9 }] }], 'x')).toBeNull(); });
});

// Each case here was accepted by the first version (independent review, 24 Dec): a wrong or missing transaction, or another kind of account.
type Cell = [text: string, x: number, align?: 'r'];
const W: Cell[] = [['Date', 40], ['Description', 130], ['Withdrawals', 400, 'r'], ['Deposits', 480, 'r'], ['Balance', 555, 'r']];
const top = (title = 'Example Gramin Bank', account = 'Account Number : 12345678904321'): Cell[][] => [[[title, 40]], [[account, 40]], []];
const line = (date: string, text: string, dr: string, cr: string, bal: string): Cell[] => [...(date ? [[date, 40] as Cell] : []), [text, 130], ...(dr ? [[dr, 400, 'r'] as Cell] : []), ...(cr ? [[cr, 480, 'r'] as Cell] : []), [bal, 555, 'r']];
const label = (t: string, v: string): Cell[] => [[t, 130], [v, 555, 'r']];
async function page(...pages: Cell[][][]) {
  const doc = await PDFDocument.create(), f = await doc.embedFont(StandardFonts.Helvetica);
  for (const ls of pages) { const p = doc.addPage([595, 842]); let y = 800; for (const l of ls) { for (const [s, x, a] of l) p.drawText(s, { x: a ? x - f.widthOfTextAtSize(s, 8) : x, y, size: 8, font: f }); y -= 14; } }
  return readAnyBank((await pdfLines(await doc.save())).rows, 'x.pdf')!;
}
const A = line('02/09/2026', 'UPI/SALARY', '', '5,000.00', '15,000.00'), B = line('03/09/2026', 'UPI/SWIGGY', '400.00', '', '14,600.00');

describe('review cases', () => {
  it('the plain statement they are built from is read', async () => { const r = await page([...top(), W, A, B]); expect(r.failed).toEqual([]); expect(r.read.txns).toHaveLength(2); });
  it('a footer under the last row never joins its narration', async () => {
    const r = await page([...top(), W, A, line('03/09/2026', 'PETROL', '400.00', '', '14,600.00'), [['Ramesh Kumar, 12 MG Road Pune', 130]]]); expect(r.read.txns.at(-1)!.desc).toBe('PETROL');
  });
  it('a payee called TOTAL or CLOSING is a transaction, not a total', async () => {
    const last = await page([...top(), W, A, B, line('05/09/2026', 'TOTAL ENERGIES FUEL', '2,000.00', '', '12,600.00')]); expect(last.failed).toEqual([]); expect(last.read.txns).toHaveLength(3);
    const first = await page([...top(), W, line('01/09/2026', 'CLOSING FD 991 PROCEEDS', '', '10,000.00', '10,000.00'), A, B]); expect(first.failed).toEqual([]); expect(first.read.txns).toHaveLength(3);
    const undated = await page([...top(), W, A, B, line('', 'TOTAL ENERGIES FUEL', '2,000.00', '', '12,600.00')]); expect(undated.ok).toBe(false);
  });
  it('real totals and dated opening balances are still not transactions', async () => {
    const r = await page([...top(), W, line('01/09/2026', 'Opening Balance', '0.00', '0.00', '10,000.00'), A, B, line('', 'Grand Total', '400.00', '5,000.00', '14,600.00'), label('Closing Balance', '14,600.00')]);
    expect(r.failed).toEqual([]); expect(r.read.txns).toHaveLength(2);
  });
  it('a serial number is never part of a date', async () => {
    const H: Cell[] = [['No.', 30], ['Date', 60], ...W.slice(1)], n = (k: string, d: string, dr: string, bal: string): Cell[] => [[k, 30], [d, 60], ['UPI', 130], [dr, 400, 'r'], [bal, 555, 'r']];
    expect((await page([...top(), H, n('1', 'Sep 05, 2026', '100.00', '900.00'), n('2', 'Sep 07, 2026', '100.00', '800.00')])).ok).toBe(false);
    const ok = await page([...top(), H, n('1', '05 Sep 2026', '100.00', '900.00'), n('2', '07 Sep 2026', '100.00', '800.00')]); expect(ok.failed).toEqual([]); expect(ok.read.txns.map((t) => t.date)).toEqual(['2026-09-05', '2026-09-07']);
  });
  it('a shop name that starts with a number is never the year', async () => {
    const r = await page([...top(), W, [['2 Sep', 40], ['24 SEVEN STORE', 130], ['400.00', 400, 'r'], ['14,600.00', 555, 'r']], [['2026', 40]], [['3 Sep', 40], ['ATM', 130], ['600.00', 400, 'r'], ['14,000.00', 555, 'r']], [['2026', 40]]]);
    expect(r.failed).toEqual([]); expect(r.read.txns[0]).toMatchObject({ date: '2026-09-02', desc: '24 SEVEN STORE' });
  });
  it('a first amount that sits nearer the wrong heading', async () => {
    const L: Cell[] = [['Date', 40], ['Description', 130], ['Withdrawal', 310], ['Deposit', 390], ['Balance', 510]], q = (d: string, t: string, dr: string, cr: string, b: string): Cell[] => [[d, 40], [t, 130], ...(dr ? [[dr, 385, 'r'] as Cell] : []), ...(cr ? [[cr, 465, 'r'] as Cell] : []), [b, 555, 'r']];
    const rows = [q('01/09/2026', 'UPI/CHAI', '15.00', '', '85,000.00'), q('02/09/2026', 'RENT', '15,000.00', '', '70,000.00'), q('03/09/2026', 'SALARY', '', '50,000.00', '1,20,000.00')];
    expect((await page([...top(), L, ...rows])).ok).toBe(false); expect((await page([...top(), L, ...[...rows].reverse()])).ok).toBe(false); expect((await page([...top(), L, rows[0], rows[1]])).ok).toBe(false);
  });
  it('rows above the first headings it understands', async () => {
    const C = line('04/09/2026', 'ATM', '600.00', '', '14,000.00'), D = line('05/09/2026', 'ATM', '500.00', '', '13,500.00');
    expect((await page([...top(), W.slice(0, 4), A, B], [W, C, D])).failed).toContain('unread');
    // a heading printed over two lines is understood, so nothing above is lost
    const two = await page([...top(), W.slice(0, 4), [W[4]], A, B], [W.slice(0, 4), [W[4]], C, D]); expect(two.failed).toEqual([]); expect(two.read.txns).toHaveLength(4);
  });
  // headings drawn as a picture: no words above the table to say which column is which
  const T = [A, B, line('04/09/2026', 'ATM', '600.00', '', '14,000.00'), line('05/09/2026', 'REFUND', '', '250.00', '14,250.00'), line('06/09/2026', 'UPI/RENT', '3,000.00', '', '11,250.00'), line('07/09/2026', 'UPI/GIFT', '', '750.00', '12,000.00')];
  const seen = (r: Awaited<ReturnType<typeof page>>) => r.read.txns.map((t) => [t.date, t.dir, t.amount, t.balance].join('|'));
  it('no headings: the columns are worked out from the balance, oldest or newest first, and with the columns swapped', async () => {
    const want = seen(await page([...top(), W, ...T])), plain = await page([...top(), ...T]);
    expect(want).toHaveLength(6); expect(plain.failed).toEqual([]); expect(seen(plain)).toEqual(want);
    const newest = await page([...top(), ...[...T].reverse()]); expect(newest.failed).toEqual([]); expect(seen(newest)).toEqual(want);
    const swap = T.map((l) => l.map(([s, x, a]): Cell => [s, x === 400 ? 480 : x === 480 ? 400 : x, a])); const s = await page([...top(), ...swap]); expect(s.failed).toEqual([]); expect(seen(s)).toEqual(want);
  });
  it('no headings: any row missing from the middle, misread or undated is refused', async () => {
    const ok = async (ls: Cell[][]) => (await page([...top(), ...ls]))?.ok ?? false;
    for (let i = 1; i < T.length - 1; i++) expect(await ok(T.filter((_, k) => k !== i)), `row ${i} missing`).toBe(false);
    for (let i = 0; i < T.length; i++) {
      expect(await ok(T.map((l, k) => (k === i ? l.slice(1) : l))), `row ${i} undated`).toBe(false);
      expect(await ok(T.map((l, k) => (k === i ? l.map(([s, x, a]): Cell => [x === 555 ? '9,999.00' : s, x, a]) : l))), `row ${i} balance`).toBe(false);
    }
  });
  it('no headings: too little to prove both columns is not tried', async () => {
    expect(await page([...top(), A, B])).toBeNull();
    expect(await page([...top(), B, line('04/09/2026', 'ATM', '600.00', '', '14,000.00'), line('05/09/2026', 'ATM', '500.00', '', '13,500.00'), line('06/09/2026', 'ATM', '500.00', '', '13,000.00')])).toBeNull();
  });
  it('undated rows that cancel out, between matching balances', async () => {
    const r = await page([...top(), W, label('Opening Balance', '10,000.00'), A, B, line('', 'UPI/AMAZON', '500.00', '', '14,100.00'), line('', 'UPI/AMAZON REVERSAL', '', '500.00', '14,600.00'), label('Closing Balance', '14,600.00')]); expect(r.failed).toContain('unread');
  });
  it('dates that could be month first, with no printed period', async () => { expect((await page([...top(), W, line('09/02/2026', 'UPI', '', '5,000.00', '15,000.00'), line('09/03/2026', 'UPI', '400.00', '', '14,600.00')])).failed).toContain('dates'); });
  it.each(['HOUSING LOAN', 'Recurring Deposit Account', 'Ledger for Equity, Example Securities', 'Example Bank OD Account'])('another kind of account: %s', async (t) => { expect((await page([...top(t), W, A, B])).failed).toContain('savings'); });
  it('card words under the table; a savings account that mentions a linked deposit is fine', async () => {
    expect((await page([...top(), W, A, B, [['Credit Card statement, minimum amount due', 130]]])).failed).toContain('savings');
    expect((await page([...top('Savings Account, linked Fixed Deposit: none'), W, A, B])).failed).toEqual([]);
  });
  it('the account number: masked with spaces is read, none at all is refused', async () => {
    expect((await page([...top(undefined, 'Account No : XXXX XXXX 8765'), W, A, B])).read.account.last4).toBe('8765'); expect((await page([...top(undefined, 'Dear customer'), W, A, B])).failed).toEqual(['account']);
  });
  it('says the balances match only when both are printed', async () => {
    const ids = (r: { read: { checks: { id: string }[] } }) => r.read.checks.map((c) => c.id);
    expect(ids(await page([...top(), W, A, B]))).toContain('all_read'); expect(ids(await page([...top(), W, A, B]))).not.toContain('ends');
    expect(ids(await page([...top(), W, label('Opening Balance', '10,000.00'), A, B, label('Closing Balance', '14,600.00')]))).toContain('ends');
  });
});
