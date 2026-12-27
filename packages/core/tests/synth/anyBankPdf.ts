// Made-up savings statements as real PDFs, in layouts no reader knows, for the any-bank reader (anyBank.ts). The rows come from
// the seeded synthetic months in statements.ts; here they are drawn at column positions, so the test covers pdf.js too.
// The layouts are invented to vary what banks vary (headings, date style, order, where a mark sits), not copied from real ones.
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { inr, synth, type Row } from './statements';

export type Layout = 'two_columns' | 'year_below' | 'one_amount_newest_first' | 'zeros_and_centred' | 'mark_on_amount';
export const LAYOUTS: Layout[] = ['two_columns', 'year_below', 'one_amount_newest_first', 'zeros_and_centred', 'mark_on_amount'];
export interface Opts {
  ends?: boolean; swapHeads?: boolean; title?: string; noMark?: boolean; balanceMark?: string; closing?: string; rows?: Row[];
  /** Rows left out of the PDF, or printed so that they can't be read: the date or the amount as a word. */
  drop?: number[]; garbleDate?: number[]; garbleAmount?: number[]; date?: { row: number; to: string };
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (d: string) => ({ y: d.slice(0, 4), m: d.slice(5, 7), d: d.slice(8, 10), mon: MON[+d.slice(5, 7) - 1] });
export const truth = (seed: number) => synth('sbi_savings', seed).rows;
export const openingOf = (rows: Row[]) => rows[0].balance! - (rows[0].dir === 'credit' ? rows[0].amount : -rows[0].amount);

export async function statementPdf(layout: Layout, rows: Row[], o: Opts = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  let page: PDFPage = doc.addPage([595, 842]), y = 800;
  const at = (s: string, x: number, yy = y, f: PDFFont = font) => page.drawText(s, { x, y: yy, size: 8, font: f });
  const right = (s: string, r: number, yy = y) => at(s, r - font.widthOfTextAtSize(s, 8), yy);
  const one = layout === 'one_amount_newest_first' || layout === 'mark_on_amount';
  const heads = () => {
    at(layout === 'year_below' ? 'Txn Date' : 'Date', 40); at(layout === 'zeros_and_centred' ? 'Particulars' : 'Description', 130);
    if (one) { right('Amount (INR)', 430); if (layout === 'one_amount_newest_first') at('Dr/Cr', 445); right('Balance (INR)', 555); }
    else { const [a, b] = o.swapHeads ? ['Deposits', 'Withdrawals'] : ['Withdrawals', 'Deposits']; right(a, 400); right(b, 480); right('Balance', 555); }
    y -= 18;
  };
  const turn = () => { page = doc.addPage([595, 842]); y = 800; heads(); };
  at(o.title ?? 'Example Gramin Bank', 40); y -= 12; at('Account Number : 12345678904321', 40); y -= 12;
  const days = rows.map((r) => r.date).sort(), f = parts(days[0]), t = parts(days.at(-1)!);
  at(`Statement period ${f.d} ${f.mon} ${f.y} to ${t.d} ${t.mon} ${t.y}`, 40); y -= 24; heads();
  if (o.ends) { at('Opening Balance', 130); right(inr(openingOf(rows)), 555); y -= 14; }
  const order = rows.map((_, i) => i); if (layout === 'one_amount_newest_first') order.reverse();
  for (const i of order) {
    if (o.drop?.includes(i)) continue;
    if (y < 80) { at('This is a computer generated statement', 40, 40); turn(); }
    const x = rows[i], p = parts(o.date?.row === i ? o.date.to : x.date), amount = o.garbleAmount?.includes(i) ? 'H,QQQ.QQ' : inr(x.amount);
    const narr = `UPI/${x.dir === 'debit' ? 'DR' : 'CR'}/61234${String(i).padStart(4, '0')}`, bal = inr(x.balance!) + (o.balanceMark ?? '');
    const gd = o.garbleDate?.includes(i);
    if (layout === 'zeros_and_centred') { at(narr, 130, y); y -= 5; at(gd ? '??' : `${p.d}-${p.m}-${p.y}`, 40); right(x.dir === 'debit' ? amount : '0.00', 400); right(x.dir === 'credit' ? amount : '0.00', 480); right(bal, 555); y -= 5; at(x.payee, 130); y -= 16; continue; }
    if (layout === 'year_below') { at(gd ? '??' : `${+p.d} ${p.mon}`, 40); at(gd ? '??' : p.y, 40, y - 9); }
    else if (layout === 'two_columns') at(gd ? '??' : `${+p.d} ${p.mon} ${p.y}`, 40);
    else if (layout === 'one_amount_newest_first') at(gd ? '??' : `${p.d}/${p.m}/${p.y}`, 40);
    else at(gd ? '??' : `${p.d}-${p.mon}-${p.y.slice(2)}`, 40);
    at(narr, 130); at(x.payee, 130, y - 9);
    if (one) { right(`${amount}${layout === 'mark_on_amount' && !o.noMark ? (x.dir === 'debit' ? ' Dr' : ' Cr') : ''}`, 430); if (layout === 'one_amount_newest_first' && !o.noMark) at(x.dir === 'debit' ? 'DR' : 'CR', 447); }
    else right(amount, x.dir === 'debit' ? 400 : 480);
    right(bal, 555); y -= 24;
  }
  if (o.ends) { at('Closing Balance', 130); right(o.closing ?? inr(rows.at(-1)!.balance!), 555); y -= 14; }
  return doc.save();
}
