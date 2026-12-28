// Credit with card bills seen only in the bank statement (D-160), and no savings card on Spends (D-183).
import { readFileSync } from 'node:fs';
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

describe('Spends has no savings card (D-183)', () => {
  const draw = (ds: Dataset, variant: string) => renderToStaticMarkup(createElement(Spends as never, { theme: 'light', state: 'ready', data: buildSpendsMain(ds, { reportFrom: null }), variant } as never));
  it('whatever the bank holds: the pace line and its graph stay, with no offer to save beside them', async () => {
    const demo = await loadDemo();
    for (const [name, ds] of [['plenty', saver(20000)], ['little', saver(1500)], ['no balance', saver(undefined)], ['sample family', demo]] as const) for (const variant of variants) {
      const h = draw(ds, variant), t = spends(ds, variant), where = `${name}, ${variant}`;
      expect(h, where).toContain('</figure>'); expect(t, where).toMatch(variant === 'standard' ? /₹[\d,]+ below your usual pace/ : /आम रफ़्तार से ₹[\d,]+ कम/);
      expect(t, where).not.toMatch(/Savings first|didn’t spend|Other amount|Coming soon|extra to save|Can you save it|Save ₹[\d,]+ ·|सबसे पहले बचत|कम खर्च हुए|दूसरी रक़म|जल्द आ रहा है|अलग से बचाने|बचा सकते हैं|₹[\d,]+ बचत|undefined|NaN/);
    }
  });
  it('"What you can change" counts its fixes only', async () => {
    const data = buildSpendsMain(await loadDemo()), n = data.FIXES.length; expect(n).toBeGreaterThan(1);
    expect(text(Spends, { data, variant: 'standard' })).toContain(`What you can change ${n} fixes`);
    expect(text(Spends, { data, variant: 'bharat' })).toContain(`आप क्या बदल सकते हैं ${n} सुधार`);
  });
  it('no screen points at the card that is gone', () => {
    expect(readFileSync('screens/Category.jsx', 'utf8')).toContain('Compared with the same days of your usual month.');
    for (const f of ['Spends', 'Category']) for (const dir of ['designs/%.dc.html', 'screens/%.jsx']) expect(readFileSync(dir.replace('%', f), 'utf8'), f).not.toMatch(/Savings first|सबसे पहले बचत|openSoon|canSave/);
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
