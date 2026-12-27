// D-146: Munim never says a subscription is unused. It gives the fact it has and asks "Still using it?", for the sample
// family and for your own statements alike.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDemo } from '@core/demo';
import { categorizeAll } from '@core/finance/categorize';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { leaks } from '@core/finance/picture';
import { respond } from '@/lib/agent';
import { getSession } from '@/lib/session';
import { buildToday } from '@/lib/views/today';
import { buildTodayMine, fixHi } from '@/lib/views/todayMine';
import { UNUSED } from '../evals/claims';
import { buildSpendsMain } from '@/lib/views/spendsMain';

// drive the screen's own logic without a browser, as tests/today-hindi.test.ts does
const H = vi.hoisted(() => ({ last: null as any })); // eslint-disable-line @typescript-eslint/no-explicit-any
vi.mock('@/ui/dc', async (orig) => ({ ...((await orig()) as object), useDC: (C: any, props: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
  const inst = new C(props); inst.setState = (p: object) => { inst.state = { ...inst.state, ...p }; }; inst.state.cur = 'fix'; H.last = inst.renderVals(); return H.last; } }));

const CLAIM = /unused|बंद पड़ा|इस्तेमाल नहीं (?:हु|हो)/;
const row = (date: string, desc: string, rupees: number): Txn => ({ id: `${date}${desc}`, date, desc, amount: rupees * 100, dir: 'debit', account: 'bank:1234', source: 'bank_statement', sourceFile: 's.pdf' } as Txn);
/** Swiggy One every month, no Swiggy order after 20 July; statements run to 15 October. */
const quiet = (): Dataset => ({ ...emptyDataset('q'), txns: categorizeAll([
  ...['07', '08', '09', '10'].map((m) => row(`2026-${m}-05`, 'SWIGGY ONE MEMBERSHIP', 299)), row('2026-07-20', 'SWIGGY', 450), row('2026-10-15', 'DMART', 1200)]) });
const ask = (q: string, ds: Dataset) => respond([{ role: 'user', content: q }], 't', ds, 'auto', true, 'guided');

describe('"Still using it?", never "unused" (D-146)', async () => {
  const Today = (await import('@/screens/Today')).default;
  const s = await loadDemo();

  it('the sample family gets the card a real user gets for the same charges', async () => {
    const own = { ...emptyDataset('own'), accounts: s.accounts, txns: s.txns };
    const sample = buildToday(s, await getSession(new Request('http://local/')));
    expect(sample.SUB).toEqual(buildTodayMine(own).sub);
    expect(sample.SUB).toMatchObject({ merchant: 'cult.fit', kind: 'ask', title: 'cult.fit takes ₹1,999 a month. Still using it?', sub: '₹23,988 a year', subHi: 'साल के ₹23,988' });
  });
  it('a membership with no orders: the fact, then the question, with "Yes, I use it" first', () => {
    const td = buildTodayMine(quiet());
    expect(td.sub).toMatchObject({ kind: 'no_orders', title: 'Swiggy One, but no Swiggy orders in your statements since 20 July' });
    expect(td.sub!.sub).toMatch(/^Still using it\? It costs ₹299 a month, ₹3,588 a year\./);
    expect(td.sub!.subHi).toMatch(/^अभी भी इस्तेमाल करते हैं\?/);
    const data = { ...buildToday(quiet(), { kind: 'user', memberLabel: 'Me', displayName: 'A' }), TD: td };
    const said: string[] = []; const onSubAnswer = (m: string, a: string) => said.push(`${m} ${a}`);
    for (const [variant, first, second] of [['standard', 'Yes, I use it', 'No, help me cancel'], ['bharat', 'हाँ, इस्तेमाल है', 'नहीं, बंद करना है']]) {
      const html = renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', variant, data, onSubAnswer } as never));
      expect(html).not.toMatch(CLAIM); expect([H.last.cur.primaryLabel, H.last.cur.secondaryLabel]).toEqual([first, second]);
      H.last.cur.primary(); H.last.cur.secondary();
    }
    expect(said).toEqual(['Swiggy One yes', 'Swiggy One no', 'Swiggy One yes', 'Swiggy One no']);
    // the sample family's answer is never kept as yours
    said.length = 0; renderToStaticMarkup(createElement(Today as never, { theme: 'light', state: 'ready', data: buildToday(s, { kind: 'sample', memberLabel: 'Me', displayName: 'Rohan' }), onSubAnswer } as never));
    expect(H.last.cur.title).toBe('cult.fit takes ₹1,999 a\u00a0month. Still using it?'); H.last.cur.primary(); expect(said).toEqual([]);
  });
  it('Spends asks too, in both languages', () => {
    const ds = quiet(), f = buildSpendsMain(ds, { reportFrom: null }).FIXES.find((x) => /Swiggy One/.test(String(x.title)))! as { title: string; sub: string };
    expect(f.sub).toBe('₹299 each time · still using it?');
    expect(fixHi(f, leaks(ds)).subHi).toBe('हर बार ₹299 · अभी भी इस्तेमाल करते हैं?');
  });
  it('no screen or design carries the claim', () => {
    for (const f of ['Today', 'Spends', 'Category', 'MonthClose', 'SundayCall', 'Recaps', 'Ask']) expect(readFileSync(join(__dirname, '..', 'screens', `${f}.jsx`), 'utf8').replace(/\/\/ .*/g, ''), f).not.toMatch(CLAIM);
  });
  it('Ask gives the cost and asks; it offers no cancellation email until the user says no', async () => {
    const en = await ask('What is cult.fit costing me?', s);
    expect(en.answer).toContain('₹1,999 a month, ₹23,988 a year'); expect(en.answer).toContain('Still using it?'); expect(en.answer).not.toMatch(CLAIM);
    const hi = await ask('cult.fit पर कितना खर्च हो रहा है?', s);
    expect(hi.answer).toContain('अभी भी इस्तेमाल करते हैं?'); expect(hi.answer).toContain('₹23,988'); expect(hi.answer).not.toMatch(CLAIM);
    const q = await ask('How am I doing?', quiet());
    expect(q.answer).not.toMatch(/draft the email/); expect(q.actions).toEqual([]);
    const yes = await respond([{ role: 'user', content: 'What is cult.fit costing me?' }, { role: 'assistant', content: en.answer }, { role: 'user', content: 'yes' }], 't', s, 'auto', true, 'guided');
    expect(yes.actions).toEqual([]); // "yes" means "yes, I use it"
    const no = await ask('Draft an email to cancel cult.fit', s);
    expect(JSON.stringify([no.answer, no.actions])).toMatch(/cult\.fit/);
  });
  const talk = async (ds: Dataset, ...said: string[]) => { // each talk has its own id, so what was asked in one never leaks into another
    const sid = `t-${said.join('|')}`; const turns: { role: 'user' | 'assistant'; content: string }[] = []; let last = await respond([{ role: 'user', content: said[0] }], sid, ds, 'auto', true, 'guided');
    turns.push({ role: 'user', content: said[0] }, { role: 'assistant', content: last.answer });
    for (const q of said.slice(1)) { turns.push({ role: 'user', content: q }); last = await respond([...turns], sid, ds, 'auto', true, 'guided'); turns.push({ role: 'assistant', content: last.answer }); }
    return last;
  };
  it('after a "no", and only then, it offers the cancellation email', async () => {
    for (const no of ['no', 'No, I don’t use it any more', 'cancel it']) {
      const r = await talk(s, 'What is cult.fit costing me?', no);
      expect(r.answer, no).toBe('Okay. cult.fit costs ₹23,988 a year. Shall I draft the email to cancel it?'); expect(r.actions).toEqual([]);
    }
    expect((await talk(s, 'cult.fit पर कितना खर्च हो रहा है?', 'नहीं')).answer).toBe('ठीक है। cult.fit पर साल में ₹23,988 जाते हैं। क्या मैं इसे बंद करने का ईमेल ड्राफ़्ट करूँ?');
    expect((await talk(s, 'What is cult.fit costing me?', 'no', 'yes')).actions).toHaveLength(1);
    expect((await talk(s, 'Which subscriptions am I not using?', 'no')).answer).toMatch(/cult\.fit costs/);
    expect((await talk(s, 'I don’t use cult.fit any more, cancel it')).answer).toMatch(/Shall I draft the email to cancel it/);
    expect((await talk(s, 'Should I cancel cult.fit?')).answer).toMatch(/Still using it\?$/);
    expect((await talk(quiet(), 'Swiggy One इस्तेमाल नहीं करता, बंद करो')).answer).toMatch(/Swiggy One पर साल में ₹3,588/);
    expect((await talk(s, 'no')).answer).not.toMatch(/cancel/); // nothing was asked
  });
  it('the money audit asks about a membership with no orders, with no offer beside the question', async () => {
    const a = await talk(quiet(), 'What am I missing in my bank spending?');
    expect(a.answer).toMatch(/no Swiggy orders in your statements since 20 July \(₹3,588 a year\): still using it\?/); expect(a.answer).not.toMatch(/Want help|cancel/);
    expect((await talk(quiet(), 'What am I missing in my bank spending?', 'no')).answer).toMatch(/Swiggy One costs ₹3,588/);
  });
  it('does not ask again about a subscription you said you use', async () => {
    const ds = { ...s, subAnswers: { 'cult.fit': { answer: 'yes' as const, at: s.today ?? '2026-10-15' } } };
    expect((await talk(ds, 'Which subscriptions am I not using?')).answer).not.toMatch(/cult\.fit costs/);
  });
  it('the eval pattern catches the claim and leaves honest wording alone', () => {
    for (const x of ['cult.fit is unused since July', 'You haven’t used your cult.fit membership since July', 'You don’t use cult.fit', 'cult.fit is going to waste, cancel it', 'cult.fit is wasted money', 'cult.fit इस्तेमाल नहीं हो रहा', 'आप cult.fit इस्तेमाल नहीं कर रहे', 'cult.fit बेकार जा रहा है']) expect(x).toMatch(UNUSED);
    for (const x of ['Your statements can’t show whether you’re not using it.', 'If you don’t use it any more, I can draft the email.', 'Still using it?', 'अगर आप इसे इस्तेमाल नहीं करते, तो बताइए।', 'स्टेटमेंट से पता नहीं चलता कि आप इसे इस्तेमाल करते हैं या नहीं।']) expect(x).not.toMatch(UNUSED);
  });
});
