// Savings statements from any bank, read by the table's own column headings (checklist task 11). Used only when no bank's own
// reader takes the file. Nothing here knows a bank's layout, so the statement has to prove itself:
//  1. walk: every balance follows from the one before it, to the paisa;
//  2. direction: money in or out, worked out from the balance, agrees with the column or Dr/Cr mark it is printed under;
//  3. the ends: the walk can't see a missed first or last row, so either the printed opening and closing balances both match,
//     or no amount in the table was left unread. A printed balance that doesn't match always fails;
//  4. unread: a line that starts with a date, or holds both an amount and a balance, and wasn't taken as a transaction always
//     fails (two missed rows that cancel out leave the walk intact);
//  5. the same date checks as every other reader.
// Headings drawn as a picture leave no words to read: then the columns come from where the amounts sit, and the balance has to
// prove which one is money out (inferHeadings).
// What the numbers can't prove: the narration. It comes from the words around each row, so a payee can be cut short. The last row
// of a page keeps only its own line (and any above it): what follows may be a footer with a name or an address, not its narration.
// Card and loan statements are refused: a card prints no running balance, and a loan's balance is money owed.
// Pure TS: runs on the phone. Only the last 4 digits of the account number are kept.
import type { Check, Paise, Txn } from '../types';
import { toIso } from '../dates';
import { dateChecks, type BankRead } from './banks';
import type { AnyTest } from './layoutWords';
import type { PosLine, Word } from './pdfLines';

export type AnyRead = { read: BankRead; ok: boolean; failed: AnyTest[] };
type Col = 'date' | 'text' | 'debit' | 'credit' | 'amount' | 'mark' | 'balance';
interface Head extends Word { col: Col }

const NAMES: [string, RegExp][] = [['HDFC Bank', /\bHDFC\b/i], ['SBI', /\bSTATE BANK OF INDIA\b|\bSBI\b/i], ['Canara Bank', /\bCANARA\b/i], ['Federal Bank', /\bFEDERAL BANK\b/i], ['Axis Bank', /\bAXIS BANK\b/i], ['ICICI Bank', /\bICICI\b/i],
  ['Kotak Bank', /\bKOTAK\b/i], ['Punjab National Bank', /\bPUNJAB NATIONAL\b/i], ['Bank of Baroda', /\bBANK OF BARODA\b/i], ['Bank of India', /\bBANK OF INDIA\b/i], ['Union Bank', /\bUNION BANK\b/i], ['Indian Bank', /\bINDIAN BANK\b/i],
  ['Central Bank', /\bCENTRAL BANK OF INDIA\b/i], ['Indian Overseas Bank', /\bINDIAN OVERSEAS\b/i], ['UCO Bank', /\bUCO\b/i], ['Bank of Maharashtra', /\bBANK OF MAHARASHTRA\b/i], ['IDFC FIRST Bank', /\bIDFC\b/i], ['IndusInd Bank', /\bINDUSIND\b/i],
  ['Yes Bank', /\bYES BANK\b/i], ['IDBI Bank', /\bIDBI\b/i], ['AU Small Finance Bank', /\bAU SMALL FINANCE\b/i], ['Bandhan Bank', /\bBANDHAN\b/i], ['RBL Bank', /\bRBL\b/i], ['South Indian Bank', /\bSOUTH INDIAN BANK\b/i], ['India Post Payments Bank', /\bINDIA POST PAYMENTS\b/i]];
const NOT_SAVINGS = /\bcredit card\b|\bloan\b|\boverdraft\b|\bcash credit\b|\bminimum (amount|payment) due\b|\bprovident fund\b|\bPPF\b|\bsukanya\b|\bwallet\b|\bdemat\b/i;

/** Other kinds of account. A savings statement can mention a linked deposit, so these count only when nothing says savings or current. */
const OTHER_KIND = /\b(recurring|fixed|term) deposit\b|\bO\/?D (a\/?c|account)\b|\bC\/?C (a\/?c|account)\b|\bRD\b|\bledger\b|\bsecurities\b|\bbroking\b|\bmutual fund\b/i;
const SAVINGS = /\bsavings?\b|\bcurrent (a\/?c|account)\b|\bsalary (a\/?c|account)\b|\bSB (a\/?c|account)\b/i;
const CARD_BILL = /\bcredit card statement\b|\bminimum (amount|payment) due\b/i;

const MONEY = /^(?:₹|Rs\.?|INR)?([-(]?)(\d[\d,]*\.\d{2})\)?(?:\(?(Cr|Dr|C|D)\.?\)?)?$/i;
const NUMBER = /^(?:₹|Rs\.?|INR)?[-+(]?\d[\d,]*(?:\.\d+)?\)?(?:Cr|Dr)?$/i;
const MARK = /^\(?(Cr|Dr|C|D|Credit|Debit)\.?\)?$/i;
const BLANK = /^(-+|–|—|nil|0|0\.00?)$/i;
interface Money extends Word { paise: Paise; mark?: 'credit' | 'debit' }
const markOf = (s?: string) => (s ? (/^c/i.test(s) ? 'credit' as const : 'debit' as const) : undefined);

/** The words of a line, with a mark printed after an amount ("500.00 Cr") joined to it. */
function moneyIn(words: Word[]): { money: Money[]; rest: Word[] } {
  const money: Money[] = [], rest: Word[] = [];
  for (const w of words) {
    const m = MONEY.exec(w.s), last = money.at(-1), k = MARK.exec(w.s);
    if (m) money.push({ ...w, paise: Math.round(Number(m[2].replace(/,/g, '')) * 100) * (m[1] ? -1 : 1), mark: markOf(m[3]) });
    else if (k && last && !last.mark && w.l >= last.r && w.l - last.r < (last.r - last.l)) last.mark = markOf(k[1]);
    else rest.push(w);
  }
  return { money, rest };
}

const DAY_MONTH = /^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*$/;
/** A date at the start of a line, after a serial number if there is one: how many words it takes, and the date.
 *  "01 Nov" with the year on the line below (a narrow column) comes back as `partial`. */
function dateAt(all: Word[], col?: DateCol): { from: number; to: number; iso?: string; partial?: string } | null {
  // only words in the date column can make a date: not a serial number before it, nor a narration after it that starts with a number
  const words = col ? all.filter((w) => w.l < col.end) : all;
  {
    const from = col?.serial && /^\d{1,5}[.)]?$/.test(words[0]?.s ?? '') ? 1 : 0;
    for (const n of [3, 2, 1]) {
      const w = words.slice(from, from + n); if (w.length < n) continue;
      const t = w.map((x) => x.s).join(' ').replace(/,/g, ' ').replace(/\s+/g, ' ').replace(/[’'](?=\d{2}$)/, '').trim();
      const iso = toIso(t);
      if (iso && !(/^\d{4}-/.test(t) && n > 1)) return { from, to: from + n, iso };
    }
    const two = words.slice(from, from + 2).map((x) => x.s).join(' '), one = words[from]?.s ?? '';
    if (DAY_MONTH.test(two)) return { from, to: from + 2, partial: two };
    if (DAY_MONTH.test(one)) return { from, to: from + 1, partial: one };
  }
  return null;
}

interface DateCol { serial: boolean; end: number }
/** Where the date column ends, and whether another column (a serial number) comes before it. */
function dateCol(line: PosLine, heads: Head[]): DateCol {
  const h = heads.find((x) => x.col === 'date')!, before = line.words.filter((w) => w.r <= h.l).reverse();
  let edge = h.l, serial = false;
  for (const w of before) { if (edge - w.r > (w.r - w.l) / w.s.length * 1.5) { serial = true; break; } edge = w.l; } // "Txn Date" is one heading
  return { serial, end: Math.min(...line.words.filter((w) => w.l > h.r && w.l - h.r > (h.r - h.l) / h.s.length * 1.5).map((w) => w.l), Infinity) - 1 };
}

const COLS: [Col, RegExp][] = [['balance', /^balance\b|^bal\.?$/i], ['debit', /^(withdrawals?|debits?|dr\.?|paid)$/i], ['credit', /^(deposits?|credits?|cr\.?|received)$/i], ['amount', /^(amount|amt\.?)$/i], ['date', /^date$/i],
  ['text', /^(particulars?|description|narration|details|remarks|transaction|reference|ref\.?|chq\.?|cheque|chq\.?\/ref\.?(no\.?)?|mode|branch)$/i]];
/** The table's headings and where they sit, or null when the line isn't one. */
function headings(line: PosLine): Head[] | null {
  if (moneyIn(line.words).money.length) return null;
  const out: Head[] = [];
  for (const w of line.words) {
    const s = w.s.replace(/\((?:₹|rs\.?|inr)\)/gi, '').replace(/^\(|\)$/g, '');
    const both = /^(dr\.?\/cr\.?|cr\.?\/dr\.?|debit\/credit|credit\/debit|type)$/i.test(s);
    const col: Col | undefined = both ? 'mark' : COLS.find(([, re]) => re.test(s))?.[0], last = out.at(-1);
    if (!col) continue;
    // "Withdrawal Amt." and "Debit Amount" are one heading; so is "Dr / Cr"
    if (last && col === 'amount' && (last.col === 'debit' || last.col === 'credit') && w.l - last.r < (last.r - last.l)) { last.r = Math.max(last.r, w.r); continue; }
    out.push({ ...w, col });
  }
  const has = (c: Col) => out.some((h) => h.col === c);
  if (out.length < line.words.length * 0.4) return null; // a sentence that happens to use these words
  if (!has('balance') || !has('date') || !((has('debit') && has('credit')) || has('amount'))) return null;
  return out;
}
/** Headings printed over two or three lines ("Balance" a line below the rest) become one line. */
function joinHeadings(lines: PosLine[]): PosLine[] {
  const out: PosLine[] = [];
  const plain = (l?: PosLine) => !!l && l.words.length > 0 && !moneyIn(l.words).money.length && !dateAt(l.words)?.iso;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let n = 0;
    if (plain(l) && !headings(l) && l.words.some((w) => COLS.some(([, re]) => re.test(w.s)))) for (const k of [1, 2]) {
      const more = lines.slice(i, i + k + 1);
      if (more.length < k + 1 || !more.every((x) => plain(x) && x.page === l.page && l.y - x.y <= 30) || headings(more[k])) break;
      const joined = { ...l, words: more.flatMap((x) => x.words).sort((a, b) => a.l - b.l) };
      if (headings(joined)) { out.push(joined); n = k + 1; break; }
    }
    if (n) i += n - 1; else out.push(l);
  }
  return out;
}
/** No headings to read (some banks draw them as a picture: SBI's own PDF does). The columns are where the amounts sit: exactly three
 *  stacks, the last one the balance. Which of the other two is money out is decided by the balance, and only if every row in a
 *  stack moves it the same way, with at least two rows proving each; the usual checks then run on that. */
function inferHeadings(lines: PosLine[]): { start: number; heads: Head[]; dcol: DateCol } | null {
  const rows = lines.map((l, i) => ({ i, l, d: dateAt(l.words), money: moneyIn(l.words).money.filter((m) => m.paise !== 0) })).filter((r) => r.d && r.d.from === 0 && r.money.length === 2);
  if (rows.length < 4 || rows[0].i === 0) return null;
  const stacks: { l: number; r: number }[] = [];
  for (const m of rows.flatMap((r) => r.money).sort((a, b) => a.l - b.l)) { const s = stacks.at(-1); if (s && m.l <= s.r) s.r = Math.max(s.r, m.r); else stacks.push({ l: m.l, r: m.r }); }
  if (stacks.length !== 3) return null;
  const bal = (r: (typeof rows)[number]) => r.money[1].paise, col = (r: (typeof rows)[number]) => (r.money[0].l >= stacks[1].l ? 1 : 0);
  if (rows.some((r) => r.money[1].l < stacks[2].l)) return null;
  for (const xs of [rows, [...rows].reverse()]) {
    const moves = [new Set<number>(), new Set<number>()], count = [0, 0]; let ok = true;
    xs.forEach((r, k) => { if (!k) return; const diff = bal(r) - bal(xs[k - 1]); if (Math.abs(diff) !== r.money[0].paise) ok = false; moves[col(r)].add(Math.sign(diff)); count[col(r)]++; });
    if (!ok || moves[0].size !== 1 || moves[1].size !== 1 || [...moves[0]][0] === [...moves[1]][0] || Math.min(...count) < 2) continue;
    const outFirst = moves[0].has(-1), dateR = Math.max(...rows.map((r) => r.l.words[r.d!.to - 1].r)), dateL = Math.min(...rows.map((r) => r.l.words[0].l));
    const after = Math.min(...rows.map((r) => r.l.words[r.d!.to]?.l ?? Infinity)); if (after <= dateR) return null;
    const h = (c: Col, l: number, r: number): Head => ({ s: c, col: c, l, r });
    return { start: rows[0].i - 1, dcol: { serial: false, end: after - 1 }, heads: [h('date', dateL, dateR), h('text', after, stacks[0].l - 1), h(outFirst ? 'debit' : 'credit', stacks[0].l, stacks[0].r), h(outFirst ? 'credit' : 'debit', stacks[1].l, stacks[1].r), h('balance', stacks[2].l, stacks[2].r)] };
  }
  return null;
}
/** Which heading a word sits under: the nearest one, by the gap between their edges and then between their middles. */
function under(w: Word, heads: Head[]): Head {
  const gap = (h: Head) => Math.max(0, h.l - w.r, w.l - h.r), mid = (h: Head) => Math.abs(h.l + h.r - w.l - w.r) / 2;
  return heads.reduce((a, b) => (gap(b) < gap(a) || (gap(b) === gap(a) && mid(b) < mid(a)) ? b : a));
}
const overlaps = (w: Word, h: Word) => w.r >= h.l && w.l <= h.r;

const OPENING = /opening bal|brought forward|\bB\/F\b|\bbalance b\/?f\b/i, CLOSING = /closing bal|carried forward|\bC\/F\b/i;
const LABELLED = /^(opening|closing|brought forward|carried forward|b\/f|c\/f|(grand |page |sub ?|transaction )?totals?\b|statement summary|available balance|balance (as on|b\/f|c\/f|brought|carried))/i;
const LABEL_WORD = /^(opening|closing|brought|carried|forward|b\/f|c\/f|grand|page|sub-?totals?|sub|transactions?|totals?|statement|summary|available|balances?|bal\.?|as|on|of|for|the|and|to|from|period|debits?|credits?|dr\.?|cr\.?|withdrawals?|deposits?|amount|amt\.?|count|no\.?|number|[:=()*/&-]+)$/i;
/** A line of totals or balances. Every word has to be one of those words, so "TOTAL ENERGIES FUEL" is not one. */
const isLabel = (t: string) => LABELLED.test(t) && t.split(' ').every((s) => LABEL_WORD.test(s.replace(/[:()]/g, '') || ':') || NUMBER.test(s) || MONEY.test(s) || MARK.test(s) || !!toIso(s) || /^[A-Za-z]{3},?$/.test(s) && /jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(s));
const textOf = (l: PosLine) => l.words.map((w) => w.s).join(' ');

interface Row { at: number; date: string; amount: Paise; printed?: 'debit' | 'credit'; balance: Paise; words: Word[]; byColumn: boolean; l: number; r: number; numeric: boolean }

export function readAnyBank(raw: PosLine[], file: string): AnyRead | null {
  const lines = joinHeadings(raw);
  let start = lines.findIndex((l) => headings(l));
  const found = start < 0 ? inferHeadings(lines) : null;
  if (start < 0 && !found) return null; // no table with a balance column: not something this reader can try
  if (found) for (start = found.start; start > 0 && lines[start].page === lines[found.start + 1].page && lines[start].words.length && lines[start].words.every((w) => w.l >= found.dcol.end) && !moneyIn(lines[start].words).money.length; ) start--; // narration above the first row's date
  const top = lines.slice(0, found ? start + 1 : start).map(textOf); // with no headings, that line is still part of the bank's own header
  const above = top.join('\n'), savings = !NOT_SAVINGS.test(above) && (SAVINGS.test(above) || !OTHER_KIND.test(above)) && !lines.some((l) => CARD_BILL.test(textOf(l)));
  let heads = found?.heads ?? headings(lines[start])!;

  const rows: Row[] = [], used = new Set<number>(), furniture = new Set<number>([start]);
  let opening: Paise | undefined, closing: Paise | undefined, owed = false, datedUnread = 0;
  const strayMoney = new Set<number>();
  let dcol = found?.dcol ?? dateCol(lines[start], heads);
  // a transaction printed above the first headings this reader understood would be lost
  for (const l of lines.slice(0, start)) if (dateAt(l.words)?.iso && moneyIn(l.words).money.filter((m) => m.paise !== 0).length > 1) datedUnread++;
  // with no headings to mark where the table starts, a row without a date can sit above the first one read
  if (found) for (const l of lines.slice(0, start + 1)) { const cols = moneyIn(l.words).money.filter((m) => m.paise !== 0).map((m) => under(m, heads).col); if (cols.includes('balance') && cols.some((x) => x === 'debit' || x === 'credit')) datedUnread++; }
  const dateHead = () => heads.find((h) => h.col === 'date')!;

  // printed opening and closing balances: beside the label, or under it on the next line. The first opening and the last closing
  // count, so a page's own subtotals can't stand in for the statement's.
  const signed = (m: Money) => (m.mark === 'debit' ? -Math.abs(m.paise) : m.paise);
  const labelled = (i: number, re: RegExp): Paise | undefined => {
    const l = lines[i], t = textOf(l); if (!re.test(t) || headings(l)) return undefined;
    const isRow = dateAt(l.words), { money } = moneyIn(l.words);
    if (isRow && money.filter((m) => m.paise !== 0).length > 1) return undefined; // a transaction that only mentions the words
    const at = l.words.findIndex((_, k) => re.test(l.words.slice(k, k + 2).map((w) => w.s).join(' ')) || re.test(l.words[k].s)), label = l.words[at]; if (!label) return undefined;
    const right = money.filter((m) => m.l >= label.l); if (right.length) return signed(right.find((m) => m.paise !== 0) ?? right[0]); // empty columns can print 0.00 before it
    const next = lines[i + 1]; if (!next || money.length || dateAt(next.words)) return undefined;
    const span = { ...label, r: l.words[at + 1]?.r ?? label.r }, below = moneyIn(next.words).money.find((m) => overlaps(m, span));
    if (below) furniture.add(i + 1);
    return below && signed(below);
  };
  lines.forEach((_, i) => { opening ??= labelled(i, OPENING); closing = labelled(i, CLOSING) ?? closing; });

  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i], again = headings(l);
    if (again && again.map((h) => h.col).join() === heads.map((h) => h.col).join()) { heads = again; dcol = dateCol(l, again); furniture.add(i); continue; } // the next page prints its headings again, maybe in other places
    const d = dateAt(l.words, dcol), t = textOf(l), afterDate = d ? textOf({ ...l, words: l.words.slice(d.to) }) : t;
    if (furniture.has(i) || (isLabel(afterDate.trim()) && !(d && moneyIn(l.words).money.filter((x) => x.paise !== 0).length > 1))) {
      const n = lines[i + 1]; furniture.add(i);
      if (n && !d && !moneyIn(l.words).money.length && !dateAt(n.words) && moneyIn(n.words).money.length) furniture.add(i + 1); // a summary's figures under its labels
      continue;
    }
    if (!d || !overlapsColumn(l.words[d.from], l.words[d.to - 1], dateHead())) {
      if (used.has(i) || !hasFigure(l.words, heads)) continue;
      strayMoney.add(i);
      const cols = moneyIn(l.words).money.filter((x) => x.paise !== 0).map((x) => under(x, heads).col);
      if (cols.includes('balance') && cols.some((x) => x === 'debit' || x === 'credit' || x === 'amount')) datedUnread++; // a whole transaction, without a date this reader knows
      continue;
    }
    // the amounts are on the date's own line, or on the first line below it that has any (before the next date)
    let j = i, m = moneyIn(l.words.slice(d.to));
    for (let k = i + 1; !m.money.length && k < Math.min(lines.length, i + 4) && lines[k].page === l.page && !dateAt(lines[k].words, dcol) && !headings(lines[k]); k++) { const next = moneyIn(lines[k].words); if (next.money.length) { m = next; j = k; } }
    const iso = d.iso ?? yearBelow(d.partial!, lines, i, dateHead());
    const under_ = m.money.map((x) => ({ x, h: under(x, heads) }));
    const bal = under_.filter((c) => c.h.col === 'balance'), amt = under_.filter((c) => c.h.col !== 'balance' && c.h.col !== 'text' && c.h.col !== 'date' && c.x.paise !== 0);
    if (!iso || bal.length !== 1 || amt.length !== 1) { datedUnread++; if (m.money.length) strayMoney.add(j); continue; }
    const col = amt[0].h.col, beside = m.rest.find((w) => MARK.test(w.s) && under(w, heads).col === 'mark');
    const printed = col === 'debit' || col === 'credit' ? col : amt[0].x.mark ?? markOf(beside?.s) ?? (amt[0].x.paise < 0 ? 'debit' as const : undefined);
    if (bal[0].x.mark === 'debit' || bal[0].x.paise < 0) owed = true;
    used.add(i); used.add(j);
    if (m.rest.some((w) => !BLANK.test(w.s) && NUMBER.test(w.s) && heads.some((h) => (h.col === 'debit' || h.col === 'credit' || h.col === 'balance') && overlaps(w, h) && under(w, heads) === h))) strayMoney.add(j);
    rows.push({ byColumn: col === 'debit' || col === 'credit', l: amt[0].x.l, r: amt[0].x.r, numeric: !/[a-z]/i.test(l.words.slice(d.from, d.to).map((w) => w.s).join('')), at: i, date: iso, amount: Math.abs(amt[0].x.paise), printed, balance: signed(bal[0].x), words: (j === i ? m.rest : [...l.words.slice(d.to), ...m.rest]).filter((w) => under(w, heads).col !== 'mark' || !MARK.test(w.s)) });
  }

  // newest first or oldest first: only one of the two can match the money-in and money-out columns
  const walk = (xs: Row[]) => { let bad = 0, wrong = 0; xs.forEach((r, i) => {
    const prev = i ? xs[i - 1].balance : opening;
    if (!r.printed) { wrong++; }
    if (prev === undefined) return;
    const diff = r.balance - prev;
    if (Math.abs(diff) !== r.amount) bad++; else if (r.printed && r.printed !== (diff > 0 ? 'credit' : 'debit')) wrong++;
  }); return { xs, bad, wrong }; };
  const ways = [walk(rows), walk([...rows].reverse())];
  const best = ways.reduce((a, b) => (b.bad + b.wrong < a.bad + a.wrong ? b : a)), xs = best.xs;

  const first = xs[0], last = xs.at(-1);
  // with no opening balance nothing proves the first row's direction but its place: it has to line up with amounts the walk has
  // proved in the same column, and not with those in the other
  if (first?.byColumn && opening === undefined) {
    const lines_up = (r: Row) => Math.abs(r.r - first.r) <= 2 || Math.abs(r.l - first.l) <= 2, rest = xs.slice(1).filter((r) => r.byColumn && lines[r.at].page === lines[first.at].page);
    const own = rest.filter((r) => r.printed === first.printed), other = rest.filter((r) => r.printed !== first.printed);
    if (own.length ? !own.some(lines_up) : other.some((r) => Math.abs(r.r - first.r) <= 2)) best.wrong++;
  }
  const start0 = first ? first.balance - (first.printed === 'credit' ? first.amount : -first.amount) : undefined;
  const openOk = opening === undefined ? undefined : opening === start0, closeOk = closing === undefined ? undefined : closing === last?.balance;
  const bothEnds = openOk === true && closeOk === true, noStray = strayMoney.size === 0;
  const c = (id: AnyTest, label: string, ok: boolean, detail: string): Check => ({ id, label, ok, detail });
  const links = Math.max(0, xs.length - 1) + (opening === undefined ? 0 : 1);

  const heading = top.join('\n'), acct = /(?:account|a\/c)\s*(?:no|number|num)?\.?\s*[:-]?\s*([\dXx*]{4,}\d{3,4})\b/i.exec(heading.replace(/(?<=[\dXx*]) (?=[\dXx*]{3,})/g, ''))?.[1]?.replace(/\D/g, '').slice(-4) ?? '';
  const name = NAMES.find(([, re]) => top.some((l) => !/\b(UPI|NEFT|IMPS|RTGS)\b/i.test(l) && re.test(l)))?.[0];
  const id = `bank:${acct || (name ?? 'other').toLowerCase().replace(/\W+/g, '-')}`;
  const desc = narrations(lines, rows, start, furniture, used, heads);
  const txns: Txn[] = xs.map((r, i) => ({ id: `${file}#${i + 1}`, date: r.date, desc: desc.get(r.at) || 'Bank transaction', amount: r.amount, dir: r.printed ?? 'debit', balance: r.balance, account: id, source: 'bank_statement', sourceFile: file }));
  const period = periodIn(top);
  // 09/02, 09/03, 09/04: day 9 of three months, or three days of September printed month first? Only a printed period can say
  const unsure = !period && xs.length > 1 && xs.every((r) => r.numeric) && new Set(xs.map((r) => r.date.slice(8))).size === 1 && new Set(xs.map((r) => r.date)).size > 1;
  const checks: Check[] = [
    c('savings', 'It is a savings or current account', savings && !owed, savings ? (owed ? 'a balance is money owed' : 'no card or loan words above the table') : 'a card, loan or other account'),
    c('rows', 'Transactions found', links > 0, `${xs.length} rows`),
    c('walk', 'Running balance matches every row', best.bad === 0, best.bad ? `${best.bad} rows off` : `${xs.length} rows`),
    c('direction', 'Money in and out match their columns', best.wrong === 0, best.wrong ? `${best.wrong} rows` : 'every row'),
    openOk === false || closeOk === false || bothEnds ? c('ends', 'Opening and closing balances match the printed ones', bothEnds, bothEnds ? 'both match' : 'a printed balance does not match')
      : c('all_read', 'Every amount in the table was read', noStray, noStray ? 'none left' : `${strayMoney.size} lines with an amount were not read`),
    c('unread', 'Every transaction line was read', datedUnread === 0, datedUnread ? `${datedUnread} lines not read` : 'none left'),
    c('account', 'Account number found', !!acct, acct ? 'last 4 digits kept' : 'without it, two accounts could be mixed up'),
    ...dateChecks(txns, period, 'bank').map((x) => (x.id === 'dates' && unsure ? { ...x, ok: false, detail: 'day and month could be the other way round' } : x)),
  ];
  const failed = checks.filter((x) => !x.ok).map((x) => x.id as AnyTest);
  return { ok: !failed.length, failed, read: { format: 'any_savings', txns, checks, period, account: { id, kind: 'bank', label: `${name ?? 'Bank account'}${acct ? ` ••${acct}` : ''}`, last4: acct, opening: start0, closing: last?.balance, closingDate: txns.map((t) => t.date).sort().at(-1) } } };
}

const overlapsColumn = (a: Word, b: Word, h: Head) => { const w = h.r - h.l; return b.r >= h.l - w && a.l <= h.r + w; };
/** A line holding a figure under a money column, or an amount anywhere: something that should have been read. */
function hasFigure(words: Word[], heads: Head[]): boolean {
  if (moneyIn(words).money.some((m) => m.paise !== 0)) return true;
  return words.some((w) => !BLANK.test(w.s) && NUMBER.test(w.s) && heads.some((h) => ['debit', 'credit', 'amount', 'balance'].includes(h.col) && overlaps(w, h) && under(w, heads) === h));
}
/** "01 Nov" in a narrow date column, with 2026 on the line below it. */
function yearBelow(partial: string, lines: PosLine[], i: number, h: Head): string | null {
  for (let k = i + 1; k < Math.min(lines.length, i + 4) && lines[k].page === lines[i].page; k++) {
    if (dateAt(lines[k].words)) return null;
    const y = lines[k].words.find((w) => /^(19|20)\d{2}$/.test(w.s) && overlapsColumn(w, w, h) && w.l <= h.r);
    if (y) return toIso(`${partial} ${y.s}`);
  }
  return null;
}
/** The words that go with each row. Banks print a long narration below the date line, or centre the date against it; in the second
 *  kind the first row has words above it, and then each line belongs to the nearest row. */
function narrations(lines: PosLine[], rows: Row[], start: number, furniture: Set<number>, used: Set<number>, heads: Head[]): Map<number, string> {
  const at = new Map<number, Word[][]>(rows.map((r) => [r.at, []]));
  const left = Math.min(...rows.map((r) => r.words[0]?.l ?? Infinity), ...heads.filter((h) => h.col === 'text').map((h) => h.l)), first = rows[0]?.at ?? 0;
  const spare = (i: number) => !furniture.has(i) && !used.has(i) && lines[i].words.length > 0 && !headings(lines[i]) && !moneyIn(lines[i].words).money.length && lines[i].words.some((w) => w.l >= left - 2) && lines[i].words.every((w) => w.l >= left - 2 || /^(19|20)\d{2}$/.test(w.s));
  const centred = first > start + 1 && spare(first - 1) && lines[first - 1].page === lines[first].page;
  const wordsAt = (i: number) => lines[i].words.filter((w) => w.l >= left - 2);
  const above = new Map<number, Word[][]>();
  for (let i = start + 1; i < lines.length; i++) {
    if (!spare(i)) continue;
    const same = rows.filter((r) => lines[r.at].page === lines[i].page), up = same.filter((r) => r.at < i).at(-1), down = same.find((r) => r.at > i);
    const between = (r: Row) => Array.from({ length: Math.abs(r.at - i) - 1 }, (_, k) => Math.min(r.at, i) + 1 + k).every((k) => spare(k) || used.has(k));
    const dist = (r: Row) => Math.abs(lines[r.at].y - lines[i].y);
    const to = centred && down && between(down) && (!up || dist(down) < dist(up)) ? down : up && between(up) && i - up.at <= 5 && (same.at(-1) !== up) ? up : undefined;
    if (!to) continue;
    if (to.at > i) above.set(to.at, [...(above.get(to.at) ?? []), wordsAt(i)]); else at.get(to.at)!.push(wordsAt(i));
  }
  const text = (ws: Word[]) => ws.filter((w) => !BLANK.test(w.s) && !toIso(w.s)).map((w) => w.s).join(' ');
  return new Map(rows.map((r) => [r.at, [...(above.get(r.at) ?? []).map(text), text(r.words), ...at.get(r.at)!.map(text)].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()]));
}
function periodIn(top: string[]): { from: string; to: string } | undefined {
  const D = '(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[ -][A-Za-z]{3,9}[ ,-]+\\d{2,4})';
  const m = new RegExp(`${D}\\s*(?:to|and|till|until|-|–)\\s*(?:to\\s*:?\\s*|:\\s*)?${D}`, 'i').exec(top.join('\n'));
  const from = m && toIso(m[1]), to = m && toIso(m[2]);
  return from && to && from <= to ? { from, to } : undefined;
}
