// Credit with card bills seen only in the bank statement (D-160), and the "Save ₹X" card when the bank doesn't hold ₹X (D-161).
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { renderVals: () => unknown }, props: Record<string, unknown>) => new C(props).renderVals() };
});
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { finalise } from '@core/ingest/finalise';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { essentialsByMonth, safetyNet } from '@core/finance/essentials';
import { buildCredit } from '@/lib/views/credit';
import { runOffline } from '@/lib/agent/offline';
import type { ToolCtx } from '@/lib/agent/tools';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import Credit from '@/screens/Credit';
import Spends from '@/screens/Spends';

const text = (screen: unknown, props: object) => renderToStaticMarkup(createElement(screen as never, { theme: 'light', state: 'ready', ...props } as never)).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const variants = ['standard', 'bharat'] as const;
/** Two full months of groceries at ₹9,000, then ₹3,000 by 12 Nov: ₹4,500-odd under the usual pace. `left` is the closing balance. */
function saver(left: number | undefined, extra: [string, string, number][] = []): Dataset {
  const ds = emptyDataset('made up'); ds.accounts.push({ id: 'bank:4521', kind: 'bank', last4: '4521', label: 'Bank ••4521' });
  const rows: [string, string, number][] = [['2026-09-01', 'UPI/ASHA KIRANA/groceries', 9000], ['2026-09-30', 'UPI/ASHA KIRANA/groceries', 10], ['2026-10-01', 'UPI/ASHA KIRANA/groceries', 9000], ['2026-10-31', 'UPI/ASHA KIRANA/groceries', 10], ['2026-11-01', 'UPI/ASHA KIRANA/groceries', 3000], ...extra, ['2026-11-12', 'UPI/ASHA KIRANA/groceries', 10]];
  ds.txns.push(...rows.map(([date, desc, r], i): Txn => ({ id: `r${String(i).padStart(3, '0')}`, account: 'bank:4521', date, desc, amount: r * 100, dir: 'debit', source: 'bank_statement', sourceFile: 'bank.pdf', ...(i === rows.length - 1 && left !== undefined ? { balance: left * 100 } : {}) })));
  finalise(ds); return ds;
}
const spends = (ds: Dataset, variant: string) => text(Spends, { data: buildSpendsMain(ds, { reportFrom: null }), variant });

describe('Spends suggests saving only what the bank holds', () => {
  it('enough in the bank: the suggestion shows, as for the sample family', async () => {
    expect(spends(saver(20000), 'standard')).toMatch(/Save the ₹[\d,]+ you didn’t spend/);
    expect(text(Spends, { data: buildSpendsMain(await loadDemo()), variant: 'standard' })).toMatch(/Save the ₹[\d,]+ you didn’t spend/);
  });
  it('less in the bank: says so with the balance and its date, and offers no amount anywhere', () => {
    const en = spends(saver(1500), 'standard'), hi = spends(saver(1500), 'bharat');
    expect(en).toContain('Nothing extra to save yet You spent less than usual, but your bank had ₹1,500 on 12 Nov.');
    expect(hi).toContain('अभी अलग से बचाने को कुछ नहीं आपने कम खर्च किया, पर 12 नवंबर को बैंक में ₹1,500 ही थे।');
    for (const t of [en, hi]) expect(t).not.toMatch(/Save (the )?₹|बचाएँ|₹[\d,]+ बचत|undefined|NaN/);
  });
  it('no balance to see: "not checked yet", never a suggestion', () => {
    expect(spends(saver(undefined), 'standard')).toContain('Can you save it? Not checked yet');
    expect(spends(saver(undefined), 'bharat')).toContain('अभी जाँचा नहीं');
  });
  it('all bank accounts count together', () => {
    const ds = saver(1500); ds.accounts.push({ id: 'bank:7788', kind: 'bank', last4: '7788', label: 'Bank ••7788', closing: 3000000, closingDate: '2026-11-10' });
    expect(buildSpendsMain(ds, { reportFrom: null }).META.bankHas).toBe(3150000);
    expect(spends(ds, 'standard')).toMatch(/Save the ₹/);
    ds.accounts.at(-1)!.closing = undefined; // one account's balance unseen: no figure is given for "your bank"
    expect(spends(ds, 'standard')).toContain('Not checked yet');
  });
  it('the statement’s closing balance wins over same-day rows listed newest first', () => {
    const ds = saver(20000); Object.assign(ds.accounts[0], { closing: 150000, closingDate: '2026-11-12' });
    expect(buildSpendsMain(ds, { reportFrom: null }).META.bankHas).toBe(150000);
  });
});

describe('The save card comes after the graph that shows why (D-183)', () => {
  const html = (ds: Dataset, variant: string, month?: string) => renderToStaticMarkup(createElement(Spends as never, { theme: 'light', state: 'ready', data: buildSpendsMain(ds, { reportFrom: null }), variant, month } as never));
  const cards: [string, number | undefined, string, string][] = [['the offer', 20000, 'you didn’t spend</b>', 'कम ख'], ['nothing extra to save', 1500, 'Nothing extra to save yet', 'अभी अलग से बचाने को कुछ नहीं'], ['not checked yet', undefined, 'Can you save it? Not checked yet', 'बचा सकते हैं या नहीं: अभी जाँचा नहीं']];
  for (const [name, left, en, hi] of cards) for (const variant of variants) it(`${name}, ${variant}`, () => {
    const h = html(saver(left), variant), graph = h.indexOf('</figure>'), split = h.indexOf('role="img"', graph);
    expect(graph).toBeGreaterThan(0); expect(split).toBeGreaterThan(graph);
    expect(h.slice(graph, split)).toContain(variant === 'standard' ? en : hi);
    expect(h.slice(h.indexOf('aria-labelledby="hero"'), graph)).not.toContain('background:var(--tint)'); // nothing between the pace line and its graph
  });
  it('a past month has a graph and no save card', () => {
    const ds = saver(20000), [past] = Object.keys(buildSpendsMain(ds, { reportFrom: null }).PAST), h = html(ds, 'standard', past);
    expect(h).toContain('</figure>'); expect(h).not.toMatch(/Save the ₹|Nothing extra to save yet|Not checked yet/);
  });
});

describe('Credit when card bills are only in the bank statement', () => {
  const CRED = 'UPI/DR/600000000001/CRED Club/UTIB/cred.club@/pay';
  const ds = saver(20000, [['2026-11-05', CRED, 7000], ['2026-11-06', CRED, 2500]]);
  it('shows the payments and asks for the card statement; never "no cards" and never ₹0 owed', () => {
    const en = text(Credit, { data: buildCredit(ds), variant: 'standard', open: 'parts' }), hi = text(Credit, { data: buildCredit(ds), variant: 'bharat', open: 'parts' });
    expect(en).toContain('What you owe Not checked yet'); expect(en).toContain('Credit card bills Seen in your bank statement ₹9,500 paid in Nov, in 2 payments');
    expect(hi).toContain('अभी जाँचा नहीं'); expect(hi).toContain('नवंबर में ₹9,500 भरे, 2 भुगतान में');
    for (const t of [en, hi]) expect(t).not.toMatch(/₹0\b|No cards or EMIs|कोई कार्ड या EMI नहीं|undefined|NaN/);
  });
  it('they leave spending, but Spends says they went out too, and never calls them left', () => {
    const d = buildSpendsMain(ds, { reportFrom: null });
    expect([d.NOTCOUNTED, d.UNCAT, d.CARDBILLS]).toEqual([950000, 0, 950000]);
    expect(spends(ds, 'standard')).toContain('₹3,010 Plus ₹9,500 of card bills. Add the card’s statement to see what you bought.');
    expect(spends(ds, 'standard')).toContain('spent more than came in ₹12,510');
    expect(spends(ds, 'bharat')).toContain('इसके अलावा कार्ड बिल के ₹9,500।');
  });
  it('Ask says the same about a finished month', async () => {
    const paid = saver(20000, [['2026-11-05', CRED, 7000]]);
    paid.txns = paid.txns.map((t) => (t.desc.startsWith('UPI/DR/6') ? { ...t, date: '2026-10-05' } : t)); paid.txns.push({ ...paid.txns[0], id: 's', date: '2026-10-01', desc: 'NEFT SALARY', dir: 'credit', amount: 4000000 }); finalise(paid);
    for (const [lang, q, want] of [['en', 'How much did I save last month?', /saved ₹23,990[\s\S]*already counts ₹7,000 of card bills/], ['hi', 'पिछले महीने बचत कितनी हुई?', /₹23,990[\s\S]*इसमें कार्ड बिल के ₹7,000 पहले से गिने हैं/]] as const) {
      const a = (await runOffline([{ role: 'user', content: q }], { ds: paid, sid: 't', lang, adviceMode: 'guided', addAction: () => { throw new Error('none'); } } as unknown as ToolCtx)).answer;
      expect(a).toMatch(want);
    }
  });
  it('the emergency fund counts the whole bill as essential, says so, and never looks bigger for it', async () => {
    const bills = saver(60000, [['2026-09-05', CRED, 6000], ['2026-10-05', CRED, 8000]]), none = saver(60000);
    expect(safetyNet(none).essentialsPerMonth).toBe(901000); expect(safetyNet(bills).essentialsPerMonth).toBe(1601000);
    expect(safetyNet(bills).months!).toBeLessThan(safetyNet(none).months!);
    expect(Object.values(essentialsByMonth(none))[0]).not.toHaveProperty('Card bills'); // no such bill, no extra row
    for (const [lang, q, want] of [['en', 'How big is my emergency fund?', /counts your card bills in full, ₹7,000 a month/], ['hi', 'मेरा इमरजेंसी फ़ंड कितना है?', /₹7,000 महीने के कार्ड बिल पूरे गिने हैं/], ['en', 'Where did my money go last month?', /You also paid ₹8,000 of card bills/]] as const) {
      const a = (await runOffline([{ role: 'user', content: q }], { ds: bills, sid: 't2', lang, adviceMode: 'guided', addAction: () => { throw new Error('none'); } } as unknown as ToolCtx)).answer;
      expect(a).toMatch(want);
    }
  });
  it('without any card payment the empty state is as before', () => { for (const variant of variants) expect(text(Credit, { data: buildCredit(saver(20000)), variant })).toMatch(/No cards or EMIs in your statements yet|अभी कोई कार्ड या EMI नहीं/); });
});
