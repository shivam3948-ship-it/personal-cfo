// The Credit tab's view (D-094, 8 Nov): what's due next, what you owe, each card and loan, and the credit score when a report
// exists. Since 10 Dec the dates come first, with the expected salary date among them and one line saying whether the bank
// balance covers what's due before it; that line is the engine's cashflowCheck (the same check Ask answers from), unchanged. Numbers from @core/finance/credit; this file only words them, in English and Hindi. Facts and how card interest
// works, nothing about which product to take (docs/03 §3 is about securities; no lender or card is suggested).
import type { Dataset } from '@core/types';
import { creditPicture } from '@core/finance/credit';
import { cashflowCheck } from '@core/finance/picture';
import { addDays } from '@core/dates';
import { inr } from '@core/money';
import { billLines } from './todayMine';
import { cleanMerchant } from './spends';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const dm = (iso: string) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}`;
const dmHi = (iso: string) => `${+iso.slice(8, 10)} ${MON_HI[+iso.slice(5, 7) - 1]}`;
const my = (iso: string) => `${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const myHi = (iso: string) => `${MON_HI[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const R0 = (p: number) => inr(Math.round(p / 100) * 100); // whole rupees for totals
const ord = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`;
const LOAN: Record<string, [string, string]> = { car: ['Car loan', 'कार लोन'], personal: ['Personal loan', 'पर्सनल लोन'], home: ['Home loan', 'होम लोन'], education: ['Education loan', 'एजुकेशन लोन'], other: ['Loan', 'लोन'] };

export function buildCredit(ds: Dataset, _s?: unknown, today?: string) {
  const c = creditPicture(ds, today);
  const cards = c.cards.map((b) => {
    const l = billLines(b, b.label);
    const cost = b.charges > 0 || b.carried > 0
      ? { en: `${b.charges > 0 ? `${R0(b.charges)} in interest and fees on your last ${b.statements} statement${b.statements === 1 ? '' : 's'}` : 'No interest charged'}${b.carried ? ` · ${b.carried} of the last ${b.cyclesChecked} bills not paid in full` : ''}`,
        hi: `${b.charges > 0 ? `पिछले ${b.statements} स्टेटमेंट में ${R0(b.charges)} ब्याज और फ़ीस` : 'कोई ब्याज नहीं लगा'}${b.carried ? ` · पिछले ${b.cyclesChecked} में से ${b.carried} बिल पूरे नहीं भरे` : ''}` }
      : b.cyclesChecked ? { en: `Earlier bills paid in full (${b.cyclesChecked} of ${b.cyclesChecked} we can see), no interest charged`, hi: `पिछले बिल पूरे भरे (जितने दिखते हैं, ${b.cyclesChecked} में से ${b.cyclesChecked}), कोई ब्याज नहीं लगा` } : null;
    // purchases in another currency: the bank's mark-up + GST is inside the rupee amount, estimated from its published rate (D-096)
    const f = b.forex, cur = f?.currencies.join('/') ?? '';
    const fx = f ? (f.fee
      ? { en: `${R0(f.paid)} spent in ${cur} · about ${R0(f.fee.amount)} of it is the bank's built-in mark-up + GST, if your card charges ${f.fee.rate.markupBp / 100}% + GST (${f.fee.rate.bank} ${f.fee.rate.card}'s rate)`,
          hi: `${cur} में ${R0(f.paid)} ख़र्च · अगर आपका कार्ड ${f.fee.rate.markupBp / 100}% + GST लेता है (${f.fee.rate.bank} ${f.fee.rate.card} की दर), तो इसमें लगभग ${R0(f.fee.amount)} बैंक का मार्क-अप और GST है` }
      : { en: `${R0(f.paid)} spent in ${cur} · the bank's mark-up is inside this amount`, hi: `${cur} में ${R0(f.paid)} ख़र्च · बैंक का मार्क-अप इसी रक़म में शामिल है` }) : null;
    return { ...l, nameHi: l.name.replace(/credit card/i, 'क्रेडिट कार्ड'), warnCost: b.charges > 0 || b.carried > 0, cost: cost?.en ?? '', costHi: cost?.hi ?? '', hasCost: !!cost, fx: fx?.en ?? '', fxHi: fx?.hi ?? '', hasFx: !!fx };
  });
  const loans = c.loans.map((l) => ({
    name: l.lender, kind: LOAN[l.type][0], kindHi: LOAN[l.type][1], emi: `${R0(l.emi)} a month`, emiHi: `${R0(l.emi)} हर महीने`,
    left: `${R0(l.outstanding)} left · ${l.emisLeft} EMIs · ends ${my(l.endDate)}`, leftHi: `${R0(l.outstanding)} बाक़ी · ${l.emisLeft} EMI · ${myHi(l.endDate)} तक`,
    rate: `${l.ratePct}% a year`, rateHi: `${l.ratePct}% सालाना`,
    interest: `about ${R0(l.interestLeft)} of interest still to pay, if every EMI is paid on time at today’s rate`, interestHi: `लगभग ${R0(l.interestLeft)} ब्याज और देना होगा, अगर हर EMI समय पर और इसी दर पर भरें`,
  }));
  const seen = c.seenEmis.map((e) => ({
    name: cleanMerchant(e.payee).replace(/[A-Z]{0,4}\d{6,}/gi, '').replace(/\s+/g, ' ').trim(), line: `${R0(e.amount)} every month, around the ${ord(e.day)} · seen in ${e.months} months`, lineHi: `हर महीने क़रीब ${e.day} तारीख़ को ${R0(e.amount)} · ${e.months} महीनों में दिखा`,
  }));
  // card bills paid from the bank with no card statement added: said as seen, with the amount and month, never as a balance (D-160)
  const sb = c.seenCardBills, sbN = sb?.lastMonth.payments ?? 0, sbM = sb ? +sb.last.slice(5, 7) - 1 : 0;
  const seenBills = sb ? {
    line: `${R0(sb.lastMonth.amount)} paid in ${MON[sbM]}${sbN > 1 ? `, in ${sbN} payments` : ''}`,
    lineHi: `${MON_HI[sbM]} में ${R0(sb.lastMonth.amount)} भरे${sbN > 1 ? `, ${sbN} भुगतान में` : ''}`,
    only: c.owe.total === 0 && !c.owe.unconfirmed.count, // nothing else is known to be owed: ₹0 would be a claim Munim can't make
  } : null;
  const due = c.due.map((d) => ({ iso: d.date, date: `${d.approx ? '~' : ''}${dm(d.date)}`, dateHi: `${d.approx ? '~' : ''}${dmHi(d.date)}`, label: d.kind === 'emi' && d.approx ? cleanMerchant(d.label).replace(/[A-Z]{0,4}\d{6,}/gi, '').replace(/\s+/g, ' ').trim() : d.label, what: d.kind === 'card' ? 'Card bill' : 'EMI', whatHi: d.kind === 'card' ? 'कार्ड बिल' : 'EMI', amount: inr(d.amount, 'auto') }));
  // ---- the dates up to payday, and whether the bank covers them ----
  // The phone's date when the statements are older than it, the way creditPicture counts its due dates.
  const now = today && today > c.asOf ? today : c.asOf;
  const cf = cashflowCheck(ds);
  // The salary marker only while the expected date is still ahead.
  const payday = cf.nextSalary && cf.nextSalary > now ? { iso: cf.nextSalary, date: dm(cf.nextSalary), dateHi: dmHi(cf.nextSalary) } : null;
  // The engine's window: after the statements' last date, up to the expected salary; with no salary, the 21 days after that date.
  const until = cf.nextSalary ?? addDays(c.asOf, 21);
  const inWindow = (iso: string) => (cf.nextSalary ? iso < until : iso <= until);
  const ahead = c.due.filter((d) => inWindow(d.date));
  // The cover line is shown only when it is true as written (review, 10 Dec). No line when:
  // - there is no bank balance, or more than one bank account (latestBankBalance is their total, and a bill is paid from one of them);
  // - the balance is older than the statements' last date (what left the bank in between is not subtracted);
  // - the window has passed (the expected salary date is behind the phone's date, or the 21 days are over);
  // - an EMI is only seen leaving the bank (no loan paper): cashflowCheck does not count those, on any date;
  // - a card bill or EMI listed above inside the window is not one the engine counted.
  const banks = new Set([...ds.accounts.filter((a) => a.kind === 'bank').map((a) => a.id), ...ds.txns.filter((t) => t.account.startsWith('bank:')).map((t) => t.account)]).size;
  const counted = ahead.every((d) => cf.dues.some((u) => u.kind === d.kind && u.date === d.date && u.amount === d.amount));
  const open = cf.nextSalary ? !!payday : now <= until;
  const A = (p: number) => inr(p, 'auto');
  const cover = cf.balance !== null && cf.balanceAfterDues !== null && banks === 1 && cf.balanceDate === c.asOf && open && c.seenEmis.length === 0 && ahead.length > 0 && counted ? (() => {
    const ok = cf.balanceAfterDues! >= 0, stale = cf.balanceDate! !== now, n = cf.dues.length;
    // whole rupees in the sentence; the math below it keeps the paise, so its three lines add up exactly
    const g = Math.abs(cf.balanceAfterDues!), bal = inr(cf.balance!), gap = g < 100 ? A(g) : inr(g), bd = dm(cf.balanceDate!), bdHi = dmHi(cf.balanceDate!);
    const win = cf.nextSalary ? 'before salary' : `by ${dm(until)}`, winHi = cf.nextSalary ? 'सैलरी से पहले' : `${dmHi(until)} तक`;
    const inBank = `${bal} in the bank${stale ? ` on ${bd}` : ''}`, inBankHi = stale ? `${bdHi} को बैंक में ${bal} थे` : `बैंक में ${bal} हैं`;
    return {
      ok,
      // not covered is said as today's fact (the balance against what is due), not as a forecast: money coming in is not counted (D-092)
      line: ok ? `${inBank} covers everything due ${win} ✓` : `${inBank} is ${gap} less than what’s due ${win}`,
      lineHi: ok ? `${inBankHi}। ${winHi} जो भरना है, वह सब इससे हो जाएगा ✓` : `${inBankHi}, जो ${winHi} के भुगतान से ${gap} कम हैं`,
      bankLabel: `In the bank (${bd})`, bankLabelHi: `बैंक में (${bdHi})`, bank: A(cf.balance!),
      dueLabel: `Due ${win} · ${n} payment${n === 1 ? '' : 's'}`, dueLabelHi: `${winHi} भरना है · ${n} भुगतान`, total: `−${A(cf.duesTotal)}`,
      items: cf.dues.map((u) => ({ date: dm(u.date), dateHi: dmHi(u.date), title: u.title, titleHi: u.titleHi, amount: A(u.amount) })),
      leftLabel: ok ? 'Left' : 'Short', leftLabelHi: ok ? 'बचेंगे' : 'कम', left: A(g),
      note: 'Day-to-day spending (food, cabs, groceries) and money coming in are not counted.', noteHi: 'रोज़मर्रा का खर्च (खाना, आना-जाना, किराना) और आने वाला पैसा इसमें नहीं गिना।',
    };
  })() : null;
  const sc = c.score;
  const score = sc ? {
    score: sc.score, asOf: sc.asOf,
    change: sc.change === null ? '' : sc.change < 0 ? `down ${-sc.change} since the last report` : sc.change > 0 ? `up ${sc.change} since the last report` : 'no change since the last report',
    changeHi: sc.change === null ? '' : sc.change < 0 ? `पिछली रिपोर्ट से ${-sc.change} कम` : sc.change > 0 ? `पिछली रिपोर्ट से ${sc.change} ज़्यादा` : 'पिछली रिपोर्ट जितना',
    down: (sc.change ?? 0) < 0,
    short: !sc.change ? '' : sc.change < 0 ? `down ${-sc.change}` : `up ${sc.change}`, shortHi: !sc.change ? '' : sc.change < 0 ? `${-sc.change} कम` : `${sc.change} ज़्यादा`,
    util: sc.utilisationReported !== null ? `Card use on the report: ${sc.utilisationReported}% of your limit` : '', utilHi: sc.utilisationReported !== null ? `रिपोर्ट में कार्ड इस्तेमाल: लिमिट का ${sc.utilisationReported}%` : '',
    enq: sc.enquiriesLast90Days.length ? `${sc.enquiriesLast90Days.length} new loan or card application${sc.enquiriesLast90Days.length === 1 ? '' : 's'} in 90 days` : '',
    enqHi: sc.enquiriesLast90Days.length ? `90 दिन में ${sc.enquiriesLast90Days.length} नए लोन या कार्ड आवेदन` : '',
  } : null;
  return {
    CR: {
      has: cards.length + loans.length + seen.length > 0 || !!seenBills, seenBills, anyData: ds.txns.length > 0, unseenLoans: c.owe.unseenLoans,
      owe: R0(c.owe.total), oweCards: R0(c.owe.cards), oweLoans: R0(c.owe.loans), hasLoans: c.owe.loans > 0,
      maybe: c.owe.unconfirmed.count ? { n: c.owe.unconfirmed.count, amount: R0(c.owe.unconfirmed.amount), only: c.owe.total === 0, certain: c.owe.cards > 0 } : null, // a past-due bill Munim can't see was paid: said beside the total, never as ₹0 owed (D-135)
      monthly: c.monthlyEmi ? R0(c.monthlyEmi) : '', share: c.emiShareOfSalary,
      due, cards, loans, seen, score, asOf: c.asOf,
      today: dm(now), todayHi: dmHi(now), payday, cover,
    },
  };
}
