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
  reminder: /remind|रिमाइंडर|याद\s*दिला|yaad\s*dila/i,
  goal: /\b(?:set|create|make|start)\b[^?]*\bgoal|(?:goal|गोल|लक्ष्य)\s*(?:\S+\s+)?(?:बना|सेट|set|bana)/i,
  email: /e-?mail|ईमेल|\bdraft|ड्राफ/i,
};
const OFFER = /\b(?:want|shall|should\s+i|would\s+you\s+like|(?:can|may|could)\s+i|i\s+(?:can|could)(?!['’]t|\s*not)|if\s+you\s+(?:like|want))\b|\b(?:laga|bana|kar|likh)\s*(?:doo?n|du)\b|दूँ|दूं|क्या\s+मैं|(?:लगाऊ|बनाऊ|करू|भेजू|लिखू)[ँं]|चाहें\s+तो|चाहो\s+तो|चाहेंगे|चाहिए\s*\?/i;
// "What date should I set it for?" gets on with a yes; it isn't the offer again
const DETAIL = /\b(?:when|which|what)\b|कब|किस|कौन|कितने\s*बजे/i;
const kindOf = (s: string): Kind | null => (OFFER.test(s) && !DETAIL.test(s) ? (Object.keys(KIND) as Kind[]).find((k) => KIND[k].test(s)) ?? null : null);
/** What a reply offers to do. */
export const offeredKinds = (reply: string): Kind[] => [...new Set(sentences(reply).map(kindOf).filter((k): k is Kind => k !== null))];

const ASKS: Record<Kind, RegExp> = {
  reminder: /\bremind\s+me|\b(?:set|make|create|need|want|add|can\s+you|could\s+you)\b[^.?!]*\bremind|reminder\s+(?:laga|set|bana|chahiye|daal|kar)|yaad\s*dila|रिमाइंडर\s*(?:लगा|सेट|बना|चाहिए|कर)|याद\s*दिला/i,
  goal: /\bgoal|लक्ष्य|गोल/i,
  email: /e-?mail|\bmail\b|ईमेल|\bdraft/i,
};
type Said = { role: 'user' | 'assistant'; content: string };
/** Offers this chat has already had, less any the user's latest message asks for. `history` ends with that message. */
export function spentOffers(history: Said[]): Set<Kind> {
  const last = withoutDeclined(history.filter((t) => t.role === 'user').at(-1)?.content ?? '').rest;
  return new Set(history.slice(0, -1).filter((t) => t.role === 'assistant').flatMap((t) => offeredKinds(t.content.replace(/\(Already saved in this answer:[^\n]*/, ''))).filter((k) => !ASKS[k].test(last)));
}
/** Is this sentence an offer the chat has already had? One that also carries the fraud helpline always stays. */
export const isRepeatOffer = (sentence: string, spent: Set<Kind>) => { const k = kindOf(sentence); return k !== null && spent.has(k) && !/1930|cybercrime/i.test(sentence); };
export function dropRepeatOffers(answer: string, history: Said[], lang: 'hi' | 'en'): string {
  const spent = spentOffers(history); if (!spent.size) return answer;
  let out = answer;
  for (const s of sentences(answer)) if (isRepeatOffer(s, spent)) out = out.replace(s, '');
  if (out === answer) return answer;
  return out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim() || (lang === 'hi' ? 'ठीक है।' : 'Okay.');
}
