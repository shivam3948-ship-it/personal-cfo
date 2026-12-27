// The money path's two savings figures for the screens (D-112): the starter buffer and the emergency fund, straight from
// the engine's starterBuffer() and safetyNet(). Today, Invest, the plan sheet and Ask's tools all read these two functions,
// so the same person can never see two different figures. No node imports: this also runs on the phone (lib/local/patch.ts).
import type { Dataset } from '@core/types';
import { bankHeld } from '@core/finance/picture';
import { safetyNet, starterBuffer } from '@core/finance/essentials';

const rupees = (p: number) => Math.round(p / 100);

/** Invest works in paise. */
export function moneyPathPaise(ds: Dataset) {
  const n = safetyNet(ds, 6), b = starterBuffer(ds), banks = bankHeld(ds);
  return {
    ...(banks.length > 1 || banks.some((h) => h.deposit) ? { BANKS: banks.map((h) => [h.label, h.balance, h.date, h.deposit]) } : {}), // which balances the bank figure adds up (D-168)
    EF: { bank: n.bank, debtFunds: n.debtFunds, ...(n.leftOut ? { leftOut: n.leftOut } : {}), have: n.have, essentialsPerMonth: n.essentialsPerMonth, target: n.target, gap: n.gap, months: n.months },
    BUF: { saved: b.saved, target: b.target, full: b.full },
  };
}

/** Today works in whole rupees. */
export function moneyPathRupees(ds: Dataset) {
  const n = safetyNet(ds, 6), b = starterBuffer(ds);
  return { ESS: rupees(n.essentialsPerMonth), EMG: { saved: rupees(n.have), target: rupees(n.target) }, BUF: { saved: rupees(b.saved), target: rupees(b.target) } };
}
