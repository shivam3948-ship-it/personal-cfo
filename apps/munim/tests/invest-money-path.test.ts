// The 5 steps live on Invest (D-130): a quiet strip with "Now" and "Next", no step counter (D-110). On your own data, steps Munim can’t confirm say "Not checked yet" (D-156).
// Expected figures are hand-computed (bank ₹1,41,763.65 + debt fund ₹1,28,962 of ₹5,00,484 = 54.1%; 3.2 of 6 months).
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, loadDemo, samplePortfolio } from '@core/demo';
import { growthMine } from '@/lib/local/patch';
import { buildInvest, niftyMoved } from '@/lib/views/invest';
import { shiftSample } from '@core/sampleClock';
import Invest from '@/screens/Invest';

const html = (p: Record<string, unknown>) => renderToStaticMarkup(createElement(Invest as never, { theme: 'light', state: 'ready', ...p }));
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
/** The fill width of each of the strip's 5 parts, in order. */
const strip = (h: string) => [...h.matchAll(/height:8px;border-radius:4px[^"]*"><span style="[^"]*width:([\d.]+%)/g)].map((m) => m[1]);

describe('the 5 steps on Invest', async () => {
  const data = buildInvest(await loadDemo());

  it('with investments: under the investing card and above tax, with what is known and what is not checked, as on your own data (D-186)', () => {
    const h = html({ data }), t = text(h);
    expect(t).toMatch(/Your money path See all 5 steps › Emergency fund 3\.2 of 6 months Costly debt and insurance Not checked yet/);
    expect(t.indexOf('See your portfolio X-ray')).toBeLessThan(t.indexOf('Your money path'));
    expect(t.indexOf('Your money path')).toBeLessThan(t.indexOf('Tax you may save'));
    expect(strip(h)).toEqual(['0%', '0%', '54.1%', '0%', '0%']); // only the current part is part-filled; done parts are solid
    expect(t.split('3.2 of 6 months')).toHaveLength(2); // the emergency fund is one row, not repeated below
  });

  it('with no mutual funds yet: the strip opens the tab, on the next-move card', () => {
    const h = html({ data, cas: 'none' }), t = text(h);
    expect(t.indexOf('Your money path')).toBeGreaterThan(-1);
    expect(t.indexOf('Your money path')).toBeLessThan(t.indexOf('Grow your emergency fund'));
    expect(strip(h)).toHaveLength(5);
  });

  it('no step counter comes back (D-110), in English or Hindi', () => {
    for (const cas of ['added', 'none']) {
      expect(text(html({ data, cas }))).not.toMatch(/step \d of 5/i);
      expect(text(html({ data, cas, variant: 'bharat' }))).not.toContain('5 में से कदम');
    }
    expect(text(html({ data, variant: 'bharat' }))).toMatch(/आपके पैसे का रास्ता सभी 5 कदम देखें › इमरजेंसी फ़ंड 6 में से 3\.2 महीने महँगा कर्ज़ और बीमा अभी जाँचा नहीं/);
  });

  // ---- your own data (D-156): every step shows, and one Munim can't confirm says "Not checked yet" ----
  const bank = { ...data, CAS_SRC: 'yours', _mine: true, NIFTY: null };
  const noBank = { ...bank, ESSM: {}, BANK: 0, BANK_ASOF: null, EF: { bank: 0, debtFunds: 0, have: 0, essentialsPerMonth: 0, target: 0, gap: 0, months: null }, BUF: { saved: 0, target: 0, full: null } };
  const SAMPLE_ONLY = /Orbit|13\.5%|20 Dec|20 दिसंबर|co-pay|को-पे|₹10,000 a month|हर महीने ₹10,000|2 to review|2 जाँचनी/;

  it('on your own data, with a CAS and a bank statement: what is known, then what is not checked', () => {
    const h = html({ data: bank }), t = text(h);
    expect(t).toMatch(/Your money path See all 5 steps › Emergency fund 3\.2 of 6 months Costly debt and insurance Not checked yet/);
    expect(strip(h)).toEqual(['0%', '0%', '54.1%', '0%', '0%']);
    expect(text(html({ data: bank, variant: 'bharat' }))).toMatch(/इमरजेंसी फ़ंड 6 में से 3\.2 महीने महँगा कर्ज़ और बीमा अभी जाँचा नहीं/);
  });
  it('on your own data, the steps sheet opens and never claims debt or insurance is done, or shows a sample line', () => {
    for (const d of [data, bank, { ...bank, PF: null }, noBank, { ...noBank, PF: null }]) for (const variant of ['en', 'bharat']) {
      const t = text(html({ data: d, variant, open: 'path' })), un = variant === 'en' ? 'Not checked yet' : 'अभी जाँचा नहीं';
      expect(t).toContain(variant === 'en' ? `Costly debt ${un}` : `महँगा कर्ज़ ${un}`);
      expect(t).toContain(variant === 'en' ? `Insurance check ${un}` : `बीमा जाँच ${un}`);
      expect(t).not.toMatch(SAMPLE_ONLY);
      expect(t).not.toMatch(/NaN|undefined|null/);
    }
    expect(text(html({ data: bank, open: 'path' }))).toMatch(/Starter buffer Done 1 month of essentials \(₹83,414\) was in your account on 15 Oct\./);
  });
  it('with two banks, the starter buffer says which balances it added; credit risk funds are named as not counted (D-168)', () => {
    const two = { ...bank, BANKS: [['SBI ••1234', 13000000, '2026-10-15', 0], ['HDFC Bank ••5678', 1176365, '2026-10-12', 500000]], EF: { ...data.EF, leftOut: 2000000 } };
    const en = text(html({ data: two, open: 'path' })), hi = text(html({ data: two, open: 'path', variant: 'bharat' }));
    expect(en).toContain('was in your accounts. In the bank: SBI ₹1,30,000 (15 Oct), HDFC Bank ₹11,764 (12 Oct), HDFC Bank linked deposit ₹5,000.');
    expect(en).toContain('Not counted: ₹20,000 in credit risk funds, which can fall in value.');
    expect(hi).toMatch(/बैंक में: SBI ₹1,30,000 \(15 [^)]+\), HDFC Bank ₹11,764 \(12 [^)]+\), HDFC Bank का जुड़ा डिपॉज़िट ₹5,000।/);
    expect(hi).toContain('नहीं गिने: क्रेडिट रिस्क फ़ंड के ₹20,000,');
    const unseen = text(html({ data: { ...two, BANKS: [two.BANKS[0], ['HDFC Bank ••5678', null, '', 0]] }, open: 'path' }));
    expect(unseen).toContain('HDFC Bank prints no balance, so it isn’t counted.');
    const same = text(html({ data: { ...two, BANKS: [two.BANKS[0], ['SBI ••9999', 1176365, '2026-10-12', 0]] }, open: 'path' }));
    expect(same).toContain('SBI ••1234 ₹1,30,000 (15 Oct), SBI ••9999 ₹11,764 (12 Oct).'); // two accounts at one bank: tell them apart
    for (const t of [en, hi, unseen]) expect(t).not.toMatch(/NaN|undefined|null|\.\.|।।/);
    expect(text(html({ data: bank, open: 'path' }))).not.toMatch(/In the bank:|credit risk/); // one bank: nothing extra to read
  });
  it('without a full month of bank statement, the savings steps are not checked either, never ₹0 or "0 of 6"', () => {
    for (const d of [noBank, { ...noBank, PF: null }]) {
      const main = text(html({ data: d }));
      expect(main).toMatch(/Starter buffer Not checked yet Emergency fund Not checked yet Costly debt and insurance Not checked yet/);
      expect(main).not.toMatch(/0 of 6 months|₹0 of/);
      expect(text(html({ data: d, open: 'path' })).split('This needs a bank statement that covers at least one full month.')).toHaveLength(3);
    }
  });
  it('a full month with no essential spending says that, not that a month is missing', () => {
    const t = text(html({ data: { ...bank, EF: { ...data.EF, essentialsPerMonth: 0, target: 0, gap: 0, months: null }, BUF: { saved: data.BUF.saved, target: 0, full: null } }, open: 'path' }));
    expect(t.split('Munim found no essential spending')).toHaveLength(3); expect(t).not.toContain('at least one full month');
  });
  it('a short starter buffer is the step in progress, ahead of the emergency fund', () => {
    const d = { ...bank, BUF: { saved: 1073600, target: 1193900, full: false }, EF: { ...data.EF, have: 1073600, target: 7163400, months: 0.9 } };
    const h = html({ data: d });
    expect(text(h)).toMatch(/Starter buffer ₹10,736 of ₹11,939 Emergency fund 0\.9 of 6 months/);
    expect(strip(h)[0]).toBe('89.9%'); // 10,736 ÷ 11,939
    expect(strip(h)[2]).toBe('0%');
  });
  it('a full emergency fund says so and asks for no monthly plan', () => {
    const t = text(html({ data: { ...bank, PF: null, EF: { ...data.EF, have: 52500000, gap: 0, months: 6.3 } } }));
    expect(t).toContain('Your emergency fund covers 6 months');
    expect(t).not.toContain('Plan a monthly amount');
    expect(text(html({ data: { ...bank, EF: { ...data.EF, have: 52500000, gap: 0, months: 6.3 } } }))).toMatch(/Emergency fund 6\.3 months/); // not "6.3 of 6"
  });
});

describe('the growth chart on your own CAS (D-156)', async () => {
  const p = samplePortfolio()!, data = buildInvest(await loadDemo());
  const cas = { asOf: p.asOf, holdings: p.holdings, checks: [], addedAt: '', skipped: [] };
  const navs = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'demo-cas', 'nifty50_navs.json'), 'utf8')).series;
  const own = (extra: object) => ({ ...data, CAS_SRC: 'yours', _mine: true, NIFTY: null, ...extra });

  it('draws from the CAS on the phone, with your caption and not the sample’s', () => {
    const t = text(html({ data: own(growthMine(cas, { nifty50: navs })) }));
    expect(t).toMatch(/You ₹[\d,]+ Nifty 50 ₹10,13,79\d Put in ₹8,47,000/); // one even row under the chart, an amount for each line (D-176)
    expect(t).toContain('Values between the dates in your CAS are estimated, so dips in between may not show.');
    const info = text(html({ data: own(growthMine(cas, { nifty50: navs })), open: 'chart' }));
    expect(info).toContain('aren’t counted.'); expect(info).toContain('Debt, hybrid and gold funds move'); // the sample CAS holds a debt fund
    expect(t).not.toMatch(/Sample family|made-up/);
  });
  it('keeps the explanation in a sheet behind the info button, and the estimate in view on your own data only', () => {
    const mine = html({ data: own(growthMine(cas, { nifty50: navs })) }), sample = html({ data });
    for (const h of [mine, sample]) { expect(h).not.toMatch(/same dates|role="dialog"/); expect(h).toContain('aria-label="About this chart" aria-haspopup="dialog"'); }
    for (const [variant, ok] of [['en', 'Got it'], ['bharat', 'समझ गए']]) { const t = text(html({ data, variant, open: 'chart' })); expect(t).toContain(ok); expect(t).toMatch(/same dates|उन्हीं तारीख़ों/); }
    const EST = '<span style="font-size:13px;color:var(--muted)">Values between the dates in your CAS are estimated, so dips in between may not show.</span>';
    expect(mine).toContain(EST); expect(sample).not.toContain(EST);
  });
  it('the sample family’s chart ends on the same day as their CAS when prices reach it, and says so when they don’t', async () => {
    const ds = shiftSample(await loadDemo(), 2); // 15 Oct → 15 Dec
    const flat = [...navs, ['2026-12-15', 300]]; // a made-up later price: only the dates are checked here
    const g = niftyMoved(ds, flat)!;
    expect([g[0][0], g.at(-1)![0], g.at(-1)![2]]).toEqual(['2021-03-05', '2026-12-15', ds.portfolio!.holdings.reduce((a, h) => a + h.value, 0)]);
    const v = buildInvest(ds);
    expect(text(html({ data: { ...v, NIFTY: g } }))).toMatch(/Mar 2021 15 Dec 2026 .*Sample CAS of 15 Dec/);
    expect(niftyMoved(ds, navs)).toBeNull(); expect(niftyMoved(ds, undefined)).toBeNull();
    expect(text(html({ data: v, open: 'chart' }))).toContain('so the chart stops earlier');
    expect(text(html({ data, open: 'chart' }))).not.toContain('so the chart stops earlier'); // not moved: the dates agree
  });
  it('says why when it can’t be drawn, in English and Hindi, and never shows the sample’s points', () => {
    const t = text(html({ data: own(growthMine(cas, {})) }));
    expect(t).toContain('Growth against the Nifty 50 Not yet Munim couldn’t get the Nifty 50 prices just now.');
    expect(text(html({ data: own(growthMine(cas, {})), variant: 'bharat' }))).toContain('निफ़्टी 50 के भाव अभी नहीं मिल पाए');
    expect(html({ data: { ...data, CAS_SRC: 'yours', _mine: true } })).not.toContain('<figure');
    for (const why of ['old', 'history', 'new', 'sold', 'dividend', 'index']) expect(text(html({ data: own({ NIFTY_OWN: { why } }) }))).not.toContain('undefined');
  });
});
