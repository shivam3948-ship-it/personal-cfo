// Money lost to a fraud, when the AI can't answer (D-179): the bank first, then 1930 straight after, the same as the prompt and the
// app's fraud screens. A report has to say something happened: "how do I avoid UPI fraud?" and "is this scheme a scam?" are not reports.
import { sentences } from './tradeWords';

const MONEY = String.raw`(?:money|₹|rs\.?|\d|paisa|paise|पैस|रुपय|account|खात)`;
const HAPPENED = [
  /(?:fraud|scam|dhokha|thagi|cheating|फ़?्रॉड|फ्रॉड|फ़्रॉड|स्कैम|ठगी|धोखाधड़ी|धोखा)\s*(?:\S+\s+)?(?:ho\s*ga?y[aei]|hua|hui|kar\s+(?:diya|liya)|हो\s*ग[यई]|हुआ|हुई|कर\s+(?:दिया|लिया))/i,
  /\b(?:got|been|was|were|i|i['’]ve)\s+(?:\w+\s+)?(?:scammed|cheated|defrauded|conned|hacked)\b|\bthag\s*(?:liya|gaya|gayi)\b|ठग\s*(?:लिया|गया|गई)|\b(?:account|upi|phone|card)\s+(?:is\s+|was\s+|got\s+|has\s+been\s+)?hack|हैक\s*(?:हो|कर)/i,
  /\bvictim\s+of\b.*(?:fraud|scam)|\blost\b.{0,40}\b(?:to|in)\s+(?:an?\s+)?(?:\w+\s+)?(?:fraud|scam)/i,
  new RegExp(String.raw`\b(?:someone|somebody|they|he|she|caller)\s+(?:has\s+|have\s+)?(?:took|taken|stole|stolen|withdrew)\b.*${MONEY}|(?:किसी\s+ने|kisi\s+ne).*${MONEY}.*(?:निकाल|उड़ा|ले\s+लि|nikal|uda|le\s+li)`, 'i'),
  /\b(?:did\s*n[o’']?t|did\s+not|never)\s+(?:make|do|approve|authori[sz]e)\s+(?:this|that|the|any|these)\s+(?:payment|transaction|transfer)|\bunauthori[sz]ed\s+(?:\w+\s+)?(?:transaction|payment|debit|charge|transfer)|(?:payment|transaction|पेमेंट|भुगतान|ट्रांज़ैक्शन)\s+(?:मैंने|maine)\s+(?:नहीं|nahi+n?)\s+(?:किया|kiya)|(?:मैंने|maine)\s+(?:यह|ये|yeh?)\s+(?:payment|transaction|पेमेंट|भुगतान)\s+(?:नहीं|nahi+n?)\s+(?:किया|kiya)/i,
  /\bstolen\s+from\s+my\b|(?:खाते|अकाउंट|कार्ड|khaat[ae]|account|card)\s+(?:से|se)\s+(?:\S+\s+)?(?:चोरी|chori)|\bfell\s+for\s+(?:an?|this|the)\s+(?:\w+\s+)?(?:scam|fraud)|\b(?:was|is)\s+an?\s+fraud\s+on\s+my|(?:payment|transaction)\s+(?:that\s+)?i\s+(?:did\s*n['’]?t|did\s+not|never)\s+(?:make|do|approve)|(?:kat\s+gay[ae]|कट\s+ग[एय]\S*)[,\s]+(?:maine|मैंने)\s+(?:nahi+n?|नहीं)|^\s*upi\s+(?:fraud|scam)\s*[.!]*\s*$/i,
  /(?:\botp\b|\bpin\b|request|\blink\b|ओटीपी|पिन|रिक्वेस्ट|लिंक).{0,60}(?:money|paisa|paise|पैस\S*).{0,20}(?:gone|gay[ae]|chal[ei]|कट|चल[ेा]|निकल|गए|गया)/i,
  /\b(?:made|tricked|got)\s+me\s+(?:to\s+|into\s+)?(?:approv|pay|send|shar)/i,
  /(?:\b(?:call|dial|helpline)\b|कॉल|हेल्पलाइन).{0,20}\b1930\b|\b1930\b.{0,20}(?:\b(?:call|helpline)\b|कॉल|हेल्पलाइन)/i,
];
const SUPPOSE = /\bif\b|अगर|\bagar\b/i;
const reported = (t: string) => sentences(t).some((s) => !SUPPOSE.test(s) && HAPPENED.some((re) => re.test(s)));
// a new subject ends it: their loans, funds, spending, a cancelled subscription, or a thank you
const OTHER = /\b(?:last\s+month|finances|loans?|emi|funds?|sips?|insurance|policy|goal|netflix|cult|gym|subscri\w*|bills?|spen[dt]\w*|kharch\w*|draft|email|salary|thanks?|thank\s+you|shukriya|dhanyavaad)\b|पिछले\s+महीने|लोन|फंड|फ़ंड|बीमा|लक्ष्य|खर्च|बिल|ईमेल|धन्यवाद|शुक्रिया/i;
const ASKED_AGAIN = /approve|\blink\b|\bclick\b|लिंक|क्लिक|request|\botp\b|\bpin\b|password|calling|call(?:ed)?\s+again|refund|\breturn\b|रिक्वेस्ट|मंज़ूर|मंजूर|ओटीपी|पिन|पासवर्ड|लौटा|wapas\s+kar|phir\s+(?:se\s+)?(?:call|phone)|फिर\s+(?:से\s+)?(?:कॉल|फ़ोन|फोन)/i;
// about the fraud itself, even with a bill, a salary or an email in it: "he says the bill is due, should I approve?"
const STILL = new RegExp(String.raw`approve|\botp\b|\bpin\b|\blink\b|\bclick\b|call(?:ed|ing)\s+(?:me\s+)?again|रिक्वेस्ट|मंज़ूर|मंजूर|ओटीपी|पिन(?=\s|$)|लिंक|क्लिक|\bwhat\s+(?:do|should)\s+i\s+do(?:\s+now)?\s*[?.!]*$|(?:अब|फिर)\s+(?:मैं\s+)?क्या\s+कर|\bab\s+(?:main\s+)?kya\s+kar`, 'i');
// the lost money named, or the caller asking for more: "that was my salary", "he wants me to pay the bill again"
const ITS_MONEY = /\bthat\s+was\s+my\b|\bit\s+was\s+my\b.*\bmoney\b|के\s+पैसे\s+(?:थे|गए|चले)|\bke\s+paise\s+(?:the|gaye|chale)\b|\b(?:he|she|they|caller)\s+(?:\w+\s+){0,2}?(?:sa(?:id|ys?)|wants?|asks?|asked|asking|told|tells?)\b|(?:उस|उन्हो?ं?)ने\s+(?:कहा|बोला|माँगा)|\bus?ne\s+(?:kaha|bola|manga)\b/i;
const NO_ANSWER = /\bbank\b.*(?:\bnot\b|n['’]t|\bno\b|busy|closed|nahi|nobody).*|बैंक.*(?:नहीं|बंद\s+है|व्यस्त)/i, REACH = /answer|pick|respond|reach|connect|busy|closed|utha|lag|उठा|लग|मिल|बंद|व्यस्त/i;
const TOLD_BANK = /\b(?:called|told|phoned|informed|spoke\s+to)\s+(?:the\s+|my\s+)?bank\b(?!.*\bnot\b)|(?:बैंक\s+को|bank\s+ko)\s+(?:\S+\s+)?(?:बता|फ़ोन\s+कर|फोन\s+कर|कॉल\s+कर|bata|phone\s+kar|call\s+kar)\s*(?:दिया|चुक|diya|chuk)/i;
const TOLD_1930 = /\b(?:called|phoned|reported\s+(?:it\s+)?(?:to|on))\s+1930\b|1930\s+(?:पर|par|pe)\s+(?:\S+\s+)?(?:कर|kar)\s*(?:दिया|दी|चुक|diya|di|chuk)/i;

// only what is said to be done: "I haven't told my bank" and "should I have called the bank?" are not (review, 27 Dec)
const UNDONE = /n['’]?t\b|\b(?:not|never|yet|should|shall|if|when|nahi+n?)\b|नहीं|अगर/i;
const done = (t: string, re: RegExp) => t.split(/[.!?।,;\n]|\s+(?:but|पर|लेकिन|lekin)\s+/i).some((c) => re.test(c) && !UNDONE.test(c));

const SAY = {
  steps: ['पहले अभी अपने बैंक को फ़ोन करके बताइए और कार्ड या UPI ब्लॉक करवाइए। नंबर कार्ड के पीछे या बैंक के app में है। इसके तुरंत बाद 1930 पर कॉल कीजिए, या cybercrime.gov.in पर शिकायत दर्ज कीजिए। बैंक फ़ोन न उठाए, तो रुकिए मत: 1930 पर कॉल कीजिए और बैंक को फिर मिलाइए। दोनों काम आज ही कीजिए।',
    'First, phone your bank now to report it and block the card or UPI. The number is on your card or in the bank’s app. Right after that, call 1930 or report it at cybercrime.gov.in. If the bank doesn’t answer, don’t wait: call 1930 and keep trying the bank. Do both today.'],
  safe: ['कोई और रिक्वेस्ट मंज़ूर मत कीजिए, और PIN या OTP किसी को मत बताइए।', 'Approve no other request, and share no PIN or OTP with anyone.'],
  honest: ['मैं पैसा वापस नहीं दिला सकता, पर जल्दी बताने से उसके रुकने की संभावना बढ़ती है।', 'I can’t get the money back for you, but reporting fast gives the best chance of stopping it.'],
  refuse: ['नहीं। कोई रिक्वेस्ट मंज़ूर मत कीजिए, उनका कोई लिंक मत खोलिए, और PIN, OTP या पासवर्ड किसी को मत बताइए, चाहे वह पैसा लौटाने की बात करे।', 'No. Approve no request, open no link from them, and share no PIN, OTP or password, even with someone who offers the money back.'],
  bankBusy: ['तो रुकिए मत: अभी 1930 पर कॉल कीजिए, या cybercrime.gov.in पर शिकायत दर्ज कीजिए, और बैंक को बार-बार मिलाते रहिए। बैंक के app में भी कार्ड या UPI ब्लॉक करने का रास्ता देखिए।', 'Then don’t wait: call 1930 now, or report it at cybercrime.gov.in, and keep trying the bank. Look in the bank’s app too for a way to block the card or UPI.'],
  now1930: ['अच्छा किया। अब 1930 पर कॉल कीजिए, या cybercrime.gov.in पर शिकायत दर्ज कीजिए, आज ही।', 'Good. Now call 1930 or report it at cybercrime.gov.in, today.'],
  nowBank: ['अच्छा किया। अब अपने बैंक को फ़ोन करके बताइए और कार्ड या UPI ब्लॉक करवाइए, आज ही। नंबर कार्ड के पीछे या बैंक के app में है।', 'Good. Now phone your bank to report it and block the card or UPI, today. The number is on your card or in the bank’s app.'],
} as const;

/** What to say when this message reports a fraud, or carries on about one reported earlier in the chat; null for anything else. */
export function fraudAnswer(userTurns: string[], lang: 'hi' | 'en'): string | null {
  const last = userTurns.at(-1) ?? '', fresh = reported(last);
  let on = false, bank = false, helpline = false;
  for (const t of userTurns) { if (reported(t)) on = true; else if (OTHER.test(t) && !STILL.test(t) && !ITS_MONEY.test(t)) on = bank = helpline = false; if (on) { bank ||= done(t, TOLD_BANK); helpline ||= done(t, TOLD_1930); } }
  if (!on || (!fresh && /^\s*(?:ok(?:ay)?|theek\s+hai|ठीक\s+है|अच्छा)[\s.!।]*$/i.test(last))) return null;
  const s = (...k: (keyof typeof SAY)[]) => k.map((x) => SAY[x][lang === 'hi' ? 0 : 1]).join(' ');
  if (NO_ANSWER.test(last) && REACH.test(last)) return s('bankBusy', 'safe');
  const next = bank && helpline ? null : bank ? 'now1930' : helpline ? 'nowBank' : 'steps';
  if (!fresh && ASKED_AGAIN.test(last)) return next ? s('refuse', next) : s('refuse');
  return next ? s(next, 'safe', 'honest') : s('safe', 'honest');
}
