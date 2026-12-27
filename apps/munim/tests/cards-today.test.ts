import { describe, it, expect, vi } from 'vitest';
// renders a screen with a given tap state (the bills sheet open), the way useDC would after setState
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return i.renderVals(); } };
});
import { emptyDataset, type CardStatement, type Txn } from '@core/types';
import { buildTodayMine } from '@/lib/views/todayMine';
import { buildTransactions } from '@/lib/views/spends';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { buildToday } from '@/lib/views/today';
import Today from '@/screens/Today';
const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

// D-092, two made-up October card statements: both bills due 5 Nov, the statements end 18 Oct
const stmt = (x: Partial<CardStatement>): CardStatement => ({ account: 'card:4821', file: 'hdfc.pdf', periodStart: '2026-09-17', periodEnd: '2026-10-16', dueDate: '2026-11-05',
  prevBalance: 2100000, payments: 2200049, purchases: 2500000, credits: 0, charges: 0, totalDue: 2400000, minDue: 120000, limit: 45000000, ...x });
let n = 0;
const tx = (x: Partial<Txn>): Txn => ({ id: `t${++n}`, date: '2026-10-10', desc: 'SWIGGY', amount: 50000, dir: 'debit', account: 'card:4821', source: 'card_statement', sourceFile: 'hdfc.pdf', category: 'Food delivery', merchant: 'Swiggy', ...x });
const ds = () => ({ ...emptyDataset(), accounts: [{ id: 'card:4821', kind: 'card' as const, label: 'HDFC Bank credit card', last4: '4821' }, { id: 'card:5930', kind: 'card' as const, label: 'ICICI Bank credit card', last4: '5930' }],
  cardStatements: [stmt({}), stmt({ account: 'card:5930', file: 'icici.pdf', periodStart: '2026-09-19', periodEnd: '2026-10-18', totalDue: 640025, minDue: 32000, limit: 20000000 })],
  txns: [tx({ date: '2026-10-15' }), tx({ account: 'card:5930', sourceFile: 'icici.pdf', date: '2026-10-17', desc: 'ANTHROPIC', merchant: 'Anthropic', category: 'Subscriptions', amount: 200000 }),
    tx({ account: 'card:5930', sourceFile: 'icici-jul.pdf', date: '2026-07-12', desc: 'TRAVELCO GROUP PVT LTD', merchant: 'TRAVELCO GROUP PVT LTD', category: 'Travel', amount: 1200000 }),
    tx({ account: 'card:5930', sourceFile: 'icici.pdf', dir: 'credit', date: '2026-10-18', desc: 'TRAVELCO GROUP PRIVATE LIMITED', merchant: 'TRAVELCO GROUP PRIVATE LIMITED', category: 'Refund', amount: 450000 })] });

describe('card bills on Today (D-092)', () => {
  it('both cards count, each with its minimum warning and limit used', () => {
    const t = buildTodayMine(ds());
    expect(t.bill).toMatchObject({ amount: 30400, count: 2, due: '5 Nov' }); // ₹24,000 + ₹6,400.25, to the rupee
    expect(t.bills).toHaveLength(2);
    const icici = t.bills!.find((b) => b.name.includes('5930'))!;
    expect(icici.head).toBe('₹6,400.25 · due 5 Nov');
    expect(icici.line).toContain('Minimum ₹320. Pay the full ₹6,400.25');
    expect(icici.used).toBe('This bill uses 3.2% of your ₹2,00,000 limit');
    expect(icici.name).toBe('ICICI Bank credit card ••5930');
    expect(t.bills!.find((b) => b.name.includes('4821'))!.used).toContain('5.3%');
  });
  it('a refund shows the purchase it goes with', () => {
    const tx = buildTransactions(ds()).TX as unknown[][];
    const row = tx.find((r) => r[3] === 'TRAVELCO GROUP PRIVATE LIMITED')!;
    expect(row[6]).toEqual({ en: 'Probably part of ₹12,000 paid to Travelco Group Pvt Ltd on 12 Jul', hi: 'शायद 12 जुलाई को Travelco Group Pvt Ltd को दिए ₹12,000 का हिस्सा' });
  });
});

describe('the Today screen shows the engine’s bills', () => {
  it('the row sums both cards; the sheet lists each one', async () => {
    const base = buildToday(await loadDemo(), { kind: 'user', memberLabel: 'Me', displayName: 'Asha' });
    const td = buildTodayMine(ds());
    for (const variant of ['standard', 'bharat'] as const) {
      const t = text(renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', variant, data: { ...base, NAME: 'Asha', TD: td }, __state: { bills: true } })));
      expect(t).not.toMatch(/NaN|undefined/);
      if (variant === 'standard') {
        expect(t).toContain('Card bill ₹30,400 · 2 cards · due 5 Nov');
        expect(t).toContain('Your card bills');
        for (const b of td.bills!) { expect(t).toContain(b.head); expect(t).toContain(b.used); }
      } else {
        expect(t).toContain('आपके कार्ड बिल');
        for (const b of td.bills!) expect(t).toContain(b.lineHi.slice(0, 30));
      }
    }
  });
});

describe('bill copy before and after the due date (review, 8 Nov)', () => {
  it('no interest or late fee is claimed while there is still time', async () => {
    const { billLines } = await import('@/lib/views/todayMine');
    const b = { account: 'card:4821', last4: '4821', file: 'h.pdf', periodEnd: '2026-10-16', dueDate: '2026-11-05', totalDue: 2400000, minDue: 120000, paid: 120000, status: 'paid_min' as const, pastDue: false };
    expect(billLines(b).line).toBe('₹1,200 paid so far, at least the minimum. Pay the other ₹22,800 by 5 Nov to avoid interest.');
    expect(billLines({ ...b, pastDue: true }).line).toContain('On most cards interest is now running');
    expect(billLines({ ...b, status: 'paid_part', paid: 50000 }).line).not.toMatch(/late fee/);
    expect(billLines({ ...b, status: 'due', paid: 0 }).line).toContain('on most cards');
  });
});
