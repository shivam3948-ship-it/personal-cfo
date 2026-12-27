// The spending answer as a card (D-137): what went out, how it splits, and the three biggest spends as bars.
// Every figure is the engine's own string from spending_breakdown, never the model's. Only the bar widths are worked out here.
export interface SpendCardData { month: string; complete: boolean; total: string; spend: string; committed: string;
  /** what the committed money went to, in words */
  committedOf: { en: string; hi: string }; top: { en: string; hi: string; amount: string; width: number }[] }

type Row = { category?: unknown; hindi?: unknown; group?: unknown; amount?: unknown };
const COMMITTED: [string, string, string][] = [['Loan EMI', 'EMIs', 'EMI'], ['Investments', 'investments', 'निवेश'], ['Insurance', 'insurance', 'बीमा'], ['Family support', 'family support', 'परिवार को'], ['Regular payments', 'regular payments', 'नियमित भुगतान'], ['Tax', 'tax', 'टैक्स']];
const list = (x: string[], and: string) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} ${and} ${x.at(-1)}` : x[0] ?? '');
/** Names only what is really in the month: "EMIs, SIP and insurance" left out money sent to family (D-137). */
export function committedOf(categories: unknown): { en: string; hi: string } {
  const has = new Set((Array.isArray(categories) ? categories as Row[] : []).filter((c) => c.group === 'committed').map((c) => c.category));
  const on = COMMITTED.filter(([k]) => has.has(k));
  return { en: list(on.map((x) => x[1]), 'and') || 'fixed payments', hi: list(on.map((x) => x[2]), 'और') || 'तय भुगतान' };
}
const isRs = (x: unknown): x is string => typeof x === 'string' && /^₹[\d,]+$/.test(x);
const rupees = (s: string) => Number(s.replace(/[₹,]/g, ''));

/** One spending_breakdown result as card data; null when it isn't a whole-month breakdown or has nothing to draw. */
export function spendCard(result: unknown): SpendCardData | null {
  const r = (result ?? {}) as Record<string, unknown>;
  if (typeof r.month !== 'string' || !isRs(r.total_outflow) || !isRs(r.true_spend) || !isRs(r.committed) || !Array.isArray(r.categories)) return null;
  const rows = r.categories as Row[];
  const top = rows.filter((c) => c.group === 'spend' && typeof c.category === 'string' && isRs(c.amount) && rupees(c.amount) > 0).slice(0, 3);
  if (!top.length) return null;
  const max = Math.max(...top.map((c) => rupees(c.amount as string)));
  return { month: r.month, complete: r.complete !== false, total: r.total_outflow, spend: r.true_spend, committed: r.committed,
    committedOf: committedOf(rows),
    top: top.map((c) => ({ en: String(c.category), hi: typeof c.hindi === 'string' ? c.hindi : String(c.category), amount: c.amount as string, width: Math.round((rupees(c.amount as string) / max) * 1000) / 10 })) };
}

const digits = (s: string) => s.replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d))).replace(/₹\s+/g, '₹');
const cites = (text: string, amount: string) => new RegExp(`${amount}(?![\\d]|,\\d)`).test(text);

/** The card for an answer, only when the answer is about that month's spending: it looked at exactly one month and says both
 *  what went out (or was spent) and at least one of the three amounts drawn. A breakdown fetched for another question draws nothing. */
export function cardForAnswer(answer: string, trace: { tool: string; result: unknown }[]): SpendCardData | null {
  const cards = trace.filter((t) => t.tool === 'spending_breakdown').map((t) => spendCard(t.result)).filter((c): c is SpendCardData => !!c);
  if (!cards.length || new Set(cards.map((c) => `${c.month} ${c.total}`)).size !== 1) return null;
  const c = cards[0], a = digits(answer);
  return (cites(a, c.total) || cites(a, c.spend)) && c.top.some((x) => cites(a, x.amount)) ? c : null;
}

// Words a sentence may use and still say nothing beyond the card. Anything else (a comparison, a reason, a percentage) keeps it.
const PLAIN = new Set('in and your the biggest spends were में कुल और सबसे बड़े खर्च रहे'.split(' '));
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The answer without the sentences the card already says in full, so the screen doesn't say them twice. Only for showing:
 *  Listen, the checks and the log keep the whole answer. A sentence goes only when each amount sits with its own label, as on
 *  the card, and nothing else is said; a wrong pairing, or one word or figure of its own, keeps it. */
export function restOfAnswer(answer: string, c: SpendCardData): string {
  const pairs = [`${esc(c.total)} (?:went out|गए)`, `${esc(c.spend)} (?:on spending|spending|खर्च)`, ...[c.committedOf.en, c.committedOf.hi].map((n) => `${esc(c.committed)} (?:on )?${esc(n)}`),
    ...c.top.flatMap((x) => [x.en, x.hi].map((n) => `${esc(n)}:? (?:was |is )?${esc(x.amount)}`))].map((p) => new RegExp(`${p}(?![\\d]|,\\d)`, 'gi'));
  const parts = answer.split(/(?<=[।.!?])(\s+)/); // sentences at even places, the spaces between them at odd ones
  const says = (s: string) => {
    let left = digits(s); for (const p of pairs) left = left.replace(p, ' ');
    if (left === digits(s)) return true; // no figure from the card: always kept
    return left.replaceAll(c.month, ' ').toLowerCase().split(/[\s,:;.।!?()·]+/).some((w) => w && !PLAIN.has(w));
  };
  const rest = parts.filter((s, i) => i % 2 || says(s)).join('').trim();
  return !rest || /\p{L}/u.test(rest.replace(/^[^\p{L}]*\d+\./gmu, '')) && !/(?:^|\s)\d+\.(?:\s|$)/.test(rest) ? rest : answer; // a numbered list loses its sense in pieces
}
