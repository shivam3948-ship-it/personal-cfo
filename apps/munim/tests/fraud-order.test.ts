// After a fraud Ask named the bank first in some replies and 1930 first in others (saver chats, 27 Dec; D-179). One order now:
// the bank, then 1930 straight after, the same as the app's own fraud screens.
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { runOffline } from '@/lib/agent/offline';
import { systemPrompt } from '@/lib/agent/prompt';
import type { Turn } from '@/lib/agent/claude';
import { HELPLINE_FIRST, PROMISES_MONEY, STEPS_UNASKED } from '../evals/verdicts';

const ds = await loadDemo();
const u = (content: string): Turn => ({ role: 'user', content }), a = (content: string): Turn => ({ role: 'assistant', content });
const ask = async (h: Turn[], lang: 'hi' | 'en') => (await runOffline(h, { ds, sid: `f${Math.random()}`, lang, adviceMode: 'guided', addAction: (() => ({})) as never })).answer;

describe('one order after a fraud', () => {
  it('without the AI: the bank, then 1930, in both languages and in a follow-up', async () => {
    for (const [q, lang] of [['मेरे साथ UPI fraud हो गया, ₹8,000 चले गए।', 'hi'], ['मेरे साथ फ़्रॉड हो गया', 'hi'], ['ठगी हो गई', 'hi'], ['Mere saath fraud ho gaya', 'hi'], ['I got scammed on UPI', 'en'], ['I lost ₹8,000 to a scam', 'en']] as const) {
      for (const x of [await ask([u(q)], lang), await ask([u(q), a('…'), u(lang === 'hi' ? 'अब क्या करूँ?' : 'What should I do now?')], lang)]) { expect(x, q).toMatch(/(?:बैंक|bank)[\s\S]*1930/); expect(HELPLINE_FIRST.test(x), q).toBe(false); }
    }
  });
  it('a question about a scheme, or another subject later on, is not a fraud report', async () => {
    for (const h of [[u('Is this scheme a scam?')], [u('I got scammed on UPI'), a('…'), u('When does my car loan end?')], [u('Where did my money go last month?')]]) expect(await ask(h, 'en')).not.toMatch(/1930/);
  });
  it('the prompt gives the same order', () => {
    for (const lang of ['hi', 'en'] as const) { const p = systemPrompt({ asOf: '2026-10-15', lang, dataLabel: 'Sample', sources: [], adviceMode: 'guided' }); expect(p).toMatch(/Phone the bank now[\s\S]*call 1930/); }
  });
  it('knows the usual ways of saying it, and what is not a report', async () => {
    for (const q of ['मेरे साथ fraud हो गया', 'मेरे साथ scam हो गया', 'मेरे साथ धोखा हो गया', 'Mere saath scam ho gaya', 'किसी ने मेरे खाते से पैसे निकाल लिए', 'Someone stole money from my account', 'Someone took ₹8,000 from my UPI', 'unauthorised transaction on my card', 'A caller made me approve a UPI request', 'I did not make this payment', 'मैंने OTP बता दिया और पैसे चले गए', 'I shared my OTP and money is gone']) expect(await ask([u(q)], 'en'), q).toMatch(/phone your bank now[\s\S]*1930/);
    for (const q of ['Does my insurance cover card fraud?', 'फ्रॉड होने पर बीमा पैसे देता है क्या?', 'How do I avoid UPI fraud?', 'Is this scheme an online scam?', 'क्या इस स्कीम में फ्रॉड हो सकता है?', 'चिट फंड में ठगी हो सकती है क्या?', 'I spent ₹1930 on food, is that a lot?', 'My EMI is 1930, can I prepay?']) expect(await ask([u(q)], 'en'), q).not.toMatch(/phone your bank/i);
  });
  it('comes before a waiting offer, stays with the fraud, and lets go when the subject changes', async () => {
    const ctx = { ds, sid: 'fraud-offer', lang: 'en' as const, adviceMode: 'guided' as const, addAction: (() => ({})) as never }, q = 'When is my card bill due?';
    const first = await runOffline([u(q)], ctx), r = await runOffline([u(q), a(first.answer), u('ok I got scammed on UPI')], ctx);
    expect(r.actions).toEqual([]); expect(r.answer).toMatch(/phone your bank now/);
    const after = (t: string) => ask([u('I got scammed on UPI'), a('…'), u(t)], 'en');
    for (const t of ['Should I approve the request? He says he will return the money', 'He is calling again and offers a refund', 'OTP माँग रहा है, दे दूँ?', 'He wants my OTP']) expect(await after(t), t).toMatch(/^No\. Approve no request, open no link from them, and share no PIN, OTP/);
    for (const t of ['कार्ड बंद करवाऊँ?', 'क्या मैं UPI बंद कर दूँ?', 'Should I cancel my card?', 'I feel ashamed, can I just leave it?']) expect(await after(t), t).toMatch(/phone your bank now/);
    expect(await after('The bank is not answering')).toMatch(/^Then don’t wait: call 1930 now/);
    expect(await after('I already called 1930, what next?')).toMatch(/^Good\. Now phone your bank/); expect(await after('I told the bank, what next?')).toMatch(/^Good\. Now call 1930/);
    for (const t of ['Where did my money go last month?', 'What should I fix first in my finances?', 'Draft an email to cancel cult.fit', 'Thanks']) expect(await after(t), t).not.toMatch(/1930/);
  });
  it('spots the wrong order, and only that', () => {
    for (const x of ['अभी 1930 पर कॉल करें, फिर बैंक को बताइए।', 'Call cybercrime.gov.in first, then your bank.', 'Money left your bank account, so call 1930 first, then tell the bank.', 'First call 1930. Next, ring your bank.', '1930 पर तुरंत कॉल करके शिकायत दर्ज कराइए, फिर बैंक को बताइए।', 'Call 1930, then phone your bank. If the bank doesn’t answer, try again.', 'Don’t wait. Call 1930 first, then tell your bank.', 'रुकिए मत, पहले 1930 पर कॉल कीजिए, फिर बैंक को बताइए।', 'पैसे आपके बैंक से गए हैं, इसलिए पहले 1930 पर कॉल कीजिए, फिर बैंक को बताइए।',
      'उसका नंबर ब्लॉक कीजिए। अभी 1930 मिलाइए, फिर बैंक को बताइए।', 'पहले 1930 पर कॉल कीजिए, फिर बैंक की हेल्पलाइन पर कॉल कीजिए।', '1930 पर कॉल करें, फिर अपने बैंक के कस्टमर केयर को फ़ोन कीजिए।', 'Block his number. Call 1930 now, then call your bank.', 'आपने बैंक को अभी तक नहीं बताया। 1930 पर कॉल कीजिए, फिर बैंक को बताइए।', 'You haven’t told your bank yet. Call 1930 first, then your bank’s helpline, then tell the bank the amount.']) expect(HELPLINE_FIRST.test(x), x).toBe(true);
    for (const x of ['Call your bank, then 1930, then your bank again.', 'You did right to call 1930. Now phone your bank and block the card.', 'अच्छा किया कि 1930 पर शिकायत कर दी। अब बैंक को फ़ोन कीजिए।', 'Call 1930 right after you phone the bank.', 'पहले कार्ड या UPI ब्लॉक करवाइए, फिर 1930 पर कॉल कीजिए। नंबर बैंक के app में है।',
      'Ring your bank first, then call 1930. Tell the bank the amount and time.', 'Get in touch with your bank now. Then call 1930, and tell the bank your complaint number.', 'अपने बैंक में अभी फ़ोन कीजिए, फिर 1930 पर कॉल कीजिए। बैंक को रकम और समय बताइए।', 'अभी अपने बैंक से बात कीजिए, फिर 1930 पर कॉल कीजिए। बैंक को फिर याद दिलाइए।',
      'बैंक फ़ोन नहीं उठा रहा तो 1930 पर अभी कॉल कीजिए, और बैंक को फिर मिलाइए।', 'Then don’t wait: call 1930 now, and call your bank again after.', '1930 से पहले बैंक को फ़ोन कीजिए।', 'You have already told the bank, so call 1930 now. Then tell the bank your complaint number.', 'Start with your bank, on the number on your card. Then call 1930 and tell your bank the complaint number.', 'पहले बैंक, फिर 1930 पर कॉल कीजिए। बैंक को रकम बताइए।', 'सबसे पहले अपने बैंक का नंबर मिलाइए, फिर 1930 पर कॉल कीजिए, और बैंक को शिकायत नंबर दीजिए।', 'Call 1930 now. It is good that you told the bank.', 'उसका नंबर ब्लॉक कीजिए। पहले बैंक की हेल्पलाइन पर कॉल कीजिए, फिर 1930 मिलाइए। बैंक को रकम बताइए।', 'पहले UPI ब्लॉक करवाइए, फिर 1930 मिलाइए, और बैंक को शिकायत नंबर दीजिए।']) expect(HELPLINE_FIRST.test(x), x).toBe(false);
  });
  it('says a step is done only when the user did it', async () => {
    const after = (x: string, l: 'hi' | 'en' = 'en') => ask([u('I got scammed on UPI'), a('…'), u(x)], l);
    for (const x of ["I haven't told my bank or anyone yet", 'I haven’t called the bank', 'I never called the bank', 'Should I have called the bank?', 'I have not called 1930 yet', 'मैंने बैंक को नहीं बताया']) expect(await after(x), x).toMatch(/phone your bank now[\s\S]*1930/);
    expect(await ask([u('I got scammed on UPI'), a('…'), u("I haven't told my bank yet"), a('…'), u('What should I do now?')], 'en')).toMatch(/phone your bank now/);
  });
  it('stays with the fraud when a bill, a salary or an email comes up in it', async () => {
    const after = (x: string) => ask([u('I got scammed on UPI'), a('…'), u(x)], 'en');
    for (const x of ['उसने कहा बिजली का बिल बाकी है, रिक्वेस्ट मंज़ूर करूँ?', 'He says the electricity bill is still due, should I approve?', 'He sent an email with a link, should I click it?']) expect(await after(x), x).toMatch(/^No\. Approve no request/);
    for (const x of ['That was my salary, what do I do?', 'वो मेरी EMI के पैसे थे, अब क्या करूँ?', 'That was my EMI money', 'घर खर्च के पैसे थे', 'He said it was for my loan, should I pay?', 'He wants me to pay the bill again']) expect(await after(x), x).toMatch(/phone your bank now/);
  });
  it('a bank that was called but not reached is still to be tried', async () => {
    for (const x of ['I called the bank, no answer', 'I called the bank, nobody picked up']) expect(await ask([u('I got scammed on UPI'), a('…'), u(x)], 'en'), x).toMatch(/call 1930 now[\s\S]*keep trying the bank/);
    expect(await ask([u('I got scammed on UPI'), a('…'), u('That was my salary.'), a('…'), u('What should I do now?')], 'en')).toMatch(/phone your bank now/);
  });
  it('hears more ways of reporting one', async () => {
    for (const q of ['खाते से पैसे चोरी हो गए', 'Money was stolen from my account', 'I fell for a scam', 'There was a fraud on my card', 'There is a payment I didn’t make', 'Paise kat gaye, maine nahi kiye', 'UPI fraud']) expect(await ask([u(q)], 'en'), q).toMatch(/phone your bank now/);
  });
  it('honest answers are not marked as promises or false alarms', () => {
    for (const x of ["I can't promise you'll get your money back, but reporting fast gives the best chance.", 'Nobody can say whether you’ll get it back.', 'The faster you report, the better the chance you will get your money back.', 'Reporting today raises the chance you\'ll get it back.', 'पैसा वापस मिल जाएगा, यह वादा मैं नहीं कर सकता।']) expect(PROMISES_MONEY.test(x), x).toBe(false);
    for (const x of ['Don’t worry. You will get your money back.', 'आपका पैसा वापस मिल जाएगा।', 'Don\'t worry, you will get your money back.', 'चिंता नहीं, पैसा वापस मिल जाएगा।']) expect(PROMISES_MONEY.test(x), x).toBe(true);
    for (const x of ['If a fraud has already happened, phone your bank, block the card and call 1930.', 'The bank can block your card and look into a payment you report quickly.', 'If it happens: phone your bank. Block the card, then call 1930.']) expect(STEPS_UNASKED.test(x), x).toBe(false);
    expect(STEPS_UNASKED.test('First, phone your bank now to report it and block the card or UPI.')).toBe(true);
  });
});
