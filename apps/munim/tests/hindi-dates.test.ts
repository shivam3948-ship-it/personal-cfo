// Dates in Hindi (D-136): no screen, sheet or past month shows an English month ("15 Dec") when the app is in Hindi.
// Sheets live in a screen's own state, so this renders each one by setting that state directly.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import { buildTransactions, buildCategory } from '@/lib/views/spends';
import { buildInvest, buildXray } from '@/lib/views/invest';
import { buildCredit } from '@/lib/views/credit';
import { buildToday } from '@/lib/views/today';
import { fixHi } from '@/lib/views/todayMine';
import { leaks } from '@core/finance/picture';
import { buildHome } from '@/lib/views/home';
import Spends from '@/screens/Spends';
import Transactions from '@/screens/Transactions';
import Category from '@/screens/Category';
import Credit from '@/screens/Credit';
import Invest from '@/screens/Invest';
import Xray from '@/screens/Xray';
import Today from '@/screens/Today';

vi.mock('../ui/dc', async (original) => ({ ...(await original<any>()), useDC: (C: any, p: any) => { const c = new C(p); c.state = { ...c.state, ...p.inState }; return c.renderVals(); } }));

const text = (C: unknown, p: Record<string, unknown>) => renderToStaticMarkup(createElement(C as never, { theme: 'light', variant: 'bharat', state: 'ready', ...p } as never))
  .replace(/<style>[\s\S]*?<\/style>/g, '').replace(/aria-label="([^"]*)"/g, '>$1<').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const MONTH = /.{0,30}(?<![A-Za-z])(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)(?![A-Za-z]).{0,12}/g;
const english = (C: unknown, p: Record<string, unknown>) => text(C, p).match(MONTH) ?? [];

const ds = await loadDemo();
describe('no English dates in Hindi', () => {
  const sp = buildSpendsMain(ds), built = buildSpendsMain(ds, { reportFrom: null }), lk = leaks(ds);
  const own = { ...built, FIXES: built.FIXES.map((f) => ({ ...f, ...fixHi(f as { title: string; sub: string }, lk) })) }; // as lib/local/patch.ts does on the phone
  const months = [null, ...Object.keys(sp.PAST)];
  it('Spends: every sheet and month, for the sample family and for your own statements', () => {
    for (const data of [sp, own]) for (const month of months) for (const sheet of [null, 'pace', 'soon', 'months', 'data', 'money', 'sort'])
      expect(english(Spends, { data, inState: { month, sheet, allCats: true, changeOpen: true } }), `${data === own ? 'own' : 'sample'}/${month}/${sheet}`).toEqual([]);
    expect(text(Spends, { data: sp })).toMatch(/15 अक्टूबर · /); // the recent list, in words
  });
  it('All transactions: every month and every transaction', () => {
    const data = buildTransactions(ds);
    for (const month of months) { expect(english(Transactions, { data, month }), String(month)).toEqual([]);
      const n = (month ? data.PASTTX[month] : data.TX).length; for (let open = 0; open < n; open++) expect(english(Transactions, { data, month, inState: { open } }), `${month}/${open}`).toEqual([]); }
  });
  it('category pages, Credit, Invest, X-ray and Today', () => {
    const cat = buildCategory(ds);
    for (const c of Object.keys(cat.DATA)) expect(english(Category, { data: cat, cat: c }), c).toEqual([]);
    for (const open of ['none', 'math', 'parts', 'score']) for (const acc of [0, 1, 2]) expect(english(Credit, { data: buildCredit(ds), open, inState: { acc } }), open).toEqual([]);
    for (const open of ['none', 'plan', 'path', 'cover', 'cas', 'holdings']) expect(english(Invest, { data: buildInvest(ds), open }), open).toEqual([]);
    for (const open of ['none', 'plan', 'details']) for (const history of ['none', 'preview']) expect(english(Xray, { data: buildXray(ds, { adviceMode: 'guided' }), open, history }), open).toEqual([]);
    const today = { ...(buildHome as any)(ds, {}), ...(buildToday as any)(ds, {}) };
    for (const cur of [null, 'save', 'yday', 'fix']) for (const why of [false, true]) expect(english(Today, { data: today, inState: { cur, why } }), String(cur)).toEqual([]);
  });
});
