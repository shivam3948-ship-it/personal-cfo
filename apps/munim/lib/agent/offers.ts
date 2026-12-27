// Offers are made once a chat (D-178). The saver chats, and then the owner, found Ask offering a reminder again and again after it
// was ignored or turned down. The prompt says not to; this makes sure, for reminders, savings goals and email drafts, with and
// without the AI. An offer comes back only when the user asks for one themselves.
import { sentences } from './tradeWords';
import { AGREES, REFUSES, SET_IT, YES_IDIOM } from './consent';

// A reminder turned down, clause by clause: "Leave the reminder. When does my loan end?" keeps only the question (D-178; it
// used to save one, because any "reminder" read as a request). "Don't forget to remind me" is still a request.
const NO_REMINDER = /\b(?:leave|skip|drop|cancel|stop|remove|forget(?!\s+to\b)|no|not|without|never\s*mind|don[’']?t(?!\s+(?:forget|let|miss)\b)|rehne\s+do|chh?odo)\b(?:\s+[\w’']+){0,4}?\s+remind\w*|\bremind\w*\b(?:\s+[\w’']+){0,4}?\s+(?:nahi+n?|mat|rehne|chh?od\w*|baad\s+mein|later|not\s+now)\b|(?:रहने\s*दो|छोड़[ोि]\S*)\s+रिमाइंडर|रिमाइंडर(?:\s+\S+){0,3}?\s+(?:मत|नहीं|रहने|छोड़\S*|बाद\s*में)|याद\s+(?:मत|न|ना)\s+दिला|\byaad\s+(?:mat|na)\s+dila/i;
export function withoutDeclined(text: string): { rest: string; declined: boolean } {
  const parts = text.split(/(?<=[.,;!?])\s+|(?<=[।\n])\s*|\s+(?=(?:but|just|instead|lekin|par|लेकिन|पर)\s)/i), rest = parts.filter((p) => !NO_REMINDER.test(p));
  return rest.length < parts.length ? { rest: rest.join(' ').trim(), declined: true } : { rest: text, declined: false }; // otherwise word for word
}

type Kind = 'reminder' | 'goal' | 'email';
const kindOf = (thing: string): Kind => (/remind|alert|रिमाइंडर|अलर्ट|याद|yaad/i.test(thing) ? 'reminder' : /goal|गोल|लक्ष्य/i.test(thing) ? 'goal' : 'email');

// An offer is matched whole, from its first word to its last, with the reminder, goal or email as what Munim would make. Anything
// else that mentions one ("I can add that the email is fake") is not an offer (compliance reviews, 27 Dec).
const LEAD = String.raw`^(?:(?:and|so|then|but|also|और|aur|फिर|phir|लेकिन|lekin|तो|if\s+you(?:['’]d)?\s+(?:like|want)|चाहें\s+तो|चाहो\s+तो|chahen\s+to)[,\s]+)*`;
const I_DO = String.raw`(?:(?:shall|should|can|may|could)\s+i|(?:(?:do|would)\s+you\s+)?(?:want|like)\s+me\s+to|i\s+(?:can|could)|(?:i(?:['’]d|\s+would)\s+be\s+)?happy\s+to)\s+(?:also\s+)?`;
const ADJ = String.raw`(?:(?!(?:the|that|this|from|to|of|for|about|in|on|with)\s)[\w’'-]+\s+)`;
const THING = String.raw`(reminders?|alerts?|goal|e-?mail(?!\s+from\b)|draft)\b(?!\s+(?:money|amount|is|was)\b)`;
const EN = [
  String.raw`${LEAD}${I_DO}(?:set|add|create|make|draft|write|start)\s+(?:up\s+)?(?:you\s+)?(?:(?:an?|the|that|this|another|one)\s+)?${ADJ}{0,3}?${THING}(.*)$`,
  String.raw`${LEAD}${I_DO}(remind)\s+you\b(.*)$`,
  String.raw`${LEAD}(?:(?:do|would)\s+you\s+)?(?:want|need|like|how\s+about)\s+(?:to\s+(?:set|create|start)\s+)?(?:an?|another|that)\s+${ADJ}{0,3}?${THING}(.*\?)$`,
  String.raw`${LEAD}let\s+me\s+know\s+if\s+you(?:['’]d|\s+would)?\s+(?:like|want)\s+an?\s+${ADJ}{0,3}?${THING}(.*)$`,
].map((x) => new RegExp(x, 'i'));
const SELF = String.raw`(?:(?:क्या|kya)\s+)?(?:(?:मैं|main|mai)\s+)?((?:(?!(?:मैं|main|mai)\s)\S+\s+){0,9}?)`, END = String.raw`\s*[?।.!]*$`;
const DOON = String.raw`(?:(?:लगा|कर|बना|लिख|laga|kar|bana|likh)\s*(?:दूँ|दूं|doo?n|dun?|(?:देता|देती)\s+हू[ँं]|det[ai]\s+h(?:oo|u)n)|(?:लगाऊ|बनाऊ|करू|लिखू)[ँं]|(?:laga|bana|kar|likh)u+n|(?:करें|चाहिए|chahiye)(?=\s*\?))`;
const HI = [
  new RegExp(String.raw`${LEAD}${SELF}(रिमाइंडर|अलर्ट|reminder|alert|लक्ष्य|गोल|goal|ईमेल|e-?mail|ड्राफ़्ट|ड्राफ़्ट|ड्राफ्ट|draft)\s+(?:(?:का|भी|सेट|तैयार|ड्राफ़्ट|ड्राफ़्ट|ड्राफ्ट|draft|set|bhi|ka)\s+){0,3}${DOON}${END}`, 'i'),
  new RegExp(String.raw`${LEAD}${SELF}(याद|yaad)\s*(?:दिला|dila)\s*(?:दूँ|दूं|ऊँ|ऊं|doo?n|dun?|u+n)((?:\s+(?:कि|ki)\s.*)?)${END}`, 'i'),
];
// words that carry a condition, a warning, a choice or a step: with one of these beside it, an offer is left alone
const CARRIES = /\b(?:not|never|only|unless|if|but|or|must|call|block|report|share|mat|na|nahi+n?|agar|ya|kis|hai|hain|otp|pin|link|sebi|advice|cyber\w*|kijiye|dijiye|kare?in?|karen)\b|n['’]t\b|1930|१९३०|(?:^|\s)(?:मत|नहीं|न|या|अगर|सिर्फ़|केवल|किस|कौन|कितने|है|हैं)(?=[\s?।,.]|$)|कीजिए|दीजिए|ाइए|करें|लिंक|ओटीपी|साइबर|सलाह/i;
const DEADLINE = /\d.*(?:\b(?:bills?|premium|renewal|emi|payment)\b|बिल|प्रीमियम|किस्त|रिन्यूअल|ईएमआई)|(?:\b(?:bills?|premium|renewal|emi|payment)\b|बिल|प्रीमियम|किस्त|रिन्यूअल|ईएमआई).*\d|\d.*(?:\bdue\b|deadline|\bwithin\b|तक|अंदर)|(?:\bdue\b|deadline|last\s+date|\bwithin\b|\bby\b|\bbefore\b|आख़िरी).*\d/i;
const TIME = /[₹\d][\d,.]*(?:\s+[\p{L}\p{M}]+)?|(?<!\p{L})(?:one|two|three|four|five|six|seven|ten|एक|दो|तीन|चार|पाँच|सात|दस|do|teen|char)\s+(?:days?|hours?|weeks?|months?|दिन|घंटे|हफ़्ते|महीने|din|ghante)(?!\p{L})|(?<!\p{L})(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|आज|कल|परसों|aaj|kal)(?![\p{L}\p{M}])/giu;
const TASK = /\bremind(?:ers?)?(?:\s+you)?\b.*\b(?:to|that)\s|(?:ने|ना|नी)\s+(?:का|के|है|हैं)|\S+ne\s+k[ae]\b|\s(?:कि|ki)\s/i;
// "a reminder for tomorrow to look at this": the day is the reminder's own, not a limit on the job
const EN_WHEN = /^.*?\bremind(?:ers?)?(?:\s+you)?\b.*?\b(?=(?:to|that)\s)/i;
const safe = (t = '') => t.trim().split(/\s+/).length <= 14 && !CARRIES.test(t);
// Hindi puts what the reminder is for in front of it, tied on with का or के लिए. Words that aren't tied on, or give an order
// ("पहले बैंक जाओ रिमाइंडर…"), are something else, so the sentence stays.
const TIED = /(?:(?:^|\s)(?:इस|उस|इन|उन|is|us)?(?:का|की|के|ka|ki|ke|के\s+लिए|ke\s+liye)(?:\s+[^\s,]+){0,2}|(?:^|\s)एक|ek|और\s+एक|monthly|मासिक|यह|ये|yeh?|वही|भी|bhi|हर\s+महीने|जब.*तब|jab.*tab)\s*$/i;
const ORDER = /[\u0915-\u0939\u093C]\u094B(?=\s|$)|(?:ओ|एँ|एं|इए|िए|िये)(?=\s|$)|\b(?:karo|jao|batao|bolo|badlo|bharo|roko|karke|do)\b/i;
const tied = (mid = '') => !mid.trim() || (TIED.test(mid) && !ORDER.test(mid.replace(/(?:को|जो|तो|दो|लिए)(?=\s|$)/g, '')));
function offerIn(part: string): Kind | null {
  for (const re of EN) { const m = re.exec(part); if (m) return safe(m[2]) ? kindOf(m[1]) : null; }
  for (const re of HI) { const m = re.exec(part); if (m) return tied(m[1]) && safe(m[1]) && safe(m[3]?.replace(/है/g, '')) ? kindOf(m[2]) : null; }
  return null;
}
type Part = { text: string; from: number };
function partsOf(s: string): Part[] {
  const cuts = [...s.matchAll(/[,;:]\s+|\s+[—–-]+\s+|\s*—\s*|\s+(?=(?:and|then|but|और|aur|फिर|phir|लेकिन|lekin)\s)/gi)].map((m) => m.index + m[0].length);
  return [0, ...cuts].map((from, i, all) => ({ text: s.slice(from, all[i + 1] ?? s.length), from }));
}
const JUST_LEAD = new RegExp(String.raw`${LEAD}$`, 'i'), TAIL = /^(?:so\s+(?:that\s+)?you\b|with\s+a\b|just\s+in\s+case\b|ताकि\s|taaki\s|ठीक\s+है|theek\s+hai|okay)/i;
/** The offer that ends this sentence and what stands before it; null when there is none, or it can't be cut out cleanly. */
function findOffer(sentence: string): { kind: Kind; offer: string; lead: Part[] } | null {
  const s = sentence.trim(), ps = partsOf(s);
  for (let i = 0; i < ps.length; i++) {
    const tail = ps.slice(i + 1).map((p) => p.text).join(' ');
    if (tail && !(TAIL.test(tail) && (/^(?:ठीक|theek|okay)/i.test(tail) || safe(tail)))) continue;
    const bare = ps[i].text.replace(/[,;:\s—–-]+$/, ''), kind = offerIn(/\?$/.test(s) && !/[?।.!]$/.test(bare) ? `${bare}?` : bare);
    if (kind) return { kind, offer: s.slice(ps[i].from), lead: ps.slice(0, i) };
  }
  return null;
}
/** What a reply offers to do. */
export const offeredKinds = (reply: string): Kind[] => [...new Set(sentences(reply).map((s) => findOffer(s)?.kind).filter((k): k is Kind => !!k))];

const ASKS: Record<Kind, RegExp> = {
  reminder: /\bremind\s+me|\b(?:set|make|create|need|want|add)\b.*\b(?:remind|alert)|(?:reminder|alert)\s+(?:laga|set|bana|chahiye|daal|kar)|yaad\s*dila|(?:रिमाइंडर|अलर्ट)\s*(?:लगा|सेट|बना|चाहिए|कर)|याद\s*दिला/i,
  goal: /\b(?:set|make|create|start|want|need|add)\b.*\bgoal|(?:goal|लक्ष्य|गोल)\s+(?:\S+\s+)?(?:bana|set|chahiye|बना|सेट|चाहिए)|\bsave\b.*\bfor\b|bachan|बचाना|जोड़ना/i,
  email: /\b(?:draft|write|send)\b|\be-?mail\s+(?:them|the|it|kar|likh|bhej|bana)|\b(?:likh|bhej)|लिख|भेज|ड्राफ/i,
};
const NO = /\b(?:no|not|never|stop|why|don['’]?t|mat|nahi+n?|rehne|kitni\s+baar|baar\s+baar|keep\s+asking)\b|नहीं|(?:^|\s)मत(?=\s|$)|रहने|छोड़|बार[-\s]बार|कितनी\s+बार|(?:^|\s)क्यों/i;
const LATER = /\b(?:not\s+now|later|rehne|baad\s*mein)\b|रहने|छोड़|बाद\s*में/i, ASKING = /\?\s*$|\bwhat\s+(?:next|now|should|do)\b|\bkya\s+kar|क्या\s+कर/i;
const NAMES: Record<Kind, RegExp> = { reminder: /remind|alert|रिमाइंडर|अलर्ट|याद/i, goal: /goal|लक्ष्य|गोल/i, email: /mail|draft|ईमेल|ड्राफ/i };
type Said = { role: 'user' | 'assistant'; content: string };
/** Offers this chat has already had, less any the user's latest message asks for or says yes to. `history` ends with that message. */
export function spentOffers(history: Said[]): Set<Kind> {
  const { rest: last, declined } = withoutDeclined(history.filter((t) => t.role === 'user').at(-1)?.content ?? '');
  const earlier = history.slice(0, -1).filter((t) => t.role === 'assistant').map((t) => offeredKinds(t.content.replace(/\(Already saved in this answer:[^\n]*/, '')));
  const said = last.split(/(?<=[.,;!?])\s+|(?<=[।\n])\s*/), wants = said.filter((c) => !NO.test(c));
  // the same yes that lets the action run (claude.ts), so a question that follows it is never hidden
  const yes = YES_IDIOM.test(last) || SET_IT.test(last) || (AGREES.test(last) && !REFUSES.test(last) && !LATER.test(last) && !ASKING.test(last));
  const agreed = (k: Kind) => yes && !(declined && k === 'reminder') && !said.some((c) => NO.test(c) && NAMES[k].test(c)) && !!earlier.at(-1)?.includes(k);
  // a reply that opens with a plain yes is about the offer, whatever follows ("haan, kal nahi parso")
  const openYes = !REFUSES.test(history.at(-1)?.content ?? '') && (/^\s*(?:(?:yes|yeah|yep|sure|haa?n)\b|हाँ|हां|जी\s+हाँ)/i.test(last) || /^\s*(?:(?:yes|yeah|yep|sure|haa?n)\b|हाँ|हां|जी\s+हाँ)/i.test(history.at(-1)?.content ?? ''));
  return new Set(earlier.flat().filter((k) => !(openYes && earlier.at(-1)?.includes(k)) && !agreed(k) && !wants.some((c) => ASKS[k].test(c))));
}

// what is left must stand on its own: "If the bank doesn't reply by Friday" and "Did you call the bank" don't
const HANGS = /^(?:(?:and|then|but|और|फिर)\s+)?(?:(?:if|unless|until|when|once|after|since|before|as|while|or|in|by|for|to|with|on|at|from|did|do|does|have|has|is|are|was|were|can|could|will|would|should|shall|what|which|how|why|kya|ya)\b|(?:क्या|या|जैसे|पर)\s)|(?:^|\s)(?:अगर|यदि|जब|agar|jab|unless|in\s+case)(?=\s)|(?:^|\s)(?:न|ना|na)\s+(?:दे|हो|मिले|करे|आए|de|ho|mile|kare|aaye)(?=[\s,]|$)|या\s+नहीं|ya\s+nahi|(?:से\s+पहले|se\s+pehle|के\s+बाद|ke\s+baad|ही|के\s+लिए|ke\s+liye|तो)[,\s]*$/i;
const ABOUT_IT = /^(?:it\s+will\s+(?:ring|remind\s+you)(?:\s+(?:a\s+day\s+before|then|in\s+time|that\s+(?:day|morning)))?|just\s+say\s+(?:yes|ok)(?:\s+and\s+i(?:['’]ll|\s+will)\s+(?:do|set)\s+it)?|बस\s+(?:हाँ|हां)\s+(?:कहिए|बोलिए|कह\s+दीजिए))\s*[.।!]?$/i;
const FIXED = /only\b.*\badvice|सलाह\s+नहीं|not\s+a\s+SEBI/i;
/** Goes through a reply sentence by sentence and takes out an offer already made, and only that. When it can't be cut out cleanly
 *  the sentence stays whole: an offer made twice does less harm than a lost fraud step or deadline. */
export function offerTrimmer(history: Said[]): (sentence: string) => string {
  const spent = spentOffers(history), before = history.filter((t) => t.role === 'assistant').map((t) => t.content).join(' ');
  // a cancellation email to another company is a new offer
  const fresh = (c: string) => [...c.matchAll(/\s([A-Z][A-Za-z]{2,})/g)].some((m) => !before.includes(m[1]));
  // a date, or a job with a time on it, that the chat hasn't heard yet stays, even inside an offer
  const flat = (t: string) => ` ${t.toLowerCase().replace(/[.,](?=\s|$)|[^\p{L}\p{M}\p{N},.%₹]+/gu, ' ').replace(/\s+/g, ' ').trim()} `;
  const heard = (t: string) => flat(before).includes(flat(t));
  const newDeadline = (c: string) => (DEADLINE.test(c) || TASK.test(c)) && ((DEADLINE.test(c) ? c : c.replace(EN_WHEN, '')).replace(/[?!।]/g, ' ').match(TIME) ?? []).some((t) => !heard(/^20\d\d\s/.test(t) ? t.slice(0, 4) : t));
  let cut = false;
  return (sentence) => {
    if (!spent.size) return sentence;
    if (cut && ABOUT_IT.test(sentence.trim())) return '';
    cut = false;
    const o = findOffer(sentence);
    if (!o || !spent.has(o.kind) || (o.kind === 'email' && fresh(o.offer)) || newDeadline(o.offer)) return sentence;
    const lead = [...o.lead];
    while (lead.length && JUST_LEAD.test(`${lead[lead.length - 1].text.replace(/[,;:\s]+$/, '')} `)) lead.pop();
    if (!lead.length) { cut = true; return ''; }
    if (/^(?:तो|to)\s/i.test(o.offer)) return sentence; // "वह मना कर दे, तो…": what stands before is a condition
    const last = lead[lead.length - 1], kept = sentence.trim().slice(0, last.from + last.text.length).replace(/[,;:\s—–-]+$/, '');
    if (lead.some((p) => HANGS.test(p.text)) || kept.split(/\s+/).length < 3) return sentence;
    cut = true;
    return /[.?!।]$/.test(kept) ? kept : `${kept}${/[\u0900-\u097F]/.test(kept) ? '।' : '.'}`;
  };
}
export function dropRepeatOffers(answer: string, history: Said[], lang: 'hi' | 'en'): string {
  const trim = offerTrimmer(history);
  let out = '', at = 0, changed = false;
  for (const s of sentences(answer)) {
    const k = answer.indexOf(s, at), kept = trim(s);
    if (kept !== s) changed = true;
    out += answer.slice(at, k) + (kept === s ? s : kept && `${kept}${/\s*$/.exec(s)![0]}`); at = k + s.length;
  }
  if (!changed) return answer;
  const left = (out + answer.slice(at)).replace(/[ \t]{2,}/g, ' ').replace(/^\s*(?:\d+[.)]|[-•*])\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim(), okay = lang === 'hi' ? 'ठीक है।' : 'Okay.';
  // nothing left to say: only a "no" is answered with "Okay."; anything else keeps the answer it had
  const all = sentences(left).every((x) => FIXED.test(x)), said = history.at(-1)?.content ?? '';
  if (all && !(NO.test(said) || LATER.test(said) || withoutDeclined(said).declined)) return answer;
  return !left ? okay : all ? `${okay} ${left}` : left;
}
