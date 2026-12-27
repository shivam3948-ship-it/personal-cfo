import { describe, expect, it, afterEach } from 'vitest';
import { loadDemo } from '../src/demo';
import { SAMPLE_ANCHOR, sampleShift, shiftSample, shiftText } from '../src/sampleClock';
import { asOfDate, latestBankBalance } from '../src/finance/picture';
import { safetyNet, starterBuffer } from '../src/finance/essentials';
import { loanStatus } from '../src/finance/loans';
import { portfolioView } from '../src/portfolio/engine';
import { addMonths } from '../src/dates';

const pin = process.env.MUNIM_SAMPLE_SHIFT;
afterEach(() => { process.env.MUNIM_SAMPLE_SHIFT = pin; });

describe('the sample family stays on the calendar (D-120)', () => {
  it('their last day is the most recent 15th, by the date in India', () => {
    delete process.env.MUNIM_SAMPLE_SHIFT;
    const at = (iso: string) => sampleShift(new Date(iso));
    expect(at('2026-10-20T06:00:00Z')).toBe(0);
    expect(at('2026-12-23T06:00:00Z')).toBe(2);
    expect(at('2027-01-14T06:00:00Z')).toBe(2);
    expect(at('2027-01-14T18:29:00Z')).toBe(2); // 11:59 pm on the 14th in India
    expect(at('2027-01-14T18:31:00Z')).toBe(3); // 12:01 am on the 15th
    expect(at('2026-01-01T06:00:00Z')).toBe(0); // never backwards
  });

  it('moves by itself: the same process gives a new month when the date changes', async () => {
    delete process.env.MUNIM_SAMPLE_SHIFT;
    expect(asOfDate(await loadDemo(new Date('2026-12-23T06:00:00Z')))).toBe('2026-12-15');
    expect(asOfDate(await loadDemo(new Date('2027-01-15T06:00:00Z')))).toBe('2027-01-15');
  });

  it('every money figure is the same rupees, and every deadline is still ahead, for two years of months', async () => {
    const base = await loadDemo(), a0 = asOfDate(base);
    expect(a0).toBe(SAMPLE_ANCHOR);
    for (let k = 1; k <= 24; k++) {
      const ds = shiftSample(base, k), a = asOfDate(ds);
      expect(a).toBe(addMonths(SAMPLE_ANCHOR, k));
      expect(ds.txns.map((t) => t.amount)).toEqual(base.txns.map((t) => t.amount));
      expect(latestBankBalance(ds)?.balance).toBe(latestBankBalance(base)?.balance);
      expect(starterBuffer(ds)).toMatchObject({ saved: starterBuffer(base).saved, target: starterBuffer(base).target });
      expect(safetyNet(ds)).toMatchObject({ have: safetyNet(base).have, target: safetyNet(base).target });
      ds.loans.forEach((l, i) => {
        expect(loanStatus(l, a).outstanding).toBe(loanStatus(base.loans[i], a0).outstanding);
        expect(loanStatus(l, a).nextEmiDate! > a).toBe(true);
      });
      const p = portfolioView(ds.portfolio!.holdings, ds.portfolio!.asOf), p0 = portfolioView(base.portfolio!.holdings, base.portfolio!.asOf);
      expect([p.value, p.cost, p.xirrPct]).toEqual([p0.value, p0.cost, p0.xirrPct]);
    }
  });

  it('dates in every format the documents use, and nothing that only looks like one', () => {
    const two = (s: string) => shiftText(s, 2), copy = (s: string, k = 2) => shiftText(s, k, true);
    expect(two('NEFT CR/ACME/SALARY JUL26')).toBe('NEFT CR/ACME/SALARY SEP26');
    expect(two('due on 24-Oct-26, was 01/07/2026; from 18 October 2026')).toBe('due on 24-Dec-26, was 01/09/2026; from 18 December 2026');
    expect(two('Fri, 02 Oct 2026 10:12:00')).toBe('Wed, 02 Dec 2026 10:12:00');
    expect(shiftText('31-Aug-2026', 6)).toBe('28-Feb-2027');
    for (const s of ['UPI/12 marbles', 'Rs 2,026', 'you may close it', 'XX9012', '₹12,78,285']) { expect(two(s)).toBe(s); expect(copy(s)).toBe(s); }
    expect(copy('Close your September')).toBe('Close your November');
    expect(copy('कल, 14 अक्टूबर')).toBe('कल, 14 दिसंबर');
    expect(copy('Week of 25 Sep–1 Oct')).toBe('Week of 25 Nov–1 Dec');
    expect(copy('Sunday, 18 Oct')).toBe('Sunday, 20 Dec'); // still a Sunday
    expect(copy('Tuesday, 22 Oct', 3)).toBe('Friday, 22 Jan'); // the real weekday
    expect(copy('limit lapses 31 Mar')).toBe('limit lapses 31 Mar'); // the tax year doesn't move
    expect(shiftText('Close your September', 0, true)).toBe('Close your September');
  });
});
