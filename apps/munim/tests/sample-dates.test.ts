// The sample family's dates never go stale (D-120): what a visitor sees months from now, on every screen and in Ask.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { shiftSample } from '@core/sampleClock';
import type { Dataset } from '@core/types';
import { VIEWS } from '@/lib/views/registry';
import { respond } from '@/lib/agent';
import Today from '@/screens/Today';
import Invest from '@/screens/Invest';
import Spends from '@/screens/Spends';
import Ask from '@/screens/Ask';
import SundayCall from '@/screens/SundayCall';
import Recaps from '@/screens/Recaps';
import MonthClose from '@/screens/MonthClose';

const S = { id: 'sample', kind: 'sample', memberLabel: 'Me', displayName: 'Rohan', adviceMode: 'demo' } as never;
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const SCREENS: [string, unknown, keyof typeof VIEWS | null][] = [['Today', Today, 'today'], ['Invest', Invest, 'invest'], ['Spends', Spends, 'spends'], ['Ask', Ask, null], ['SundayCall', SundayCall, null], ['Recaps', Recaps, null], ['MonthClose', MonthClose, null]];

let base: Dataset; const pin = process.env.MUNIM_SAMPLE_SHIFT;
beforeAll(async () => { base = await loadDemo(); });
afterAll(() => { process.env.MUNIM_SAMPLE_SHIFT = pin; });
const at = (k: number) => { process.env.MUNIM_SAMPLE_SHIFT = String(k); return shiftSample(base, k); };
const render = (C: unknown, view: keyof typeof VIEWS | null, ds: Dataset, lang: string, extra = {}) =>
  text(renderToStaticMarkup(createElement(C as never, { theme: 'light', state: 'ready', today: '2026-10-15', variant: lang === 'hi' ? 'bharat' : 'standard', ...(view ? { data: (VIEWS[view] as (d: Dataset, s: never) => unknown)(ds, S) } : {}), ...extra })));

describe('screens, moved four months (July–October become November–February)', () => {
  for (const [name, C, view] of SCREENS) for (const lang of ['en', 'hi']) it(`${name} (${lang}) names no month the documents were written in`, () => {
    const t = render(C, view, at(4), lang);
    expect(t).not.toMatch(/\b(Jul|July|Aug|August|Sep|September|Oct|October)\b|जुलाई|अगस्त|सितंबर|अक्टूबर/);
    expect(t).not.toMatch(/NaN|undefined|Invalid/);
  });
});

it('Today and Invest show the same rupees and yearly return in every month', () => {
  const figs = (t: string) => t.match(/₹[\d,]+|\d+\.\d% a year/g);
  const T0 = figs(render(Today, 'today', at(0), 'en')), I0 = VIEWS.invest(at(0), S) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (let k = 1; k <= 14; k++) {
    expect(figs(render(Today, 'today', at(k), 'en')), `+${k}`).toEqual(T0);
    const v = VIEWS.invest(at(k), S) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect([v.EF, v.BUF, v.BANK, v.PF.value, v.PF.xirr, v.XRS.taxSave]).toEqual([I0.EF, I0.BUF, I0.BANK, I0.PF.value, I0.PF.xirr, I0.XRS.taxSave]);
    expect(v.NIFTY, 'the index chart keeps its real dates and prices').toEqual(I0.NIFTY);
  }
});

it('Spends keeps its months in order across October to December', () => {
  // {"09":…,"10":…,"11":…} lists "10" and "11" first: numeric-looking keys sort before "09"
  const v0 = VIEWS.spends(at(0), S) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (let k = 1; k <= 14; k++) {
    const v = VIEWS.spends(at(k), S) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(v.INCOME, `+${k}`).toBe(v0.INCOME);
    expect(v.MONTHS.map((m: unknown[]) => m.slice(1))).toEqual(v0.MONTHS.map((m: unknown[]) => m.slice(1)));
  }
});

describe('Ask, with the AI off', () => {
  const Q = ['Should I prepay my personal loan?', 'What bills are due?', 'When is my credit card bill due?', 'Give me my Sunday briefing', 'मेरे कौन से बिल आने वाले हैं?', 'What subscriptions am I paying for?'];
  for (const q of Q) it(q, async () => {
    const ds = at(4), r = await respond([{ role: 'user', content: q }], `sample:dates-${q}`, ds, 'auto', true, 'demo', {});
    expect(r.answer).not.toMatch(/\b(Jul|July|Aug|August|Sep|September|Oct|October)\b|जुलाई|अगस्त|सितंबर|अक्टूबर/);
    expect(r.check.ok).toBe(true);
  });
  it('the loan answer names the new date, not 20 December', async () => {
    const r = await respond([{ role: 'user', content: 'Should I prepay my personal loan?' }], 'sample:dates-loan', at(4), 'en', true, 'demo', {});
    expect(r.answer).not.toMatch(/20 Dec/);
  });
});
