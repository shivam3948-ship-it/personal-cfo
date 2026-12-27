import { describe, expect, it } from 'vitest';
import { goalPlan } from '../src/finance/goal';
import { addDays } from '../src/dates';

describe('goalPlan (D-143): the 1st of each month up to the date', () => {
  it('23 Dec to 31 March is three instalments, not four', () => {
    expect(goalPlan(50_000_00, '2026-12-23', '2027-03-31')).toEqual({ monthly: 16_700_00, instalments: 3, first: '2027-01-01' });
  });
  it('a date on the 1st counts; saved on the 1st starts next month', () => {
    expect(goalPlan(60_000_00, '2026-12-23', '2027-01-01')).toEqual({ monthly: 60_000_00, instalments: 1, first: '2027-01-01' });
    expect(goalPlan(60_000_00, '2027-01-01', '2027-03-01')).toEqual({ monthly: 30_000_00, instalments: 2, first: '2027-02-01' });
  });
  it('no 1st before the date: one amount, now', () => {
    expect(goalPlan(4_950_00, '2026-12-23', '2026-12-30')).toEqual({ monthly: 4_950_00, instalments: 1, first: '2026-12-23' });
  });
  it('for any dates, the instalments reach the target by the date, and one fewer would not have fitted', () => {
    for (let d = 1; d < 900; d += 7) {
      const from = addDays('2026-12-23', d % 40), by = addDays(from, d), p = goalPlan(77_777_00, from, by);
      expect(p.monthly * p.instalments).toBeGreaterThanOrEqual(77_777_00); expect(p.first <= by && p.first >= from).toBe(true);
      let ones = 0; for (let x = addDays(from, 1); x <= by; x = addDays(x, 1)) if (x.endsWith('-01')) ones++;
      expect(p.instalments).toBe(Math.max(1, ones));
    }
  });
});
