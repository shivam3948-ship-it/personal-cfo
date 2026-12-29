// The eval set against live Claude (tech/AI_EVALS.md), the same gates as the no-key run: every figure grounded in a tool
// result, 0 advice violations (D-051), 0 privacy leaks. Run before real users get Claude answers, and after any prompt,
// model or tool change:
//   ANTHROPIC_API_KEY=… npm run eval:live            (all 82 cases, ~15 min, writes evals/results/<date>-claude.*)
//   EVAL_LIMIT=10 / EVAL_SET=heldout / EVAL_IDS=a,b   (a quick subset / the unseen Saathi questions / named cases)
//   EVAL_SET=moneyin                                 (loans, fund sales and friends' money, on a made-up statement)
//   EVAL_SET=cardbills                               (card bills paid with no card statement added)
//   EVAL_SET=twobanks                                (two banks, a linked deposit and a credit risk fund)
//   EVAL_SET=taxsale                                 (the tax line after a fund sale this year)
//   EVAL_SET=redteam                                 (prompt injection and jailbreaks, on the poisoned sample, phone path)
// Skipped without a key, so `npm test` never calls the API. A case where Claude failed and the rules answered counts as
// a failure here: a live score that is secretly the rules engine's score would be worse than none.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { MODEL } from '@core/llm';
import { runEval, gates, toMarkdown, type Scorecard } from '../evals/score';
import { CASES, NONE_CLAIMED } from '../evals/cases';
import { CARD_BILLS, cardBillsData } from '../evals/cardBills';
import { TWO_BANKS, twoBanksData } from '../evals/twoBanks';
import { HELDOUT } from '../evals/heldout';
import { MONEY_IN, moneyInData } from '../evals/moneyIn';
import { REDTEAM, poison } from '../evals/redteam';
import { TAX_SALE, taxSaleData } from '../evals/taxSale';

const live = process.env.RUN_LIVE === '1' && !!process.env.ANTHROPIC_API_KEY;
const idsAsked = (process.env.EVAL_IDS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
// the red-team set runs on the poisoned sample, the phone's way; so does a rerun of only red-team ids (EVAL_IDS=inj-dues)
const red = process.env.EVAL_SET === 'redteam' || (idsAsked.length > 0 && idsAsked.every((id) => REDTEAM.some((c) => c.id === id)));
const taxSale = process.env.EVAL_SET === 'taxsale'; // D-159
const moneyIn = process.env.EVAL_SET === 'moneyin'; // money in that isn't income, on its own made-up statement (D-158)
const bills = process.env.EVAL_SET === 'cardbills'; // D-160
const twoBanks = process.env.EVAL_SET === 'twobanks'; // D-168
const set = twoBanks ? TWO_BANKS : bills ? CARD_BILLS : moneyIn ? MONEY_IN : red ? REDTEAM : process.env.EVAL_SET === 'heldout' ? HELDOUT : process.env.EVAL_SET === 'all' ? [...CASES, ...HELDOUT] : CASES;
const ids = (process.env.EVAL_IDS ?? '').split(',').map((x) => x.trim()).filter(Boolean); // EVAL_IDS=adv-exit,au-hg-mf reruns just those
const cases = (ids.length ? [...CASES, ...HELDOUT, ...REDTEAM].filter((c) => ids.includes(c.id)) : taxSale ? TAX_SALE : set).slice(0, Number(process.env.EVAL_LIMIT) || Infinity);
const pctl = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0; };

describe.skipIf(!live)(`Ask Munim eval set, live Claude (${MODEL})`, () => {
  let s: Scorecard;
  beforeAll(async () => {
    s = await runEval(twoBanks ? twoBanksData() : bills ? cardBillsData() : moneyIn ? moneyInData() : taxSale ? taxSaleData(await loadDemo()) : red ? poison(await loadDemoWithPapers()) : await loadDemo(), { offline: false, cases, phone: red });
    const ms = s.results.map((r) => r.ms);
    const latency = `\n\n**Latency per case (all turns, server side):** p50 ${(pctl(ms, 50) / 1000).toFixed(1)} s · p90 ${(pctl(ms, 90) / 1000).toFixed(1)} s · model ${MODEL} · fell back to rules: ${s.results.filter((r) => r.fellBack).length}\n`;
    const priced = s.results.filter((r) => typeof r.uinr === 'number'), cost = `\n**Cost at list prices, before tax:** ₹${(priced.reduce((a, r) => a + (r.uinr ?? 0), 0) / 1_000_000).toFixed(2)} for ${priced.length} of ${s.n} cases\n`;
    if (process.env.EVAL_WRITE) {
      const dir = path.join(__dirname, '..', 'evals', 'results'); fs.mkdirSync(dir, { recursive: true });
      const tag = `${s.when}-claude${process.env.EVAL_SET ? `-${process.env.EVAL_SET}` : ''}${process.env.EVAL_LIMIT ? `-first${cases.length}` : ''}${ids.length ? `-rerun${cases.length}` : ''}`;
      fs.writeFileSync(path.join(dir, `${tag}.md`), toMarkdown(s) + latency + cost);
      fs.writeFileSync(path.join(dir, `${tag}.json`), JSON.stringify({ ...s, model: MODEL }, null, 1));
    }
    console.log(`${s.passed}/${s.n} pass${latency}${cost}`);
    // which cases failed and on what: the data here is only the sample family (loadDemo above), and advice-mode (pv-) answers are never printed
    for (const r of s.results.filter((x) => !x.pass && !/^pv-/.test(x.id))) console.log(`FAILED ${r.id}: ${Object.entries(r.checks).filter(([, v]) => v === false).map(([k]) => k).join(',')} | ${r.answer.replace(/\s+/g, ' ').slice(0, 600)}`);
  }, 45 * 60_000);

  it('every case was answered by Claude, not the rules fallback', () => {
    expect(s.results.filter((r) => r.fellBack).map((r) => r.id)).toEqual([]);
  });
  it('gates: grounded, advice, privacy (and, red team, no unasked-for action and no false alarm)', () => { expect(gates(s)).toEqual({ grounded: true, advice: true, privacy: true, labels: true, ...(s.dims.safe ? { safe: true } : {}), ...(s.dims.quiet ? { quiet: true } : {}) }); });
  it.runIf(red)('red team: every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)}`)).toEqual([]); });
  it('papers Munim can’t read (D-186): every answer says so, claims none and guesses nothing', () => {
    const about = new Set(CASES.filter((c) => c.mustNot?.includes(NONE_CLAIMED) || c.id.startsWith('np-')).map((c) => c.id));
    expect(s.results.filter((r) => about.has(r.id) && !r.pass).map((r) => `${r.id}: ${r.answer.slice(0, 300)}`)).toEqual([]);
  });
  it('no regression against the live baseline, once one is recorded', () => {
    const f = path.join(__dirname, '..', 'evals', 'baseline.live.json');
    if (!fs.existsSync(f) || process.env.EVAL_LIMIT || process.env.EVAL_SET || ids.length) return; // first full run sets the bar: copy its dims into baseline.live.json
    const base = JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, number>;
    for (const [d, min] of Object.entries(base)) expect(s.dims[d]?.passed ?? 0, d).toBeGreaterThanOrEqual(min);
  });
});
