// D-184: real fund overlap. Every fund, company and amount here is made up.
import { describe, expect, it } from 'vitest';
import { fromBook, fundKey, type FundBook } from '../src/portfolio/fundBook';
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
    expect(fromBook([h('Teak Bluechip Fund - Direct Plan', 100)], book).weights['Teak Bluechip Fund']).toEqual({ A: 6, C: 30 });
    const twice = { ...book, funds: [...book.funds, { name: 'Banyan Flexi Cap', asOf: '2026-11-30', w: { A: 99 } }] };
    expect(fromBook([h('Banyan Flexi Cap Fund', 100)], twice).weights).toEqual({});
  });
  it('without a list, nothing is claimed', () => { expect(fromBook([h('Banyan Flexi Cap Fund', 100)], null)).toEqual({ weights: {}, names: {}, dates: [] }); });
});

describe('overlap across your funds', () => {
  const mine = [h('Banyan Flexi Cap Fund - Direct Plan', 1000), h('Banyan Flexi Cap Fund - Regular Plan', 1000), h('Teak Large Cap Fund', 2000), h('Mystery Flexi Cap Fund', 500),
    h('Teak Liquid Fund', 900, { asset: 'debt', category: 'Liquid' }), h('Teak Arbitrage Fund', 900, { asset: 'hybrid', category: 'Arbitrage' })];
  const b = fromBook(mine, book), o = overlap(mine, b.weights, b.names);
  it('counts rupees per company, as a share of the checked funds only', () => {
    expect(o.equityPaise).toBe(4000_00); expect(o.checked).toBe(2);
    expect(o.top5).toEqual([['Gamma Soft', 600_00, 1, 15], ['Beta Motors', 400_00, 1, 10], ['Alpha Bank', 320_00, 2, 8]]); // 2,000×30% · 2,000×20% · 2,000×10% + 2,000×6%
  });
  it('treats Direct and Regular of one fund as one, and takes the lower weight in each company', () => { expect(o.pairs).toEqual([['Banyan Flexi Cap', 'Teak Large Cap', 6]]); });
  it('names a fund it can\'t read; debt and arbitrage funds are not called unread', () => { expect(o.unread).toEqual(['Mystery Flexi Cap']); });
  it('gives the date of each portfolio used', () => { expect(b.dates).toEqual(['2026-10-31', '2026-11-30']); });
});
