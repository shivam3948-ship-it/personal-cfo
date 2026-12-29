// Essentials and the emergency fund (D-040). Essentials are the costs a hard month can't pause:
// fixed costs (rent, EMIs, insurance), family support, groceries, utilities, mobile & internet, fuel,
// and health: medicines and doctors can't wait for a better month (D-188).
// Food delivery, dining, shopping, subscriptions and travel are left out because they can be paused.
import type { Dataset, Paise } from '../types';
import { monthPictures, latestBankBalance } from './picture';
import { fundName } from '../portfolio/cas';
import { annualPremium } from './insurance';
import { monthName } from '../dates';
import { sum } from '../money';

export const ESSENTIALS: Record<string, string[]> = {
  'Fixed costs': ['Rent', 'Loan EMI', 'Insurance', 'Regular payments'],
  'Family support': ['Family support'],
  Groceries: ['Groceries'],
  Utilities: ['Utilities'],
  'Mobile & internet': ['Mobile & internet'],
  Fuel: ['Fuel'],
};

/** Medicines, doctors and tests. The row appears only when the statements show some. */
export const HEALTH = 'Health';

/** Bills of a card whose statement isn't added. What they bought is unknown, so the whole bill counts: leaving it out would make
 *  the emergency fund look bigger than it is (D-160). The row appears only when there is such a bill. */
export const CARD_BILLS = 'Card bills';

/** Every policy's premium as a monthly amount: yearly and quarterly premiums are spread over 12 months, so the month a
 *  yearly premium happens to land in doesn't inflate the average. */
export const monthlyPremiums = (ds: Dataset): Paise => sum(ds.policies.map((p) => Math.round(annualPremium(p) / 12)));

/** Said only when a policy gives its premium; without one, a premium counts in the month it left the bank (D-186). */
const spread = (ds: Dataset) => (ds.policies.length ? '; yearly premiums spread over 12 months' : '');

/** Essentials by complete month ("Jul" → group → paise). Insurance uses the spread premiums when policy documents exist,
 *  otherwise what the statement shows. */
export function essentialsByMonth(ds: Dataset): Record<string, Record<string, Paise>> {
  const prem = ds.policies.length ? monthlyPremiums(ds) : null;
  const out: Record<string, Record<string, Paise>> = {};
  const full = monthPictures(ds).filter((m) => m.complete), bills = full.some((m) => m.cardBills > 0), health = full.some((m) => (m.byCategory[HEALTH] ?? 0) > 0);
  for (const p of full) {
    const row: Record<string, Paise> = {};
    for (const [g, cats] of Object.entries(ESSENTIALS)) row[g] = sum(cats.map((c) => (c === 'Insurance' && prem !== null ? prem : p.byCategory[c] ?? 0)));
    if (health) row[HEALTH] = p.byCategory[HEALTH] ?? 0;
    if (bills) row[CARD_BILLS] = p.cardBills;
    out[monthName(p.key, 'en').slice(0, 3)] = row;
  }
  return out;
}

export interface EmergencyFund {
  bank: Paise; debtFunds: Paise; /** credit risk funds, held but not counted */ leftOut: Paise; have: Paise; essentialsPerMonth: Paise; target: Paise; gap: Paise; months: number | null; targetMonths: number; basis: string;
}
export interface StarterBuffer {
  saved: Paise; target: Paise; gap: Paise; full: boolean | null; essentialsPerMonth: Paise; targetMonths: number; basis: string;
}

/** Average essentials a month over the complete months (0 until there is one), and how many months that is. */
export function essentialsPerMonth(ds: Dataset): { perMonth: Paise; months: number } {
  const ess = Object.values(essentialsByMonth(ds));
  return { perMonth: ess.length ? Math.round(sum(ess.map((r) => sum(Object.values(r)))) / ess.length) : 0, months: ess.length };
}

// The money path has exactly two savings figures (D-112, owner's definitions of 23 Dec). Every screen and every Ask tool
// reads them from these two functions; the old picture.emergencyFund (bank balance ÷ every outflow) is gone.
//                    counts                                              target
//   starter buffer   bank balance only                                   1 month of essentials
//   emergency fund   bank balance + liquid, debt and arbitrage funds     6 months of essentials
// The bank balance is every bank account added, with its linked deposit. Credit risk funds are debt funds that lend to weaker
// companies: they can fall or stop withdrawals in a bad month, which is when this money is needed, so they don't count (D-168).

/** Starter buffer = the bank balance alone against 1 month of essentials (D-036, D-112). `full` is null until a full
 *  month of essential spending gives a target: ₹0 ≥ ₹0 is not "full". */
export function starterBuffer(ds: Dataset, targetMonths = 1): StarterBuffer {
  const { perMonth, months } = essentialsPerMonth(ds);
  const saved = latestBankBalance(ds)?.balance ?? 0, target = perMonth * targetMonths;
  return {
    saved, target, gap: Math.max(0, target - saved), full: target ? saved >= target : null, essentialsPerMonth: perMonth, targetMonths,
    basis: `bank balance against ${targetMonths} month(s) of essentials, averaged over ${months} complete month(s)${spread(ds)}`,
  };
}

/** Emergency fund = 6 months of essentials (D-040, D-112). Bank balance plus debt and liquid funds (they can be withdrawn in a few days, shown separately). */
export function safetyNet(ds: Dataset, targetMonths = 6): EmergencyFund {
  const { perMonth, months } = essentialsPerMonth(ds);
  const bank = latestBankBalance(ds)?.balance ?? 0;
  // Debt and liquid funds, plus arbitrage funds (equity-taxed but hedged, liquid-like): all withdrawable in 1–3 working days.
  const quick = (ds.portfolio?.holdings ?? []).filter((h) => h.asset === 'debt' || h.category === 'Arbitrage');
  const risky = quick.filter((h) => /\bcredit risk\b/i.test(fundName(h.scheme)));
  const leftOut = sum(risky.map((h) => h.value)), debtFunds = sum(quick.map((h) => h.value)) - leftOut;
  const have = bank + debtFunds, target = perMonth * targetMonths;
  return {
    bank, debtFunds, leftOut, have, essentialsPerMonth: perMonth, target, gap: Math.max(0, target - have), targetMonths,
    months: perMonth ? Math.round((have / perMonth) * 10) / 10 : null,
    basis: `bank balance + debt/liquid funds ÷ average essentials over ${months} complete month(s)${spread(ds)}`,
  };
}

/** Average monthly salary over the complete months (null when there is no salary credit). Planning uses salary, not interest or refunds. */
export function monthlyIncome(ds: Dataset): Paise | null {
  const pics = monthPictures(ds).filter((m) => m.complete && (m.byCategory.Salary ?? 0) > 0);
  return pics.length ? Math.round(sum(pics.map((m) => m.byCategory.Salary ?? 0)) / pics.length) : null;
}
