// D-181: the auto-save card opens the check-in (the owner's choice; it came last under D-147). A bill due within 3 days and
// card debt still come before it, and the cards after it keep D-147's order: something to answer, then the day's spending.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { emptyDataset } from '@core/types';
import { buildToday } from '@/lib/views/today';
import { buildTodayMine, subCardFrom } from '@/lib/views/todayMine';
import Today from '@/screens/Today';

const H = vi.hoisted(() => ({ last: null as any }));
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return (H.last = i.renderVals()); } };
});
const order = (props: object) => { renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', ...props } as never)); return H.last.steps.map((s: { label: string }) => s.label); };

describe('what the Home check-in shows first (D-181)', async () => {
  const s = await loadDemo(), who = { kind: 'user' as const, memberLabel: 'Me', displayName: 'Asha' }, data = buildToday(s, who);
  it('auto-save first, then a question, then the day', () => {
    expect(order({ data })).toEqual(['Save', 'One fix', 'Yesterday']);
    expect(H.last.cur.title).toBe('Auto-save ₹50 a day'); expect(H.last.cur.soon).toBe(true); // first, and still marked Coming soon
    order({ data, __state: { cur: 'fix' } }); expect(H.last.cur.even).toBe(true); // two equal answers
  });
  it('a bill due in 2 days takes the first card, with one main button', () => {
    expect(order({ data, bills: 'dueSoon' })).toEqual(['Bill', 'Yesterday', 'Save']); expect(H.last.cur.even).toBe(false);
  });
  it('card debt comes before a subscription', () => { expect(order({ data, moneyStep: 'debt' })[0]).toBe('Card'); });
  it('nothing to ask or fix: the day comes straight after auto-save', () => {
    expect(order({ data: { ...data, SUB: null } }).slice(0, 2)).toEqual(['Save', 'Yesterday']);
    expect(order({ data: { ...data, TD: { ...buildTodayMine(s), sub: null, fix: null } } }).slice(0, 2)).toEqual(['Save', 'Last day']);
  });
  it('the insurance question shares the Save slot but is not auto-save, so it stays last', () => {
    const ready = { ...data, TD: buildTodayMine(s), EMG: { saved: 200, target: 100 } };
    order({ data: ready }); expect(H.last.cur.title).not.toMatch(/insurance/);
    order({ data: ready, __state: { cur: 'save' } }); expect(H.last.cur.title).toMatch(/insurance/); expect(H.last.steps.length).toBe(3);
  });
  it('the streak shows only once there is one, and Save still says it is not live', () => {
    order({ data }); expect(H.last.hasStreak).toBe(false);
    order({ data, scenario: 'day4' }); expect(H.last.hasStreak).toBe(true);
    order({ data, __state: { cur: 'save' } }); expect(H.last.cur.soon).toBe(true); expect(H.last.kickRow).toBe(true);
  });
  it('your own statements keep their date on screen', () => {
    order({ data: { ...data, TD: buildTodayMine(s) } }); expect(H.last.verdictSub).toMatch(/^From your statements, up to \d+ \w{3}$/);
  });
  it('a monthly charge that stopped months ago is not asked about as if it still ran', () => {
    const t = (date: string, merchant: string, amount: number) => ({ id: date + merchant, account: 'bank:x', date, desc: merchant, merchant, amount, dir: 'debit', category: merchant === 'Netflix' ? 'Subscriptions' : 'Groceries', source: 'bank' }) as never;
    const ds = (months: string[]) => ({ ...emptyDataset('q'), txns: [...months.map((m) => t(`2026-${m}-08`, 'Netflix', 64900)), t('2026-10-15', 'Corner shop', 5000)] });
    expect(buildTodayMine(ds(['03', '04', '05'])).sub).toBeNull();
    expect(buildTodayMine(ds(['08', '09', '10'])).sub).toMatchObject({ title: 'Netflix takes ₹649 a month. Still using it?', sub: '₹7,788 a year' });
  });
  it('a yearly plan is not multiplied by 12', () => {
    const r = { merchant: 'X', category: 'Subscriptions', amount: 119900, cadence: 'yearly', count: 2, lastDate: '2026-10-08' } as never;
    expect(subCardFrom([], [r])).toMatchObject({ title: 'X takes ₹1,199 a year. Still using it?', sub: 'Last charged 8 Oct' });
  });
});
