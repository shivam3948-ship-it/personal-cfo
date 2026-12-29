// One definition each for the starter buffer and the emergency fund (D-112, the owner's call of 23 Dec):
//   starter buffer  = bank balance only                                  against 1 month of essentials
//   emergency fund  = bank balance + liquid, debt and arbitrage funds    against 6 months of essentials
// On 23 Dec Ask said the emergency fund "covers only 1 month" while Invest said 3.4 of 6, and Today's starter buffer was a
// typed-in ₹12,400. This file proves the figures are the same on Today, on Invest, in the plan sheet and in Ask's tool
// results and answers: on the sample family and on data shaped like the primary user's month (UPI to people, small shops,
// unknown payees), as .claude/rules/testing.md requires. Expected values are hand-computed, not read back from the engine.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import type { Dataset } from '@core/types';
import { safetyNet, starterBuffer } from '@core/finance/essentials';
import { buildToday } from '@/lib/views/today';
import { buildTodayMine } from '@/lib/views/todayMine';
import { buildInvest } from '@/lib/views/invest';
import { moneyPathPaise } from '@/lib/views/moneyPath';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { respond } from '@/lib/agent';
import Today from '@/screens/Today';
import Invest from '@/screens/Invest';
import { primaryUser, SAVER_FUNDS } from '../../../packages/core/tests/synth/primaryUser';

vi.mock('@/ui/dc', async (orig) => {
  const m = await orig<typeof import('@/ui/dc')>();
  return { ...m, useDC: (C: new (p: Record<string, unknown>) => { state: object; renderVals: () => unknown }, props: Record<string, unknown>) => { const i = new C(props); i.state = { ...i.state, ...((props.__state as object) ?? {}) }; return i.renderVals(); } };
});
const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const R = (rupees: number) => '₹' + rupees.toLocaleString('en-IN');
const who = { kind: 'user' as const, memberLabel: 'Me', displayName: 'Asha' };

// hand-computed, in whole rupees (paise rounded as every screen rounds them)
interface Want { buf: [saved: number, target: number, full: boolean]; ef: [have: number, target: number, gap: number, months: number]; bank: number; funds: number }
const CASES: [string, () => Promise<Dataset> | Dataset, Want][] = [
  // essentials ₹83,414 a month (the July health premium counts in its month, D-186); bank ₹1,41,763.65; debt fund ₹1,28,962
  ['sample family', loadDemo, { buf: [141764, 83414, true], ef: [270726, 500484, 229758, 3.2], bank: 141764, funds: 128962 }],
  // essentials ₹11,939 a month (packages/core/tests/synth/primaryUser.ts); bank ₹10,736 after a ₹16,000 gift; no funds
  ['primary user, short of one month', () => primaryUser({ bigGift: true }), { buf: [10736, 11939, false], ef: [10736, 71634, 60898, 0.9], bank: 10736, funds: 0 }],
  // same saver without the gift (bank ₹26,736), plus a liquid fund ₹20,000 and an arbitrage fund ₹15,000; a ₹30,000 index fund counts for neither
  ['primary user with liquid and arbitrage funds', () => primaryUser({ holdings: SAVER_FUNDS }), { buf: [26736, 11939, true], ef: [61736, 71634, 9898, 5.2], bank: 26736, funds: 35000 }],
];

describe.each(CASES)('starter buffer and emergency fund are one figure everywhere: %s', (name, load, want) => {
  const ctxOf = (ds: Dataset): ToolCtx => ({ ds, sid: 'mp-' + name, lang: 'en', adviceMode: 'guided', addAction: ((_s: string, a: object) => ({ ...a, id: 'a1', createdAt: '2026-10-08' })) as never });
  const [bSaved, bTarget, bFull] = want.buf, [have, target, gap, months] = want.ef;

  it('engine: the two functions give the hand-computed figures', async () => {
    const ds = await load(), b = starterBuffer(ds), n = safetyNet(ds);
    expect([Math.round(b.saved / 100), Math.round(b.target / 100), b.full]).toEqual([bSaved, bTarget, bFull]);
    expect([Math.round(n.have / 100), Math.round(n.target / 100), Math.round(n.gap / 100), n.months]).toEqual([have, target, gap, months]);
    expect([Math.round(n.bank / 100), Math.round(n.debtFunds / 100)]).toEqual([want.bank, want.funds]);
    expect(b.saved).toBe(n.bank); // the buffer is the bank part of the emergency fund, nothing else
  });

  it('Today: the view model and the rendered check-in card carry them (both steps of the money path)', async () => {
    const ds = await load(), t = buildToday(ds, who);
    expect(t.BUF).toEqual({ saved: bSaved, target: bTarget });
    expect(t.EMG).toEqual({ saved: have, target });
    expect(t.ESS).toBe(bTarget);
    const render = (moneyStep: string, state: object = { cur: 'save' }) => text(renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', moneyStep, data: { ...t, NAME: 'Asha' }, __state: state })));
    expect(render('buffer')).toMatch(new RegExp(`Save · starter buffer.*${R(bSaved)} saved of ${R(bTarget)}`));
    expect(render('buffer')).not.toContain('12,400'); // the figure that was typed into the design
    expect(render('emergency')).toMatch(new RegExp(`Save · emergency fund.*${R(have)} saved of ${R(target)}`));
    // "Why this?" lists the path with both targets
    const why = render('emergency', { why: true });
    expect(why).toContain(`1 month of essentials, ${R(bTarget)}`);
    expect(why).toContain(`6 months of essentials, ${R(target)}`);
    // Hindi shows the same figures
    const hi = text(renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', variant: 'bharat', moneyStep: 'buffer', data: { ...t, NAME: 'Asha' }, __state: { cur: 'save' } })));
    expect(hi).toMatch(new RegExp(`बचत · शुरुआती बफ़र.*${R(bTarget)} में से ${R(bSaved)} जमा`));
  });

  it('Today on your own statements: the same emergency fund figure on the check-in card', async () => {
    if (name === 'sample family') return; // the sample family's day has no TD block
    const ds = await load(), t = buildToday(ds, who), td = buildTodayMine(ds, '2026-10-08');
    const save = text(renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', data: { ...t, NAME: 'Asha', TD: td }, __state: { cur: 'save' } })));
    expect(save).toMatch(new RegExp(`Save · emergency fund.*${R(have)} saved of ${R(target)}`));
  });

  it('Invest: the row, the full card and the plan sheet carry them, in English and Hindi', async () => {
    const ds = await load();
    const v = name === 'sample family' ? buildInvest(ds) : { ...buildInvest(ds), PF: null, XRS: null, NIFTY: null, CAS_SRC: 'yours', _mine: true };
    const mp = moneyPathPaise(ds);
    expect(v.EF).toEqual(mp.EF); expect(v.BUF).toEqual(mp.BUF);
    expect([Math.round(v.EF.have / 100), Math.round(v.EF.target / 100), Math.round(v.EF.gap / 100), v.EF.months]).toEqual([have, target, gap, months]);
    expect([Math.round(v.BUF.saved / 100), Math.round(v.BUF.target / 100), v.BUF.full]).toEqual([bSaved, bTarget, bFull]);
    const render = (extra: Record<string, unknown> = {}) => text(renderToStaticMarkup(createElement(Invest as never, { theme: 'light', state: 'ready', data: v, ...extra })));
    const main = render();
    expect(main).toContain(`${months} of 6 months`);
    const plan = render({ open: 'plan' });
    expect(plan).toContain(`${R(gap)} to go (${R(want.bank)} in the bank${want.funds ? ` + ${R(want.funds)} debt fund` : ''}).`);
    expect(plan).toContain(`Essentials ${R(bTarget)} a month`);
    if (name !== 'sample family') expect(main).toContain(`${R(have)} of ${R(target)}`); // a saver without a CAS gets the full card
    const planHi = render({ open: 'plan', variant: 'bharat' });
    expect(planHi).toContain(`अभी ${R(gap)} और चाहिए (बैंक में ${R(want.bank)}`);
    if (name === 'sample family') { // the money path sheet exists for the sample family only
      const path = render({ open: 'path' });
      expect(path).toContain(`1 month of essentials (${R(bTarget)}) was in your account on 15 Oct.`);
      expect(path).toContain(`${months} of 6 months · ${R(have)} of ${R(target)}`);
    }
    expect(main + plan).not.toMatch(/NaN|undefined/);
  });

  it("Ask's tool results carry them: emergency_fund, advice_plan and simulate_prepayment", async () => {
    const ds = await load(), ctx = ctxOf(ds);
    const ef = (await runTool('emergency_fund', {}, ctx)).result as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(ef).toMatchObject({ have: R(have), bank: R(want.bank), debt_and_liquid_funds: R(want.funds), essentials_per_month: R(bTarget), months_covered: months, target_months: 6, target: R(target), gap: R(gap) });
    expect(ef.starter_buffer).toMatchObject({ saved: R(bSaved), target: R(bTarget), full: bFull, counts: 'bank balance only', target_months: 1 });
    const plan = (await runTool('advice_plan', {}, ctx)).result as { steps: { step: string; finding: string; numbers: Record<string, unknown> }[] };
    const st = plan.steps.find((s) => s.step === 'emergency_fund')!;
    expect(st.numbers).toMatchObject({ months_now: months, target_months: 6, have_amount: R(have), target_amount: R(target), gap_amount: R(gap), essentials_per_month_amount: R(bTarget),
      starter_buffer_saved_amount: R(bSaved), starter_buffer_target_amount: R(bTarget), starter_buffer_full: bFull });
    expect(st.finding).toContain(`covers ${months} of 6 months of essentials: ${R(have)} of ${R(target)}`);
    expect(st.finding).not.toMatch(/of outflow/); // the retired calculation divided by every outflow
  });

  it('a prepayment is weighed against the same figures, when there is a loan paper', async () => {
    if (name === 'sample family') {
      const none = (await runTool('simulate_prepayment', { loan: 'car', amount_rupees: 50000 }, ctxOf(await load()))).result; // no paper: not checked, no saving made up (D-186)
      expect(JSON.stringify(none)).toMatch(/can’t read loan paper/); expect(none).not.toHaveProperty('emergency_months_after');
      const ctx = ctxOf(await loadDemoWithPapers());
      const pre = (await runTool('simulate_prepayment', { loan: 'car', amount_rupees: 50000 }, ctx)).result as Record<string, unknown>;
      // 2,70,725.65 − 50,000 = 2,20,725.65 ÷ 79,897.33 = 2.76 → 2.8. The buffer is judged on what is left after the dues before
      // salary, the figure this same result reports: ₹43,233 is under one month of essentials (₹79,897), so it is not kept
      expect(pre).toMatchObject({ emergency_months_now: 3.4, emergency_months_after: 2.8, emergency_target_months: 6, balance_after_dues_and_prepayment: R(43233), starter_buffer_target: R(79897), starter_buffer_kept_after_dues_and_prepayment: false });
      const small = (await runTool('simulate_prepayment', { loan: 'car', amount_rupees: 5000 }, ctx)).result as Record<string, unknown>;
      expect(small).toMatchObject({ balance_after_dues_and_prepayment: R(88233), starter_buffer_kept_after_dues_and_prepayment: true }); // 43,233 + 45,000 = ₹88,233 ≥ ₹79,897
    }
  });

  it('Ask without the AI says the same emergency fund figure, in English and Hindi', async () => {
    const ds = await load();
    for (const [q, lang] of [['How big is my emergency fund?', 'en'], ['मेरा इमरजेंसी फंड कितने महीने का है?', 'hi']] as const) {
      const r = await respond([{ role: 'user', content: q }], `mp-${name}-${lang}`, ds, lang, true, 'guided');
      expect(r.trace.map((t) => t.tool)).toContain('emergency_fund');
      expect(r.answer).toContain(R(have)); expect(r.answer).toContain(String(months)); expect(r.answer).toContain(R(target));
      expect(r.check.unverified).toEqual([]);
    }
  });
});
