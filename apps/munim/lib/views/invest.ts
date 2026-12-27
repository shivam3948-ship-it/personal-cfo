// Invest and Portfolio x-ray view models: the data blocks the compiled design screens read (same names and shapes as
// designs/design-data.json), computed from @munim/core. All maths here or in core; screens only format.
import fs from 'node:fs';
import path from 'node:path';
import type { Dataset } from '@core/types';
import { DATA_DIR, samplePortfolio } from '@core/demo';
import { latestBankBalance } from '@core/finance/picture';
import { essentialsByMonth, monthlyIncome } from '@core/finance/essentials';
import { policyView } from '@core/finance/insurance';
import { DISCLAIMER, type Session } from '../session';
import { growthVsIndex, ownGrowth, type NavSeries } from '@core/portfolio/engine';
import { pfFrom, xrayFrom, xrsFrom, gateXR } from './portfolioBlocks';
import { moneyPathPaise } from './moneyPath';

type Mode = Pick<Session, 'adviceMode'>;
const SAMPLE: Mode = { adviceMode: 'demo' };

const sampleHoldings = (): Record<string, Record<string, number>> => {
  const f = path.join(DATA_DIR, 'demo-cas', 'sample_holdings_synthetic.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).funds : {};
};

// Real Nifty 50 index-fund NAVs for the dates the sample family's CAS needs (D-111). Sample only: on your
// own CAS the phone works the chart out itself (growthMine in lib/local/patch.ts, D-156).
const sampleNifty = (): NavSeries => {
  const f = path.join(DATA_DIR, 'demo-cas', 'nifty50_navs.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).series : [];
};
/** [date, invested, value, index value, estimated] per point, paise; null without a portfolio or index prices. */
export const niftyBlock = (ds: Dataset) => {
  // the index prices are real, so they keep their real dates: compared with the sample CAS as written, not as moved (D-120)
  const p = ds.sampleShift ? samplePortfolio() : ds.portfolio;
  const g = p ? growthVsIndex(p.holdings, sampleNifty(), p.asOf) : null;
  return g ? g.map((x) => [x.date, x.invested, x.value, x.index, x.estimated] as [string, number, number, number, boolean]) : null;
};

/** The sample's chart on its moved dates (D-156), so it ends on the day its CAS does: made-up funds against the real index prices
 *  of those same dates, as the X-ray already does. Null without prices that reach the CAS's date: the saved chart above stays. */
export const niftyMoved = (ds: Dataset, prices: NavSeries | undefined) => {
  const g = ds.sampleShift && ds.portfolio && prices ? ownGrowth(ds.portfolio.holdings, prices, ds.portfolio.asOf) : null;
  return g && 'points' in g ? g.points.map((x) => [x.date, x.invested, x.value, x.index, x.estimated] as [string, number, number, number, boolean]) : null;
};

export const pfBlock = (ds: Dataset) => (ds.portfolio ? pfFrom(ds.portfolio) : null);
export const buildXrayBlocks = (ds: Dataset) => (ds.portfolio ? xrayFrom(ds.portfolio, sampleHoldings(), 'synthetic sample holdings') : null);

export function buildInvest(ds: Dataset, s: Mode = SAMPLE) {
  const term = ds.policies.find((q) => q.kind === 'term');
  const endow = ds.policies.find((q) => q.kind === 'endowment' || q.kind === 'ulip');
  const irr = endow ? policyView(endow, ds.portfolio?.asOf ?? '2026-10-15').projectedReturnPct?.map((r) => r.irr) ?? [] : [];
  const xr = buildXrayBlocks(ds);
  return {
    ESSM: essentialsByMonth(ds),
    BANK: latestBankBalance(ds)?.balance ?? 0,
    BANK_ASOF: latestBankBalance(ds)?.date || null, // the safety net is bank money: its "ready by" month counts from the bank statement
    ...moneyPathPaise(ds), // EF and BUF: the emergency fund and starter buffer, from the engine (D-112); the screen only formats them
    PF: pfBlock(ds),
    INCOME_M: monthlyIncome(ds),
    TERM_COVER: term?.sumAssured ?? 0,
    ENDOW: irr.length ? { irrLo: Math.min(...irr), irrHi: Math.max(...irr) } : null,
    SAVED_WITH_MUNIM: 0, // the savings pot: nothing saved through Munim in the sample (no pot data yet)
    XRS: xr ? xrsFrom(xr) : null,
    NIFTY: niftyBlock(ds), // the sample family's (D-111); yours comes from lib/local/patch.ts
    DISC: DISCLAIMER[s.adviceMode].en,
    CAS_SRC: 'sample',
  };
}

export function buildXray(ds: Dataset, s: Mode = SAMPLE) {
  const xr = buildXrayBlocks(ds);
  const XR = xr ? gateXR(xr.XR, s.adviceMode) : null;
  return { PF: pfBlock(ds), XR, X3: xr?.X3 ?? null, MODE: s.adviceMode, DISC: DISCLAIMER[s.adviceMode].en, CAS_SRC: 'sample' };
}
