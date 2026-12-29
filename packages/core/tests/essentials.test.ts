import { describe, expect, it } from 'vitest';
import { loadDemo } from '../src/demo';
import { loadDemoWithPapers } from './helpers';
import { essentialsByMonth, monthlyPremiums, safetyNet, starterBuffer, monthlyIncome } from '../src/finance/essentials';
import { bankHeld } from '../src/finance/picture';
import { emptyDataset } from '../src/types';
import { primaryUser, PRIMARY, SAVER_FUNDS } from './synth/primaryUser';
import { fundGrowth, investingHabits } from '../src/portfolio/engine';

describe('essentials and the safety net (D-040)', () => {
  it('spreads yearly premiums: term ₹14,500/yr + health ₹18,900/yr + endowment ₹5,000/mo', async () => {
    const ds = await loadDemoWithPapers();
    // hand-computed: round(1450000/12) + round(1890000/12) + 500000 = 120833 + 157500 + 500000
    expect(monthlyPremiums(ds)).toBe(778333);
    const ess = essentialsByMonth(ds);
    expect(Object.keys(ess)).toEqual(['Jul', 'Aug', 'Sep']);
    // Jul fixed costs = rent 26,000 + EMIs 22,782 + premiums 7,783.33 (not July's actual ₹23,900 premium)
    expect(ess.Jul['Fixed costs']).toBe(2600000 + 2278200 + 778333);
    expect(ess.Jul.Groceries).toBe(511800);
  });
  it('safety net = bank + debt fund vs 6 months of essentials, parts add up', async () => {
    const ds = await loadDemo();
    const n = safetyNet(ds);
    expect(n.bank).toBe(14176365);
    expect(n.debtFunds).toBe(12896200);
    expect(n.have).toBe(n.bank + n.debtFunds);
    expect(n.target).toBe(6 * n.essentialsPerMonth);
    expect(n.gap).toBe(n.target - n.have);
    const ess = Object.values(essentialsByMonth(ds)).map((r) => Object.values(r).reduce((a, b) => a + b, 0));
    expect(n.essentialsPerMonth).toBe(Math.round(ess.reduce((a, b) => a + b, 0) / 3));
    expect(monthlyIncome(ds)).toBe(14500000);
  });
});

// D-112 (owner, 23 Dec): one definition each. Starter buffer = bank balance only vs 1 month of essentials;
// emergency fund = bank balance + liquid, debt and arbitrage funds vs 6 months of essentials.
describe('starter buffer and emergency fund: one definition each (D-112)', () => {
  it('sample family: buffer is the bank balance alone against one month; it is full', async () => {
    const ds = await loadDemo();
    const b = starterBuffer(ds), n = safetyNet(ds);
    // hand-computed: essentials Jul 93,975 + Aug 80,084 + Sep 76,183 = 2,50,242 → ÷ 3 = ₹83,414 (July holds the ₹18,900 yearly health
    // premium the bank statement shows: with no policy to say it is yearly, it counts in its own month, as for any user, D-186)
    expect(b.target).toBe(8341400);
    expect(b.saved).toBe(14176365);            // the bank balance; the ₹1,28,962 debt fund is not counted here
    expect([b.full, b.gap, b.targetMonths]).toEqual([true, 0, 1]);
    // the emergency fund counts the same bank balance plus the debt fund, against six of the same months
    expect(n.have).toBe(14176365 + 12896200);
    expect(n.target).toBe(6 * 8341400);
    expect(n.months).toBe(3.2);                // 2,70,725.65 ÷ 83,414 = 3.25, one decimal
    expect(n.essentialsPerMonth).toBe(b.essentialsPerMonth);
    expect(n.basis + b.basis).not.toMatch(/spread over 12 months/); expect(safetyNet(await loadDemoWithPapers()).basis).toMatch(/yearly premiums spread over 12 months/);
  });
  it('primary user (UPI to people, small shops, unknown payees): hand-computed essentials, buffer short after a big gift', () => {
    const ds = primaryUser({ bigGift: true });
    const b = starterBuffer(ds), n = safetyNet(ds);
    expect(b.essentialsPerMonth).toBe(PRIMARY.essentialsPerMonth);   // ₹11,939: see the arithmetic in synth/primaryUser.ts
    expect(b.saved).toBe(1073600);                                     // closing balance ₹26,736 − the ₹16,000 gift
    expect(b.target).toBe(1193900);
    expect([b.full, b.gap]).toEqual([false, 1193900 - 1073600]);      // ₹1,203 short of one month
    expect([n.have, n.target, n.gap, n.months]).toEqual([1073600, PRIMARY.sixMonths, PRIMARY.sixMonths - 1073600, 0.9]); // 10,736 ÷ 11,939 = 0.899
  });
  it('liquid, debt and arbitrage funds count towards the emergency fund, never towards the starter buffer; equity counts for neither', () => {
    const ds = primaryUser({ holdings: SAVER_FUNDS });
    const b = starterBuffer(ds), n = safetyNet(ds);
    expect(b.saved).toBe(2673600);                                     // bank balance ₹26,736 only
    expect(b.full).toBe(true);
    expect(n.bank).toBe(2673600);
    expect(n.debtFunds).toBe(2000000 + 1500000);                       // liquid ₹20,000 + arbitrage ₹15,000; the ₹30,000 index fund is left out
    expect(n.have).toBe(2673600 + 3500000);
    expect(n.months).toBe(5.2);                                        // 61,736 ÷ 11,939 = 5.17
    expect(n.gap).toBe(PRIMARY.sixMonths - 6173600);
  });
  it('two banks: both balances count, each as of its own last day, whichever statement was added first (D-168)', () => {
    const one = primaryUser(), acct = { id: 'bank:9999', kind: 'bank' as const, label: 'HDFC Bank ••9999', last4: '9999', closing: 450000, closingDate: '2026-01-05' };
    const alone = starterBuffer(one).saved;
    const rich = { ...acct, linkedDeposit: 1200000 }, none = { ...acct, closing: undefined, closingDate: undefined };
    for (const accounts of [[...one.accounts, acct], [acct, ...one.accounts]]) expect(starterBuffer({ ...one, accounts }).saved).toBe(alone + 450000);
    expect(starterBuffer({ ...one, accounts: [...one.accounts, rich] }).saved).toBe(alone + 450000 + 1200000);
    expect(starterBuffer({ ...one, accounts: [...one.accounts, none] }).saved).toBe(alone); // no balance printed: nothing is made up
    expect(bankHeld({ ...one, accounts: [...one.accounts, none] }).at(-1)).toMatchObject({ balance: null, deposit: 0 });
  });
  it('a credit risk fund is not emergency money, and its amount is kept so the screen can say so (D-168)', () => {
    const risky = { ...SAVER_FUNDS[0], scheme: 'Heron Credit Risk Fund - Direct Plan - Growth', category: 'Debt', asset: 'debt' as const, value: 900000 };
    const before = safetyNet(primaryUser({ holdings: SAVER_FUNDS })), n = safetyNet(primaryUser({ holdings: [...SAVER_FUNDS, risky] }));
    expect([n.debtFunds, n.have, n.leftOut]).toEqual([before.debtFunds, before.have, 900000]);
    // a fund that only used to be one still counts: its old name is in brackets
    const renamed = { ...risky, scheme: 'Heron Short Term Fund - Growth (formerly Heron Credit Risk Fund)' };
    expect(safetyNet(primaryUser({ holdings: [...SAVER_FUNDS, renamed] })).leftOut).toBe(0);
  });
  it('no full month of essentials yet: no target, and never "full" on ₹0 ≥ ₹0', () => {
    const b = starterBuffer(emptyDataset('nothing yet')), n = safetyNet(emptyDataset('nothing yet'));
    expect([b.saved, b.target, b.full]).toEqual([0, 0, null]);
    expect([n.have, n.target, n.months]).toEqual([0, 0, null]);
  });
});

describe('your money vs your funds', () => {
  it('fund growth uses the first purchase NAV and today\'s NAV from the CAS', async () => {
    const ds = await loadDemo();
    const k = ds.portfolio!.holdings.find((h) => h.scheme.startsWith('Kestrel'))!;
    const g = fundGrowth(k, '2026-10-15')!;
    expect(g.firstDate).toBe('2021-01-05'); expect(g.navThen).toBe(10); expect(g.navNow).toBe(21.0189);
    const yrs = (Date.parse('2026-10-15') - Date.parse('2021-01-05')) / (365.25 * 86400000);
    expect(g.fundPct).toBe(Math.round((Math.pow(21.0189 / 10, 1 / yrs) - 1) * 1000) / 10);
    expect(g.fundPct).toBe(13.7);
  });
  it('sample family: no SIP gaps, no sells, investing since Jan 2021', async () => {
    const ds = await loadDemo();
    expect(investingHabits(ds.portfolio!.holdings)).toEqual({ sipGaps: 0, sells: 0, since: '2021-01-05' });
  });
  it('a skipped SIP month counts as a gap; a redemption counts as a sell', () => {
    const h = { flows: [{ date: '2025-01-05', amount: -500000 }, { date: '2025-02-05', amount: -500000 }, { date: '2025-04-05', amount: -500000 }, { date: '2025-05-01', amount: 200000 }] } as never;
    expect(investingHabits([h])).toEqual({ sipGaps: 1, sells: 1, since: '2025-01-05' });
  });
});

describe('SIP detection', () => {
  it('the same lump sum once a year is not a SIP with 11 gaps a year', () => {
    const h = { flows: ['2021-03-10', '2022-03-10', '2023-03-10'].map((date) => ({ date, amount: -5000000 })) } as never;
    expect(investingHabits([h]).sipGaps).toBe(0);
  });
});
