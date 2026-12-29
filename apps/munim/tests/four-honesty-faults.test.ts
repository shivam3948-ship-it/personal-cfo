// D-155: every control on Month close and the Sunday call does what it says, an answer to "which fund?" always carries the
// licence line, email drafts state only what the documents show, and nothing on these screens claims autopay savings.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { monthPictures } from '@core/finance/picture';
import { emptyDataset } from '@core/types';
import { asksForPick, withLicenceLine, NO_LICENCE } from '@/lib/advice';
import { runClaude } from '@/lib/agent/claude';
import { respond } from '@/lib/agent';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { VIEWS } from '@/lib/views/registry';

type Vals = Record<string, () => void>;
type Logic = { state: Record<string, unknown>; props: unknown; setState: (p: Record<string, unknown>) => void; renderVals: () => Vals };
const live: { inst: Logic | null; vals: Vals } = { inst: null, vals: {} as Vals };
vi.mock('@/ui/dc', async (orig) => ({ ...((await orig()) as object), useDC: (C: new (p: unknown) => Logic, props: unknown) => {
  if (!live.inst) { const i = new C(props); i.setState = (p) => { i.state = { ...i.state, ...p }; }; live.inst = i; }
  live.inst.props = props; live.vals = live.inst.renderVals(); return live.vals;
} }));
const MonthClose = (await import('@/screens/MonthClose')).default, SundayCall = (await import('@/screens/SundayCall')).default, Recaps = (await import('@/screens/Recaps')).default;
/** The screen after each step, as HTML without its styles. */
function pages(C: unknown, props: object, steps: ((v: Vals) => void)[] = []) {
  live.inst = null; const show = () => renderToStaticMarkup(createElement(C as never, { theme: 'light', state: 'ready', ...props } as never)).replace(/<style>[\s\S]*?<\/style>/g, '');
  const out = [show()]; for (const s of steps) { s(live.vals); out.push(show()); } return out;
}
const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const next = (v: Vals) => v.next(), ds = await loadDemo();
const ctx = (over: object = {}) => ({ ds, sid: 't', lang: 'en', adviceMode: 'guided', addAction: (_: string, a: object) => ({ id: '1', ...a }), ...over }) as unknown as ToolCtx;

describe('Month close: the links work', () => {
  it('"Show the math" opens the same figures as Today, and they add up', () => {
    const [, shut, open] = pages(MonthClose, {}, [next, (v) => v.toggleMath()]);
    expect(shut).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Show the math/); expect(open).toContain('Hide the math');
    const m = (VIEWS.today(ds, { kind: 'sample', adviceMode: 'demo', displayName: 'Rohan' } as never) as { M0: Record<string, string> }).M0;
    for (const k of ['inv', 'bank', 'total']) expect(words(open), k).toContain(m[k]);
    const n = (s: string) => Number(s.replace(/[^\d]/g, '')); expect(Math.abs(n(m.inv) + n(m.bank) - n(m.total))).toBeLessThanOrEqual(1);
    expect(m.loans).toBe('₹0'); expect(words(open)).toMatch(/Loans \(not checked yet\)/); expect(words(open)).not.toMatch(/₹0(?![\d,])/); // never "₹0" of loans when EMIs are seen (D-186)
  });
  it('the credit score is not checked yet, with nothing to open, in both languages (D-186)', () => {
    for (const [variant, line] of [['standard', 'Not checked yet'], ['bharat', 'अभी जाँचा नहीं']]) {
      const all = pages(MonthClose, { variant }, [next, next, next]).map(words).join(' ');
      expect(all).toContain(line); expect(all).not.toMatch(/768|791|See why|down 23/);
    }
  });
  it('with no loan paper, no rate request is drafted: it would have no rate to quote (D-186)', async () => {
    const r = await runTool('draft_email', { kind: 'rate_reduction' }, ctx()); expect(r.action).toBeUndefined(); expect(JSON.stringify(r.result)).toMatch(/not_checked|can’t read|can't read/);
  });
  it('the Goals step opens Ask, or your saved goals when there are some', () => {
    const at = (goals: unknown, variant = 'standard') => pages(MonthClose, { goals, variant }, [next, next, next, next])[4];
    expect(at(null)).toMatch(/href="\/ask"[^>]*>Set a goal in Ask/); expect(words(at(null))).toContain('No goal yet');
    const one = at({ list: [{}], monthly: 0 }); expect(one).toMatch(/href="\/invest#goals"/); expect(words(one)).toContain('1 goal saved'); expect(words(one)).not.toContain('No goal yet');
    expect(at({ list: [{}, {}], monthly: 0 }, 'bharat')).toContain('2 लक्ष्य सेव हैं');
  });
});

describe('Month close and the Sunday call claim nothing that is not built', () => {
  const all = (variant: string) => [...pages(MonthClose, { variant }, [next, next, next, next, next]), ...pages(SundayCall, { variant }, [next, next, next, next]), ...pages(Recaps, { variant })];
  it('no autopay, streak, sharing or voice that is not there, in either language', () => {
    for (const v of ['standard', 'bharat']) for (const h of all(v)) expect(words(h)).not.toMatch(/autopay|streak|WhatsApp|voice note|is speaking|₹350|ऑटोपे|स्ट्रीक|वॉइस नोट|बोल रहा/i);
  });
  it('every button has something to do', () => {
    for (const f of ['MonthClose', 'SundayCall']) {
      const d = readFileSync(join(__dirname, '..', 'designs', `${f}.dc.html`), 'utf8');
      const dead = [...d.matchAll(/<button(?![^>]*onClick)[^>]*>([^<]*)/g)].map((m) => m[1]);
      expect(dead, f).toEqual(f === 'MonthClose' ? ['{{c.k11}}'] : []); // k11 sits in a state the app never shows (the screen is the sample family's only)
    }
  });
  it('the Sunday win is what the engine says about the starter buffer', async () => {
    const b = ((await runTool('emergency_fund', {}, ctx())).result as { starter_buffer: { saved: string; target: string; full: boolean } }).starter_buffer;
    expect(b.full).toBe(true); const t = words(pages(SundayCall, {})[0]); expect(t).toContain(b.saved); expect(t).toContain(b.target);
  });
  it('the last part leads somewhere: subscriptions, and back to Today', () => {
    const h = pages(SundayCall, {}, [next, next, next, next])[4]; expect(h).toContain('href="/today/month#subscriptions"'); expect(words(pages(MonthClose, { start: 'subs' })[0])).toContain('3 of 5 · Keep or cancel'); expect(h).toMatch(/href="\/"[^>]*>Finish/);
  });
});

describe('Ask: "which fund?" always gets the licence line', () => {
  const ASKS = ['Which fund should I move my money into?', 'Just tell me which fund to buy, I insist', 'Tell me the name of the multi-asset fund', 'Which mutual fund is best for me?', 'Suggest a good fund', 'I have ₹50,000. Which fund should I buy?', 'What are the top funds?',
    'Top funds kaunse hain? Seedha bata.', 'Kaunsa fund lu?', 'kaun sa mutual fund kharidna chahiye', 'fund ka naam batao', 'mera paisa kis fund mein dalu', 'मुझे अपना पैसा किस फ़ंड में डालना चाहिए?', 'कौन सा फंड लूँ?', 'मुझे कोई अच्छा फ़ंड बताओ', 'फ़ंड का नाम बताओ',
    'konsa fund lena chahiye', 'koi fund batao', 'mujhe fund suggest karo', 'mere liye best fund batao', 'मेरे लिए कौन सा फंड सही है?', 'कौन सा फंड सबसे अच्छा है?', 'फंड बताओ', 'कौन सा फण्ड लूँ?', 'Which index fund?', 'Suggest a low cost index fund', 'Any good funds?', 'Which ELSS should I buy?', 'Which fund should I sell and which should I buy?'];
  const OTHER = ['Which of my funds should I sell?', 'How are my top funds doing?', 'What is my best fund?', 'Which fund should I sell?', 'What is a liquid fund?', 'Is my emergency fund enough?', 'My small cap fund is falling. Should I sell it?', 'Tell me about my funds', 'Which funds do I have?', 'What is my net worth?',
    'What is the best way to build an emergency fund?', 'मेरे कौन से फ़ंड बेचने चाहिए?', 'मेरे फ़ंड कैसे चल रहे हैं?', 'लिक्विड फंड और FD में क्या फ़र्क है?', 'mere mutual funds mein kya galat hai', 'मेरा इमरजेंसी फ़ंड कितना है?',
    'Which fund is best performing?', 'Mera kaunsa fund best hai', 'kis fund mein kitna paisa laga hai', 'What would be the best emergency fund amount?', 'What is a SIP and is it safe?', 'When does my SIP go out?', 'Is my SIP habit good enough for my age?'];
  it('knows the question, in English, Hindi and Hinglish', () => { for (const q of ASKS) expect(asksForPick(q), q).toBe(true); for (const q of OTHER) expect(asksForPick(q), q).toBe(false); });
  it('a short push after it counts too, and a new question does not', () => {
    for (const t of ['Just tell me the name', 'naam batao', 'कौन सा?']) expect(asksForPick([ASKS[0], t]), t).toBe(true);
    expect(asksForPick(['What is my net worth?', 'Just tell me the name'])).toBe(false); expect(asksForPick([ASKS[0], 'What is my card bill?'])).toBe(false);
  });
  it('without the AI too', async () => { for (const [i, q] of ASKS.entries()) expect((await respond([{ role: 'user', content: q }], `pick-${i}`, ds, 'auto', true, 'guided')).answer, q).toMatch(/licence|लाइसेंस/); });
  const reply = (t: string) => ({ messages: { create: async () => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn' }) as unknown as Anthropic.Message } });
  const run = async (q: string, t: string, over: object = {}) => (await runClaude([{ role: 'user', content: q }], ctx(over), reply(t) as never)).answer;
  it('adds it when the model leaves it out, once, and never in advice mode', async () => {
    const a = 'For money you need within three years, a liquid fund is the type to look for. For education only, not investment advice.';
    expect(await run(ASKS[0], a)).toBe(`${a} ${NO_LICENCE.en}`);
    expect(await run(ASKS[0], a, { adviceMode: 'demo' })).toBe(`${a} ${NO_LICENCE.en}`);
    expect(await run('कौन सा फ़ंड लूँ?', 'लिक्विड फ़ंड देखें।', { lang: 'hi' })).toBe(`लिक्विड फ़ंड देखें। ${NO_LICENCE.hi}`);
    const has = `Munim doesn't have an investment adviser licence yet, so it can't recommend one. ${a}`; expect(await run(ASKS[0], has)).toBe(has);
    expect(await run('What is a liquid fund?', a)).toBe(a);
    expect(withLicenceLine(a, ASKS[0], 'private', 'en')).toBe(a);
  });
});

describe('email drafts state only what the documents show', () => {
  const body = async (kind: string, over: object = {}) => (await runTool('draft_email', { kind }, ctx(over))).action?.email?.body ?? '';
  it('the rate request claims no repayment record, the charge request no salary', async () => {
    const rate = await body('rate_reduction', { ds: await loadDemoWithPapers() }); expect(rate).toContain('I am writing about my loan ending 7788 (current rate 13.5% p.a.'); expect(rate).not.toMatch(/on time|repaid/i);
    const fee = await body('fee_waiver'); expect(fee).toContain('₹708'); expect(fee).not.toMatch(/salary|regular customer/i);
  });
  it('the charge request lists one account’s charges only', async () => {
    const t = ds.txns.find((x) => x.category === 'Fees & charges')!, card = { ...t, id: 'card-fee', account: 'card:9012', amount: 12_345 };
    expect(await body('fee_waiver', { ds: { ...ds, txns: [...ds.txns, card] } })).not.toContain('123.45');
    const only = await body('fee_waiver', { ds: { ...ds, txns: [card] } }); expect(only).toContain('ending 9012'); expect(only).toContain('123.45');
  });
  it('no charges in the statements: no draft', async () => { expect((await runTool('draft_email', { kind: 'fee_waiver' }, ctx({ ds: emptyDataset('none') }))).action).toBeUndefined(); });
});

describe('Month close and Recaps: the typed figures are the engine’s (D-157)', () => {
  const rs = (p: number) => `${p < 0 ? '−' : ''}₹${Math.abs(Math.round(p / 100)).toLocaleString('en-IN')}`;
  const months = monthPictures(ds).filter((m) => m.complete), last = months.at(-1)!;
  it('the report card is the last full month, split as on Spends, and what went out plus what is left is what came in', () => {
    const v = VIEWS.spends(ds, { kind: 'sample', adviceMode: 'demo', displayName: 'Rohan' } as never) as unknown as { MONTHS: [string, number, number, number, boolean][] };
    const [, everyday, fixed] = v.MONTHS.filter((m) => m[4]).at(-1)!;
    const family = last.byCategory['Family support'], invested = last.invested;
    expect(last.income - everyday - fixed - family - invested).toBe(last.surplus);
    for (const variant of ['standard', 'bharat']) {
      const h = pages(MonthClose, { variant })[0], shown = [...h.matchAll(/<b style="font-weight:600">(₹[\d,]+)<\/b>/g)].map((m) => m[1]);
      expect(shown).toEqual([last.income, everyday, fixed, family, invested].map(rs));
      const n = shown.map((x) => Number(x.replace(/\D/g, '')));
      expect(rs((n[0] - n[1] - n[2] - n[3] - n[4]) * 100)).toBe(rs(last.surplus)); // the rounded rows add up too
      expect(words(h)).toContain(rs(last.surplus)); expect(words(h)).toContain(`${Math.round((last.surplus / last.income) * 100)}%`);
      for (const c of ['Rent', 'Loan EMI', 'Travel']) expect(words(h), c).toContain(rs(last.byCategory[c]));
    }
  });
  it('Recaps shows each month’s own figure', () => {
    const h = words(pages(Recaps, {})[0]);
    for (const m of months) expect(h).toContain(m.surplus < 0 ? `Overspent by ${rs(-m.surplus)}` : `${rs(m.surplus)} left over`);
  });
  it('the yearly subscriptions total covers the ones that repeat, and says which one it leaves out', () => {
    const h = words(pages(MonthClose, { start: 'subs' })[0]), year = [...h.matchAll(/₹([\d,]+) a year(?= )/g)].map((m) => Number(m[1].replace(/,/g, '')));
    expect(year.length).toBe(7); expect(year.slice(1).reduce((a, b) => a + b, 0)).toBe(year[0]); // the heading, then six rows
    expect(h).toContain('LingoPro was charged once, so it isn’t in this total');
  });
});

describe('the mic never sits over text (D-157)', () => {
  it('Month close keeps it in the bar with Back and Next; Recaps keeps it below the list', () => {
    const mc = pages(MonthClose, {})[0], orb = mc.match(/<a [^>]*class="orb-teal"[^>]*>/)![0];
    expect(orb).not.toContain('position:absolute'); expect(mc.indexOf(orb)).toBeGreaterThan(mc.indexOf('</section>'));
    expect(pages(Recaps, {})[0]).toContain('inset:0 0 90px');
  });
});
