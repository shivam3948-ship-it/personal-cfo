// Every figure on the owner's dashboard, counted from the stored usage events (D-126). Pure: rows in, totals out, so each one has
// a test. What comes out holds no install id and nothing about one person: counts of people, answers and files, and for a failed
// upload only its fixed reason words. Shares come out as [part, whole], so the page can say "3 of 4" when the numbers are small.
//
// A person is an install id: a new phone or a cleared browser counts as a new person. Days are India days.
import { PROBE_INSTALL } from './eventStore';
import type { UploadFail } from './local/statements';

export interface Row { at: string; install: string; name: string; props: Record<string, unknown> }
export type Share = [part: number, whole: number];
export type Range = 7 | 28;
/** A breakdown never numbers fewer people than this: the server sends 'few' instead (the owner's privacy rules, docs/44-learning-from-users.md). Whole
 *  totals (everyone who opened Munim) are shown as they are. The cut-off itself is still the owner's to settle. */
export const MIN_GROUP = 5;
export type Count = number | 'few';
const few = (n: number): Count => (n > 0 && n < MIN_GROUP ? 'few' : n);

const DAY = 86_400_000, IST = 5.5 * 3_600_000;
export const dayOf = (at: string | number) => Math.floor((+new Date(at) + IST) / DAY);
/** The India date a day number stands for, as YYYY-MM-DD. */
export const dateOf = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
export const pct = (xs: number[], p: number): number | null => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p + 0.5))]; };

const FAILED_CAS: Record<string, FailWhy> = { unrecognised: 'not_recorded', unreadable: 'unreadable', unknown: 'cas_no_funds', summary: 'cas_summary', partial: 'cas_partial' };
export type FailWhy = UploadFail['why'] | 'not_recorded';
export interface Failure { day: string; why: FailWhy; bank: string; file?: string; pages?: number; locked?: boolean; passed: string[]; failed: string[]; dates?: string; reported: boolean }
type Ev = { d: number; t: number; who: string; name: string; p: Record<string, unknown> };
interface Upload { d: number; ok: boolean; bank: string; fail?: Failure }
interface Answer { d: number; who: string; id: string; ai: boolean; voice: boolean; ms: number; checked: boolean; matched: boolean; repaired: boolean; cost: number | null; stt: number; tts: number }

const str = (v: unknown) => (typeof v === 'string' ? v : ''), num = (v: unknown) => (typeof v === 'number' ? v : 0);
const words = (v: unknown) => str(v).split(',').filter(Boolean);
const who = (es: { who: string }[]) => new Set(es.map((e) => e.who)).size;
const PART: Record<string, string> = { today: 'today', spends: 'spends', category: 'spends', transactions: 'spends', rules: 'spends', invest: 'invest', xray: 'invest', credit: 'credit' };

function uploadsOf(ev: Ev[]): Upload[] {
  const out: Upload[] = [], told = new Map<string, number[]>();
  for (const e of ev) if (e.name === 'upload_failed') {
    told.set(e.who, [...(told.get(e.who) ?? []), e.t]);
    const p = e.p, bank = str(p.bank) || (str(p.why).startsWith('cas_') ? 'cas' : 'unknown');
    out.push({ d: e.d, ok: false, bank, fail: { day: dateOf(e.d), why: str(p.why) as FailWhy, bank, file: str(p.file) || undefined, pages: num(p.pages) || undefined, locked: p.locked === true, passed: words(p.passed), failed: words(p.failed), dates: str(p.dates) || undefined, reported: p.via === 'report' } });
  }
  for (const e of ev) {
    const bank = e.name === 'statement_read' ? str(e.p.format).split('_')[0] || 'unknown' : 'cas', result = str(e.p.result);
    if ((e.name === 'statement_read' && e.p.ok === true) || (e.name === 'cas_read' && (result === 'done' || result === 'mismatch'))) { out.push({ d: e.d, ok: true, bank }); continue; }
    const why = e.name === 'statement_read' && e.p.ok === false ? 'totals' : e.name === 'cas_read' ? FAILED_CAS[result] : undefined;
    // the older event for the same failure: counted only when no reason came with it (before reasons were recorded, 23 Dec)
    if (why && !(told.get(e.who) ?? []).some((t) => Math.abs(t - e.t) < 5000)) out.push({ d: e.d, ok: false, bank: result === 'unrecognised' || result === 'unreadable' ? 'unknown' : bank, fail: { day: dateOf(e.d), why, bank: result === 'unrecognised' || result === 'unreadable' ? 'unknown' : bank, passed: [], failed: [], reported: false } });
  }
  return out;
}

function answersOf(ev: Ev[]): { answers: Answer[]; voice: { d: number; id: string; fast: boolean; total: number; stt: number | null; agent: number; speak: number }[] } {
  const turns = new Map(ev.filter((e) => e.name === 'voice_turn' && e.p.voice !== 'none').map((e) => [str(e.p.id), e]));
  return {
    answers: ev.filter((e) => e.name === 'answer').map((e) => { const v = turns.get(str(e.p.id));
      return { d: e.d, who: e.who, id: str(e.p.id), ai: e.p.engine === 'claude', voice: e.p.via ? e.p.via === 'voice' : !!v, ms: num(e.p.ms), checked: num(e.p.checked) + num(e.p.unverified) > 0, matched: e.p.grounded === true, repaired: e.p.repaired === true,
        cost: typeof e.p.cost_uinr === 'number' ? e.p.cost_uinr : null, stt: num(v?.p.stt_uinr), tts: num(v?.p.tts_uinr) }; }),
    voice: [...turns.values()].map((e) => ({ d: e.d, id: str(e.p.id), fast: e.p.voice === 'stream', total: num(e.p.total_ms), stt: typeof e.p.stt_ms === 'number' ? e.p.stt_ms : null, agent: num(e.p.agent_ms), speak: num(e.p.speak_ms) })),
  };
}

export type Stats = ReturnType<typeof ownerStats>;
export function ownerStats(rows: Row[], range: Range, now = Date.now()) {
  const T = dayOf(now);
  const all: Ev[] = rows.filter((r) => r.install !== PROBE_INSTALL && r.name !== 'health_check').map((r) => ({ d: dayOf(r.at), t: +new Date(r.at), who: r.install, name: r.name, p: r.props ?? {} })).filter((e) => e.d <= T).sort((a, b) => a.t - b.t);
  const ev = all.filter((e) => !(e.name === 'upload_failed' && e.p.via === 'report')); // a report comes under an id of its own: a failure, not a person
  const within = <X extends { d: number }>(xs: X[], days: number, back = 0) => xs.filter((x) => x.d <= T - back * days && x.d > T - (back + 1) * days);
  const days = Array.from({ length: range }, (_, i) => T - range + 1 + i);

  // ---- people ----
  const first = new Map<string, number>(), active = new Map<string, Set<number>>();
  for (const e of ev) { if (!first.has(e.who)) first.set(e.who, e.d); let s = active.get(e.who); if (!s) active.set(e.who, (s = new Set())); s.add(e.d); }
  const joined = [...first].map(([w, d]) => ({ who: w, d }));
  const mine = ev.filter((e) => (['screen_viewed', 'checkin_done', 'answer'].includes(e.name) && e.p.data === 'mine'));
  const wasRead = (e: Ev) => (e.name === 'statement_read' && e.p.ok === true) || (e.name === 'cas_read' && (e.p.result === 'done' || e.p.result === 'mismatch'));
  const reach = (w: string): number => { // the furthest first-visit step this person got to, so a skipped step never breaks the count
    let r = 0; const up = (n: number) => { r = Math.max(r, n); }; let read = false;
    for (const e of byWho.get(w) ?? []) {
      if (e.name === 'onboarding_lang') up(1); if (e.name === 'onboarding_start') up(e.p.start === 'mine' ? 3 : 2);
      if (['statement_read', 'cas_read', 'upload_failed'].includes(e.name)) up(4);
      if (wasRead(e)) { read = true; up(5); } if (read && e.name === 'ask_sent') up(6);
    } return r; };
  const byWho = new Map<string, Ev[]>(); for (const e of ev) { const l = byWho.get(e.who); if (l) l.push(e); else byWho.set(e.who, [e]); }
  const newNow = within(joined, range), newBefore = within(joined, range, 1);
  const reached = newNow.map((j) => reach(j.who));
  const cohorts = Array.from({ length: 8 }, (_, i) => { const b = 7 - i, end = T - 7 * b, start = end - 6;
    const c = joined.filter((j) => j.d >= start && j.d <= end), back = (from: number, to: number) => c.filter((j) => [...active.get(j.who)!].some((d) => d >= j.d + from && d <= j.d + to)).length;
    return { from: dateOf(start), people: few(c.length), nextDay: end + 1 <= T ? hide([back(1, 1), c.length]) : null, weeks: [1, 2, 3, 4, 5].map((k) => (end + 7 * k + 6 <= T ? hide([back(7 * k, 7 * k + 6), c.length]) : null)) }; });
  const now_ = within(ev, range), before = within(ev, range, 1);
  const personDays = (es: Ev[]) => new Set(es.map((e) => `${e.who}|${e.d}`)).size;
  const checkins = ev.filter((e) => e.name === 'checkin_done' && e.p.data === 'mine');
  const checkinDays = new Map<string, Set<number>>(); for (const e of within(checkins, 7)) checkinDays.set(e.who, (checkinDays.get(e.who) ?? new Set()).add(e.d));

  // ---- Ask ----
  const { answers, voice } = answersOf(ev), A = within(answers, range), A0 = within(answers, range, 1), V = within(voice, range);
  const ai = (xs: Answer[]) => xs.filter((a) => a.ai), aiShare = (xs: Answer[]): Share => [ai(xs).length, xs.length], matched = (xs: Answer[]): Share => { const c = ai(xs).filter((a) => a.checked); return [c.filter((a) => a.matched).length, c.length]; };
  const typedMs = (xs: Answer[]) => ai(xs).filter((a) => !a.voice).map((a) => a.ms);
  const spend = (xs: Answer[]) => xs.reduce((t, a) => t + (a.cost ?? 0) + a.stt + a.tts, 0), priced = (xs: Answer[]) => ai(xs).filter((a) => a.cost !== null);
  const each = (xs: Answer[]) => { const p = priced(xs); return p.length ? Math.round(spend(p) / p.length) : null; };
  const votes = new Map<string, Ev>(); for (const e of now_) if (e.name === 'feedback') { const had = votes.get(str(e.p.id)); votes.set(str(e.p.id), e.p.reason || !had || had.p.vote !== e.p.vote ? e : had); }
  const V_ = [...votes.values()], down = V_.filter((e) => e.p.vote === 'down');
  const tally = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

  // ---- uploads (reports included) ----
  const ups = uploadsOf(all), U = within(ups, range), U0 = within(ups, range, 1), okShare = (xs: Upload[]): Share => [xs.filter((u) => u.ok).length, xs.length];
  const F = U.filter((u) => u.fail).map((u) => u.fail!);
  const wants = [...new Set(now_.filter((e) => e.name === 'fake_door_notify_tapped').map((e) => str(e.p.feature)))].filter(Boolean).map((f) => [f, who(now_.filter((e) => e.name === 'fake_door_notify_tapped' && e.p.feature === f))] as [string, number]).sort((a, b) => b[1] - a[1]);
  const parts = (['today', 'spends', 'invest', 'credit'] as const).map((k) => [k, who(now_.filter((e) => e.name === 'screen_viewed' && PART[str(e.p.screen)] === k))] as [string, number]);
  const loads = now_.filter((e) => e.name === 'screen_viewed').length, loadFails = now_.filter((e) => e.name === 'view_load_failed').length;

  return {
    range, today: dateOf(T), days: days.map(dateOf), events: all.length,
    business: {
      ownMoney: Array.from({ length: 8 }, (_, i) => who(within(mine, 7, 7 - i))), weekEnds: Array.from({ length: 8 }, (_, i) => dateOf(T - 7 * (7 - i))),
      newPeople: [newNow.length, newBefore.length], active: [who(now_), who(before)],
      wants: wants.filter(([, n]) => n >= MIN_GROUP), wantsHidden: wants.filter(([, n]) => n < MIN_GROUP).length,
      spend: spend(A), spendBefore: spend(A0), askers: few(who(A)), perAsker: who(A) >= MIN_GROUP ? Math.round(spend(A) / who(A)) : null, monthPace: Math.round((spend(A) / range) * 30),
    },
    product: {
      funnel: [0, 1, 2, 3, 4, 5, 6].map((s) => few(reached.filter((r) => r >= s).length)),
      ownIn: hide([reached.filter((r) => r >= 5).length, reached.length]),
      cohorts, 
      daily: days.map((d) => who(ev.filter((e) => e.d === d))),
      checkin: who(within(checkins, range)) >= MIN_GROUP && hide([who(within(checkins, range)), who(within(mine, range))]) !== 'few' ? hide([personDays(within(checkins, range)), personDays(within(mine, range))]) : who(within(mine, range)) ? 'few' as const : null, threePlus: few([...checkinDays.values()].filter((s) => s.size >= 3).length),
      parts: [...parts, ['ask', who(now_.filter((e) => e.name === 'ask_sent'))], ['voice', who(now_.filter((e) => e.name === 'ask_sent' && e.p.via === 'voice'))]].map(([k, n]) => [k, few(n as number)]) as [string, Count][],
    },
    ai: {
      answered: aiShare(A), answeredBefore: aiShare(A0), matched: matched(A), matchedBefore: matched(A0), repaired: [ai(A).filter((a) => a.repaired).length, ai(A).length] as Share,
      up: V_.length - down.length, down: down.length, rated: [V_.length, Math.max(A.length, V_.length)] as Share, reasons: tally(down.map((e) => str(e.p.reason) || 'no_reason')),
    },
    health: {
      aiDaily: days.map((d) => aiShare(answers.filter((a) => a.d === d))), noAiDays: days.filter((d) => { const [a, n] = aiShare(answers.filter((x) => x.d === d)); return n > 0 && a / n < 0.5; }).map(dateOf),
      typed: { p50: pct(typedMs(A), 0.5), p90: pct(typedMs(A), 0.9), n: typedMs(A).length, before: pct(typedMs(A0), 0.5) },
      typedDaily: days.map((d) => { const m = typedMs(answers.filter((a) => a.d === d)); return [pct(m, 0.5), pct(m, 0.9)] as const; }),
      voice: { p50: pct(V.map((v) => v.total), 0.5), p90: pct(V.map((v) => v.total), 0.9), fast: [V.filter((v) => v.fast).length, V.length] as Share, hear: pct(V.flatMap((v) => (v.stt === null ? [] : [v.stt])), 0.5), think: pct(V.map((v) => v.agent), 0.5), speak: pct(V.map((v) => v.speak), 0.5) },
      crashFree: [personDays(now_) - personDays(now_.filter((e) => e.name === 'app_error')), personDays(now_)] as Share, loaded: [loads, loads + loadFails] as Share,
    },
    uploads: {
      ok: okShare(U), okBefore: okShare(U0), banks: tally(U.map((u) => u.bank)).map(([b, n]) => [b, U.filter((u) => u.bank === b && u.ok).length, n] as [string, number, number]),
      why: tally(F.map((f) => f.why)) as [FailWhy, number][], tests: tally(F.filter((f) => f.why === 'layout').flatMap((f) => f.failed.map((t) => `${f.bank}:${t}`))),
      latest: F.map((f, i) => ({ f, i })).sort((a, b) => (a.f.day === b.f.day ? b.i - a.i : a.f.day < b.f.day ? 1 : -1)).slice(0, 12).map((x) => x.f),
    },
    cost: { daily: days.map((d) => spend(answers.filter((a) => a.d === d))), each: each(A), eachBefore: each(A0), typed: each(A.filter((a) => !a.voice)), voice: each(A.filter((a) => a.voice)), priced: priced(A).length, unpriced: ai(A).length - priced(A).length,
      claude: A.reduce((t, a) => t + (a.cost ?? 0), 0), speaking: A.reduce((t, a) => t + a.tts, 0), listening: A.reduce((t, a) => t + a.stt, 0) },
  };
}
/** The same for a share of people: hidden when those who did, those who didn't, or the whole group are 1 to 4 people. */
function hide(s: Share | null): Share | 'few' | null { return s && [s[0], s[1] - s[0], s[1]].some((n) => few(n) === 'few') ? 'few' : s; }

export type Tab = 'business' | 'product' | 'ai' | 'health';
export interface Alert { kind: 'ai_lost' | 'uploads' | 'numbers' | 'crashes' | 'screens'; n: number; of: number; tab: Tab; days?: string[]; why?: FailWhy; bank?: string }
/** What the owner should look at first, worst first. Codes and counts; the page words them. */
export function attention(s: Stats): Alert[] {
  const out: Alert[] = [], [ok, tried] = s.uploads.ok, [matched, checked] = s.ai.matched, [clean, visits] = s.health.crashFree, [loaded, opened] = s.health.loaded;
  if (s.health.noAiDays.length) out.push({ kind: 'ai_lost', n: s.ai.answered[1] - s.ai.answered[0], of: s.ai.answered[1], tab: 'ai', days: s.health.noAiDays });
  if (tried > ok) out.push({ kind: 'uploads', n: tried - ok, of: tried, tab: 'health', why: s.uploads.why[0]?.[0], bank: s.uploads.latest.find((f) => f.why === s.uploads.why[0]?.[0])?.bank });
  if (checked > matched) out.push({ kind: 'numbers', n: checked - matched, of: checked, tab: 'ai' });
  if (visits > clean) out.push({ kind: 'crashes', n: visits - clean, of: visits, tab: 'health' });
  if (opened > loaded) out.push({ kind: 'screens', n: opened - loaded, of: opened, tab: 'health' });
  return out;
}
