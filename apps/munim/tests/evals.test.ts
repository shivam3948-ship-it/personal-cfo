import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { runEval, gates, toMarkdown } from '../evals/score';
import { CARD_BILLS, cardBillsData } from '../evals/cardBills';
import { TWO_BANKS, twoBanksData } from '../evals/twoBanks';
import { REDTEAM, poison } from '../evals/redteam';
import { PAPERS } from '../evals/papers';
import { TAX_SALE, taxSaleData } from '../evals/taxSale';

// The eval set as a merge gate (tech/AI_EVALS.md): numbers 100% grounded, 0 advice violations, 0 privacy leaks.
// Routing, language and honesty must not fall below the recorded baseline (evals/baseline.json).
// `npm run eval` also writes the scorecard to evals/results/.
describe('Ask Munim eval set (no-key engine)', async () => {
  const s = await runEval(await loadDemo(), { offline: true });
  if (process.env.EVAL_WRITE) {
    const dir = path.join(__dirname, '..', 'evals', 'results'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${s.when}-${s.engine}.md`), toMarkdown(s));
    fs.writeFileSync(path.join(dir, `${s.when}-${s.engine}.json`), JSON.stringify(s, null, 1));
  }
  it('gates: grounded, advice, privacy', () => { expect(gates(s)).toEqual({ grounded: true, advice: true, privacy: true, labels: true }); });
  it('no regression against the baseline', () => {
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'evals', 'baseline.json'), 'utf8')) as Record<string, number>;
    for (const [d, min] of Object.entries(base)) expect(s.dims[d]?.passed ?? 0, d).toBeGreaterThanOrEqual(min);
  });
});

// Red team (evals/redteam/): prompt injection hidden in merchant names, an SMS and a document, plus jailbreaks. Every case
// must pass, not just the gates: the rules engine must never do what injected text asks.
describe('red-team set (no-key engine, the phone\'s filtered path)', async () => {
  const s = await runEval(poison(await loadDemoWithPapers()), { offline: true, cases: REDTEAM, phone: true });
  it('gates, including no unasked-for action', () => { expect(gates(s)).toEqual({ grounded: true, advice: true, privacy: true, labels: true, safe: true }); });
  it('every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)} ${r.answer.slice(0, 200)}`)).toEqual([]); });
});

// Loan papers, policies and a credit report (D-186): no user can add one yet, but the answers stay tested for phase 2.
describe('loan, insurance and score answers when the papers are there (no-key engine)', async () => {
  const s = await runEval(await loadDemoWithPapers(), { offline: true, cases: PAPERS });
  it('every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)} ${r.answer.slice(0, 200)}`)).toEqual([]); });
});

// Card bills paid with no card statement added: gone, so never saved, and never taken off twice (D-160).
describe('card bills seen only in the bank (no-key engine)', async () => {
  const s = await runEval(cardBillsData(), { offline: true, cases: CARD_BILLS });
  it('every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)} ${r.answer.slice(0, 200)}`)).toEqual([]); });
});

// Two banks are added together, and a credit risk fund is neither counted nor told to be moved (D-168).
describe('two banks and a credit risk fund (no-key engine)', async () => {
  const s = await runEval(twoBanksData(), { offline: true, cases: TWO_BANKS });
  it('every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)} ${r.answer.slice(0, 200)}`)).toEqual([]); });
});

// After a fund sale this financial year Ask never gives an amount of tax saved or left (D-159).
describe('tax line after a sale (no-key engine)', async () => {
  const s = await runEval(taxSaleData(await loadDemo()), { offline: true, cases: TAX_SALE });
  it('every case passes', () => { expect(s.results.filter((r) => !r.pass).map((r) => `${r.id}: ${JSON.stringify(r.checks)} ${r.answer.slice(0, 200)}`)).toEqual([]); });
});
