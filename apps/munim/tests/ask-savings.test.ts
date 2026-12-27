// Savings = money left over + money invested (D-144), the same in the figures the AI gets and in Munim's own answers.
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { finalise } from '@core/ingest';
import { emptyDataset, type Dataset } from '@core/types';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { runOffline } from '@/lib/agent/offline';

const ctx = (ds: Dataset, lang: 'hi' | 'en' = 'en') => ({ ds, sid: 't', lang, adviceMode: 'guided', addAction: () => { throw new Error('no'); } }) as unknown as ToolCtx;
const ask = async (ds: Dataset, q: string, lang: 'hi' | 'en' = 'en') => (await runOffline([{ role: 'user', content: q }], ctx(ds, lang))).answer;
const acc = 'bank:2222';
/** One whole month: salary ₹50,000, rent, and maybe an investment. */
const month = (rent: number, invested: number, redeemed = 0): Dataset => {
  const rows: [string, string, number, 'debit' | 'credit'][] = [['01', 'NEFT*EMPLOYER PVT LTD*SALARY', 50000, 'credit'], ['02', 'NEFT RENT AUG', rent, 'debit'], ...(invested ? [['03', 'ACH MF SIP', invested, 'debit'] as [string, string, number, 'debit']] : []), ...(redeemed ? [['04', 'NEFT ICCL MUTUAL FUND REDEMPTION', redeemed, 'credit'] as [string, string, number, 'credit']] : []), ['31', 'UPI/DR/5/Swiggy/ICIC/swiggy@icici/UPI', 100, 'debit']];
  const ds: Dataset = { ...emptyDataset('one month'), accounts: [{ id: acc, kind: 'bank', last4: '2222', label: 'Bank ••2222' }], txns: rows.map(([d, desc, r, dir], i) => ({ id: `${i}`, date: `2026-08-${d}`, desc, amount: r * 100, dir, account: acc, source: 'bank_statement' as const, sourceFile: 's.pdf' })) };
  finalise(ds); ds.today = '2026-08-31'; return ds;
};

describe('what you saved', () => {
  it('the figures the AI gets carry both parts and their sum', async () => {
    const ds = await loadDemo();
    const last = ((await runTool('money_overview', {}, ctx(ds))).result as { months: Record<string, unknown>[] }).months.filter((m) => m.complete).at(-1)!;
    const want = { left_over: '₹5,894', invested: '₹10,000', saved: '₹15,894', savings_rate: '10.9%' };
    expect(last).toMatchObject(want);
    expect(last).not.toHaveProperty('surplus');
    expect(((await runTool('sunday_briefing', {}, ctx(ds))).result as { last_complete_month: object }).last_complete_month).toMatchObject(want);
  });
  it('Munim’s own answers say the sum, then the parts, in both languages', async () => {
    const ds = await loadDemo();
    expect(await ask(ds, 'How much did I save last month?')).toContain('you saved ₹15,894 (₹5,894 left over and ₹10,000 invested), 10.9% of income');
    expect(await ask(ds, 'पिछले महीने कितनी बचत हुई?', 'hi')).toContain('बचत ₹15,894 रही (₹5,894 बचे और ₹10,000 निवेश)');
    expect(await ask(ds, 'How did my week go?')).toContain('saved ₹15,894 (₹5,894 left over and ₹10,000 invested)');
  });
  const q = 'How much did I save last month?', qh = 'पिछले महीने कितनी बचत हुई?';
  it('nothing invested: no parts', async () => {
    expect(await ask(month(20000, 0), q)).toContain('so you saved ₹29,900, 59.8% of income');
  });
  it('more went out than came in: says by how much, investments included, as Spends does', async () => {
    expect(await ask(month(45000, 8000), q)).toContain('you saved ₹4,900: ₹8,000 invested, though ₹3,100 more went out than came in, 9.8% of income');
    expect(await ask(month(45000, 8000), qh, 'hi')).toContain('बचत ₹4,900 रही: ₹8,000 निवेश हुए, पर जितना आया उससे ₹3,100 ज़्यादा गए');
    const over = await ask(month(60000, 1000), q), overHi = await ask(month(60000, 1000), qh, 'hi');
    expect(over).toContain('₹11,100 more went out than came in, including ₹1,000 invested.'); expect(over).not.toMatch(/saved|-₹/);
    expect(overHi).toContain('जितना आया उससे ₹11,100 ज़्यादा गए (इसमें ₹1,000 निवेश है)'); expect(overHi).not.toMatch(/बचत|-₹/);
  });
  it('moving money from one fund to another, or taking it out, is not new savings', async () => {
    for (const ds of [month(45000, 100000, 100000), month(45000, 0, 100000)]) expect(await ask(ds, q)).toContain('you saved ₹4,900, 9.8% of income');
    expect(await ask(month(60000, 0, 100000), q)).toContain('you spent ₹10,100 more than you earned. Also in, but not counted as income: ₹1,00,000 from your investments.');
  });
  /** The month above with other money in it. */
  const plus = (...rows: [string, number][]): Dataset => { const m = month(45000, 8000), ds: Dataset = { ...m, txns: [...m.txns, ...rows.map(([desc, r], i) => ({ id: `x${i}`, date: '2026-08-10', desc, amount: r * 100, dir: 'credit' as const, account: acc, source: 'bank_statement' as const, sourceFile: 's.pdf' }))] }; finalise(ds); return ds; };
  it('a fund sale, a loan and money from a person are named, never counted as income (D-158)', async () => {
    const ds = plus(['NEFT ICCL MUTUAL FUND REDEMPTION', 7000], ['NEFT EXAMPLE FINANCE LOAN DISBURSAL', 90000], ['UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI', 3000]);
    const last = ((await runTool('money_overview', {}, ctx(ds))).result as { months: Record<string, unknown>[] }).months.at(-1)!;
    expect(last).toMatchObject({ income: '₹50,000', saved: '₹4,900', savings_rate: '9.8%', also_came_in_not_income: { from_investments: '₹7,000', loan_received: '₹90,000', from_people: '₹3,000' } });
    const a = await ask(ds, q), h = await ask(ds, qh, 'hi');
    expect(a).toContain('you earned ₹50,000'); expect(a).toContain('₹7,000 from your investments, ₹90,000 from a loan, ₹3,000 from people. Your statement doesn’t show what the money from people was for.');
    expect(h).toContain('आमदनी ₹50,000'); expect(h).toContain('आमदनी में नहीं गिना');
  });
  it('only money Munim can’t identify came in: income is not known, never ₹0', async () => {
    const m = month(20000, 0), ds: Dataset = { ...m, txns: m.txns.map((t) => (t.dir === 'credit' ? { ...t, desc: 'UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI' } : t)) }; finalise(ds);
    for (const [lang, question] of [['en', q], ['hi', qh]] as const) { const a = await ask(ds, question, lang); expect(a).not.toMatch(/₹0|null|undefined|-₹/); expect(a).toMatch(lang === 'en' ? /doesn’t show what you earned/ : /पता नहीं चलता/); }
  });
  it('no figure the AI gets about a month carries a minus', async () => {
    for (const ds of [await loadDemo(), month(60000, 1000), month(45000, 8000)]) for (const t of ['money_overview', 'sunday_briefing', 'advice_plan']) expect(JSON.stringify((await runTool(t, {}, ctx(ds))).result)).not.toMatch(/[-−]₹/);
  });
  it('a surplus question is answered with what was left over first', async () => {
    const a = await ask(await loadDemo(), 'What is my monthly surplus after EMIs and SIPs?');
    expect(a).toContain('₹5,894 left over'); expect(a.indexOf('₹5,894')).toBeLessThan(a.indexOf('₹15,894'));
  });
  it('only a card statement: income and savings are not known, never ₹0', async () => {
    const m = month(20000, 0), card: Dataset = { ...m, accounts: [{ id: 'card:1', kind: 'card', last4: '1111', label: 'Card' }], txns: m.txns.filter((t) => t.dir === 'debit').map((t) => ({ ...t, account: 'card:1', source: 'card_statement' as const })) };
    for (const [lang, question, need] of [['en', q, 'I need your bank statement'], ['hi', qh, 'बैंक स्टेटमेंट चाहिए']] as const) {
      const a = await ask(card, question, lang); expect(a).toContain(need); expect(a).not.toContain('₹0');
    }
    const o = (await runTool('money_overview', {}, ctx(card))).result as { months: object[] };
    expect(o.months.at(-1)).toMatchObject({ income: null, left_over: null, saved: null, savings_rate: null });
  });
});
