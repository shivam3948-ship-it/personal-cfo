// D-182: a CAS saved on the phone before the fix can hold a Regular fund marked Direct, because no distributor was on the folio.
// The plan is worked out again from the saved name on every load, so nobody has to add the file again.
import { expect, it, vi } from 'vitest';
import { loadCas } from '@/lib/local/cas';
import { pfFrom } from '@/lib/views/portfolioBlocks';

const DB = vi.hoisted(() => ({ cas: null as unknown }));
vi.mock('@/lib/local/idb', () => ({ idbGet: async () => DB.cas, idbPut: async () => {}, idbDel: async () => {} }));

const fund = (scheme: string, plan: string) => ({ isin: 'INF000' + scheme.length, scheme, amc: '', plan, category: 'Flexi cap', asset: 'equity', units: 100, nav: 20, navDate: '2026-10-15', cost: 100000, value: 200000, flows: [] });

it('an old saved CAS gets its plans from the fund names', async () => {
  DB.cas = { asOf: '2026-10-15', checks: [], addedAt: '', skipped: [], holdings: [fund('Heron Flexi Cap Fund - Regular Plan - Growth', 'Direct'), fund('Alpha Flexi Cap Fund - Direct Plan - Growth', 'Direct'), fund('Teak Flexi Cap Fund', 'Direct')] };
  const c = (await loadCas())!;
  expect(c.holdings.map((h) => h.plan)).toEqual(['Regular', 'Direct', 'Direct']);
  expect(pfFrom(c).allDirect).toBe(false);
  expect(pfFrom({ ...c, holdings: [c.holdings[1]] }).allDirect).toBe(true);
  expect(pfFrom({ ...c, holdings: [c.holdings[1], c.holdings[2]] }).allDirect).toBe(false); // no plan in the name: not known
});
