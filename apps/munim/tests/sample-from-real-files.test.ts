// D-153: the sample family shows only what a real user can get from the files Munim reads. No email is among them.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { demoFiles, loadDemo } from '@core/demo';
import { categorizeAll } from '@core/finance/categorize';
import { leaks } from '@core/finance/picture';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { respond } from '@/lib/agent';
import { buildSpendsMain } from '@/lib/views/spendsMain';
import { fixHi } from '@/lib/views/todayMine';

type Fix = { title: string; sub: string; gain: string };
const row = (date: string, desc: string, rupees: number): Txn => ({ id: `${date}${desc}`, date, desc, amount: rupees * 100, dir: 'debit', account: 'bank:1234', source: 'bank_statement', sourceFile: 's.pdf' } as Txn);
const own = (rows: Txn[]): Dataset => ({ ...emptyDataset('q'), txns: categorizeAll(rows) });
const fixes = (ds: Dataset) => buildSpendsMain(ds, { reportFrom: null }).FIXES as unknown as Fix[];
const history = [...['06', '07', '08', '09', '10'].flatMap((m) => [row(`2026-${m}-01`, 'DMART', 1200), row(`2026-${m}-03`, 'SPOTIFY INDIA', 119)]), row('2026-10-15', 'DMART', 300)];

describe('the sample family without emails (D-153)', async () => {
  const s = await loadDemo();
  it('has no email, no notice from one and no loan offer', () => {
    expect(demoFiles().filter((f) => /\.eml$/i.test(f.name))).toEqual([]); expect(s.offers).toEqual([]);
    expect(leaks(s).map((l) => l.kind)).not.toEqual(expect.arrayContaining(['trial_charge'])); expect(leaks(s).map((l) => l.kind)).not.toEqual(expect.arrayContaining(['price_rise']));
  });
  it('has no loan paper, policy or credit report, because no real user can add one yet (D-186)', () => {
    expect([s.loans, s.policies, s.credit ?? null]).toEqual([[], [], null]);
    expect(demoFiles().filter((f) => /^(loan|policy|credit)_/.test(f.name))).toEqual([]);
    for (const f of ['Today', 'Spends', 'MonthClose', 'SundayCall', 'Invest', 'Ask', 'Credit']) expect(readFileSync(join(__dirname, '..', 'screens', `${f}.jsx`), 'utf8').replace(/\/\/ .*/g, ''), f).not.toMatch(/\b768\b|13\.5%|Suraksha|Tarang|₹1\.74 crore/);
  });
  it('no screen says what only those emails said', () => {
    for (const f of ['Today', 'Spends', 'MonthClose', 'SundayCall', 'Invest', 'Ask', 'Credit', 'Transactions']) expect(readFileSync(join(__dirname, '..', 'screens', `${f}.jsx`), 'utf8').replace(/\/\/ .*/g, ''), f).not.toMatch(/trial became paid|ट्रायल|11\.25|₹799|Neem/);
  });
  it('Ask gives the charge and the rate, and invents no trial, refund date, price rise, rate or offer', async () => {
    for (const [q, has] of [['What about LingoPro?', /charged ₹4,999 once in your statements\. They can’t show whether it will repeat\. Did you start this\?$/], ['Is Netflix getting more expensive?', /charged 2 times on 18 September: ₹649\. Shall/], ['Can I get a lower rate on my personal loan?', /₹10,181 to Orbit Finserv.*not checked yet.*can’t read loan papers/], ['क्या पर्सनल लोन का ब्याज कम हो सकता है?', /₹10,181.*अभी जाँचा नहीं/], ['What should I fix first?', /./], ['How did my week go?', /./]] as [string, RegExp][]) {
      const r = await respond([{ role: 'user', content: q }], `s-${q}`, s, 'auto', true, 'guided');
      expect(r.answer, q).toMatch(has); expect(r.answer, q).not.toMatch(/trial|ट्रायल|11\.25|799|Neem/i); expect(r.check.unverified, q).toEqual([]);
    }
  });
});

describe('first charges and bank charges on Spends, for your own statements', () => {
  it('asks about a first subscription charge when the statements go back 60 days, in both languages', () => {
    const ds = own([...history, row('2026-10-11', 'LINGOPRO LEARNING APP', 4999)]), f = fixes(ds).find((x) => /^First/.test(x.title))!;
    expect(f).toMatchObject({ title: 'First LingoPro charge in your statements', sub: '11 Oct · did you start this?', gain: '₹4,999' });
    expect(fixHi(f, leaks(ds))).toEqual({ titleHi: 'आपके स्टेटमेंट में LingoPro का पहला चार्ज', subHi: '11 अक्टूबर · क्या यह आपने शुरू किया था?' });
    expect(fixes(ds).some((x) => /^Subscriptions up/.test(x.title))).toBe(false); // one new charge isn't a habit
    expect(buildSpendsMain(ds).META).toMatchObject({ subTag: 'new charge', subNote: 'LingoPro: first ₹4,999 charge in your statements', subNoteHi: 'LingoPro: आपके स्टेटमेंट में पहला ₹4,999 चार्ज' });
  });
  it('says nothing about "first" when the statements are too short to know', () => {
    expect(fixes(own([row('2026-09-20', 'DMART', 500), row('2026-10-11', 'NETFLIX', 649), row('2026-10-15', 'DMART', 300)])).some((x) => /^First/.test(x.title))).toBe(false);
  });
  it('a card added last week proves no "first": the note stays neutral, and still no jump in percent', () => {
    const card = { ...row('2026-10-11', 'NETFLIX', 649), account: 'card:9999' } as Txn, ds = own([...history, card]);
    expect(fixes(ds).some((x) => /^First|^Subscriptions up/.test(x.title))).toBe(false);
    expect(buildSpendsMain(ds).META).toMatchObject({ subTag: 'one charge', subNote: 'Includes one ₹649 charge from Netflix', subNoteHi: 'इसमें Netflix का एक ₹649 चार्ज है' });
  });
  it('Ask never turns one charge into a yearly cost', async () => {
    const once = row('2026-10-11', 'LINGOPRO LEARNING APP', 4999), food = history.filter((t) => /DMART/.test(t.desc));
    const ask = async (ds: Dataset, q: string) => (await respond([{ role: 'user', content: q }], `y-${q}-${ds.txns.length}`, ds, 'auto', true, 'guided')).answer;
    expect(await ask(own([...food, once]), 'Which subscriptions do I have?')).toMatch(/^Charged once so far: LingoPro \(₹4,999\)\./);
    expect(await ask(own([...history, once]), 'Which subscriptions do I have?')).toMatch(/^Your 1 subscription costs ₹1,428 a year\. Charged once so far: LingoPro \(₹4,999\)\./);
    expect(await ask(own([...history, once]), 'मेरे कौन-कौन से सब्सक्रिप्शन हैं?')).toMatch(/साल में ₹1,428 जाते हैं। एक बार कटे: LingoPro \(₹4,999\)।/);
    expect(await ask(own(food), 'Which subscriptions do I have?')).toMatch(/^I see no subscriptions/);
  });
  it('a first charge the user did not start gets the cancellation email, which claims no trial and no refund', async () => {
    const ds = own([...history, row('2026-10-11', 'LINGOPRO LEARNING APP', 4999)]);
    const talk = [{ role: 'user' as const, content: 'What about LingoPro?' }];
    const a = await respond(talk, 'first-no', ds, 'auto', true, 'guided');
    const b = await respond([...talk, { role: 'assistant', content: a.answer }, { role: 'user', content: 'No' }], 'first-no', ds, 'auto', true, 'guided');
    expect(b.answer).toBe('Okay. LingoPro charged ₹4,999 once. Shall I draft the email to cancel it?');
    const c = await respond([...talk, { role: 'assistant', content: b.answer }, { role: 'user', content: 'Yes' }], 'first-no', ds, 'auto', true, 'guided');
    expect(JSON.stringify(c)).toMatch(/Please cancel my LingoPro/); expect(JSON.stringify(c)).not.toMatch(/trial|refund/i);
  });
  it('bank charges carry their Hindi', () => {
    const ds = own([...history, row('2026-08-01', 'DEBIT CARD ANNUAL FEE INCL GST', 708)]), f = fixes(ds).find((x) => /^Bank and card charges/.test(x.title))!;
    expect(f.gain).toBe('₹708'); const h = fixHi(f, leaks(ds)); expect(h.titleHi).toMatch(/^बैंक और कार्ड चार्ज/); expect(h.subHi).toBe('बैंक से माफ़ करने को कहें');
  });
});
