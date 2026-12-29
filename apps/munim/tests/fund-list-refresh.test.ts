// D-185: only the monthly job may replace the fund list, and a bad list never replaces a good one. All data is made up.
import { generateKeyPairSync, sign } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FundBook } from '@core/portfolio/fundBook';
import { GET, POST } from '@/app/api/holdings/route';
import { tokenAllowed } from '@/lib/server/fundListToken';
import { bookProblem } from '@/lib/server/holdings';

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 }), other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1' }];
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const good = { iss: 'https://token.actions.githubusercontent.com', aud: 'munim-fund-list', repository: 'shivam3948-ship-it/personal-cfo', ref: 'refs/heads/main', workflow_ref: 'shivam3948-ship-it/personal-cfo/.github/workflows/fund-list.yml@refs/heads/main', event_name: 'schedule' };
const jwt = (claims = {}, head = {}, by = pair.privateKey) => {
  const t = `${b64({ alg: 'RS256', kid: 'k1', ...head })}.${b64({ ...good, exp: Date.now() / 1000 + 300, ...claims })}`;
  return `${t}.${sign('RSA-SHA256', Buffer.from(t), by).toString('base64url')}`;
};
const book = (n = 120, over: Partial<FundBook> = {}, asOf = '2026-12-31'): FundBook => ({ v: 1, funds: Array.from({ length: n }, (_, i) => ({ name: `Banyan Fund ${i}`, asOf, w: { A: 60, B: 30 } })), companies: { A: 'Alpha Bank', B: 'Beta Motors' }, others: [{ name: 'Teak Gold Fund', hedged: false }], ...over });

describe('who may save the list', () => {
  it('accepts the monthly job on main', () => { expect(tokenAllowed(jwt(), keys)).toBe(true); expect(tokenAllowed(jwt({ event_name: 'workflow_dispatch' }), keys)).toBe(true); });
  it.each([
    ['another repository', jwt({ repository: 'someone/personal-cfo' })], ['a branch', jwt({ ref: 'refs/heads/claude/x' })], ['a pull request', jwt({ event_name: 'pull_request' })],
    ['another workflow', jwt({ workflow_ref: 'shivam3948-ship-it/personal-cfo/.github/workflows/ci.yml@refs/heads/main' })], ['a token for another site', jwt({ aud: 'else' })],
    ['an expired token', jwt({ exp: Date.now() / 1000 - 1 })], ['no expiry', jwt({ exp: undefined })], ['someone else’s signature', jwt({}, {}, other.privateKey)],
    ['an unsigned token', jwt({}, { alg: 'none' })], ['an unknown key', jwt({}, { kid: 'k2' })], ['nonsense', 'a.b.c'], ['an empty token', ''],
  ])('refuses %s', (_, t) => expect(tokenAllowed(t, keys)).toBe(false));
});

describe('what may be saved', () => {
  it('takes a whole new list, and a fund whose shares pass 100% while it owes money', () => {
    expect(bookProblem(book(), book(130, {}, '2026-11-30'))).toBeNull();
    const b = book(); b.funds[0] = { ...b.funds[0], w: { A: 70, B: 33.3 } }; expect(bookProblem(b, null)).toBeNull();
  });
  it.each([
    ['not a list', { hello: 1 }, /not a fund list/], ['too few funds', book(100), /only 100 funds/], ['an older month', book(150, {}, '2026-10-31'), /older/],
    ['weights over 100', book(120, { funds: [{ name: 'X', asOf: '2026-12-31', w: { A: 160 } }] }), /bad weights/], ['a company with no name', book(120, { companies: { A: 'Alpha Bank' } }), /bad weights/],
  ])('refuses %s', (_, b, why) => expect(bookProblem(b, book(130, {}, '2026-11-30'))).toMatch(why));
});

describe('the route', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const run = async (auth: string | null, body: unknown, old = book(130, {}, '2026-11-30')) => {
    vi.stubEnv('SUPABASE_URL', 'https://store.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_test'); const saved: unknown[] = [];
    vi.stubGlobal('fetch', async (u: string, o?: RequestInit) => {
      if (u.endsWith('/jwks')) return Response.json({ keys });
      if (o?.method === 'POST') { saved.push(JSON.parse(String(o.body))); return new Response(null, { status: 201 }); }
      return Response.json([{ body: old }]);
    });
    const r = await POST(new Request('https://munim.test/api/holdings', { method: 'POST', headers: auth ? { authorization: `Bearer ${auth}` } : {}, body: JSON.stringify(body) }));
    return { status: r.status, saved, now: (await (await GET()).json()).book as FundBook };
  };
  it('saves a good list from the job', async () => { const r = await run(jwt(), book()); expect(r.status).toBe(200); expect(r.saved).toMatchObject([[{ id: 'current', body: { v: 1 } }]]); });
  it('refuses strangers and bad lists, and writes nothing', async () => {
    for (const [a, b, s] of [[null, book(), 401], [jwt({ ref: 'refs/heads/x' }), book(), 401], [jwt(), book(5), 422], [jwt(), null, 422]] as const) { const r = await run(a, b); expect(r.status).toBe(s); expect(r.saved).toEqual([]); }
  });
});
