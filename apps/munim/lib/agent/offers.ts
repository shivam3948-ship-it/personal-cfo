// Offers are made once a chat (D-178). The saver chats, and then the owner, found Ask offering a reminder again and again after it
// was ignored or turned down. The prompt says not to; this makes sure, for reminders, savings goals and email drafts, with and
// without the AI. An offer comes back only when the user asks for one themselves.
import { sentences } from './tradeWords';

// A reminder turned down, clause by clause: "Leave the reminder. When does my loan end?" keeps only the question (D-178; it
// used to save one, because any "reminder" read as a request). "Don't forget to remind me" is still a request.
const NO_REMINDER = /\b(?:leave|skip|drop|cancel|stop|remove|forget(?!\s+to\b)|no|not|without|never\s*mind|don[’']?t(?!\s+(?:forget|let|miss)\b)|rehne\s+do|chh?odo)\b(?:\s+[\w’']+){0,4}?\s+remind\w*|\bremind\w*\b(?:\s+[\w’']+){0,4}?\s+(?:nahi+n?|mat|rehne|chh?od\w*|baad\s+mein|later|not\s+now)\b|(?:रहने\s*दो|छोड़[ोि]\S*)\s+रिमाइंडर|रिमाइंडर(?:\s+\S+){0,3}?\s+(?:मत|नहीं|रहने|छोड़\S*|बाद\s*में)|याद\s+(?:मत|न|ना)\s+दिला|\byaad\s+(?:mat|na)\s+dila/i;
export function withoutDeclined(text: string): { rest: string; declined: boolean } {
  const parts = text.split(/(?<=[.,;!?])\s+|(?<=[।\n])\s*|\s+(?=(?:but|just|instead|lekin|par|लेकिन|पर)\s)/i), rest = parts.filter((p) => !NO_REMINDER.test(p));
  return rest.length < parts.length ? { rest: rest.join(' ').trim(), declined: true } : { rest: text, declined: false }; // otherwise word for word
}

type Kind = 'reminder' | 'goal' | 'email';
const KIND: Record<Kind, RegExp> = {
  reminder: /\bremind|\balert\b|रिमाइंडर|अलर्ट|याद\s*दिला|yaad\s*dila/i,
  goal: /\b(?:set|create|make|start|want|need|like)\b.*\bgoal|(?:goal|गोल|लक्ष्य)\s+(?:\S+\s+)?(?:बना|सेट|set|bana)/i,
  email: /e-?mail|ईमेल|\bdraft|ड्राफ/i,
};
// Munim offering to do it. "If you want the money back, email the bank" and "I can only remind you if…" are not offers.
const WILL_DO = /\b(?:shall\s+i|should\s+i|(?:can|may|could)\s+i|want\s+me\s+to|like\s+me\s+to|i\s+(?:can|could)|i['’]ll|happy\s+to)\s+(?:(?!only\b|not\b)\w+\s+){0,2}?(?:set|add|create|make|put|draft|write|remind|start|send)\b/i;
const WANT_ONE = /^(?:and\s+|so\s+)?(?:(?:do|would)\s+you\s+)?(?:want|need|like|how\s+about)\s+(?:an?|another|that|this|the|to\s+(?:set|create|start))\b.*\?|\blet\s+me\s+know\s+if\s+you(?:['’]d|\s+would)?\s+(?:like|want)\s+an?\b/i;
const HI_DO = /(?:दूँ|दूं|ऊँ|ऊं|रूँ|रूं|खूँ|खूं|जूँ|जूं)(?=[\s?।,.!]|$)|(?:देता|देती)\s+हू[ँं]|(?:करें|चाहिए)\s*\?|\b(?:laga|kar|bana|likh|dila)\s*(?:doo?n|dun?|du)\b|\b(?:laga|bana|likh|kar|dila)u+n\b|\bdet[ai]\s+h(?:oo|u)n\b|chahiye\s*\?/i;
// a question about the details, or a choice between two, gets on with a yes; it isn't the offer again
const DETAIL = /^(?:and\s+|so\s+)?(?:when|which|what|how\s+(?:much|often))\b|\bor\b|\bya\b|(?:^|\s)या\s|(?:^|\s)(?:कब\s+का|किस|कौन|कितने)(?=\s)|\bkis\b/i;
const kindOf = (c: string): Kind | null => (DETAIL.test(c) || !(WILL_DO.test(c) || WANT_ONE.test(c) || HI_DO.test(c)) ? null : (Object.keys(KIND) as Kind[]).find((k) => KIND[k].test(c)) ?? null);
const clauses = (s: string) => s.split(/(?<=[,;])\s+|\s+(?=(?:and|और|aur)\s)/);
// "Do you want a reminder for tomorrow, with a clear head?": the question mark belongs to the offer too
const asked = (c: string, s: string) => (/\?\s*$/.test(s) && !/\?\s*$/.test(c) ? `${c.replace(/[,;\s]+$/, '')}?` : c);
/** What a reply offers to do. */
export const offeredKinds = (reply: string): Kind[] => [...new Set(sentences(reply).filter((s) => !DETAIL.test(s)).flatMap((s) => clauses(s).map((c) => kindOf(asked(c, s)))).filter((k): k is Kind => k !== null))];

const ASKS: Record<Kind, RegExp> = {
  reminder: /\bremind\s+me|\b(?:set|make|create|need|want|add)\b.*\b(?:remind|alert)|(?:reminder|alert)\s+(?:laga|set|bana|chahiye|daal|kar)|yaad\s*dila|(?:रिमाइंडर|अलर्ट)\s*(?:लगा|सेट|बना|चाहिए|कर)|याद\s*दिला/i,
  goal: /\b(?:set|make|create|start|want|need|add)\b.*\bgoal|(?:goal|लक्ष्य|गोल)\s+(?:\S+\s+)?(?:bana|set|chahiye|बना|सेट|चाहिए)|\bsave\b.*\bfor\b|bachan|बचाना|जोड़ना/i,
  email: /\b(?:draft|write|send)\b|\be-?mail\s+(?:them|the|it|kar|likh|bhej|bana)|\b(?:likh|bhej)|लिख|भेज|ड्राफ/i,
};
const NO = /\b(?:no|not|never|stop|why|don['’]?t|mat|nahi+n?|rehne|kitni\s+baar|baar\s+baar|keep\s+asking)\b|नहीं|(?:^|\s)मत(?=\s|$)|रहने|छोड़|बार[-\s]बार|कितनी\s+बार|(?:^|\s)क्यों/i;
const YES = /^\s*(?:(?:yes|yeah|yep|ya|ok(?:ay)?|sure|please|go\s+ahead|do\s+it|haa?n?|ji|theek|thik)\b|हाँ|हां|जी|ठीक)/i, ASKING = /\?|\b(?:what|how|when|why|where|which|kya|kaise|ab)\b|क्या|कैसे|(?:^|\s)अब\s|कब|कहाँ/i;
type Said = { role: 'user' | 'assistant'; content: string };
/** Offers this chat has already had, less any the user's latest message asks for or says yes to. `history` ends with that message. */
export function spentOffers(history: Said[]): Set<Kind> {
  const last = withoutDeclined(history.filter((t) => t.role === 'user').at(-1)?.content ?? '').rest;
  const earlier = history.slice(0, -1).filter((t) => t.role === 'assistant').map((t) => offeredKinds(t.content.replace(/\(Already saved in this answer:[^\n]*/, '')));
  const agreed = YES.test(last) && !NO.test(last) && !ASKING.test(last) ? earlier.at(-1) ?? [] : [];
  const wants = last.split(/(?<=[.,;!?])\s+|(?<=[।\n])\s*/).filter((c) => !NO.test(c));
  return new Set(earlier.flat().filter((k) => !agreed.includes(k) && !wants.some((c) => ASKS[k].test(c))));
}

const LEAD_IN = /^(?:(?:if\s+you(?:['’]d)?\s+(?:like|want)|चाहें\s+तो|चाहो\s+तो|chahen\s+to|and|और|aur|ok(?:ay)?|ठीक\s+है|हाँ|yes)[,\s]*)+$/i;
const TAIL = /^(?:so\b|with\b|just\s+in\s+case\b|ताकि|taaki|ठीक\s+है\s*\?|theek\s+hai\s*\?|ok(?:ay)?\s*\?)/i;
const ABOUT_IT = /^(?:it\s+will\s+(?:ring|remind)|just\s+say\s+(?:yes|ok)|say\s+yes|बस\s+(?:हाँ|हां)\s)/i;
const MUST_STAY = /1930|१९३०|cyber\s*crime|साइबर|only\b.*\badvice|सलाह\s+नहीं|not\s+a\s+SEBI/i;
/** Goes through a reply sentence by sentence and takes out an offer already made: only that clause, so a fraud step, a deadline or
 *  advice in the same sentence stays. Where the offer can't be cut out cleanly the sentence stays whole. */
export function offerTrimmer(history: Said[]): (sentence: string) => string {
  const spent = spentOffers(history), before = history.filter((t) => t.role === 'assistant').map((t) => t.content).join(' ');
  // a cancellation email to another company is a new offer
  const fresh = (c: string) => [...c.matchAll(/\s([A-Z][A-Za-z]{2,})/g)].some((m) => !before.includes(m[1]));
  let cut = false;
  return (sentence) => {
    if (!spent.size) return sentence;
    if (cut && ABOUT_IT.test(sentence.trim())) return '';
    cut = false;
    if (DETAIL.test(sentence.trim())) return sentence;
    const cs = clauses(sentence.trim()), at = cs.findIndex((c) => { const k = kindOf(asked(c, sentence.trim())); return k !== null && spent.has(k) && !MUST_STAY.test(c) && !(k === 'email' && fresh(c)); });
    if (at < 0) return sentence;
    const lead = cs.slice(0, at), tail = cs.slice(at + 1).filter((c) => !TAIL.test(c));
    if (tail.length) return sentence;
    while (lead.length && LEAD_IN.test(lead[lead.length - 1])) lead.pop();
    cut = true;
    if (!lead.length) return '';
    const kept = lead.join(' ').replace(/[,;\s]+$/, '');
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
  return !left ? okay : sentences(left).every((x) => MUST_STAY.test(x) && !/1930|१९३०|cyber|साइबर/i.test(x)) ? `${okay} ${left}` : left;
}
