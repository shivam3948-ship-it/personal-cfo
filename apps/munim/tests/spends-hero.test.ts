// The Spends card on a phone (D-139): it fits any width, a finished month never says "Today", and the split adds up to the total.
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); return i.renderVals(); } };
});
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import type { Dataset } from '@core/types';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import Spends from '@/screens/Spends';
import { primaryUser } from '../../../packages/core/tests/synth/primaryUser';

const draw = (props: object) => renderToStaticMarkup(createElement(Spends as never, { theme: 'light', state: 'ready', ...props } as never));
const hero = (h: string) => h.slice(h.indexOf('aria-labelledby="hero"'), h.indexOf('</section>', h.indexOf('aria-labelledby="hero"')));
const rupees = (s: string) => [...s.matchAll(/₹([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
const until = (ds: Dataset, end: string): Dataset => ({ ...ds, txns: ds.txns.filter((t) => t.date <= end) });

const demo = await loadDemo(), mine = primaryUser();
const lastMonth = demo.txns.map((t) => t.date).sort().at(-1)!.slice(0, 7);
const [y, m] = lastMonth.split('-').map(Number);
const monthEnd = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10); // the last day of the month before the sample's current one
const ended = until(demo, monthEnd);
// a payment with paise in it on each side, so the parts round away from the total
const odd: Dataset = { ...ended, txns: [...ended.txns, ...['Rent', 'Paid to people'].map((category, i) => ({ ...ended.txns.find((t) => t.dir === 'debit')!, id: `odd${i}`, date: monthEnd, category, amount: 10_050 }))] };

describe('Spends card on a phone', () => {
  const sets: [string, Dataset, string | null][] = [['sample', demo, 'September'], ['your statements', mine, null], ['your statements, month over', ended, null], ['your statements, paise', odd, null]];
  for (const [name, ds, reportFrom] of sets) for (const variant of ['standard', 'bharat']) {
    const data = buildSpendsMain(ds, { reportFrom });
    for (const month of [undefined, ...Object.keys(data.PAST)]) it(`${name}, ${month ?? 'latest month'}, ${variant}`, () => {
      const h = hero(draw({ data, variant, month }));
      expect(h).toContain('grid-template-columns:minmax(0, 1fr)');
      expect(h).not.toMatch(/<svg width="[2-9]\d\d"/); // nothing with a fixed width wider than a small phone's card
      expect(h).not.toMatch(/NaN|undefined/);
      const [total] = rupees(h), split = rupees(h.match(/role="img" aria-label="([^"]*)" style="display:flex/)![1]);
      const invested = month ? data.PAST[month].iv : data.INVESTED;
      expect(split).toHaveLength(invested ? 4 : 3); // money invested is its own part of the total (D-142)
      if (invested) expect(split[3]).toBe(Math.round(invested / 100));
      expect(h).toContain(`grid-template-columns:repeat(${invested ? 2 : 3}, minmax(0, 1fr))`);
      expect(split.reduce((a, b) => a + b, 0)).toBe(total);
      const says = />(Today|आज)</.test(h);
      expect(says).toBe(name === 'sample' && !month); // on your own statements the latest day may be weeks ago
      if (name !== 'sample') expect(h).not.toMatch(/>(This month|इस महीने)</);
    });
  }
  it('the paise case really does round away from the total', () => {
    const d = buildSpendsMain(odd, { reportFrom: null }), r = (p: number) => Math.round(p / 100);
    const ev = Object.values(d.CAT).reduce((a, b) => a + b, 0), parts = [ev, d.FIXED, d.FAMILY + d.UNCAT];
    expect(parts.map(r).reduce((a, b) => a + b, 0)).not.toBe(r(parts.reduce((a, b) => a + b, 0)));
  });
});

describe('"See all categories"', () => {
  it('shows only when there are more than the six on the card, and never leaves an empty button behind', () => {
    const many = buildSpendsMain(demo), few = { ...many, CAT: Object.fromEntries(Object.entries(many.CAT).slice(0, 5)) };
    for (const variant of ['standard', 'bharat']) {
      expect(draw({ data: many, variant })).toMatch(/See all \d+ categories|सभी \d+ कैटेगरी देखें/);
      expect(draw({ data: few, variant })).not.toMatch(/See all \d|कैटेगरी देखें|<button[^>]*><\/button>/);
    }
  });
});
