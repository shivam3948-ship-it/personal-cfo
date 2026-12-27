// D-165: Ask called the ₹15,625 of tax saved "tax-free gains" (the gains are ₹1,25,000). Both amounts now reach the answer
// with their own names, and every eval answer is checked for the mix-up.
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { respond } from '@/lib/agent';
import { taxSavedAsGains } from '../evals/taxWording';

const wrong = [
  'You also have ₹15,625 of tax-free gains that lapse on 31 March 2027.', // live site, 24 Dec
  'तीसरी, ₹15,625 का टैक्स-फ़्री फ़ायदा अभी बुक नहीं हुआ है।',                // live site, 24 Dec
  'You have ₹15,625 in unbooked long-term gains.', 'Tax-free gains of ₹15,625 lapse on 31 March.', 'Your tax-free gains are ₹15,625.',
  'Unbooked tax-free gains: ₹15625.', 'टैक्स-फ़्री फ़ायदा ₹15,625 अभी बुक नहीं है।',
  '15,625 रुपये का टैक्स-फ़्री फ़ायदा अभी बुक नहीं हुआ है।', 'You have 15,625 rupees of tax-free gains.',
];
const right = [
  'You have tax-free gains that could save ₹15,625 in tax later.', // live site, 24 Dec
  '₹1,25,000 of long-term gains fit in this year’s tax-free limit, which would save ₹15,625 of tax later.',
  'Tax-free gains not booked this year (₹15,625 less tax later).', 'That is ₹15,625 in tax on long-term gains you would not pay.',
  'You save ₹15,625. Tax-free gains lapse on 31 March.', 'Your gains are ₹15,62,500.', 'Your gains are ₹1,15,625.',
  '1,25,000 रुपये तक का लंबी अवधि का फ़ायदा 31 मार्च 2027 तक टैक्स-फ़्री बुक हो सकता है, जिससे 15,625 रुपये टैक्स बचेगा।', // live check, 24 Dec
  '₹1,25,000 का लंबी अवधि का फ़ायदा टैक्स-फ़्री है, इससे बाद में ₹15,625 टैक्स बचेगा।', 'टैक्स-फ़्री फ़ायदा बुक करने से बाद में ₹15,625 का टैक्स बचेगा।',
];

describe('the tax saved is never called the gains', async () => {
  const ds = await loadDemo();
  it.each(wrong)('caught: %s', (a) => expect(taxSavedAsGains(a, '₹15,625')).toBe(true));
  it.each(right)('fine: %s', (a) => expect(taxSavedAsGains(a, '₹15,625')).toBe(false));

  it.each(['en', 'hi'] as const)('the audit hands over both amounts, each named (%s)', async (lang) => {
    const r = (await runTool('money_audit', { scope: 'funds' }, { sid: 't', ds, lang, adviceMode: 'demo' } as ToolCtx)).result as { findings: Record<string, string | null>[] };
    const f = r.findings.find((x) => x.kind === 'tax_free_gains')!;
    expect(f).toMatchObject({ gains_that_fit_tax_free: '₹1,25,000', tax_saved_later_not_gains: '₹15,625', one_time_amount: null });
    expect(f.what).toContain('₹1,25,000'); expect(f.what).toContain('₹15,625'); expect(taxSavedAsGains(f.what!, '₹15,625')).toBe(false);
  });
  it.each(['What am I missing in my mutual funds?', 'मेरे म्यूचुअल फंड में क्या गलत है?'])('the no-key answer says it right: %s', async (q) => {
    const a = (await respond([{ role: 'user', content: q }], `t-${q.length}`, ds, 'auto', true, 'demo')).answer;
    expect(a).toContain('₹1,25,000'); expect(a).toContain('₹15,625'); expect(taxSavedAsGains(a, '₹15,625')).toBe(false);
    console.log(a);
  });
});
