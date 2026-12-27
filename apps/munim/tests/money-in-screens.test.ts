// Spends and All transactions with money in that isn't income (D-158). Made-up rows only.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { VIEWS } from '@/lib/views/registry';
import { buildTransactions } from '@/lib/views/spends';
import Spends from '@/screens/Spends';
import Transactions from '@/screens/Transactions';
import { MONEY_IN, moneyInData } from '../evals/moneyIn';
import { runEval } from '../evals/score';
import { keepMinus } from '@core/money';

const text = (c: unknown, p: object) => renderToStaticMarkup(createElement(c as never, { theme: 'light', state: 'ready', ...p } as never)).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('money in that isn’t income', () => {
  const data = VIEWS.spends(moneyInData(), { adviceMode: 'guided' } as never);
  it('Spends counts every rupee that came in and says what isn’t income', () => {
    const en = text(Spends, { data }), hi = text(Spends, { data, variant: 'bharat' });
    expect(en).toContain('₹1,50,000'); expect(en).toContain('₹1,00,000 not counted as income'); expect(en).not.toContain('₹90,000'); // one short line: the kinds are in the sheet
    expect(hi).toContain('₹1,50,000'); expect(hi).toContain('₹1,00,000 आमदनी में नहीं गिने'); for (const t of [en, hi]) expect(t).not.toMatch(/undefined|NaN|null/);
  });
  it('All transactions tags them and never calls them income', () => {
    const d = buildTransactions(moneyInData()); expect(text(Transactions, { data: d })).toContain('Not income'); expect(text(Transactions, { data: d, variant: 'bharat' })).toContain('आमदनी नहीं');
  });
  it('the sample family has none, so nothing new shows', async () => {
    const ds = await loadDemo(), s = VIEWS.spends(ds, { adviceMode: 'demo' } as never);
    expect(text(Spends, { data: s })).not.toMatch(/not counted as income/i); expect(text(Transactions, { data: buildTransactions(ds) })).not.toContain('Not income');
  });
  it('a minus stays on the line with its amount', () => { expect(keepMinus('left -₹436 and −₹5, 2-3 days')).toBe('left -\u2060₹436 and −\u2060₹5, 2-3 days'); });
  it('Ask without AI passes the same questions the AI is checked on', async () => {
    const r = await runEval(moneyInData(), { offline: true, cases: MONEY_IN }); expect(r.results.filter((x) => !x.pass).map((x) => `${x.id}: ${x.answer}`)).toEqual([]);
  });
});
