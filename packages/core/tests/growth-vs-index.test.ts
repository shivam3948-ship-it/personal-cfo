// Portfolio vs the same money in a Nifty 50 index fund, over time (D-111). Reference: an independent Python replay of the
// sample CAS against the same NAVs (rupees, rounded), written before this function; each point must agree to the rupee.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { growthVsIndex, type NavSeries } from '../src/portfolio/engine';
import { samplePortfolio, DATA_DIR } from '../src/demo';

const REF: [string, number, number, number, boolean][] = [
  ['2021-01-05', 5000, 5000, 5000, false],
  ['2021-04-05', 70000, 69231, 68224, true],
  ['2021-07-05', 85000, 86763, 89604, true],
  ['2021-10-05', 100000, 105700, 116675, true],
  ['2022-01-05', 115000, 127440, 132768, true],
  ['2022-04-05', 183000, 202341, 207910, true],
  ['2022-07-05', 207000, 239020, 207338, true],
  ['2022-10-05', 231000, 271613, 250931, true],
  ['2023-01-05', 255000, 305991, 285210, true],
  ['2023-04-05', 329000, 408412, 352156, true],
  ['2023-07-05', 357000, 426239, 419693, true],
  ['2023-10-05', 387000, 479090, 454147, true],
  ['2024-01-05', 417000, 514083, 536701, true],
  ['2024-04-05', 547000, 632071, 691746, true],
  ['2024-07-05', 577000, 668125, 782601, true],
  ['2024-10-05', 607000, 713613, 836858, true],
  ['2025-01-05', 637000, 792368, 833581, true],
  ['2025-04-05', 667000, 859723, 826819, true],
  ['2025-07-05', 697000, 915355, 954083, true],
  ['2025-10-05', 727000, 990102, 965706, true],
  ['2026-01-05', 757000, 1064655, 1049736, true],
  ['2026-04-05', 787000, 1136624, 936901, true],
  ['2026-07-05', 817000, 1224797, 1036647, true],
  ['2026-10-05', 847000, 1308598, 994268, true],
  ['2026-10-15', 847000, 1278285, 1013792, false]];
const navs = (): NavSeries => JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'demo-cas', 'nifty50_navs.json'), 'utf8')).series;

describe('growthVsIndex', () => {
  it('matches the reference replay of the sample family, point by point', () => {
    const p = samplePortfolio()!;
    const g = growthVsIndex(p.holdings, navs(), p.asOf)!;
    expect(g.map((x) => x.date)).toEqual(REF.map((r) => r[0]));
    g.forEach((x, i) => {
      const [, put, you, idx, est] = REF[i];
      expect(Math.abs(x.invested - put * 100), x.date).toBeLessThanOrEqual(50);
      expect(Math.abs(x.value - you * 100), x.date).toBeLessThanOrEqual(100);
      expect(Math.abs(x.index - idx * 100), x.date).toBeLessThanOrEqual(100);
      expect(x.estimated, x.date).toBe(est);
    });
  });
  it('ends on the statement: value equals the CAS total and invested equals the money put in', () => {
    const p = samplePortfolio()!;
    const last = growthVsIndex(p.holdings, navs(), p.asOf)!.at(-1)!;
    expect(last.value).toBe(p.holdings.reduce((a, h) => a + h.value, 0));
    expect(last.invested).toBe(-p.holdings.flatMap((h) => h.flows).reduce((a, f) => a + f.amount, 0));
  });
  it('returns null when the index history starts after the first investment or has no price on the statement date', () => {
    const p = samplePortfolio()!;
    expect(growthVsIndex(p.holdings, navs().filter(([d]) => d >= '2022-01-01'), p.asOf)).toBeNull();
    expect(growthVsIndex(p.holdings, [], p.asOf)).toBeNull();
  });
});
