// Saying "this isn't a statement" only when it is clear (D-190). Every document here is invented.
import { describe, expect, it } from 'vitest';
import { FORMATS, synth } from './synth/statements';
import { statementPdf, truth, LAYOUTS } from './synth/anyBankPdf';
import { pdfLines } from '../src/ingest/pdfLines';
import { notStatement } from '../src/ingest/notStatement';

const PROSE = ['Notes for the weekend trip', 'We will meet at the station and take the early train to the hills.', 'Carry a jacket, as it is cold in the evening, and keep your water bottle with you.', 'The guide said that all of the trails are open, but it may rain on Sunday.'];
const NOT: Record<string, string[]> = {
  'plain writing': PROSE,
  'plain writing in Hindi': ['यात्रा के लिए नोट', 'हम सुबह स्टेशन पर मिलेंगे और पहली ट्रेन से पहाड़ों की ओर जाएँगे। शाम को ठंड हो सकती है इसलिए जैकेट साथ रखें।', 'यह रास्ता लंबा है और बारिश में बंद हो जाता है। पानी की बोतल भी साथ में रखना और समय पर आना, देर से आने वाले को छोड़ दिया जाएगा।'],
  'a resume': ['Asha Example', 'Product designer with six years of work on the design of apps for schools.', 'Led a team of four and worked with engineers to ship the new home screen.', 'Wrote the problem statement with users, and ran interviews in three cities. Jan 2021 to Mar 2024.', 'This is a list of my skills: research, prototyping and writing for the web.'],
  'an invoice that prints bank details': ['Tax Invoice', 'Example Furniture', 'Invoice date 04/11/2026', 'Table 1 4,500.00', 'Chair 2 3,000.00', 'Total 7,500.00', 'Pay to: Example Bank, IFSC ABCD0123456'],
  'a payslip': ['Example Pvt Ltd', 'Salary slip for November 2026', 'Basic 20,000.00', 'HRA 8,000.00', 'Net pay 28,000.00', 'Bank: HDFC Bank'],
  'an insurance policy': ['Policy Schedule', 'Start 01/04/2026', 'End 31/03/2027', 'Issued 28/03/2026', 'Premium 6,200.00', 'GST 1,116.00', 'Total 7,316.00'],
};
const MAYBE: Record<string, string[]> = {
  'a bank this app does not know': ['Example Gramin Bank', 'Account Statement', 'Date Particulars Withdrawal Deposit Balance', '01/11/2026 Tea 20.00 480.00'],
  'only column headings say so': [...PROSE, 'Date Narration Debit Credit'],
  'headings drawn as a picture: only rows are text': ['01/11/2026 Tea 20.00 480.00', '02/11/2026 Milk 60.00 420.00', '03/11/2026 Bus 20.00 400.00', ...PROSE],
  'dates and amounts on lines of their own': ['01 Nov 2026', 'Tea', '20.00', '02 Nov 2026', 'Milk', '60.00', '03 Nov 2026', 'Bus', '20.00', ...PROSE],
  'only a footer is text': ['The contents of this statement will be taken as correct if you do not tell us of any error in it within the next thirty days.', ...PROSE],
  'a letter from a bank': ['Example Bank', ...PROSE],
  'scrambled letters': ['Xq zrt plm wvk qqz bnm trw', ...Array(10).fill('Gjk wpq zzt mnb vcx qwr plk')],
  'an old Hindi font': Array(10).fill('esjk [kkrk fooj.k cSad '.repeat(2)),
  'too little text': ['Hello from the office'],
  'a statement in Hindi': ['खाता विवरण', ...PROSE],
  'a card bill': ['Your credit card bill', 'Minimum amount due 500.00', ...PROSE],
  'a CAS': ['Folio No: 123', ...PROSE],
  'a payment for an invoice': ['Example Bank', '01/11/2026 Invoice 400.00', '02/11/2026 Invoice 300.00', '03/11/2026 Tea 20.00'],
};
describe('notStatement', () => {
  for (const [name, lines] of Object.entries(NOT)) it(`yes: ${name}`, () => expect(notStatement(lines)).toBe(true));
  for (const [name, lines] of Object.entries(MAYBE)) it(`can't tell: ${name}`, () => expect(notStatement(lines)).toBe(false));
  it('a statement title beats another document’s title', () => expect(notStatement(['Tax Invoice', 'Credit Card Statement', ...PROSE])).toBe(false));
  it('never for a made-up statement, whole or with its heading lost', async () => {
    const files = FORMATS.flatMap((f) => [1, 2, 3].map((n) => synth(f, n).lines));
    for (const l of LAYOUTS) files.push((await pdfLines(await statementPdf(l, truth(3)))).lines);
    for (const lines of files) for (const cut of [0, 10, 20]) expect(notStatement(lines.slice(cut))).toBe(false);
  });
});
