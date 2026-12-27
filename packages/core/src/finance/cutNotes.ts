// SBI prints a UPI payment as UPI/DR/ref/NAME/BANK/handle/note and cuts the note to its first few letters: "rapido ride"
// arrives as "rapi", next to the driver's own name (D-164). A cut note places the payment only when it can mean one thing,
// matched whole. Left alone on purpose: ra, rap (Rahul, Rapti…), auto, elec, medi, rech, brea, kira (kirana or kiraya), cyli.
// HDFC prints the note in full ("…-612345678901-PINEAPPLE JUICE"), so there a whole word inside the note is enough (D-170).
import type { Dataset } from '../types';
import { payeeCategory, upiParts } from './categorize';

const NOTES: { re: RegExp; cat: string; merchant?: string; max?: number }[] = [
  { re: /^rapi(?:do?)?$/i, cat: 'Cabs', merchant: 'Rapido', max: 150000 }, // no bike or auto ride costs more than ₹1,500; a bigger one is something else
  { re: /^(?:snac(?:ks?)?|biry(?:a|an|ani)?|juic(?:e|es)?|dinn(?:er?)?|lunc(?:h)?)$/i, cat: 'Dining' },
  { re: /^(?:chai|poha|samo(?:sa)?|pizz(?:a)?|burg(?:er)?|dosa|idli|icec(?:r|ream)?|coff(?:ee)?|cake)$/i, cat: 'Dining' },
  { re: /^(?:groc(?:e|er|ery)?|sabj(?:i)?|sabz(?:i)?|vege(?:t|ta)?)$/i, cat: 'Groceries' },
  { re: /^petr(?:ol?)?$/i, cat: 'Fuel' },
];
// "auto" is an auto-rickshaw up to ₹1,500, and a bus or metro note must start with the word ("METRO MART" is a shop). Left out on
// purpose: play, iron, cig, paan, wine and other things Munim has no category for.
const FULL_NOTES: { re: RegExp; cat: string; max?: number }[] = [
  { re: /\b(?:chai|tea|coffee|poha|samosas?|pa+ni ?puri|gol ?gappa|chaat|momos?|idli|dosa|vada ?pav|juice|lunch|dinner|breakfast|snacks?|burger|pizza|biryani|shawarma|ice ?cream|cake|rasgulla|jigarthanda|sprite|coke|thali|parathas?|chapati|bhature|nariyal|cold ?drinks?)\b/i, cat: 'Dining' },
  { re: /\b(?:veggies|vegetables?|sabzi|sabji|fruits?|milk|eggs?|groceries|grocery|ration)\b/i, cat: 'Groceries' },
  { re: /^bus\b|^metro (?:card|recharge|tickets?)\b|^train tickets?\b/i, cat: 'Travel' },
  { re: /^(?:auto|cab|taxi)\b/i, cat: 'Cabs', max: 150000 },
  { re: /\b(?:petrol|diesel)\b/i, cat: 'Fuel' },
];
const UNPLACED = new Set(['Paid to people', 'Shops & businesses', 'Other']);

/** Runs after regularPayments, so a payee paid monthly (a landlord, a tiffin service) stays a regular payment. */
export function cutNotes(ds: Pick<Dataset, 'txns'>) {
  for (const t of ds.txns) {
    if (t.dir !== 'debit' || !t.account.startsWith('bank:') || !UNPLACED.has(t.category ?? '') ) continue;
    const u = upiParts(t.desc);
    if (!u?.note) continue;
    const hit = (u.bank === 'sbi' ? NOTES : FULL_NOTES as typeof NOTES).find((n) => n.re.test(u.note) && t.amount <= (n.max ?? Infinity));
    if (!hit) continue;
    t.category = hit.cat;
    if (hit.merchant) t.merchant = hit.merchant; // the payee on a ride is the driver, whom nobody knows by name
  }
}

/** One payee ID, one kind of payment (D-170). The same bill ID prints as "BHARAT CONNECT INSU" one month and just "PHONEPE" the next: when
 *  every line that names it agrees, the lines that don't take the same category. Only for payees named by payeeCategory. */
export function samePayee(ds: Pick<Dataset, 'txns'>) {
  const idOf = (desc: string) => { const id = upiParts(desc)?.handle.split('@')[0] ?? ''; return id.length >= 12 && !id.includes('*') ? id : null; }; // long, whole IDs only
  const known = new Map<string, Set<string>>();
  for (const t of ds.txns) {
    const id = t.dir === 'debit' ? idOf(t.desc) : null, cat = id && payeeCategory(t.desc);
    if (id && cat) known.set(id, (known.get(id) ?? new Set()).add(cat));
  }
  for (const t of ds.txns) {
    if (t.dir !== 'debit' || !UNPLACED.has(t.category ?? '')) continue;
    const cats = known.get(idOf(t.desc) ?? '');
    if (cats?.size === 1) t.category = [...cats][0];
  }
}
