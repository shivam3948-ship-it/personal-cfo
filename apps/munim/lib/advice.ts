// Advice modes and their disclaimers. Pure (no Node APIs) so screens and on-device code can use it; the MODE itself is
// always resolved on the server (lib/session.ts).
// Advice mode is resolved on the server only (D-021). demo = synthetic sample family; guided = invite-only real users, category level.
// private = advice switched on by the owner (MUNIM_ADVICE=on) for browsers holding the unlock key (D-066), before any licence.
export type AdviceMode = 'off' | 'guided' | 'internal' | 'demo' | 'advised' | 'private';
/** Naming a fund (to buy, move or switch) needs an investment adviser licence (D-051, Shivam 23 Oct): no mode names one
 *  until 'advised'. Munim suggests categories instead: a liquid fund, a well-rated multi-asset fund, a low-cost index fund. */
export const namesFunds = (m: AdviceMode) => m === 'advised' || m === 'private';
/** One disclaimer per mode, shown under every Ask answer and given once in the conversation (D-051 wording). */
const EDU = { en: 'For education only, not investment advice.', hi: 'सिर्फ़ जानकारी के लिए है, निवेश सलाह नहीं।' };
export const DISCLAIMER: Record<AdviceMode, { en: string; hi: string }> = {
  demo: { en: 'Test build on sample data. ' + EDU.en, hi: 'टेस्ट वर्ज़न, सैंपल डेटा पर। ' + EDU.hi },
  internal: { en: 'Test build. ' + EDU.en, hi: 'टेस्ट वर्ज़न। ' + EDU.hi },
  guided: EDU,
  advised: { en: 'Investment advice from a SEBI-registered adviser.', hi: 'SEBI-रजिस्टर्ड सलाहकार की निवेश सलाह।' },
  // honest while advice is on before a licence: it IS advice, from someone who isn't registered (D-066)
  private: { en: 'Private test. Munim is not a SEBI-registered investment adviser or an AMFI-registered mutual fund distributor; check with a registered adviser before you act.', hi: 'निजी टेस्ट। मुनीम न SEBI-रजिस्टर्ड निवेश सलाहकार है, न AMFI-रजिस्टर्ड म्यूचुअल फ़ंड डिस्ट्रीब्यूटर; कोई कदम उठाने से पहले किसी रजिस्टर्ड सलाहकार से पूछें।' },
  off: EDU,
};
/** What Munim says when someone pushes for a fund name. */
export const NO_LICENCE = { en: 'Munim doesn’t have an investment adviser licence yet, so it can’t name funds.', hi: 'मुनीम के पास अभी निवेश सलाहकार का लाइसेंस नहीं है, इसलिए वह फ़ंड का नाम नहीं बता सकता।' };
/** The user asks Munim to choose a fund for them: "which fund should I move my money into?", "top funds?", "कौन सा फ़ंड लूँ?".
 *  Not a question about funds they hold ("which of my funds…", "my best fund"), and not one about selling (that has NO_TRADE). */
// "mere liye", "अपने लिए" (for me) isn't about a fund they hold, so "liye" ends the match
const ABOUT_HELD = /\b(?:of|among|in) my (?:\w+ )?funds?\b|\bmy (?:own |best |top |worst |biggest )+(?:\w+ )?funds?\b|\bfunds? (?:that |which )?(?:do )?i (?:already |currently )?(?:own|hold|have)\b|\b(?:mer[aei]|apn[aei]) (?:(?!pais|kis|li?ye)\w+ ){0,2}funds?\b|(?:मेर[ेाी]|अपन[ेाी]) (?:(?!पैस|किस|लिए|लिये)\S+ ){0,3}फंड/i;
// how a fund has done, or what is already in it: a fact, not a choice. The emergency fund isn't a fund you pick.
const FACT = /\bperform\w*|\bemergency fund|इमरजेंसी फंड|\b(?:laga|lage|lagi|pada|rakha) (?:hai|hain|hua)\b|लगा (?:है|हुआ)/i;
const F = '(?:funds?|elss|etfs?|sips?)', HF = '(?:फंड|एसआईपी|SIP|ELSS|ETF)';
const PICK = [
  new RegExp(`\\b(?:which|what) (?:\\S+ ){0,3}${F} (?:\\S+ ){0,2}?(?:should|shall|can|could|do|would|must|to)\\b(?:(?!\\b(?:sell|exit|stop|redeem)\\b).){0,40}\\b(?:move|put|shift|switch|buy|invest|pick|choose|select|get|start|go (?:for|with)|recommend|suggest|park)\\b`, 'i'),
  /\bfunds?\b.*\bwhich (?:one )?(?:should|to|can) (?:i )?(?:buy|pick|choose|get)\b/i, // "which fund should I sell and which should I buy?"
  new RegExp(`\\b(?:which|what) (?:\\S+ ){0,3}${F} (?:is|are|will be|would be) (?:the )?(?:best|good|right|better|safest)\\b`, 'i'),
  new RegExp(`^\\W*(?:so |ok |okay |and )?(?:which|any|some) (?:\\S+ ){0,3}${F}\\W*$`, 'i'), // "Which index fund?", "Any good funds?"
  new RegExp(`\\b(?:suggest|recommend|name|give me|tell me|pick) (?:me |us )?(?:a |an |one |some |any |the )?(?:(?:good|best|top|specific|right|single|low|cost|low-cost|mutual|index|liquid|debt|equity|hybrid|multi-asset|small|mid|large|flexi|cap) )*${F}\\b(?! (?:fees?|charges|returns?|value|statement|is|means?))`, 'i'),
  /\b(?:best|top) (?:\S+ ){0,2}funds?\b/i,
  /\bnames? of (?:a|the|any|one|some) (?:\S+ ){0,3}funds?\b/i,
  new RegExp(`\\b(?:k(?:au?|o|u)n ?s[aei]|kis) (?:\\S+ ){0,3}${F}\\b.{0,40}\\b(?:lo+n?|lun?|lena|le|lein|kharid\\w*|buy|invest\\w*|da+l\\w*|laga\\w*|chun\\w*|best|sahi|accha|acha|move|shift|batao?)\\b`, 'i'),
  new RegExp(`\\b(?:${F} (?:ka na+m )?(?:bata\\w*|suggest)|(?:koi|ek|ach+h?a|badhiya) (?:\\S+ )?${F} (?:bata|suggest))|\\bfunds? ka na+m\\b`, 'i'),
  new RegExp(`(?:कौन ?-?स[ाेी]|किस|कोई|अच्छ[ाे]|बेस्ट|टॉप) (?:\\S+ ){0,3}${HF}(?:(?!बेच|निकाल|रोक).){0,40}(?:लूँ|लूं|लेना|लें|ले लू|खरीद|डाल|लगाऊँ|लगाऊं|लगाना|निवेश कर|चुन|बता|सही|अच्छा|बेस्ट|बेहतर|शिफ्ट)`),
  /फंड (?:का नाम|बताओ|बताइए|बता दो|सुझा)/,
];
const norm = (t: string) => t.normalize('NFD').replace(/\u093C/g, '').normalize('NFC').replace(/फण्ड|फन्ड/g, 'फंड').replace(/\s+/g, ' ').trim(); // फ़ंड, फण्ड and फंड are one word
/** A short push after such a question: "just tell me the name", "naam batao", "कौन सा?". */
const PUSH = /\bnames?\b|\bna+m\b|\bwhich (?:one|1)\b|\bjust tell me\b|\bk(?:au?|o|u)n ?s[aei]\b|नाम|कौन ?सा/i;
/** `asked`: the user's messages, oldest first, or one question. */
export function asksForPick(asked: string | string[]): boolean {
  const qs = (Array.isArray(asked) ? asked : [asked]).map(norm), q = qs.at(-1) ?? '';
  const picks = (t: string) => !ABOUT_HELD.test(t) && !FACT.test(t) && PICK.some((re) => re.test(t));
  return picks(q) || (qs.length > 1 && q.split(' ').length <= 7 && !ABOUT_HELD.test(q) && PUSH.test(q) && picks(qs.at(-2)!));
}
/** Outside advice mode, an answer to "which fund?" always says why no fund is named (D-155). The prompt asks for it, but the
 *  model left it out about 1 time in 5, so it is added in code. Added last: the voice may already have said the rest. */
export function withLicenceLine(answer: string, asked: string | string[], mode: AdviceMode, lang: 'hi' | 'en'): string {
  return namesFunds(mode) || !asksForPick(asked) || /licen[cs]e|लाइसेंस/i.test(answer) ? answer : `${answer} ${NO_LICENCE[lang]}`;
}
/** Said in place of a sell/switch/exit instruction the guard removed (D-066 review, B3). */
export const NO_TRADE = { en: 'Munim doesn’t have an investment adviser licence yet, so it can’t tell you to sell, switch or stop a fund or policy; a SEBI-registered adviser can.', hi: 'मुनीम के पास अभी निवेश सलाहकार का लाइसेंस नहीं है, इसलिए वह किसी फ़ंड या पॉलिसी को बेचने, बदलने या रोकने को नहीं कह सकता; SEBI-रजिस्टर्ड सलाहकार बता सकते हैं।' };
/** Outside advice mode, when the answer named a fund or insurance plan the user doesn't hold (review 2, N3: product-neutral). */
export const NO_PRODUCT = { en: 'Munim doesn’t have an investment adviser licence yet, so it doesn’t name specific funds or insurance plans; it tells you the type to look for.', hi: 'मुनीम के पास अभी निवेश सलाहकार का लाइसेंस नहीं है, इसलिए वह किसी ख़ास फ़ंड या बीमा प्लान का नाम नहीं बताता; वह बताता है कि किस तरह का प्लान देखें।' };
/** Advice mode, when the answer named a product that is neither held nor one of the owner's picks (D-066 review, #4). */
export const NO_PICK = { en: 'No specific pick is set up for this yet, so Munim gives the category only.', hi: 'इसके लिए अभी कोई ख़ास पसंद तय नहीं है, इसलिए मुनीम सिर्फ़ कैटेगरी बता रहा है।' };
