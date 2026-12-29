// Invest and Portfolio x-ray in Hindi (variant 'bharat'): every state, sheet and advice mode reads in Hindi; only data names
// (funds, stocks, the sample family's policies and lender) and the allowed Latin terms stay in English. English is unchanged.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadDemo } from '@core/demo';
import { buildInvest, buildXray } from '@/lib/views/invest';
import { pfFrom, xrayFrom } from '@/lib/views/portfolioBlocks';
import { planInName } from '@core/portfolio/cas';
import { DISCLAIMER, type AdviceMode } from '@/lib/advice';
import Invest from '@/screens/Invest';
import Xray from '@/screens/Xray';

type Props = Record<string, unknown>;
const render = (C: (p: Props) => unknown, p: Props) => renderToStaticMarkup(createElement(C as never, { theme: 'light', ...p }));
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
/** Visible text plus aria-labels, without the CSS block (it names fonts). */
const text = (html: string) => {
  const h = html.replace(/<style>[\s\S]*?<\/style>/g, '');
  const aria = [...h.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]).join(' ');
  return unesc(h.replace(/<[^>]+>/g, ' ') + ' ' + aria);
};
const TERMS = ['SIP', 'EMI', 'UPI', 'FD', 'RD', 'KYC', 'PDF', 'CAS', 'XIRR', 'ELSS', 'NAV', 'app', 'SEBI'];
// proper names in the sample's own documents: policies, lender, CAS services
const NAMES = ['Tarang', 'Suraksha', 'Bharosa', 'Jeevan', 'Nidhi', 'Orbit', 'CAMS', 'KFintech', 'MF', 'Central', 'NSDL', 'CDSL'];
const latin = (t: string, allow: Set<string>) => [...new Set(t.match(/[A-Za-z][A-Za-z'’]*/g) ?? [])].filter((w) => !allow.has(w));
const MODES: AdviceMode[] = ['demo', 'internal', 'guided', 'advised'];

const ds = await loadDemo();
describe('Invest and X-ray in Hindi', () => {
  const inv = buildInvest(ds);
  const pf = inv.PF as unknown as { funds: unknown[][] };
  const xr0 = buildXray(ds, { adviceMode: 'advised' }) as unknown as { X3: { overlap: { top5: [string][]; in3plus: string[] } } };
  const dataWords = [...pf.funds.map((f) => String(f[0])), ...xr0.X3.overlap.top5.map((t) => t[0]), ...xr0.X3.overlap.in3plus].flatMap((n) => n.split(/[\s&]+/));
  const allow = new Set([...TERMS, ...NAMES, ...dataWords]);

  it('Invest: every state, CAS state and sheet has no English left', () => {
    for (const state of ['ready', 'loading', 'error', 'empty']) for (const cas of ['added', 'none']) for (const open of ['none', 'plan', 'path', 'cover', 'cas', 'holdings', 'chart']) {
      const t = text(render(Invest, { variant: 'bharat', state, cas, open, data: inv }));
      expect(latin(t, allow), `${state}/${cas}/${open}`).toEqual([]);
      expect(t).not.toMatch(/Munim/);
    }
    const t = text(render(Invest, { variant: 'bharat', state: 'ready', data: inv }));
    expect(t).toContain(DISCLAIMER.demo.hi);
    expect(text(render(Invest, { variant: 'bharat', state: 'ready', open: 'chart', data: inv }))).toContain('काल्पनिक फ़ंड'); // the chart's info sheet (D-156)
    for (const s of ['निफ़्टी 50', 'लगाया ₹', 'आपका निवेश', 'XIRR', 'अपने पोर्टफ़ोलियो का एक्स-रे देखें', 'बच सकने वाला टैक्स', 'इमरजेंसी फ़ंड', 'बीमा']) expect(t).toContain(s);
  });

  it('X-ray: every advice mode, open state and history has no English left, and carries its Hindi disclaimer', () => {
    for (const mode of MODES) {
      const x = buildXray(ds, { adviceMode: mode });
      for (const open of ['none', 'details', 'plan']) for (const history of ['none', 'preview']) {
        const t = text(render(Xray, { variant: 'bharat', open, history, data: x }));
        expect(latin(t, allow), `${mode}/${open}/${history}`).toEqual([]);
        expect(t).not.toMatch(/Munim/);
        expect(t).toContain(DISCLAIMER[mode].hi);
      }
    }
  });

  it('X-ray: the named-fund plan stays advised-only in Hindi (D-051)', () => {
    for (const mode of MODES) {
      const t = text(render(Xray, { variant: 'bharat', open: 'plan', data: buildXray(ds, { adviceMode: mode }) }));
      const named = mode === 'advised';
      for (const s of ['प्लान देखें', 'यहाँ से शुरू', 'एक कदम, दो फ़ायदे', 'सबसे पुरानी यूनिट चुनें', 'Kestrel Flexi Cap और Monsoon Small Cap'])
        expect(t.includes(s), `${mode}: ${s}`).toBe(named);
    }
  });

  it('standard (English) output is unchanged in its key lines and has no Hindi', () => {
    const i = text(render(Invest, { variant: 'standard', state: 'ready', data: inv }));
    for (const s of ['Invest', 'As of 15 Oct', 'Your investments', 'XIRR', 'See your portfolio X-ray', 'Tax you may save', 'Emergency fund', 'Insurance', 'Test build on sample data. For education only, not investment advice.']) expect(i).toContain(s);
    // first-time saver (no CAS yet) still gets the full safety-net card, not the one-line row
    const f = text(render(Invest, { variant: 'standard', state: 'ready', cas: 'none', data: inv }));
    expect(f).toContain('Grow your emergency fund to 6 months');
    // growth chart (D-111): the sample family only; both end figures are the engine's, and the "You" end is the hero value
    const N = inv.NIFTY as [string, number, number, number, boolean][], last = N[N.length - 1];
    const rs = (p: number) => '₹' + Math.round(p / 100).toLocaleString('en-IN');
    expect(rs(last[2])).toBe(rs((inv.PF as { value: number }).value));
    expect(i).toContain('You ' + rs(last[2])); expect(i).toContain('Nifty 50 ' + rs(last[3])); expect(i).toContain('Put in ' + rs(last[1]));
    expect(last[1]).toBe((inv.PF as { cost: number }).cost); // money put in = the CAS cost (no redemptions in the sample)
    expect(text(render(Invest, { variant: 'standard', state: 'ready', open: 'chart', data: inv }))).toContain('made-up funds against real Nifty 50 index fund prices');
    const mine = text(render(Invest, { variant: 'standard', state: 'ready', data: { ...inv, CAS_SRC: 'yours' } }));
    expect(mine).not.toContain('Nifty 50 ' + rs(last[3])); expect(mine).not.toContain('made-up funds');
    const noIdx = text(render(Invest, { variant: 'standard', state: 'ready', data: { ...inv, NIFTY: null } }));
    expect(noIdx).not.toContain('Nifty 50 ₹');
    expect(i).not.toMatch(/[ऀ-ॿ]/);
    for (const mode of MODES) {
      const x = text(render(Xray, { open: 'details', history: 'preview', data: buildXray(ds, { adviceMode: mode }) }));
      for (const s of ['Portfolio X-ray', '₹12,78,285', 'You put in', '₹8,47,000', 'Grew', '₹4,31,285', 'In a 7% FD, same dates, before tax', 'Worth a look', 'Extra cost of Regular plans',
        '₹1,25,000', 'Tax-free limit left', 'till 31 March', 'For equity funds and shares together, held over a year.', 'Above the limit: 12.5% tax, plus cess.', 'Compared with the direct plan of the same fund.', 'What you own', DISCLAIMER[mode].en]) expect(x).toContain(s);
      expect(x).not.toMatch(/[ऀ-ॿ]/);
    }
  });
});

describe('SIPs vs one-time investments (2 Nov)', () => {
  it('the engine\'s split adds up from the CAS (Ask uses it; the X-ray no longer shows it, D-167)', async () => {
    const { sipVsOneTime } = await import('@core/portfolio/engine');
    const h = sipVsOneTime(ds.portfolio!.holdings, ds.portfolio!.asOf)!;
    expect(h.sip.buys + h.oneTime.buys).toBe(ds.portfolio!.holdings.flatMap((x) => x.flows).filter((f) => f.amount < 0).length); // every purchase counted once
    expect(h.sip.invested + h.oneTime.invested).toBe(-ds.portfolio!.holdings.flatMap((x) => x.flows).filter((f) => f.amount < 0).reduce((a, f) => a + f.amount, 0));
  });
});

describe('What you own (2 Nov)', () => {
  it('each fund\'s gain, value and bar on screen equal the engine; the mix covers the whole portfolio', async () => {
    const { portfolioView } = await import('@core/portfolio/engine');
    const v = portfolioView(ds.portfolio!.holdings, ds.portfolio!.asOf);
    const html = render(Xray, { variant: 'standard', data: buildXray(ds, { adviceMode: 'guided' }) }), x = text(html);
    const inr = (p: number) => '₹' + Math.round(Math.abs(p) / 100).toLocaleString('en-IN');
    for (const f of v.funds) {
      expect(x, f.shortName).toContain((f.gain >= 0 ? '+' : '−') + inr(f.gain));
      expect(x, f.shortName).toContain(inr(f.value));
      expect(html, f.shortName).toContain(`width:${Math.round(f.value / v.value * 1000) / 10}%`);
    }
    const shares = v.mix.map((m) => m.value).reduce((a, b) => a + b, 0);
    expect(shares).toBe(v.value);
  });
});

describe('Against its index and same kind of fund (3 Nov)', () => {
  it('the index card shows the engine\'s comparison, in English and Hindi', async () => {
    const { vsBenchmarks } = await import('@core/portfolio/engine');
    const s: [string, number][] = []; for (let y = 2019; y <= 2026; y++) for (let m = 1; m <= 12; m++) s.push([`${y}-${String(m).padStart(2, '0')}-01`, 100 * Math.pow(1.01, (y - 2019) * 12 + m)]);
    const bench = vsBenchmarks(ds.portfolio!.holdings, { nifty500: s, smallcap250: s, nifty50: s, midcap150: s }, ds.portfolio!.asOf);
    expect(bench.rows.length).toBeGreaterThan(0);
    const data = buildXray(ds, { adviceMode: 'guided' }); (data.XR as Record<string, unknown>).bench = bench;
    const x = text(render(Xray, { variant: 'standard', open: 'details', data }));
    const beat = bench.rows.filter((r) => r.diff > 0).length;
    expect(x).toContain(`${beat} of ${bench.rows.length} ahead`);
    const inr = (p: number) => '₹' + Math.round(Math.abs(p) / 100).toLocaleString('en-IN');
    for (const r of bench.rows) expect(x).toContain(`${r.fund} vs `), expect(x).toContain((r.diff < 0 ? '−' : '+') + inr(r.diff));
    const xh = text(render(Xray, { variant: 'bharat', open: 'details', data }));
    expect(xh).toContain(`${bench.rows.length} में से ${beat} आगे`);
  });
  it('same kind of fund shows when real overlap isn\'t known', () => {
    const data = buildXray(ds, { adviceMode: 'guided' });
    const X3 = data.X3 as { overlap: { pairs: unknown[]; top5: unknown[] }; sameCat: unknown };
    const d2 = { ...data, X3: { ...X3, overlap: { ...X3.overlap, pairs: [], top5: [], checked: 0 }, sameCat: [{ category: 'ELSS', funds: ['A ELSS', 'B ELSS'], value: 30000000 }, { category: 'Flexi cap', funds: ['Kestrel Flexi Cap', 'Other Flexi Cap'], value: 70000000 }] } };
    const x = text(render(Xray, { variant: 'standard', open: 'details', data: d2 }));
    for (const s of ['2 ELSS · 2 flexi cap', '₹10,00,000', 'A ELSS + B ELSS', 'Kestrel Flexi Cap + Other Flexi Cap', 'Munim can’t see their stocks yet']) expect(x).toContain(s); // every pair, not only the first
  });
});

// 7 Nov: falls read as falls, a worse-than-FD gap says "less", multi-asset funds aren't "debt", two HDFC funds
// get their own bar labels, the funds a CAS starts part-way through are named, and your own data is never in demo mode
describe('X-ray when a portfolio is down (7 Nov)', () => {
  it('reads correctly when things went down', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>;
    const PF = { ...data.PF, habit: { sip: -5.5, one: 4.8 } }, X3 = { ...data.X3, fd: { ...data.X3.fd, extra: -4120000 } };
    const fundsMix = PF.funds.map((f: unknown[], i: number) => (i === 0 ? [...f.slice(0, 3), 'hybrid', ...f.slice(4)] : f));
    const x = text(render(Xray, { variant: 'standard', data: { ...data, PF: { ...PF, funds: fundsMix }, X3, MISSING: ['Kestrel Flexi Cap', 'Monsoon Large Cap'] } }));
    expect(x).not.toMatch(/₹-|grown -/);
    const neg = text(render(Xray, { variant: 'standard', data: { ...data, PF: { ...PF, xirr: -2, cost: PF.value + 5000000 }, X3 } }));
    expect(neg).toMatch(/−2%\s+a year/); expect(neg).toMatch(/Down\s+₹50,000/); expect(neg).not.toMatch(/Grew|₹-|₹−/);
    const negHi = text(render(Xray, { variant: 'bharat', data: { ...data, PF: { ...PF, xirr: -2, cost: PF.value + 5000000 }, X3 } }));
    expect(negHi).toMatch(/−2%\s+सालाना/); expect(negHi).toMatch(/घटे\s+₹50,000/); expect(negHi).not.toContain('बढ़े');
    const inv = buildInvest(ds) as Record<string, any>;
    const iv = text(render(Invest, { variant: 'standard', data: { ...inv, XRS: { ...inv.XRS, fdExtra: -4120000 } } }));
    expect(iv).toContain('₹41,200 less than an FD'); expect(iv).not.toMatch(/₹-/);
    const ivh = text(render(Invest, { variant: 'bharat', data: { ...inv, XRS: { ...inv.XRS, fdExtra: -4120000 } } }));
    expect(ivh).toContain('FD से ₹41,200 कम');
    expect(x).toMatch(/Hybrid \d+%/); expect(x).not.toMatch(/· debt \d+%/);
    expect(x).toContain('2 not included');
    expect(x).toContain('Not included: Kestrel Flexi Cap, Monsoon Large Cap.');
  });
  it('names each fund on its index bar', async () => {
    const { vsBenchmarks } = await import('@core/portfolio/engine');
    const s: [string, number][] = [['2015-01-01', 10], ['2026-12-31', 20]];
    const bench = vsBenchmarks(ds.portfolio!.holdings, { nifty500: s, smallcap250: s, nifty50: s, midcap150: s }, ds.portfolio!.asOf);
    const data = buildXray(ds, { adviceMode: 'guided' }); (data.XR as Record<string, unknown>).bench = bench;
    const x = text(render(Xray, { variant: 'standard', open: 'details', data }));
    for (const r of bench.rows) expect(x).toContain(`${r.fund} vs `);
  });
});

// 24 Dec, D-167: pictures and numbers. Your money, funds against their index, tiles, what you own
describe('X-ray in pictures (D-167)', () => {
  const row = (fund: string, diff: number, fundPct: number | null = 10, benchPct: number | null = 9) => ({ fund, bench: 'nifty500', invested: 1000000, fundValue: 2000000 + diff, benchValue: 2000000, diff, fundPct, benchPct });
  const withBench = (rows: unknown[], extra: Record<string, unknown> = {}) => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    return { ...data, ...extra, XR: { ...data.XR, bench: { rows, notCovered: [], noData: [] } } };
  };
  it('money, index comparison, tiles, then what you own, with every tile closed', () => {
    const x = text(render(Xray, { data: withBench([row('Alpha', 500000), row('Beta', -100000)]) }));
    const at = ['You put in', '1 of 2 ahead', 'Worth a look', 'Extra cost of Regular plans', 'Tax-free limit left', 'In HDFC Bank', 'Tax saver unlocked', 'What you own'].map((t) => x.indexOf(t));
    expect(at.every((n) => n >= 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(x).toContain('+₹5,000'); expect(x).toContain('−₹1,000');
    expect(x).not.toContain('Switching counts as a sale'); // details wait for a tap
    expect(x).not.toContain('Sunday call'); // that button changed only its own label
    expect(x).toContain('For education only, not investment advice.');
  });
  it('shows the three biggest gaps, and every fund once opened', () => {
    const rows = [row('Alpha', 100), row('Beta', -900000), row('Gamma', 800000), row('Delta', 700000)];
    const shut = text(render(Xray, { data: withBench(rows) })), open = text(render(Xray, { open: 'details', data: withBench(rows) }));
    expect(shut).toContain('3 of 4 ahead'); expect(shut).toContain('See all 4 funds');
    for (const f of ['Beta', 'Gamma', 'Delta']) expect(shut).toContain(`${f} vs Nifty 500`);
    expect(shut).not.toContain('Alpha'); expect(open).toContain('Alpha vs Nifty 500');
  });
  it('names the index beside every index bar, in English and Hindi (D-166)', () => {
    const rows = [['nifty50', 'Nifty 50', 'निफ़्टी 50'], ['nifty500', 'Nifty 500', 'निफ़्टी 500'], ['midcap150', 'Midcap 150', 'मिडकैप 150'], ['smallcap250', 'Smallcap 250', 'स्मॉलकैप 250']];
    for (const [bench, en, hiName] of rows) {
      const data = withBench([{ ...row('Alpha', 500000), bench }]);
      // the visible label, not only the screen-reader one
      const seen = (variant: string) => unesc(renderToStaticMarkup(createElement(Xray as never, { variant, theme: 'light', data })).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' '));
      expect(seen('standard')).toMatch(new RegExp(`\\s${en} 9%\\s`)); expect(seen('bharat')).toMatch(new RegExp(`\\s${hiName} 9%\\s`));
    }
  });
  it('the title folds and opens the card (D-166)', () => {
    const html = renderToStaticMarkup(createElement(Xray as never, { theme: 'light', data: withBench([row('Alpha', 500000)]) }));
    expect(html).toMatch(/<h2[^>]*><button[^>]*aria-expanded="true"[^>]*><span[^>]*>Funds vs their index/);
    const open = text(render(Xray, { open: 'details', data: withBench([row('Alpha', 500000)]) }));
    for (const s of ['one index can show different returns', 'Other diversified equity: Nifty 500', 'aren’t compared']) expect(open).toContain(s); // how it is worked out, one tap away
  });
  it('one fund, a fall and a missing rate read correctly', () => {
    const one = text(render(Xray, { data: withBench([row('Alpha', -5000, -5.5, null)]) }));
    expect(one).toContain('0 of 1 ahead'); expect(one).toContain('−5.5% against – a year'); expect(one).not.toMatch(/null|NaN|-5\.5/);
  });
  it('says the funds are made up only for the sample family', () => {
    expect(text(render(Xray, { data: withBench([row('Alpha', 1)]) }))).toContain('Made-up funds, real index prices.');
    const mine = text(render(Xray, { data: withBench([row('Alpha', 1)], { CAS_SRC: 'yours' }) }));
    expect(mine).not.toContain('Made-up'); expect(mine).toContain('Holdings look wrong? Add a newer statement');
  });
  it('without index prices for any fund, the tiles still show', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const x = text(render(Xray, { data: { ...data, XR: { ...data.XR, vsIndex: {} } } }));
    expect(x).toContain('Extra cost of Regular plans'); expect(x).toContain('In HDFC Bank'); expect(x).not.toContain('vs their index'); expect(x).not.toContain('index fund');
  });
  it('with only the plain-index comparison, it names the index fund you hold, says it is the past and that the funds are made up', () => {
    const data = buildXray(ds, { adviceMode: 'guided' });
    const x = text(render(Xray, { data }));
    expect(x).toMatch(/₹[\d,]+ (ahead of|behind) an index fund/); expect(x).toMatch(/Banyan Nifty 50 Index\s+₹/); expect(x).toContain('Same dates. Past, not a forecast. Made-up funds.');
  });
  it('after a sale this year, never says the tax-free limit is unused, in any mode or language', () => {
    for (const mode of MODES) for (const variant of ['standard', 'bharat']) for (const open of ['none', 'details', 'plan']) {
      const data = buildXray(ds, { adviceMode: mode }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      const x = text(render(Xray, { variant, open, data: { ...data, XR: { ...data.XR, harvest: { ...data.XR.harvest, usedKnown: false } } } }));
      expect(x).not.toMatch(/limit left|limit not used|is unused|haven’t used|NO TAX|Tax it could save|लिमिट बाकी|इस्तेमाल नहीं हुई|टैक्स नहीं\s/);
      if (variant === 'standard') { expect(x).toContain('Tax-free gains limit'); expect(x).toContain('Not checked yet'); }
    }
  });
  it('part of the limit used: the tile shows what is left, not the whole limit', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const x = text(render(Xray, { open: 'details', data: { ...data, XR: { ...data.XR, harvest: { ...data.XR.harvest, used: 5000000, left: 7500000 } } } }));
    expect(x).toMatch(/₹75,000\s+Tax-free limit left/); expect(x).toMatch(/Used, from this CAS\s+₹50,000/);
  });
  it('a few rupees behind at the same yearly return is not marked amber', () => {
    const gap = (fundPct: number) => /color:([^"]*)">−₹10</.exec(render(Xray, { data: withBench([row('Alpha', -1000, fundPct, 9)]) }))?.[1];
    expect(gap(9)).toBe('var(--ink)'); expect(gap(8.9)).toBe('var(--warn)');
  });
  it('a fall is drawn to the left of zero, and missing index prices are said, not hidden', () => {
    const html = render(Xray, { data: withBench([row('Alpha', -5000, -10, 10)]) });
    expect(html).toMatch(/left:2\.4%;[^"]*width:47\.6%;background:var\(--warn\)/); expect(html).toContain('left:97.6%');
    const data = withBench([]); (data.XR.bench as { noData: string[] }).noData = ['Alpha'];
    expect(text(render(Xray, { data }))).toContain('Funds vs their index: not checked yet');
  });
  it('after a sale the cost is of the units still held, so the label says so', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const x = text(render(Xray, { data: { ...data, PF: { ...data.PF, sells: 1 }, XR: { ...data.XR, vsIndex: {} } } }));
    expect(x).toContain('Cost of units held'); expect(x).not.toContain('You put in');
  });
  it('counts every ELSS fund, open and locked', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const el = (fund: string, freeValue: number, lockedValue: number) => ({ fund, plan: 'Direct', freeValue, freeGain: 0, lockedValue });
    const x = text(render(Xray, { open: 'details', data: { ...data, XR: { ...data.XR, elssAll: [el('First ELSS', 0, 1000000), el('Second ELSS', 2000000, 3000000)] } } }));
    expect(x).toMatch(/₹20,000\s+Tax saver unlocked\s+₹40,000 still locked/); expect(x).toMatch(/First ELSS\s+₹10,000 locked/); expect(x).toMatch(/Second ELSS\s+₹20,000 open/);
  });
  it('shows the biggest five funds and folds the rest', () => {
    const data = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const f = (n: number) => [`Fund ${n}`, 'Direct', 'Flexi cap', 'equity', n * 1000000, 5, '2024-01-05', 10, 11, 0, 1000];
    const x = text(render(Xray, { data: { ...data, PF: { ...data.PF, funds: [1, 2, 3, 4, 5, 6, 7].map(f) } } }));
    expect(x).toContain('2 more funds · ₹30,000'); expect(x).toContain('Fund 3'); expect(x).not.toContain('Fund 2');
  });
  it('says so when every fund is Direct, instead of only leaving the cost tile out (D-182)', () => {
    const base = buildXray(ds, { adviceMode: 'guided' }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const held = ds.portfolio!.holdings;
    const x = (rename: (s: string) => string, extra: Props = {}, n = 9, variant = 'standard') => {
      const p = { asOf: ds.portfolio!.asOf, holdings: held.slice(0, n).map((h) => { const scheme = rename(h.scheme); return { ...h, scheme, plan: planInName(scheme) ?? 'Direct' as const }; }) };
      const xr = xrayFrom(p, {}, 'none'); return text(render(Xray, { variant, data: { ...base, PF: { ...pfFrom(p), ...extra }, XR: xr.XR, X3: xr.X3 } }));
    };
    const direct = (s: string) => s.replace(/Regular/, 'Direct'), noPlan = (s: string) => s.replace(/ - (Regular|Direct) Plan/, '');
    expect(x(direct)).toContain('All your funds are Direct. No extra commission.');
    expect(x(direct)).not.toContain('Extra cost of Regular plans');
    expect(x(direct, {}, 9, 'bharat')).toContain('आपके सभी फ़ंड डायरेक्ट हैं। अतिरिक्त कमीशन नहीं।');
    expect(x(direct, {}, 1)).toContain('Your fund is Direct.');
    expect(x(direct, { left: 1 })).toContain('All funds included here are Direct.'); // a fund that didn't add up is left out of the numbers
    expect(x(direct, { left: 1 }, 1)).toContain('The one fund included here is Direct.');
    expect(text(render(Xray, { data: { ...base, PF: { ...base.PF, allDirect: true }, MISSING: ['Heron Value'] } }))).toContain('All funds included here are Direct.');
    expect(x(noPlan)).not.toContain('No extra commission'); // no plan in the name: not known, so not claimed
    expect(x((s) => s)).not.toContain('No extra commission');
  });
  it('the plan sheet carries the disclaimer itself, because it covers the page', () => {
    const x = text(render(Xray, { open: 'plan', data: buildXray(ds, { adviceMode: 'advised' }) }));
    expect(x.split(DISCLAIMER.advised.en).length - 1).toBe(2);
  });
});

describe('Insurance sheet: the term cover gap first, the rest one tap away (D-150)', () => {
  const inv = () => buildInvest(ds);
  const sheet = (variant: string, extra: Props = {}, data: unknown = inv()) => {
    const h = render(Invest, { variant, state: 'ready', open: 'cover', data, ...extra });
    const i = h.lastIndexOf('role="dialog"');
    return text('<section ' + h.slice(i, h.indexOf('</section>', i)));
  };
  it('leads with the cover against 10× income, and the figures agree with each other', () => {
    const t = sheet('');
    expect(t).toContain('Term cover is 5.7× your yearly income');
    for (const x of ['₹1 crore', '₹1.74 crore', 'About ₹74,00,000 short of a common rule of thumb']) expect(t).toContain(x);
    expect(1_00_00_000 + 74_00_000).toBe(10 * 17_40_000);
  });
  it('keeps the health co-pay and the not-guaranteed return visible without a tap', () => {
    const t = sheet('');
    for (const x of ['Father pays 20% of his claims at 60+', 'Yearly return, not guaranteed', '0.5–4.6%']) expect(t).toContain(x);
    const h = sheet('bharat');
    for (const x of ['टर्म कवर सालाना आमदनी का 5.7 गुना है', '60 के बाद पिताजी के हर क्लेम का 20% खुद देना होगा', 'सालाना रिटर्न, गारंटी नहीं']) expect(h).toContain(x);
  });
  it('shows both buttons, the no-picks line and the disclaimer in both languages', () => {
    const t = sheet('');
    for (const x of ['Add to calendar', 'for Sunday', 'Ask Munim', 'Munim doesn’t pick policies or advise on surrendering one', DISCLAIMER.demo.en]) expect(t).toContain(x);
    const h = sheet('bharat');
    for (const x of ['कैलेंडर में जोड़ें', 'मुनीम से पूछें', 'मुनीम पॉलिसी नहीं चुनता और सरेंडर करने पर सलाह नहीं देता', DISCLAIMER.demo.hi]) expect(h).toContain(x);
    expect(sheet('', { calendar: 'google' })).toContain('Google, for Sunday'); // D-133: Android opens Google Calendar and says so
  });
  it('never says to surrender, stop or switch a policy, or names an insurer to buy from', () => {
    const src = readFileSync('designs/Invest.dc.html', 'utf8');
    const block = src.slice(src.indexOf('the cover sheet (D-150)'), src.indexOf('var WRONG = '));
    expect(block).toContain('20% of each of his claims'); // the full co-pay sentence, one tap away
    expect(block).not.toMatch(/सरेंडर (करें|कर दें)|बंद (करें|कर दें)|खरीदें|बेच दें/);
    expect(block).not.toMatch(/\b(surrender (it|this)|stop paying|switch to|cancel (it|this)|buy )/i);
  });
  it('never opens on your own data, where the policies would be the sample family’s', () => {
    const h = render(Invest, { variant: '', state: 'ready', open: 'cover', data: { ...inv(), _mine: true } });
    expect(h).not.toContain('role="dialog"');
    expect(h).not.toContain('Suraksha');
  });
});
