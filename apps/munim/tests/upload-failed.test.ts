// A failed upload records its reason by itself (D-124), and the new usage events carry only fixed words (D-125).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerProps, propsFor } from '@/lib/telemetryCore';
import { TOTAL_TESTS, UPLOAD_WHY } from '@/lib/eventNames';
import { ANY_TESTS } from '@core/ingest/layoutWords';
import { reportOnce } from '@/lib/telemetry';
import { TEST, caseOf, recorded } from '@/ui/FailedUpload';
import { isOurs } from '@/ui/ErrorWatch';
import { WHY_FAILED } from '@/ui/OwnerDash';
import { moneyOn } from '@/ui/Screen';
import type { UploadFail } from '@/lib/local/statements';

const GOOD = { why: 'layout', file: 'pdf', pages: 4, locked: true, bank: 'sbi', format: 'sbi_savings', passed: 'title', failed: 'two_dates,summary', dates: 'dd mon yyyy', via: 'auto' };
describe('upload_failed', () => {
  it('keeps the fixed words', () => expect(propsFor('upload_failed', GOOD)).toEqual(GOOD));
  it('strips everything else: names, amounts, free text, a bank or a check that is not on the list', () => {
    expect(propsFor('upload_failed', { ...GOOD, bank: 'Ramesh Verma', failed: 'two_dates,Ramesh', dates: '01 Nov 2026', format: '50100123456789', name: 'Ramesh', amount: 48310, line: 'UPI ramesh@ybl', filename: 'ramesh.pdf' }))
      .toEqual({ why: 'layout', file: 'pdf', pages: 4, locked: true, passed: 'title', via: 'auto', ...(propsFor('upload_failed', { failed: 'two_dates,Ramesh' }).failed ? { failed: 'two_dates' } : {}) });
    expect(JSON.stringify(propsFor('upload_failed', { failed: 'two_dates,Ramesh', passed: 'x' }))).not.toMatch(/Ramesh|x/);
  });
  it('every reason has words on the dashboard and on the error screen, in both languages', () => {
    for (const why of UPLOAD_WHY) { expect(WHY_FAILED[why]).toBeTruthy(); const c = caseOf({ why, file: 'pdf', locked: false, bank: 'sbi' } as UploadFail); for (const w of [...c.head, ...c.body]) expect(w).toBeTruthy(); }
  });
  it('every balance check has words too', () => { for (const t of [...TOTAL_TESTS, ...ANY_TESTS]) expect(TEST[t]?.every(Boolean)).toBe(true); });
  it('shows the person what was recorded, in words', () => {
    expect(Object.fromEntries(recorded(GOOD as unknown as UploadFail, false))).toMatchObject({ Bank: 'SBI savings', File: 'PDF, 4 pages, had a password', 'Not found': 'rows with two dates, the summary' });
    expect(recorded(GOOD as unknown as UploadFail, true)[0]).toEqual(['बैंक', 'SBI सेविंग्स']);
  });
});

describe('Report this problem', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sends the same words once, under an id of its own each time', async () => {
    const sent: { install: string; events: { name: string; props: Record<string, unknown> }[] }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_: string, i: RequestInit) => { sent.push(JSON.parse(String(i.body))); return new Response('{}', { status: 200 }); }));
    expect(await reportOnce([{ ...GOOD, name: 'Ramesh' }])).toBe(true); await reportOnce([GOOD]);
    expect(sent[0].events[0]).toMatchObject({ name: 'upload_failed', props: { ...GOOD, via: 'report' } }); expect(JSON.stringify(sent)).not.toContain('Ramesh'); expect(sent[0].install).not.toBe(sent[1].install);
  });
  it('says when it did not go through', async () => { vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); })); expect(await reportOnce([GOOD])).toBe(false); });
});

describe('the other new events', () => {
  it('a crash carries its kind and nothing about the error', () => expect(propsFor('app_error', { kind: 'error', message: 'Cannot read ₹4,200 of Ramesh', stack: 'x' })).toEqual({ kind: 'error' }));
  it('only Munim’s own errors count', () => { const o = 'https://munim.test'; expect(isOurs({ filename: `${o}/_next/a.js` }, o)).toBe(true); expect(isOurs({ filename: 'chrome-extension://abc/a.js' }, o)).toBe(false); expect(isOurs({ filename: '' }, o)).toBe(false); });
  it('a check-in and a screen say only whose money it was', () => { expect(propsFor('checkin_done', { data: 'mine', saved: 200 })).toEqual({ data: 'mine' }); expect(propsFor('screen_viewed', { screen: 'today', data: 'mine', worth: 5 })).toEqual({ screen: 'today', data: 'mine' }); });
  it('whose money a screen shows', () => { expect(moneyOn({}, false)).toBe('sample'); expect(moneyOn({ _mine: true }, true)).toBe('mine'); expect(moneyOn({ _mine: true, _state: 'empty' }, true)).toBe('none'); expect(moneyOn({}, true)).toBe('none'); });
  it('an answer carries its cost, or none when the price is unknown', () => {
    const a = { id: 'abcdefghijklmnop', engine: 'claude', prompt: 'munim-v4', tools: [], ms: 1, check: { ok: true, checked: 0, unverified: [] }, lang: 'en', data: 'mine' as const, where: 'server' };
    expect(propsFor('answer', answerProps({ ...a, via: 'voice', costUinr: 1_400_000 }))).toMatchObject({ via: 'voice', cost_uinr: 1_400_000 }); expect(propsFor('answer', answerProps(a))).not.toHaveProperty('cost_uinr');
  });
});
