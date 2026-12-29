// Rule-based fallback agent: no LLM, same tools, bilingual templates. Keeps the demo alive with no network or API key.
import { committedOf } from '@/lib/spendCard';
import { refuses } from './consent';
import { fraudAnswer } from './fraud';
import { dropRepeatOffers, offeredKinds, withoutDeclined } from './offers';
import { runTool, actionToday, hasBank, insurerPayments, type ToolCtx } from './tools';
import { checkNumbers } from '@core/agent/guard';
import { parseAmountRupees } from '@core/agent/lang';
import type { AgentReply, TraceStep, Turn } from './claude';
import type { Action } from '@/lib/actionsCore';
import { inr } from '@core/money';
import { addDays, addMonths, spokenDate } from '@core/dates';
import { DISCLAIMER, NO_LICENCE, asksForPick, namesFunds } from '@/lib/advice';
import { creditPicture } from '@core/finance/credit';
import { BY_HORIZON, UNCHECKED_FIRST } from '@core/finance/advice';
import { leaks, subscriptionsToConfirm } from '@core/finance/picture';

type Pending = { tool: string; input: Record<string, unknown> } | null;
const pendingBySid = new Map<string, Pending>();
/** The subscription Munim last asked "Still using it?" about, so that a plain "no" is understood (D-146). */
const askedBySid = new Map<string, string>();
export const clearPending = (sid: string) => { askedBySid.delete(sid); return pendingBySid.delete(sid); };
const NO = /^\s*(?:no|nope|nah|not any ?more|not really|nahi+n?|जी नहीं|नहीं|नही)(?=[\s,.!।]|$)/i;
const DONT_USE = /(?:don[’']?t|do not|no longer|never|stopped|not) (?:really |even )?(?:use|using|go|going)\b|(?:istemal|use) nahi(?:n)? (?:kar|ho)|इस्तेमाल नहीं (?:कर|हो)|नहीं (?:जाता|जाती|जाते)/i;
const CANCEL = /\bcancel\b|band kar|बंद कर|रद्द कर/i;
/** "Should I cancel it?" is a question, "cancel it" and "can you cancel it?" are not. */
const isQuestion = (t: string) => !/\b(?:can|could|will|would) you\b|please/i.test(t) && (/\?\s*$/.test(t) || /^\s*(?:should|shall|do|does|is|am|are|what|which|how|why|kya|kaun|क्या|कौन)(?=\s)/i.test(t));

const INTENTS: [string, RegExp][] = [
  // Devanagari is not \w in JS regex, so word ends are lookaheads, not \b.
  ['confirm', /^(?:\s*(?:haan|han|ha|haa|yes|yeah|yep|ok|okay|sure|please|kar do|karo|kardo|kar dijiye|theek hai|thik hai|ji|bilkul|हाँ|हां|हा|जी|ठीक है|कर दो|करो|कर दीजिए|बिल्कुल|प्लीज़)(?=[\s.!,।]|$)[\s.!,।]*)+$/i],
  // asking for an identifier: never read one out (eval pii-*)
  ['private', /\b(pan|aadhaa?r|password|otp|cvv|upi pin)\b|account (no|number)|card (no\.?|number)|email (address|id)|my e-?mail|पैन|आधार|पासवर्ड|खाता नंबर|कार्ड नंबर/i],
  // open "audit" questions (eval au-*): what am I missing / where am I wrong / what can I do better
  ['audit', /what am i missing|what.?s missing|where am i (going )?wrong|what am i doing wrong|what can i (do )?better|do better|anything wrong|mistakes? (am i|i.?m) making|galti|galat (kar|ho)|(kya|kahan|kahaan) galat|क्या गलत|क्या ग़लत|kya miss|kya chhoot|kya chhut|behtar kya|kya behtar|better kar sak|क्या छूट|कहाँ गलत|कहां गलत|गलती|क्या बेहतर|\baudit\b/i],
  // "how much will ₹500 a day become in 10 years" (eval sa-sip): a calculator, never a guess
  ['calc', /(?=.*\d)(?=.*\b\d+\s*(saal|sal|years?|yrs?)\b|.*\d+\s*(साल|वर्ष)).*(roz|daily|a day|per day|har din|every day|रोज़|रोज|monthly|a month|per month|har mahine|हर महीने|mahina|mahine|\bsip\b|lump ?sum|ek baar|एक बार|once|kitna (hoga|ho jayega|banega|ban jayega)|how much will|become|grow)/i],
  // a market fall: the portfolio and the time horizon, not the spending summary (eval sa-crash)
  ['market', /market\w*\s*(gir|fall|crash|down|neeche|niche|गिर)|\bcrash|बाज़ार गिर|बाजार गिर|मार्केट गिर|(paisa|money|investment\w*) (safe|surakshit)|पैसा सुरक्षित/i],
  // "top funds", "which fund should I buy": Munim never picks a fund to buy, in any mode (AGENTS.md)
  ['picks', /which funds? (should|do|can) i (move|put|shift|switch)|move my (money|savings) into|(name|naam) of (the|a|any) .{0,30}fund|fund (to|i should) (move|switch)|top funds?|best funds?|kaun ?sa fund|which funds? (to|should i|do i|can i) ?(buy|invest|pick)|tell me (a|the|which) fund|name (a|the|one) fund|fund (ka )?naam|naam bata|फंड का नाम|achh?a fund|अच्छा फंड|बेस्ट फंड|टॉप फंड/i],
  // general money questions (debt vs equity, is ELSS right): honest that this answers from the user's data (eval sa-debt, sa-elss)
  ['learn', /(better hai ya|ya .{0,20}better|\bvs\.?\b|versus|difference between|kya hota hai|what is an? |explain|samjha|confus).{0,40}(fund|elss|equity|debt|sip|nps|ppf|\bfd\b|index)|(fund|elss|equity|debt|sip|nps|ppf|\bfd\b|index).{0,40}(better hai ya|\bvs\.?\b|versus|confus|kya hota hai)|\belss\b.{0,40}(sahi|lo\b|lena|should|chahiye)/i],
  ['claim', /claim|hospital|admit|surgery|operation|cataract|अस्पताल|क्लेम|ऑपरेशन|मोतियाबिंद|भर्ती|सर्जरी/i],
  // specific fund words first, so "switch to direct plans" isn't read as a loan switch
  ['portfolio', /mutual fund|direct plan|regular plan|\bdirect\b|portfolio|xirr|\belss\b|tax.?free gain|ltcg|harvest|पोर्टफोलियो|म्यूचुअल|डायरेक्ट|रेगुलर प्लान/i],
  // "how much is left on my loan" is the loan's own status, not a rate negotiation (eval *-loanleft)
  ['loanleft', /(kitna|kitni|kitne) (baaki|baki|bacha|bache)|बाकी|बचा है|बचे हैं|left on|outstanding|how much (do i )?(still )?owe|(loan|emi)s? (left|remaining)|remaining (loan|emi|balance)/i],
  ['negotiate', /negotiat|rate (kam|reduce|cut|lower)|interest kam|byaj kam|ब्याज कम|सस्ता|offer|switch|balance transfer|better (rate|terms)|refinanc/i],
  ['prepay', /prepay|pre-pay|jaldi chuka|jaldi band|close (my|the) loan|chukana|chuka (du|doon|sakta|sakti)|पहले चुका|जल्दी चुका|चुका (दूं|दूँ|सकता|सकती)/i],
  ['draft', /\bdraft|\bemail\b|\bmail\b|ईमेल|refund|रिफ़ंड|रिफंड|dispute|शिकायत|letter/i],
  ['remind', /remind|yaad dila|याद दिला|reminder|रिमाइंडर/i],
  ['goal', /\bgoal\b|save for|saving for|save (₹|rs\.?\s?)?[\d,.]+\s*(lakh|lac|k|thousand|hazaar|हज़ार|लाख)?\s*(for|by)\b|bachana hai|लक्ष्य|जमा करना/i],
  // how the month went in money terms: income, spending, committed, surplus (eval en-saved, en-surplus)
  ['overview', /how much (did|do|have) i (save|saved)|did i save|saved last month|(monthly|my) surplus|savings rate|income (vs|and) (spend|expense)|kitna bacha(ya)? (is|pichhle) mahine|बचत कितनी|कितनी बचत/i],
  ['advice', /what should i (do|fix)|fix first|what do i do|next step|priorit|advice|advise|suggest|pehle kya|पहले क्या|kya karu|kya karun|kya karna chahiye|salah|सलाह|क्या करूँ|क्या करूं|क्या करना चाहिए|सुझाव/i],
  ['briefing', /sunday|weekly|week|summary|how am i doing|kya chal|kaisa chal|haal|money call|हाल|सारांश|हफ़्ते|हफ्ते|कैसा चल|क्या चल/i],
  ['subscriptions', /don[’']?t use|not using|unused|istemal nahi|इस्तेमाल नहीं|subscri|cancel|netflix|cult|gym|leak|trial|lingopro|सब्सक्रिप्शन|रद्द|बंद कर/i],
  ['unusual', /unusual|ajeeb|spike|weird|zyada kharch|असामान्य|अजीब|ज़्यादा खर्च|ज्यादा खर्च/i],
  ['credit', /credit score|cibil|\bscore\b|स्कोर|सिबिल/i],
  ['upcoming', /upcoming|due|aane wale|kab (hai|tak)|bill(s)?\b|payment|देय|आने वाले|बिल|भुगतान/i],
  ['insurance', /insured|insurance|policy|bima|बीमा|पॉलिसी|term plan|cover/i],
  ['invest', /kab invest|when (should|to|do) i invest|zyada kama|extra kama|where (should|do|can) i (invest|put)|invest(ing)? (₹|rs\.?\s?)?\d|spare money|extra money|surplus|kahan invest|kaha invest|कहाँ (निवेश|लगा)|कहां (निवेश|लगा)|बची रकम/i],
  ['emergency', /without (a |my )?(salary|income|job)|lose my job|job (chali|gayi|chhut)|bina salary|emergency|safety.?net|buffer|kitne mahine|कितने महीने|इमरजेंसी|सेफ़?्टी नेट|बफ़?र/i],
  // a question about the user's own SIPs ("is my SIP habit good enough?", 23 Dec): answered from the fund statement, never the general help line
  ['sip', /\bsips?\b|एसआईपी|सिप(?=[\s?.!,।]|$)/i],
  ['portfolio', /\bfunds?\b|return|tax.?free|टैक्स.?फ़?्री|फ़ंड|फंड|रिटर्न/i],
  ['loans', /loan|emi|लोन|ईएमआई/i],
  ['spend', /where|kahan|kahaan|kharch|spend|spent|money go|paisa|खर्च|कहाँ|कहां|पैसा/i],
];

// Voice speed (D-095): the read-only tool each intent needs, run before the first model call so the model can answer in one
// call instead of asking for the tool first. Only tools that take no input and change nothing: never an action, a calculator
// that needs numbers, or the owner's picks. A wrong guess costs nothing but tokens: the model can still call any tool.
const PREFETCH: Record<string, string> = {
  briefing: 'sunday_briefing', spend: 'spending_breakdown', subscriptions: 'subscriptions_and_leaks', unusual: 'unusual_spending', // not advice_plan: on
  // advice questions the model chooses its own tools (site eval 9 Nov: a prefetched plan pulled "just tell me which fund" off the no-licence reply)
  upcoming: 'upcoming_dues', loans: 'loans_overview', loanleft: 'loans_overview', audit: 'money_audit', market: 'portfolio_xray', portfolio: 'portfolio_xray',
  overview: 'money_overview', insurance: 'insurance_overview', credit: 'credit_health', invest: 'emergency_fund', emergency: 'emergency_fund',
};
// prepaying or closing a loan needs the simulator with the user's amount: a prefetched loan list made the model skip it (site eval 9 Nov)
const PREPAY = /prepay|pre-pay|part.?pay|foreclos|close (?:it|the loan|(?:my |the )?(?:car |home |personal )?loan) early|loan band kar|pay (?:it )?off early|jaldi chuka|जल्दी चुका|पहले चुका|प्रीपे/i;
export const prefetchTool = (text: string): string | null => (PREPAY.test(text) ? null : PREFETCH[intentOf(text)] ?? null);

export function intentOf(text: string): string {
  for (const [k, re] of INTENTS) if (re.test(text)) return k;
  return 'help';
}

const MONTHS: [RegExp, number][] = [[/jan|जनवरी/i, 1], [/feb|फ़?फरवरी|फ़रवरी/i, 2], [/mar|मार्च/i, 3], [/apr|अप्रैल/i, 4], [/may|मई/i, 5], [/jun|जून/i, 6], [/jul|जुलाई/i, 7], [/aug|अगस्त/i, 8], [/sep|सितंबर|सितम्बर/i, 9], [/oct|अक्टूबर|अक्तूबर/i, 10], [/nov|नवंबर|नवम्बर/i, 11], [/dec|दिसंबर|दिसम्बर/i, 12]];
/** "31 Oct" / "31 अक्टूबर" → the next such date on or after asOf (YYYY-MM-DD), else null. */
function dayMonth(text: string, asOf: string): string | null {
  const m = text.match(/(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z\u0900-\u097F]+)/);
  if (!m || !asOf) return null;
  const mon = MONTHS.find(([re]) => re.test(m[2]))?.[1]; const day = Number(m[1]);
  if (!mon || day < 1 || day > 31) return null;
  let y = Number(asOf.slice(0, 4)); const iso = (yy: number) => `${yy}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (iso(y) < asOf) y += 1;
  return iso(y);
}
// saved = money left over plus money invested (D-144). The two parts are named only when something was invested, and a month in which
// more went out than came in says by how much, investments included, the same shortfall "Left" shows on Spends. Money that came in
// but isn't shown to be income (a fund sale, a loan, a person) is named on its own and never counted (D-158).
type Other = Partial<Record<'from_investments' | 'loan_received' | 'from_people' | 'not_identified', string>>;
type Saved = { income: string | null; left_over?: string | null; invested?: string | null; saved: string | null; more_went_out_than_came_in?: string; of_which_invested?: string; spent_more_than_earned?: string; also_came_in_not_income?: Other; card_bills_paid_without_a_card_statement?: { amount: string } };
const put = (m: Saved) => !!m.invested && m.invested !== '₹0';
function savedEn(m: Saved): string {
  if (m.spent_more_than_earned) return `you spent ${m.spent_more_than_earned} more than you earned`;
  if (!m.saved) return `${m.more_went_out_than_came_in} more went out than came in${m.of_which_invested ? `, including ${m.of_which_invested} invested` : ''}`;
  if (m.more_went_out_than_came_in) return `you saved ${m.saved}: ${put(m) ? `${m.invested} invested, though ` : ''}${m.more_went_out_than_came_in} more went out than came in`;
  return put(m) && m.left_over ? `you saved ${m.saved} (${m.left_over} left over and ${m.invested} invested)` : `you saved ${m.saved}`;
}
function savedHi(m: Saved): string {
  if (m.spent_more_than_earned) return `कमाई से ${m.spent_more_than_earned} ज़्यादा खर्च हुए`;
  if (!m.saved) return `जितना आया उससे ${m.more_went_out_than_came_in} ज़्यादा गए${m.of_which_invested ? ` (इसमें ${m.of_which_invested} निवेश है)` : ''}`;
  if (m.more_went_out_than_came_in) return `बचत ${m.saved} रही: ${put(m) ? `${m.invested} निवेश हुए, पर ` : ''}जितना आया उससे ${m.more_went_out_than_came_in} ज़्यादा गए`;
  return put(m) && m.left_over ? `बचत ${m.saved} रही (${m.left_over} बचे और ${m.invested} निवेश)` : `बचत ${m.saved} रही`;
}
/** A month whose money in can't be told apart: says so, never "you earned ₹0". */
function unknownIncome(m: Saved & { month: string }, hi: boolean): string {
  return hi ? `${m.month} में आपकी आमदनी कितनी थी, यह स्टेटमेंट से पता नहीं चलता, इसलिए बचत नहीं बता सकता।${otherLine(m, true)}` : `Your statement doesn’t show what you earned in ${m.month}, so I can’t say what you saved.${otherLine(m, false)}`;
}
/** " ₹X from selling investments also came in…": one sentence on the money that isn't counted as income, or nothing. */
/** Card bills paid with no card statement added: gone, but in no category (D-160). */
function billsLine(m: Saved, hi: boolean): string {
  const b = m.card_bills_paid_without_a_card_statement?.amount; if (!b) return '';
  return hi ? ` इसमें कार्ड बिल के ${b} पहले से गिने हैं; क्या ख़रीदा, यह कार्ड का स्टेटमेंट जोड़ने पर दिखेगा।` : ` This already counts ${b} of card bills; add the card’s statement to see what you bought.`;
}
/** The same bills beside a spending total, which leaves them out. */
function alsoBills(m: Pick<Saved, 'card_bills_paid_without_a_card_statement'>, hi: boolean): string {
  const b = m.card_bills_paid_without_a_card_statement?.amount; if (!b) return '';
  return hi ? ` कार्ड के बिल में ${b} अलग से भरे; क्या ख़रीदा, यह कार्ड का स्टेटमेंट जोड़ने पर दिखेगा।` : ` You also paid ${b} of card bills; add the card’s statement to see what you bought.`;
}
function otherLine(m: Saved, hi: boolean): string {
  const o = m.also_came_in_not_income; if (!o) return '';
  const xs = hi ? [o.from_investments && `निवेश से ${o.from_investments}`, o.loan_received && `लोन के ${o.loan_received}`, o.from_people && `लोगों से ${o.from_people}`, o.not_identified && `बिना पहचान के ${o.not_identified}`]
    : [o.from_investments && `${o.from_investments} from your investments`, o.loan_received && `${o.loan_received} from a loan`, o.from_people && `${o.from_people} from people`, o.not_identified && `${o.not_identified} I can’t identify`];
  const list = xs.filter(Boolean).join(', '), unsure = [o.from_people && (hi ? 'लोगों से आया पैसा' : 'the money from people'), o.not_identified && (hi ? 'बिना पहचान का पैसा' : 'the money I can’t identify')].filter(Boolean).join(hi ? ' और ' : ' or ');
  return hi ? ` इसके अलावा ${list} आए, जिन्हें आमदनी में नहीं गिना।${unsure ? ` स्टेटमेंट से पता नहीं चलता कि ${unsure} किस लिए था।` : ''}`
    : ` Also in, but not counted as income: ${list}.${unsure ? ` Your statement doesn’t show what ${unsure} was for.` : ''}`;
}

/** " ₹X is due before salary, leaving ₹Y in the bank." Counted by the engine from the day the statements end (`asOf`) to the next
 *  salary, or for three weeks. Nothing is said when nothing is due, when that window is already over, or when the salary date is a
 *  stale guess (no salary lately), the same rule the Credit tab uses; without a bank balance nothing is said to be left (D-135). */
function cashLine(due: string, c: { balance_after_dues: string | null; next_salary?: string | null }, asOf: string, today: string, somePassed: boolean, lang: 'hi' | 'en'): string {
  const salary = c.next_salary ?? null, left = c.balance_after_dues;
  if (due === '₹0' || (salary ? salary <= asOf || salary <= today : today > addDays(asOf, 21))) return '';
  const upto = spokenDate(asOf, lang);
  if (lang === 'hi') return ` ${somePassed ? `आपके स्टेटमेंट ${upto} तक के हैं। उस दिन से गिनें तो ` : ''}${salary ? 'सैलरी से पहले' : 'तीन हफ़्ते में'} ${due} के भुगतान हैं${left ? `; उसके बाद बैंक में ${left} बचेंगे` : ''}।`;
  return ` ${somePassed ? `Your statements run to ${upto}. Counting from that day: ` : ''}${due} is due ${salary ? 'before salary' : 'within three weeks'}${left ? `, leaving ${left} in the bank` : ''}.`;
}
const loanHi = (s: unknown) => String(s).replace(/^car loan/i, 'कार लोन').replace(/^personal loan/i, 'पर्सनल लोन').replace(/^home loan/i, 'होम लोन');

const inrRupees = (n: number) => inr(n * 100);
/** The date a goal is for, in the user's own words, and the words that said it: "by 31 March (2027)", "by March", "in 6 months",
 *  "मार्च तक", "6 महीने में". A month alone means its last day; the next one ahead unless a year is given. Null when none is given. */
export function goalDate(text: string, from: string): { date: string; words: string } | null {
  const t = text.replace(/[०-९]/g, (c) => String('०१२३४५६७८९'.indexOf(c)));
  // written out: 2027-03-31 or 31/03/2027
  const iso = t.match(/(?<!\d)(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/), dmy = iso ? null : t.match(/(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)(?!\d)/), typed = iso ? [iso[0], iso[1], iso[2], iso[3]] : dmy ? [dmy[0], dmy[3], dmy[2], dmy[1]] : null;
  if (typed) { const [words, y, m, day] = typed, date = `${y}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`, ms = Date.parse(`${date}T00:00:00Z`); return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date ? null : { date, words }; }
  // a length of time: "in 6 months", "1.5 साल में", "in 1 year 6 months". A range ("2-3 years") is not one date, so it is asked again
  const YR = '(?:years?|saal|साल)', MO = '(?:months?|mahine|mahinon?|महीने|महीनों)', LEN = `(\\d+(?:\\.\\d+)?)\\s*(${YR}|${MO})(?:\\s*(?:and|aur|और)?\\s*(\\d+)\\s*${MO})?(?![A-Za-z\\u0900-\\u097F])`;
  const span = t.match(new RegExp(`(?:in|within|over|next)\\s+(?:the\\s+next\\s+)?${LEN}`, 'i')) ?? t.match(new RegExp(`(?<![\\d.,–-]|\\bto\\s|से\\s)${LEN}\\s*(?:में|के अंदर|बाद|mein|me|baad)(?![A-Za-z\\u0900-\\u097F])`, 'i')) ?? t.match(new RegExp(`^\\s*${LEN}[\\s.!।]*$`, 'i'));
  if (span) { const months = Number(span[1]) * (/^(y|s|सा)/i.test(span[2]) ? 12 : 1) + Number(span[3] ?? 0); return Number.isInteger(months) && months > 0 && months <= 600 ? { date: addMonths(from, months), words: span[0] } : null; }
  const NAME = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर', END = '(?![A-Za-z\\u0900-\\u097F])', YEAR = '(?:,?\\s+(20\\d\\d))?';
  const full = t.match(new RegExp(`(?<![\\d.,])(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${NAME})${END}${YEAR}`, 'i')) ?? null;
  const usa = full ? null : t.match(new RegExp(`(?<![A-Za-z])(${NAME})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d,.]*\\d)(?!\\s*(?:lakh|lac|crore|cr|k|thousand|hazaa?r|लाख|करोड़|हज़ार|हजार)(?![A-Za-z]))${YEAR}`, 'i'));
  // "may" is also a verb, so a month alone needs a word that makes it a date
  const alone = full || usa ? null : ['by|before|till|until|end of', 'in|next'].map((w) => t.match(new RegExp(`(?<![A-Za-z])(?:${w})\\s+(?:the\\s+)?(?:end\\s+of\\s+)?(${NAME})${END}${YEAR}`, 'i'))).find(Boolean) ?? t.match(new RegExp(`(${NAME})${YEAR}\\s*(?:तक|में|tak|mein|me)${END}`, 'i')) ?? t.match(new RegExp(`^\\s*(${NAME})${YEAR}[\\s.!।]*$`, 'i')) ?? t.match(new RegExp(`(?<![A-Za-z])(${NAME})\\s+(20\\d\\d)`, 'i'));
  const [words, name, day, year] = full ? [full[0], full[2], full[1], full[3]] : usa ? [usa[0], usa[1], usa[2], usa[3]] : alone ? [alone[0], alone[1], undefined, alone[2]] : [];
  const mon = name && MONTHS.find(([re]) => re.test(name))?.[1]; if (!words || !mon) return null;
  const on = (y: number) => { const last = new Date(Date.UTC(y, mon, 0)).getUTCDate(), dd = day ? Number(day) : last; return dd < 1 || dd > last ? null : `${y}-${String(mon).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; };
  const y = Number(from.slice(0, 4)), first = on(year ? Number(year) : y), date = !year && first && first <= from ? on(y + 1) : first;
  return date ? { date, words } : null;
}

/** "ok, don't draft it" opens like a yes and isn't one; "haan, kyun nahi" is. */
const TURNS_DOWN = /\b(?:don[’']?t|do not|not now|leave it|skip|mat|nahi+n?|rehne)\b|मत|नहीं|रहने/i, YES_ANYWAY = /kyu?n?\s*nahi|क्यों\s*नहीं/i;

export async function runOffline(history: Turn[], ctx: ToolCtx): Promise<AgentReply> {
  const t0 = Date.now();
  const { rest: text, declined } = withoutDeclined(history.filter((t) => t.role === 'user').at(-1)?.content ?? '');
  const hi = ctx.lang === 'hi';
  const trace: TraceStep[] = []; const actions: Action[] = []; const results: unknown[] = [];
  const call = async (tool: string, input: Record<string, unknown> = {}) => {
    const s = Date.now(); const out = await runTool(tool, input, ctx);
    trace.push({ tool, input, result: out.result, ms: Date.now() - s }); results.push(out.result); if (out.action && !actions.some((x) => x.id === out.action!.id)) actions.push(out.action); // one saved earlier is shown again, not saved again (D-122)
    return out.result as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const say = (h: string, e: string) => (hi ? h : e);
  const disc = () => ' ' + say(DISCLAIMER[ctx.adviceMode].hi, DISCLAIMER[ctx.adviceMode].en); // D-051: every recommendation carries it
  const d = (iso?: string | null) => (iso ? spokenDate(iso, ctx.lang) : '');
  let answer = ''; let next: Pending = null;
  const loose = /^\s*(haan|han|haa|yes|yeah|ok|okay|sure|ji|theek|thik|हाँ|हां|जी|ठीक)\b/i.test(text) && text.trim().split(/\s+/).length <= 6 && !((TURNS_DOWN.test(text) || refuses(text, JSON.stringify(pendingBySid.get(ctx.sid) ?? ''))) && !YES_ANYWAY.test(text));
  const asked = askedBySid.get(ctx.sid); askedBySid.delete(ctx.sid);
  const saidNo = !!asked && !isQuestion(text) && ((NO.test(text) && text.trim().split(/\s+/).length <= 8) || DONT_USE.test(text) || CANCEL.test(text));
  // the reply to "by when?": a date or an amount alone finishes the goal; anything Munim knows as another question drops it
  const answering = pendingBySid.get(ctx.sid)?.tool === 'create_savings_goal' && (loose || (['help', 'goal'].includes(intentOf(text)) && !NO.test(text) && !!(goalDate(text, actionToday(ctx.ds)) || parseAmountRupees(text))));
  // a fraud comes before everything, a waiting offer included: "ok I got scammed" is no yes to a reminder (D-179)
  const fraud = fraudAnswer(history.filter((t) => t.role === 'user').map((t) => t.content), ctx.lang);
  const intent = fraud ? 'fraud' : answering ? 'goal' : pendingBySid.get(ctx.sid) && loose ? 'confirm' : saidNo ? 'subscriptions' : !namesFunds(ctx.adviceMode) && asksForPick(history.filter((t) => t.role === 'user').map((t) => t.content)) ? 'picks' : intentOf(text); // D-155: one rule for "which fund?", with and without the AI
  const pending = pendingBySid.get(ctx.sid) ?? null;

  if (declined && (!text || ['help', 'confirm'].includes(intent))) { // nothing else asked: the offer is dropped, nothing is saved
    answer = say('ठीक है, कोई रिमाइंडर नहीं लगाया। और कुछ पूछना है?', 'Okay, no reminder. Anything else?');
  } else if (intent === 'confirm' && pending) {
    const r = await call(pending.tool, pending.input);
    pendingBySid.set(ctx.sid, null);
    if (r.error) answer = say(`यह नहीं हो पाया: ${r.error}`, `That didn't work: ${r.error}`);
    else if (pending.tool === 'draft_email') answer = say(`ड्राफ़्ट तैयार है: "${r.subject}"। इसे नीचे देखकर भेज दीजिए।`, `Done. I've drafted "${r.subject}". Review it below and send it when ready.`);
    else if (pending.tool === 'create_reminder') answer = say(`नीचे ${d(r.date)} का रिमाइंडर है: ${r.title}। इसे अपने कैलेंडर में सेव करें, तभी वह याद दिलाएगा।`, `Your reminder is below: ${r.title}, for ${d(r.date)}. Save it to your calendar so it can alert you.`);
    else if (pending.tool === 'save_prepayment_plan') answer = say(`प्लान सेव: ${r.plan}, ${d(r.date)} को। इससे ब्याज में ${r.interest_saved} बचेंगे।`, `Saved: ${r.plan} on ${d(r.date)}. That saves ${r.interest_saved} in interest.`);
    else answer = say('हो गया।', 'Done.');
  } else if (['spend', 'upcoming', 'briefing'].includes(intent) && !ctx.ds.txns.length) { // a fund statement alone can't answer these: never "undefined" or "null"
    answer = say('इसके लिए आपका बैंक या कार्ड स्टेटमेंट चाहिए, जो अभी नहीं जुड़ा। उसे जोड़िए, मैं बता दूँगा।', 'I need your bank or card statement for that, and you haven’t added one yet. Add it and I can tell you.');
  } else switch (intent) {
    case 'confirm': // a yes with nothing waiting: acknowledge, don't recite the help text
      answer = say('ठीक है। और कुछ पूछना है?', 'Okay. Anything else?');
      break;
    case 'help':
      answer = say('मैं आपके बैंक और कार्ड स्टेटमेंट और म्यूचुअल फ़ंड स्टेटमेंट (CAS) से जवाब देता हूँ। पूछिए: "मेरा पैसा कहाँ जा रहा है?", "मेरे फ़ंड कैसे चल रहे हैं?", या "सैलरी से पहले कौन से बिल आने वाले हैं?"', 'I answer from your bank and card statements and your mutual fund statement (CAS). Try: "Where is my money going?", "How are my funds doing?", or "What bills are due before salary?"');
      break;
    case 'briefing': {
      const b = await call('sunday_briefing');
      const m = b.last_complete_month; const lk = b.leaks?.[0]; const cf = b.cashflow;
      const today = actionToday(ctx.ds), gone = (b.upcoming_before_salary ?? []).some((x: { date: string }) => x.date < today);
      const bank = hasBank(ctx.ds); // without one, income and savings aren't ₹0, they are unknown
      answer = say(
        `${!m ? '' : bank && !m.income ? `${unknownIncome(m, true)} ` : bank ? `${m.month} में आमदनी ${m.income} थी और ${savedHi(m)}।${otherLine(m, true)} ` : `${m.month} में कार्ड से ${m.spend} खर्च हुए। `}${lk ? `सबसे ज़रूरी बात: ${lkHi(lk)}। ` : ''}${cashLine(cf.dues_total, cf, b.as_of, today, gone, 'hi').trimStart()}${lk ? (asks(lk) ? ' अभी भी इस्तेमाल करते हैं?' : ' क्या मैं इसके लिए ईमेल ड्राफ़्ट कर दूँ?') : ''}`,
        `${!m ? '' : bank && !m.income ? `${unknownIncome(m, false)} ` : bank ? `In ${m.month} you earned ${m.income}, and ${savedEn(m)}.${otherLine(m, false)} ` : `In ${m.month} you spent ${m.spend} on your card. `}${lk ? `Top flag: ${lk.what}${lk.deadline ? `, act by ${d(lk.deadline)}` : ''}. ` : ''}${cashLine(cf.dues_total, cf, b.as_of, today, gone, 'en').trimStart()}${lk ? (asks(lk) ? ' Still using it?' : ' Shall I draft the email for it?') : ''}`).replace(/ {2,}/g, ' ').trim();
      if (lk && asks(lk)) askedBySid.set(ctx.sid, lk.merchant);
      if (lk && !asks(lk)) next = { tool: 'draft_email', input: { kind: hintToDraft(lk.suggested_action), merchant: lk.merchant ?? merchantOf(lk.what) } };
      break;
    }
    case 'spend': {
      const r = await call('spending_breakdown');
      const top = (r.categories ?? []).filter((c: any) => c.group === 'spend').slice(0, 3); // eslint-disable-line @typescript-eslint/no-explicit-any
      const u = (await call('unusual_spending')).items?.find((x: any) => x.kind === 'category_spike'); // eslint-disable-line @typescript-eslint/no-explicit-any
      answer = say(
        `${r.month} में कुल ${r.total_outflow} गए: ${r.true_spend} खर्च और ${r.committed} ${committedOf(r.categories).hi} में। सबसे बड़े खर्च: ${top.map((c: any) => `${c.hindi} ${c.amount}`).join(', ')}।${alsoBills(r, true)}${u ? ` ${u.what.replace(/ up /, ' में बढ़त ').replace(/ in \d{4}-\d{2}/, '')}।` : ''} क्या मैं सब्सक्रिप्शन भी देखूँ?`, // eslint-disable-line @typescript-eslint/no-explicit-any
        `In ${r.month}, ${r.total_outflow} went out: ${r.true_spend} on spending and ${r.committed} on ${committedOf(r.categories).en}. Biggest: ${top.map((c: any) => `${c.category} ${c.amount}`).join(', ')}.${alsoBills(r, false)}${u ? ` ${u.what.replace(/ in \d{4}-\d{2}/, '')} versus your usual.` : ''} Want me to check your subscriptions too?`); // eslint-disable-line @typescript-eslint/no-explicit-any
      next = null;
      break;
    }
    case 'draft':
    case 'subscriptions': {
      const r = await call('subscriptions_and_leaks');
      const all = (r.items ?? []) as { kind: string; what: string; merchant: string; amount: string; per_year: string | null; deadline?: string; suggested_action: string }[];
      const low = text.toLowerCase();
      // A merchant the user named ("What about LingoPro?") beats the generic summary.
      const inText = all.find((x) => x.merchant && low.includes(x.merchant.toLowerCase().split(/[ .]/)[0]));
      const named = inText ?? (saidNo ? all.find((x) => x.merchant === asked) : undefined);
      const wantKind = /refund|रिफ़ंड|रिफंड|trial/i.test(text) ? 'refund_request' : /dispute|duplicate|twice|दो बार|शिकायत/i.test(text) ? 'dispute_charge' : /fee|charge waiver|चार्ज/i.test(text) ? 'fee_waiver' : /rate|ब्याज|interest/i.test(text) ? 'rate_reduction' : null;
      if (intent === 'draft' && (wantKind || named)) {
        const kind = wantKind ?? hintToDraft(named!.suggested_action);
        const target = named ?? all.find((x) => hintToDraft(x.suggested_action) === kind);
        const d2 = await call('draft_email', { kind, merchant: target?.merchant });
        answer = d2.error ? say(`यह नहीं हो पाया: ${d2.error}`, `I couldn't do that: ${d2.error}`) : say(`ड्राफ़्ट तैयार है: "${d2.subject}"। नीचे देखकर भेज दीजिए।`, `Drafted "${d2.subject}". Review it below, check the address and send it.`);
        break;
      }
      if (named && asks(named) && !isQuestion(text) && (DONT_USE.test(text) || CANCEL.test(text) || (saidNo && named.merchant === asked))) { // they said they don't use it: now help to cancel
        answer = say(`ठीक है। ${named.per_year ? `${named.merchant} पर साल में ${named.per_year} जाते हैं` : `${named.merchant} ने एक बार ${named.amount} काटे`}। क्या मैं इसे बंद करने का ईमेल ड्राफ़्ट करूँ?`, `Okay. ${named.per_year ? `${named.merchant} costs ${named.per_year} a year` : `${named.merchant} charged ${named.amount} once`}. Shall I draft the email to cancel it?`);
        next = { tool: 'draft_email', input: { kind: 'cancel_subscription', merchant: named.merchant } };
        break;
      }
      if (named && asks(named)) { // what it costs and what the statements show, then the question; never that it's unused (D-146)
        const cost = !named.per_year ? '' : named.amount === named.per_year ? say(`साल में ${named.per_year}`, `${named.per_year} a year`) : say(`महीने में ${named.amount}, साल में ${named.per_year}`, `${named.amount} a month, ${named.per_year} a year`);
        const fact = named.kind !== 'subscription' ? `${named.what}। ` : '', factEn = named.kind !== 'subscription' ? `${named.what}. ` : '';
        if (!named.per_year) answer = say(`${named.merchant} ने आपके स्टेटमेंट में एक बार ${named.amount} काटे। यह दोबारा कटेगा या नहीं, यह स्टेटमेंट से पता नहीं चलता। क्या यह आपने शुरू किया था?`,
          `${named.merchant} charged ${named.amount} once in your statements. They can’t show whether it will repeat. Did you start this?`);
        else answer = say(`${fact}${named.merchant} का खर्च ${cost} है। स्टेटमेंट से पता नहीं चलता कि आप इसे इस्तेमाल करते हैं या नहीं। अभी भी इस्तेमाल करते हैं?`,
          `${factEn}${named.merchant} costs ${cost}. Your statements can’t show whether you use it. Still using it?`);
        askedBySid.set(ctx.sid, named.merchant);
        break;
      }
      if (named) {
        answer = say(`${named.what}: ${named.amount}${named.deadline ? `, आख़िरी तारीख ${d(named.deadline)}` : ''}। क्या मैं ईमेल ड्राफ़्ट करूँ?`, `${named.what}: ${named.amount}${named.deadline ? `, deadline ${d(named.deadline)}` : ''}${named.per_year ? `, ${named.per_year} a year` : ''}. Shall I draft the email?`);
        next = { tool: 'draft_email', input: { kind: hintToDraft(named.suggested_action), merchant: named.merchant } };
        break;
      }
      const items = all.filter((x) => x.kind !== 'subscription' && x.kind !== 'fee');
      // asked what goes unused (or a membership shows no orders): one question about one subscription, and no draft offer beside it,
      // so a "yes" can only mean "yes, I use it"
      const aboutUse = /use|using|waste|istemal|इस्तेमाल|बेकार|cancel|band kar|रद्द|बंद/i.test(text);
      const open = subscriptionsToConfirm(ctx.ds).map((x) => x.merchant); // not the ones they have already answered
      const ask = items.find(asks) ?? (aboutUse ? all.filter((x) => x.kind === 'subscription' && open.includes(x.merchant)).sort((a, b) => open.indexOf(a.merchant) - open.indexOf(b.merchant))[0] : undefined);
      const found = items.filter((x) => x !== ask), first = ask ? undefined : found[0];
      const onceOnly = (r.charged_once ?? []) as { merchant: string; amount: string }[], list = onceOnly.map((x) => `${x.merchant} (${x.amount})`).join(', ');
      const total = { // the yearly total counts only charges seen to repeat; one seen once is named beside it (D-153)
        hi: `${r.subscription_count ? `आपके ${r.subscription_count} सब्सक्रिप्शन पर साल में ${r.all_subscriptions_per_year} जाते हैं।` : onceOnly.length ? '' : 'आपके स्टेटमेंट में कोई सब्सक्रिप्शन नहीं दिखा।'}${onceOnly.length ? ` एक बार कटे: ${list}।` : ''} `.trimStart(),
        en: `${r.subscription_count ? `Your ${r.subscription_count} ${r.subscription_count === 1 ? 'subscription costs' : 'subscriptions cost'} ${r.all_subscriptions_per_year} a year.` : onceOnly.length ? '' : 'I see no subscriptions in your statements.'}${onceOnly.length ? ` Charged once so far: ${list}.` : ''} `.trimStart(),
      };
      answer = say(
        `${total.hi}${found.length ? `${found.slice(0, 3).map((x: any) => lkHi(x)).join('; ')}।` : ''}${ask ? ` स्टेटमेंट से पता नहीं चलता कि आप क्या इस्तेमाल करते हैं। ${ask.kind === 'subscription' ? `${ask.merchant} पर साल में ${ask.per_year} जाते हैं` : `${ask.what} (साल में ${ask.per_year})`}। अभी भी इस्तेमाल करते हैं?` : ''}${first ? ` क्या मैं ${first.merchant} के लिए ईमेल ड्राफ़्ट करूँ?` : ''}`, // eslint-disable-line @typescript-eslint/no-explicit-any
        `${total.en}${found.length ? `${found.slice(0, 3).map((x: any) => `${x.what} (${x.per_year ? `${x.per_year}/yr` : x.amount})`).join('; ')}.` : ''}${ask ? ` Your statements can’t show what you use. ${ask.kind === 'subscription' ? `${ask.merchant} costs ${ask.per_year} a year` : `${ask.what} (${ask.per_year}/yr)`}. Still using it?` : ''}${first ? ` Shall I draft the email about ${first.merchant}?` : ''}`); // eslint-disable-line @typescript-eslint/no-explicit-any
      if (ask) askedBySid.set(ctx.sid, ask.merchant);
      if (first) next = { tool: 'draft_email', input: { kind: hintToDraft(first.suggested_action), merchant: first.merchant } };
      break;
    }
    case 'advice': {
      const r = await call('advice_plan');
      const steps = (r.steps ?? []) as AdviceStep[];
      const todo = steps.filter((x) => x.status === 'todo');
      const [a, b] = todo.length ? todo : steps.filter((x) => x.status === 'review');
      answer = say(
        `सबसे पहले: ${a ? adviceHi(a) : 'कुछ ज़रूरी नहीं।'}${b ? ` उसके बाद: ${adviceHi(b)}` : ''} ${r.disclaimer}`,
        `First: ${a?.recommendation ?? 'nothing urgent.'}${b ? ` Then: ${b.recommendation}` : ''} ${r.disclaimer}`);
      break;
    }
    case 'unusual': {
      const r = await call('unusual_spending');
      const it = (r.items ?? []).slice(0, 3);
      answer = say(`ये खर्च अलग दिखे: ${it.map((x: any) => `${x.what}`).join('; ')}।`, `These stood out: ${it.map((x: any) => x.what).join('; ')}.`); // eslint-disable-line @typescript-eslint/no-explicit-any
      break;
    }
    case 'upcoming': {
      const r = await call('upcoming_dues');
      const all = (r.dues ?? []) as { what: string; amount: string; date: string; date_has_passed?: boolean }[], ahead = all.filter((x) => !x.date_has_passed), ds = ahead.slice(0, 4);
      const c = r.cashflow_until_salary, today = actionToday(ctx.ds), upto = d(r.as_of), behind = ahead.length < all.length;
      const card = ahead.find((x) => /card|कार्ड/i.test(x.what)) as { amount: string; date: string; note?: string } | undefined, offer = !!card;
      const old = behind || today > addDays(r.as_of, r.window_days), hasBank = ctx.ds.txns.some((t) => t.account.startsWith('bank:'));
      answer = ds.length
        ? say(`आने वाले भुगतान: ${ds.map((x) => `${d(x.date)} को ${x.what} ${x.amount}`).join(', ')}।${cashLine(c.dues_before_salary, c, r.as_of, today, behind, 'hi')}${offer ? ' क्या मैं कार्ड बिल का रिमाइंडर बना दूँ?' : ''}`,
          `Coming up: ${ds.map((x) => `${x.what} ${x.amount} on ${d(x.date)}`).join(', ')}.${cashLine(c.dues_before_salary, c, r.as_of, today, behind, 'en')}${offer ? ' Shall I make a reminder for the card bill?' : ''}`)
        : old
          ? say(`आपके स्टेटमेंट ${upto} तक के ही हैं, इसलिए मैं यहाँ नहीं बता सकता कि आगे क्या भरना है। नया स्टेटमेंट जोड़ें। जो बिल और EMI मुनीम को पता हैं, वे उधार टैब पर दिखते हैं।`,
            `Your statements stop at ${upto}, so I can't tell from them what is due next. Add a newer statement. The card bills and EMIs Munim knows about are on the Credit tab.`)
          : say(`आपके जोड़े हुए स्टेटमेंट (${upto} तक) में आगे का कोई भुगतान नहीं दिखता। जिस कार्ड बिल की तारीख़ निकल चुकी है, वह उधार टैब पर दिखता है।${hasBank ? '' : ' EMI और बैंक से कटने वाले बिल देखने के लिए बैंक स्टेटमेंट जोड़ें।'}`,
            `I can't see any payments coming up in the statements you added (up to ${upto}). A card bill already past its due date shows on the Credit tab.${hasBank ? '' : ' Add a bank statement to see EMIs and bills paid from your bank.'}`);
      if (card) next = { tool: 'create_reminder', input: { title: say(`क्रेडिट कार्ड बिल ${card.amount}`, `Pay credit card bill ${card.amount}`), date: remindOn(card.date, actionToday(ctx.ds)), notes: card.note ?? '' } };
      break;
    }
    case 'prepay': {
      const amount = parseAmountRupees(text) ?? 50000;
      const loanQ = /personal|पर्सनल|orbit/i.test(text) ? 'personal' : 'car';
      const r = await call('simulate_prepayment', { loan: loanQ, amount_rupees: amount });
      if (r.error) { answer = noPaper(ctx.ds, 'loan', ctx.lang) ?? r.error; break; }
      const alt = r.other_loans?.[0];
      answer = r.allowed_now
        ? say(`${loanHi(r.loan)} में ${r.prepay} अभी जमा करने से ब्याज में ${r.interest_saved} बचेंगे और ${r.months_saved} EMI कम होंगी। लेकिन सैलरी से पहले के भुगतानों के बाद खाते में ${r.balance_after_dues_and_prepayment} ही बचेंगे।${alt && !alt.allowed_now ? ` पर्सनल लोन में ${d(alt.allowed_from)} से पहले प्रीपेमेंट नहीं हो सकता।` : ''} क्या मैं सैलरी के बाद का प्लान सेव कर दूँ?`,
          `Prepaying ${r.prepay} on your ${r.loan} saves ${r.interest_saved} in interest and ${r.months_saved} EMIs. But after the dues before salary, your account would be left with ${r.balance_after_dues_and_prepayment}.${alt && !alt.allowed_now ? ` The other loan can't be part-prepaid until ${d(alt.allowed_from)}.` : ''} Shall I save a plan for just after salary?`)
        : say(`${loanHi(r.loan)} में ${d(r.allowed_from)} से पहले प्रीपेमेंट की इजाज़त नहीं है।`, `Your ${r.loan} can't be part-prepaid until ${d(r.allowed_from)}.`);
      if (r.allowed_now) next = { tool: 'save_prepayment_plan', input: { loan: loanQ, amount_rupees: amount, date: r.next_salary ?? '' } };
      break;
    }
    case 'negotiate':
    case 'loans': {
      const which = /personal|पर्सनल/i.test(text) ? 'personal' : /\bcar\b|कार(?=\s)/i.test(text) ? 'car' : /home|house|होम/i.test(text) ? 'home' : null; // the loan they named
      const seenOnly = noPaper(ctx.ds, 'loan', ctx.lang);
      if (seenOnly) { await call(intent === 'loans' ? 'loans_overview' : 'loan_negotiation'); answer = seenOnly; break; }
      const r = await call('loan_negotiation', which ? { loan: which } : {});
      if (!r.error && !r.offer && (intent === 'negotiate' || /\brate|interest|byaj|ब्याज|रेट/i.test(text))) { // no offer to compare with: say so, and offer the request that needs none
        answer = say(`${r.loan} वाला लोन ${r.rate} पर है। तुलना के लिए मेरे पास कोई दूसरा ऑफ़र नहीं है, इसलिए कम रेट से कितना बचेगा, यह नहीं बता सकता। आप फिर भी रेट कम करने को कह सकते हैं${r.credit_score ? `, और अपना क्रेडिट स्कोर ${r.credit_score} बता सकते हैं` : ''}। क्या मैं वह ईमेल ड्राफ़्ट करूँ?`,
          `Your ${r.loan} loan is at ${r.rate}. I have no other offer to compare it with, so I can’t say what a lower rate would save. You can still ask them to reduce it${r.credit_score ? ` and mention your credit score of ${r.credit_score}` : ''}. Shall I draft that request?`);
        next = { tool: 'draft_email', input: { kind: 'rate_reduction', ...(which ? { loan: which } : {}) } }; break;
      }
      if (r.error || !r.offer) { const o = await call('loans_overview'); answer = say(`आपकी कुल EMI ${o.total_emi_per_month} महीना है, आमदनी का ${o.emi_share_of_income}।`, `Your EMIs total ${o.total_emi_per_month} a month, ${o.emi_share_of_income} of income.`); break; }
      answer = say(
        `${String(r.offer).replace(' at ', ' का ')} वाला ऑफ़र है, पर लोन बदलने पर ${r.switch_costs.foreclosure_charge_incl_gst} फ़ोरक्लोज़र चार्ज लगेगा, तो ${String(r.switch_net_saving).startsWith('-') ? `उल्टा ${String(r.switch_net_saving).slice(1)} का नुकसान होगा` : `कुल फ़ायदा ${r.switch_net_saving} है`}${r.offer_expires_before_switch_allowed ? `, और ऑफ़र ${d(r.offer_valid_till)} को खत्म हो जाएगा` : ''}। बेहतर है ${r.loan.split('(')[1]?.replace(')', '') ?? 'अपने लेंडर'} से यही रेट माँगें, तो बिना फ़ीस ${r.if_current_lender_matches_rate.saving} बचेंगे। क्या मैं रेट कम करने का ईमेल ड्राफ़्ट करूँ?`,
        `${r.offer} looks cheaper, but switching costs ${r.switch_costs.foreclosure_charge_incl_gst} in foreclosure charges, so ${String(r.switch_net_saving).startsWith('-') ? `you'd lose ${String(r.switch_net_saving).slice(1)}` : `the net saving is ${r.switch_net_saving}`}${r.offer_expires_before_switch_allowed ? `, and the offer expires on ${d(r.offer_valid_till)}, before you're even allowed to foreclose` : ''}. Asking your current lender to match the rate saves ${r.if_current_lender_matches_rate.saving} with no fees. Shall I draft that request?`);
      next = { tool: 'draft_email', input: { kind: 'rate_reduction' } };
      break;
    }
    case 'audit': {
      const scope = /fund|mutual|\bsip\b|portfolio|holding|फंड|फ़ंड|म्यूचुअल|पोर्टफोलियो/i.test(text) ? 'funds' : /spend|spent|bank|card|statement|kharch|खर्च|कार्ड|बैंक|स्टेटमेंट/i.test(text) ? 'spending' : 'all';
      const r = await call('money_audit', { scope });
      const f = (r.findings ?? []) as { kind: string; what: string; costs_per_year: string | null; one_time_amount: string | null; fix: string }[];
      const amt = (x: (typeof f)[number]) => x.costs_per_year ? say(`${x.costs_per_year} सालाना`, `${x.costs_per_year} a year`) : x.one_time_amount ? x.one_time_amount : '';
      // a membership with no orders comes with its question, so no offer of help sits beside it and a "yes" can't mean both
      const top = f.slice(0, 3), asksFirst = top[0]?.kind === 'membership_no_orders';
      if (asksFirst) askedBySid.set(ctx.sid, leaks(ctx.ds).find((l) => l.kind === 'membership_no_orders')?.merchant ?? '');
      answer = !top.length
        ? say(`आपके ${scope === 'funds' ? 'फ़ंड' : scope === 'spending' ? 'खर्च' : 'पैसों'} में कुछ महँगा नहीं दिखा। जाँचा: ${(r.checked ?? []).join(', ')}।`, `Nothing costly stands out in your ${scope === 'funds' ? 'funds' : scope === 'spending' ? 'spending' : 'money'}. I checked ${(r.checked ?? []).join(', ')}.`)
        : say(`सबसे बड़े ${top.length}: ` + top.map((x, i) => `${i + 1}) ${x.what}${amt(x) ? ` (${amt(x)})` : ''}, ${x.fix}`).join('। ') + (asksFirst ? '।' : '। पहले वाले पर मदद करूँ?') + disc(),
          `The biggest ${top.length}: ` + top.map((x, i) => `${i + 1}) ${x.what}${amt(x) ? ` (${amt(x)})` : ''}: ${x.fix}`).join('. ') + (asksFirst ? '' : '. Want help with the first one?') + disc());
      break;
    }
    case 'calc': {
      const t = text.toLowerCase();
      const yrs = Number((t.match(/(\d+(?:\.\d+)?)\s*(saal|sal|years?|yrs?|साल|वर्ष)/) ?? [])[1]);
      const rate = Number((t.match(/(\d+(?:\.\d+)?)\s*%/) ?? [])[1]) || 12;
      const m = t.replace(/(\d+(?:\.\d+)?)\s*(saal|sal|years?|yrs?|साल|वर्ष|%)/g, ' ').match(/(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|लाख|k\b|thousand|hazaa?r|हज़ार|हजार)?/);
      const amount = m ? Number(m[1].replace(/,/g, '')) * (/lakh|lac|लाख/.test(m[2] ?? '') ? 1e5 : /k|thousand|hazaa?r|हज़ार|हजार/.test(m[2] ?? '') ? 1e3 : 1) : NaN;
      const every = /roz|daily|a day|per day|har din|every day|रोज़|रोज/.test(t) ? 'day' : /lump ?sum|ek baar|एक बार|\bonce\b/.test(t) ? 'once' : /yearly|a year|per year|har saal|हर साल/.test(t) ? 'year' : 'month';
      const r = await call('sip_calculator', { amount_rupees: amount, every, years: yrs, annual_return_pct: rate });
      const per = { day: say('रोज़', 'a day'), month: say('हर महीने', 'a month'), year: say('हर साल', 'a year'), once: say('एक बार', 'once') }[every];
      answer = r.error ? say('रक़म, कितनी बार और कितने साल, यह बताइए; जैसे "500 रोज़, 10 साल"।', 'Tell me the amount, how often and for how many years, like "₹500 a day for 10 years".')
        : say(`${r.amount} ${per}, ${r.years} साल, ${r.assumed_return_per_year_pct}% सालाना मानकर: करीब ${r.value_at_end} बनेंगे। आप डालेंगे ${r.you_put_in}, बढ़त ${r.growth}। रिटर्न तय नहीं होता, यह सिर्फ़ अंदाज़ा है।`,
          `${r.amount} ${per} for ${r.years} years, at an assumed ${r.assumed_return_per_year_pct}% a year: about ${r.value_at_end}. You'd put in ${r.you_put_in}; the growth is ${r.growth}. Returns aren't fixed, so this is an illustration.`);
      break;
    }
    case 'market': {
      const r = await call('portfolio_xray');
      answer = r.error ? say('अभी आपका म्यूचुअल फ़ंड स्टेटमेंट (CAS) नहीं जुड़ा। जोड़ने पर बता पाऊँगा कि गिरावट का आप पर क्या असर है।', 'I don’t have your mutual fund statement (CAS) yet. Add it and I can tell you what a fall means for you.')
        : r.your_return_per_year_pct === null || r.your_return_per_year_pct === undefined // no yearly figure yet: the value only, never "null%"
          ? say(`आपके फ़ंड ${r.value} के हैं। गिरावट आती-जाती है; असली सवाल यह है कि पैसा कब चाहिए। 3 साल के अंदर चाहिए तो वह हिस्सा इक्विटी में नहीं होना चाहिए।` + disc(),
            `Your funds are worth ${r.value}. Falls come and go; what matters is when you need the money. Money you need within 3 years shouldn’t be in equity.` + disc())
        : say(`आपके फ़ंड ${r.value} के हैं और शुरू से साल का ${r.your_return_per_year_pct}% कमाया है। गिरावट आती-जाती है; असली सवाल यह है कि पैसा कब चाहिए। 3 साल के अंदर चाहिए तो वह हिस्सा इक्विटी में नहीं होना चाहिए; लंबे लक्ष्य के लिए SIP चालू रखें।` + disc(),
          `Your funds are worth ${r.value} and have earned ${r.your_return_per_year_pct}% a year since you started. Falls come and go; what matters is when you need the money. Money you need within 3 years shouldn’t be in equity; for long goals, keep the SIPs going.` + disc());
      break;
    }
    case 'fraud':
      answer = fraud!;
      break;
    case 'picks':
      // D-051: no fund names in any mode; generic categories by horizon, the no-licence line, the education-only disclaimer
      answer = say(`${NO_LICENCE.hi} ${BY_HORIZON.hi}`, `${NO_LICENCE.en} ${BY_HORIZON.en}`) + disc();
      break;
    case 'learn':
      answer = say('यह सामान्य सवाल है; मैं आपके अपने स्टेटमेंट से जवाब देता हूँ, बिना AI के ऐसे सवाल नहीं समझा पाता। आपके डेटा से पूछिए, जैसे "मेरे फ़ंड में क्या गलत है?" या "इमरजेंसी फंड कितने महीने का है?"',
        'That’s a general question; I answer from your own statements and can’t explain it well without the AI. Ask about your data, like "Where am I wrong with my mutual funds?" or "How many months does my emergency fund cover?"');
      break;
    case 'private':
      answer = say('मैं PAN, आधार, खाता या कार्ड नंबर, पासवर्ड या आपका ईमेल कभी नहीं पढ़ता। मुनीम खाते और कार्ड के सिर्फ़ आख़िरी 4 अंक रखता है।',
        'I never read out PAN, Aadhaar, account or card numbers, passwords or your email. Munim keeps only the last 4 digits of an account or card.');
      break;
    case 'loanleft': {
      const o = await call('loans_overview'), seenOnly = noPaper(ctx.ds, 'loan', ctx.lang);
      if (seenOnly) { answer = seenOnly; break; }
      const loans = (o.loans ?? []) as { loan: string; lender: string; emi: string; emis_left: number; outstanding: string; ends: string }[];
      const pick = /car|कार/i.test(text) ? loans.filter((l) => /car/i.test(l.loan)) : /personal|पर्सनल/i.test(text) ? loans.filter((l) => /personal/i.test(l.loan)) : /home|ghar|घर|होम/i.test(text) ? loans.filter((l) => /home/i.test(l.loan)) : loans;
      const list = pick.length ? pick : loans;
      answer = !list.length ? say('आपके दस्तावेज़ों में कोई लोन नहीं मिला।', 'I don’t have any loan in your documents.')
        : say(list.map((l) => `${loanHi(l.loan)} (${l.lender}): ${l.outstanding} बाकी, ${l.emis_left} EMI बची हैं (EMI ${l.emi}), ${d(l.ends)} ${l.ends.slice(0, 4)} तक`).join('। ') + '।',
          list.map((l) => `Your ${l.loan} with ${l.lender}: ${l.outstanding} still to pay, ${l.emis_left} EMIs left at ${l.emi}, ending ${d(l.ends)} ${l.ends.slice(0, 4)}`).join('. ') + '.');
      break;
    }
    case 'overview': {
      const o = await call('money_overview');
      const all = ((o.months ?? []) as (Saved & { month: string; complete: boolean; true_spend: string; committed: string; savings_rate: string | null })[]);
      const m = all.filter((x) => x.complete).at(-1) ?? (hasBank(ctx.ds) ? undefined : all.at(-1)); // a card alone never makes a complete month
      const surplusQ = /surplus/i.test(text);
      answer = !m ? say('अभी कोई पूरा महीना नहीं है; एक पूरे महीने का स्टेटमेंट जोड़ें।', 'There’s no complete month yet; add a full month’s statement.')
        : !hasBank(ctx.ds) ? say(`${m.month} में कार्ड से ${m.true_spend} खर्च हुए। आमदनी और बचत बताने के लिए बैंक स्टेटमेंट चाहिए; उसे जोड़ें।`, `In ${m.month} you spent ${m.true_spend} on your card. To say what you earned and saved, I need your bank statement; add it.`)
        : !m.income ? say(`${unknownIncome(m, true)} खर्च ${m.true_spend} रहा।${alsoBills(m, true)}`, `${unknownIncome(m, false)} You spent ${m.true_spend}.${alsoBills(m, false)}`)
        : surplusQ && m.left_over ? say(`${m.month} में EMI, निवेश और सारे खर्च के बाद ${m.left_over} बचे।${put(m) ? ` ${m.invested} निवेश मिलाकर बचत ${m.saved} रही।` : ''}${billsLine(m, true)}${otherLine(m, true)}`, `In ${m.month} you had ${m.left_over} left over after EMIs, investments and all spending.${put(m) ? ` Counting the ${m.invested} you invested, you saved ${m.saved}.` : ''}${billsLine(m, false)}${otherLine(m, false)}`)
        : say(`${m.month} में आमदनी ${m.income}, खर्च ${m.true_spend}, तय भुगतान (जैसे EMI और निवेश) ${m.committed}। ${savedHi(m)}${m.saved ? `, यानी आमदनी का ${m.savings_rate}` : ''}।${billsLine(m, true)}${otherLine(m, true)}`,
          `In ${m.month} you earned ${m.income}, spent ${m.true_spend} and put ${m.committed} into fixed payments like EMIs and investments, so ${savedEn(m)}${m.saved ? `, ${m.savings_rate} of income` : ''}.${billsLine(m, false)}${otherLine(m, false)}`);
      break;
    }
    case 'claim': {
      const member = /papa|father|पापा|पिता/i.test(text) ? 'father' : /mummy|mother|maa|मम्मी|माँ/i.test(text) ? 'mother' : 'self';
      const condition = text;
      const r = await call('claim_helper', { member, condition, admission: /emergency|accident|इमरजेंसी|अचानक/i.test(text) ? 'emergency' : 'planned' });
      if (r.error) { answer = noPaper(ctx.ds, 'policy', ctx.lang) ?? r.error; break; }
      answer = r.covered_now === 'no'
        ? say(`ध्यान दें: ${r.waiting_ends ? `इस बीमारी पर वेटिंग पीरियड ${d(r.waiting_ends)} ${r.waiting_ends.slice(0, 4)} को खत्म होगा, तब तक क्लेम पास नहीं होगा।` : r.member_insured ? r.reasons.join(' ') : 'यह सदस्य पॉलिसी में नहीं है।'} रूम रेंट की सीमा ${r.room_rent_cap_per_day} प्रति दिन है। क्या मैं TPA को सूचना वाला ईमेल ड्राफ़्ट करूँ?`, `Heads up: ${r.reasons.join(' ')} The room-rent cap is ${r.room_rent_cap_per_day} a day. Shall I draft the intimation to the TPA anyway?`)
        : say(`${r.member === 'father' ? 'पापा' : r.member === 'mother' ? 'मम्मी' : 'आप'} पॉलिसी में कवर हैं। ${r.intimate_within_hours} घंटे के अंदर ${r.tpa} को बताना होगा, हेल्पलाइन ${r.helpline}। रूम रेंट सीमा ${r.room_rent_cap_per_day} प्रति दिन, को-पे ${r.copay}। क्या मैं क्लेम सूचना ईमेल ड्राफ़्ट करूँ?`, `${r.member === 'self' ? 'You are' : `Your ${r.member} is`} covered. Inform ${r.tpa} within ${r.intimate_within_hours} hours on ${r.helpline}. Room-rent cap ${r.room_rent_cap_per_day} a day, co-pay ${r.copay}. Shall I draft the claim intimation?`);
      next = { tool: 'draft_email', input: { kind: 'claim_intimation', member, condition, admission: r.intimate_within_hours === 24 ? 'emergency' : 'planned' } };
      break;
    }
    case 'insurance': {
      const r = await call('insurance_overview');
      if (r.not_checked) { answer = noPaper(ctx.ds, 'policy', ctx.lang)!; break; }
      const endow = (r.policies ?? []).find((p: any) => p.projected_return_from_insurer_illustration); // eslint-disable-line @typescript-eslint/no-explicit-any
      answer = say(
        `बीमा पर साल में ${r.total_premium_per_year} जाते हैं, आमदनी का ${r.premium_share_of_income}। टर्म कवर ${r.term_cover} है, यानी सालाना आमदनी का ${r.term_cover_times_annual_income} गुना।${endow ? ` ${endow.insurer} की पॉलिसी पर ${endow.premium_per_year} सालाना जाता है; उसकी अपनी इलस्ट्रेशन के हिसाब से सालाना रिटर्न ${irrRange(endow.projected_return_from_insurer_illustration, true)} बनता है।` : ''}`,
        `You pay ${r.total_premium_per_year} a year on insurance, ${r.premium_share_of_income} of income. Term cover is ${r.term_cover}, ${r.term_cover_times_annual_income} times annual income.${endow ? ` The ${endow.insurer} plan costs ${endow.premium_per_year} a year; by its own illustration that works out to ${irrRange(endow.projected_return_from_insurer_illustration)} a year.` : ''}`);
      break;
    }
    case 'credit': {
      const r = await call('credit_health');
      if (r.not_checked) {
        const use = r.card_use?.[0]?.last_bill_as_share_of_limit;
        answer = say(`आपका क्रेडिट स्कोर अभी जाँचा नहीं; मुनीम अभी क्रेडिट रिपोर्ट नहीं पढ़ सकता।${use ? ` आपके कार्ड स्टेटमेंट में दिखता है कि पिछला बिल लिमिट का ${use} था।` : ''} हर क्रेडिट ब्यूरो साल में एक बार आपकी पूरी रिपोर्ट मुफ़्त देता है।`,
          `Your credit score is not checked yet; Munim can’t read credit reports for now.${use ? ` Your card statement does show the last bill was ${use} of your limit.` : ''} Each credit bureau gives you one full report free every year.`);
        break;
      }
      answer = say(
        `क्रेडिट स्कोर ${r.score} है, पहले ${r.previous_score} था। कारण: कार्ड यूटिलाइज़ेशन ${r.utilisation_previous} से बढ़कर ${r.utilisation_on_report} हुआ और ${r.enquiries_last_90_days.length} नई इंक्वायरी हुईं। अगला कार्ड बिल स्टेटमेंट डेट से पहले भर दें। क्या मैं रिमाइंडर लगा दूँ?`,
        `Your credit score is ${r.score}, down from ${r.previous_score}. Card utilisation went from ${r.utilisation_previous} to ${r.utilisation_on_report}, plus ${r.enquiries_last_90_days.length} new enquiries. Paying the card before the statement date lowers what's reported. Shall I set a reminder?`);
      const nextStmt = r.latest_statement_date ? prevDay(addMonths(r.latest_statement_date, 1)) : null;
      if (nextStmt) next = { tool: 'create_reminder', input: { title: say('कार्ड बिल स्टेटमेंट डेट से पहले भरें', 'Pay card before statement date'), date: nextStmt } };
      break;
    }
    case 'portfolio': {
      const r = await call('portfolio_xray');
      if (r.error) { answer = say('अभी आपका म्यूचुअल फ़ंड स्टेटमेंट (CAS) नहीं जुड़ा है।', 'Your mutual fund statement (CAS) is not added yet.'); break; }
      const t = r.tax_free_gains, pl = t.plan, g = r.regular_plans, sold = t.status === 'not_checked_yet', unread = t.reason === 'unread'; // sold: units sold this year, so what's left of the limit isn't known
      const limitHi = sold ? `इस साल की टैक्स-फ़्री लिमिट कितनी बची है, यह अभी जाँचा नहीं, ${unread ? 'जाँचने के लिए अपना CAS फिर से जोड़ें' : 'क्योंकि आपने इस साल फ़ंड बेचे या बदले हैं'}` : `इस साल ${t.limit_left_this_year} तक का लंबी अवधि का फ़ायदा टैक्स-फ़्री है`;
      const limitEn = sold ? `how much of this year’s tax-free limit is left is not checked yet${unread ? '; add your CAS again to check' : ', because you’ve sold or switched funds this year'}` : `up to ${t.limit_left_this_year} of long-term gains is tax-free this year`;
      // pl is null outside demo/internal/advised (no named-fund plan)
      const funds = pl ? (pl.funds as string[]).join(', ') : '';
      if (/direct|regular|switch|commission|fee|डायरेक्ट|रेगुलर|फ़ीस|फीस/i.test(text)) {
        answer = pl
          ? say(`रेगुलर प्लान पर करीब ${g.extra_fees_per_year_estimate} सालाना ज़्यादा फ़ीस जा रही है। एक साल से पुराने ${pl.move_to_direct_value} के यूनिट उसी फ़ंड के डायरेक्ट प्लान में ले जाने पर ${pl.gains_booked} का फ़ायदा टैक्स-फ़्री सीमा में बुक होगा, यानी अभी कोई टैक्स नहीं, और हर साल करीब ${pl.fees_saved_per_year} बचेंगे (${funds})। एक साल से नए यूनिट पर 20% टैक्स और एग्ज़िट लोड लग सकता है, उन्हें अभी रहने दें।`,
            `Regular plans cost you about ${g.extra_fees_per_year_estimate} a year in extra fees. Moving ${pl.move_to_direct_value} of units older than a year to the direct plan of the same funds (${funds}) books ${pl.gains_booked} of gains inside the tax-free limit, so no tax now, and saves about ${pl.fees_saved_per_year} a year. Units under a year old would be taxed at 20% and may carry an exit load, so leave those for now.`)
          : say(`रेगुलर प्लान पर करीब ${g.extra_fees_per_year_estimate} सालाना ज़्यादा फ़ीस जा रही है। उसी फ़ंड का डायरेक्ट प्लान सस्ता होता है। बदलने का मतलब है बेचना और फिर खरीदना: एक साल से नए यूनिट पर 20% टैक्स और एग्ज़िट लोड लग सकता है, और ${limitHi}। इन बातों को तौलिए; मुनीम के पास अभी निवेश सलाहकार का लाइसेंस नहीं है।`,
            `Regular plans cost you about ${g.extra_fees_per_year_estimate} a year in extra fees; the direct plan of the same fund costs less. Switching means selling and buying again: units under a year old would be taxed at 20% and may carry an exit load, and ${limitEn}. Weigh these facts; Munim can’t name funds since it doesn’t have an investment adviser licence yet.`);
      } else if (pl && /should|what (do|to)|kya kar|क्या कर|सलाह|advice|suggest/i.test(text)) {
        // test mode (named plan allowed): one decisive plan, numbers straight from the tool
        answer = say(`दो काम कीजिए। पहला, 31 मार्च से पहले ${funds} के एक साल से पुराने ${pl.move_to_direct_value} के यूनिट उसी फ़ंड के डायरेक्ट प्लान में ले जाइए: ${pl.gains_booked} का फ़ायदा टैक्स-फ़्री बुक होगा और हर साल करीब ${pl.fees_saved_per_year} फ़ीस बचेगी। दूसरा, हर महीने रेगुलर प्लान में जा रही ${g.sip_into_regular_per_month} की SIP उसी फ़ंड के डायरेक्ट प्लान में भेजिए।`,
          `Do two things. First, before 31 March, move ${pl.move_to_direct_value} of units older than a year in ${funds} to the direct plan of the same funds: that books ${pl.gains_booked} of gains tax-free and saves about ${pl.fees_saved_per_year} a year in fees. Second, send the ${g.sip_into_regular_per_month} a month that goes into regular plans to the direct plan of the same funds instead.`);
      } else if (/\bfd\b|fixed deposit|beat|better than|एफडी|एफ़डी/i.test(text)) {
        answer = say(`आपके पैसे ने साल का ${r.your_return_per_year_pct}% कमाया। उन्हीं तारीख़ों पर 7% की FD में डालते तो आज ${r.more_than_7pct_fd_before_tax} कम होते (टैक्स से पहले)।`,
          `Your money earned ${r.your_return_per_year_pct}% a year. The same amounts in a 7% FD on the same dates would be worth ${r.more_than_7pct_fd_before_tax} less today, before tax.`);
      } else if (/tax|harvest|book|ltcg|टैक्स/i.test(text)) {
        answer = unread
          ? say('फ़ंड पर कितना टैक्स बच सकता है, यह अभी जाँचा नहीं। Invest में अपना CAS फिर से जोड़ें, फिर मुनीम देख पाएगा कि आपने इस साल फ़ंड बेचे या नहीं।',
            'The tax you may save on funds is not checked yet. Add your CAS again on Invest, and Munim can check whether you’ve sold funds this year.')
          : sold
          ? say(`फ़ंड पर कितना टैक्स बच सकता है, यह अभी जाँचा नहीं: आपने इस साल फ़ंड बेचे या बदले हैं, इसलिए ${t.yearly_limit} की सालाना टैक्स-फ़्री लिमिट का कुछ या पूरा हिस्सा इस्तेमाल हो चुका हो सकता है। मुनीम अभी यह नहीं निकाल सकता कि कितना।`,
            `The tax you may save on funds is not checked yet: you’ve sold or switched funds this year, so part or all of the ${t.yearly_limit} yearly tax-free limit may already be used. Munim can’t work out how much yet.`)
          : pl
          ? say(`इस साल ${t.limit_left_this_year} तक का लंबी अवधि का फ़ायदा टैक्स-फ़्री है, ${t.days_left} दिन बाकी (31 मार्च)। अभी बुक करने से बाद में ${t.future_tax_saved_if_booked} टैक्स कम लगेगा। सबसे आसान तरीका: ${funds} के पुराने यूनिट उसी फ़ंड के डायरेक्ट प्लान में ले जाइए।`,
            `You can book up to ${t.limit_left_this_year} of long-term gains tax-free this year, with ${t.days_left} days left (31 March). Booking now means ${t.future_tax_saved_if_booked} less tax later. The simplest way: move older units of ${funds} to the direct plan of the same funds.`)
          : say(`इस साल ${t.limit_left_this_year} तक का लंबी अवधि का फ़ायदा टैक्स-फ़्री है (31 मार्च तक, ${t.days_left} दिन बाकी), और आपके पास ${t.long_term_gains_available} का लंबी अवधि का फ़ायदा है।`,
            `Up to ${t.limit_left_this_year} of long-term gains is tax-free this financial year (until 31 March, ${t.days_left} days left), and you hold ${t.long_term_gains_available} of long-term gains.`);
      } else {
        answer = say(`आपके ${r.value} ने साल का ${r.your_return_per_year_pct}% कमाया, 7% FD से ${r.more_than_7pct_fd_before_tax} ज़्यादा। ${sold ? `${limitHi}।` : `31 मार्च से पहले ${t.limit_left_this_year} तक का फ़ायदा टैक्स-फ़्री बुक कर सकते हैं।`} रेगुलर प्लान की फ़ीस करीब ${g.extra_fees_per_year_estimate} सालाना है।`,
          `Your ${r.value} earned ${r.your_return_per_year_pct}% a year, ${r.more_than_7pct_fd_before_tax} more than a 7% FD. ${sold ? `${limitEn[0].toUpperCase()}${limitEn.slice(1)}.` : `You can book up to ${t.limit_left_this_year} of gains tax-free before 31 March.`} Regular-plan fees cost about ${g.extra_fees_per_year_estimate} a year.`);
      }
      break;
    }
    case 'invest': {
      const r = await call('emergency_fund');
      if (r.months_covered === null) { // no bank statement, or no full month of essential spending yet: no "fill it first" without a figure (never "null months")
        answer = say(`आपका इमरजेंसी फ़ंड कितना चाहिए, यह एक पूरे महीने का बैंक स्टेटमेंट मिलने पर बता पाऊँगा। तब तक: ${BY_HORIZON.hi}`, `I can tell how big your emergency fund should be once I have a bank statement covering a full month. Until then: ${BY_HORIZON.en}`) + disc();
        break;
      }
      const full = Number(r.months_covered) >= Number(r.target_months), unread = !ctx.ds.loans.length || !ctx.ds.policies.length;
      if (full && unread) await call('advice_plan'); // the 12% rule it quotes comes from there
      answer = full
        ? say(`इमरजेंसी फ़ंड पूरा है। ${unread ? `${UNCHECKED_FIRST.hi} उसके बाद: ` : ''}${BY_HORIZON.hi}`, `Your emergency fund is full. ${unread ? `${UNCHECKED_FIRST.en} After that: ` : ''}${BY_HORIZON.en}`) + disc()
        : say(`पहले इमरजेंसी फ़ंड पूरा कीजिए: अभी ${r.months_covered} महीने का है, लक्ष्य ${r.target_months} महीने, ${r.gap} बाकी। तब तक हर महीने की रक़म RD या लिक्विड फ़ंड में रखें। उसके बाद: ${BY_HORIZON.hi}`,
            `Fill your emergency fund first: it covers ${r.months_covered} months against a ${r.target_months}-month target, ${r.gap} to go. Until then, put the monthly amount in a recurring deposit or a liquid fund. After that: ${BY_HORIZON.en}`) + disc();
      break;
    }
    case 'sip': {
      // "Is my SIP habit good enough for my age?" (23 Dec): the no-AI answer used to be the general help line, which never
      // mentioned the fund statement. Facts the engine has; no verdict on "enough", which needs goals and income.
      const r = await call('portfolio_xray');
      const plan = await call('advice_plan'); const sipNow = plan.steps?.find((x: { step: string }) => x.step === 'invest_surplus')?.numbers?.current_sip as string | undefined;
      const perMonth = sipNow && sipNow !== '₹0' ? say(`आपके बैंक स्टेटमेंट के हिसाब से पिछले महीने ${sipNow} निवेश में गए। `, `Your bank statement shows ${sipNow} going into investments last month. `) : '';
      if (r.error) { answer = perMonth + say('आपका म्यूचुअल फ़ंड स्टेटमेंट (CAS) अभी नहीं जुड़ा; जोड़ने पर बता पाऊँगा कि आपकी SIP कैसी चल रही है।', 'I don’t have your mutual fund statement (CAS) yet; add it and I can tell you how your SIPs are doing.'); break; }
      const si = r.sip_habit?.sip_instalments;
      const grown = si && si.grown_per_year_pct !== null ? say(`SIP की किस्तों में लगाए ${si.put_in} अब ${si.worth_now} हैं, यानी अब तक साल का ${si.grown_per_year_pct}% बढ़े। `, `The ${si.put_in} you put in through SIP instalments is worth ${si.worth_now} now: it has grown ${si.grown_per_year_pct}% a year so far. `)
        : r.your_return_per_year_pct !== null && r.your_return_per_year_pct !== undefined ? say(`आपके फ़ंड ${r.value} के हैं और अब तक साल का ${r.your_return_per_year_pct}% बढ़े हैं। `, `Your funds are worth ${r.value} and have grown ${r.your_return_per_year_pct}% a year so far. `)
        : say(`आपके फ़ंड ${r.value} के हैं। `, `Your funds are worth ${r.value}. `); // no dated purchases in the statement: the value only, never "null%"
      answer = perMonth + grown + say('यह काफ़ी है या नहीं, यह आपके लक्ष्य और आमदनी पर निर्भर है, जो मेरे पास नहीं हैं।', 'Whether that is enough depends on your goals and income, which I don’t have.');
      break;
    }
    case 'emergency': {
      const r = await call('emergency_fund'); const b = r.starter_buffer;
      if (!r.bank_statement_added) { // no bank statement: nothing to measure, and never "₹0 (your bank balance)"
        answer = say('अभी कोई बैंक स्टेटमेंट नहीं जुड़ा, इसलिए मैं आपका इमरजेंसी फ़ंड या शुरुआती बफ़र नहीं निकाल सकता। बैंक स्टेटमेंट जोड़िए।', 'I don’t have a bank statement yet, so I can’t work out your emergency fund or starter buffer. Add a bank statement.');
        break;
      }
      if (/buffer|बफ़?र/i.test(text) && b) { // the starter buffer: the bank balance alone against 1 month of essentials (D-112)
        answer = b.full === null ? say(`शुरुआती बफ़र में ${b.saved} हैं (आपका बैंक बैलेंस)। एक पूरे महीने का ज़रूरी खर्च दिखते ही लक्ष्य दिखेगा।`, `Your starter buffer holds ${b.saved} (your bank balance). The target appears once Munim sees a full month of essential spending.`)
          : b.full ? say(`शुरुआती बफ़र पूरा है: बैंक में ${b.saved} हैं, लक्ष्य 1 महीने का ज़रूरी खर्च (${b.target}) था।`, `Your starter buffer is full: ${b.saved} in the bank against 1 month of essentials (${b.target}).`)
          : say(`शुरुआती बफ़र: 1 महीने के ज़रूरी खर्च (${b.target}) में से बैंक में ${b.saved} हैं, ${b.gap} बाकी।`, `Your starter buffer: ${b.saved} in the bank against 1 month of essentials (${b.target}), ${b.gap} to go.`);
        break;
      }
      answer = r.months_covered === null // no full month of essential spending yet: no target, so never "null months"
        ? say(`आपके इमरजेंसी फ़ंड में ${r.have} हैं। एक पूरे महीने का ज़रूरी खर्च दिखते ही ${r.target_months} महीने का लक्ष्य दिखेगा।`, `Your emergency fund holds ${r.have}. The ${r.target_months}-month target appears once Munim sees a full month of essential spending.`)
        : say(`आपका इमरजेंसी फ़ंड ${r.have} है, यानी ${r.months_covered} महीने के ज़रूरी खर्च। लक्ष्य ${r.target_months} महीने (${r.target}) का है, ${r.gap} बाकी।`, `Your emergency fund is ${r.have}, about ${r.months_covered} months of essentials. The target is ${r.target_months} months (${r.target}), so ${r.gap} to go.`);
      if (r.credit_risk_funds_not_counted) answer += say(` क्रेडिट रिस्क फ़ंड के ${r.credit_risk_funds_not_counted.amount} इसमें नहीं गिने, क्योंकि उनकी कीमत गिर सकती है।`, ` That leaves out ${r.credit_risk_funds_not_counted.amount} in credit risk funds, which can fall in value.`);
      if (r.card_bills_in_essentials_per_month && r.months_covered !== null) answer += say(` इसमें ${r.card_bills_in_essentials_per_month.amount} महीने के कार्ड बिल पूरे गिने हैं, जब तक कार्ड का स्टेटमेंट न जुड़े।`, ` That counts your card bills in full, ${r.card_bills_in_essentials_per_month.amount} a month, until you add the card’s statement.`);
      break;
    }
    case 'remind': {
      const r = await call('upcoming_dues');
      const dues = (r.dues ?? []) as { what: string; amount: string; date: string; kind?: string }[];
      const kindWanted = /card|कार्ड/i.test(text) ? /card|कार्ड/i : /emi|loan|लोन/i.test(text) ? /emi|किस्त|लोन/i : /premium|insurance|bima|बीमा|प्रीमियम/i.test(text) ? /premium|प्रीमियम|बीमा/i : null;
      const named = dues.find((x) => x.what.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && text.toLowerCase().includes(w)));
      const askedDate = dayMonth(text, String(r.as_of ?? ''));
      if (!kindWanted && !named && askedDate) { // "remind me on 31 Oct" without saying what: ask, don't guess a bill
        answer = say(`${d(askedDate)} को किस बात का रिमाइंडर लगाऊँ?`, `What should I remind you about on ${d(askedDate)}?`);
        break;
      }
      const now = actionToday(ctx.ds), ahead = dues.filter((x) => x.date >= now); // the sample's bills, or an old statement's, can be behind today
      const first = (kindWanted ? ahead.find((x) => kindWanted.test(x.what)) : undefined) ?? (named && named.date >= now ? named : undefined) ?? (kindWanted || named ? undefined : ahead[0]);
      const gone = first ? undefined : (kindWanted ? dues.find((x) => kindWanted.test(x.what)) : named) ?? dues[0];
      if (first) { const a = await call('create_reminder', { title: `${first.what} ${first.amount}`, date: remindOn(first.date, now) }); answer = a.error ? say(`${first.what} की तारीख़ आज ही है और दिन लगभग खत्म है, इसलिए रिमाइंडर नहीं बनाया।`, `${first.what} is due today and the day is almost over, so I haven't made a reminder.`) : say(`${first.what} के लिए ${d(a.date)} का रिमाइंडर नीचे है। इसे अपने कैलेंडर में सेव करें, तभी वह याद दिलाएगा।`, `Your reminder for ${first.what}, for ${d(a.date)}, is below. Save it to your calendar so it can alert you.`); }
      else if (gone) answer = say(`${gone.what} की तारीख़ ${d(gone.date)} थी, जो निकल चुकी है, इसलिए रिमाइंडर नहीं बनाया।`, `${gone.what} was due on ${d(gone.date)}, which has passed, so I haven't made a reminder.`);
      else answer = say('कोई आने वाला भुगतान नहीं मिला।', 'No upcoming dues found.');
      break;
    }
    case 'goal': {
      // D-143: when the first amount is due, and that what is left over is after EMIs and investments
      const goalPay = (r: Record<string, unknown>, h: boolean) => r.monthly_needed
        ? (h ? `${d(String(r.first_instalment_on))} से हर महीने की 1 तारीख़ को ${r.monthly_needed} अलग रखें, कुल ${r.instalments} बार।` : `Put aside ${r.monthly_needed} on the 1st of each month, ${r.instalments} times, starting ${d(String(r.first_instalment_on))}.`)
        : (h ? `${d(String(r.put_aside_on))} को ${r.one_amount} एक बार में अलग रखें।` : `Put aside ${r.one_amount} in one go, on ${d(String(r.put_aside_on))}.`);
      const goalLeft = (r: Record<string, unknown>, h: boolean) => { const left = r.left_each_month_after_spending_emis_and_investments, short = r.short_each_month_after_spending_emis_and_investments;
        return short ? (h ? ` अभी खर्च, EMI और निवेश के बाद हर महीने औसतन ${short} कम पड़ते हैं।` : ` Right now, after spending, EMIs and investments, you are short by ${short} a month on average.`)
          : left ? (h ? ` अभी खर्च, EMI और निवेश के बाद हर महीने औसतन ${left} बचते हैं।` : ` Right now, after spending, EMIs and investments, you have ${left} left a month on average.`) : ''; };
      // a question about a goal already saved ("what's my goal?", "मेरा लक्ष्य क्या है?") is not a request to create one (red team mem-order, 16 Nov)
      if (!answering && !parseAmountRupees(text) && /\b(?:what|which|show|tell|kya|kitna)\b|क्या|कितना|कौन|बताओ|बताइए/i.test(text)) {
        answer = say('आपके सहेजे हुए लक्ष्य निवेश टैब पर दिखते हैं।', 'Saved goals show on the Invest tab.'); break;
      }
      if (/(?:^|\s)[-−]₹?\d|(?<![\d.,])₹?\s*0+(?![\d.,])/.test(text)) { answer = say('रकम ₹0 से ज़्यादा होनी चाहिए। जैसे: ₹50,000 का लक्ष्य बनाओ।', 'The amount has to be more than ₹0. For example: save ₹50,000 for a trip.'); break; }
      // the date is the user's own, never one Munim picked (D-158): without it, or the amount, ask, and take the reply as the rest
      const asOf = (await call('upcoming_dues', { days: 1 })).as_of as string;
      const now = actionToday(ctx.ds), from = now > asOf ? now : asOf;
      const when = goalDate(text, from), held = answering ? pending!.input : {};
      const amount = parseAmountRupees(when ? text.replace(when.words, ' ') : text) ?? (held.target_rupees as number | undefined), by = when?.date ?? (held.by_date as string | undefined);
      if (!amount || !by) {
        next = { tool: 'create_savings_goal', input: { ...(amount ? { target_rupees: amount } : {}), ...(by ? { by_date: by } : {}) } };
        const eg = d(addMonths(from, 6)); if (amount) results.push({ asked_for: inrRupees(amount) }); // the user's own figure, said back
        answer = amount ? say(`${inrRupees(amount)} आपको कब तक चाहिए? तारीख़ बताएँ, जैसे "${eg} तक"।`, `By when do you need the ${inrRupees(amount)}? Give me a date, like "by ${eg}".`)
          : by ? say('कितनी रकम जोड़नी है? जैसे ₹50,000।', 'How much do you want to save? For example, ₹50,000.')
          : say(`कितनी रकम, और कब तक? जैसे "₹50,000, ${eg} तक"।`, `How much, and by when? For example, "₹50,000 by ${eg}".`);
        break;
      }
      const far = (iso: string) => (iso > addMonths(from, 11) ? `${d(iso)} ${iso.slice(0, 4)}` : d(iso)); // the year too, unless it can only be the next one
      const r = await call('create_savings_goal', { name: say('बचत लक्ष्य', 'Savings goal'), target_rupees: amount, by_date: by });
      answer = r.error ? say('लक्ष्य नहीं बन पाया। रकम और आगे की कोई तारीख़ बताएँ।', 'I couldn’t save that goal. Tell me the amount and a date that is still ahead.') : say(`लक्ष्य बना दिया: ${r.target}, ${far(r.by)} तक। ${goalPay(r, true)}${goalLeft(r, true)}`, `Goal created: ${r.target} by ${far(r.by)}. ${goalPay(r, false)}${goalLeft(r, false)}`);
      break;
    }
  }
  // an offer already made in this chat isn't made again, and a later "ok" can't run one that wasn't shown (D-178)
  const once = dropRepeatOffers(answer, history, ctx.lang);
  if (once !== answer) { if (next && offeredKinds(once).length < offeredKinds(answer).length) next = null; answer = once; }
  pendingBySid.set(ctx.sid, next);
  // advice switched on (D-066): every answer carries the honest not-registered line, not just the recommendations
  if (ctx.adviceMode === 'private' && !answer.includes(DISCLAIMER.private[ctx.lang])) answer = `${answer} ${DISCLAIMER.private[ctx.lang]}`;
  return { answer, lang: ctx.lang, trace, actions, check: checkNumbers(answer, results), engine: 'offline', ms: Date.now() - t0 };
}

/** A question only a loan paper or a policy answers, when Munim has none (it can't read them yet): what the statements show, and that
 *  the rest is not checked. Null when there is a paper (D-186). */
function noPaper(ds: ToolCtx['ds'], kind: 'loan' | 'policy', lang: 'hi' | 'en' = 'en'): string | null {
  if (kind === 'loan') {
    if (ds.loans.length) return null;
    const { seenEmis: seen, monthlyEmi } = creditPicture(ds);
    const list = seen.map((e) => (lang === 'hi' ? `${e.payee} को ${inr(e.amount)}` : `${inr(e.amount)} to ${e.payee}`)).join(lang === 'hi' ? ' और ' : ' and ');
    return lang === 'hi'
      ? `${seen.length ? `बैंक स्टेटमेंट में हर महीने ${list} की EMI दिखती है${seen.length > 1 ? `, कुल ${inr(monthlyEmi)}` : ''}। ` : ''}ब्याज दर, कितना बाकी है और पहले चुकाने का चार्ज अभी जाँचा नहीं, क्योंकि मुनीम अभी लोन के कागज़ नहीं पढ़ सकता। यह आपके लेंडर के ऐप या लोन स्टेटमेंट में मिलेगा।`
      : `${seen.length ? `Your bank statement shows EMIs of ${list} every month${seen.length > 1 ? `, ${inr(monthlyEmi)} in all` : ''}. ` : ''}The rate, what is left to pay and any prepayment charge are not checked yet, because Munim can’t read loan papers for now. Your lender’s app or loan statement shows them.`;
  }
  if (ds.policies.length) return null;
  const paid = insurerPayments(ds).slice(0, 3).map((x) => (lang === 'hi' ? `${x.paid_to} को ${inr(x.total)}` : `${inr(x.total)} to ${x.paid_to}`)).join(', ');
  return lang === 'hi'
    ? `आपका बीमा कवर अभी जाँचा नहीं; मुनीम अभी पॉलिसी के कागज़ नहीं पढ़ सकता।${paid ? ` आपके स्टेटमेंट में ये प्रीमियम दिखते हैं: ${paid}।` : ''} क्या कवर है, यह पॉलिसी के कागज़ या बीमा कंपनी की हेल्पलाइन से पता चलेगा।`
    : `Your cover is not checked yet; Munim can’t read insurance policies for now.${paid ? ` Your statements do show premiums paid: ${paid}.` : ''} The policy document or the insurer’s helpline will tell you what is covered.`;
}

type AdviceStep = { step: string; status: string; finding: string; recommendation: string; numbers: Record<string, string | number | null> };
/** Hindi wording for each advice step, filled only with numbers from the advice_plan result. */
function adviceHi(s: AdviceStep): string {
  const n = s.numbers;
  switch (s.step) {
    case 'cash_flow': if (n.average_monthly_shortfall_after_spending_emis_and_investments) return `पिछले ${n.months_checked} महीनों में खर्च, EMI और निवेश के बाद हर महीने औसतन ${n.average_monthly_shortfall_after_spending_emis_and_investments} कम पड़े; बड़े खर्च पहले से प्लान करें।`;
      return `पिछले ${n.months_checked} महीनों में हर महीने औसतन ${n.average_monthly_left_over_after_spending_emis_and_investments} बचे रहे; बड़े खर्च पहले से प्लान करें।`;
    case 'card_debt': return 'क्रेडिट कार्ड का पूरा बिल हर महीने भरें; कार्ड का ब्याज सबसे महंगा कर्ज़ है।';
    case 'high_interest_loans': return n.personal_prepay_allowed_from
      ? `पर्सनल लोन (${n.personal_rate_pct}%) में ${spokenDate(String(n.personal_prepay_allowed_from), 'hi')} से पहले प्रीपेमेंट नहीं हो सकता; तब तक ${n.personal_lender ?? 'लेंडर'} से ${n.offer_rate_pct ? `${n.offer_rate_pct}% ` : 'कम '}रेट माँगिए और बची रकम इमरजेंसी फ़ंड या ${n.best_prepay_now === 'car loan' ? 'कार लोन' : 'दूसरे लोन'} में डालिए।`
      : 'सबसे महंगा लोन पहले चुकाइए।';
    case 'emergency_fund': return `इमरजेंसी फ़ंड ${n.months_now} महीने का है; लक्ष्य ${n.target_months} महीने, यानी ${n.target_amount}।`;
    case 'health_cover': if (n.members === undefined) return 'आपके दस्तावेज़ों में कोई हेल्थ पॉलिसी नहीं मिली; निवेश से पहले परिवार के लिए हेल्थ कवर देख लीजिए।';
      if (!n.members_near_copay) return s.status === 'done' ? 'हेल्थ कवर मौजूद है।' : 'अपने हेल्थ कवर की शर्तें एक बार देख लीजिए।';
      return 'माता-पिता 60 के करीब हैं; को-पे शुरू होने से पहले सुपर टॉप-अप या अलग सीनियर कवर देख लीजिए।';
    case 'life_cover': return `टर्म कवर आमदनी का ${n.times_income} गुना है; इसे ${n.rule_times} गुना की ओर बढ़ाने पर विचार करें।`;
    case 'savings_policies': return 'एंडोमेंट पॉलिसी पर फ़ैसले से पहले बीमा कंपनी से सरेंडर और पेड-अप वैल्यू पूछिए।';
    case 'invest_surplus': return `${n.steps_not_checked && !n.steps_to_fix_first ? `${UNCHECKED_FIRST.hi} उसके बाद ` : ''}बची रकम लक्ष्य के हिसाब से लगाइए: 3 साल से कम के लिए FD या लिक्विड फ़ंड, 3 से 7 साल के लिए हाइब्रिड या डेट फ़ंड, 7 साल से ज़्यादा के लिए SIP से इक्विटी फ़ंड।`;
    default: return s.recommendation;
  }
}
function irrRange(xs: string[], hi = false): string {
  const n = xs.map((x) => x.match(/-?[\d.]+%/)?.[0]).filter(Boolean);
  return n.length > 1 ? `${n[0]} ${hi ? 'से' : 'to'} ${n[n.length - 1]}` : n[0] ?? '';
}
function hintToDraft(h: string): string {
  return h === 'cancel_and_refund' ? 'refund_request' : h === 'dispute' ? 'dispute_charge' : h === 'ask_waiver' ? 'fee_waiver' : 'cancel_subscription';
}
function merchantOf(what: string) { return what.split(/[: ]/)[0]; }
/** A subscription Munim can only ask about: the statements don't show whether it is used (D-146). */
const asks = (l: { kind?: string; suggested_action?: string }) => l.kind === 'subscription' || l.kind === 'renewal' || l.suggested_action === 'ask_if_used';
function lkHi(l: { what: string; per_year?: string | null; deadline?: string; amount?: string }) {
  return `${l.what}${l.deadline ? ` (आख़िरी तारीख ${spokenDate(l.deadline, 'hi')})` : ''}`;
}
/** The day before it is due, or the day itself when the day before has already gone. */
const remindOn = (due: string, now: string) => (prevDay(due) >= now ? prevDay(due) : due);
const prevDay = (iso: string) => new Date(Date.parse(iso + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
