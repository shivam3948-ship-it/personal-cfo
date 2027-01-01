// Is this file clearly something other than a statement (D-190)? Asked only after every reader has refused it. Telling someone with a real
// statement that it isn't one is the worse mistake, so anything that hints at a statement, or text that can't be read as
// words, answers false, and the screen then says Munim can't tell. Pure: runs on the phone, and returns only yes or no.
const SIGNS: RegExp[] = [
  /\b(bank|account|a\/c|card|savings|current|this|loan|transaction|holding|demat|e-?)[\s-]*statements?\b|\bstatements?\s*(of|for|period|date|from|summary|no|number|generated)\b|\bpass\s?book\b/i,
  /\b(opening|closing|available|running|ledger|previous)\s+bal(ance)?\b|\bbrought forward\b|\bcarried forward\b|\b[bc]\/f\b/i,
  /\b(minimum|min\.?) (amount|payment)?\s*due\b|\bcredit card\b|\bcredit limit\b/i,
  /\bfolio\b|\bconsolidated account\b|\bunit balance\b|\btransaction (details|history|summary|date)\b/i,
  /स्टेटमेंट|विवरणी|खाता विवरण|पासबुक|(शुरुआती|प्रारंभिक|आख़िरी|अंतिम|शेष) ?(शेष|बैलेंस|राशि)/,
];
/** Column headings: two of these on one line make a table of money in and out. */
const COLUMNS = [/\b(withdrawals?|debits?|dr)\b/i, /\b(deposits?|credits?|cr)\b/i, /\bbal(ance)?\b/i];
const BANK = /\bbank\b|\bIFSC\b|\b[A-Z]{4}0[A-Z0-9]{6}\b|\b(HDFC|ICICI|SBI|IDFC|IDBI|RBL|UCO|HSBC|KOTAK)\b|बैंक/i;
/** A document that says what it is in its title. The whole line has to be the title, so a payment's note can't match. */
const TITLE = /^(?:(?:tax|proforma|retail|gst)\s+)?invoice$|^(?:pay|salary)\s?slip\b.{0,40}$|^(?:curriculum vitae|r[eé]sum[eé]|boarding pass|e-?ticket|electricity bill|rent(?:al)? agreement|lease agreement|offer letter|appointment letter|experience letter|mark\s?sheet|report card|medical report|prescription|lab report|(?:insurance )?policy (?:schedule|document)|certificate of insurance|question paper)$|^form (?:no\.? ?)?16[ab]?$/i;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[ -]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
const MONEY = /(?:₹|\brs\.?|\binr)\s*\d|\b\d{1,3}(?:,\d{2,3})+\b|\b\d+\.\d{2}\b/i;
/** Everyday words: a PDF whose letters come out scrambled, or an old Hindi font, has almost none of them. */
const COMMON = new Set('the and of to in for is on with by from at as this that be are or an your you it not have has will was our we my which all can any their may one more about who what'.split(' '));
const COMMON_HI = new Set('का की के है हैं में से को और पर यह ने कि एक नहीं हो भी था थी लिए'.split(' '));

function readable(lines: string[]): boolean {
  const words = lines.join(' ').toLowerCase().split(/[^a-z\u0900-\u097f]+/).filter(Boolean);
  const seen = new Set(words.filter((w) => COMMON.has(w) || COMMON_HI.has(w)));
  return words.length >= 30 && seen.size >= 5;
}

/** true: clearly another kind of document. false: a statement, or can't tell. */
export function notStatement(lines: string[]): boolean {
  const all = lines.join('\n');
  if (SIGNS.some((re) => re.test(all)) || lines.some((l) => COLUMNS.filter((re) => re.test(l)).length >= 2)) return false;
  if (lines.filter((l) => l.trim()).slice(0, 15).some((l) => TITLE.test(l.trim()))) return true;
  if (BANK.test(lines.slice(0, 40).join('\n'))) return false;
  // dates and amounts are counted apart, because a PDF can put them on lines of their own
  if (lines.filter((l) => DATE.test(l)).length >= 3 && lines.filter((l) => MONEY.test(l)).length >= 3) return false;
  return readable(lines);
}
