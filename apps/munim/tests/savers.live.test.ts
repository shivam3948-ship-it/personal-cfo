// Simulated savers against live Claude (D-177). Paid: skipped unless RUN_LIVE=1 and a key is set.
//   npm run eval:savers                               the two pilot chats, to measure the cost
//   EVAL_SAVERS=all EVAL_MAX_INR=… npm run eval:savers   every pair, stopping at that many rupees
//   EVAL_IDS=doubter.wrong-figure.1 npm run eval:savers  named chats
// It finds faults to read; it is not a gate and doesn't replace sessions with real savers.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadDemo } from '@core/demo';
import { getClient } from '@core/llm';
import { runSavers, toMarkdown, commonFaults, type Run } from '../evals/savers';
import { PAIRS, PILOT } from '../evals/savers/people';

const live = process.env.RUN_LIVE === '1' && !!process.env.ANTHROPIC_API_KEY;
const ids = (process.env.EVAL_IDS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const all = process.env.EVAL_SAVERS === 'all';
const pairs = ids.length ? PAIRS.filter((p) => ids.includes(p.id)) : all ? PAIRS : PAIRS.filter((p) => PILOT.includes(p.id));
const maxInr = Number(process.env.EVAL_MAX_INR ?? (all ? NaN : 100)); // the full set must say its limit

describe.skipIf(!live)('simulated savers, live Claude', () => {
  it(`plays ${pairs.length} chats`, async () => {
    if (!(maxInr > 0)) throw new Error('Set EVAL_MAX_INR, the most to spend in rupees, before running every pair.');
    expect(pairs.length).toBeGreaterThan(0);
    const dir = path.join(__dirname, '..', 'evals', 'results'), done: Run = { when: new Date().toISOString().slice(0, 10), results: [], skipped: [] };
    const file = path.join(dir, `${done.when}-savers${ids.length ? `-rerun${pairs.length}` : all ? '' : '-pilot'}`);
    const save = (r: Run) => { if (!process.env.EVAL_WRITE) return; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file}.json`, JSON.stringify(r, null, 1)); fs.writeFileSync(`${file}.md`, toMarkdown(r, PAIRS.length - r.results.length)); };
    const run = await runSavers(await loadDemo(), pairs, getClient()!, { maxUinr: maxInr * 1_000_000, onChat: (r) => { done.results.push(r); save(done); } }); // saved as it goes: a stopped run keeps what it paid for
    save(run);
    console.log(toMarkdown(run, PAIRS.length - run.results.length).split('\n## ').slice(0, 3).join('\n## '), JSON.stringify(commonFaults(run)));
    expect(run.results.length + run.skipped.length).toBe(pairs.length);
  }, 90 * 60_000);
});
