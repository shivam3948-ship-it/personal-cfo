// Foundation-first guidance (D-021): debt → emergency fund → protection → invest the surplus.
// Deterministic: every recommendation and number comes from the user's documents plus disclosed rules of thumb.
// Category-level only: never names a fund, stock or insurance product.
import { GOLD_MERCHANTS } from './categorize';
import type { Dataset, Paise } from '../types';
import { asOfDate, latestBankBalance, monthPictures, unusual } from './picture';
import { safetyNet, starterBuffer } from './essentials';
import { loanStatus, simulatePrepayment } from './loans';
import { annualPremium, policyView } from './insurance';
import { addMonths, spokenDate } from '../dates';
import { inr, sum } from '../money';

export const RULES = {
  highInterestPct: 12, // loans at or above this annual rate are "high-interest" (our threshold, disclosed)
  emergencyTargetMonths: 6, // upper end of the common 3–6 month rule; one salary, so we use 6
  emergencyMinMonths: 3,
  termCoverTimesIncome: 10, // a commonly cited rule of thumb, not a regulation
  copayWarnYears: 2,
} as const;

/** The one table for "where should this money go", by when it's needed (D-051 review): categories only, never a fund. */
export const BY_HORIZON = {
  en: 'Match money to when you need it: within 3 years, an FD or a liquid fund; 3 to 7 years, a low-cost multi-asset or hybrid fund; 7 years or more, a low-cost index fund through a SIP, if you can sit through market falls.',
  hi: 'पैसा कब चाहिए, उसके हिसाब से: 3 साल के अंदर, FD या लिक्विड फ़ंड; 3 से 7 साल, कम खर्च वाला मल्टी-एसेट या हाइब्रिड फ़ंड; 7 साल या ज़्यादा, कम खर्च वाला इंडेक्स फ़ंड SIP से, अगर बाज़ार की गिरावट में टिके रह सकें।',
};
export const DISCLAIMER = {
  en: 'Guidance from your own documents and common rules of thumb. For education only, not investment advice; Munim doesn’t have an investment adviser licence yet. Insurance points are general, not a policy recommendation.',
  hi: 'यह आपके दस्तावेज़ों और आम नियमों पर आधारित है। सिर्फ़ जानकारी के लिए, निवेश सलाह नहीं; मुनीम के पास अभी निवेश सलाहकार का लाइसेंस नहीं है। बीमा के बारे में बातें सामान्य हैं, किसी पॉलिसी की सिफ़ारिश नहीं।',
};

/** Said before any "where to invest" when loan papers and policies couldn't be read: neither is known to be fine (D-186). */
export const UNCHECKED_FIRST = {
  en: `Munim hasn’t checked your loans or insurance, because it can’t read those papers yet. If a loan charges you 12% a year or more, or your family has no health cover, do that first.`,
  hi: 'मुनीम ने आपके लोन और बीमा नहीं जाँचे, क्योंकि वह अभी ये कागज़ नहीं पढ़ सकता। अगर किसी लोन पर साल का 12% या ज़्यादा ब्याज है, या परिवार का हेल्थ कवर नहीं है, तो पहले वह कीजिए।',
};
export type StepId = 'cash_flow' | 'card_debt' | 'high_interest_loans' | 'emergency_fund' | 'health_cover' | 'life_cover' | 'savings_policies' | 'invest_surplus';
export interface Step {
  id: StepId; order: number; status: 'done' | 'todo' | 'review' | 'unknown';
  finding: string; recommendation: string; basis: string;
  numbers: Record<string, Paise | number | string | boolean | null>;
}

/** No loan paper or policy in the data: Munim hasn't seen one, which says nothing about whether the person has one (D-186). */
const NOT_READ = {
  loans: 'Not checked: Munim can’t read loan papers yet, so it doesn’t know what any loan costs.',
  policies: 'Not checked: Munim can’t read insurance policies yet.',
};

export function foundationPlan(ds: Dataset) {
  const asOf = asOfDate(ds);
  const steps: Step[] = [];
  const pics = monthPictures(ds).filter((p) => p.complete && p.incomeKnown); // a month whose income the statement doesn't show says nothing about what is left (D-158)
  const avgIncome = pics.length ? Math.round(sum(pics.map((p) => p.income)) / pics.length) : null;
  const avgSurplus = pics.length ? Math.round(sum(pics.map((p) => p.surplus)) / pics.length) : null;

  // 0. Spending vs income: the base of everything else.
  const negMonths = pics.filter((p) => p.surplus < 0);
  const bigOneOff = unusual(ds).find((u) => u.kind === 'large_txn');
  const deficitHeavy = negMonths.length >= 2 || (avgSurplus !== null && avgIncome !== null && avgSurplus < -0.05 * avgIncome);
  steps.push({
    id: 'cash_flow', order: 0, status: avgSurplus === null ? 'unknown' : deficitHeavy ? 'todo' : negMonths.length ? 'review' : 'done',
    finding: avgSurplus === null ? 'No complete month of bank data with a known income.' : `Over ${pics.length} months, ${avgSurplus < 0 ? `${inr(-avgSurplus)} a month more than your income went out on average` : `${inr(avgSurplus)} a month of your income was left on average`}, after spending, EMIs and investments; in ${negMonths.length} month(s) more went out than your income, investments included${bigOneOff ? ` (largest one-off: ${bigOneOff.merchant} ${inr(bigOneOff.amount)})` : ''}.`,
    recommendation: negMonths.length ? 'Plan big purchases ahead and keep what goes out each month, investments included, below income; what is left after spending, EMIs and investments is what every later step runs on.' : 'What goes out stays below income; keep it that way.',
    basis: 'complete months of bank and card data; income minus true spend and committed outflows',
    numbers: { ...(avgSurplus !== null && avgSurplus < 0 ? { average_monthly_shortfall_after_spending_emis_and_investments: -avgSurplus } : { average_monthly_left_over_after_spending_emis_and_investments: avgSurplus }), deficit_months: negMonths.length, months_checked: pics.length },
  });

  // 1. Revolving credit card debt: paid less than the previous balance, or finance charges.
  const cards = [...ds.cardStatements].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const revolving = cards.filter((s, i) => i > 0 && (s.charges > 0 || s.payments < s.prevBalance));
  const cardRate = ds.docs.map((d) => d.text.match(/([\d.]+)\s*%\s*per month/i)?.[1]).find(Boolean) ?? null;
  steps.push({
    id: 'card_debt', order: 1, status: !cards.length ? 'unknown' : revolving.length ? 'todo' : 'done',
    finding: !cards.length ? 'No card statements uploaded.' : revolving.length ? `Card balance carried over in ${revolving.length} of ${cards.length - 1} cycles.` : `Card paid in full in all ${cards.length - 1} cycles with no finance charges.`,
    recommendation: revolving.length ? 'Pay the full card bill every month before anything else; card interest is the most expensive debt you can carry.' : 'Keep paying the card in full.',
    basis: `card statements${cardRate ? `; statement interest rate ${cardRate}% per month` : ''}`,
    numbers: { cycles_checked: Math.max(0, cards.length - 1), cycles_revolving: revolving.length, finance_charges: sum(cards.map((s) => s.charges)), card_rate_per_month_pct: cardRate ? Number(cardRate) : null },
  });

  // 2. High-interest loans, ranked by net saving per rupee prepaid now (or when allowed).
  const probe = 5000000; // ₹50,000 probe amount for ranking
  const loans = ds.loans.map((l) => ({ l, st: loanStatus(l, asOf), sim: simulatePrepayment(l, probe, asOf) })).filter((x) => x.st.outstanding > 0);
  const high = loans.filter((x) => x.l.ratePct >= RULES.highInterestPct || x.l.type === 'personal');
  const best = loans.filter((x) => x.sim.allowed).sort((a, b) => b.sim.netSaving - a.sim.netSaving)[0];
  const offer = [...ds.offers].sort((a, b) => a.ratePct - b.ratePct)[0];
  steps.push({
    id: 'high_interest_loans', order: 2, status: !ds.loans.length ? 'unknown' : high.length ? 'todo' : 'done',
    finding: !ds.loans.length ? NOT_READ.loans : high.length ? high.map((x) => `${x.l.lender} ${x.l.type} loan at ${x.l.ratePct}%, outstanding ${inr(x.st.outstanding)}`).join('; ') : 'No loans at or above the high-interest threshold.',
    recommendation: high.length
      ? [
          ...high.map((x) => {
            if (x.sim.allowed) return `Prepay the ${x.l.type} loan first when you have spare cash; it is your costliest debt.`;
            const spare = `the emergency fund or the ${best && best.l.id !== x.l.id ? best.l.type + ' loan' : 'next-costliest loan'}`;
            // Action first (design S10): the thing to do now, then why and what to do meanwhile.
            return offer && offer.ratePct < x.l.ratePct
              ? `Ask ${x.l.lender} to match the ${offer.ratePct}% offer on your ${x.l.ratePct}% ${x.l.type} loan. It can't be part-prepaid until ${spokenDate(x.sim.allowedFrom!)}; until then, spare cash goes to ${spare}.`
              : `The ${x.l.type} loan can't be part-prepaid until ${spokenDate(x.sim.allowedFrom!)}; until then, put spare cash into ${spare}.`;
          }),
        ].join(' ')
      : ds.loans.length ? 'No action needed on loans.' : `If a loan charges you ${RULES.highInterestPct}% a year or more, pay that off before investing.`,
    basis: `loan documents; threshold ${RULES.highInterestPct}% p.a. or any personal loan; ranking by net interest saved on a ₹50,000 prepayment after charges`,
    numbers: {
      best_prepay_now: best ? `${best.l.type} loan` : null, best_prepay_net_saving_per_50k: best?.sim.netSaving ?? null,
      ...Object.fromEntries(high.map((x) => [`${x.l.type}_rate_pct`, x.l.ratePct])),
      ...Object.fromEntries(high.map((x) => [`${x.l.type}_prepay_allowed_from`, x.sim.allowedFrom])),
      ...Object.fromEntries(high.map((x) => [`${x.l.type}_lender`, x.l.lender])),
      offer_rate_pct: offer && high.some((x) => offer.ratePct < x.l.ratePct) ? offer.ratePct : null,
    },
  });

  // 3. Emergency fund: bank balance + liquid, debt and arbitrage funds against 6 months of essentials (D-040, D-112).
  //    The same two functions every screen reads; the starter buffer (bank only, 1 month) rides along in the numbers.
  const ef = safetyNet(ds, RULES.emergencyTargetMonths), buf = starterBuffer(ds);
  const hasBank = latestBankBalance(ds) !== null;
  const otherAccountsSeen = ds.txns.some((t) => t.category === 'Self transfer' && t.dir === 'debit' && t.matched !== 'own_transfer'); // money out only: your own deposit paying back is not another account
  const efKnown = hasBank && ef.months !== null;
  steps.push({
    id: 'emergency_fund', order: 3,
    status: !efKnown ? 'unknown' : ef.months! >= RULES.emergencyTargetMonths ? 'done' : otherAccountsSeen ? 'review' : 'todo',
    finding: !hasBank ? 'No bank balance found.' : ef.months === null ? 'No full month of essential spending yet, so there is no target to measure against.'
      : `Emergency fund covers ${ef.months} of ${RULES.emergencyTargetMonths} months of essentials: ${inr(ef.have)} of ${inr(ef.target)} (bank balance ${inr(ef.bank)}${ef.debtFunds ? ` + debt and liquid funds ${inr(ef.debtFunds)}` : ''}${ef.leftOut ? `; ${inr(ef.leftOut)} in credit risk funds not counted` : ''})${otherAccountsSeen ? '; another own account receives regular transfers but is not uploaded' : ''}.`,
    recommendation: efKnown && ef.months! < RULES.emergencyTargetMonths ? `Grow the emergency fund to ${RULES.emergencyTargetMonths} months of essentials, ${inr(ef.gap)} to go, in a savings account, sweep-in FD or liquid fund before investing more.${otherAccountsSeen ? ' Count the other account first; it may already cover part of this.' : ''}` : efKnown ? 'Emergency fund is in place; keep it separate from investments.' : 'Add a bank statement covering a full month so the target can be worked out.',
    basis: `emergency fund = bank balance + liquid, debt and arbitrage funds against ${RULES.emergencyTargetMonths} months of essentials (rent, EMIs, insurance, family support, groceries, utilities, health, mobile, fuel, and card bills with no card statement added); starter buffer = bank balance alone against 1 month of essentials`,
    numbers: {
      months_now: efKnown ? ef.months : null, target_months: RULES.emergencyTargetMonths, essentials_per_month_amount: ef.essentialsPerMonth,
      have_amount: hasBank ? ef.have : null, bank_amount: hasBank ? ef.bank : null, debt_and_liquid_funds_amount: ef.debtFunds, target_amount: ef.target, gap_amount: hasBank ? ef.gap : null,
      starter_buffer_saved_amount: hasBank ? buf.saved : null, starter_buffer_target_amount: buf.target, starter_buffer_full: hasBank ? buf.full : null,
    },
  });

  // 4. Health cover: facts from the policy that change soon (co-pay age, waiting periods).
  const health = ds.policies.find((p) => p.kind === 'health');
  const noPolicies = !ds.policies.length; // not read is not the same as not insured (D-186)
  if (!health) steps.push({ id: 'health_cover', order: 4, status: noPolicies ? 'unknown' : 'todo', finding: noPolicies ? NOT_READ.policies : 'No health policy found in the documents.', recommendation: `${noPolicies ? 'If you don’t have a family health policy, get' : 'Get'} a family health policy before investing; check whether an employer cover would end with the job.`, basis: 'policy documents', numbers: {} });
  else {
    const h = health.health;
    const soon = (h?.members ?? []).filter((m) => h?.copayAgeAbove !== undefined && m.age <= h.copayAgeAbove && h.copayAgeAbove + 1 - m.age <= RULES.copayWarnYears);
    const older = (h?.members ?? []).filter((m) => m.age >= 55);
    steps.push({
      id: 'health_cover', order: 4, status: soon.length || older.length ? 'review' : 'done',
      finding: `${health.insurer} floater of ${inr(health.sumAssured)} for ${(h?.members ?? []).length} people${soon.length ? `; ${soon.map((m) => m.relation).join(' and ')} ${soon.length === 1 ? 'crosses' : 'cross'} the co-pay age of ${h?.copayAgeAbove} within ${RULES.copayWarnYears} years (${h?.copayPct}% co-pay after that)` : ''}.`,
      recommendation: older.length ? 'With parents near 60 sharing one floater, consider a super top-up and price separate senior-citizen cover before the co-pay starts; also check that the cover does not depend on an employer.' : 'Cover looks in place; review the sum insured each renewal.',
      basis: 'policy schedule (members, ages, co-pay rule); suggestion is general, not a product recommendation',
      numbers: { sum_insured: health.sumAssured, members: (h?.members ?? []).length, copay_age_above: h?.copayAgeAbove ?? null, copay_pct: h?.copayPct ?? null, members_near_copay: soon.length },
    });
  }

  // 5. Life cover vs income.
  const termCover = sum(ds.policies.filter((p) => p.kind === 'term').map((p) => p.sumAssured));
  const multiple = avgIncome ? Math.round((termCover / (avgIncome * 12)) * 10) / 10 : null;
  const neededCover = avgIncome ? avgIncome * 12 * RULES.termCoverTimesIncome : null;
  steps.push({
    id: 'life_cover', order: 5, status: noPolicies || multiple === null ? 'unknown' : multiple >= RULES.termCoverTimesIncome ? 'done' : 'todo',
    finding: noPolicies ? NOT_READ.policies : termCover ? `Term cover ${inr(termCover)} = ${multiple}× annual income.` : 'No term life cover found.',
    recommendation: noPolicies ? `If anyone depends on your income, check that your term cover is around ${RULES.termCoverTimesIncome}× your annual income.` : multiple !== null && multiple < RULES.termCoverTimesIncome ? `Consider raising pure term cover towards ${RULES.termCoverTimesIncome}× annual income; compare quotes from several insurers.` : 'Life cover meets the rule of thumb.',
    basis: `rule of thumb: ${RULES.termCoverTimesIncome}× annual income (commonly cited; actual need depends on dependants and loans)`,
    numbers: { term_cover: noPolicies ? null : termCover, times_income: noPolicies ? null : multiple, rule_times: RULES.termCoverTimesIncome, target_cover: neededCover, shortfall: noPolicies || neededCover === null ? null : Math.max(0, neededCover - termCover) },
  });

  // 6. Savings-type insurance: return per the insurer's own illustration.
  const savingPolicies = ds.policies.filter((p) => p.kind === 'endowment' || p.kind === 'ulip').map((p) => ({ p, v: policyView(p, asOf) }));
  steps.push({
    id: 'savings_policies', order: 6, status: noPolicies ? 'unknown' : savingPolicies.length ? 'review' : 'done',
    finding: savingPolicies.length ? savingPolicies.map(({ p, v }) => `${p.insurer} ${p.kind}: ${inr(annualPremium(p))} a year; illustrated return ${v.projectedReturnPct?.map((x) => `${x.irr}%`).join(' to ') ?? 'unknown'}`).join('; ') : noPolicies ? NOT_READ.policies : 'No savings-type insurance policies.',
    recommendation: savingPolicies.length ? "Before deciding anything, ask the insurer for this policy's surrender value and paid-up value; compare them with the illustrated return and with keeping cover through a pure term plan. Stopping early usually loses money, so decide with the numbers in hand." : 'Nothing to review.',
    basis: "insurer's benefit illustration in the policy document; surrender and paid-up values are not in the documents",
    numbers: Object.fromEntries(savingPolicies.flatMap(({ p, v }) => [[`${p.kind}_premium_per_year`, annualPremium(p)], [`${p.kind}_irr_low_pct`, v.projectedReturnPct?.[0]?.irr ?? null], [`${p.kind}_irr_high_pct`, v.projectedReturnPct?.at(-1)?.irr ?? null]])),
  });

  // 7. Invest the surplus, by goal horizon (category level only).
  const sip = sum(ds.txns.filter((t) => t.category === 'Investments' && !GOLD_MERCHANTS.has(t.merchant ?? '') && t.dir === 'debit' && pics.length && t.date >= pics[pics.length - 1].from && t.date <= pics[pics.length - 1].to).map((t) => t.amount));
  const gapsBefore = steps.filter((s) => s.status === 'todo' || (s.id === 'emergency_fund' && s.status === 'review')).map((s) => s.id); // a short emergency fund comes before investing, also when another account may hold more
  const unchecked = steps.filter((s) => (s.id === 'high_interest_loans' || s.id === 'health_cover') && s.status === 'unknown'); // not known to be fine, so investing never comes out as a plain "do this"
  steps.push({
    id: 'invest_surplus', order: 7, status: avgSurplus === null ? 'unknown' : gapsBefore.length || unchecked.length ? 'review' : 'todo',
    finding: avgSurplus === null ? 'No complete month of bank data with a known income.' : `SIP of ${inr(sip)} a month already running; after it, spending and EMIs, ${avgSurplus < 0 ? `${inr(-avgSurplus)} a month more than your income goes out` : `${inr(avgSurplus)} a month is left`} on average.`,
    recommendation: `${gapsBefore.length ? 'Fix the earlier steps first, then match' : unchecked.length ? `${UNCHECKED_FIRST.en} After that, match` : 'Match'} money to when you need it: within 3 years, an FD or a liquid fund; 3 to 7 years, a low-cost multi-asset or hybrid fund; 7 years or more, a low-cost index fund through a SIP, if you can sit through market falls. Keep the existing SIP running through market falls.`,
    basis: 'horizon buckets (0–3 / 3–7 / 7+ years) are a general allocation rule, category level only, no specific funds',
    numbers: { current_sip: sip, steps_to_fix_first: gapsBefore.length, steps_not_checked: unchecked.length },
  });

  const firstGap = steps.find((s) => s.status === 'todo') ?? steps.find((s) => s.status === 'review') ?? null;
  return { asOf, steps, firstGap, disclaimer: DISCLAIMER, rules: RULES, nextReview: addMonths(asOf, 1) };
}
