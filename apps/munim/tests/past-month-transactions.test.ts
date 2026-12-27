// "See all transactions" on a past month of Spends opens that month's own list (D-132). It used to disappear there.
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return i.renderVals(); } };
});
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { refundCategory } from '@core/finance/picture';
import { buildSpendsMain, bucketOf } from '@/lib/views/spendsMain';
import { buildTransactions } from '@/lib/views/spends';
import { route } from '@/ui/dc';
import Spends from '@/screens/Spends';
import Transactions from '@/screens/Transactions';
import { primaryUser } from '../../../packages/core/tests/synth/primaryUser';

const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const draw = (C: unknown, props: object) => renderToStaticMarkup(createElement(C as never, { theme: 'light', state: 'ready', ...props } as never)).replace(/<style>[\s\S]*?<\/style>/g, '');
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

for (const [who, ds] of [['sample family', await loadDemo()], ['your own statements', primaryUser()]] as const) describe(`past months: ${who}`, () => {
  const main = buildSpendsMain(ds, { reportFrom: null }), tx = buildTransactions(ds);
  const months = Object.keys(main.PAST);
  it('there are past months, and both screens have the same ones', () => { expect(months.length).toBeGreaterThan(1); expect(Object.keys(tx.PASTTX).sort()).toEqual([...months].sort()); });
  for (const variant of ['standard', 'bharat']) {
    const label = variant === 'bharat' ? 'सारे लेन-देन देखें' : 'See all transactions';
    it(`this month links to the plain list (${variant})`, () => { const h = draw(Spends, { variant, data: main }); expect(h).toContain(label); expect(h).toContain('href="/spends/transactions"'); });
    for (const m of months) it(`month ${m} has the button, and its list is only that month (${variant})`, () => {
      const spends = draw(Spends, { variant, data: main, month: m });
      expect(spends).toContain(label); expect(spends).toContain(`href="/spends/transactions?m=${m}"`);
      const list = draw(Transactions, { variant, data: tx, month: m });
      expect(list).toContain(`href="/spends?m=${m}"`); // Back returns to the month you came from
      if (variant === 'standard') expect(words(list)).toContain(`All transactions ${FULL[+m - 1]} `);
      expect(list).not.toMatch(/NaN|undefined/);
      const rows = tx.PASTTX[m] as unknown[][];
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => (r[0] as string).slice(5, 7) === m)).toBe(true);
    });
  }
  for (const m of months) it(`month ${m}: the list adds up to the total on Spends`, () => {
    const key = (tx.PASTTX[m][0][0] as string).slice(0, 7), P = main.PAST[m];
    let sum = 0;
    for (const t of ds.txns.filter((x) => x.date.startsWith(key))) {
      if (t.dir === 'credit' && t.category === 'Refund') { sum -= t.amount; }
    }
    for (const r of tx.PASTTX[m]) if (r[1] === 'debit' && ['everyday', 'fixed', 'family', 'uncat', 'invest', 'tax'].includes(bucketOf(r[4] as string, 'debit'))) sum += r[2] as number;
    expect(sum).toBe(Object.values(P.ev as Record<string, number>).reduce((a, b) => a + b, 0) + P.fx + P.fam + P.unc + P.iv + P.tx);
  });
  it('a month it doesn’t have falls back to this month', () => {
    const missing = FULL.map((_, i) => String(i + 1).padStart(2, '0')).find((k) => !months.includes(k))!;
    expect(draw(Transactions, { data: tx, month: missing })).toBe(draw(Transactions, { data: tx }));
    expect(draw(Spends, { data: main, month: missing })).toBe(draw(Spends, { data: main }));
  });
});

describe('what only older months contain (sample family)', async () => {
  const tx = buildTransactions(await loadDemo()), { CATEGORIES } = await import('@core/finance/categorize');
  const all = Object.keys(tx.PASTTX).map((m) => words(draw(Transactions, { data: tx, month: m }))).join(' ');
  const allHi = Object.keys(tx.PASTTX).map((m) => words(draw(Transactions, { variant: 'bharat', data: tx, month: m }))).join(' ');
  it('"Money in" is only what Spends calls money in, plus refunds: never a card bill payment or cashback', () => {
    for (const m of Object.keys(tx.PASTTX)) {
      const n = (tx.PASTTX[m] as unknown[][]).filter((r) => r[1] === 'credit' && (bucketOf(r[4] as string, 'credit') === 'income' || r[4] === 'Refund')).length;
      expect(words(draw(Transactions, { data: tx, month: m }))).toContain(`Money in ${n} `);
    }
  });
  it('names read as names, not raw bank text', () => { expect(all).not.toMatch(/SB INTEREST|POS |NEFT CR|ALERT CHARGES|THANK YOU/); expect(all).toContain('Bank interest'); expect(all).toContain('Goa Beach Resort Candolim'); expect(all).toContain('HPCL'); });
  it('every category has a Hindi name', () => { for (const c of Object.keys(CATEGORIES)) expect(allHi, c).not.toContain(` ${c} · `); });
});

it('links keep their query', () => { expect(route('Transactions.dc.html?m=09')).toBe('/spends/transactions?m=09'); expect(route('Invest.dc.html#cover')).toBe('/invest#cover'); });
