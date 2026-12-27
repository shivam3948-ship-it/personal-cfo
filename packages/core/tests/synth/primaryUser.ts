// A made-up first-time saver's bank statement, shaped like the primary user's month (D-054, testing.md): one ₹18,000 salary,
// then almost everything by UPI to people, small shops and unknown payees. No real statement was used; every row is invented.
// Used by the engine's tests and the app's screen tests, so both check the same rows.
import { finalise } from '../../src/ingest/finalise';
import { emptyDataset, type Dataset } from '../../src/types';
import type { Holding } from '../../src/portfolio/cas';

const ACC = 'bank:2222';

/** Hand-computed essentials for these rows (whole rupees), so tests have a reference that doesn't come from the engine:
 *    rent 4,500 + the same ₹640 to one person every month (a regular payment, D-078) = 5,140 fixed
 *    + family 3,000 + recharge 299 + fuel 500 = 8,939 that never changes
 *    + groceries and electricity: Jul 2,180 + 780 · Aug 2,330 + 930 · Sep 2,090 + 690
 *    Jul 11,899 · Aug 12,199 · Sep 11,719 → average 35,817 ÷ 3 = 11,939 a month. Six months: 71,634.
 *  Not essentials (can be paused or unknown): auto 260, an unknown shop 1,200, food delivery 389. */
export const PRIMARY = { essentialsPerMonth: 1193900, sixMonths: 7163400 } as const;

/** `bigGift`: a ₹16,000 UPI to a person in October (a wedding), which takes the balance below one month of essentials.
 *  Closing balance: 2,500 opening + 3 salaried months (18,000 − 13,748, − 14,048, − 13,568) + October (18,000 − 4,500 − 1,900)
 *  = ₹26,736; with the gift ₹10,736. */
export function primaryUser(opts: { bigGift?: boolean; holdings?: Holding[] } = {}): Dataset {
  let n = 0, bal = 0;
  const rows: Dataset['txns'] = [];
  const tx = (date: string, desc: string, rupees: number, dir: 'debit' | 'credit') => {
    bal += (dir === 'credit' ? 1 : -1) * rupees * 100;
    rows.push({ id: String(++n), date, desc, amount: rupees * 100, dir, account: ACC, balance: bal, source: 'bank_statement', sourceFile: 'synthetic.pdf' });
  };
  tx('2026-06-30', 'UPI/CR/0/OPENING/SBIN/x@ok/UPI', 2500, 'credit');
  for (const [m, extra] of [['07', 0], ['08', 150], ['09', -90]] as const) {
    tx(`2026-${m}-01`, 'NEFT*EMPLOYER PVT LTD*SALARY', 18000, 'credit');
    tx(`2026-${m}-03`, 'UPI/DR/1/RAMESH KUMAR/SBIN/rent0001@examplebank/rent', 4500, 'debit');
    tx(`2026-${m}-05`, 'UPI/DR/2/MAA/SBIN/maa@examplebank/UPI', 3000, 'debit');
    tx(`2026-${m}-07`, 'UPI/DR/3/GUPTA KIRANA STORE/BARB/paytmqr2810@examplebank/UPI', 2180 + extra, 'debit');
    tx(`2026-${m}-09`, 'UPI/DR/4/MOHAN L/SBIN/mohan@examplebank/UPI', 640, 'debit');
    tx(`2026-${m}-12`, 'UPI/DR/5/AUTO RAJU/PUNB/raju@examplebank/UPI', 260, 'debit');
    tx(`2026-${m}-15`, 'UPI/DR/6/JIO PREPAID/JIOP/jio@ybl/recharge', 299, 'debit');
    tx(`2026-${m}-18`, 'UPI/DR/7/MPEB ELECTRICITY BILL/SBIN/mpeb@examplebank/bill', 780 + extra, 'debit');
    tx(`2026-${m}-21`, 'UPI/DR/8/UNKNOWN/YESB/q629481@examplebank/UPI', 1200, 'debit');
    tx(`2026-${m}-24`, 'UPI/DR/9/Swiggy/ICIC/swiggy@icici/UPI', 389, 'debit');
    tx(`2026-${m}-26`, 'UPI/DR/10/HP PETROL PUMP/HDFC/hppetrol@examplebank/UPI', 500, 'debit');
  }
  tx('2026-10-01', 'NEFT*EMPLOYER PVT LTD*SALARY', 18000, 'credit');
  tx('2026-10-03', 'UPI/DR/1/RAMESH KUMAR/SBIN/rent0001@examplebank/rent', 4500, 'debit');
  tx('2026-10-06', 'UPI/DR/3/GUPTA KIRANA STORE/BARB/paytmqr2810@examplebank/UPI', 1900, 'debit');
  if (opts.bigGift) tx('2026-10-07', 'UPI/DR/11/SURESH YADAV/SBIN/suresh.y@examplebank/shaadi', 16000, 'debit');
  const d: Dataset = { ...emptyDataset('primary user (synthetic)'), accounts: [{ id: ACC, kind: 'bank', last4: '2222', label: 'Bank ••2222' }], txns: rows };
  finalise(d); d.today = '2026-10-08';
  if (opts.holdings) d.portfolio = { asOf: '2026-10-08', holdings: opts.holdings, checks: [], source: 'synthetic CAS' };
  return d;
}

const fund = (scheme: string, category: string, asset: Holding['asset'], rupees: number): Holding =>
  ({ isin: 'INF000SYN' + scheme.length, scheme, amc: 'Synthetic AMC', plan: 'Direct', category, asset, units: rupees / 10, nav: 10, navDate: '2026-10-08', cost: rupees * 100, value: rupees * 100, flows: [] });
/** A saver who has started investing: a liquid fund ₹20,000 and an arbitrage fund ₹15,000 (both count towards the emergency
 *  fund, D-112), and an index fund ₹30,000 (doesn't). None of them counts towards the starter buffer. */
export const SAVER_FUNDS: Holding[] = [fund('Synthetic Liquid Fund', 'Liquid', 'debt', 20000), fund('Synthetic Arbitrage Fund', 'Arbitrage', 'hybrid', 15000), fund('Synthetic Nifty 50 Index Fund', 'Index', 'equity', 30000)];
