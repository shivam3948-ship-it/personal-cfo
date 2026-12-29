// D-189: what the 29 Dec design review found on Home. The sample family and made-up statements only.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { loadDemo } from '@core/demo';
import { emptyDataset, type Dataset } from '@core/types';
import { buildToday } from '@/lib/views/today';
import { buildTodayMine } from '@/lib/views/todayMine';
import Today from '@/screens/Today';

vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return i.renderVals(); } };
});

const s = await loadDemo(), user = { kind: 'user' as const, memberLabel: 'Me', displayName: 'Asha' }, V = ['standard', 'bharat'] as const;
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const show = (data: object, props: object = {}, state: object = {}) => text(renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', today: '2026-10-15', data, __state: state, ...props } as never)));
const sample = buildToday(s, { kind: 'sample', memberLabel: 'Me', displayName: 'Rohan' });
const holdings = s.portfolio!.holdings;
const mine = (ds: Dataset) => ({ ...buildToday(ds, user), TD: { ...buildTodayMine(ds, '2026-10-15'), inv: !!ds.portfolio } });
const casOnly = { ...emptyDataset('c'), portfolio: { ...s.portfolio!, holdings } } as Dataset;

describe('Home tells the truth on any day (D-189)', () => {
  it('the sample card bill shows up to its due date, then goes, as your own does', () => {
    expect(sample.M0.cardDue).toBe('2026-10-24');
    for (const variant of V) {
      const due = variant === 'standard' ? 'due 24 Oct' : '24 अक्टूबर तक';
      expect(show(sample, { variant, today: '2026-10-24' })).toContain(due); expect(show(sample, { variant, today: '2026-10-25' })).not.toContain(due);
    }
  });
  it('the sample’s day is named by its date (it also spends on the 15th), never "yesterday"', () => {
    expect(show(sample, {}, { cur: 'yday' })).toContain('Your spending on 14 Oct');
    for (const variant of V) for (const offStep of ['none', 'reasons', 'pick']) expect(show(sample, { variant, offStep }, { cur: 'yday' })).not.toMatch(/Yesterday|(?<![\u0900-\u097F])कल[, ]/);
  });
  it('"Show the math" adds up to the rupee, for any paise', () => {
    const n = (x: string) => Number(x.replace(/[^\d]/g, '')) * (/^[−-]/.test(x) ? -1 : 1);
    for (const p of [0, 49, 50, 51, 99]) {
      const ds = { ...s, portfolio: { ...s.portfolio!, holdings: holdings.map((h, i) => (i ? h : { ...h, value: h.value + p })) } } as Dataset, m = buildToday(ds, user).M0;
      expect(n(m.inv) + n(m.bank) + n(m.loans), String(p)).toBe(n(m.total!));
    }
  });
  it('funds worth less than you put in read "below", with no minus sign', () => {
    const lost = { ...casOnly, portfolio: { ...casOnly.portfolio!, holdings: holdings.map((h) => ({ ...h, value: Math.round(h.cost * 0.9) })) } } as Dataset;
    expect(mine(lost).M0.gainDown).toBe(true); expect(mine(casOnly).M0.gainDown).toBe(false);
    expect(show(mine(lost), {}, { mathOpen: true })).toMatch(/Investments ₹[\d,]+ below what you put in/);
    expect(show(mine(lost), { variant: 'bharat' }, { mathOpen: true })).toMatch(/निवेश आपके लगाए पैसे से ₹[\d,]+ कम/);
    expect(show(mine(casOnly), {}, { mathOpen: true })).toMatch(/Investments ₹[\d,]+ above what you put in/);
  });
  it('no bank statement: says so, never a stated ₹0', () => {
    const t = show(mine(casOnly), {}, { mathOpen: true }), hi = show(mine(casOnly), { variant: 'bharat' }, { mathOpen: true });
    expect(t).toContain('Bank (none added)'); expect(t).not.toContain('latest statement balance'); expect(t).not.toContain('₹0 saved'); expect(t).toMatch(/Bank \(none added\) –/); expect(hi).toMatch(/बैंक \(नहीं जोड़ा\) –/);
    expect(t).toMatch(/₹[\d,]+ counted from your funds\. Add a bank statement for the rest\./); expect(hi).toContain('बाक़ी के लिए बैंक स्टेटमेंट जोड़ें');
    const none = show(mine(emptyDataset('n'))); expect(none).toMatch(/Net worth –/); expect(none).toContain('Add a bank statement to see what you have saved.');
  });
  it('the eye also hides the amounts in the bills and "Why this?" sheets', () => {
    const own = mine({ ...emptyDataset('b'), accounts: s.accounts, txns: s.txns, cardStatements: s.cardStatements } as Dataset);
    expect(own.TD.bills!.length).toBeGreaterThan(0);
    for (const variant of V) for (const open of [{ bills: true }, { why: true }]) {
      expect(show(own, { variant }, { ...open, hidden: true }).replace(/₹50(?![\d,])/g, ''), `${variant} ${JSON.stringify(open)}`).not.toMatch(/₹\s?\d/);
    }
  });
  it('the eye hides every amount of yours, on all three cards', () => {
    const own = mine({ ...emptyDataset('b'), accounts: s.accounts, txns: s.txns, cardStatements: s.cardStatements } as Dataset);
    for (const [name, data] of [['sample', sample], ['own', own], ['funds only', mine(casOnly)]] as const) for (const variant of V) for (const cur of ['save', 'fix', 'yday']) {
      const t = show(data, { variant }, { cur, hidden: true, mathOpen: true }).replace(/₹50(?![\d,])/g, ''); // ₹50 a day is Munim's offer, not your money
      expect(t, `${name} ${variant} ${cur}`).not.toMatch(/₹\s?\d/); expect(t).toContain('₹ • • • •');
    }
  });
});
