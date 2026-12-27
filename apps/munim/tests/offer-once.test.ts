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
  for (const no of ['रिमाइंडर रहने दो', 'ये सब छोड़ो, मेरे पैसे वापस दिलवाओ', 'अब रिमाइंडर से क्या होगा?', 'Reminder ki baat baad mein', 'ok, अब क्या करूँ?', 'बार बार याद दिलाने को मत पूछो', 'Why do you keep asking to set a reminder?']) it(`not again after: ${no}`, () => {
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
    const h = [u('x'), a(OFFERS[0]), u('y')];
    expect(dropRepeatOffers('अभी 1930 पर कॉल करें, और चाहें तो रिमाइंडर लगा दूँ?', h, 'hi')).toBe('अभी 1930 पर कॉल करें।'); expect(dropRepeatOffers(OFFERS[0], h, 'hi')).toBe('ठीक है।');
  });
  const had = [u('x'), a('Want a reminder? Should I set a goal? Shall I draft an email?'), u('what next?')];
  it('takes out only the offer, never the step, deadline or advice beside it (compliance review)', () => {
    for (const [x, left] of [
      ['Call your bank now to block the card, and shall I set a reminder to follow up?', 'Call your bank now to block the card.'],
      ['बैंक को तुरंत फ़ोन करके कार्ड बंद कराइए, और क्या मैं फ़ॉलो-अप का रिमाइंडर लगा दूँ?', 'बैंक को तुरंत फ़ोन करके कार्ड बंद कराइए।'],
      ['अभी १९३० पर कॉल करें, और चाहें तो रिमाइंडर लगा दूँ?', 'अभी १९३० पर कॉल करें।'],
      ['Report it on the cyber crime portal today, and want a reminder to follow up?', 'Report it on the cyber crime portal today.'],
      ['Your card bill is due on 5 January; want a reminder?', 'Your card bill is due on 5 January.'],
      ['कार्ड बिल की आख़िरी तारीख़ 5 जनवरी है, रिमाइंडर लगा दूँ?', 'कार्ड बिल की आख़िरी तारीख़ 5 जनवरी है।'],
      ['Build three months of expenses in a liquid fund first, and should I set a goal for it?', 'Build three months of expenses in a liquid fund first.'],
      ['Pay ₹50,000 first. Shall I set a reminder? It will ring a day before.', 'Pay ₹50,000 first.'],
      ['Want a reminder? For education only, not investment advice.', 'Okay. For education only, not investment advice.'],
      ['Do this:\n1. Call the bank.\n2. Want me to set a reminder?', 'Do this:\n1. Call the bank.'],
    ]) expect(dropRepeatOffers(x, had, 'en'), x).toBe(left);
  });
  it('leaves what is not an offer', () => {
    for (const x of ['If you want the money back, email the bank within 3 days.', 'अगर पैसा वापस चाहिए तो 3 दिन में बैंक को ईमेल करें, चाहें तो कॉल भी करें।', "If you want to stay safe, don't click any link in that email.", 'I can only remind you if you save it to your calendar.', 'As far as I can see, your reminder is saved for 5 January.', 'Want a reminder (for education only, not investment advice)?', 'Have you set the alert, and did the bank give you a complaint number?', 'Do you need the email from the bank, or the complaint number?'])
      expect(dropRepeatOffers(x, had, 'en'), x).toBe(x);
  });
  it('after a yes, the follow-up question stays', () => {
    for (const yes of ['yes please', 'haan', 'हाँ', 'haan laga do', 'ok set it', 'yes, set one', 'ठीक है']) for (const x of ['Should I set the reminder for tomorrow or the day after?', '5 जनवरी का रिमाइंडर लगा दूँ या 6 जनवरी का?', OFFERS[0]])
      expect(dropRepeatOffers(x, [u('x'), a(OFFERS[0]), u(yes)], 'hi'), `${yes}: ${x}`).toBe(x);
  });
  it('a no to an email or goal is a no; a request in other words is a request', () => {
    const mail = 'Shall I draft an email to the bank?', goal = 'Should I create a savings goal of ₹50,000 for the trip?', on = (t: string) => [...had.slice(0, 2), u(t)];
    for (const no of ['No email please', 'ईमेल नहीं चाहिए']) expect(dropRepeatOffers(mail, on(no), 'en'), no).toBe('Okay.');
    for (const no of ["I don't want a goal", 'goal rehne do', 'लक्ष्य नहीं बनाना']) expect(dropRepeatOffers(goal, on(no), 'en'), no).toBe('Okay.');
    for (const y of ['bank ko complaint likh do', 'write to the bank for me']) expect(dropRepeatOffers(mail, on(y), 'en'), y).toBe(mail);
    expect(dropRepeatOffers(goal, on('I want to save 50,000 for a trip'), 'en')).toBe(goal);
    expect(dropRepeatOffers('Shall I draft an email to cancel LingoPro?', had, 'en')).toBe('Shall I draft an email to cancel LingoPro?');
  });
  it('knows the other common ways of offering', () => {
    for (const x of ['Do you want a reminder for tomorrow morning to look at this again, with a clear head?', 'Want me to remind you when the bill is due?', 'Do you want a reminder so you know which day to pay?', "Let me know if you'd like a reminder.", 'Need a reminder?', 'How about a reminder?', 'Happy to set a reminder for that.', 'Want me to set an alert for the due date?', 'Reminder chahiye?', 'Reminder laga dun?', 'Reminder lagaun?', 'Reminder laga deta hoon, theek hai?', 'रिमाइंडर सेट करें?', 'रिमाइंडर लगा देता हूँ, ठीक है?', 'क्या मैं याद दिलाऊँ कि बिल कब भरना है?'])
      expect(dropRepeatOffers(x, had, 'en'), x).toBe('Okay.');
  });
  it('leaves the sentence whole when the offer can\'t be cut cleanly (second compliance review)', () => {
    for (const x of ['I can set a reminder, so call the bank within 3 days.', "I can set a reminder, so don't pay the caller.", 'Shall I set a reminder, with ₹50,000 to pay before 5 January?', "If the bank doesn't reply by Friday, shall I draft an email?", 'अगर बैंक 3 दिन में जवाब न दे, तो मैं ईमेल लिख दूँ?', 'Unless you block the card today, I can set a reminder.', 'Did you call the bank, and should I set a reminder?', 'If the surgery can wait, shall I set a reminder for 10 July 2027?', 'If not, I can draft a dispute email.', 'मैं बता देती हूँ कि उस ईमेल का लिंक मत खोलिए।', 'Main bata deta hoon ki email ka link mat kholna.', 'मैं बता देता हूँ कि बैंक को ईमेल तीन दिन के अंदर करें।', 'I can add that the email from the bank is fake.', "I'll put the 3-day deadline first: email the bank today.", "I'll make one thing clear: the goal comes after the card debt.", 'I can set a reminder only if you save it to your calendar.', 'Do you need the goal money by March?', 'क्या मैं उस ईमेल पर पिन भेज दूँ? नहीं, कभी नहीं।'])
      expect(dropRepeatOffers(x, had, 'en'), x).toBe(x);
  });
  it('cuts after a dash, a colon or "then" too, and keeps what follows the offer', () => {
    for (const [x, left] of [
      ['Call the bank right now — want me to set a reminder?', 'Call the bank right now.'], ['Call the bank right now: want me to set a reminder?', 'Call the bank right now.'],
      ['कार्ड बिल की आख़िरी तारीख़ 5 जनवरी है — रिमाइंडर लगा दूँ?', 'कार्ड बिल की आख़िरी तारीख़ 5 जनवरी है।'], ['Card ka bill 5 January tak bharna hai - reminder laga dun?', 'Card ka bill 5 January tak bharna hai.'],
      ['पहले कार्ड ब्लॉक करें फिर मैं रिमाइंडर लगा दूँ?', 'पहले कार्ड ब्लॉक करें।'], ['Block the card first but I can set a reminder too.', 'Block the card first.'],
      ["Shall I set a reminder? Say yes, and don't share your OTP.", "Say yes, and don't share your OTP."], ['Shall I set a reminder? It will remind you, but the bank must be told in 3 days.', 'It will remind you, but the bank must be told in 3 days.'],
      ['रिमाइंडर लगा दूँ? बस हाँ कहिए, और OTP किसी को मत दीजिए।', 'बस हाँ कहिए, और OTP किसी को मत दीजिए।'],
    ]) expect(dropRepeatOffers(x, had, 'en'), x).toBe(left);
  });
  it('after any yes the app would act on, a follow-up question stays', () => {
    for (const yes of ['kar do', 'bilkul', 'bana do', 'achha', 'zaroor', 'ज़रूर', 'चलेगा', 'go for it', 'sounds good', '👍', 'sure, why not', 'haan ab laga do', 'हाँ, कल नहीं परसों', 'Yes but not tomorrow, Friday', 'laga do', 'लगा दो'])
      expect(dropRepeatOffers('Should I set the reminder for 5 January?', [u('x'), a('Should I set a reminder?'), u(yes)], 'en'), yes).toBe('Should I set the reminder for 5 January?');
  });
  it('a deadline inside the offer stays the first time and goes once the chat has heard it', () => {
    const x = 'Want a reminder for the 31 March 2027 tax-free gains deadline?';
    expect(dropRepeatOffers(x, had, 'en')).toBe(x);
    expect(dropRepeatOffers(x, [u('x'), a('The limit resets after 31 March 2027. Want a reminder?'), u('what next?')], 'en')).toBe('Okay.');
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
