// The sample family's calendar (D-120). Their documents were written for July to 15 October 2026. Shown later, "due 24 Oct"
// or "can't be prepaid until 20 December" would name days already gone, so the whole family moves forward by whole months:
// their last day is always the most recent 15th. Whole months, not days, so salary stays on the 1st, bills stay on their
// day, and every monthly figure is the same rupees. Your own statements never pass through here.
import type { Dataset } from './types';
import { addMonths } from './dates';

/** The last day in the sample family's documents, as written. */
export const SAMPLE_ANCHOR = '2026-10-15';

const EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const HI_SHORT = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

/** Whole months from the anchor to the most recent 15th in India; never backwards. MUNIM_SAMPLE_SHIFT pins it (tests use 0). */
export function sampleShift(now: Date = new Date()): number {
  const pin = typeof process !== 'undefined' ? process.env?.MUNIM_SAMPLE_SHIFT : undefined;
  if (pin !== undefined && /^\d+$/.test(pin)) return Number(pin);
  const [y, m, d] = new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10).split('-').map(Number);
  const [ay, am, ad] = SAMPLE_ANCHOR.split('-').map(Number);
  return Math.max(0, (y - ay) * 12 + (m - am) - (d < ad ? 1 : 0));
}

const pad = (n: number) => String(n).padStart(2, '0');
const real = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();

type Form = 'long' | 'short' | 'hi' | 'hiShort';
function monthOf(w: string): { m: number; form: Form } | null {
  const l = w.toLowerCase();
  let i = EN.indexOf(l); if (i >= 0) return { m: i + 1, form: l === 'may' ? 'short' : 'long' };
  i = EN.findIndex((x) => x.slice(0, 3) === l || (l === 'sept' && x === 'september')); if (i >= 0) return { m: i + 1, form: 'short' };
  i = HI.indexOf(w); if (i >= 0) return { m: i + 1, form: 'hi' };
  i = HI_SHORT.indexOf(w); return i >= 0 ? { m: i + 1, form: 'hiShort' } : null;
}
function nameLike(w: string, m: number, form: Form): string {
  if (form === 'hi') return HI[m - 1];
  if (form === 'hiShort') return HI_SHORT[m - 1];
  const full = EN[m - 1], s = form === 'long' ? full : full.slice(0, 3);
  if (w === w.toLowerCase()) return s;
  return w === w.toUpperCase() ? s.toUpperCase() : s[0].toUpperCase() + s.slice(1);
}

const MON_EN = '(?:january|february|march|april|may|june|july|august|september|october|november|december|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)';
const MON_HI = `(?:${[...HI, ...HI_SHORT].sort((a, b) => b.length - a.length).join('|')})(?![\\u0900-\\u0963\\u0966-\\u097F])`; // the danda (।, U+0964) ends a word
const MON = `(${MON_EN}(?![a-z])|${MON_HI})`;
const WD = `(?:(${DAY_EN.join('|')}|${DAY_EN.map((d) => d.slice(0, 3)).join('|')}|${DAY_HI.join('|')})(,? ))?`;
// weekday? [day–]day month year? | month year (JUL26, Mar-2023) | 2026-10-15 | 2026-10 | 15/10/2026
const DATES = new RegExp([
  `(?<![\\w\\u0900-\\u097F.₹,])${WD}(?:(\\d{1,2})([–-]))?(\\d{1,2})([ -])${MON}(?:([ -])(20\\d\\d|\\d\\d)(?![\\d:]))?`,
  `(?<![a-z\\u0900-\\u097F])${MON}([ -]?)(20\\d\\d|\\d\\d)(?![\\d,])`,
  '(?<!\\d)(20\\d\\d)-(\\d\\d)(?:-(\\d\\d))?(?![\\d-])',
  '(?<!\\d)(\\d\\d)/(\\d\\d)/(20\\d\\d)(?!\\d)',
].join('|'), 'gi');
// case-sensitive, so "may" the verb is left alone
const BARE = new RegExp(`(?<![A-Za-z\\u0900-\\u097F])(${EN.flatMap((x) => [x, x.slice(0, 3)]).map((x) => x[0].toUpperCase() + x.slice(1)).sort((a, b) => b.length - a.length).join('|')}|${MON_HI})(?![A-Za-z])`, 'g');

/** Move every date written in a text forward by k months. `copy` is for words written into a screen: it also moves a month
 *  named on its own ("September report card"), keeps a Sunday date on a Sunday, and leaves 31 March (the tax year's end) alone. */
export function shiftText(text: string, k: number, copy = false): string {
  if (!k) return text;
  const baseYear = Number(SAMPLE_ANCHOR.slice(0, 4));
  const held: string[] = []; const hold = (s: string) => { held.push(s); return `\u0001${held.length - 1}\u0002`; };
  let out = text.replace(DATES, (all, wd, wdSep, from, dash, day, sep, mon, ySep, yr, mon2, sep2, yr2, iy, im, id, dd, dm, dy) => {
    if (iy) {
      if (id) return real(+iy, +im, +id) ? hold(addMonths(`${iy}-${im}-${id}`, k)) : all;
      return +im >= 1 && +im <= 12 ? hold(addMonths(`${iy}-${im}-01`, k).slice(0, 7)) : all;
    }
    if (dd) { if (!real(+dy, +dm, +dd)) return all; const [y, m, d] = addMonths(`${dy}-${dm}-${dd}`, k).split('-'); return hold(`${d}/${m}/${y}`); }
    if (mon2) {
      const mo = monthOf(mon2)!, y = yr2.length === 2 ? 2000 + +yr2 : +yr2, n = addMonths(`${y}-${pad(mo.m)}-01`, k);
      return hold(nameLike(mon2, +n.slice(5, 7), mo.form) + sep2 + (yr2.length === 2 ? n.slice(2, 4) : n.slice(0, 4)));
    }
    const mo = monthOf(mon)!, y = yr ? (yr.length === 2 ? 2000 + +yr : +yr) : baseYear;
    if (!real(y, mo.m, +day)) return all;
    if (copy && mo.m === 3 && +day === 31) return hold(all);
    let n = addMonths(`${y}-${pad(mo.m)}-${pad(+day)}`, k);
    if (copy && wd && /^(Sun|रवि)/i.test(wd)) { // a Sunday call stays on a Sunday: the nearest one
      const w = weekday(n), move = w <= 3 ? -w : 7 - w; n = new Date(Date.parse(n + 'T00:00:00Z') + move * 864e5).toISOString().slice(0, 10);
    }
    const w = weekday(n), wdOut = !wd ? '' : (DAY_HI.includes(wd) ? DAY_HI[w] : wd.length === 3 ? DAY_EN[w].slice(0, 3) : DAY_EN[w]) + wdSep;
    const last = +n.slice(8, 10), d2 = day.length === 2 && day[0] === '0' ? pad(last) : String(last);
    return hold(wdOut + (from ? from + dash : '') + d2 + sep + nameLike(mon, +n.slice(5, 7), mo.form) + (yr ? ySep + (yr.length === 2 ? n.slice(2, 4) : n.slice(0, 4)) : ''));
  });
  if (copy) out = out.replace(BARE, (w) => { const mo = monthOf(w)!; return nameLike(w, ((mo.m - 1 + k) % 12) + 1, mo.form); });
  return out.replace(/\u0001(\d+)\u0002/g, (_, i) => held[+i]);
}

/** A copy of any plain value with every date in every string moved. */
export function shiftDates<T>(v: T, k: number): T {
  if (!k) return v;
  if (typeof v === 'string') return shiftText(v, k) as T;
  if (Array.isArray(v)) return v.map((x) => shiftDates(x, k)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, shiftDates(b, k)])) as T;
  return v;
}

export const shiftSample = (ds: Dataset, k: number): Dataset => (k ? { ...shiftDates(ds, k), sampleShift: k } : ds);

/** For the compiled screens: a date or month written into the design's own words, moved to the sample family's calendar.
 *  The screens call it only when they show the sample family (tools/dc2react.py), never on your own data. */
export const sampleCopy = (text: string): string => shiftText(text, sampleShift(), true);
