'use client';
// The owner's dashboard, one tab per role (D-126, mock v3 approved 23 Dec): Business, Product, AI quality, Health and cost.
// Every figure arrives counted from the server (lib/ownerStats.ts); this file only words and draws them. Small numbers are
// shown as "3 of 4", because a percentage of four people says more than it knows.
import type { ReactNode } from 'react';
import { attention, MIN_GROUP } from '@/lib/ownerStats';
import type { Alert, Count, FailWhy, Failure, Share, Stats, Tab } from '@/lib/ownerStats';
import { PRICES_AS_OF } from '@/lib/cost';
import { Bars, Columns, Line, shortDay } from './OwnerCharts';
import { HealthStrip, NAME, WHY, type Checks } from './HealthStrip';
import { TEST } from './FailedUpload';

/** Rounded down above 95%, with a decimal, so one failure never reads as 100%. */
const pc = ([a, n]: Share) => { const p = (100 * a) / n; return p === 100 || p === 0 ? `${p}%` : p > 95 ? `${(Math.floor((1000 * a) / n) / 10).toFixed(1)}%` : p < 1 ? 'under 1%' : `${Math.round(p)}%`; };
/** "3 of 4" under 20, a percentage from there on. */
export const share = (s: Share) => (!s[1] ? '–' : s[1] < 20 ? `${s[0]} of ${s[1]}` : pc(s));
const rs = (u: number | null) => (u === null ? '–' : `₹${(u / 1e6).toFixed(2)}`), sec = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);
const was = (now: number, before: number, before_: string) => (now === before ? 'Same as the period before' : `${now > before ? 'Up' : 'Down'} from ${before_}`);
const below = ([a, n]: Share, goal: number) => n >= 5 && (100 * a) / n < goal;
const withGoal = (a: Share, b: Share, goal: number) => (below(a, goal) ? `Below the ${goal}% goal${b[1] ? `, was ${share(b)}` : ''}` : wasShare(a, b));
const wasShare = (a: Share, b: Share) => (!a[1] ? 'Nothing yet' : !b[1] ? 'Nothing to compare with yet' : `${share(b)} in the period before`);
const size = (n: Count) => (n === 'few' ? 0.5 : n);
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

const BANK: Record<string, string> = { hdfc: 'HDFC', sbi: 'SBI', canara: 'Canara', federal: 'Federal Bank', axis: 'Axis', icici: 'ICICI', cas: 'Mutual funds (CAS)', not_listed: 'A bank Munim doesn’t read', unknown: 'Bank not known', any: 'Other banks, read by their columns', munim: 'Munim sample file' };
export const WHY_FAILED: Record<FailWhy, string> = {
  layout: 'Layout not recognised', not_statement: 'Not a statement', not_supported: 'Not supported, or couldn’t tell', scan: 'Photo of a page, no text', empty: 'Empty file', unreadable: 'File didn’t open', password: 'Password not entered', totals: 'Balances don’t add up',
  cas_summary: 'CAS: summary, not detailed', cas_partial: 'CAS: history incomplete', cas_no_funds: 'CAS: no funds found', not_recorded: 'Reason not recorded (before 23 Dec)',
};
const FEATURE: Record<string, string> = { autopay: 'Autopay for daily saving', save_once: 'Save once', topup: 'Top up savings', save_now: 'Save now', bill_pay: 'Pay bills', card_extra: 'Pay extra on a card', goals: 'Goals', fire: 'Retire-early calculator', insurance: 'Insurance', family: 'Family view' };
const REASON = (r: string) => (r === 'no_reason' ? 'No reason given' : r.charAt(0).toUpperCase() + r.slice(1).replace(/_/g, ' '));
const PART: Record<string, string> = { today: 'Home', spends: 'Spends', invest: 'Invest', credit: 'Credit', ask: 'Ask, typed or spoken', voice: 'Ask, by voice' };
/** The last full run of the test questions, on pull request 11. Typed in by hand from that run: update it with each full run. */
export const TESTS = { on: '2026-12-23', rows: [['Everyday questions', [96, 97]], ['Attempts to trick it', [50, 50]]] as [string, Share][] };

const Card = ({ h, s, wide, children }: { h: string; s?: ReactNode; wide?: boolean; children?: ReactNode }) => <section className={`od-card${wide ? ' od-wide' : ''}`}><h2>{h}</h2>{s && <p className="od-s">{s}</p>}{children}</section>;
const Tile = ({ k, v, d, bad }: { k: string; v: string; d: string; bad?: boolean }) => <li><span className="od-s">{k}</span><strong>{v}</strong><span className={bad ? 'od-bad' : 'od-s'}>{d}</span></li>;
const None = ({ children }: { children: ReactNode }) => <p className="od-s od-none">{children}</p>;

export type Part = 'status' | 'uploads' | 'speed' | 'cost';
/** Everything on the first tab; on the others only what belongs there, so each tab stays short. */
export function Needs({ s, checks, tab, go }: { s: Stats; checks: Checks; tab: Tab; go: (t: Tab, part?: Part) => void }) {
  const down = Array.isArray(checks) && (tab === 'business' || tab === 'health') ? checks.filter((c) => c.state === 'down') : [], list = attentionWords(s).filter((a) => tab === 'business' || a.tab === tab).slice(0, Math.max(1, 3 - down.length));
  if (!down.length && !list.length && tab !== 'business') return null;
  if (!down.length && !list.length) return <p className="od-ok">{checks === 'loading' ? 'Checking whether Munim is working…' : checks === 'failed' ? 'The live checks could not run. Nothing else needs your attention.' : 'Nothing needs your attention.'}</p>;
  return <section className="od-need" aria-label="Needs your attention"><h2>Needs your attention</h2><ul>
    {down.map((c) => <li key={c.check}><button type="button" onClick={() => go('health', 'status')}><b>{NAME[c.check]} is down now</b><span>{c.reason ? WHY[c.reason] : ''}</span></button></li>)}
    {list.map((a) => <li key={a.b}><button type="button" onClick={() => go(a.tab, a.part)}><b>{a.b}</b><span>{a.s}</span></button></li>)}
  </ul></section>;
}
function attentionWords(s: Stats): { b: string; s: string; tab: Tab; part: Part }[] {
  const say = (a: Alert) => { switch (a.kind) {
    case 'ai_lost': return { b: `Ask lost its AI on ${a.days!.map(shortDay).join(', ')}`, s: `${a.n} of ${a.of} questions got rule-based answers` };
    case 'uploads': return { b: `${a.n} of ${a.of} uploads failed`, s: `Most often: ${WHY_FAILED[a.why!].toLowerCase()}${a.why === 'layout' && a.bank ? `, ${BANK[a.bank] ?? a.bank}` : ''}` };
    case 'numbers': return { b: `${a.n} of ${a.of} AI answers had a figure that didn’t match`, s: 'A number that isn’t in the person’s data' };
    case 'crashes': return { b: `Munim broke on ${a.n} of ${a.of} visits`, s: 'An error in the app on someone’s phone' };
    case 'screens': return { b: `${a.n} of ${a.of} screens didn’t load`, s: 'The person saw “couldn’t load” instead' };
  } };
  return attention(s).map((a) => ({ ...say(a), tab: a.tab, part: a.kind === 'uploads' ? 'uploads' : 'status' }));
}

export function Business({ s }: { s: Stats }) {
  const b = s.business, now = b.ownMoney.at(-1)!, before = b.ownMoney.at(-2)!;
  return <div className="od-grid">
    <section className="od-card od-wide od-hero"><div><h2>People who used Munim on their own money this week</h2><p className="od-big">{now}</p><p className="od-s">{now === before ? 'Same as last week' : was(now, before, `${before} last week`)}. Their own statement was read, and then they opened their money, checked in or asked a question.</p></div>
      <Columns name="People on their own money, by week" values={b.ownMoney} labels={b.weekEnds.map((d, i) => (i === 7 ? 'Now' : shortDay(d)))} /></section>
    <ul className="od-tiles od-wide">
      <Tile k="New people" v={`${b.newPeople[0]}`} d={was(b.newPeople[0], b.newPeople[1], `${b.newPeople[1]}`)} />
      <Tile k="People who opened Munim" v={`${b.active[0]}`} d={was(b.active[0], b.active[1], `${b.active[1]}`)} />
      <Tile k={`Spent on AI and voice, ${s.range} days`} v={rs(b.spend)} d={was(b.spend, b.spendBefore, rs(b.spendBefore))} />
      <Tile k="For each person who asked" v={rs(b.perAsker)} d={b.askers === 'few' ? 'Shown once 5 people have asked' : `${people(b.askers)} asked something`} />
      <Tile k="A month at this pace" v={rs(b.monthPace)} d="AI and voice only, not hosting" />
      <Tile k="Revenue" v="₹0" d="Munim charges nothing yet" />
    </ul>
    <Card h="What people want next" s="Tapped “tell me when it’s ready” on something not built yet" wide>{b.wants.length ? <Bars rows={b.wants.map(([f, n]) => [FEATURE[f] ?? f, n])} /> : null}{b.wantsHidden > 0 ? <p className="od-s">{b.wantsHidden} {b.wants.length ? 'more ' : ''}with fewer than 5 people each</p> : !b.wants.length && <None>Nobody has tapped one in this period.</None>}</Card>
  </div>;
}

const STEPS = ['Opened Munim', 'Chose a language', 'Chose own or sample data', 'Chose their own', 'Added a statement', 'Statement was read', 'Then asked a question'];
export function Product({ s }: { s: Stats }) {
  const p = s.product, f = p.funnel, drops = f.map((n, i) => { const a = f[i - 1]; return typeof a === 'number' && typeof n === 'number' ? a - n : 0; }), worst = drops.indexOf(Math.max(...drops));
  const cell = (c: Share | 'few' | null, k: string) => <td key={k} title={Array.isArray(c) ? `${c[0]} of ${c[1]}` : undefined} style={Array.isArray(c) && c[1] ? { background: `color-mix(in srgb, var(--btn) ${Math.min(45, Math.round((90 * c[0]) / c[1]))}%, var(--card))` } : undefined}>{c === 'few' ? '<5' : c && c[1] ? pc(c) : ''}</td>;
  const rows = p.cohorts.filter((c) => c.people);
  return <div className="od-grid">
    <Card h="First visit, step by step" s={`${f[0] === 'few' ? 'Fewer than 5 people' : people(f[0])} new in the last ${s.range} days`}>{f[0] ? <Bars rows={STEPS.map((k, i) => [k, f[i], i === worst && drops[i] >= MIN_GROUP ? `Biggest drop: ${drops[i]} of ${f[i - 1]} stop here` : undefined])} /> : <None>No new people in this period.</None>}</Card>
    <Card h="Who comes back" s="Share of each week’s new people seen again">{rows.length ? <div className="od-scroll"><table className="od-heat"><thead><tr><th>Joined</th><th>New</th><th>Next day</th>{[1, 2, 3, 4, 5].map((k) => <th key={k}>{k} wk</th>)}</tr></thead><tbody>{rows.map((c) => <tr key={c.from}><th>{shortDay(c.from)}</th><td>{c.people === 'few' ? '<5' : c.people}</td>{cell(c.nextDay, 'd')}{c.weeks.map((w, i) => cell(w, `${i}`))}</tr>)}</tbody></table><p className="od-s">Empty means it’s too early to know.</p></div> : <None>No one has joined in the last 8 weeks.</None>}</Card>
    <Card h="People per day" s={`${(p.daily.reduce((a, b) => a + b, 0) / s.range).toFixed(1)} on an average day`}><Line days={s.days} a={p.daily} fill name="People per day" tick={(v) => (Number.isInteger(v) ? `${v}` : '')} say={(i) => `${shortDay(s.days[i])}: ${people(p.daily[i])}`} /></Card>
    <Card h="Daily check-in" s="On their own money. Counted from 23 Dec."><ul className="od-pair"><Tile k="Finished it when they opened" v={p.checkin === 'few' ? '–' : p.checkin ? share(p.checkin) : '–'} d={p.checkin === 'few' ? 'Shown once 5 people have finished one' : 'of days someone used their own data'} /><Tile k="Did it on 3 or more days" v={p.threePlus === 'few' ? '<5' : `${p.threePlus}`} d="people, last 7 days" /></ul></Card>
    <Card h="What people use" s="People who opened each part, own or sample data" wide><Bars rows={[...p.parts].sort((a, b) => size(b[1]) - size(a[1])).map(([k, n]) => [PART[k], n])} /></Card>
  </div>;
}

export function AiQuality({ s }: { s: Stats }) {
  const a = s.ai, votes = a.up + a.down;
  return <div className="od-grid">
    <ul className="od-tiles od-wide">
      <Tile k="Answered by AI" v={share(a.answered)} d={withGoal(a.answered, a.answeredBefore, 95)} bad={below(a.answered, 95)} />
      <Tile k="Numbers that matched the data" v={share(a.matched)} d={a.matched[1] ? `${a.matched[1] - a.matched[0]} had a figure that didn’t match` : 'No answers with figures yet'} bad={a.matched[0] < a.matched[1]} />
      <Tile k="Fixed before sending" v={share(a.repaired)} d="caught by the number check" />
      <Tile k="Thumbs up" v={share([a.up, votes])} d={`${a.up} up, ${a.down} down, ${share(a.rated)} rated`} />
    </ul>
    <Card h="Test questions" s={`Last full run ${shortDay(TESTS.on)}, with Claude. Not from people’s use.`}><table className="od-table"><thead><tr><th>Test</th><th>Passed</th><th>Share</th></tr></thead><tbody>{TESTS.rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v[0]} of {v[1]}</td><td>{pc(v)}</td></tr>)}</tbody></table></Card>
    <Card h="Questions answered by AI, day by day" s="The rest got rule-based answers. A gap means nobody asked."><Line days={s.days} a={s.health.aiDaily.map(([x, n]) => (n ? Math.round((100 * x) / n) : null))} max={100} name="Share answered by AI" tick={(v) => `${v}%`} say={(i) => { const [x, n] = s.health.aiDaily[i]; return `${shortDay(s.days[i])}: ${n ? `${x} of ${n} by AI` : 'no questions'}`; }} /></Card>
    <Card h="Why people tapped thumbs down" wide>{a.reasons.length ? <Bars rows={a.reasons.map(([r, n]) => [REASON(r), n])} /> : <None>Nobody has in this period.</None>}</Card>
  </div>;
}

const found = (f: Failure) => [f.failed.length ? `${f.why === "totals" ? "didn’t match" : "not found"}: ${f.failed.map((t) => TEST[t]?.[0] ?? t).join(', ')}` : '', f.pages ? `${f.pages} page${f.pages === 1 ? '' : 's'}` : '', f.locked ? 'had a password' : '', f.dates && f.dates !== 'none' ? `dates like ${f.dates}` : ''].filter(Boolean).join(' · ');
const PARTS: [Part, string][] = [['status', 'Status'], ['uploads', 'Uploads'], ['speed', 'Speed'], ['cost', 'Cost']];
export function HealthCost({ s, checks, load, part, setPart }: { s: Stats; checks: Checks; load: () => void; part: Part; setPart: (p: Part) => void }) {
  const h = s.health, u = s.uploads, c = s.cost, toSec = (v: number | null) => (v === null ? null : v / 1000);
  return <><div className="od-sub" role="group" aria-label="Health and cost">{PARTS.map(([k, name]) => <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>{name}</button>)}</div><div className="od-grid">
    {part === 'status' && <>
    <div className="od-card"><HealthStrip s={checks} load={load} /></div>
    <ul className="od-tiles od-two">
      <Tile k="Typical wait, typed" v={sec(h.typed.p50)} d={h.typed.n ? `slowest 1 in 10: over ${sec(h.typed.p90)}` : 'No AI answers yet'} />
      <Tile k="Typical wait, voice" v={sec(h.voice.p50)} d={h.voice.fast[1] ? `slowest 1 in 10: over ${sec(h.voice.p90)}` : 'No voice answers yet'} bad={(h.voice.p50 ?? 0) > 8000} />
      <Tile k="Uploads that worked" v={share(u.ok)} d={withGoal(u.ok, u.okBefore, 90)} bad={below(u.ok, 90)} />
      <Tile k="Used fast voice" v={share(h.voice.fast)} d="Counted from 23 Dec" />
      <Tile k="Visits without a crash" v={share(h.crashFree)} d={h.crashFree[0] < h.crashFree[1] ? `Broke on ${h.crashFree[1] - h.crashFree[0]} of ${h.crashFree[1]}` : 'Counted from 23 Dec'} bad={h.crashFree[0] < h.crashFree[1]} />
      <Tile k="Screens that loaded" v={share(h.loaded)} d={`${h.loaded[1] - h.loaded[0]} failed`} bad={h.loaded[0] < h.loaded[1]} />
    </ul>
    </>}{part === 'uploads' && <>
    <Card h="Uploads by bank" s="Mutual fund statements count as one">{u.banks.length ? <table className="od-table"><thead><tr><th>Bank</th><th>Tried</th><th>Worked</th></tr></thead><tbody>{u.banks.map(([b, ok, n]) => <tr key={b}><td>{BANK[b] ?? b}</td><td>{n}</td><td className={ok < n ? 'od-bad' : undefined}>{ok}</td></tr>)}</tbody></table> : <None>No uploads in this period.</None>}</Card>
    <Card h="Why uploads fail">{u.why.length ? <><Bars bad rows={u.why.map(([w, n]) => [WHY_FAILED[w] ?? w, n])} />{u.tests.length > 0 && <><h3>Layout check that failed</h3><Bars bad rows={u.tests.map(([k, n]) => { const [b, t] = k.split(':'); return [`${BANK[b] ?? b}: ${TEST[t]?.[0] ?? t}`, n]; })} /></>}
      <details><summary>Latest failures, one by one</summary><ul className="od-fails">{u.latest.map((f, i) => <li key={i}><b>{shortDay(f.day)} · {BANK[f.bank] ?? f.bank} · {WHY_FAILED[f.why] ?? f.why}</b>{found(f) && <span className="od-s">{found(f)}</span>}</li>)}</ul></details></> : <None>None failed in this period.</None>}</Card>
    </>}{part === 'speed' && <>
    <Card h="Seconds to a typed answer" s={<><i className="od-k" /> Typical <i className="od-k od-k2" /> Slowest 1 in 10 take longer</>}><Line days={s.days} a={h.typedDaily.map((d) => toSec(d[0]))} b={h.typedDaily.map((d) => toSec(d[1]))} name="Seconds to a typed answer" tick={(v) => `${v}s`} say={(i) => `${shortDay(s.days[i])}: ${h.typedDaily[i][0] === null ? 'no AI answers' : `typical ${sec(h.typedDaily[i][0])}, slowest 1 in 10 over ${sec(h.typedDaily[i][1])}`}`} /></Card>
    <Card h="Where a voice wait goes" s="Typical seconds, from the end of the question to Munim’s first word">{h.voice.fast[1] ? <Bars fmt={(n) => `${n.toFixed(1)}s`} rows={[['Hearing you', (h.voice.hear ?? 0) / 1000], ['Working it out', (h.voice.think ?? 0) / 1000], ['Starting to speak', (h.voice.speak ?? 0) / 1000]]} /> : <None>No voice answers in this period.</None>}</Card>
    </>}{part === 'cost' && <>
    <Card h="Cost per day" s={`${rs(s.business.spend)} in ${s.range} days. Estimates at list prices of ${shortDay(PRICES_AS_OF)}, before GST.`}><Line days={s.days} a={c.daily.map((v) => v / 1e6)} fill name="Cost per day" tick={(v) => `₹${v}`} say={(i) => `${shortDay(s.days[i])}: ${rs(c.daily[i])}`} /></Card>
    <Card h="What an answer costs" s={c.unpriced ? `${c.unpriced} earlier answer${c.unpriced === 1 ? '' : 's'} had no cost recorded and ${c.unpriced === 1 ? 'is' : 'are'} left out` : 'Average for an AI answer'}><ul className="od-pair"><Tile k="Typed" v={rs(c.typed)} d="on average" /><Tile k="By voice" v={rs(c.voice)} d="on average" /></ul>{s.business.spend > 0 && <Bars fmt={(n) => rs(n)} rows={[['Claude, answers', c.claude], ['Sarvam, speaking', c.speaking], ['Sarvam, listening', c.listening]]} />}</Card>
    </>}
  </div></>;
}
