// Strip identifiers before any text goes to an LLM or a log. Mock data only at the buildathon, but the habit is the product.
// Digits are matched in both scripts (0-9 and ०-९). Rechecked on 23 Dec with forms people really type: spaces, brackets, commas.
const re = (src: string, flags = 'gu') => new RegExp(src.replace(/\\d/g, '[0-9०-९]').replace(/\[6-9\]/g, '[6-9६-९]'), flags);
const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/gi; // any PAN shape, typos included: over-redacting costs nothing
const PAN_SPACED = /\b[A-Z]{5}[ -]\d{4}[ -]?[A-Z]\b/g;
const PAN_SPACED_ANY = /\b[a-z]{3}p[a-z][ -](?!(?:19|20)\d\d\b)\d{4}[ -]?(?![ai]\b)[a-z]\b/gi; // a person's PAN has P fourth, so "spend 5000 a month" and "kamai 8000 h" stay
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
// any handle (@ybl, @ptsbi, @waicici): banks add new ones. An email has a dot after it; "10@each" is a price
const UPI = /(?<![\p{L}\p{M}\p{N}._-])(?!\d{1,3}@)[\p{L}\p{M}\p{N}._-]+@[a-z][a-z0-9]+(?![\p{L}\p{N}]|[.-][\p{L}\p{N}])/giu;
const UPI_KNOWN = /\b[\w.-]+@(ok\w+|ybl|ibl|axl|paytm|upi|apl|icici|hdfcbank|sbi|axisbank|kotak)\b/gi; // these are never a price, however short
const START = String.raw`(?<!\d|(?<!\d)0\.)`, END = String.raw`(?!\d)`; // not part of a longer number or a fraction like 0.0712345678. A comma or full stop doesn't protect one: real amounts never have this many digits in a row
const PHONE = re(String.raw`${START}(?:\+?91[\s-]?|0)?[6-9]\d{9}${END}`);
const PHONE_SPACED = re(String.raw`${START}(?:\+?91[\s\-–]{0,2}|0)?\(?(?:[6-9]\d{4}\)?[\s\-–]{1,2}\d{5}|[6-9]\d{2}\)?[\s\-–]{1,2}\d{3}[\s\-–]{1,2}\d{4}|[6-9]\d{3}\)?[\s\-–]{1,2}\d{3}[\s\-–]{1,2}\d{3})${END}`);
const LONG_DIGITS = re(String.raw`${START}\d{9,18}${END}`); // account / card / folio numbers
const IN_FOURS = re(String.raw`${START}\d{4}(?:[\s\-–]\d{4}){2,3}(?:[\s\-–]\d{1,4})?${END}`); // cards, Aadhaar, accounts written in groups
const CARD_16 = re(String.raw`${START}\d{4}(?:[\s\-–]?\d{4}){3}${END}`); // a card number however it is split
const PERIOD = /^\s*(?:months?|years?|yrs?|weeks?|days?|mahin|saal|din|महीन|साल|दिन)/i; // "50000/12 months" is an amount over time
const IN_THREES = re(String.raw`${START}\d{3}(?:[\s\-–]\d{3}){3,5}${END}`);
const FOLIO = re(String.raw`(?<!\d|[,.])\d{5,}\s*\/\s*\d{1,4}(?!\d|[,.]\d)`); // a full stop or comma after it still matches; folio numbers like 12345678/90 (review, 7 Nov)
const FOLIO_WORD = re(String.raw`(?<![\p{L}\p{M}])(folio|फ़ोलियो|फ\u093cोलियो|\u095eोलियो|फोलियो)((?:[\s-]*(?:no|number|नंबर))?[\s.:#-]*(?:(?:is|was|है)\s+)?)\d{5,}`, 'giu');

const ascii = (s: string) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966));
/** Two or more figures side by side ("60000-70000", "1500 2000 2500", "2000 2100 2200") rather than one number in groups. */
const amounts = (m: string, at: number, all: string): boolean => {
  const money = /(?:₹|\brs\.?|\binr)\s*$/i.test(all.slice(Math.max(0, at - 6), at));
  const g = ascii(m).match(/\d+/g) ?? [];
  return !/^\+/.test(m) && g.length > 1 && (g.every((x) => Number(x) % (money ? 10 : x.length === 5 ? 500 : x.length === 3 ? 50 : 100) === 0) || g.every((x) => /^(19|20)\d\d$/.test(x)));
};
const digits = (s: string) => ascii(s).replace(/\D/g, '').length;
const unlessAmounts = (label: (m: string) => string) => (m: string, ...rest: unknown[]) => { const all = rest.at(-1) as string, at = rest.at(-2) as number; return amounts(m, at, all) ? m : label(m); };

export interface RedactOptions { names?: string[] }

/** The same for structured data: cleans each piece of text and leaves numbers and shape alone, so an amount in paise survives. */
export function redactDeep(v: unknown): unknown {
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [redact(k), redactDeep(x)]));
  return v;
}

export function redact(text: string, opts: RedactOptions = {}): string {
  let t = text
    .replace(PAN, '[PAN]')
    .replace(PAN_SPACED, '[PAN]')
    .replace(PAN_SPACED_ANY, '[PAN]')
    .replace(UPI_KNOWN, '[UPI-ID]')
    .replace(UPI, '[UPI-ID]')
    .replace(EMAIL, (m) => (/\.example$/i.test(m) ? m : '[EMAIL]')) // keep fictional business contacts usable for drafts
    .replace(IN_FOURS, unlessAmounts((m) => (digits(m) === 16 ? '[CARD]' : '[NUMBER]')))
    .replace(CARD_16, unlessAmounts(() => '[CARD]'))
    .replace(IN_THREES, unlessAmounts(() => '[NUMBER]'))
    .replace(FOLIO, (m, at: number, all: string) => (digits(m.split('/')[0]) < 8 && PERIOD.test(all.slice(at + m.length)) ? m : '[NUMBER]'))
    .replace(FOLIO_WORD, '$1$2[NUMBER]')
    .replace(PHONE, '[PHONE]')
    .replace(PHONE_SPACED, unlessAmounts(() => '[PHONE]'))
    .replace(LONG_DIGITS, (m) => (digits(m) === 16 ? '[CARD]' : '[NUMBER]'));
  for (const n of opts.names ?? []) {
    if (n.trim().length < 3) continue;
    // letters and marks of any script on either side, not \b: \b treats Devanagari as non-word, so a Hindi name never matched
    t = t.replace(new RegExp(`(?<![\\p{L}\\p{M}])${n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'giu'), '[NAME]');
  }
  return t;
}

/** Person-to-person UPI narrations carry names: replace the counterparty with a stable label. */
export function maskCounterparty(desc: string): string {
  if (!/\bp2p\b|^upi\/[a-z ]+$/i.test(desc)) return desc;
  return desc.replace(/(p2p\/)([^/]+)/i, (_, a) => `${a}[PERSON]`);
}

/** Names that appear as the account holder in uploaded documents, used to scrub free text. */
export function holderNames(texts: string[]): string[] {
  const out = new Set<string>();
  for (const t of texts) {
    for (const m of t.matchAll(/(?:(?:account holder|name|borrower|life assured|proposer|consumer)\s*:|\bdear)\s*([A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+){0,2})/gi)) {
      const n = m[1].trim();
      if (!/^(customer|policyholder|sir|madam|team)$/i.test(n)) { out.add(n); out.add(n.split(' ')[0]); }
    }
  }
  return [...out].filter((n) => n.length >= 3);
}
