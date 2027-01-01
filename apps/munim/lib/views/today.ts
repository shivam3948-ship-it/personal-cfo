// Today view model: the money figures and safety-net numbers the compiled Today screen (designs/Main) reads.
// Same names as the design's sample data (M0, ESS, EMG, BUF); every figure from @munim/core, so Today and Invest always agree.
import type { Dataset } from '@core/types';
import type { Session } from '../session';
import { inr } from '@core/money';
import { moneyPathRupees } from './moneyPath';
import { creditPicture } from '@core/finance/credit';
import { daysBetween } from '@core/dates';
import { asOfDate, cashflowCheck } from '@core/finance/picture';
import { portfolioView } from '@core/portfolio/engine';
import { buildHome } from './home';
import { subCard, type TodayMine } from './todayMine';

export function buildToday(ds: Dataset, s: Pick<Session, 'kind' | 'memberLabel' | 'displayName'>) {
  const home = buildHome(ds, s);
  const nw = home.netWorth;
  const card = cashflowCheck(ds).dues.filter((u) => u.kind === 'card').sort((a, b) => b.amount - a.amount)[0];
  const pv = ds.portfolio?.holdings.length ? portfolioView(ds.portfolio.holdings, ds.portfolio.asOf) : null;
  const mp = moneyPathRupees(ds);
  return {
    M0: {
      card: inr(card?.amount ?? 0), // the card's own bill, not the largest payment due: EMIs count as dues too (D-186)
      cardDays: card ? daysBetween(asOfDate(ds), card.date) : 0, // the sample's bill row counts from the family's own day, so it is never past due (D-191)
      total: nw?.total.text ?? null,                           // nothing added that makes up a net worth: a dash, not ₹0 (D-189)
      inv: nw?.investments.text ?? '₹0', bank: nw?.bank.text ?? '₹0', loans: nw?.loans.text ?? '₹0',
      emis: creditPicture(ds).seenEmis.length,                 // loans seen only as EMIs: their balance isn't in net worth, and the card says so (D-186)
      gain: pv ? inr(Math.abs(pv.value - pv.cost)) : '₹0', gainDown: !!pv && pv.value < pv.cost, // "below what you put in", never "-₹X above" (D-189)
    },
    ESS: mp.ESS,                                              // the design works in whole rupees
    EMG: mp.EMG,                                              // emergency fund: bank + liquid, debt and arbitrage funds vs 6 months of essentials
    BUF: mp.BUF,                                              // starter buffer: the bank balance alone vs 1 month of essentials (D-112)
    NAME: s.displayName ?? '',
    SUB: subCard(ds),                                         // the sample family's subscription question, from the same rule your own data uses (D-146)
    TD: null as TodayMine | null,                             // the sample family's day; your own comes from lib/local/patch.ts
  };
}
