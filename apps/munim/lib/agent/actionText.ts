// The words a model puts into an action (a reminder's title and notes, a goal's name, an email's merchant) are shown on a card
// and kept on the phone, so they pass the same checks as an answer (D-122 review): no instruction to trade a holding, no
// product the user doesn't hold, no amount that came from nowhere. What fails is replaced, never shown.
import type { Dataset } from '@core/types';
import { recurring } from '@core/finance/picture';
import { checkNumbers } from '@core/agent/guard';
import { defang, REMOVED } from '@core/privacy/injection';
import { namesFunds, type AdviceMode } from '@/lib/advice';
import { strangerProducts, type Known } from './brands';
import { exitIndices } from './tradeWords';

const FREE = ['title', 'name', 'notes', 'merchant', 'member', 'condition'] as const;
const NEUTRAL = { hi: { reminder: 'अपने निवेश देखें', goal: 'बचत लक्ष्य', number: 'रिमाइंडर' }, en: { reminder: 'Look at my investments', goal: 'Savings goal', number: 'Reminder' } };

/** Hindi without the dot under a letter, which people and models write or leave out (फ़ंड, फंड). */
const noDot = (s: string) => s.normalize('NFD').replace(/\u093c/g, '').replace(/ण्ड/g, 'ंड'); // फण्ड too
// A title is a few words, not a sentence ("small cap fund: sell", "SIP बंद करना", "fund bechna hai"), so the answer guard's
// command patterns miss most of them. Here the rule is closed: a trade word passes only beside an everyday thing. A neutral title costs little.
const POTS = /\b(?:emergency|safety|rainy[- ]day|contingency|buffer|wedding|travel|trip|goal)\s+funds?\b|(?:इमरजेंसी|आपातकालीन)\s*फंड/gi;
const SELL = /\b(?:sell\w*|sold|redeem\w*|redemption|exit\w*|switch\w*|surrender\w*|withdraw\w*|liquidat\w*|offload\w*|dump\w*|stop\w*|paus\w*|cancel\w*|clos(?:e|ing|ure)|discontinu\w*|end|get\s+(?:out|rid)|book\w*|mov(?:e|ing)|shift\w*|transfer\w*|reduc\w*|cut|bech\w*|band|nikal\w*|nikaal\w*|rok\w*|chhod\w*|chod\w*|ruk\w*|quit\w*|leav(?:e|ing)|drop|skip|tak(?:e|ing)|pull\w*|get\s+my|cash|let|halv\w*|port|lower\w*|swap\w*|replac\w*|convert\w*|ditch\w*|badal\w*|mat|don['’]?t|never|nahi+n?)\b|मत(?![\p{L}\p{M}])|नहीं|बदल|बेच|बंद|निकाल|निकल|रोक|रुक|छोड|रिडीम|सरेंडर|स्विच|हटा|एग्जिट|एग्जिट|कैंसल/iu;
const BUY = /\b(?:buy\w*|bought|purchas\w*|invest(?!ment)\w*|start\w*|begin|open|subscrib\w*|add|top[- ]?up|le\s*l\w+|lena|lagana|laga\w*|put\w*|order\w*|appl(?:y|ied|ying)|increas\w*|dal(?:o|na|do|ein)|badha\w*|khar[ie]+d\w*)\b|खरीद|खरीद|लेना|ले\s*(?:लो|लें|लूँ|लूं)|लगा|शुरू|डाल|बढा|(?<![\p{L}\p{M}])(?:लो|लीजिए)(?![\p{L}\p{M}])/iu;
const HOLDING = /\b(?:funds?|schemes?|SIPs?|polic(?:y|ies)|insurance|ULIPs?|LIC|endowment|units|holdings?|investments?|portfolio|stocks?|shares?|equit(?:y|ies)|ELSS|NPS|MFs?|(?:small|mid|large|flexi|multi)[- ]?caps?|mutual|ETFs?|gold|bonds?|gilts?|term\s+plan|annuity|pension|everything|sab\s*kuch)\b|फंड|फंड|फंड|एसआईपी|एलआईसी|प्रीमियम|सिप|पॉलिसी|बीमा|शेयर|निवेश|यूनिट|कैप|म्यूचुअल|एंडोमेंट|टर्म\s*प्लान|सोना|सब\s*कुछ/i;
const HOUSE = /\b(?:SBI|HDFC|ICICI|Axis|Kotak|Nippon|UTI|DSP|Mirae|Parag\s*Parikh|PPFAS|Quant|Motilal|Tata|Edelweiss|Invesco|Canara\s*Robeco|Bandhan|Navi|Zerodha|Groww|Reliance)\b|एचडीएफसी|एसबीआई|आईसीआईसीआई|एक्सिस|कोटक|निप्पॉन|मिराए|पराग\s*पारिख|रिलायंस|टाटा/i;

/** Things people do buy, sell, stop or start that are not investments. The rule is closed: a trade word with none of these beside it
 *  gives the neutral title, because "Buy TCS" and "Sell Monsoon" can't be told from "Buy milk" by any list of trade names. */
const EVERYDAY = /\b(?:money|cash|savings|card|loan|EMI|bill|rent|recharge|membership|subscription|trial|gym|netflix|prime|hotstar|spotify|youtube|cult|zomato|swiggy|phone|mobile|laptop|tv|fridge|car|bike|scooter|scooty|cycle|house|home|flat|gift|present|birthday|wedding|trip|travel|ticket|holiday|school|college|course|books?|clothes|shoes|grocer\w*|milk|medicines?|furniture|account|autopay|mandate|ghar|gaadi|gadi|shaadi)\b|कार्ड|लोन|बिल|किराया|रिचार्ज|मेंबरशिप|सब्सक्रिप्शन|जिम|फोन|मोबाइल|लैपटॉप|गाडी|कार(?![\u0900-\u097f])|बाइक|स्कूटर|घर|मकान|गिफ्ट|तोहफा|शादी|यात्रा|टिकट|स्कूल|कॉलेज|किताब|दूध|दवा|राशन|बिजली|खाता/i;
// With a trade word in it, every other word must be an everyday thing or one of these. One unknown word ("Sell TCS - pay card
// bill", "Invest savings in Infosys") and the title is replaced: a name nobody listed can't slip through.
const PLAIN = /^(?:confirm\w*|cancellation|status|refund\w*|went|through|stopped|done|reply|response|credit|debit|personal|my|the|a|an|our|your|old|new|unused|extra|and|or|for|to|of|on|in|at|by|from|before|after|with|this|that|next|last|first|every|due|date|day|week|month|year|monthly|yearly|weekly|today|tomorrow|now|soon|pay|paying|payment|free|online|plan|fee|fees|auto|debit|charges?|remember|remind|reminder|please|check|call|email|kal|aaj|ka|ki|ke|ko|se|hai|hain|karna|karni|karo|kar|do|dena|liye|mera|meri|apna|apni|naya|nayi|purana|purani|का|की|के|को|से|है|हैं|में|पर|और|करना|करनी|करने|करो|करें|कर|दो|दें|देना|लिए|मेरा|मेरी|अपना|अपनी|नया|नयी|नई|पुराना|पुरानी|पुराने|कल|आज|महीने|हर|फॉर्म|भरना|भरें|बंद|\d[\d,./-]*(?:st|nd|rd|th)?|₹\S*)$/iu;
// Beside a fund, SIP or policy the rule closes from the other side too: only looking, paying what is due and paperwork are kept, so
// "Replace Monsoon with an index fund" or "Don't pay LIC premium" is caught without listing every verb.
const PAPERWORK = /^(?:look|see|read|review\w*|checking|check-in|compare|premiums?|renew\w*|value|nav|statement|cas|nominee|documents?|papers?|tax|ask|about|family|health|term|life|cover|papa|mummy|father|mother|parents?|direct|dekhna|dekho|dekhein|cap|small|mid|large|flexi|multi|देखें|देखना|देखो|जाँचें|जांचें|जाँच|जांच|रिव्यू|प्रीमियम|रिन्यू\S*|नॉमिनी|हेल्थ|टर्म|लाइफ|पापा|मम्मी|तारीख|स्मॉल|मिड|लार्ज)$/iu;
// These only ever mean an investment or a policy, so no everyday word excuses them.
const INVEST_VERB = /\b(?:redeem\w*|redemption|surrender\w*|liquidat\w*|rebalanc\w*)\b|रिडीम|सरेंडर/i;
const whole = (r: RegExp) => new RegExp(`^(?:${r.source})[\\p{L}\\p{M}]*$`, 'iu');
const DAILY = [whole(EVERYDAY), whole(SELL), whole(BUY), PLAIN];
const allPlain = (t: string, also: RegExp[] = []) => t.split(/[^\p{L}\p{M}\p{N}₹.,]+/u).map((w) => w.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean).every((w) => [...DAILY, ...also].some((r) => r.test(w)));
const BANK_THING = new RegExp(String.raw`(?:${HOUSE.source})\s+(?:bank\s+)?(?:(?:credit|debit)\s+)?(?=(?:card|loan|account|statement)\b)`, 'gi'); // "Close SBI credit card"
const BILLS = /\b(?:card|loan|EMI|bill|premium|bank|account|statement|renew\w*|claim|car|bike)\b|कार्ड|लोन|बिल|प्रीमियम|बैंक|खाता|स्टेटमेंट|रिन्यू|क्लेम/i;

/** Is this an investment or a policy, by its own words or because the user holds something of that name? */
export const isHolding = (s: string, held: string[] = []) => { const t = noDot(s).replace(POTS, ' ').toLowerCase(); return HOLDING.test(t) || held.some((h) => h.length > 3 && t.includes(h.toLowerCase())); };
/** Would this title read as an instruction on money invested? Advice mode allows the sell half, and buying only what the user
 *  holds or the owner picked. */
function trades(s: string, mode: AdviceMode, held: string[], known: Known, everyday: string[]): boolean {
  const n = noDot(s), low = s.toLowerCase().replace(/[-–—]+/g, ' ');
  // one word is enough for a fund the user holds ("Monsoon"), unless it is a fund house or bank, which HOUSE judges
  const invested = isHolding(n, [...held, ...held.map((h) => h.split(/\s+/)[0]).filter((w) => w.length > 3 && !HOUSE.test(w))]);
  let t = n.replace(POTS, 'savings');
  for (const m of everyday) if (m.length > 2) t = t.replace(new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'subscription');
  const plain = t.replace(BANK_THING, ''), trade = BUY.test(t) || SELL.test(t);
  // words of the names the user holds may stand in the title ("Review Monsoon Small Cap")
  const names = [...held, ...known.names, ...known.houses].flatMap((h) => noDot(h).split(/[^\p{L}\p{M}\p{N}]+/u)).filter((w) => w.length > 2 && !BUY.test(w) && !SELL.test(w));
  const own = names.length ? [new RegExp(`^(?:${[...new Set(names)].join('|')})$`, 'iu')] : [];
  const quiet = !trade && allPlain(plain, [PAPERWORK, whole(HOLDING), ...own]);
  const shift = /\b(?:small|mid|large|flexi|multi)[- ]?cap\b.*(?:\b(?:to|se|into)\b|→|->).*\b(?:small|mid|large|flexi|multi)[- ]?cap\b/i.test(t) || /कैप\s+से\s.*कैप/.test(t); // "Small cap to large cap" is a switch with no verb
  const ok = !shift && !INVEST_VERB.test(t) && (invested ? quiet : !trade || allPlain(plain));
  const buys = BUY.test(t) && !ok, sells = !ok && !buys, house = HOUSE.test(t) && !BILLS.test(t);
  if (namesFunds(mode)) {
    // sell calls are allowed; what is bought, or moved into, must be held, picked or only a category
    const mine = [...known.names, ...known.houses].sort((a, b) => b.length - a.length), rest = mine.reduce((x, k) => x.split(k).join(' '), low);
    const into = /\b(?:swap|replace|switch|convert|move|shift)\w*\b.*?\b(?:for|with|to|into)\s+(.+)$/i.exec(low)?.[1];
    return (buys && !known.names.some((x) => low.includes(x))) || (HOUSE.test(noDot(rest)) && !BILLS.test(t)) || (!!into && !isHolding(into, known.names) && !allPlain(into));
  }
  return buys || sells || house || exitIndices(s, held).length > 0;
}
/** "50k", "Rs 500", "5 lac", "50 हज़ार" as plain rupees, so an amount can't slip past the number check by how it is written. */
const UNIT: Record<string, number> = { k: 1e3, thousand: 1e3, hazar: 1e3, hazaar: 1e3, हजार: 1e3, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, लाख: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, करोड: 1e7 };
const UNITS = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{M}])`, 'giu');
export const plainAmounts = (s: string) => noDot(s).replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
  .replace(UNITS, (_, n: string, u: string) => `₹${Math.round(Number(n.replace(/,/g, '')) * UNIT[u.toLowerCase()])}`)
  .replace(/(?:\bRs\.?|\bINR|\brupees|रुपये|रु\.?)\s*(?=\d)/gi, '₹').replace(/(?<![₹\d,.])(\d[\d,]*)\s*(?:rupees|rs|रुपये|रुपए|रु)(?![\p{L}\p{M}])/giu, '₹$1');

export function cleanActionInput(tool: string, input: Record<string, unknown>, o: { mode: AdviceMode; lang: 'hi' | 'en'; held: string[]; known: Known; facts?: unknown[]; /** the user's own subscriptions */ everyday?: string[] }): Record<string, unknown> {
  const out = { ...input };
  for (const k of FREE) if (typeof out[k] === 'string') { const d = defang(out[k] as string); out[k] = (d.includes(REMOVED) ? '' : d).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, k === 'notes' ? 300 : 80); } // an instruction in disguise leaves nothing: the placeholder is no name for a goal
  const text = (k: string) => (typeof out[k] === 'string' ? (out[k] as string) : '');
  const advice = (t: string) => trades(t, o.mode, o.held, o.known, o.everyday ?? []) || strangerProducts(t, o.known).length > 0;
  // title and notes are read together: "My small cap fund" with the note "Sell it today" is one instruction
  const both = tool === 'create_reminder' && advice(`${text('title')}. ${text('notes')}`);
  const title = text('title'), notes = text('notes'), about = (t: string) => isHolding(t, o.held) || HOUSE.test(noDot(t));
  const sub = o.everyday?.find((m) => m.length > 2 && `${title} ${notes}`.toLowerCase().includes(m.toLowerCase())); // still says what it is for
  const facts = o.facts?.map((f) => (Array.isArray(f) ? f.map((x) => (typeof x === 'string' ? [x, plainAmounts(x)] : x)) : f));
  for (const k of FREE) {
    if (typeof out[k] !== 'string') continue;
    const t = text(k);
    const bad = (both && (k === 'title' || k === 'notes')) || (k !== 'merchant' && k !== 'condition' && k !== 'member' && advice(t)) || strangerProducts(t, o.known).length > 0;
    const number = !!facts && !checkNumbers(plainAmounts(t), facts).ok;
    if (t && !bad && !number) continue;
    if (k === 'title') out[k] = bad && about(`${title} ${notes}`) ? NEUTRAL[o.lang].reminder : sub ? (o.lang === 'hi' ? `${sub} देखें` : `Check ${sub}`) : NEUTRAL[o.lang].number; // "Buy a gift for Papa" isn't about investments
    else if (k === 'name' && tool === 'create_savings_goal') out[k] = NEUTRAL[o.lang].goal;
    else delete out[k];
  }
  return out;
}

/** What the user pays for as a subscription or a gym: never a premium or an SIP, which are other categories. */
export const subscriptionNames = (ds: Dataset): string[] => [...new Set(recurring(ds).filter((r) => r.category === 'Subscriptions' || r.category === 'Fitness').map((r) => r.merchant).filter(Boolean))];
/** Services an email can cancel even when no statement shows them. */
const SERVICE = /\b(?:netflix|prime|hotstar|jio\s*cinema|sony\s*liv|zee5|spotify|youtube|gaana|audible|kindle|linkedin|canva|notion|dropbox|icloud|google\s+one|microsoft\s*365|chatgpt|claude|zomato|swiggy|cult|gym)\b|नेटफ्लिक्स|स्पॉटिफाई|यूट्यूब|जिम/i;
export const isSubscription = (merchant: string, ds: Dataset): boolean => {
  const m = merchant.toLowerCase().trim(); 
  // never an insurer, a lender or a fund the user has, whatever a notice calls it
  const own = [...ds.policies.flatMap((p) => [p.insurer, p.name]), ...ds.loans.map((l) => l.lender), ...(ds.portfolio?.holdings ?? []).map((h) => h.scheme.split(/\s+/).slice(0, 2).join(' '))];
  if (m.length < 3 || isHolding(merchant, own) || own.some((o) => o.toLowerCase().includes(m))) return false;
  return SERVICE.test(noDot(merchant)) || [...subscriptionNames(ds), ...ds.notices.filter((n) => ['price_change', 'trial_charge', 'inactivity'].includes(n.kind)).map((n) => String(n.data.merchant ?? ''))].some((x) => x.length > 2 && !isHolding(x, own) && (x.toLowerCase().includes(m) || m.includes(x.toLowerCase())));
};
