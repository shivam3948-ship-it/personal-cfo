// The two example pictures on Welcome (D-163): how the sample family's investments grew, and where their latest whole month's
// money went. Every rupee is the engine's: the month is the one Ask and Spends show, the investments are the Invest tab's, and
// both move with the family's dates (D-120). Server only: it reads the sample files.
import { loadDemo } from '@core/demo';
import { inr } from '@core/money';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { spendCard } from '@/lib/spendCard';
import { buildInvest } from '@/lib/views/invest';
import { buildSpendsMain } from '@/lib/views/spendsMain';

export type SpendKind = 'everyday' | 'fixed' | 'family' | 'other' | 'invested' | 'tax';
export interface WelcomeSpends { month: string; monthHi: string; total: string; box: string; rows: { kind: SpendKind; amount: string; /** how full each box is, 0 to 1 */ boxes: number[] }[] }
export interface WelcomeInvest { value: string; cost: string; since: string; /** [time, put in, worth], each 0 to 1 of the chart */ points: [number, number, number][] }
export interface WelcomeCard { spends: WelcomeSpends; invest: WelcomeInvest | null }

/** One box is ₹10,000 of the sample family's month (paise). */
const BOX = 10_000_00;
const boxes = (paise: number) => Array.from({ length: Math.ceil(paise / BOX) }, (_, i) => Math.min(1, Math.round((paise / BOX - i) * 100) / 100));

/** null when the sample can't be read: Welcome then shows without the example, never with typed-in numbers. */
export async function welcomeCard(now?: Date): Promise<WelcomeCard | null> {
  try {
    const ds = await loadDemo(now);
    const read = async (lang: 'hi' | 'en') => spendCard((await runTool('spending_breakdown', {}, { ds, sid: 'welcome', lang, adviceMode: 'guided', addAction: () => { throw new Error('Welcome saves nothing'); } } satisfies ToolCtx)).result);
    const [card, hi] = [await read('en'), await read('hi')];
    const { PAST, META } = buildSpendsMain(ds);
    const P = PAST[String(((META.cur + 11) % 12) + 1).padStart(2, '0')]; // the month before the current one; by key, because "10" to "12" sort ahead of "09"
    if (!card || !hi || !P) return null;
    const kinds: [SpendKind, number][] = [['everyday', Object.values(P.ev).reduce((a, x) => a + x, 0)], ['fixed', P.fx], ['family', P.fam], ['other', P.unc], ['invested', P.iv], ['tax', P.tx]];
    if (inr(kinds.reduce((a, [, x]) => a + x, 0)) !== card.total) throw new Error('Spends and Ask disagree on the month');
    return { invest: growth(buildInvest(ds)),
      spends: { month: card.month, monthHi: hi.month, total: card.total, box: inr(BOX), rows: kinds.filter(([, x]) => x > 0).map(([kind, x]) => ({ kind, amount: inr(x), boxes: boxes(x) })) } };
  } catch (e) { console.error('[welcome]', (e as Error).message); return null; }
}

/** The Invest tab's own chart, scaled; null unless it ends on the totals written above it. */
function growth({ PF, NIFTY }: ReturnType<typeof buildInvest>): WelcomeInvest | null {
  const last = NIFTY?.at(-1);
  if (!PF?.since || !NIFTY || !last || last[1] !== PF.cost || last[2] !== PF.value) return null;
  const at = (d: string) => Date.parse(d), t0 = at(NIFTY[0][0]), span = at(last[0]) - t0, top = Math.max(...NIFTY.flatMap((p) => [p[1], p[2]]));
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return { value: inr(PF.value), cost: inr(PF.cost), since: PF.since.slice(-4), points: NIFTY.map((p) => [r((at(p[0]) - t0) / span), r(p[1] / top), r(p[2] / top)]) };
}
