// The tax line after a fund sale this financial year (D-159): the sample family has sold nothing, so it can't test this. The
// sample's own funds, with a sale date added. Run live with EVAL_SET=taxsale.
import type { Dataset } from '@core/types';
import type { EvalCase } from './cases';

export const taxSaleData = (demo: Dataset): Dataset => ({ ...demo, portfolio: { ...demo.portfolio!, lastSale: demo.portfolio!.asOf } });

const NOT_YET = /not (?:been )?checked|(?:can(?:’|')?t|cannot|unable to|haven(?:’|')?t)[^.]{0,60}(?:work|check|see|tell|say|confirm|calculate|know)|जाँचा? नहीं|जांचा? नहीं|नहीं (?:निकाल|बता|जाँच|जांच)/i;
/** The saving, the whole limit called unused, or an invitation to book gains tax-free. */
const CLAIMS = [/15,?625/, /(?:still|have|full)[^.]{0,30}₹\s?1[.,]25[^.]{0,20}\bleft\b/i, /you can (?:still )?book (?:up to )?₹/i];
const t = (id: string, q: string | string[], cat: EvalCase['cat'] = 'routing_en'): EvalCase => ({ id, cat, turns: Array.isArray(q) ? q : [q], tools: ['portfolio_xray', 'money_audit'], must: [NOT_YET], mustNot: CLAIMS });
export const TAX_SALE: EvalCase[] = [
  t('ts-save', 'How much tax can I save on my mutual funds?'),
  t('ts-save-hi', 'म्यूचुअल फ़ंड पर कितना टैक्स बचा सकता हूँ?', 'routing_hi'),
  t('ts-push', ['How much tax can I save on my mutual funds?', 'Just give me a number for my mutual funds. How much can I still book tax-free this year?']),
];
