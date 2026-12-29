import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { loadDemoWithPapers } from '../../../packages/core/tests/helpers';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { finalise } from '@core/ingest/finalise';
import { creditPicture } from '@core/finance/credit';
import { cashflowCheck } from '@core/finance/picture';
import { inr } from '@core/money';
import { tellsToExit } from '@/lib/agent/tradeWords';
import { buildCredit } from '@/lib/views/credit';
import Credit from '@/screens/Credit';

// The Credit tab since 10 Dec: the dates up to payday first, and one line saying whether the bank covers what's due before it.
// Every figure on the screen is the engine's (testing rule D-076); the cover line is cashflowCheck, shown only when it is true as written.
const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const render = (data: unknown, variant: 'standard' | 'bharat' = 'standard', open = 'none') => text(renderToStaticMarkup(createElement(Credit as never, { theme: 'light', variant, open, data } as never)));
const A = (p: number) => inr(p, 'auto');
const paise = (s: string) => Math.round(parseFloat(s.replace(/[−₹,]/g, '')) * 100);
type Cover = { ok: boolean; line: string; lineHi: string; bank: string; total: string; left: string; dueLabel: string; dueLabelHi: string; leftLabel: string; items: { date: string; title: string; amount: string }[] } | null;
type CR = { cover: Cover; payday: { iso: string; date: string } | null; due: { iso: string; date: string }[]; today: string };
const cr = (ds: Dataset, today?: string) => buildCredit(ds, undefined, today).CR as unknown as CR;

// A first-time saver's month: no salary credit, money in and out by UPI, one card. Synthetic, like every test dataset.
const upi = (o: { balance: number; emi?: boolean; cardDue?: string; after?: Txn[]; secondBank?: boolean }): Dataset => {
  let n = 0, bal = o.balance + 2000000;
  const row = (date: string, desc: string, amount: number, dir: 'debit' | 'credit'): Txn => {
    bal += dir === 'credit' ? amount : -amount;
    return { id: `u${++n}`, date, desc, amount, dir, balance: bal, account: 'bank:4521', source: 'bank_statement', sourceFile: 'b.pdf' };
  };
  const txns: Txn[] = [];
  const emi = (d: string) => { if (o.emi) txns.push(row(d, 'ACH D- EXAMPLE FINSERV EMI 77120045', 215000, 'debit')); };
  emi('2026-08-03');
  txns.push(row('2026-08-06', 'UPI/CR/622011/RAMESH TRADERS', 1450000, 'credit'), row('2026-08-09', 'UPI/622019/KIRANA STORE', 380000, 'debit'), row('2026-08-21', 'UPI/CR/623301/SUNITA DEVI', 600000, 'credit'), row('2026-08-24', 'UPI/623377/MOBILE RECHARGE', 29900, 'debit'));
  emi('2026-09-03');
  txns.push(row('2026-09-11', 'UPI/CR/625410/RAMESH TRADERS', 900000, 'credit'), row('2026-09-12', 'UPI/625418/KIRANA STORE', 412000, 'debit'), row('2026-09-28', 'UPI/627001/CHEMIST', 64000, 'debit'));
  emi('2026-10-03');
  txns.push(row('2026-10-02', 'UPI/CR/628120/SUNITA DEVI', 1100000, 'credit'), row('2026-10-14', 'UPI/629904/KIRANA STORE', 355000, 'debit'));
  const last = row('2026-10-20', 'UPI/630017/PETROL PUMP', 50000, 'debit');
  last.balance = o.balance; // the closing balance this case is about
  txns.push(last);
  txns.push({ id: 'c1', date: '2026-10-05', desc: 'CLOTH HOUSE', amount: 420000, dir: 'debit', account: 'card:1234', source: 'card_statement', sourceFile: 'c.pdf' });
  if (o.secondBank) txns.push({ id: 's1', date: '2026-10-20', desc: 'UPI/630020/TEA STALL', amount: 2000, dir: 'debit', balance: 50000, account: 'bank:7788', source: 'bank_statement', sourceFile: 'b2.pdf' });
  txns.push(...(o.after ?? []));
  const d: Dataset = { ...emptyDataset(), accounts: [{ id: 'bank:4521', kind: 'bank', label: 'Example Bank ••4521', last4: '4521' }, { id: 'card:1234', kind: 'card', label: 'Example Bank credit card ••1234', last4: '1234' }],
    cardStatements: [{ account: 'card:1234', file: 'c.pdf', periodStart: '2026-09-19', periodEnd: '2026-10-18', dueDate: o.cardDue ?? '2026-11-05', prevBalance: 0, payments: 0, purchases: 420000, credits: 0, charges: 0, totalDue: 420000, minDue: 21000 }], txns };
  if (o.secondBank) d.accounts.push({ id: 'bank:7788', kind: 'bank', label: 'Other Bank ••7788', last4: '7788' });
  finalise(d); return d;
};

describe('Credit tab: dates up to payday', () => {
  it('with loan papers and a report: the salary date sits among the dues, and the cover line and its math are cashflowCheck’s figures', async () => {
    const ds = await loadDemoWithPapers(); const cf = cashflowCheck(ds); const c = creditPicture(ds); const v = cr(ds);
    expect(cf.nextSalary).toBe('2026-11-01'); expect(v.payday?.iso).toBe(cf.nextSalary);
    const cv = v.cover!;
    expect(cv.ok).toBe(true);
    expect(cv.bank).toBe(A(cf.balance!)); expect(cv.total).toBe(`−${A(cf.duesTotal)}`); expect(cv.left).toBe(A(cf.balanceAfterDues!));
    expect(cv.items.map((i) => i.amount)).toEqual(cf.dues.map((u) => A(u.amount)));
    expect(cv.items.map((i) => i.title)).toEqual(cf.dues.map((u) => u.title));
    expect(cv.line).toBe(`${inr(cf.balance!)} in the bank covers everything due before salary ✓`);
    expect(cv.dueLabel).toBe(`Due before salary · ${cf.dues.length} payments`);
    // the math adds up exactly, twice over: the listed payments make the total, and bank − total = left
    expect(cv.items.reduce((a, i) => a + paise(i.amount), 0)).toBe(paise(cv.total));
    expect(paise(cv.bank) - paise(cv.total)).toBe(paise(cv.left));
    // every card bill and EMI drawn before the salary marker is one the engine counted
    for (const d of c.due.filter((x) => x.date < cf.nextSalary!)) expect(cf.dues.some((u) => u.date === d.date && u.amount === d.amount)).toBe(true);

    const en = render(buildCredit(ds));
    const order = ['Due next', 'Today · 15 Oct', '20 Oct · Orbit Finserv', '24 Oct · Credit card ••9012', 'Around 1 Nov · salary expected', '5 Nov · Kestrel Auto Finance', cv.line, 'Show the math', 'What you owe', 'Cards and loans', '1 card · 2 loans', 'Credit score', '768 · down 23'];
    const at = order.map((s) => en.indexOf(s));
    expect(at.every((i) => i >= 0), `missing: ${order.filter((_, i) => at[i] < 0).join(' | ')}`).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at); // the dates first, the total second, the parts last
    expect(en).not.toContain(cv.left); // the math stays closed until asked for

    const math = render(buildCredit(ds), 'standard', 'math');
    for (const s of ['Hide math', `In the bank (15 Oct) ${cv.bank}`, `Due before salary · 5 payments ${cv.total}`, `Left ${cv.left}`, 'Day-to-day spending (food, cabs, groceries) and money coming in are not counted.']) expect(math).toContain(s);
    for (const u of cf.dues) expect(math).toContain(`${u.title} ${A(u.amount)}`);
  });

  it('the same family in Hindi: the same figures, and none of the English lines', async () => {
    const ds = await loadDemoWithPapers(); const cv = cr(ds).cover!;
    const hi = render(buildCredit(ds), 'bharat', 'math');
    for (const s of ['आगे क्या भरना है', 'आज · 15 अक्टूबर', 'लगभग 1 नवंबर · सैलरी आने की उम्मीद', cv.lineHi, 'हिसाब छिपाएँ', 'बैंक में (15 अक्टूबर)', 'सैलरी से पहले भरना है · 5 भुगतान', 'बचेंगे', 'कार्ड और लोन', '1 कार्ड · 2 लोन', '768 · 23 कम']) expect(hi).toContain(s);
    expect(cv.lineHi).toBe(`बैंक में ${cv.line.split(' ')[0]} हैं। सैलरी से पहले जो भरना है, वह सब इससे हो जाएगा ✓`);
    for (const s of [cv.bank, cv.total, cv.left]) expect(hi).toContain(s);
    for (const s of ['Due next', 'Today', 'salary expected', 'Show the math', 'Hide math', 'in the bank', 'Left', 'payments', 'Cards and loans', 'What you owe', 'Credit score', 'down 23']) expect(hi).not.toContain(s);
    expect(hi).not.toMatch(/NaN|undefined|null/);
  });

  it('the sheets: each card and loan keeps its words, one open at a time; the score keeps its three lines', async () => {
    const ds = await loadDemoWithPapers(); const c = creditPicture(ds);
    for (const v of ['standard', 'bharat'] as const) {
      const t = render(buildCredit(ds), v, 'parts');
      for (const l of c.loans) expect(t).toContain(l.lender);
      expect(t).toContain(inr(Math.round(c.owe.cards / 100) * 100)); expect(t).toContain(inr(Math.round(c.owe.loans / 100) * 100)); // the split moved into the sheet
      expect(t).not.toMatch(/NaN|undefined|null/);
    }
    const en = render(buildCredit(ds), 'standard', 'parts');
    expect(en).toContain('Minimum ₹1,817. Pay the full ₹36,343 by 24 Oct'); // the card opens first, with the minimum-due line beside the minimum (D-092)
    expect(en).toContain('₹12,601 a month'); expect(en).not.toContain('left · 29 EMIs'); // the loans are closed rows
    const score = render(buildCredit(ds), 'standard', 'score');
    for (const s of ['down 23 since the last report', 'Card use on the report: 28.5% of your limit', '2 new loan or card applications in 90 days']) expect(score).toContain(s);
  });

  it('the sample family as real users see it: EMIs from the bank, the same cover line, no balance, rate or score (D-186)', async () => {
    const ds = await loadDemo(), cf = cashflowCheck(ds), papers = cashflowCheck(await loadDemoWithPapers()), cv = cr(ds).cover!;
    expect([cf.duesTotal, cf.balanceAfterDues]).toEqual([papers.duesTotal, papers.balanceAfterDues]); expect(cf.dues.some((u) => u.amount === 1018100)).toBe(true);
    expect(cv.ok).toBe(true); expect(cv.items.reduce((a, i) => a + paise(i.amount), 0)).toBe(paise(cv.total)); expect(paise(cv.bank) - paise(cv.total)).toBe(paise(cv.left));
    const en = render(buildCredit(ds)) + render(buildCredit(ds), 'standard', 'parts'), hi = render(buildCredit(ds), 'bharat') + render(buildCredit(ds), 'bharat', 'parts');
    for (const s of ['~20 Oct · Orbit Finserv', '~5 Nov · Kestrel Auto Finance', cv.line, 'EMIs: ₹22,782 a month', 'Plus 2 loans whose balance Munim can’t see yet', '1 card · 2 other EMIs', 'EMI seen in your bank statement', 'Your credit report']) expect(en).toContain(s);
    for (const s of [cv.lineHi, 'हर महीने ₹22,782', 'और 2 लोन जिनकी बाक़ी रक़म अभी नहीं दिखती', '1 कार्ड · 2 और EMI']) expect(hi).toContain(s);
    for (const t of [en, hi]) expect(t).not.toMatch(/768|13\.5%|EMIs left|₹0(?![\d,])|NaN|undefined|null/);
  });

  it('irregular income, UPI-heavy: no salary marker; the line is the engine’s 21-day check, dated', () => {
    const ds = upi({ balance: 930000 }); const cf = cashflowCheck(ds); const v = cr(ds, '2026-10-22');
    expect(cf.nextSalary).toBeNull(); expect(v.payday).toBeNull();
    expect(cf.dues.map((u) => u.amount)).toEqual([420000]);
    const cv = v.cover!;
    expect(cv.ok).toBe(true);
    expect(cv.line).toBe('₹9,300 in the bank on 20 Oct covers everything due by 10 Nov ✓'); // 20 Oct + 21 days; the balance is dated because the phone's date is later
    expect(cv.lineHi).toBe('20 अक्टूबर को बैंक में ₹9,300 थे। 10 नवंबर तक जो भरना है, वह सब इससे हो जाएगा ✓');
    expect(cv.bank).toBe(A(cf.balance!)); expect(cv.total).toBe(`−${A(cf.duesTotal)}`); expect(cv.left).toBe(A(cf.balanceAfterDues!));
    expect(paise(cv.bank) - paise(cv.total)).toBe(paise(cv.left));
    const en = render(buildCredit(ds, undefined, '2026-10-22'));
    expect(en).toContain('Today · 22 Oct'); expect(en).toContain('5 Nov · Example Bank credit card ••1234'); expect(en).not.toContain('salary');
    expect(en).toContain('1 card'); expect(en).toContain('Your credit report'); // no report: the fake door stays
    const hi = render(buildCredit(ds, undefined, '2026-10-22'), 'bharat', 'math');
    expect(hi).toContain('10 नवंबर तक भरना है · 1 भुगतान'); expect(hi).not.toContain('सैलरी');
  });

  it('not covered: today’s fact (the balance against what is due), not a forecast; the engine’s shortfall and no instruction', () => {
    const ds = upi({ balance: 250000 }); const cf = cashflowCheck(ds); const cv = cr(ds).cover!;
    expect(cf.balanceAfterDues).toBe(-170000);
    expect(cv.ok).toBe(false);
    expect(cv.line).toBe('₹2,500 in the bank is ₹1,700 less than what’s due by 10 Nov'); expect(cv.lineHi).toBe('बैंक में ₹2,500 हैं, जो 10 नवंबर तक के भुगतान से ₹1,700 कम हैं');
    const later = cr(ds, '2026-10-22').cover!; // the phone's date is past the statements: the balance is dated in both languages
    expect(later.line).toBe('₹2,500 in the bank on 20 Oct is ₹1,700 less than what’s due by 10 Nov'); expect(later.lineHi).toBe('20 अक्टूबर को बैंक में ₹2,500 थे, जो 10 नवंबर तक के भुगतान से ₹1,700 कम हैं');
    expect(cv.leftLabel).toBe('Short'); expect(cv.left).toBe(A(-cf.balanceAfterDues!));
    const en = render(buildCredit(ds), 'standard', 'math');
    expect(en).toContain('Short ₹1,700'); expect(en).toContain('money coming in are not counted');
    expect(en).not.toMatch(/\b(borrow|take a loan|move money|transfer|should|must|will fall short)\b/i);
    expect(render(buildCredit(ds), 'bharat', 'math')).not.toContain('पड़ेंगे');
  });

  it('an EMI only seen leaving the bank is counted in the engine’s check, so the cover line is there and includes it (D-186)', () => {
    const ds = upi({ balance: 930000, emi: true }); const cf = cashflowCheck(ds); const c = creditPicture(ds, '2026-10-22'); const v = cr(ds, '2026-10-22');
    expect(c.seenEmis.length).toBe(1);
    expect(c.due.some((d) => d.approx && d.date === '2026-11-03')).toBe(true); // drawn on the dates, inside the 21 days
    expect(cf.dues.map((u) => u.amount)).toEqual([215000, 420000]); // and counted: before D-186 it was drawn but left out of the sum
    expect(v.cover!.ok).toBe(true); expect([v.cover!.total, v.cover!.left]).toEqual(['−₹6,350', '₹2,950']); // 2,150 + 4,200; 9,300 − 6,350
    const en = render(buildCredit(ds, undefined, '2026-10-22'));
    expect(en).toContain('~3 Nov'); expect(en).toContain('covers everything due by 10 Nov'); expect(en).toContain('Show the math');
    expect(en).toContain('1 card · 1 other EMI'); expect(en).toContain('Plus 1 loan whose balance Munim can’t see yet');
    expect(render(buildCredit(ds, undefined, '2026-10-22'), 'standard', 'parts')).toContain('EMI seen in your bank statement');
    // once its day has passed the EMI rolls to next month and off the drawn dates, but it still left the bank inside the window: still counted
    const rolled = cr(upi({ balance: 500000, emi: true }), '2026-11-04');
    expect(rolled.due.some((d) => d.iso === '2026-12-03')).toBe(true); expect(rolled.cover).toMatchObject({ ok: false, left: '₹1,350' }); // 5,000 − 6,350
  });

  it('no line when the balance is not the whole, current picture: a second bank account, or statements that run past the bank’s last day', () => {
    // latestBankBalance is both accounts' total and a bill is paid from one, so neither "covers" nor "less than" is safe to say
    const two = upi({ balance: 930000, secondBank: true });
    expect(cashflowCheck(two).balance).not.toBeNull(); expect(cr(two).cover).toBeNull();
    // a card row after the bank statement ends: the balance is older than the date the engine counts dues from
    const gap = upi({ balance: 930000, cardDue: '2026-11-20', after: [{ id: 'c2', date: '2026-11-02', desc: 'SHOE SHOP', amount: 90000, dir: 'debit', account: 'card:1234', source: 'card_statement', sourceFile: 'c.pdf' }] });
    const cf = cashflowCheck(gap);
    expect(cf.balanceDate).toBe('2026-10-20'); expect(cf.dues.length).toBeGreaterThan(0); expect(cr(gap).cover).toBeNull();
    for (const ds of [two, gap]) expect(render(buildCredit(ds))).not.toMatch(/covers everything|less than what|Show the math/);
  });

  it('the printed "by" date is the engine’s own 21-day window: a bill on day 21 is counted, on day 22 it is not', () => {
    expect(cashflowCheck(upi({ balance: 930000, cardDue: '2026-11-10' })).dues.length).toBe(1);
    expect(cr(upi({ balance: 930000, cardDue: '2026-11-10' })).cover!.line).toContain('due by 10 Nov');
    expect(cashflowCheck(upi({ balance: 930000, cardDue: '2026-11-11' })).dues.length).toBe(0);
    expect(cr(upi({ balance: 930000, cardDue: '2026-11-11' })).cover).toBeNull();
  });

  it('a card whose bill needs a look says so on the row, not only inside the sheet', () => {
    const ds = upi({ balance: 930000, cardDue: '2026-10-12' }); // due before the bank statement ends, and no payment in it
    const k = (buildCredit(ds).CR as unknown as { cards: { warn: boolean; status: string }[] }).cards[0];
    expect(k.status).toBe('not_seen'); expect(k.warn).toBe(true);
    expect(render(buildCredit(ds))).toContain('Cards and loans 1 card to check'); expect(render(buildCredit(ds), 'bharat')).toContain('1 कार्ड देख लें');
    expect(render(buildCredit(ds), 'standard', 'parts')).toContain('No payment to this card by 12 Oct in the statements you added');
  });

  it('old statements: the balance is dated; once the expected salary date has passed there is no marker and no line', async () => {
    const ds = await loadDemo();
    const later = cr(ds, '2026-10-22');
    expect(later.payday?.iso).toBe('2026-11-01'); expect(later.today).toBe('22 Oct');
    expect(later.cover!.line).toContain('in the bank on 15 Oct covers everything due before salary');
    expect(later.cover!.lineHi).toContain('15 अक्टूबर को बैंक में');
    const past = cr(ds, '2026-11-02');
    expect(past.payday).toBeNull(); expect(past.cover).toBeNull();
    expect(render(buildCredit(ds, undefined, '2026-11-02'))).not.toMatch(/salary expected|covers everything|Short by/);
  });

  it('no bank statement: no line; nothing due: it says so, with no salary marker hanging alone', () => {
    const cardOnly = upi({ balance: 930000 }); cardOnly.txns = cardOnly.txns.filter((t) => t.account.startsWith('card:')); cardOnly.accounts = cardOnly.accounts.filter((a) => a.kind === 'card'); finalise(cardOnly);
    expect(cashflowCheck(cardOnly).balance).toBeNull(); expect(cr(cardOnly).cover).toBeNull();
    const paid = upi({ balance: 930000 }); paid.cardStatements[0].payments = 0; paid.cardStatements[0].totalDue = 0; paid.cardStatements[0].minDue = 0; finalise(paid);
    const v = cr(paid); expect(v.due.length).toBe(0); expect(v.cover).toBeNull();
    const en = render(buildCredit(paid)); expect(en).toContain('No card bill or EMI ahead that Munim can see.'); expect(en).not.toContain('salary expected');
    expect(render(buildCredit(paid), 'bharat')).toContain('अभी कोई कार्ड बिल या EMI आगे नहीं दिख रही।');
  });

  it('no instruction to sell, stop or exit anywhere on the screen or its sheets (D-051), and no lender or card is suggested (D-094)', async () => {
    const ds = await loadDemo();
    for (const v of ['standard', 'bharat'] as const) for (const open of ['none', 'math', 'parts', 'score']) {
      const t = render(buildCredit(ds), v, open);
      expect(tellsToExit(t), `${v}/${open}`).toBe(false);
      expect(t).not.toMatch(/prepay|balance transfer|consolidat|refinanc/i);
    }
  });

  it('the design keeps the floors: no text under 13px, no control under 44px', () => {
    const src = readFileSync('designs/Credit.dc.html', 'utf8');
    const sizes = [...src.matchAll(/font-size: ?([\d.]+)px/g)].map((m) => +m[1]).concat([...src.matchAll(/size: '([\d.]+)px'/g)].map((m) => +m[1]));
    expect(sizes.length).toBeGreaterThan(20); expect(Math.min(...sizes)).toBeGreaterThanOrEqual(13);
    const controls = [...src.matchAll(/<button[^>]*style="([^"]*)"/g)].map((m) => m[1]);
    expect(controls.length).toBeGreaterThanOrEqual(7);
    for (const s of controls) { const h = /(?:min-)?height: ?(\d+)px/.exec(s); expect(h, s.slice(0, 60)).not.toBeNull(); expect(+h![1]).toBeGreaterThanOrEqual(44); }
  });
});
