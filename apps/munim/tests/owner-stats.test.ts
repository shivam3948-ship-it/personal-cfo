// The owner's dashboard numbers (D-126): each figure here is worked out by hand from the rows above it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attention, dayOf, ownerStats, pct, type Row } from '../lib/ownerStats';
import { PROBE_INSTALL, readEvents } from '../lib/eventStore';
import { OWNER_COOKIE, ownerToken } from '../lib/ownerUnlock';

const NOW = Date.parse('2026-12-23T12:00:00Z'); // 5:30 pm in India
const ago = (days: number, ms = 0) => new Date(NOW - days * 86_400_000 + ms).toISOString();
const r = (install: string, days: number, name: string, props: Record<string, unknown> = {}, ms = 0): Row => ({ at: ago(days, ms), install, name, props });
const ans = (id: string, x: Record<string, unknown> = {}) => ({ id, engine: 'claude', ms: 4000, grounded: true, checked: 2, unverified: 0, data: 'mine', via: 'typed', cost_uinr: 1_000_000, ...x });

describe('days are India days', () => {
  it('11:59 pm and 12:01 am in India fall on different days', () => {
    expect(dayOf('2026-12-22T18:29:00Z')).toBe(dayOf('2026-12-22T00:00:00Z')); expect(dayOf('2026-12-22T18:31:00Z')).toBe(dayOf('2026-12-23T00:00:00Z'));
  });
  it('typical and slowest 1 in 10', () => { expect(pct([], 0.5)).toBeNull(); expect(pct([3, 1, 2], 0.5)).toBe(2); expect(pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 0.9)).toBe(10); });
});

describe('people', () => {
  const rows = [
    // a: all the way through on their own money. b: sample only. c: failed upload. d: joined last month, back this week on own money
    r('a', 2, 'onboarding_lang', { lang: 'hi' }), r('a', 2, 'onboarding_start', { start: 'mine' }, 1), r('a', 2, 'statement_read', { format: 'sbi_savings', ok: true, rows: 9 }, 2), r('a', 2, 'ask_sent', { via: 'voice' }, 3), r('a', 1, 'screen_viewed', { screen: 'spends', data: 'mine' }), r('a', 1, 'checkin_done', { data: 'mine' }), r('a', 1, 'checkin_done', { data: 'mine' }, 9),
    r('b', 3, 'onboarding_start', { start: 'sample' }), r('b', 3, 'screen_viewed', { screen: 'today', data: 'sample' }),
    r('c', 1, 'onboarding_start', { start: 'mine' }), r('c', 1, 'upload_failed', { why: 'layout', bank: 'sbi', file: 'pdf', pages: 4, failed: 'two_dates,summary', passed: 'title', dates: 'dd mon yyyy', via: 'auto' }),
    r('d', 30, 'screen_viewed', { screen: 'today', data: 'none' }), r('d', 0, 'screen_viewed', { screen: 'invest', data: 'mine' }),
    r(PROBE_INSTALL, 0, 'health_check'),
  ];
  // the same four people, five times over: large enough to be numbered
  const crowd = Array.from({ length: 5 }, (_, k) => rows.map((x) => ({ ...x, install: x.install === PROBE_INSTALL ? x.install : `${x.install}${k}` }))).flat(), big = ownerStats(crowd, 7, NOW);
  const s = ownerStats(rows, 7, NOW);
  it('the headline counts people on their own money this week, not the sample family', () => { expect(s.business.ownMoney.at(-1)).toBe(2); expect(s.business.ownMoney.at(-2)).toBe(0); });
  it('new people and active people, without the health check', () => { expect(s.business.newPeople).toEqual([3, 0]); expect(s.business.active).toEqual([4, 0]); });
  it('the first-visit funnel', () => { expect(big.product.funnel).toEqual([15, 15, 15, 10, 10, 5, 5]); expect(big.product.ownIn).toEqual([5, 15]); });
  it('a check-in finished twice in a day counts once', () => { expect(big.product.checkin).toEqual([5, 10]); });
  it('what people used', () => { expect(Object.fromEntries(big.product.parts)).toEqual({ today: 5, spends: 5, invest: 5, credit: 0, ask: 5, voice: 5 }); });
  it('a group under 5 people is never numbered, in any breakdown', () => {
    expect(s.product.funnel).toEqual(Array(7).fill('few')); expect(s.product.checkin).toBe('few'); expect(s.product.ownIn).toBe('few'); expect(Object.fromEntries(s.product.parts)).toEqual({ today: 'few', spends: 'few', invest: 'few', credit: 0, ask: 'few', voice: 'few' });
    expect(ownerStats([r('a', 1, 'answer', ans('z')), r('a', 1, 'fake_door_notify_tapped', { feature: 'goals' })], 7, NOW).business).toMatchObject({ askers: 'few', perAsker: null, wants: [], wantsHidden: 1 });
  });
  it('nothing that identifies a phone comes out', () => { const id = 'b6f1c2d4-1a2b-4c3d-9e8f-123456789abc'; expect(JSON.stringify(ownerStats(rows.map((x) => ({ ...x, install: x.install === 'a' ? id : x.install })), 7, NOW))).not.toContain(id); });
  it('who came back: a returning group under 5 is not numbered', () => {
    const many = Array.from({ length: 12 }, (_, i) => [r(`m${i}`, 20, 'screen_viewed'), r(`m${i}`, 19, 'screen_viewed'), ...(i < 2 ? [r(`m${i}`, 12, 'screen_viewed')] : [])]).flat();
    const c = ownerStats(many, 7, NOW).product.cohorts.find((x) => x.people)!;
    expect(c.people).toBe(12); expect(c.nextDay).toEqual([12, 12]); expect(c.weeks[0]).toBe('few'); expect(c.weeks.at(-1)).toBeNull();
    const two = ownerStats(many.filter((x) => x.install < 'm2' && x.install.length === 2 && x.install !== 'm1' || x.install === 'm1'), 7, NOW).product.cohorts.find((x) => x.people)!;
    expect(two.people).toBe('few'); expect(two.nextDay).toBe('few'); // and neither the group nor its share when the group itself is small
    const most = ownerStats(many.filter((x) => !(x.install === 'm5' && x.at.startsWith('2026-12-04'))), 7, NOW).product.cohorts.find((x) => x.people)!; expect(most.nextDay).toBe('few'); // 11 of 12 would point at the one who didn't
  });
});

describe('Ask: quality, speed and cost', () => {
  const rows = [
    r('a', 1, 'answer', ans('t1', { ms: 3000 })), r('a', 1, 'answer', ans('t2', { ms: 5000, grounded: false, unverified: 1, repaired: true })), r('b', 1, 'answer', ans('t3', { engine: 'rules', cost_uinr: 0, ms: 100 })),
    r('b', 1, 'answer', ans('t4', { via: 'voice', ms: 4000, cost_uinr: 2_000_000 })), r('b', 1, 'voice_turn', { id: 't4', voice: 'stream', stt_ms: 500, agent_ms: 4000, speak_ms: 700, total_ms: 5200, stt_uinr: 100_000, tts_uinr: 900_000 }),
    r('b', 1, 'answer', { id: 't5', engine: 'claude', ms: 6000, grounded: true, checked: 0, unverified: 0, data: 'sample' }), // before 23 Dec: no cost, and no figure to check
    r('a', 1, 'feedback', { id: 't1', vote: 'up' }), r('a', 1, 'feedback', { id: 't2', vote: 'up' }, 1), r('a', 1, 'feedback', { id: 't2', vote: 'down' }, 2), r('a', 1, 'feedback', { id: 't2', vote: 'down', reason: 'wrong_number' }, 3),
  ];
  const s = ownerStats(rows, 7, NOW);
  it('AI against rules, and figures that matched', () => { expect(s.ai.answered).toEqual([4, 5]); expect(s.ai.matched).toEqual([2, 3]); expect(s.ai.repaired).toEqual([1, 4]); });
  it('one vote per answer, the last one', () => { expect([s.ai.up, s.ai.down]).toEqual([1, 1]); expect(s.ai.reasons).toEqual([['wrong_number', 1]]); expect(s.ai.rated).toEqual([2, 5]); });
  it('speed leaves out rule-based answers', () => { expect(s.health.typed).toMatchObject({ p50: 5000, n: 3 }); expect(s.health.voice).toMatchObject({ p50: 5200, fast: [1, 1], hear: 500, think: 4000, speak: 700 }); });
  it('cost adds up, and answers without a recorded cost are left out of the average', () => {
    expect(s.cost).toMatchObject({ claude: 4_000_000, speaking: 900_000, listening: 100_000, each: 1_666_667, typed: 1_000_000, voice: 3_000_000, priced: 3, unpriced: 1 });
    expect(s.cost.claude + s.cost.speaking + s.cost.listening).toBe(s.business.spend); expect(s.cost.daily.reduce((a, b) => a + b, 0)).toBe(s.business.spend);
  });
});

describe('uploads', () => {
  const rows = [
    r('a', 1, 'statement_read', { format: 'hdfc_savings', ok: true }), r('a', 1, 'cas_read', { result: 'unrecognised' }, 10), r('a', 1, 'upload_failed', { why: 'layout', bank: 'sbi', failed: 'summary', via: 'auto' }, 20),
    r('b', 6, 'cas_read', { result: 'unrecognised' }), // an older failure: no reason was recorded
    r('one-time', 0, 'upload_failed', { why: 'scan', file: 'pdf', pages: 2, via: 'report' }),
  ];
  const s = ownerStats(rows, 7, NOW);
  it('counts each failure once, and says when no reason was recorded', () => { expect(s.uploads.ok).toEqual([1, 4]); expect(Object.fromEntries(s.uploads.why)).toEqual({ layout: 1, scan: 1, not_recorded: 1 }); expect(s.uploads.tests).toEqual([['sbi:summary', 1]]); });
  it('newest first, by day only', () => { expect(s.uploads.latest.map((f) => f.why)).toEqual(['scan', 'layout', 'not_recorded']); expect(s.uploads.latest[0].day).toBe('2026-12-23'); });
  it('a one-tap report is a failure, not a person', () => { expect(s.business.active[0]).toBe(2); });
});

describe('needs your attention', () => {
  it('says nothing when there is nothing', () => expect(attention(ownerStats([], 7, NOW))).toEqual([]));
  it('names a failed upload and lost AI', () => {
    const rows = [r('a', 0, 'upload_failed', { why: 'layout', bank: 'sbi', failed: 'summary', via: 'auto' }), r('a', 0, 'answer', ans('x', { engine: 'rules' })), r('a', 0, 'app_error', { kind: 'error' })];
    expect(attention(ownerStats(rows, 7, NOW)).map((a) => a.kind)).toEqual(['ai_lost', 'uploads', 'crashes']);
  });
});

describe('/api/owner/stats', () => {
  const env = { ...process.env };
  beforeEach(() => { Object.assign(process.env, { MUNIM_OWNER_KEY: 'owner-key-0123456789abcdef', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }); });
  afterEach(() => { process.env = { ...env }; vi.unstubAllGlobals(); });
  const get = async (cookie = '') => (await import('../app/api/owner/stats/route')).GET(new Request('https://munim.test/api/owner/stats', { headers: cookie ? { cookie } : {} }));
  it('is a 404 for anyone else, and reads nothing', async () => { const f = vi.fn(); vi.stubGlobal('fetch', f); expect((await get()).status).toBe(404); expect((await get(`${OWNER_COOKIE}=guess`)).status).toBe(404); expect(f).not.toHaveBeenCalled(); });
  it('reads every page and sends totals, never an install id', async () => {
    const id = 'b6f1c2d4-1a2b-4c3d-9e8f-123456789abc', at = new Date().toISOString();
    const all = Array.from({ length: 1500 }, (_, i) => ({ id: 1500 - i, at, install: id, name: 'screen_viewed', props: { screen: 'today', data: 'mine' } }));
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => { const lt = Number(/id=lt\.(\d+)/.exec(String(u))?.[1] ?? Infinity); return new Response(JSON.stringify(all.filter((x) => x.id < lt).slice(0, 1000))); }));
    const res = await get(`${OWNER_COOKIE}=${ownerToken()}`), text = await res.text();
    expect(res.status).toBe(200); expect(text).not.toContain(id); expect(JSON.parse(text)).toMatchObject({ capped: false, week: { events: 1500, business: { active: [1, 0] } } });
  });
  it('says so when there are more rows than it reads, or the store refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ id: 1, at: '', install: '', name: '', props: {} }])))); expect((await readEvents(1))!.capped).toBe(true);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 401 }))); expect((await get(`${OWNER_COOKIE}=${ownerToken()}`)).status).toBe(503);
  });
});
