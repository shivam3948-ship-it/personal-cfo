// What counts as a yes or a no to something Munim offered: shared by the action check (claude.ts) and the repeat-offer cut (offers.ts).

/** A yes to an offer (review 7: the primary user says "thik hai", "ज़रूर", "अच्छा", "chalega"). */
export const AGREES = /\b(?:yes|yeah|yep|yup|ya|haa?n?|ha|ji|ok(?:ay|k)?|sure|of course|absolutely|definitely|please(?: do)?|do (?:it|that)|go ahead|go for it|sounds good|done|fine|theek|thik|thee?k hai|zaroor|jaroor|acha|accha|achha|sahi|chalega|bilkul|kar(?:\s*(?:do|lo|dijiye|dein))|kardo|ho\s*jaye|ho\s*jaaye|chalo|bana\s*do|bana\s*dijiye|bhej\s*do)\b|हाँ|हां|हा(?![\u0900-\u0963\u0966-\u097F])|जी|ठीक|(?:ज़रूर|जरूर)(?![\u0900-\u0963\u0966-\u097F])|अच्छा|सही|चलेगा|बिल्कुल|कर\s*(?:दो|दीजिए|लो)|हो\s*जाए|चलो|👍|✅/i;
// a refusal OPENS the reply, after a polite "ji" or "ok" at most, or is all of it ("ji nahi", "ok leave it"; "no", "nahi", "baad mein"); "Yes, cancel it", "haan kyun nahi", "no problem, go
// ahead" are yeses (final review, 29 Oct)
const NOPE = String.raw`(?:no|nope|nah|nahi|nahin|not now|not yet|not needed|leave it|forget it|stop asking|later|chh?od\s*(?:o|do)|(?:koi\s+)?zaro*u*rat\s+nahi|(?:कोई\s+)?(?:ज़रूरत|जरूरत)\s+नहीं|छोड़ो|छोड़\s*दो|baad\s*mein|rehne\s*do|नहीं|रहने\s*दो|बाद\s*में)`;
const POLITE = String.raw`(?:(?:(?:ok(?:ay)?|sure|fine)[\s,]+but|ok(?:ay)?|sure|fine|ji|thee?k(?:\s+hai)?|thik(?:\s+hai)?|acc?h?ha|जी|ठीक(?:\s+है)?|अच्छा|(?:yes|haa?n|हाँ|हां)[\s,]+(?:but|par|lekin|पर|लेकिन))[\s,.।]+){0,2}(?:(?:abhi|अभी)\s+)?`;
// words that turn an offer down even after a plain yes: "haan rehne do", "ok I will do it myself" (review, 27 Dec)
const YES_BUT = String.raw`(?:(?:yes|yeah|haa?n|हाँ|हां)[\s,]+)?${POLITE}(?:leave it|never\s*mind|drop\s+it|not\s+(?:today|required|needed|necessary)|nothing(?=\s*(?:[.,!।]|$))|don['’]?t\s+bother|band\s+kar(?:o|\s*do)|baad\s*mein|zaro*u*rat\s+nahi+n?|(?:ज़रूरत|जरूरत)\s+नहीं|बाद\s*में|forget it|skip(?:\s+(?:it|this|that))?(?=\s*(?:[.,!।]|$))|not\s+interested|chh?od\s*(?:o|do)|rehne\s*do|छोड़ो|छोड़\s*दो|रहने\s*दो|(?:i\s+will|i['’]ll|i\s+can)\s+(?:do|set|handle|manage)\s+(?:it|that|this|one)\s+(?:by\s+)?myself|(?:main\s+|मैं\s+)?(?:khud|खुद|ख़ुद)\s+(?:hi\s+|ही\s+)?(?:kar|laga|कर|लगा)\s*(?:lunga|lungi|loonga|loongi|lenge|लूँगा|लूँगी|लूंगा|लूंगी|लेंगे))`;
export const REFUSES = new RegExp(String.raw`^\s*(?:mat|मत|${POLITE}${NOPE}|${YES_BUT})(?![\w\u0900-\u0963\u0966-\u097F])(?!\s*(?:problem|worries|issue|dikkat|to\b|तो))`, 'i');
export const YES_IDIOM = /kyu?n\s*nahi|क्यों\s*नहीं|no\s*(?:problem|worries)|why\s*not/i;
/** "laga do" on its own says yes to a reminder; inside a longer message it can mean "invest it" or "don't", so only the short reply counts. */
export const SET_IT = /^\s*(?:(?:haa?n|ok(?:ay)?|yes|ji|please|ab|हाँ|हां|जी|अब)[\s,]+){0,2}(?:(?:reminder|रिमाइंडर)\s+)?(?:laga\s*(?:do|dijiye|dena)|lagao|set\s+it|लगा\s*(?:दो|दीजिए|देना)|लगाओ|लगाइए)\s*[.!।]*\s*$/i;
const END = String.raw`(?:\s+(?:it|that|this|kar\s*do|karo))?\s*[.!।]*\s*$`, OPEN = String.raw`^\s*(?:(?:yes|ok(?:ay)?|haa?n|ji|please|हाँ|हां|जी)[\s,]+)?`;
const STOP = new RegExp(`${OPEN}stop${END}`, 'i'), CANCEL_IT = new RegExp(`${OPEN}cancel${END}`, 'i');
/** A no to what Munim offered last (`offered`: its words, or '' when nothing was). "Cancel it" and "yes, stop it" are a yes only
 *  after an offer to cancel something; a bare "stop" never is. */
export const refuses = (last: string, offered: string) => REFUSES.test(last)
  || (STOP.test(last) && (!/\bstop\s+(?:it|that|this)/i.test(last) || !/cancel|stop|बंद|कैंसल/i.test(offered)))
  || (CANCEL_IT.test(last) && !/cancel|stop|बंद|कैंसल/i.test(offered));
