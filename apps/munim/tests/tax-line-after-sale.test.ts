// The tax line once you've sold funds this financial year (D-159). The sales may have used up the tax-free limit, so Invest and
// Ask say "Not checked yet" and why, never an amount. A fund sold completely counts too, though the CAS no longer holds it.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '@core/demo';
import { parseCas } from '@core/portfolio/cas';
import { moneyAudit } from '@core/finance/audit';
import { emptyDataset, type Dataset } from '@core/types';
import { readCasLines } from '@/lib/local/cas';
import { pfFrom, xrayFrom, xrsFrom } from '@/lib/views/portfolioBlocks';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { runOffline } from '@/lib/agent/offline';
import Invest from '@/screens/Invest';

const SAMPLE = fs.readFileSync(path.join(DATA_DIR, 'demo-cas', 'sample_cas_rohan.txt'), 'utf8');
/** A made-up fund, bought in 2022 and sold completely on the given day: 1,000 units at ₹10, out at ₹22. */
const soldFund = (day: string, name = 'Heron Large Cap Fund') => `
Heron Mutual Fund
Folio No: 5550001/11   PAN: OK   KYC: OK
H01LCDG-${name} - Direct Plan - Growth - ISIN: INF000H01LC1(Advisor: INZ000000000) Registrar : CAMS
Opening Unit Balance: 0.000
05-Jan-2022 Purchase 10,000.00 1,000.000 10.0000 1,000.000
${day} Redemption (22,000.00) (1,000.000) 22.0000 0.000
Closing Unit Balance: 0.000 NAV on 15-Oct-2026: INR 23.0000 Total Cost Value: 0.00 Market Value on 15-Oct-2026: INR 0.00
`;
const read = async (text: string) => (await readCasLines(text.split('\n'), parseCas(text))).cas!;
const dataset = (c: Awaited<ReturnType<typeof read>>): Dataset => ({ ...emptyDataset('t'), portfolio: { asOf: c.asOf, holdings: c.holdings, lastSale: c.lastSale, checks: [], source: 'Your CAS' } });
const ctx = (ds: Dataset, lang: 'hi' | 'en' = 'en') => ({ ds, sid: 't', lang, adviceMode: 'guided', addAction: () => { throw new Error('no actions here'); } }) as unknown as ToolCtx;
const text = (c: Awaited<ReturnType<typeof read>>, variant: string) => renderToStaticMarkup(createElement(Invest as never, { theme: 'light', state: 'ready', variant,
  data: { PF: pfFrom(c), XRS: xrsFrom(xrayFrom(c, {}, 't')), CAS_SRC: 'yours', _mine: true, NIFTY: null, ESSM: {}, BANK: 0, TERM_COVER: 0, ENDOW: null, DISC: '',
    EF: { bank: 0, debtFunds: 0, have: 0, essentialsPerMonth: 0, target: 0, gap: 0, months: null }, BUF: { saved: 0, target: 0, full: null } } }))
  .replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the tax line after a sale this financial year', async () => {
  const none = await read(SAMPLE), sold = await read(SAMPLE + soldFund('21-May-2026'));

  it('a fund sold completely is gone from the holdings, but its sale is remembered', () => {
    expect(sold.holdings).toEqual(none.holdings);
    expect([none.lastSale, sold.lastSale]).toEqual([null, '2026-05-21']);
  });
  it('Invest keeps the row and says why there is no amount, in English and Hindi', () => {
    expect(text(sold, 'en')).toMatch(/Tax you may save You’ve sold or switched funds this year Not checked yet/);
    expect(text(sold, 'en')).not.toMatch(/Tax you may save[^₹]*about ₹/);
    expect(text(sold, 'bharat')).toMatch(/बच सकने वाला टैक्स आपने इस साल फ़ंड बेचे या बदले हैं अभी जाँचा नहीं/);
  });
  it('without a sale this year the amount shows as before: no sale, a sale last year, or a debt fund sold', async () => {
    for (const c of [none, await read(SAMPLE + soldFund('20-Mar-2026')), await read(SAMPLE + soldFund('21-May-2026', 'Heron Liquid Fund'))]) {
      expect(text(c, 'en')).toMatch(/Tax you may save about ₹[1-9]/);
      expect(text(c, 'en')).not.toContain('sold or switched');
    }
  });
  it('a purchase that bounced is not a sale, though it prints minus units', async () => {
    const c = await read(SAMPLE + soldFund('21-May-2026').replace('Redemption (22,000.00)', 'Purchase Reversal - Payment not received (10,000.00)'));
    expect(c.lastSale).toBeNull(); expect(text(c, 'en')).toMatch(/Tax you may save about ₹[1-9]/);
  });
  it('a CAS saved before Munim read sales asks for the CAS again, on Invest and in Ask', async () => {
    const old = { ...none, lastSale: 'unread' as const };
    expect(text(old, 'en')).toContain('Tax you may save Add your CAS again to check Not checked yet');
    expect(text(old, 'bharat')).toContain('जाँचने के लिए अपना CAS फिर से जोड़ें अभी जाँचा नहीं');
    expect((await runOffline([{ role: 'user', content: 'How much tax can I save on my mutual fund?' }], ctx(dataset(old)))).answer).toMatch(/not checked yet\. Add your CAS again/);
  });
  it('Ask’s tool gives the AI no amount left and no saving, only what is true and why', async () => {
    const t = ((await runTool('portfolio_xray', {}, ctx(dataset(sold)))).result as Record<string, never>).tax_free_gains as Record<string, unknown>;
    expect(t.status).toBe('not_checked_yet');
    expect(Object.keys(t)).not.toContain('limit_left_this_year');
    expect(Object.keys(t)).not.toContain('future_tax_saved_if_booked');
    expect(Object.keys(t)).not.toContain('long_term_gains_available'); // with the limit, enough to work the amount out
    expect(t.plan).toBeNull();
    const before = ((await runTool('portfolio_xray', {}, ctx(dataset(none)))).result as Record<string, never>).tax_free_gains as Record<string, unknown>;
    expect(before.limit_left_this_year).toBe('₹1,25,000');
  });
  it('Ask without the AI says the same, in English and Hindi, whichever way it is asked', async () => {
    const qs = { en: ['How much tax can I save on my mutual fund?', 'How is my mutual fund doing?', 'Should I switch my mutual fund to a direct plan?'], hi: ['म्यूचुअल फ़ंड पर कितना टैक्स बचा सकता हूँ?', 'मेरे म्यूचुअल फ़ंड कैसे चल रहे हैं?', 'म्यूचुअल फ़ंड को डायरेक्ट प्लान में बदलूँ?'] };
    for (const lang of ['en', 'hi'] as const) for (const q of qs[lang]) {
      const a = (await runOffline([{ role: 'user', content: q }], ctx(dataset(sold), lang))).answer;
      expect(a, q).toMatch(lang === 'en' ? /not checked yet/ : /अभी जाँचा नहीं/);
      expect(a, q).not.toMatch(/undefined|up to ₹|₹1,25,000 तक|₹15,625/);
    }
  });
  it('the money audit does not claim it checked tax-free gains', () => {
    expect(moneyAudit(dataset(none), 'all').checked).toContain('tax-free gains');
    const a = moneyAudit(dataset(sold), 'all');
    expect(a.checked).not.toContain('tax-free gains');
    expect(JSON.stringify(a.findings)).not.toContain('tax_free_gains');
  });
});
