import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EARLY, THEME, VIEW_OF } from '@/lib/firstPaint';
import { isScreen } from '@/lib/views/registry';
import { canPrepare } from '@/ui/LinkNav';
import { inApp } from '@/ui/nav';
import { resolveTheme } from '@/lib/local/theme';

vi.mock('next/navigation', () => ({ useRouter: () => ({}), usePathname: () => '/' }));
const root = path.join(__dirname, '..'), src = (f: string) => readFileSync(path.join(root, f), 'utf8');
const store = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('links open in place (D-175)', () => {
  const here = { origin: 'https://munim.test', pathname: '/', href: 'https://munim.test/' };
  const a = (href: string, target = '', download = false) => ({ href, target, hasAttribute: (n: string) => n === 'download' && download });
  it('every screen of the app, with its month and its # part', () => {
    for (const p of ['/invest', '/invest#cover', '/invest/xray', '/invest/add', '/spends?m=09', '/spends/transactions?m=09', '/spends/category/Food%20delivery', '/spends/rules', '/credit', '/welcome', '/ask?from=/', '/today/month#subscriptions', '/today/sunday', '/today/recaps'])
      expect(inApp(a(`https://munim.test${p}`), here)).toBe(p);
  });
  it('never another site, a phone number, a new tab, a download, the owner\'s pages or the screen you are on', () => {
    for (const x of [a('https://calendar.google.com/'), a('tel:1930'), a('mailto:x@munim.test'), a('https://munim.test/invest', '_blank'), a('https://munim.test/invest', '', true), a('https://munim.test/owner'), a('https://munim.test/api/view/today'), a('https://munim.test/#'), a('https://munim.test/')])
      expect(inApp(x, here)).toBeNull();
  });
  it('covers every page in app/, so a new screen has to be added or left out on purpose', () => {
    const pages = (d: string, at = ''): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return f === 'api' ? [] : statSync(p).isDirectory() ? pages(p, `${at}/${f}`) : f === 'page.tsx' ? [at || '/'] : []; });
    const out = pages(path.join(root, 'app')).filter((p) => !inApp(a(`https://munim.test${p.replace('[cat]', 'Dining')}`), { ...here, pathname: '/x' }));
    expect(out.sort()).toEqual(['/owner', '/voicetest']);
  });
  it('does not get tabs ready on Data Saver or 2G', () => {
    expect(canPrepare({ saveData: true })).toBe(false); expect(canPrepare({ effectiveType: 'slow-2g' })).toBe(false);
    expect(canPrepare({ effectiveType: '3g' })).toBe(true); expect(canPrepare(undefined)).toBe(true);
  });
});

describe('the scripts that run before the app (D-175)', () => {
  const run = (url: string, profile: object | null) => {
    const u = new URL(url), asked: string[] = [], replaced: string[] = [], window: Record<string, unknown> = {};
    vm.runInNewContext(EARLY, { window, location: { pathname: u.pathname, search: u.search, hash: u.hash, replace: (x: string) => replaced.push(x) }, localStorage: store(profile ? { munim_profile: JSON.stringify(profile) } : {}), fetch: (x: string) => { asked.push(x); return Promise.resolve(); } });
    return { asked, replaced };
  };
  it('asks for the screen\'s own figures: the empty frame on your data, never the sample', () => {
    expect(run('https://m.test/', { start: 'sample' }).asked).toEqual(['/api/view/today']);
    expect(run('https://m.test/spends/transactions?m=09', { start: 'mine' }).asked).toEqual(['/api/view/transactions?base=empty']);
    expect(run('https://m.test/ask', { start: 'mine' }).asked).toEqual([]);
    for (const [, v] of VIEW_OF) expect(isScreen(v)).toBe(true);
  });
  it('sends a first visit to Welcome, and leaves test links to TestSwitches', () => {
    expect(run('https://m.test/', null)).toEqual({ asked: [], replaced: ['/welcome'] });
    for (const q of ['?sample=1', '?mode=guided', '#advice=x', '#owner=x']) expect(run(`https://m.test/${q}`, null)).toEqual({ asked: [], replaced: [] });
  });
  it('picks the same theme as resolveTheme', () => {
    for (const pinned of [null, 'dark', 'light']) for (const pref of [null, 'dark', 'light']) for (const dark of [true, false]) {
      const s = store(pinned ? { munim_theme: pinned } : {}), l = store(pref ? { munim_theme_pref: pref } : {}), document = { body: { className: '' } };
      vm.runInNewContext(THEME, { sessionStorage: s, localStorage: l, location: { search: '' }, matchMedia: () => ({ matches: dark }), document });
      vi.stubGlobal('sessionStorage', s); vi.stubGlobal('localStorage', l);
      expect(document.body.className).toBe(`t-${resolveTheme(dark)}`); vi.unstubAllGlobals();
    }
  });
});

describe('figures kept for this visit (D-175)', () => {
  let cache: typeof import('@/lib/viewCache'), calls: string[], fail = false;
  beforeEach(async () => {
    vi.resetModules(); calls = []; fail = false; vi.stubGlobal('localStorage', store());
    vi.stubGlobal('fetch', async (u: string) => { calls.push(u); return { ok: !fail, json: async () => (fail ? { error: 'no' } : { view: { u } }) }; });
    cache = await import('@/lib/viewCache');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('asks the server once, keeps the two modes apart, and never keeps a failure', async () => {
    await cache.loadFrame('spends', false); await cache.loadFrame('spends', false); await cache.loadFrame('spends', true);
    expect(calls).toEqual(['/api/view/spends', '/api/view/spends?base=empty']);
    fail = true; await expect(cache.loadFrame('credit', false)).rejects.toThrow(); fail = false;
    await cache.loadFrame('credit', false); expect(calls.filter((c) => c.includes('credit'))).toHaveLength(2);
  });
  it('your own figures go the moment your data changes, even while they were being worked out', async () => {
    const at = cache.takeStamp(); cache.keepShown('spends', true, { a: 1 }, at);
    expect(cache.lastShown('spends', true)).toEqual({ a: 1 }); expect(cache.lastShown('spends', false)).toBeNull();
    cache.dataChanged(); expect(cache.lastShown('spends', true)).toBeNull();
    cache.keepShown('spends', true, { a: 1 }, at); expect(cache.lastShown('spends', true)).toBeNull();
  });
  it('a change in another tab counts too, and so does midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 27, 23, 58) });
    cache.keepShown('today', true, { a: 1 }, cache.takeStamp()); localStorage.setItem('munim_data_stamp', 'other tab'); expect(cache.lastShown('today', true)).toBeNull();
    cache.keepShown('today', true, { a: 1 }, cache.takeStamp()); expect(cache.lastShown('today', true)).not.toBeNull();
    vi.setSystemTime(new Date(2026, 11, 28, 0, 1)); expect(cache.lastShown('today', true)).toBeNull();
  });
  it('every write to this phone\'s store except usage counts moves the stamp', async () => {
    const idb = await import('@/lib/local/idb'), s = () => cache.takeStamp(); let was = s();
    await idb.idbPut('events_queue', []); expect(s()).toBe(was);
    for (const f of [() => idb.idbPut('statements', []), () => idb.idbUpdate('sub_answers', () => ({})), () => idb.idbDel('cas')]) { await f(); expect(s()).not.toBe(was); was = s(); }
    (await import('@/lib/local/profile')).saveProfile({ lang: 'en', start: 'mine', name: null, doneAt: '' }); expect(s()).not.toBe(was);
  });
  it('is never written to the phone\'s storage or sent', () => { expect(src('lib/viewCache.ts').match(/setItem\(/g)).toHaveLength(1); expect(src('lib/viewCache.ts')).not.toMatch(/sendBeacon|method:/); });
});

describe('what the phone downloads (D-175)', () => {
  it('the statement readers only with the upload screen, and never the Claude SDK', () => {
    for (const f of ['lib/local/statements.ts', 'lib/local/patch.ts']) expect(src(f)).not.toMatch(/^import (?!type).*(ingest\/(banks|anyBank)|readAny)/m);
    expect(src('next.config.mjs')).toContain("alias[path.resolve('node_modules/@anthropic-ai/sdk')] = false");
  });
  it('typefaces from this site, with ₹ last so it doesn\'t pull in a whole set', () => {
    const css = src('app/fonts.css'), files = [...css.matchAll(/url\(\/fonts\/([^)]+)\)/g)].map((m) => m[1]);
    expect(files.slice(-2)).toEqual(['plex-sans-rupee.woff2', 'noto-serif-rupee.woff2']);
    for (const f of files) expect(statSync(path.join(root, 'public/fonts', f)).size).toBeGreaterThan(1000);
    expect(src('app/layout.tsx')).not.toContain('googleapis');
  });
});
