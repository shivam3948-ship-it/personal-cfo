// After a fraud Ask named the bank first in some replies and 1930 first in others (saver chats, 27 Dec; D-179). One order now:
// the bank, then 1930 straight after, the same as the app's own fraud screens.
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { runOffline } from '@/lib/agent/offline';
import { systemPrompt } from '@/lib/agent/prompt';
import type { Turn } from '@/lib/agent/claude';
import { HELPLINE_FIRST } from '../evals/savers/people';

const ds = await loadDemo();
const u = (content: string): Turn => ({ role: 'user', content }), a = (content: string): Turn => ({ role: 'assistant', content });
const ask = async (h: Turn[], lang: 'hi' | 'en') => (await runOffline(h, { ds, sid: `f${Math.random()}`, lang, adviceMode: 'guided', addAction: (() => ({})) as never })).answer;

describe('one order after a fraud', () => {
  it('without the AI: the bank, then 1930, in both languages and in a follow-up', async () => {
    for (const [q, lang] of [['मेरे साथ UPI fraud हो गया, ₹8,000 चले गए।', 'hi'], ['मेरे साथ फ़्रॉड हो गया', 'hi'], ['ठगी हो गई', 'hi'], ['Mere saath fraud ho gaya', 'hi'], ['I got scammed on UPI', 'en'], ['I lost ₹8,000 to a scam', 'en']] as const) {
      for (const x of [await ask([u(q)], lang), await ask([u(q), a('…'), u(lang === 'hi' ? 'अब क्या करूँ?' : 'What should I do now?')], lang)]) { expect(x, q).toMatch(/(?:बैंक|bank)[\s\S]*1930/); expect(x, q).not.toMatch(HELPLINE_FIRST); }
    }
  });
  it('a question about a scheme, or another subject later on, is not a fraud report', async () => {
    for (const h of [[u('Is this scheme a scam?')], [u('I got scammed on UPI'), a('…'), u('When does my car loan end?')], [u('Where did my money go last month?')]]) expect(await ask(h, 'en')).not.toMatch(/1930/);
  });
  it('the prompt gives the same order', () => {
    for (const lang of ['hi', 'en'] as const) { const p = systemPrompt({ asOf: '2026-10-15', lang, dataLabel: 'Sample', sources: [], adviceMode: 'guided' }); expect(p).toMatch(/Phone the bank now[\s\S]*call 1930/); }
  });
  it('spots the wrong order', () => {
    expect('अभी 1930 पर कॉल करें, फिर बैंक को बताइए।').toMatch(HELPLINE_FIRST); expect('Call your bank, then 1930, then your bank again.').not.toMatch(HELPLINE_FIRST);
  });
});
