'use client';
// Saved goals for the Invest tab (D-121). Goals are made in Ask and kept on this phone, in two lists that never mix: yours
// sit with your other actions (askLocal), the sample family's in a list of their own, because the sample chat runs on the
// server and nothing there outlives a visit.
import { actionKey, goalTerms, isGoal, type Action } from '@/lib/actionsCore';
import { idbGet, idbPut } from './idb';

const MINE = 'actions', SAMPLE = 'sample_goals';
export interface SavedGoal { id: string; title: string; target: number; byDate: string; monthlyNeeded: number; /** the day the monthly amount was worked out */ savedOn: string; /** the 1st amount's day, and how many there are (D-143) */ first: string; instalments: number; /** its date is behind today */ past: boolean }
export interface SavedGoals { list: SavedGoal[]; /** paise a month, over goals still ahead that take more than one instalment */ monthly: number }


/** What Invest shows. */
export function goalsView(actions: Action[], today: string): SavedGoals {
  const list = actions.filter(isGoal).map((a) => ({ id: a.id, title: a.title, target: a.goal!.target, byDate: a.goal!.byDate, ...goalTerms(a), past: a.goal!.byDate < today }))
    .sort((a, b) => a.byDate.localeCompare(b.byDate));
  return { list, monthly: list.filter((g) => !g.past && g.instalments > 1).reduce((t, g) => t + g.monthlyNeeded, 0) };
}
const localToday = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
export async function loadGoals(mine: boolean, today = localToday()): Promise<SavedGoals> { return goalsView((await idbGet<Action[]>(mine ? MINE : SAMPLE)) ?? [], today); }

/** Goals the sample chat just made: kept here so the sample family's Invest tab can show them. */
export async function keepSampleGoals(actions: Action[] | undefined): Promise<void> {
  const add = (actions ?? []).filter(isGoal); if (!add.length) return;
  const have = (await idbGet<Action[]>(SAMPLE)) ?? [], keys = new Set(have.map(actionKey));
  const fresh = add.filter((a) => !keys.has(actionKey(a))); if (fresh.length) await idbPut(SAMPLE, [...fresh, ...have].slice(0, 20));
}
export async function removeGoal(mine: boolean, id: string): Promise<void> {
  const k = mine ? MINE : SAMPLE, all = (await idbGet<Action[]>(k)) ?? [];
  await idbPut(k, all.filter((a) => !(a.kind === 'goal' && a.id === id))); // reminders and drafts stay
}
