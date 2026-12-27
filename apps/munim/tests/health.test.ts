import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setClientForTests, type LlmClient } from '@core/llm';
import { GET } from '../app/api/health/route';
import { forgetChecksForTests, reasonFor, type Health } from '../lib/health';
import { PROBE_INSTALL } from '../lib/eventStore';
import { OWNER_COOKIE, ownerToken } from '../lib/ownerUnlock';

// D-123: each check fails alone, for the failures that really happened, and strangers learn nothing.
const KEY = 'health-key-0123456789', OWNER = 'owner-key-0123456789abcdef';
type Net = { relay?: number | 'dead'; sarvam?: number; write?: number; del?: number };
let calls: { url: string; method: string; body: string }[] = [];
function net(n: Net = {}) {
  vi.stubGlobal('fetch', vi.fn(async (u: unknown, i?: RequestInit) => {
    const url = String(u), method = i?.method ?? 'GET'; calls.push({ url, method, body: String(i?.body ?? '') });
    if (url.includes('/health')) { if (n.relay === 'dead') throw new TypeError('fetch failed'); return new Response('{}', { status: n.relay ?? 200 }); }
    if (url.includes('text-to-speech')) return new Response(JSON.stringify(n.sarvam ? { error: 'SECRET-provider-text' } : { audios: ['AAAA'] }), { status: n.sarvam ?? 200 });
    if (url.includes('/rest/v1/events')) return new Response(null, { status: method === 'DELETE' ? n.del ?? 204 : n.write ?? 201 });
    throw new Error(`unexpected ${url}`);
  }));
}
const claude = (err?: object) => { const create = vi.fn(async () => { if (err) throw Object.assign(new Error('SECRET-provider-text'), err); return { content: [] }; }); setClientForTests({ messages: { create } } as unknown as LlmClient); return create; };
const ask = async (q = '', headers: Record<string, string> = { 'x-health-key': KEY }) => { const r = await GET(new Request(`https://munim.test/api/health${q}`, { headers })); const text = await r.text(); return { status: r.status, text, body: JSON.parse(text) as { ok: boolean; checks: Health[] } }; };
const states = (b: { checks: Health[] }) => Object.fromEntries(b.checks.map((c) => [c.check, c.reason ?? c.state]));

beforeEach(() => {
  calls = []; forgetChecksForTests(); net(); claude();
  for (const [k, v] of Object.entries({ MUNIM_HEALTH_KEY: KEY, MUNIM_OWNER_KEY: OWNER, ANTHROPIC_API_KEY: 'SECRET-a', SARVAM_API_KEY: 'SECRET-s', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'SECRET-d', MUNIM_AI: '', MUNIM_STREAM_VOICE: '', MUNIM_STT: '', MUNIM_TTS: '' })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); setClientForTests(null); });

describe('health checks', () => {
  it('all working: 200, and the store row is written then deleted', async () => {
    const r = await ask(); expect(r.status).toBe(200); expect(states(r.body)).toEqual({ claude: 'up', voice: 'up', store: 'up' });
    const db = calls.filter((c) => c.url.includes('/rest/v1/')); expect(db.map((c) => c.method)).toEqual(['POST', 'DELETE']); expect(db[1].url).toContain(PROBE_INSTALL);
  });
  it('an expired Claude key fails only the Claude check (15 Dec)', async () => {
    const create = claude({ status: 401 }); const r = await ask(); expect(r.status).toBe(503);
    expect(states(r.body)).toEqual({ claude: 'key_rejected', voice: 'up', store: 'up' }); expect(create).toHaveBeenCalledTimes(1);
  });
  it('a dead voice server fails only voice (7 Dec), and so does a dead Sarvam key while the relay says it is fine', async () => {
    net({ relay: 'dead' }); expect(states((await ask()).body)).toEqual({ claude: 'up', voice: 'relay_down', store: 'up' });
    forgetChecksForTests(); net({ sarvam: 403 }); expect(states((await ask()).body)).toEqual({ claude: 'up', voice: 'key_rejected', store: 'up' });
  });
  it('a store that refuses writes, or deletes, fails only the store', async () => {
    net({ write: 503 }); expect(states((await ask()).body)).toEqual({ claude: 'up', voice: 'up', store: 'write_refused' });
    forgetChecksForTests(); net({ del: 500 }); expect(states((await ask()).body).store).toBe('delete_refused');
  });
  it('one monitor per check: ?check= runs and reports only that one', async () => {
    claude({ status: 401 }); const v = await ask('?check=voice'); expect(v.status).toBe(200); expect(v.body.checks.map((c) => c.check)).toEqual(['voice']);
    expect((await ask('?check=claude')).status).toBe(503); expect((await ask('?check=nope')).status).toBe(400);
  });
  it('a single blip is retried before it counts as down', async () => {
    let n = 0; const create = vi.fn(async () => { if (n++ === 0) throw Object.assign(new Error('x'), { status: 529 }); return { content: [] }; });
    setClientForTests({ messages: { create } } as unknown as LlmClient); expect((await ask('?check=claude')).status).toBe(200); expect(create).toHaveBeenCalledTimes(2);
  });
  it('switched off on purpose is not an outage; a missing key is', async () => {
    vi.stubEnv('MUNIM_AI', 'off'); const r = await ask(); expect(r.status).toBe(200); expect(states(r.body)).toEqual({ claude: 'off', voice: 'off', store: 'up' });
    forgetChecksForTests(); vi.stubEnv('MUNIM_AI', ''); vi.stubEnv('ANTHROPIC_API_KEY', ''); expect(states((await ask()).body).claude).toBe('not_set_up');
  });
  it('strangers get 404 and nothing runs; a short or shared key never opens it', async () => {
    for (const h of [{}, { 'x-health-key': 'wrong' }, { cookie: `${OWNER_COOKIE}=nope` }]) expect((await ask('', h as Record<string, string>)).status).toBe(404);
    vi.stubEnv('MUNIM_HEALTH_KEY', OWNER); expect((await ask('', { 'x-health-key': OWNER })).status).toBe(404);
    vi.stubEnv('MUNIM_HEALTH_KEY', 'short'); expect((await ask('', { 'x-health-key': 'short' })).status).toBe(404);
    expect(calls).toEqual([]);
  });
  it('the key is refused in the address, which ends up in logs', async () => { expect((await ask(`?check=store&key=${KEY}`, {})).status).toBe(404); });
  it('the owner’s browser gets 200 with the reasons, so the page can show what is down', async () => {
    claude({ status: 401 }); const r = await ask('', { cookie: `${OWNER_COOKIE}=${ownerToken()}` }); expect(r.status).toBe(200); expect(r.body.ok).toBe(false); expect(states(r.body).claude).toBe('key_rejected');
  });
  it('never repeats a key or a provider’s error text', async () => {
    claude({ status: 400 }); net({ sarvam: 500, write: 500 }); const r = await ask(); expect(r.status).toBe(503); expect(r.text).not.toContain('SECRET');
  });
  it('names the reason from the status, and billing from the wording', () => {
    expect(reasonFor(400, 'Your credit balance is too low')).toBe('no_credit'); expect(reasonFor(404)).toBe('model_not_found'); expect(reasonFor(429)).toBe('rate_limited'); expect(reasonFor(400, 'bad')).toBe('unknown');
  });
});
