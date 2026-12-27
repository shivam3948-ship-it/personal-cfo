// Ask offered a reminder again and again after it was ignored or turned down (saver chats, then the owner, 27 Dec; D-178).
import { describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { loadDemo } from '@core/demo';
import { runClaude, type Turn } from '@/lib/agent/claude';
import { dropRepeatOffers, offeredKinds } from '@/lib/agent/offers';
import { offersAgain } from '../evals/savers/chat';

const ds = await loadDemo();
const u = (content: string): Turn => ({ role: 'user', content }), a = (content: string): Turn => ({ role: 'assistant', content });
const OFFERS = ['क्या मैं कल का रिमाइंडर लगा दूँ?', '20 दिसंबर का reminder लगा दूँ?', 'चाहें तो मैं कल सुबह शिकायत नंबर के फ़ॉलो-अप का रिमाइंडर लगा दूँ?', 'Want a monthly reminder for the SIP date?', 'Should I set a monthly reminder for your SIP date?', 'If you like, I can set a reminder.', 'Want me to set that monthly reminder from 1 November?'];
const NOT = ['Your reminder is saved for 20 December.', 'What date should I set the reminder for?', 'रिमाइंडर से पैसा वापस नहीं आएगा।', 'किस तारीख़ का रिमाइंडर लगा दूँ?', 'आपका लक्ष्य 6 महीने का है।'];

describe('an offer is made once a chat', () => {
  it('knows an offer from a record, a detail question or a fact', () => {
    for (const x of OFFERS) expect(offeredKinds(x), x).toEqual(['reminder']);
    for (const x of NOT) expect(offeredKinds(x), x).toEqual([]);
  });
  for (const no of ['रिमाइंडर रहने दो', 'ये सब छोड़ो, मेरे पैसे वापस दिलवाओ', 'अब रिमाइंडर से क्या होगा?', 'Reminder ki baat baad mein', 'ठीक है']) it(`not again after: ${no}`, () => {
    const h = [u('fraud हो गया'), a(`1930 पर कॉल करें। ${OFFERS[0]}`), u(no)];
    for (const x of OFFERS) expect(dropRepeatOffers(`बैंक को बताइए। ${x}`, h, 'hi'), x).toBe('बैंक को बताइए।');
  });
  it('still not three replies later, and in the other language', () => {
    expect(dropRepeatOffers('Call the bank. Should I set a reminder?', [u('a'), a(OFFERS[1]), u('b'), a('ठीक है।'), u('c'), a('हाँ।'), u('ok what next')], 'en')).toBe('Call the bank.');
  });
  it('the first offer stays, and so does one the user asks for', () => {
    expect(dropRepeatOffers(`बताइए। ${OFFERS[0]}`, [u('x')], 'hi')).toBe(`बताइए। ${OFFERS[0]}`);
    for (const ask of ['Remind me about it', 'reminder laga do', 'रिमाइंडर लगा दो']) expect(dropRepeatOffers(OFFERS[0], [u('x'), a(OFFERS[0]), u(ask)], 'hi'), ask).toBe(OFFERS[0]);
  });
  it('goals and email drafts too, each counted apart', () => {
    const h = [u('x'), a('Should I set up a monthly goal for it?'), u('no')];
    expect(dropRepeatOffers('Fill it first. Should I create a savings goal? Shall I draft an email to the bank?', h, 'en')).toBe('Fill it first. Shall I draft an email to the bank?');
  });
  it('never drops the fraud helpline, and never leaves an empty answer', () => {
    const h = [u('x'), a(OFFERS[0]), u('y')], x = 'अभी 1930 पर कॉल करें, और चाहें तो रिमाइंडर लगा दूँ?';
    expect(dropRepeatOffers(x, h, 'hi')).toBe(x); expect(dropRepeatOffers(OFFERS[0], h, 'hi')).toBe('ठीक है।');
  });
  it('holds for a real answer, shown and spoken', async () => {
    const said: string[] = [], text = `बैंक को अभी बताइए। ${OFFERS[2]}`, m = { content: [{ type: 'text', text }], stop_reason: 'end_turn', model: 'x' } as unknown as Anthropic.Message;
    const r = await runClaude([u('fraud हो गया'), a(OFFERS[0]), u('ये सब छोड़ो, अब क्या करूँ?')], { ds, sid: 't', lang: 'hi', adviceMode: 'guided', addAction: (() => ({})) as never, onSentence: (x) => said.push(x) },
      { messages: { create: async () => m, streamText: async (_b, on) => { on(text); return m; } } });
    expect(r.answer).toBe('बैंक को अभी बताइए।'); expect(said).toEqual(['बैंक को अभी बताइए।']);
  });
  it('the saver chats count it their own way', () => {
    expect(offersAgain(`x। ${OFFERS[0]}`, [OFFERS[1]], 'छोड़ो')).toBe(true);
    expect(offersAgain(OFFERS[0], ['x'], 'छोड़ो')).toBe(false); expect(offersAgain(OFFERS[0], [OFFERS[1]], 'रिमाइंडर लगा दो')).toBe(false);
  });
});
