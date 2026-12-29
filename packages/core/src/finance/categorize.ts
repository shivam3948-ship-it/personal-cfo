import type { Txn } from '../types';

/** How a category counts in the money picture. other_in = it came into the bank, but the statement doesn't show it is income (D-158). */
export type Group = 'income' | 'spend' | 'committed' | 'non_spend' | 'other_in';

export interface Category { name: string; group: Group; hi: string }

export const CATEGORIES: Record<string, Category> = {
  Salary: { name: 'Salary', group: 'income', hi: 'सैलरी' },
  'Other income': { name: 'Other income', group: 'income', hi: 'दूसरी आमदनी' },
  Rent: { name: 'Rent', group: 'spend', hi: 'किराया' },
  'Food delivery': { name: 'Food delivery', group: 'spend', hi: 'फ़ूड डिलीवरी' },
  'Quick commerce': { name: 'Quick commerce', group: 'spend', hi: 'क्विक कॉमर्स' },
  Groceries: { name: 'Groceries', group: 'spend', hi: 'राशन' },
  Dining: { name: 'Dining', group: 'spend', hi: 'बाहर खाना' },
  Shopping: { name: 'Shopping', group: 'spend', hi: 'शॉपिंग' },
  Electronics: { name: 'Electronics', group: 'spend', hi: 'इलेक्ट्रॉनिक्स' },
  Travel: { name: 'Travel', group: 'spend', hi: 'ट्रैवल' },
  Cabs: { name: 'Cabs', group: 'spend', hi: 'कैब' },
  Fuel: { name: 'Fuel', group: 'spend', hi: 'पेट्रोल' },
  Utilities: { name: 'Utilities', group: 'spend', hi: 'बिजली-पानी' },
  'Mobile & internet': { name: 'Mobile & internet', group: 'spend', hi: 'मोबाइल-इंटरनेट' },
  Subscriptions: { name: 'Subscriptions', group: 'spend', hi: 'सब्सक्रिप्शन' },
  Fitness: { name: 'Fitness', group: 'spend', hi: 'जिम' },
  Health: { name: 'Health', group: 'spend', hi: 'दवा-इलाज' }, // medicines, doctors, tests (D-188); a health policy's premium is Insurance
  Education: { name: 'Education', group: 'spend', hi: 'पढ़ाई' },
  'Cash withdrawal': { name: 'Cash withdrawal', group: 'spend', hi: 'कैश निकासी' },
  'Fees & charges': { name: 'Fees & charges', group: 'spend', hi: 'बैंक चार्ज' },
  'Shops & businesses': { name: 'Shops & businesses', group: 'spend', hi: 'दुकानें और कारोबार' }, // UPI to a merchant/QR handle or a business name (D-078)
  'Paid to people': { name: 'Paid to people', group: 'spend', hi: 'लोगों को भेजे पैसे' }, // UPI to a person: who, not what for (D-078)
  Other: { name: 'Other', group: 'spend', hi: 'अन्य' },
  'Loan EMI': { name: 'Loan EMI', group: 'committed', hi: 'लोन EMI' },
  Insurance: { name: 'Insurance', group: 'committed', hi: 'बीमा' },
  Investments: { name: 'Investments', group: 'committed', hi: 'निवेश' },
  'Family support': { name: 'Family support', group: 'committed', hi: 'परिवार को' },
  'Regular payments': { name: 'Regular payments', group: 'committed', hi: 'नियमित भुगतान' }, // same person, about the same amount, every month (D-078)
  Tax: { name: 'Tax', group: 'committed', hi: 'टैक्स' },
  'Self transfer': { name: 'Self transfer', group: 'non_spend', hi: 'अपने खाते में' },
  'Card bill payment': { name: 'Card bill payment', group: 'non_spend', hi: 'कार्ड बिल' },
  Cashback: { name: 'Cashback', group: 'non_spend', hi: 'कैशबैक' },
  Interest: { name: 'Interest', group: 'income', hi: 'ब्याज' }, // bank interest is income (was non_spend)
  Refund: { name: 'Refund', group: 'non_spend', hi: 'रिफ़ंड' },
  'From investments': { name: 'From investments', group: 'other_in', hi: 'निवेश से वापस' }, // a fund house or broker paid you: your own money back
  'Loan received': { name: 'Loan received', group: 'other_in', hi: 'लोन मिला' },
  'From people': { name: 'From people', group: 'other_in', hi: 'लोगों से मिले पैसे' }, // UPI from a person: who, not what for (as 'Paid to people')
  'Unsorted money in': { name: 'Unsorted money in', group: 'other_in', hi: 'बिना पहचान का पैसा' },
};

export const groupOf = (cat: string): Group => CATEGORIES[cat]?.group ?? 'spend';

// A pharmacy, clinic, hospital or test lab, by its own name (D-188). "Hospitality" is a hotel, a medical college is fees, and "health" alone may be a gym.
const HEALTH = /\b(pharmac(?:y|ies|euticals?)|pharma|medicals?(?! (?:college|university|institute))|medicos|medicines?|chemists?|druggists?|clinics?|poly ?clinic|hospitals?|nursing home|diagnostics?|patholog(?:y|ist)|path ?labs?|dental|dentists?|physiotherapy|pharmea ?sy|netmeds|tata ?1mg|1mg|medplus|truemeds|practo)\b/i;
/** Food words people type in a UPI note, in full. */
export const FOOD = /\b(?:chai|tea|coffee|poha|samosas?|pa+ni ?puri|gol ?gappa|chaat|momos?|idli|dosa|vada ?pav|juice|lunch|dinner|breakfast|snacks?|burger|pizza|biryani|shawar(?:ma)?|ice ?cream|cake|rasgulla|jigarthanda|sprite|coke|thali|parathas?|chapati|bhature|nariyal|cold ?drinks?)\b/i;
const HOTEL_FOOD = /\b(?:food|meals?|khana|tiffin|paneer|roti|naan|rice|dal|curry|chicken|egg)\b|^(?:snac|biry|juic|dinn|lunc|brea|chai|samo|pizz|burg|icec|coff|meal|tiff|para)$/i; // beside "hotel"; the second half is SBI's cut notes

interface Rule { cat: string; re: RegExp; dir?: 'debit' | 'credit' }

// Priority-ordered; first match wins. Word boundaries, not substrings (\blic\b would not match "licious").
const RULES: Rule[] = [
  { cat: 'Card bill payment', re: /^IB BILLPAY\b.*\d{4,6}X{4,}\d{4}\b/i, dir: 'debit' }, // HDFC net banking paying a card: the line carries the masked card number (D-170)
  { cat: 'Card bill payment', re: /\b(billpay|bill ?pay|payment)\b.*\bcredit card\b|\bcc bill\b|\bcard bill\b|\bcc\b|\bcredit ?card\b|\bcreditcard\b/i, dir: 'debit' }, // "UPI/…/CC/…" too (real HDFC narration, 28 Oct)
  // paid to CRED's bill-payment ID, or to the card company under a name the bank cuts short ("SBI CRED/HDFC/billdeskpg", "SBI Cards and Payments Se", "card ICICI_CC Payments") (D-160).
  // CRED's other IDs (rent, recharges), shops paid through the app, fees, EMIs, cash and card swipes stay what they are.
  { cat: 'Card bill payment', re: /^(?!.*\b(rent|emi|loan|fees?|charges?|gst|atm|pos)\b).*(\bcred\.club\b|_cc payments?\b|\/(sbi|hdfc|icici|axis|kotak|idfc|rbl|yes|au|hsbc|indusind) ?cre(d|di|dit)?\/.*billdesk|\bsbi ?cards? and pay)/i, dir: 'debit' },
  { cat: 'Card bill payment', re: /\bpayment received\b/i, dir: 'credit' }, // card-side receipt of the bill payment
  { cat: 'Cashback', re: /\bcashback\b/i, dir: 'credit' },
  { cat: 'Refund', re: /\brefund\b|\breversal\b/i, dir: 'credit' },
  { cat: 'Interest', re: /\b(sb )?interest (credit|paid)\b|\bint\.? ?pd\b/i, dir: 'credit' },
  { cat: 'Salary', re: /\bsalary\b|\bsal cr\b/i, dir: 'credit' },
  { cat: 'Subscriptions', re: /\blinkedin ?premium\b|\bswiggy ?one\b|\bzomato ?gold\b|\buber ?one\b|\bzepto ?pass\b|\bflipkart ?(vip|plus)\b|\bnetflix\b|\bspotify\b|\bhotstar\b|\bjiohotstar\b|\byoutube ?premium\b|\byoutubepremium\b|\bprime\b|\bsonyliv\b|\bzee5\b|\blingopro\b|\baudible\b|\bicloud\b|\bgoogle one\b|\bchatgpt\b|\bopenai\b|\banthropic\b|\bclaude\b/i },
  { cat: 'Fitness', re: /\bcult(fit|\.fit)?\b|\bgym\b|\bfitness\b|\bhealthifyme\b/i },
  { cat: 'Self transfer', re: /\bself\b|\bown a\/c\b/i },
  { cat: 'Self transfer', re: /\bsweep\b|\bauto ?sweep\b|\bfd (booking|creation)\b|\bto fd\b/i }, // money moved into your own FD (SBI "SWEEP TFR", 29 Oct)
  { cat: 'Self transfer', re: /\b(fd|td|rd|fixed deposit|term deposit|recurring deposit)\b.*\b(clos\w*|matur\w*|redeem\w*|proceeds)\b/i, dir: 'credit' }, // and back out of it (D-158)
  { cat: 'Tax', re: /\bcbdt\b|\bincome ?tax\b|\btin 2\.0\b|\badvance tax\b|\bself assessment tax\b/i, dir: 'debit' },
  { cat: 'Loan EMI', re: /\bemi\b|\bauto finance\b|\bfinserv\b|\bloan\b|\bln xx\d+/i, dir: 'debit' },
  { cat: 'Investments', re: /\bmf sip\b|\bsip\b|\bmutual fund\b|\bbse ltd\b|\biccl\b|\bzerodha\b|\bgroww\b/i, dir: 'debit' },
  { cat: 'Insurance', re: /\binsurance\b|\bpremium\b|\blic\b|\bpol xx\d+/i, dir: 'debit' },
  { cat: 'Rent', re: /\brent\b/i, dir: 'debit' },
  { cat: 'Family support', re: /\b(papa|mummy|maa|mom|dad|father|mother)\b/i, dir: 'debit' },
  { cat: 'Health', re: HEALTH, dir: 'debit' }, // before the fees: "hospital charges"
  { cat: 'Fees & charges', re: /\b(annual fee|charges?|chg|chgs|gst on|late fee|penal)\b/i, dir: 'debit' },
  { cat: 'Cash withdrawal', re: /\batm\b.*\bwdl\b|\batm wdl\b|\bcash withdrawal\b/i, dir: 'debit' },
  // quick commerce first: "Swiggy Instamart" is groceries, not food delivery; Blink Commerce is Blinkit's company
  { cat: 'Quick commerce', re: /\bblinkit\b|\bblink commerce\b|\bzepto(now|marketplace)?\b|\binstamart\b|\bbigbasket now\b/i },
  { cat: 'Food delivery', re: /\bswiggy\b|\bzomato\b|\beatsure\b/i },
  { cat: 'Groceries', re: /\bdmart\b|\bbigbasket\b|\bjiomart\b|\bnature'?s basket\b|\bgrocer/i },
  // local shops a first-time saver pays by UPI (D-055): words in the shop's name, not chains
  { cat: 'Groceries', re: /\bkirana\b|\bgeneral stores?\b|\bprovisions?( stores?)?\b|\bsuper ?market\b|\bvegetables?\b|\bsabzi\b|\bsabji\b|\bdairy\b|\bmilk\b|\bfruits?\b|\bration\b/i, dir: 'debit' },
  { cat: 'Cabs', re: /\buber\b|\bola(cabs)?\b|\brapido\b|\bblusmart\b/i },
  { cat: 'Fuel', re: /\bhpcl\b|\biocl\b|\bbpcl\b|\bfuel\b|\bpetrol\b|\bshell\b/i },
  { cat: 'Mobile & internet', re: /\bmobile recharge\b|\bprepaid recharge\b|\bairtel\b|\bjio\b|\bvodafone\b|\bvi postpaid\b|\bact fibernet\b|\bbroadband\b|\bpostpaid\b/i },
  { cat: 'Utilities', re: /\belectricity\b|\bdhbvn\b|\bbescom\b|\btata power\b|\bwater\b|\bgas\b|\bigl\b/i },
  { cat: 'Electronics', re: /\bcroma\b|\breliance digital\b|\bvijay sales\b|\bapple store\b/i },
  { cat: 'Travel', re: /\bmakemytrip\b|\bgoibibo\b|\bindigo\b|\birctc\b|\bresort\b|\bhotel\b|\boyo\b|\bairbnb\b|\bcleartrip\b/i },
  { cat: 'Dining', re: /\btea\b|\bchai\b|\bbakery\b|\bbakers\b|\bsweets?\b|\bmithai\b|\bdhaba\b|\bcafe\b|\brestaurant\b|\bbiryani\b|\bsocial\b|\bchaayos\b|\bstarbucks\b|\bdominos\b|\bpos\b/i },
  { cat: 'Shopping', re: /\bamazon\b|\bflipkart\b|\bmyntra\b|\bajio\b|\bnykaa\b|\bmeesho\b|\bnike\b|\badidas\b|\bpuma\b|\bzara\b|\buniqlo\b|\bdecathlon\b|\bskechers\b|\bbata\b/i }, // brands
  { cat: 'Education', re: /\bcoursera\b|\budemy\b|\bschool\b|\bcollege\b|\btuition\b/i },
];

const MERCHANTS: [RegExp, string][] = [
  [/\blicious\b/i, 'Licious'], [/\bfirst ?club1?\b/i, 'FirstClub'], [/\bpopeyes\b/i, 'Popeyes'], [/\bbmtc\b/i, 'BMTC bus'], [/\bdrink ?prime\b/i, 'DrinkPrime'],
  [/\bpharmea ?sy\b/i, 'PharmEasy'], [/\bapollo pharmac(y|ies)\b/i, 'Apollo Pharmacy'], [/\bnetmeds\b/i, 'Netmeds'], [/\b(tata ?)?1mg\b/i, 'Tata 1mg'], [/\bmedplus\b/i, 'MedPlus'],
  [/\bsafegold\b/i, 'SafeGold'], [/\bgullakmone|\bgullak money\b/i, 'Gullak'],
  [/\blinkedin ?premium\b/i, 'LinkedIn Premium'], [/\bswiggy ?one\b/i, 'Swiggy One'], [/\bzomato ?gold\b/i, 'Zomato Gold'], [/\buber ?one\b/i, 'Uber One'], [/\bzepto ?pass\b/i, 'Zepto Pass'], [/\bflipkart ?(vip|plus)\b/i, 'Flipkart VIP'],
  [/\bswiggy\b/i, 'Swiggy'], [/\bzomato\b/i, 'Zomato'], [/\bblinkit\b/i, 'Blinkit'], [/\bzepto(now|marketplace)?\b/i, 'Zepto'],
  [/\bdmart\b/i, 'DMart'], [/\buber\b/i, 'Uber'], [/\bola(cabs)?\b/i, 'Ola'], [/\brapido\b/i, 'Rapido'],
  [/\bnetflix\b/i, 'Netflix'], [/\bspotify\b/i, 'Spotify'], [/\b(jio)?hotstar\b/i, 'JioHotstar'], [/\byoutube ?premium\b|youtubepremium/i, 'YouTube Premium'],
  [/\bamazon prime\b/i, 'Amazon Prime'], [/\blingopro\b/i, 'LingoPro'], [/\bcult(fit|\.fit)?\b/i, 'cult.fit'],
  [/\bairtel\b/i, 'Airtel'], [/\bact fibernet\b/i, 'ACT Fibernet'], [/\bdhbvn\b/i, 'DHBVN Electricity'],
  [/\bmf sip\b|\bbse ltd\b|\biccl\b/i, 'Mutual fund SIP'], [/\batm\b/i, 'ATM cash'],
  [/\bamazon\b/i, 'Amazon'], [/\bmyntra\b/i, 'Myntra'], [/\bcroma\b/i, 'Croma'], [/\bmakemytrip\b/i, 'MakeMyTrip'],
  [/\bkestrel\b/i, 'Kestrel Auto Finance'], [/\borbit\b/i, 'Orbit Finserv'], [/\bbharosa\b/i, 'Bharosa Life'],
  [/\bsuraksha\b/i, 'Suraksha Health'], [/\btarang\b/i, 'Tarang Life'], [/\bhpcl\b/i, 'HPCL'], [/\biocl\b/i, 'IOCL'],
];

/** Brand names Munim recognises. Anything else in a merchant field may be a person (a UPI payee, an NEFT sender). */
export const KNOWN_MERCHANTS = new Set(MERCHANTS.map(([, n]) => n));

/** Digital gold is money put aside, but it isn't a monthly fund SIP (finance/advice.ts leaves it out of that figure). */
export const GOLD_MERCHANTS = new Set(['SafeGold', 'Gullak']);

/** The parts of a UPI payment line, or null when it isn't one Munim can take apart: who was paid, their UPI ID, and the note the payer
 *  typed. SBI: UPI/DR/ref/NAME/BANK/id/note, with the ID and note cut short. HDFC: UPI-NAME-id@bank-IFSC-ref-NOTE, in full. */
export interface UpiParts { bank: 'sbi' | 'hdfc'; name: string; handle: string; note: string }
export function upiParts(desc: string): UpiParts | null {
  if (/^\s*UPI\/(DR|CR)\//i.test(desc)) {
    const p = desc.split('/').map((x) => x.trim());
    return p.length === 7 ? { bank: 'sbi', name: p[3], handle: p[5].toLowerCase(), note: p[6] } : null; // another slash: can't tell which part is which
  }
  const m = /^\s*UPI-(.+?)-([\w.*-]+ ?@ ?[A-Za-z]\w*)(.*)$/i.exec(desc);
  if (!m) return null;
  return { bank: 'hdfc', name: m[1].trim(), handle: m[2].replace(/ /g, '').toLowerCase(), note: /-\d{12}-(.*)$/.exec(m[3])?.[1].trim() ?? '' };
}

// Who was paid, read from the payee's name and UPI ID only (D-170). It comes before the word rules, because a business's own name says
// more than the note typed next to it: "Jio Prep/…/maa" is a recharge for Maa, not money sent to her.
const PAYEES: { cat: string; name?: RegExp; id?: RegExp }[] = [
  { cat: 'Mobile & internet', name: /^(my ?jio|jio( prep\w*)?|airtel\b.*|air fibe.*)$/i },
  { cat: 'Insurance', name: /^bharat connect insu/i }, // the bill network prints what kind of bill it is
  { cat: 'Utilities', name: /^bharat connect (util|elec|gas|water|lpg)/i },
  { cat: 'Utilities', name: /^drink ?pri ?me$/i },
  { cat: 'Groceries', name: /^licious$/i },
  { cat: 'Quick commerce', name: /^first ?club1?$/i },
  { cat: 'Travel', name: /^indian r(ailways?)?\b/i, id: /^bdpg/ },
  { cat: 'Travel', name: /^(bmtc|ksrtc|msrtc|tsrtc|upsrtc|dtc) bus\b|^irctc\b|^booking\b.*\bcom\b/i },
  { cat: 'Travel', name: /^booking$/i, id: /^booking\.co/ },
  { cat: 'Dining', name: /^(popeyes|kfc|mcdonalds?|burger king|subway|pizza hut)\b/i },
  { cat: 'Health', name: HEALTH }, // "SHARMA MEDICAL/…/maa" is a pharmacy, whoever the medicine was for
  { cat: 'Investments', name: /^safegold\b/i },
  { cat: 'Investments', name: /^gullak m/i, id: /^gullakmone/ },
];
export function payeeCategory(desc: string): string | null {
  const u = upiParts(desc);
  return u ? PAYEES.find((p) => (!p.name || p.name.test(u.name)) && (!p.id || p.id.test(u.handle)))?.cat ?? null : null;
}

export function merchantOf(desc: string): string {
  for (const [re, name] of MERCHANTS) if (re.test(desc)) return name;
  // Fallback: the most informative token of a UPI/POS narration, never a person's handle.
  const parts = desc.split(/[/|]/).map((p) => p.trim()).filter(Boolean);
  const isP2P = /\bp2p\b/i.test(desc);
  if (isP2P) return 'Person-to-person';
  const u = upiParts(desc);
  if (u?.bank === 'hdfc') return u.name.slice(0, 40); // the payee, not "RAVI FRUITS-Q12345678@YBL-YESB…" (D-170)
  const cand = parts.find((p) => !/^(upi|neft|imps|ach|ach dr|pos|bbps|billpay|autopay|nach|cr|dr)$/i.test(p) && !/@/.test(p) && !/^\d+$/.test(p));
  return (cand ?? desc).replace(/\s+/g, ' ').slice(0, 40);
}

// UPI payments no word rule caught (D-078). Most of a first-time saver's spending is UPI to people and small shops, and the
// narration already says who was paid: the payee's UPI handle and name. Read on the phone; nothing is sent anywhere.
//   a shop: a merchant/QR handle (paytmqr, bharatpe, q123…@ybl, razorpay…) or a shop word in the name ("SHARMA MEDICAL")
//   a person: a phone-number handle, or a plain name with a plain handle. A tiny shop on a personal UPI ID reads as a
//   person: "Paid to people" says who was paid, not what for, so it stays in the unsorted bucket (bucketOf)
const SHOP_HANDLE = /paytmqr|^paytm\.[sd]\d*[a-z0-9]*|bharatpe|^q\d{5,}|razorpay|\brzp|pinelabs|okbiz|mswipe|ezetap|vyapar|yespay|ibkpos|^paytm-|^gpay-|merchant|^mab\./i;
const SHOP_WORDS = /\b(stores?|enterprises?|traders?|trading|medicals?|pharma|pharmacy|chemists?|mart|shop|kirana|hotel|restaurant|cafe|dhaba|bakery|bakers|pvt|ltd|llp|agency|agencies|clinic|hospital|salon|parlour|tailors?|electricals?|hardware|mobiles|garments|textiles?|jewell?ers|opticals?|motors|automobiles|petroleum)\b/i;
export function upiPayee(desc: string): 'shop' | 'person' | null {
  if (!/^\s*UPI(OUT|IN)?\b/i.test(desc)) return null;
  const sbi = /^\s*UPI\/(DR|CR)\//i.test(desc); // SBI: UPI/DR/ref/NAME/BANK/handle(cut)/note; HDFC: UPI-NAME-handle@bank-…
  const fed = /^\s*UPI(OUT|IN)\//i.test(desc); // Federal Bank: UPIOUT/ref/handle@bank/note/… (no payee name)
  const parts = desc.split('/').map((x) => x.trim());
  // '-' separates HDFC's fields, but is part of a handle where '/' is the separator ("paytm-1234@examplebank")
  // HDFC's own '-' separates its fields, so take the ID from upiParts: "UPI-GEETA RAO-9876543210-4@examplebank" is one ID, not "4@axl" (D-170)
  const handle = (sbi || fed ? desc.match(/[\w.\-]+@[A-Za-z]+/)?.[0] ?? (sbi ? parts[5] ?? '' : '') : upiParts(desc)?.handle ?? '').toLowerCase();
  const local = handle.split('@')[0];
  const name = (sbi ? parts[3] : fed ? '' : desc.split(/[-/]/)[1]) ?? '';
  if (SHOP_HANDLE.test(handle) || SHOP_WORDS.test(name)) return 'shop';
  if (/^(\+?91)?\d{10}(-\w{1,4})?$/.test(local)) return 'person'; // "-2" is the person's second UPI ID on the same number
  if (/^[a-z][a-z.\-_]*\d{0,4}$/.test(local) && (fed || /^[A-Za-z .]{3,}$/.test(name.trim()))) return 'person'; // a plain handle; Federal prints no name to check
  return null;
}

/** "HOTEL <name>" with a food note is a restaurant, not a trip (D-188). With no such note it stays Travel: the line can't say which. */
const hotelMeal = (t: Pick<Txn, 'desc'>) => { const u = upiParts(t.desc); return !!u && /\bhotel\b/i.test(u.name) && (FOOD.test(u.note) || HOTEL_FOOD.test(u.note)); };
/** Three words in a note mislead: "water" for a small sum is a bottle, not a water bill (D-188), "Jio" on a large amount sent to a person is no phone bill, and "mom" cut short on a shop's QR may be momos (D-170). */
const RECHARGE_MAX = 500000; // ₹5,000
const BOTTLE_MAX = 10000; // ₹100
function noteMisleads(cat: string, t: Pick<Txn, 'desc'> & { amount?: number }): boolean {
  if (cat !== 'Mobile & internet' && cat !== 'Family support' && cat !== 'Utilities') return false;
  const u = upiParts(t.desc);
  if (cat === 'Utilities') return !!u && /^(?:water|water bottles?)$/i.test(u.note) && (t.amount ?? Infinity) <= BOTTLE_MAX && !/\bwater\b|\bjal\b/i.test(u.name);
  if (!u || RULES.some((r) => r.cat === cat && (r.re.test(u.name) || r.re.test(u.handle)))) return false; // the payee says so, not just the note
  return cat === 'Mobile & internet' ? (t.amount ?? 0) > RECHARGE_MAX : u.bank === 'sbi' && upiPayee(t.desc) === 'shop';
}

export function categorize(t: Pick<Txn, 'desc' | 'dir'> & { amount?: number }): string {
  if (t.dir === 'debit') { const p = payeeCategory(t.desc); if (p) return p; }
  for (const r of RULES) {
    if (r.dir && r.dir !== t.dir) continue;
    if (r.re.test(t.desc) && !noteMisleads(r.cat, t)) return r.cat === 'Travel' && hotelMeal(t) ? 'Dining' : r.cat;
  }
  if (t.dir === 'debit') { const p = upiPayee(t.desc); if (p === 'shop') return 'Shops & businesses'; if (p === 'person') return 'Paid to people'; }
  return t.dir === 'credit' ? 'Other income' : 'Other';
}

// Money in that no word rule placed (D-158). It is income only when the line shows who pays you for something: a business, or a
// word like pension or dividend. A fund house, a loan and a person are not income; anything else is left unsorted, never guessed.
const FROM_FUNDS = /\bredemption\b|\bredeem\w*\b|\bmutual fund\b|\bbse ltd\b|\biccl\b|\bindian clearing\b|\bnse clearing\b|\bzerodha\b|\bgroww\b|\bupstox\b|\bangel ?one\b|\bnextbillion\b|\basset management\b|\bamc\b|\bmf\b/i;
const LOAN_IN = /\bdisb(ursal|ursement|ursed|mt|t)?\b|\bloan\b/i;
const INCOME_WORDS = /\bdividend\b|\bidcw\b|\bpension\b|\bstipend\b|\bwages\b|\bbonus\b|\bcommission\b|\binterest\b|\bint\b|\bsal\b|\bincentive\b|\bpayroll\b/i;
const LENDER = /\b(krazybee|kreditbee|dhani|whizdm|moneyview|loans|finance|finserv|fincorp|fincap|capital|credit|lending|financial)\b/i; // a lender's transfer may be a loan or a salary: the line can't say
const COMPANY = /\b(limited|private|technolog(y|ies)|solutions|services|industries|corporation|corp|inc|consult(ing|ants?)|associates|university|institute|govt|government|treasury)\b/i;
/** The kind of a bank credit still read as 'Other income'. Cards are left to the card rules (ingest/finalise.ts). */
export function moneyInKind(desc: string): string {
  const upi = upiPayee(desc), loan = LOAN_IN.test(desc) && !/\b(return\w*|repa(y|id)\w*|back|wapas)\b/i.test(desc);
  if (upi && FROM_FUNDS.test(desc.split(/^\s*UPI\/(?:DR|CR)\//i.test(desc) ? '/' : /[-/]/)[/^\s*UPI\/(?:DR|CR)\//i.test(desc) ? 3 : 1] ?? '')) return 'From investments'; // a broker's own UPI handle looks like a person's; its name says who it is
  if (upi === 'person' || (upi === null && /\bp2p\b/i.test(desc))) return 'From people'; // a friend's note ("loan return") says nothing about a bank's loan
  if (loan) return 'Loan received'; // before the income words: "loan disbursal net of int"
  if (INCOME_WORDS.test(desc)) return 'Other income';
  if (FROM_FUNDS.test(desc)) return 'From investments';
  if (LENDER.test(desc)) return 'Unsorted money in';
  if (upi === 'shop' || (!/^\s*UPI/i.test(desc) && (SHOP_WORDS.test(desc) || COMPANY.test(desc))) || /^\s*(ACH|NACH|APBS|DBT)\b/i.test(desc)) return 'Other income'; // only a company or the government pays in through these
  return 'Unsorted money in';
}

export function categorizeAll(txns: Txn[]): Txn[] {
  return txns.map((t) => {
    const c = t.category ?? categorize(t);
    const category = (c === 'Other income' || (c === 'Salary' && /\bloan\b.*\bdisb/i.test(t.desc))) && !t.category && t.dir === 'credit' && t.account.startsWith('bank:') ? moneyInKind(t.desc) : c, name = merchantOf(t.desc);
    return { ...t, category, merchant: t.merchant ?? (category === 'From investments' && name === 'Mutual fund SIP' ? 'Mutual fund' : name) }; // money back from a fund isn't a SIP
  });
}
