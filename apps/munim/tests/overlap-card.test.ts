// D-184: the overlap card on your own CAS. Every fund, company and amount here is made up.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { fromBook, type FundBook } from '@core/portfolio/fundBook';
import type { Holding } from '@core/portfolio/cas';
import { buildXray } from '@/lib/views/invest';
import { xrayFrom } from '@/lib/views/portfolioBlocks';
import Xray from '@/screens/Xray';

const h = (scheme: string, rupees: number): Holding => ({ isin: 'INF' + scheme.length + scheme.slice(0, 3), scheme, amc: 'Test', plan: 'Direct', category: 'Flexi cap', asset: 'equity', units: 1, nav: 1, navDate: '2026-12-01', cost: rupees * 100, value: rupees * 100, flows: [] } as unknown as Holding);
const fund = (name: string, asOf: string, w: Record<string, number>) => ({ name, asOf, w });
const companies = { A: 'Alpha Bank', B: 'Beta Motors', C: 'Gamma Soft', D: 'Delta Foods' };
const base = buildXray(await loadDemo(), { adviceMode: 'guided' }) as Record<string, unknown>;
/** The card opened, with `allPairs` as after tapping the pairs button. */
const card = (holdings: Holding[], funds: FundBook['funds'], variant = 'standard') => {
  const b = fromBook(holdings, { v: 1, funds, companies }), x = xrayFrom({ asOf: '2026-12-15', holdings }, b.find, 'fund houses', b.names, b.dates);
  const html = renderToStaticMarkup(createElement(Xray as never, { theme: 'light', variant, open: 'details', data: { ...base, X3: x.X3, CAS_SRC: 'yours' } } as never));
  return { x, t: html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/\s+/g, ' ') };
};
const two = [fund('Banyan Flexi Cap Fund', '2026-11-30', { A: 10, B: 20, C: 30 }), fund('Teak Large Cap Fund', '2026-11-30', { A: 6, C: 40, D: 5 })];

describe('overlap card', () => {
  const mine = [h('Banyan Flexi Cap Fund - Direct Plan - Growth', 100000), h('Teak Large Cap Fund - Direct Plan - Growth', 100000), h('Mystery Flexi Cap Fund - Direct Plan', 50000)];
  it('leads with one company in rupees, then the most alike pair, the unread fund and the date', () => {
    const { t } = card(mine, two);
    for (const s of ['₹70,000 In Gamma Soft 35% of your 2 checked funds', 'Your money in one company Share of your ₹2,00,000 in the 2 funds checked', 'Beta Motors ₹20,000 10%', 'Most alike Banyan Flexi Cap + Teak Large Cap', '₹36 of every ₹100 is in the same stocks.', 'Not checked yet: Mystery Flexi Cap', 'From each fund’s portfolio of 30 Nov 2026.']) expect(t).toContain(s);
    expect(t).not.toMatch(/See all|See the top/); // one pair: nothing more to open
  });
  it('says the same in Hindi', () => {
    const { t } = card(mine, two, 'bharat');
    for (const s of ['Gamma Soft में', 'आपके जाँचे गए 2 फ़ंड का 35%', 'दोनों फ़ंड के हर ₹100 में से ₹36 एक जैसे शेयरों में हैं।', 'अभी जाँचा नहीं: Mystery Flexi Cap', 'हर फ़ंड की 30 नवंबर 2026 की होल्डिंग लिस्ट से।']) expect(t).toContain(s);
  });
  it('offers three pairs as "all", and more than five as the top 5', () => {
    const names = ['Ash', 'Elm', 'Fig', 'Oak', 'Yew'], many = (n: number) => card(names.slice(0, n).map((x) => h(`${x} Flexi Cap Fund`, 1000)), names.map((x, i) => fund(`${x} Flexi Cap Fund`, '2026-11-30', { A: 10 + i })));
    expect(many(3).t).toContain('See all 3 pairs'); expect(many(4).t).toContain('See the top 5 pairs'); // 4 funds, 6 pairs
    expect(many(5).x.X3.overlap.pairs).toHaveLength(10);
  });
  it('shows both dates when the portfolios are from different months', () => { expect(card(mine, [two[0], { ...two[1], asOf: '2026-10-31' }]).t).toContain('From each fund’s portfolio, 31 Oct 2026 to 30 Nov 2026.'); });
  it('never shows a rounded "₹0 of every ₹100"', () => { expect(card(mine, [two[0], fund('Teak Large Cap Fund', '2026-11-30', { A: 0.3, D: 50 })]).t).toContain('Less than ₹1 of every ₹100'); });
  it('without the list, the same-kind card stands in and no overlap is claimed', () => {
    const { t } = card([mine[0], mine[2]], []);
    expect(t).toContain('In similar funds'); expect(t).not.toMatch(/Most alike|in the same stocks/);
  });
  it('says what it found when the checked funds share nothing, and when only one was checked', () => {
    const none = card(mine.slice(0, 2), [two[0], fund('Teak Large Cap Fund', '2026-11-30', { D: 50 })]); expect(none.x.X3.overlap.checked).toBe(2);
    expect(none.t).toContain('No shared company in the 2 funds checked.'); expect(none.t).not.toContain('can’t see their stocks');
    const one = card(mine, [two[0]]); expect(one.t).toContain('Only 1 fund checked, so nothing to compare it with. Not checked yet: Teak Large Cap, Mystery Flexi Cap.');
  });
});
