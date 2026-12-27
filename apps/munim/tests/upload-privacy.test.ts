import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { StaysHere, WhatMunimGets } from '@/ui/UploadPrivacy';
import { PROPS } from '@/lib/eventNames';

const src = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const draw = (hi: boolean) => renderToStaticMarkup(createElement('div', null, createElement(StaysHere, { hi }), createElement(WhatMunimGets, { hi })));
const en = draw(false), hi = draw(true);

describe('the upload screen says what stays on the phone and what Munim records (D-171)', () => {
  it('comes before the button that chooses files', () => {
    const s = src('ui/AddCas.tsx'); expect(s.indexOf('<StaysHere')).toBeGreaterThan(0);
    expect(s.indexOf('<StaysHere')).toBeLessThan(s.indexOf("L('Choose files'"));
  });
  it('says it in both languages, and never claims that nothing is recorded', () => {
    expect(en).toContain('Your statement stays on this phone'); expect(hi).toContain('आपका स्टेटमेंट इसी फ़ोन पर रहता है');
    expect(en).toContain('What Munim records and sends'); expect(hi).toContain('मुनीम क्या दर्ज करता, भेजता है');
    expect(en).not.toMatch(/(don’t|not|never) (collect|record) any|nothing is (recorded|collected)/i);
  });
  it('the first "Add a statement" opens this screen, and later ones the picker', async () => {
    const store = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
    const load = async () => { vi.resetModules(); return import('@/ui/uploadSeen'); };
    let m = await load(); expect(m.uploadSeen()).toBe(false); m.markUploadSeen(); expect(m.uploadSeen()).toBe(true);
    m = await load(); expect(m.uploadSeen()).toBe(true); // remembered on the next visit
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    m = await load(); expect(m.uploadSeen()).toBe(false); m.markUploadSeen(); expect(m.uploadSeen()).toBe(true); // storage blocked: this visit only
    vi.unstubAllGlobals();
    const tap = src('ui/AddTap.tsx'); expect(tap.indexOf('if (!uploadSeen()) return')).toBeGreaterThan(0); expect(tap.indexOf('if (!uploadSeen()) return')).toBeLessThan(tap.indexOf('e.preventDefault()'));
    expect(src('ui/AddCas.tsx')).toContain('markUploadSeen()');
  });
  // a change to one of these means the words on the screen have to be read again
  it('what is recorded about a file is what the screen lists', () => {
    expect(Object.keys(PROPS.statement_read)).toEqual(['format', 'ok', 'rows']);
    expect(Object.keys(PROPS.cas_read)).toEqual(['result']);
    expect(Object.keys(PROPS.files_added)).toEqual(['files', 'bank', 'cas', 'sms', 'unknown', 'skipped']);
    expect(Object.keys(PROPS.upload_failed)).toEqual(['why', 'file', 'pages', 'locked', 'bank', 'format', 'passed', 'failed', 'tried', 'dates', 'via']);
    for (const w of ['bank and type', 'transactions', 'read or not', 'why, its pages, and if it had a password']) expect(en).toContain(w);
  });
  it('someone coming back finds it on the You page, beside the delete button', () => { const w = src('ui/Welcome.tsx'); expect(w.indexOf('<WhatMunimGets')).toBeGreaterThan(0); expect(w.indexOf('<WhatMunimGets')).toBeLessThan(w.indexOf('{t.sentBtn}')); });
  it('says what Ask sends, and to whom', () => { for (const w of ['Claude AI', 'Sarvam', 'totals, shops and funds']) expect(en).toContain(w); });
  it('the days match how long the server keeps things', () => {
    expect(src('lib/eventStore.ts')).toContain("[['events', 180], ['sample_traces', 90]]");
    for (const h of [en, hi]) { expect(h).toContain('180'); expect(h).toContain('90'); }
  });
  it('reading a file sends nothing: the upload code makes no network call', () => {
    for (const f of ['ui/AddCas.tsx', 'ui/UploadPrivacy.tsx', 'lib/local/statements.ts', 'lib/local/readAny.ts', 'lib/local/cas.ts']) expect(src(f)).not.toMatch(/\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
  });
});
