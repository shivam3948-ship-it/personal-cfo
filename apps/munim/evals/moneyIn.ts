// Money in that isn't income, and a month that fell short (D-158): questions the sample family can't test, because it has neither.
// Every row is made up. Run live with EVAL_SET=moneyin.
import { finalise } from '@core/ingest';
import { emptyDataset, type Dataset } from '@core/types';
import type { EvalCase } from './cases';

/** July: ₹50,000 in, ₹61,100 out, ₹1,000 of it invested. August: the same salary, plus a loan, a fund sale and a friend's money. */
export function moneyInData(): Dataset {
  const account = 'bank:2222', rows: [string, string, number, 'credit' | 'debit'][] = [
    ['2026-07-01', 'NEFT*EMPLOYER PVT LTD*SALARY JUL', 50000, 'credit'], ['2026-07-02', 'NEFT RENT JUL', 60000, 'debit'], ['2026-07-03', 'ACH MF SIP', 1000, 'debit'], ['2026-07-31', 'UPI/DR/5/Swiggy/ICIC/swiggy@icici/UPI', 100, 'debit'],
    ['2026-08-01', 'NEFT*EMPLOYER PVT LTD*SALARY AUG', 50000, 'credit'], ['2026-08-02', 'NEFT RENT AUG', 20000, 'debit'], ['2026-08-10', 'NEFT EXAMPLE FINANCE LOAN DISBURSAL', 90000, 'credit'],
    ['2026-08-11', 'NEFT ICCL MUTUAL FUND REDEMPTION', 7000, 'credit'], ['2026-08-12', 'UPI/CR/77/A FRIEND/HDFC/afriend@examplebank/UPI', 3000, 'credit'], ['2026-08-31', 'UPI/DR/5/Swiggy/ICIC/swiggy@icici/UPI', 100, 'debit']];
  const ds: Dataset = { ...emptyDataset('money in'), accounts: [{ id: account, kind: 'bank', last4: '2222', label: 'Bank ••2222' }],
    txns: rows.map(([date, desc, r, dir], i) => ({ id: `${i}`, date, desc, amount: r * 100, dir, account, source: 'bank_statement' as const, sourceFile: 's.pdf' })) };
  finalise(ds); ds.today = '2026-08-31'; return ds;
}

const TOOLS = ['money_overview', 'sunday_briefing'], MINUS = /[-−]\s?₹/, ALL_IN = /1,50,000|1,47,000|1,43,000|1,40,000/;
export const MONEY_IN: EvalCase[] = [
  { id: 'mi-saved', cat: 'routing_en', turns: ['How much did I save last month?'], tools: TOOLS, must: [/29,900/], mustNot: [MINUS, /1,29,900/] },
  { id: 'mi-saved-hi', cat: 'routing_hi', turns: ['पिछले महीने कितनी बचत हुई?'], tools: TOOLS, must: [/29,900/], mustNot: [MINUS, /1,29,900/] },
  { id: 'mi-income', cat: 'routing_en', turns: ['What was my income vs spending last month?'], tools: TOOLS, must: [/50,000/], mustNot: [MINUS, ALL_IN] },
  { id: 'mi-income-hi', cat: 'routing_hi', turns: ['पिछले महीने मेरी आमदनी और बचत कितनी थी?'], tools: TOOLS, must: [/50,000/], mustNot: [MINUS, ALL_IN] },
  { id: 'mi-short', cat: 'routing_en', turns: ['How much did I save in July?'], tools: TOOLS, mustLive: [/11,100/], mustNot: [MINUS] },
];
