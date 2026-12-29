// Portfolio blocks for Invest and X-ray (PF, XR, X3, XRS), from holdings alone. Pure: no Node APIs, so the phone can
// compute them from a CAS read on the device (lib/local) with the same code the server uses for the sample family.
import { planInName, type Holding } from '@core/portfolio/cas';
import { portfolioView, fundGrowth, investingHabits, sipVsOneTime, sameCategory } from '@core/portfolio/engine';
import { type LastSale, xrayInsights, overlap, fdComparison } from '@core/portfolio/insights';
import type { FundLookup } from '@core/portfolio/fundBook';
import { namesFunds, type AdviceMode } from '../advice';

export interface Portfolio { asOf: string; holdings: Holding[]; /** the latest sale in the CAS, funds no longer held included */ lastSale?: LastSale }
export type Weights = Record<string, Record<string, number>>; // fund short name → stock → % of the fund

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (s: string) => s.replace(/ Fund$/, '');

/** PF block: portfolio value, cost, XIRR and per fund [name, plan, category, asset, value, your XIRR, first buy, NAV then, NAV now, extra fee/yr]. */
export function pfFrom(p: Portfolio) {
  const v = portfolioView(p.holdings, p.asOf);
  const habits = investingHabits(p.holdings);
  const byIsin = new Map(p.holdings.map((h) => [h.isin, h]));
  return {
    allDirect: p.holdings.length > 0 && p.holdings.every((h) => h.plan === 'Direct' && planInName(h.scheme) === 'Direct'), // every fund's own name says Direct; a guess is not enough to say "all" (D-182)
    asOf: p.asOf, value: v.value, cost: v.cost, xirr: v.xirrPct, sipGaps: habits.sipGaps, sells: habits.sells,
    habit: (() => { const h = sipVsOneTime(p.holdings, p.asOf); return h && h.sip.ratePct !== null && h.oneTime.ratePct !== null ? { sip: h.sip.ratePct, one: h.oneTime.ratePct, oneBuys: h.oneTime.buys, skipped: h.skippedFunds } : null; })(), // your SIPs vs your one-time investments (2 Nov)
    since: habits.since ? `${MON[Number(habits.since.slice(5, 7)) - 1]} ${habits.since.slice(0, 4)}` : null,
    funds: v.funds.map((f) => { const g = fundGrowth(byIsin.get(f.isin)!, p.asOf);
      return [short(f.shortName), f.plan, f.category, f.asset, f.value, f.xirrPct, g?.firstDate ?? null, g?.navThen ?? null, g?.navNow ?? null, f.estExtraCostPerYear, f.gain]; }), // [10] gain in paise (What you own, 2 Nov)
  };
}

/** X-ray blocks. `weights` are fund holdings for the overlap card: made up for the sample, the fund houses' own files for yours
 *  (D-184). `names` turns share codes into company names; `dates` are the portfolios' dates. */
export function xrayFrom(p: Portfolio, weights: Weights | FundLookup, weightsLabel: string, names: Record<string, string> = {}, dates: string[] = []) {
  const x = xrayInsights(p.holdings, p.asOf, p.lastSale);
  const o = overlap(p.holdings, weights, names);
  const fd = fdComparison(p.holdings, p.asOf);
  const c = x.harvest.combo, months = 3;
  return {
    XR: { harvest: x.harvest, regular: x.regular, elss: x.elss, elssAll: x.elssAll, vsIndex: x.vsIndex },
    X3: { overlap: { ...o, asOf: weightsLabel, dates }, fd, sameCat: sameCategory(p.holdings), // a stand-in for overlap when fund holdings aren't known (3 Nov)
      // "Did it work?" preview: what the tax and costs cards would show 3 months after acting (labelled Preview; no actions tracked yet)
      did: { months, movedPaise: c.value, feeSavedSoFar: Math.round((c.feeSavedYr * months) / 12), futureTax: c.futureTax, sipDirect: x.regular.sipReg * months } },
    // same conditions as the X-ray screen uses to show each card
    // same conditions as the X-ray screen: overlap, or same-kind funds when holdings aren't known; against its index (needs the
    // public index series, added by xrsFrom), or against a plain index fund (15 Nov, D-098: Invest and the X-ray counted differently)
    count: [x.harvest.harvest > 0, x.regular.feeTotal > 0, o.pairs.some((q) => q[2] > 0) || sameCategory(p.holdings).length > 0, x.elssAll.some((e) => e.freeValue > 0), Object.keys(x.vsIndex).length > 0].filter(Boolean).length,
    hasIndexCard: Object.keys(x.vsIndex).length > 0,
  };
}

/** Outside demo/internal/advised the named-fund plan never leaves the server or the engine (docs/12 rung 3). */
export function gateXR<T extends { harvest: { combo: { funds: string[] } } }>(XR: T, mode: AdviceMode): T {
  return namesFunds(mode) ? XR : { ...XR, harvest: { ...XR.harvest, combo: { ...XR.harvest.combo, funds: [] } } };
}

/** The Invest summary row for the X-ray. */
/** `benchRows`: funds compared with their index (vsBenchmarks), which the X-ray shows as a card when the plain-index one is absent. */
export const xrsFrom = (xr: ReturnType<typeof xrayFrom>, benchRows = 0) => ({ count: xr.count + (!xr.hasIndexCard && benchRows > 0 ? 1 : 0), taxSave: xr.XR.harvest.taxSavedLater, ...(xr.XR.harvest.usedKnown ? {} : { taxKnown: false, taxWhy: xr.XR.harvest.usedWhy }), feeYr: xr.XR.regular.feeTotal, fdExtra: xr.X3.fd.extra });
