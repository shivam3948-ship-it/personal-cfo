import { addDays } from '../dates';
import type { Paise } from '../types';

/** A savings goal in monthly instalments (D-143). One rule everywhere: the same amount on the 1st of every month after the day
 *  it is worked out, up to and including the goal's date. With no 1st left before that date, it is one amount, from that day.
 *  Instalments are rounded up to ₹100, so they always reach the target; a single amount is the target itself. */
export interface GoalPlan { monthly: Paise; instalments: number; first: string }
export function goalPlan(target: Paise, from: string, by: string): GoalPlan {
  let first = addDays(from, 1);
  while (!first.endsWith('-01')) first = addDays(first, 1);
  const [y1, m1] = first.split('-').map(Number), [y2, m2] = by.split('-').map(Number);
  const n = first <= by ? (y2 - y1) * 12 + (m2 - m1) + 1 : 0;
  const instalments = Math.max(1, n);
  return { monthly: instalments === 1 ? target : Math.ceil(target / instalments / 10_000) * 10_000, instalments, first: n ? first : from };
}
