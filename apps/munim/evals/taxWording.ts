// "You have ₹15,625 of tax-free gains": the figure is in the tool result, so the number check passes, but it is the tax
// those gains would save; the gains are ₹1,25,000 (D-165). True when the answer calls the tax saved the gains.
const FILLER = String.raw`(?:(?!tax\b|less\b|sav|lower)[\w’'-]+\s+){0,4}`; // "of unbooked long-term …", but not "in tax on …"
const TAX_NEAR = String.raw`(?![^.;]{0,25}(?:\btax\b|\bsav))`;           // "gains (₹15,625 less tax later)" is right
const HI_TAX_NEAR = String.raw`(?![^।.;]{0,25}(?:टैक्स|कर\s|बच|कम))`;
/** फ़ (one letter or two) and फ read the same. */
const plain = (s: string) => s.normalize('NFC').replace(/\u093c/g, '');

export function taxSavedAsGains(answer: string, taxSaved: string): boolean {
  // "₹15,625", "15,625 rupees" and "15,625 रुपये" (how the Hindi answers write it) are the same amount
  const amount = String.raw`(?<![\d,])(?:₹\s?)?${taxSaved.replace(/^₹\s?/, '').replace(/,/g, ',?')}(?![\d,]*\d)(?:\s*(?:rupees|रुपये|रुपए))?`;
  return [
    String.raw`${amount}\s+${FILLER}(?:tax[- ]free|(?:capital\s+|long[- ]term\s+)?(?:gains?|profits?)\b)`,
    String.raw`(?:gains?|profits?)\s*(?:of|worth|is|are|total(?:l?ing)?|:|\(|,|–|—)\s*(?:about\s+|up to\s+)?${amount}${TAX_NEAR}`,
    String.raw`${amount}\s+(?:तक\s+)?(?:का|के|की)\s+(?:(?!टैक्स)\S+\s+){0,4}(?:टैक्स[- ]?फ्री|फायद|मुनाफ|गेन)`,
    String.raw`टैक्स[- ]?फ्री\s+(?:फायद|मुनाफ|गेन)\S*\s*(?:है|हैं|:|\(|,)?\s*${amount}${HI_TAX_NEAR}`,
  ].some((re) => new RegExp(plain(re), 'i').test(plain(answer)));
}
