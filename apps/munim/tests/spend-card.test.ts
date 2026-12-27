import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDemo } from '@core/demo';
import { emptyDataset, type Dataset } from '@core/types';
import { finalise } from '@core/ingest';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { respond } from '@/lib/agent';
import { cardForAnswer, restOfAnswer, spendCard } from '@/lib/spendCard';
import { welcomeCard } from '@/lib/welcomeCard';
import { SpendCard } from '@/ui/SpendCard';
import { WelcomePictures } from '@/ui/WelcomePictures';
import { buildInvest } from '@/lib/views/invest';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import Spends from '@/screens/Spends';

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const ds = await loadDemo();
const ctx = { ds, sid: 't', lang: 'en', adviceMode: 'guided', addAction: () => { throw new Error('no'); } } as ToolCtx;
const whole = (await runTool('spending_breakdown', {}, ctx)).result;
const card = spendCard(whole)!;
const step = (result: unknown) => ({ tool: 'spending_breakdown', result });
const rs = (s: string) => Number(s.replace(/[₹,]/g, ''));

describe('the spending answer as a card (D-137)', () => {
  it('uses the engine’s own figures, adds up, and draws bars to scale', () => {
    expect(card.total).toBe(whole.total_outflow);
    expect(rs(card.spend) + rs(card.committed)).toBe(rs(card.total));
    expect(card.top).toHaveLength(3);
    expect(card.top[0].width).toBe(100);
    for (const x of card.top) expect(x.width).toBeCloseTo((rs(x.amount) / rs(card.top[0].amount)) * 100, 1);
  });

  it.each([['Where is my money going?', 'en'], ['मेरा पैसा कहाँ जा रहा है?', 'hi']] as const)('%s gets a card, and the words under it don’t repeat it', async (q, lang) => {
    const r = await respond([{ role: 'user', content: q }], `card-${lang}`, ds, 'auto', true, 'demo');
    const c = cardForAnswer(r.answer, r.trace)!;
    expect(c.total).toBe(card.total);
    const rest = restOfAnswer(r.answer, c);
    expect(rest).not.toMatch(/₹/);
    expect(rest).toMatch(lang === 'hi' ? /सब्सक्रिप्शन/ : /subscriptions/);
  });

  it('draws nothing for other questions, other months side by side, one category, or an answer that doesn’t say the figures', async () => {
    const r = await respond([{ role: 'user', content: 'How big is my safety net?' }], 'card-net', ds, 'auto', true, 'demo');
    expect(cardForAnswer(r.answer, r.trace)).toBeNull();
    const said = `${card.total} went out, ${card.top[0].amount} on rent.`;
    expect(cardForAnswer(said, [step(whole)])).not.toBeNull();
    expect(cardForAnswer('Yes, you can afford it.', [step(whole)])).toBeNull();
    expect(cardForAnswer(`You spent ${card.spend}.`, [step(whole)])).toBeNull();
    expect(cardForAnswer(said, [step(whole), step({ ...whole, month: 'Elsewhere' })])).toBeNull();
    expect(cardForAnswer(said, [step((await runTool('spending_breakdown', { category: 'Rent' }, ctx)).result)])).toBeNull();
    expect(cardForAnswer(said, [step({ error: 'No data' })])).toBeNull();
    expect(cardForAnswer(said.replace(card.total, `${card.total},000`).replace(card.top[0].amount, 'a lot'), [step(whole)])).toBeNull();
  });

  it('keeps every sentence that says something the card doesn’t', () => {
    const c = card, m = c.month;
    for (const s of [`In ${m}, ${c.total} went out, 20% more than usual.`, `Rent was ${c.top[0].amount}, due again on the 5th.`, `You spent ${c.spend} and saved ₹12,345.`, 'Shall I check your subscriptions?', 'For education only, not investment advice.',
      `${c.top[1].en} ${c.top[0].amount}.`, `Your EMI was ${c.total}.`, `Biggest: 1. ${c.top[0].en} ${c.top[0].amount}. 2. ${c.top[1].en} ${c.top[1].amount}.`]) // wrong pairs and lists stay whole
     
      expect(restOfAnswer(s, c)).toBe(s);
    expect(restOfAnswer(`In ${m}, ${c.total} went out. Shall I check?`, c)).toBe('Shall I check?');
  });

  it('says so when the month isn’t whole, and names everything the committed money went to', () => {
    const html = (r: unknown, lang: 'hi' | 'en') => renderToStaticMarkup(createElement(SpendCard, { card: spendCard(r)!, lang }));
    expect(html(whole, 'en')).toContain('EMIs, investments, insurance and family support');
    const odd = { ...whole, complete: false, categories: (whole.categories as { category: string }[]).filter((c) => c.category !== 'Family support') };
    expect(html(odd, 'en')).toMatch(/part of the month.*EMIs, investments and insurance</);
    expect(html(odd, 'hi')).toMatch(/महीने का कुछ हिस्सा.*EMI, निवेश और बीमा/);
  });
});

describe('one total everywhere (D-142)', () => {
  const v = buildSpendsMain(ds), key = Object.keys(v.PAST).at(-1)!, P = v.PAST[key];
  const text = (variant: string) => renderToStaticMarkup(createElement(Spends as never, { theme: 'light', state: 'ready', data: v, month: key, variant })).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  it('Spends says the same went-out total as Welcome and Ask, with investments tagged', () => {
    expect(P.iv).toBeGreaterThan(0);
    for (const [variant, label, tag] of [['standard', `Went out in ${card.month}`, 'Invested'], ['bharat', 'में गए', 'निवेश']]) {
      expect(text(variant)).toContain(`${label} ${card.total}`);
      expect(text(variant)).toContain(`${tag} ₹${(P.iv / 100).toLocaleString('en-IN')}`);
    }
  });
  // someone's own statements: every kind of money in and out, in one finished month and in the latest one
  const acc = 'bank:2222', own: Dataset = { ...emptyDataset('all kinds'), accounts: [{ id: acc, kind: 'bank', last4: '2222', label: 'Bank ••2222' }], txns: ['2026-07', '2026-08'].flatMap((m) => ([
    ['01', 'NEFT*EMPLOYER PVT LTD*SALARY', 50000, 'credit'], ['31', 'SB INTEREST CREDIT', 210, 'credit'], ['02', 'NEFT RENT JULY', 12000, 'debit'], ['03', 'ACH MF SIP', 5000, 'debit'],
    ['04', 'CBDT INCOME TAX', 7000, 'debit'], ['05', 'UPI/DR/5/Swiggy/ICIC/swiggy@icici/UPI', 389, 'debit'], ['06', 'UPI/DR/6/MAA/SBIN/maa@examplebank/UPI', 3000, 'debit'], ['07', 'UPI/DR/7/PRAKASH M/SBIN/pm@examplebank/UPI', 950, 'debit'],
    ['08', 'UPI/DR/8/SELF/HDFC/me@ok/own a/c', 4000, 'debit'], ['09', 'BILLPAY CREDIT CARD', 6000, 'debit'], ['10', 'Swiggy REFUND', 100, 'credit'], ['11', 'RENT REFUND', 500, 'credit'], ['12', 'UNKNOWN SHOP REFUND', 1200, 'credit'],
  ] as [string, string, number, 'debit' | 'credit'][]).map(([d, desc, r, dir], i) => ({ id: `${m}${i}`, date: `${m}-${d}`, desc, amount: r * 100, dir, account: acc, source: 'bank_statement' as const, sourceFile: 'synthetic.pdf' }))) };
  finalise(own); own.today = '2026-08-31';
  it.each([['2026-07', '07'], ['2026-08', undefined]])('a month with tax, interest, transfers and refunds (%s): Spends’ total is Ask’s, and money in is all there', async (m, month) => {
    const c = (await runTool('spending_breakdown', { month: m }, { ...ctx, ds: own })).result as { total_outflow: string };
    const h = renderToStaticMarkup(createElement(Spends as never, { theme: 'light', state: 'ready', data: buildSpendsMain(own, { reportFrom: null }), month })).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    // 12,000 + 5,000 + 7,000 + 389 + 3,000 + 950 - refunds 1,800; the own-account transfer and the card bill are not in it
    expect(c.total_outflow).toBe('₹26,539');
    expect(h).toMatch(/Went out[^₹]*₹26,539 /);
    expect(h).toContain('Taxes ₹7,000'); expect(h).toContain('Invested ₹5,000');
    expect(h).toContain('Others ₹1,300 Family ₹3,000 · refunds −₹1,700');
    expect(h).toContain('Money in ₹50,210'); expect(h).toContain('left ₹17,671'); // ₹6,000 paid a card bill with no card statement added: gone, so not left (D-160)
    expect(h).not.toMatch(/₹-|NaN|undefined/);
  });
  it('“Left” no longer counts invested money as still in the account', () => {
    expect(text('standard')).toContain(`₹${Math.round((P.inc - rs(card.total) * 100) / 100).toLocaleString('en-IN')}`);
  });
});

describe('Welcome’s two pictures (D-137, D-163)', () => {
  it('Spends: the month Ask and Spends show, every rupee of it in the boxes, and it moves with the family’s dates', async () => {
    const { spends } = (await welcomeCard())!;
    expect([spends.month, spends.total]).toEqual([card.month, card.total]);
    expect(spends.rows.map((r) => [r.kind, r.amount])).toEqual([['everyday', '₹66,510'], ['fixed', '₹53,782'], ['family', '₹10,000'], ['invested', '₹10,000']]);
    expect(spends.rows.reduce((a, r) => a + rs(r.amount), 0)).toBe(rs(card.total));
    for (const r of spends.rows) expect(Math.abs(r.boxes.reduce((a, x) => a + x, 0) * rs(spends.box) - rs(r.amount))).toBeLessThan(rs(spends.box) / 100);
    for (const shift of [1, 2, 3, 4, 5]) { // October to February, so every order of the month keys
      vi.stubEnv('MUNIM_SAMPLE_SHIFT', String(shift));
      const next = await welcomeCard();
      vi.unstubAllEnvs();
      expect(next?.spends.total).toBe(card.total); expect(next?.invest).not.toBeNull();
      expect([next!.spends.month, next!.spends.monthHi]).not.toContain(card.month);
    }
  });

  it('Invest: the Invest tab’s own totals, and a chart that ends on them', async () => {
    const inv = (await welcomeCard())!.invest!, PF = buildInvest(ds).PF!;
    expect([rs(inv.value), rs(inv.cost)]).toEqual([PF.value / 100, PF.cost / 100].map(Math.round));
    const [x, put, worth] = inv.points.at(-1)!;
    expect(x).toBe(1);
    expect(put / worth).toBeCloseTo(PF.cost / PF.value, 2);
    for (const p of inv.points.flat()) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
  });

  it('shows investments first, says the family is made up and the growth an estimated example, and still works without the chart', async () => {
    const w = (await welcomeCard())!, html = (example: typeof w) => renderToStaticMarkup(createElement(WelcomePictures, { example }));
    const h = html(w);
    expect(h.indexOf(w.invest!.value)).toBeGreaterThan(0);
    expect(h.indexOf(w.invest!.value)).toBeLessThan(h.indexOf(w.spends.total));
    for (const s of ['A made-up family', 'एक काल्पनिक परिवार', 'Example, not a promise. Line is estimated.', 'उदाहरण है, वादा नहीं। ग्राफ़ अनुमानित है।']) expect(h).toContain(s);
    const only = html({ ...w, invest: null });
    expect(only).toContain(w.spends.total); expect(only).not.toMatch(/<button|not a promise/);
  });

  it('has no typed-in rupees, and keeps the usage notice before any count is sent', () => {
    const w = src('ui/Welcome.tsx');
    for (const f of [w, src('ui/WelcomePictures.tsx')]) expect(f).not.toMatch(/₹\d/);
    expect(w).toMatch(/intersectionRatio >= 0\.6\)\) \{ noticeShown\(\)/); // only once the notice has been on screen
    expect(w).toContain('<span ref={notice}>{signal ? t.usageSignal : usage ? t.usage : t.usageOff}');
    expect(src('next.config.mjs')).toMatch(/'\/welcome': \['\.\.\/\.\.\/packages\/core\/data/); // the sample files ship with the page
  });
});
