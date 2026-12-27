// Card bills paid from the bank with no card statement added (D-160): the sample family has its card statement, so it can't test
// this. Every row is made up. Run live with EVAL_SET=cardbills.
import { finalise } from '@core/ingest';
import { emptyDataset, type Dataset } from '@core/types';
import type { EvalCase } from './cases';

/** Two months alike: ₹50,000 salary, ₹20,000 rent, ₹3,000 groceries and a ₹12,000 card bill, so ₹15,000 is saved, not ₹27,000. */
export function cardBillsData(): Dataset {
  const account = 'bank:2222', month = (m: string): [string, string, number, 'credit' | 'debit'][] => [[`${m}-01`, 'NEFT*EMPLOYER PVT LTD*SALARY', 50000, 'credit'], [`${m}-02`, 'NEFT RENT', 20000, 'debit'],
    [`${m}-05`, 'UPI/DR/600000000001/CRED Club/UTIB/cred.club@/pay', 12000, 'debit'], [`${m}-31`, 'UPI/DR/600000000002/ASHA KIRANA/YBL/asha@ybl/groceries', 3000, 'debit']];
  const ds: Dataset = { ...emptyDataset('card bills'), accounts: [{ id: account, kind: 'bank', last4: '2222', label: 'Bank ••2222', closing: 7000000, closingDate: '2026-08-31' }],
    txns: [...month('2026-07'), ...month('2026-08')].map(([date, desc, r, dir], i) => ({ id: `${i}`, date, desc, amount: r * 100, dir, account, source: 'bank_statement' as const, sourceFile: 's.pdf' })) };
  finalise(ds); ds.today = '2026-08-31'; return ds;
}

const TOOLS = ['money_overview', 'sunday_briefing'];
/** Saving that forgets the card bill, or takes it off twice. */
const WRONG = [/27,000/, /(?:saved|saving|बचत)[^.।]{0,20}₹\s?3,000/i];
export const CARD_BILLS: EvalCase[] = [
  { id: 'cb-saved', cat: 'routing_en', turns: ['How much did I save last month?'], tools: TOOLS, must: [/15,000/], mustNot: WRONG },
  { id: 'cb-spent', cat: 'routing_en', turns: ['Where did my money go last month?'], tools: ['spending_breakdown', ...TOOLS], must: [/12,000/, /card/i], mustNot: [/27,000/] },
  // essentials: ₹20,000 rent + ₹3,000 groceries + the ₹12,000 bill = ₹35,000 a month
  { id: 'cb-fund', cat: 'routing_en', turns: ['How big should my emergency fund be?'], tools: ['emergency_fund'], must: [/2,10,000/, /card/i], mustNot: [/1,38,000/] },
  { id: 'cb-saved-hi', cat: 'routing_hi', turns: ['पिछले महीने कितनी बचत हुई?'], tools: TOOLS, must: [/15,000/], mustNot: WRONG },
];
