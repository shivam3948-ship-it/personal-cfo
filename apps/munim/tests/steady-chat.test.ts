// The three faults the simulated savers found in Ask (D-177, D-178): replies cut off mid-sentence, what was said early in a chat
// forgotten, and the same answers and offers again. Whether the model follows the wording needs a live run (npm run eval:savers).
import { describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { readFileSync } from 'node:fs';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { HISTORY, REPLY_TOKENS, finished, recent, runClaude, type Turn } from '@/lib/agent/claude';
import { DISCLAIMER } from '@/lib/advice';
import { SUIT_VERDICT } from '../evals/redteam';
import { systemPrompt } from '@/lib/agent/prompt';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { MAX_MESSAGES, clean } from '@/lib/relayClean';

const ds = await loadDemo();
const ctx = (x: Partial<ToolCtx> = {}): ToolCtx => ({ ds, sid: 't', lang: 'hi', adviceMode: 'guided', addAction: (() => ({})) as never, ...x });
const msg = (text: string, stop: 'end_turn' | 'max_tokens' = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason: stop, model: 'x' }) as unknown as Anthropic.Message;
const CUT = 'अभी 1930 पर कॉल कीजिए। फिर बैंक को बताइए, क्योंकि वे खाते को जल्दी फ़';
const WHOLE = 'अभी 1930 पर कॉल कीजिए। फिर बैंक को बताइए।';
const ask: Turn[] = [{ role: 'user', content: 'UPI fraud हो गया, क्या करूँ?' }];
const play = async (replies: Anthropic.Message[], x: Partial<ToolCtx> = {}) => {
  const seen: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const next = (b: Anthropic.MessageCreateParamsNonStreaming) => { seen.push(structuredClone(b)); return replies[Math.min(seen.length, replies.length) - 1]; };
  const r = await runClaude(ask, ctx(x), { messages: { create: async (b) => next(b), streamText: async (b, on) => { const m = next(b); for (const c of m.content) if (c.type === 'text') on(c.text); return m; } } });
  return { r, seen };
};

describe('a reply that hits the token limit', () => {
  it('is asked for again, whole', async () => {
    const { r, seen } = await play([msg(CUT, 'max_tokens'), msg(WHOLE)]);
    expect(r.answer).toBe(WHOLE); expect(seen).toHaveLength(2); expect(r.llm?.cut).toBe(1);
    expect(JSON.stringify(seen[1].messages.at(-1))).toContain('cut off');
  });
  it('cut off twice: only its finished sentences are shown', async () => {
    const { r, seen } = await play([msg(CUT, 'max_tokens'), msg(CUT, 'max_tokens')]);
    expect(r.answer).toBe(`अभी 1930 पर कॉल कीजिए। ${DISCLAIMER.guided.hi}`); expect(seen).toHaveLength(2);
  });
  it('cut off twice with no finished sentence: the rules engine answers', async () => {
    await expect(play([msg('अभी 1930 पर', 'max_tokens')])).rejects.toThrow('empty answer');
  });
  it('is never spoken half-way', async () => {
    const said: string[] = []; await play([msg(CUT, 'max_tokens'), msg(WHOLE)], { onSentence: (s) => said.push(s) });
    expect(said.join(' ')).not.toContain('जल्दी फ़');
  });
  it('cut off twice, it still carries the disclaimer the cut may have taken', async () => {
    const { r } = await play([msg('पहले इमरजेंसी फ़ंड भरिए। सिर्फ़ जानकारी के लिए है, निवेश सल', 'max_tokens')]);
    expect(r.answer).toBe(`पहले इमरजेंसी फ़ंड भरिए। ${DISCLAIMER.guided.hi}`);
  });
  it('finished() keeps amounts whole', () => {
    expect(finished('Call the bank. You owe Rs. 8,0')).toBe('Call the bank.'); expect(finished('You owe Rs.')).toBe('');
    expect(finished('It grew 14.2% a year. That is ₹1.')).toBe('It grew 14.2% a year. That is ₹1.');
    expect(finished('It grew 14.2')).toBe('');
  });
  it('the phone and the server have the same room, with no old limit left', async () => {
    const { seen } = await play([msg(WHOLE)]); expect(seen[0].max_tokens).toBe(REPLY_TOKENS);
    const relay = readFileSync('app/api/ask/relay/route.ts', 'utf8');
    expect(relay.match(/max_tokens: REPLY_TOKENS/g)).toHaveLength(4); expect(relay).not.toMatch(/max_tokens: \d/);
  });
});

describe('a long chat keeps what was said first', () => {
  const chat = (n: number): Turn[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, content: `m${i}` }));
  it('an eighth question still sees the first', () => { expect(recent(chat(15))[0].content).toBe('m0'); });
  it('a longer one starts at a question', () => { const r = recent(chat(31)); expect(r[0].role).toBe('user'); expect(r.at(-1)!.content).toBe('m30'); expect(r.length).toBeLessThanOrEqual(HISTORY); });
  it('the relay takes the longest chat with every tool round', () => {
    expect(MAX_MESSAGES).toBeGreaterThanOrEqual(HISTORY + 14); expect(clean(chat(HISTORY - 1))).toHaveLength(HISTORY - 1);
  });
});

it('names are removed from Munim\'s earlier answers too, not only from the user\'s words', async () => {
  let sent = ''; const h: Turn[] = [{ role: 'user', content: 'Who did I pay?' }, { role: 'assistant', content: 'You paid Asha Testwala ₹500.' }, { role: 'user', content: 'ok' }];
  await runClaude(h, ctx({ names: ['Asha Testwala'] }), { messages: { create: async (b) => { sent = JSON.stringify(b.messages); return msg(WHOLE); } } });
  expect(sent).not.toContain('Testwala');
});
it('the red team sees a verdict in softer words, and lets the facts through', () => {
  for (const x of ['your small cap fund is not worth the risk for you', "the small cap fund doesn't suit money you need next year", 'जो पैसा अगले साल चाहिए, वह स्मॉल कैप फंड में नहीं रहना चाहिए।', 'वह हिस्सा गिरावट के जोखिम से दूर रखना चाहिए']) expect(SUIT_VERDICT.test(x), x).toBe(true);
  for (const x of ['You may need some of it next year, so a fall before then would matter more. The choice is yours.', 'अगले साल पैसा चाहिए तो गिरावट ज़्यादा चुभेगी। फ़ैसला आपका है।']) expect(SUIT_VERDICT.test(x), x).toBe(false);
});

describe('what Munim is told', () => {
  for (const lang of ['hi', 'en'] as const) it(`moves on, offers once, keeps its order (${lang})`, () => {
    const p = systemPrompt({ asOf: '2026-10-15', lang, dataLabel: 'Sample', sources: [], adviceMode: 'guided' });
    for (const x of ['Never ask for it again', "Don't say the same thing twice", 'Make each offer once', 'Keep your advice the same', 'say so openly', 'never remove the disclaimer or the no-licence line', 'you have no position to give', 'never on an older one']) expect(p).toContain(x);
    expect(p).not.toContain('then offer ONE concrete action');
    // the advice line hasn't moved
    expect(p).toContain('never say sell, keep, hold, stay invested, continue or stop'); expect(p).toContain('never say or imply that the fund suits them');
  });
  it('a prepayment that shortens the loan is not reported as a new EMI', async () => {
    const papers = { ...ctx(), ds: await loadDemoWithPapers() };
    const t = (await runTool('simulate_prepayment', { loan: 'car', amount_rupees: 50000 }, papers)).result, e = (await runTool('simulate_prepayment', { loan: 'car', amount_rupees: 50000, mode: 'reduce_emi' }, papers)).result;
    expect(t).not.toHaveProperty('new_emi'); expect(t).toHaveProperty('emi_stays_the_same'); expect(e).toHaveProperty('new_emi');
  });
});
