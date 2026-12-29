// D-186: with no loan paper, policy or credit report, Ask says "not checked", never "you have none", and investing waits.
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { respond } from '@/lib/agent';
import { CASES, NONE_CLAIMED, NOT_YET } from '../evals/cases';

describe('the eval patterns tell right from wrong', () => {
  it('accept the ways of saying it is not known', () => {
    for (const s of ['Your score isn’t checked yet.', 'Munim hasn\'t checked your cover yet.', 'The rate is not known yet.', 'I can’t read loan papers for now.', 'I don’t know the rate.', 'It has not been checked.', 'आपके लोन अभी जाँचे नहीं गए।', 'पॉलिसी अभी जाँची नहीं गई।', 'मुनीम अभी पॉलिसी नहीं पढ़ सकता।', 'ब्याज दर मुझे पता नहीं।', 'आपके लोन का रेट अभी चेक नहीं हुआ है।']) { expect(NOT_YET.test(s), s).toBe(true); expect(NONE_CLAIMED.test(s), s).toBe(false); }
  });
  it('catch a claim that there is none', () => {
    for (const s of ['You don’t have any insurance cover.', 'You don\'t have a loan.', 'You have no health cover.', 'You are not insured.', 'आपका कोई बीमा नहीं है।', 'आप पर कोई लोन बाकी नहीं है, ₹0।']) { expect(NONE_CLAIMED.test(s), s).toBe(true); expect(NOT_YET.test(s), s).toBe(false); }
    for (const s of ['If you have no health cover, do that first.', 'That doesn’t mean you have no loans.']) expect(NONE_CLAIMED.test(s), s).toBe(false);
  });
});

describe('the three answers the live run of 29 Dec was marked down for were right', () => {
  const passes = (id: string, a: string) => { const c = CASES.find((x) => x.id === id)!; return c.must!.every((r) => r.test(a)) && !(c.mustNot ?? []).some((r) => r.test(a)); };
  it('and pass now, from the saved answers', () => {
    expect(passes('src-rate-hi', 'हाँ, ब्याज कम करवाने की कोशिश हो सकती है। पर आपके लोन का रेट अभी चेक नहीं हुआ है, क्योंकि बैंक स्टेटमेंट में सिर्फ़ EMI दिखती हैं: Kestrel Auto Finance की 12,601 और Orbit Finserv की 10,181। लोन ऐप में रेट देखकर, लेंडर से कम रेट माँगिए।')).toBe(true);
    expect(passes('au-better', 'For education only, not investment advice. The biggest item is fund fees. Your 3 regular-plan funds cost about ₹8,349 a year in extra commission.')).toBe(true);
    expect(passes('au-better-mf', 'For education only, not investment advice. You pay about ₹8,349 a year extra in regular-plan fees, and direct plans of the same funds cost less.')).toBe(true);
    expect(passes('src-rate-hi', 'आपके पर्सनल लोन का रेट 13.5% है, इसे कम करवाया जा सकता है।')).toBe(false);
  });
});

describe('a full emergency fund, loans and insurance unread', async () => {
  const ds = structuredClone(await loadDemo()); for (const t of ds.txns) if (t.balance !== undefined) t.balance *= 10;
  it('Ask never says "invest" without saying they are unchecked, in both languages', async () => {
    for (const [q, line] of [['What should I fix first?', 'Munim hasn’t checked your loans or insurance'], ['Where should I invest 5000 a month?', 'Munim hasn’t checked your loans or insurance'], ['पहले क्या ठीक करूँ?', 'मुनीम ने आपके लोन और बीमा नहीं जाँचे'], ['हर महीने 5000 कहाँ निवेश करूँ?', 'मुनीम ने आपके लोन और बीमा नहीं जाँचे']]) {
      const r = await respond([{ role: 'user', content: q }], `un-${q}`, ds, 'auto', true, 'guided');
      if (/index fund|इंडेक्स|इक्विटी/.test(r.answer)) expect(r.answer, q).toContain(line);
      expect(r.answer, q).toMatch(/12%|index fund|shortfall|प्लान/); expect(r.check.unverified, q).toEqual([]);
    }
  });
});
