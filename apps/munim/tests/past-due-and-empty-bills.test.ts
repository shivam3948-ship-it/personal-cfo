// D-135: a card bill past its date that Munim can't see was paid is never "₹0 owed", and the rules answer about bills reads as a
// sentence with only a card statement. The sample family's card, cut down; no real rows.
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo as cachedDemo } from '@core/demo';
import { inr } from '@core/money';
import { creditPicture } from '@core/finance/credit';
import type { Dataset } from '@core/types';
import { buildCredit } from '@/lib/views/credit';
import { runOffline } from '@/lib/agent/offline';
import Credit from '@/screens/Credit';

const loadDemo = async (): Promise<Dataset> => ({ ...(await cachedDemo()) }); // it is cached: change a copy, never the shared one
const R0 = (p: number) => inr(Math.round(p / 100) * 100);
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const show = (ds: Dataset, today: string, variant: 'standard' | 'bharat' = 'standard', open = 'none') => text(renderToStaticMarkup(createElement(Credit as never, { theme: 'light', variant, open, data: buildCredit(ds, undefined, today) } as never)));
/** Only the card's statements: no bank, loans, policies or report. */
async function cardOnly(): Promise<Dataset> {
  const d = await loadDemo(); const card = d.accounts.filter((a) => a.kind === 'card');
  return { ...d, accounts: card, txns: d.txns.filter((t) => t.account.startsWith('card:')), loans: [], policies: [], offers: [], notices: [], credit: undefined, portfolio: undefined } as unknown as Dataset;
}
const ask = (ds: Dataset, lang: 'en' | 'hi', q: string) => runOffline([{ role: 'user', content: q }], { ds, sid: `pd-${lang}-${q}`, lang, adviceMode: 'guided', addAction: (_: string, a: object) => ({ ...a, id: 'x', createdAt: '' }) } as never);
const pin = process.env.MUNIM_SAMPLE_SHIFT;
afterEach(() => { vi.useRealTimers(); process.env.MUNIM_SAMPLE_SHIFT = pin; });

describe('Credit: a past-due bill Munim can’t see was paid (D-135)', () => {
  it('names the amount and the doubt instead of ₹0, in both languages', async () => {
    const ds = await cardOnly(), c = creditPicture(ds, '2027-01-10');
    expect(c.owe.total).toBe(0); expect(c.owe.unconfirmed.count).toBe(1);
    const bill = c.cards[0]; expect(c.owe.unconfirmed.amount).toBe(bill.totalDue - bill.paid);
    const amount = R0(c.owe.unconfirmed.amount);
    expect(show(ds, '2027-01-10')).toContain(`What you owe ${amount}, if not paid yet This card bill is past its due date. Munim can’t see whether you paid it.`);
    expect(show(ds, '2027-01-10', 'bharat')).toContain(`आप पर कुल उधार ${amount}, अगर अब तक नहीं भरा इस कार्ड बिल की आख़िरी तारीख़ निकल चुकी है।`);
    for (const v of ['standard', 'bharat'] as const) expect(show(ds, '2027-01-10', v, 'parts')).not.toMatch(/₹0(?![\d,])/);
  });
  it('with loan papers, the total stays what is certain and the bill is said beside it', async () => {
    const ds = await loadDemoWithPapers(), late = '2027-01-10', c = creditPicture(ds, late);
    expect(c.owe.total).toBe(c.owe.loans); expect(show(ds, late)).toContain(`${R0(c.owe.total)} Plus ${R0(c.owe.unconfirmed.amount)} if you haven’t paid 1 card bill past its due date.`);
  });
  it('the sheet beside loans says the bill too, never ₹0 on card bills', async () => {
    const ds = await loadDemoWithPapers(), late = '2027-01-10', o = creditPicture(ds, late).owe;
    expect(show(ds, late, 'standard', 'parts')).toContain(`${R0(o.unconfirmed.amount)} on card bills, if not paid yet · ${R0(o.loans)} on loans`);
    expect(show(ds, late, 'bharat', 'parts')).not.toMatch(/₹0(?![\d,])/);
  });
  it('a bill paid late, seen in the bank statement, is not in doubt', async () => {
    const ds = await loadDemo(), bill = creditPicture(ds).cards[0], bank = ds.txns.find((t) => t.account.startsWith('bank:'))!;
    ds.txns = [...ds.txns, { ...bank, id: 'late', date: '2026-10-27', dir: 'debit', amount: bill.totalDue, category: 'Card bill payment' }];
    expect(creditPicture(ds, '2026-10-28').owe.unconfirmed.count).toBe(0); expect(show(ds, '2026-10-28')).not.toContain('if you haven’t paid');
  });
  it('a bill still ahead changes nothing', async () => {
    const ds = await loadDemo(), c = creditPicture(ds);
    expect(c.owe.unconfirmed).toEqual({ count: 0, amount: 0 }); expect(show(ds, c.asOf)).not.toMatch(/if not paid yet|if you haven’t paid/);
  });
});

describe('Ask without AI: "What bills are due?" (D-135)', () => {
  it('no payments ahead: says so, and what to add, with no ₹0, null or empty list', async () => {
    const ds = await cardOnly(); ds.cardStatements = ds.cardStatements.map((s) => ({ ...s, dueDate: s.periodStart })); ds.txns = ds.txns.slice(0, 1);
    for (const lang of ['en', 'hi'] as const) {
      const a = (await ask(ds, lang, lang === 'en' ? 'What bills are due before salary?' : 'सैलरी से पहले कौन से बिल भरने हैं?')).answer;
      expect(a).not.toMatch(/null|undefined|₹0|: \.|: ।/); expect(a).toMatch(lang === 'en' ? /can't see any payments coming up.*Add a bank statement/ : /भुगतान नहीं दिखता.*बैंक स्टेटमेंट जोड़ें/);
    }
  });
  it('a card bill ahead but no bank: the bill, and nothing said to be left', async () => {
    const ds = await cardOnly();
    for (const lang of ['en', 'hi'] as const) for (const q of ['What bills are due?', 'How did my week go?']) {
      const a = (await ask(ds, lang, q)).answer; expect(a, a).not.toMatch(/null|undefined|leaving|before salary|you earned|बचेंगे|सैलरी से पहले|आमदनी/);
    }
    expect((await ask(ds, 'en', 'What bills are due?')).answer).toMatch(/Coming up: Credit card bill ₹[\d,]+ on 24 October/);
  });
  it('the sample family keeps its answer; dates already gone are not "coming up"', async () => {
    const ds = await loadDemo();
    expect((await ask(ds, 'en', 'What bills are due?')).answer).toMatch(/^Coming up: .* is due before salary, leaving ₹[\d,]+ in the bank\. Shall I/);
    delete process.env.MUNIM_SAMPLE_SHIFT; vi.useFakeTimers({ now: new Date('2026-10-23T06:00:00Z'), toFake: ['Date'] });
    const a = (await ask(ds, 'en', 'What bills are due?')).answer;
    expect(a).not.toContain('20 October'); expect(a).toContain('Your statements run to 15 October. Counting from that day: ₹');
  });
  const at = (iso: string) => { delete process.env.MUNIM_SAMPLE_SHIFT; vi.useFakeTimers({ now: new Date(iso + 'T06:00:00Z'), toFake: ['Date'] }); };
  it('old statements: says they are old and where the EMIs are, and the briefing drops the finished window', async () => {
    const ds = await loadDemo(); at('2026-11-20');
    expect((await ask(ds, 'en', 'What bills are due?')).answer).toContain('Your statements stop at 15 October');
    expect((await ask(ds, 'hi', 'कौन से बिल भरने हैं?')).answer).toContain('उधार टैब');
    for (const l of ['en', 'hi'] as const) expect((await ask(ds, l, 'How did my week go?')).answer).not.toMatch(/due before salary|due within|भुगतान हैं/);
  });
  it('a salary that stopped: no "₹0 is due", and the balance is not called free', async () => {
    const ds = await loadDemo(); ds.txns = ds.txns.filter((t) => t.category !== 'Salary' || t.date < '2026-09-01');
    for (const l of ['en', 'hi'] as const) for (const q of ['What bills are due?', 'How did my week go?']) expect((await ask(ds, l, q)).answer).not.toMatch(/₹0(?![\d,])|leaving|बचेंगे/);
  });
  it('Hindi offers the card reminder too', async () => {
    expect((await ask(await loadDemo(), 'hi', 'सैलरी से पहले कौन से बिल भरने हैं?')).answer).toContain('रिमाइंडर बना दूँ?');
  });
});
