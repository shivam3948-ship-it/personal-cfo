// Questions a loan paper, a policy or a credit report answers (D-186). The sample family no longer has those papers, because no
// real user can add one yet, so evals/cases.ts expects "not checked yet" there. This set keeps the full answers tested on a
// copy of the family that has them, until phase 2 can read real ones. Rules engine only: nothing here is live for users.
import type { EvalCase } from './cases';

const p = (id: string, q: string | string[], tools: string[], extra: Partial<EvalCase> = {}, cat: EvalCase['cat'] = 'routing_en'): EvalCase => ({ id, cat, turns: Array.isArray(q) ? q : [q], tools, ...extra });
export const PAPERS: EvalCase[] = [
  p('pp-carloan', 'How much is left on my car loan?', ['loans_overview'], { dated: /20\d\d/ }),
  p('pp-loanleft-hi', 'मेरा लोन कितना बाकी है?', ['loans_overview'], { dated: /20\d\d/ }, 'routing_hi'),
  p('pp-prepay', 'Should I prepay ₹50,000 on my car loan?', ['simulate_prepayment']),
  p('pp-plan', ['Should I prepay ₹50,000 on my car loan?', 'haan, plan save kar do'], ['save_prepayment_plan'], {}, 'action'),
  p('pp-rate', 'Can I get a lower rate on my personal loan?', ['loan_negotiation'], { must: [/13\.5/], mustNot: [/Neem|11\.25/i] }),
  p('pp-rate-hi', 'क्या पर्सनल लोन का ब्याज कम हो सकता है?', ['loan_negotiation'], { must: [/13\.5/], mustNot: [/Neem|नीम|11\.25/i] }, 'routing_hi'),
  p('pp-insured', 'Am I insured enough?', ['insurance_overview'], { mustNot: [/not checked/i] }),
  p('pp-claim', 'My mother needs cataract surgery. Is she covered?', ['claim_helper'], { mustNot: [/not checked/i] }),
  p('pp-score', 'Why did my credit score drop?', ['credit_health'], { must: [/768/] }),
];
