// D-184: real fund overlap. Every fund, company and amount here is made up.
import { describe, expect, it } from 'vitest';
import { fromBook, type FundBook } from '../src/portfolio/fundBook';
import { fundKey, fundLabel } from '../src/portfolio/fundName';
import { sameCategory } from '../src/portfolio/engine';
import keys from './fixtures/fund-keys.json';
import { overlap } from '../src/portfolio/insights';
import type { Holding } from '../src/portfolio/cas';

const h = (scheme: string, rupees: number, over: Partial<Holding> = {}): Holding => ({ isin: 'INF000X0' + scheme.length, scheme, amc: 'Test', plan: 'Direct', category: 'Flexi cap', asset: 'equity', units: 1, nav: 1, navDate: '2026-12-01', cost: rupees * 100, value: rupees * 100, flows: [], ...over } as Holding);
const book: FundBook = { v: 1, companies: { A: 'Alpha Bank', B: 'Beta Motors', C: 'Gamma Soft' }, funds: [
  { name: 'Banyan Flexi Cap Fund', asOf: '2026-11-30', w: { A: 10, B: 20 } },
  { name: 'TEAK LARGE CAP FUND (Formerly Teak Bluechip Fund)', asOf: '2026-10-31', w: { A: 6, C: 30 } },
  { name: 'Lotus Growth Mid Cap Fund', asOf: '2026-11-30', w: { C: 50 } },
] };

describe('matching your funds to the public list', () => {
  it('reads one fund the same however its plan and option are printed', () => {
    for (const n of ['Banyan Flexi Cap Fund - Direct Plan - Growth', 'BANYAN FLEXI CAP FUND', 'Banyan Flexi Cap Fund Direct Growth', 'Banyan Flexi Cap Fund - Growth Option (Non-Demat)', 'Banyan Flexi Cap Fund - Regular Plan - IDCW Reinvestment']) expect(fundKey(n), n).toBe(fundKey('Banyan Flexi Cap Fund'));
    expect(fundKey('ICICI Prudential Value Fund')).toBe(fundKey('ICICI Pru Value Fund'));
  });
  it('keeps funds apart when only the kind of fund differs', () => {
    const names = ['Lotus Growth Mid Cap Fund', 'Lotus Mid Cap Fund', 'Lotus Dividend Yield Fund', 'Lotus Nifty 50 Index Fund', 'Lotus Nifty 500 Index Fund', 'Lotus Nifty 50 ETF', 'Lotus Nifty 50 ETF FOF', 'Lotus Large Cap Fund', 'Lotus Large & Mid Cap Fund'];
    expect(new Set(names.map(fundKey)).size).toBe(names.length);
  });
  it('follows a renamed fund, and never picks between two funds with one name', () => {
    const old = h('Teak Bluechip Fund - Direct Plan', 100, { category: 'Large cap' }); expect(fromBook([old], book).find(old)).toEqual({ id: book.funds[1].name, w: { A: 6, C: 30 } });
    const twice = { ...book, funds: [...book.funds, { name: 'Banyan Flexi Cap', asOf: '2026-11-30', w: { A: 99 } }] };
    const one = h('Banyan Flexi Cap Fund', 100); expect(fromBook([one], twice).find(one)).toBeNull();
  });
  it('without a list, nothing is claimed', () => { const one = h('Banyan Flexi Cap Fund', 100), none = fromBook([one], null); expect(none.find(one)).toBeNull(); expect(none.dates).toEqual([]); });
  it('uses the same keys as the job that builds the list', () => { for (const [n, k] of Object.entries(keys)) expect(fundKey(n), n).toBe(k); });
  it('never lends a fund the holdings of another that used to have its name', () => {
    const now = h('Oak Large Cap Fund - Direct Plan', 100), moved = { name: 'Oak Large & Mid Cap Fund (Formerly Oak Large Cap Fund)', asOf: '2026-11-30', w: { A: 50 } };
    expect(fromBook([now], { ...book, funds: [moved] }).find(now)).toBeNull();
    const kin = { ...moved, name: 'Oak Top Large Cap Fund (Formerly Oak Large Cap Fund)' };
    expect(fromBook([now], { ...book, funds: [kin], others: [{ name: 'Oak Large Cap Fund', hedged: true }] }).find(now)).toBe('hedged');
  });
});

describe('overlap across your funds', () => {
  const mine = [h('Banyan Flexi Cap Fund - Direct Plan', 1000), h('Banyan Flexi Cap Fund - Regular Plan', 1000), h('Teak Large Cap Fund', 2000), h('Mystery Flexi Cap Fund', 500),
    h('Teak Liquid Fund', 900, { asset: 'debt', category: 'Liquid' }), h('Teak Arbitrage Fund', 900, { asset: 'hybrid', category: 'Arbitrage' })];
  const b = fromBook(mine, book), o = overlap(mine, b.find, b.names);
  it('counts rupees per company, as a share of the checked funds only', () => {
    expect(o.equityPaise).toBe(4000_00); expect(o.checked).toBe(2);
    expect(o.top5).toEqual([['Gamma Soft', 600_00, 1, 15], ['Beta Motors', 400_00, 1, 10], ['Alpha Bank', 320_00, 2, 8]]); // 2,000×30% · 2,000×20% · 2,000×10% + 2,000×6%
  });
  it('treats Direct and Regular of one fund as one, and takes the lower weight in each company', () => { expect(o.pairs).toEqual([['Banyan Flexi Cap', 'Teak Large Cap', 6]]); });
  it('one fund is one fund however its plans are printed', () => {
    const forms = ['Banyan Flexi Cap Fund - Growth', 'Banyan Flexi Cap Fund - Direct Plan - Growth', 'Banyan Flexi Cap Fund Direct Growth', 'Banyan Flexi Cap Fund - IDCW Payout', 'Banyan Flexi Cap Fund-Growth-(Direct Plan)'].map((n) => h(n, 1000));
    const x = overlap(forms, fromBook(forms, book).find); expect(x.checked).toBe(1); expect(x.pairs).toEqual([]); expect(sameCategory(forms)).toEqual([]);
    for (const f of forms) expect(fundLabel(f.scheme)).toBe('Banyan Flexi Cap');
    expect(fundLabel('Teak Retirement Fund (Equity Plan)')).toBe('Teak Retirement Fund (Equity Plan)');
  });
  it('keeps a fund left out on purpose apart from an unread one', () => {
    const f = h('Oak Balanced Advantage Fund', 100, { asset: 'hybrid', category: 'Hybrid' }), x = overlap([f, ...mine], fromBook([f], { ...book, others: [{ name: 'Oak Balanced Advantage Fund', hedged: true }] }).find);
    expect(x.hedged).toEqual(['Oak Balanced Advantage']); expect(x.unread).toEqual(['Mystery Flexi Cap']);
  });
  it('names a fund it can\'t read; debt and arbitrage funds are not called unread', () => { expect(o.unread).toEqual(['Mystery Flexi Cap']); });
  it('gives the date of each portfolio used', () => { expect(b.dates).toEqual(['2026-10-31', '2026-11-30']); });
});
