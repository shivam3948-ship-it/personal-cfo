import { describe, expect, it } from 'vitest';
import { foundationPlan, RULES } from '@core/finance/advice';
import { safetyNet, starterBuffer } from '@core/finance/essentials';
import { demo, demoWithPapers, loadDemoWithPapers } from './helpers';
import { loadDemo } from '@core/demo';

describe('foundation-first guidance (D-021)', () => {
  it('orders steps debt → buffer → protection → invest, and picks the first real gap', async () => {
    const p = foundationPlan(await demoWithPapers());
    expect(p.steps.map((s) => s.id)).toEqual(['cash_flow', 'card_debt', 'high_interest_loans', 'emergency_fund', 'health_cover', 'life_cover', 'savings_policies', 'invest_surplus']);
    expect(p.steps.find((s) => s.id === 'card_debt')!.status).toBe('done');
    expect(p.firstGap!.id).toBe('high_interest_loans');
    expect(p.firstGap!.recommendation).toContain('20 December'); // personal loan lock-in from the document
    expect(p.firstGap!.numbers.best_prepay_now).toBe('car loan'); // only loans prepayable now are ranked
  });
  it('numbers come from the engine: the emergency fund and starter buffer are hand-checked (with policies, so yearly premiums are spread)', async () => {
    const p = foundationPlan(await loadDemoWithPapers());
    const ef = p.steps.find((s) => s.id === 'emergency_fund')!.numbers;
    // hand-computed for the sample family: essentials Jul 77,858.33 + Aug 82,867.33 + Sep 78,966.33 → average ₹79,897.33 a month;
    // emergency fund = bank ₹1,41,763.65 + debt fund ₹1,28,962.00 = ₹2,70,725.65 against 6 × ₹79,897.33 = ₹4,79,383.98
    expect(ef.essentials_per_month_amount).toBe(7989733);
    expect(ef.target_amount).toBe(7989733 * RULES.emergencyTargetMonths);
    expect(ef.have_amount).toBe(14176365 + 12896200);
    expect(ef.gap_amount).toBe(47938398 - 27072565);
    expect(ef.months_now).toBe(3.4); // 2,70,725.65 ÷ 79,897.33 = 3.39
    // starter buffer: the bank balance alone against 1 month of essentials: ₹1,41,763.65 ≥ ₹79,897.33, so it is full
    expect([ef.starter_buffer_saved_amount, ef.starter_buffer_target_amount, ef.starter_buffer_full]).toEqual([14176365, 7989733, true]);
  });
  it('the money path reads the same two functions as every screen (D-112): no second definition', async () => {
    const ds = await loadDemo();
    const st = foundationPlan(ds).steps.find((s) => s.id === 'emergency_fund')!, n = safetyNet(ds), b = starterBuffer(ds);
    expect(st.numbers).toMatchObject({ months_now: n.months, target_months: n.targetMonths, essentials_per_month_amount: n.essentialsPerMonth, have_amount: n.have, bank_amount: n.bank,
      debt_and_liquid_funds_amount: n.debtFunds, target_amount: n.target, gap_amount: n.gap, starter_buffer_saved_amount: b.saved, starter_buffer_target_amount: b.target, starter_buffer_full: b.full });
    expect(st.finding).toContain('covers 3.2 of 6 months of essentials: ₹2,70,726 of ₹5,00,484');
    expect(st.finding).not.toMatch(/1 month of outflow/); // the old figure (bank ÷ every outflow) that Ask quoted on 23 Dec
    expect(st.recommendation).toContain('₹2,29,758 to go');
    expect(st.status).toBe('review'); // short of 6 months, and another own account is seen but not uploaded
    // without the fund statement the same step counts the bank balance alone: 1,41,763.65 ÷ 83,414 = 1.7 months
    const bankOnly = await demo(), st2 = foundationPlan(bankOnly).steps.find((s) => s.id === 'emergency_fund')!;
    expect([st2.numbers.months_now, st2.numbers.have_amount, st2.numbers.debt_and_liquid_funds_amount]).toEqual([1.7, 14176365, 0]);
    expect(st2.numbers).toMatchObject({ months_now: safetyNet(bankOnly).months, gap_amount: safetyNet(bankOnly).gap });
  });
  it('life-cover shortfall reconciles', async () => {
    const p = foundationPlan(await demoWithPapers());
    const lc = p.steps.find((s) => s.id === 'life_cover')!.numbers;
    expect(lc.shortfall).toBe((lc.target_cover as number) - (lc.term_cover as number));
  });
  it('with no loan paper or policy, those steps are "not checked", never a gap or a pass (D-186)', async () => {
    const p = foundationPlan(await loadDemo()), step = (id: string) => p.steps.find((s) => s.id === id)!;
    for (const id of ['high_interest_loans', 'health_cover', 'life_cover', 'savings_policies']) {
      expect(step(id).status, id).toBe('unknown'); expect(step(id).finding, id).toMatch(/^Not checked: Munim can’t read (loan papers|insurance policies) yet/);
    }
    expect(step('life_cover').numbers).toMatchObject({ term_cover: null, times_income: null, shortfall: null });
    expect(JSON.stringify(p.steps)).not.toMatch(/No health policy found|No term life cover|No savings-type|No action needed on loans/);
    // the emergency fund is short, so investing more waits for it, although another own account may hold some of it
    expect(step('invest_surplus').status).toBe('review'); expect(step('invest_surplus').recommendation).toMatch(/^Fix the earlier steps first/);
  });
  it('with everything known in place, investing still waits for unread loans and insurance (D-186)', async () => {
    const rich = (ds: Awaited<ReturnType<typeof loadDemo>>) => { const d = structuredClone(ds); for (const t of d.txns) if (t.balance !== undefined) t.balance *= 10; return d; };
    const p = foundationPlan(rich(await loadDemo())), step = (id: string) => p.steps.find((s) => s.id === id)!;
    expect(step('emergency_fund').status).toBe('done');
    expect(step('invest_surplus').status).toBe('review'); expect(step('invest_surplus').recommendation).toMatch(/^(Munim hasn’t checked your loans or insurance|Fix the earlier steps first)/);
    for (const s of p.steps.filter((x) => x.status === 'todo')) expect(s.id).not.toBe('invest_surplus');
  });
  it('detects revolving card debt when a bill is not paid in full', async () => {
    const ds = structuredClone(await demo());
    ds.cardStatements[2] = { ...ds.cardStatements[2], payments: ds.cardStatements[2].prevBalance - 500000, charges: 61200 };
    const card = foundationPlan(ds).steps.find((s) => s.id === 'card_debt')!;
    expect(card.status).toBe('todo'); expect(card.numbers.cycles_revolving).toBe(1); expect(foundationPlan(ds).firstGap!.id).toBe('card_debt');
  });
  it('never names a product and never says "surrender this policy"', async () => {
    const text = JSON.stringify(foundationPlan(await demoWithPapers()).steps).toLowerCase();
    for (const bad of ['surrender it', 'surrender this policy', 'parag parikh', 'hdfc', 'sbi bluechip', 'icici prudential']) expect(text).not.toContain(bad);
  });
});
