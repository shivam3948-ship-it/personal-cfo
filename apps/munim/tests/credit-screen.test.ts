import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { emptyDataset } from '@core/types';
import { creditPicture } from '@core/finance/credit';
import { inr } from '@core/money';
import { buildCredit } from '@/lib/views/credit';
import Credit from '@/screens/Credit';

const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const render = (data: unknown, variant: 'standard' | 'bharat' = 'standard', open = 'none', part?: number) => text(renderToStaticMarkup(createElement(Credit as never, { theme: 'light', variant, open, part, data } as never)));
const R0 = (p: number) => inr(Math.round(p / 100) * 100);

// D-094: every figure the Credit tab shows equals the engine's (testing rule D-076)
describe('Credit tab', () => {
  it('with loan papers and a report: what you owe, EMIs, due list, cards, loans and score come from the engine', async () => {
    const ds = await loadDemoWithPapers(); const c = creditPicture(ds);
    for (const v of ['standard', 'bharat'] as const) {
      // since 10 Dec each card and loan sits in the "Cards and loans" sheet, and the score's detail in its own sheet
      const t = render(buildCredit(ds), v) + [0, 1, 2].map((i) => render(buildCredit(ds), v, 'parts', i)).join(' ') + render(buildCredit(ds), v, 'score'); // one row open at a time
      expect(t).not.toMatch(/NaN|undefined|null/);
      expect(t).toContain(R0(c.owe.total));
      expect(t).toContain(R0(c.monthlyEmi));
      for (const l of c.loans) { expect(t).toContain(l.lender); expect(t).toContain(R0(l.outstanding)); }
      for (const d of c.due) expect(t).toContain(inr(d.amount, 'auto'));
      expect(t).toContain(String(c.score!.score));
    }
    const en = render(buildCredit(ds));
    expect(en).toContain(`EMIs: ${R0(c.monthlyEmi)} a month · ${c.emiShareOfSalary}% of your salary`);
    expect(en).toContain('Due next'); expect(en).toContain('Cards and loans'); expect(en).toContain('768 · down 23');
    expect(render(buildCredit(ds), 'standard', 'score')).toContain('down 23 since the last report');
    expect(en).toContain('Munim never moves money or suggests a lender or card');
  });
  it('sample family, from its statements only (D-186): the card is owed, the EMIs are seen, and no loan balance or score is shown', async () => {
    const ds = await loadDemo(), c = creditPicture(ds), t = render(buildCredit(ds)) + render(buildCredit(ds), 'standard', 'score');
    expect(c.loans).toEqual([]); expect(c.score).toBeNull(); expect(c.seenEmis).toHaveLength(2); expect(c.owe.total).toBe(c.owe.cards);
    expect(t).toContain(`What you owe ${R0(c.owe.cards)}`); expect(t).toContain(`EMIs: ${R0(c.monthlyEmi)} a month`); expect(t).toContain('Your credit report'); expect(t).not.toMatch(/768|Credit score/);
  });
  it('no statements yet: an empty state, and the report fake door stays', () => {
    const t = render(buildCredit({ ...emptyDataset() }));
    expect(t).toContain('Nothing to show yet'); expect(t).toContain('Your credit report'); expect(t).not.toMatch(/NaN|undefined/);
  });
});
