// The sample family's calendar (D-120) never touches your own data: with the shift on or off, every screen of yours reads
// the same, in English and Hindi, and never shows the sample family's documents or findings. All rows here are made up.
import { afterAll, describe, expect, it, vi } from 'vitest';
// lets a test open a sheet or pick a month; without it `__state` is ignored
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return i.renderVals(); } };
});

import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import { buildCategory, buildTransactions } from '@/lib/views/spends';
import { VIEWS } from '@/lib/views/registry';
import { respond } from '@/lib/agent';
import { emptyDataset, type Dataset } from '@core/types';
import { primaryUser, SAVER_FUNDS } from '../../../packages/core/tests/synth/primaryUser';
import Spends from '@/screens/Spends';
import Category from '@/screens/Category';
import Transactions from '@/screens/Transactions';
import Invest from '@/screens/Invest';
import Today from '@/screens/Today';

const pin = process.env.MUNIM_SAMPLE_SHIFT;
afterAll(() => { process.env.MUNIM_SAMPLE_SHIFT = pin; });
const S = { id: 'me', kind: 'user', memberLabel: 'Me', displayName: '', adviceMode: 'guided' } as never;
const ds = primaryUser({ holdings: SAVER_FUNDS });
const main = buildSpendsMain(ds, { reportFrom: null });
const spends = { ...main, META: { ...main.META, files: [{ name: 'Bank ••2222', what: '40 transactions', check: '✓', nameHi: 'बैंक ••2222', whatHi: '40 लेन-देन', checkHi: '✓' }] }, _mine: true };
const at = (k: string, C: unknown, props: object) => { process.env.MUNIM_SAMPLE_SHIFT = k; return renderToStaticMarkup(createElement(C as never, { theme: 'light', state: 'ready', ...props } as never)).replace(/<style>[\s\S]*?<\/style>/g, ''); };
const SAMPLE = /4521|9012|cult\.fit|Orbit|LingoPro|Neem/;

for (const variant of ['standard', 'bharat']) describe(`your own data (${variant})`, () => {
  const cases: [string, unknown, object][] = [
    ...[null, '07', '08', '09'].map((month) => [`Spends ${month ?? 'now'}`, Spends, { data: spends, __state: { month } }] as [string, unknown, object]),
    ['Spends, your files', Spends, { data: spends, __state: { sheet: 'data' } }],
    ...Object.keys((buildCategory(ds) as { DATA: object }).DATA).map((cat) => [`Category ${cat}`, Category, { data: { ...buildCategory(ds), _mine: true }, cat }] as [string, unknown, object]),
    ['Transactions', Transactions, { data: { ...buildTransactions(ds), _mine: true } }],
    ['Invest', Invest, { data: { ...(VIEWS.invest(ds, S) as object), CAS_SRC: 'yours', NIFTY: null, _mine: true } }],
    ['Today', Today, { data: { ...(VIEWS.today(ds, S) as object), _mine: true } }],
  ];
  for (const [name, C, props] of cases) it(name, () => {
    const a = at('0', C, { variant, ...props });
    for (const k of ['2', '5']) expect(at(k, C, { variant, ...props })).toBe(a);
    if (name.startsWith('Spends')) { expect(a).not.toMatch(SAMPLE); expect(a).not.toMatch(/September report card|सितंबर का रिपोर्ट कार्ड|बंद किया पहला महीना/); }
  });
});

it('no compiled screen moves a name inside a list of months (October read as "Dec." in Hindi, review of 23 Dec)', () => {
  const dir = path.join(__dirname, '..', 'screens');
  for (const f of fs.readdirSync(dir)) expect(fs.readFileSync(path.join(dir, f), 'utf8'), f).not.toMatch(/['"]\s*,\s*SD\('[^' ]+'\)\s*,\s*['"]/);
});

describe('Ask with the AI off, when something is missing', () => {
  const ask = (d: Dataset, q: string) => respond([{ role: 'user', content: q }], `own:${q}`, d, 'auto', true, 'guided', {});
  const casOnly = { ...emptyDataset('cas only'), portfolio: { asOf: '2026-10-08', holdings: SAVER_FUNDS, checks: [], source: 'synthetic CAS' } } as Dataset;
  it('a CAS and no bank statement: the starter buffer is unknown, not ₹0', async () => {
    for (const q of ['How big is my starter buffer?', 'मेरा शुरुआती बफ़र कितना है?']) { const r = await ask(casOnly, q); expect(r.answer).not.toMatch(/₹0/); expect(r.answer).toMatch(/bank statement|बैंक स्टेटमेंट/); }
  });
  it('no monthly SIP: never "you haven’t missed a month", never "null%"', async () => {
    for (const q of ['Is my SIP habit good enough for my age?', 'क्या मेरी SIP काफ़ी है?']) { const r = await ask(casOnly, q); expect(r.answer).not.toMatch(/null|missed|नहीं छोड़ा/); }
  });
  const hiEn: [string, string][] = [['Is my money safe if the market falls?', 'बाज़ार गिरा तो मेरा पैसा सुरक्षित है?'], ['Where is my money going?', 'मेरा पैसा कहाँ जा रहा है?'], ['What bills are due?', 'कौन से बिल आने वाले हैं?'],
    ['Give me my Sunday briefing', 'रविवार की ब्रीफ़िंग दो'], ['Am I insured enough?', 'क्या मेरा बीमा काफ़ी है?'], ['What should I do?', 'मुझे क्या करना चाहिए?'], ['Where am I wrong with my mutual funds?', 'मेरे फ़ंड में क्या गलत है?']];
  for (const [en, hi] of hiEn) it(`a CAS only: "${en}" never says null, undefined, or a sample fact`, async () => {
    for (const q of [en, hi]) { const r = await ask(casOnly, q); expect(r.answer, q).not.toMatch(/null|undefined|NaN|माता-पिता 60|missed/); expect(r.answer, q).not.toMatch(SAMPLE); }
  });
  it('no full month yet: the emergency fund tool gives no ₹0 target or gap', async () => {
    const one = primaryUser(); const d = { ...one, txns: one.txns.filter((t) => t.date >= '2026-10-01') };
    const { runTool } = await import('@/lib/agent/tools');
    const r = (await runTool('emergency_fund', {}, { ds: d, adviceMode: 'guided' } as never)).result as Record<string, unknown>;
    expect(r).toMatchObject({ target: null, gap: null, essentials_per_month: null });
  });
});

describe('Invest with nothing of yours added', () => {
  for (const variant of ['standard', 'bharat']) for (const open of ['cover', 'path']) it(`#${open} never opens the sample family's sheet (${variant})`, () => {
    const h = at('0', Invest, { variant, open, state: 'empty', data: { ...(VIEWS.invest(emptyDataset('none'), S) as object), NIFTY: null, _mine: true } });
    expect(h).not.toMatch(/Tarang|NaN|role="dialog"/); expect(h).not.toMatch(SAMPLE);
  });
  it('a fund too new for a yearly return shows its value, not "null%"', () => {
    const v = VIEWS.invest(ds, S) as Record<string, object>;
    const h = at('0', Invest, { data: { ...v, PF: { ...v.PF, xirr: null }, CAS_SRC: 'yours', NIFTY: null, _mine: true } });
    expect(h).not.toMatch(/null%|XIRR/);
  });
});
