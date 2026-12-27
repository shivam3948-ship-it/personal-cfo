// Fixes 3 and 4 of the 23 Dec fix list.
// 3. The 10 Dec design review renamed "Safety net" to "Emergency fund" on screens, but Ask still said "safety net"
//    (the prompt, a tool description, the no-AI answers in English and सेफ़्टी नेट in Hindi, one suggested question).
// 4. With the AI unavailable, "Is my SIP habit good enough for my age?" got the general help line, which listed bank, card,
//    loan, insurance and credit documents and never the fund statement, though the sample family has one.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadDemo } from '@core/demo';
import { emptyDataset } from '@core/types';
import { respond } from '@/lib/agent';
import { TOOLS } from '@/lib/agent/tools';
import { systemPrompt } from '@/lib/agent/prompt';
import { sipVsOneTime } from '@core/portfolio/engine';
import { safetyNet, starterBuffer } from '@core/finance/essentials';
import { primaryUser, SAVER_FUNDS } from '../../../packages/core/tests/synth/primaryUser';

const OLD = /safety[\s-]?net|सेफ़?्टी\s*नेट/i;
const inr = (p: number) => '₹' + Math.round(p / 100).toLocaleString('en-IN');
const ask = async (q: string, ds: Awaited<ReturnType<typeof loadDemo>>, lang: 'en' | 'hi' = 'en') => respond([{ role: 'user', content: q }], `w-${q.length}-${lang}-${ds.txns.length}`, ds, lang, true, 'guided');

describe('Ask says "emergency fund", never "safety net" (fix 3)', async () => {
  const ds = await loadDemo();
  it('no-AI answers, English and Hindi, including when the user says "safety net" themselves', async () => {
    const qs = ['How big is my safety net?', 'How big is my emergency fund?', 'Where should I invest 5000 a month?', 'What is a mutual fund?', 'What should I do next?', 'What am I missing?',
      'मेरा सेफ़्टी नेट कितना है?', 'मेरा इमरजेंसी फंड कितने महीने का है?', 'कहाँ निवेश करूँ?', 'अगर नौकरी चली गई तो?', 'How long can I last without a salary?'];
    for (const q of qs) for (const lang of ['en', 'hi'] as const) {
      const r = await ask(q, ds, lang);
      expect(r.answer, `${q} [${lang}]`).not.toMatch(OLD);
    }
    const en = await ask('How big is my safety net?', ds), hi = await ask('मेरा सेफ़्टी नेट कितना है?', ds, 'hi');
    expect(en.trace.map((t) => t.tool)).toContain('emergency_fund'); expect(en.answer).toMatch(/^Your emergency fund is ₹2,70,726/);
    expect(hi.trace.map((t) => t.tool)).toContain('emergency_fund'); expect(hi.answer).toMatch(/^आपका इमरजेंसी फ़ंड ₹2,70,726 है/);
  });
  it('the tools the model reads, the prompt and the suggested questions', () => {
    for (const t of TOOLS) expect(`${t.name} ${t.description}`, t.name).not.toMatch(OLD);
    const ef = TOOLS.find((t) => t.name === 'emergency_fund')!;
    expect(ef.description).toMatch(/^Emergency fund: bank balance plus liquid, debt and arbitrage funds \(not credit risk funds\) vs 6 months of essentials/);
    expect(ef.description).toContain('starter buffer: the bank balance alone vs 1 month of essentials');
    for (const lang of ['en', 'hi'] as const) {
      const p = systemPrompt({ asOf: '2026-10-15', lang, dataLabel: 'Sample data', sources: [], adviceMode: 'guided' });
      // the only mention left is the instruction not to use the phrase
      expect(p.split('\n').filter((l) => OLD.test(l))).toEqual([expect.stringContaining('don\'t call either one a "safety net"')]);
    }
    expect(fs.readFileSync(path.join(process.cwd(), 'ui/AskLive.tsx'), 'utf8').split('\n').filter((l) => /q: \[/.test(l)).join('\n')).not.toMatch(OLD);
  });
  it('no compiled screen says it either', () => {
    const dir = path.join(process.cwd(), 'screens');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsx'))) {
      const strings = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\/\/.*$/, '')).join('\n'); // code comments aren't on screen
      expect(strings, f).not.toMatch(OLD);
    }
  });
  it('"my starter buffer?" gets the buffer (bank balance vs 1 month), not the 6-month figure', async () => {
    const full = await ask('How big is my starter buffer?', ds);
    expect(full.answer).toBe('Your starter buffer is full: ₹1,41,764 in the bank against 1 month of essentials (₹79,897).');
    const short = primaryUser({ bigGift: true }), b = starterBuffer(short);
    const r = await ask('मेरा शुरुआती बफ़र कितना है?', short, 'hi');
    expect(r.answer).toBe(`शुरुआती बफ़र: 1 महीने के ज़रूरी खर्च (${inr(b.target)}) में से बैंक में ${inr(b.saved)} हैं, ${inr(b.gap)} बाकी।`);
    expect(r.answer).toContain('₹10,736'); expect(r.answer).toContain('₹11,939'); expect(r.answer).toContain('₹1,203'); // hand-computed (synth/primaryUser.ts)
    expect(r.check.unverified).toEqual([]);
  });
  it('no full month of essential spending yet: no "null months"', async () => {
    const d = primaryUser(); d.txns = d.txns.filter((t) => t.date >= '2026-10-01'); // only the part-month of October
    expect(safetyNet(d).months).toBeNull();
    const r = await ask('How big is my emergency fund?', d);
    expect(r.answer).not.toMatch(/null|NaN|undefined/);
    expect(r.answer).toContain('target appears once Munim sees a full month of essential spending');
  });
});

describe('the no-AI answer covers investments (fix 4)', async () => {
  const ds = await loadDemo();
  it('"Is my SIP habit good enough for my age?": facts from the fund statement, every number from the engine', async () => {
    const sv = sipVsOneTime(ds.portfolio!.holdings, ds.portfolio!.asOf)!;
    for (const lang of ['en', 'hi'] as const) {
      const r = await ask('Is my SIP habit good enough for my age?', ds, lang);
      expect(r.engine).toBe('offline');
      expect(r.trace.map((t) => t.tool)).toContain('portfolio_xray');
      expect(r.answer).not.toMatch(/bank, card, loan, insurance and credit documents|बैंक, कार्ड, लोन, बीमा/); // not the help line
      expect(r.answer).toContain('₹10,000');                         // what went into investments last month, from the bank statement
      expect(r.answer).toContain(inr(sv.sip.invested)); expect(r.answer).toContain(inr(sv.sip.value)); expect(r.answer).toContain(`${sv.sip.ratePct}%`);
      expect(r.check.unverified).toEqual([]);
      expect(r.answer).not.toMatch(/\b(buy|sell|switch|exit|redeem|stop)\b/i); // facts, no instruction (D-051)
    }
    const en = (await ask('Is my SIP habit good enough for my age?', ds)).answer;
    expect(en).toBe(`Your bank statement shows ₹10,000 going into investments last month. The ${inr(sv.sip.invested)} you put in through SIP instalments is worth ${inr(sv.sip.value)} now: it has grown ${sv.sip.ratePct}% a year so far. Whether that is enough depends on your goals and income, which I don’t have.`);
    expect(en).not.toMatch(/missed|without the AI/); // compliance review, 23 Dec: no "missed a month" claim the engine can't support; no hint that the AI could judge "enough" 
  });
  it('other ways of asking about SIPs reach the fund statement too', async () => {
    for (const q of ['How are my SIPs doing?', 'meri SIP kaisi chal rahi hai', 'मेरी एसआईपी कैसी चल रही है?']) expect((await ask(q, ds)).trace.map((t) => t.tool), q).toContain('portfolio_xray');
    // a calculator question and a "what is a SIP" question keep their own answers
    expect((await ask('500 a month SIP for 10 years, how much will it become?', ds)).trace.map((t) => t.tool)).toContain('sip_calculator');
    expect((await ask('What is a SIP?', ds)).answer).toMatch(/general question/);
  });
  it('no fund statement added: says so, and still reports the SIP it can see in the bank statement', async () => {
    const noCas = { ...ds, portfolio: undefined };
    const r = await ask('Is my SIP habit good enough?', noCas);
    expect(r.answer).toContain('₹10,000 going into investments last month');
    expect(r.answer).toContain('I don’t have your mutual fund statement (CAS) yet');
    const none = await ask('Is my SIP habit good enough?', emptyDataset('nothing'));
    expect(none.answer).toBe('I don’t have your mutual fund statement (CAS) yet; add it and I can tell you how your SIPs are doing.');
  });
  it('funds with no dated purchases: the value only, never "null%"; no bank statement: never ₹0 as a bank balance or "null months"', async () => {
    const casOnly = { ...emptyDataset('cas only'), portfolio: { asOf: '2026-10-08', holdings: SAVER_FUNDS, checks: [], source: 'synthetic CAS' } };
    const sip = await ask('How are my SIPs doing?', casOnly);
    expect(sip.answer).toBe('Your funds are worth ₹65,000. Whether that is enough depends on your goals and income, which I don’t have.'); // 20,000 + 15,000 + 30,000
    for (const q of ['How big is my emergency fund?', 'How big is my starter buffer?', 'Where should I invest 5000 a month?']) for (const d of [casOnly, emptyDataset('nothing')]) {
      const r = await ask(q, d);
      expect(r.answer, q).not.toMatch(/null|NaN|undefined|₹0\b/);
    }
    expect((await ask('How big is my starter buffer?', casOnly)).answer).toBe('I don’t have a bank statement yet, so I can’t work out your emergency fund or starter buffer. Add a bank statement.');
    expect((await ask('Where should I invest 5000 a month?', casOnly)).answer).toMatch(/^I can tell how big your emergency fund should be once I have a bank statement covering a full month\. Until then: Match money to when you need it/);
    const partMonth = primaryUser(); partMonth.txns = partMonth.txns.filter((t) => t.date >= '2026-10-01');
    expect((await ask('Where should I invest 5000 a month?', partMonth)).answer).not.toMatch(/null months|Fill your emergency fund first/);
  });
  it('the general help line names the fund statement and offers an investment question, in both languages', async () => {
    const en = await ask('hello there', ds), hi = await ask('नमस्ते', ds, 'hi');
    expect(en.answer).toBe('I answer from your bank, card, loan, insurance and credit documents and your mutual fund statement (CAS). Try: "Where is my money going?", "How are my funds doing?", or "Can I prepay my loan?"');
    expect(hi.answer).toContain('म्यूचुअल फ़ंड स्टेटमेंट (CAS)'); expect(hi.answer).toContain('मेरे फ़ंड कैसे चल रहे हैं?');
  });
});
