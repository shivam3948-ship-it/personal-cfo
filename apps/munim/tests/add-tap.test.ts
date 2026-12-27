import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { giveFiles, opensPicker, takeFiles } from '@/ui/addTapCore';

const src = (f: string) => readFileSync(path.join(__dirname, '..', f), 'utf8');
const here = (pathname: string) => ({ origin: 'https://munim.test', pathname });
const link = (pathname: string, add?: string, origin = 'https://munim.test') => ({ origin, pathname, dataset: (add ? { add } : {}) as DOMStringMap });

describe('Add a statement opens the file picker in one tap (D-162)', () => {
  it('hands the chosen files over once', () => {
    expect(takeFiles()).toEqual([]);
    const f = new File(['x'], 'made-up.pdf'); giveFiles([f]);
    expect(takeFiles()).toEqual([f]); expect(takeFiles()).toEqual([]);
  });
  it('closing the picker hands over nothing, even after an earlier choice', () => { giveFiles([new File(['x'], 'a.pdf')]); giveFiles([]); expect(takeFiles()).toEqual([]); });
  it('only links to the upload page open it, and never from the upload page itself', () => {
    for (const p of ['/', '/welcome', '/spends', '/invest', '/invest/xray', '/ask']) expect(opensPicker(link('/invest/add'), here(p))).toBe(true);
    expect(opensPicker(link('/invest'), here('/'))).toBe(false);
    expect(opensPicker(link('/invest/add'), here('/invest/add'))).toBe(false);
    expect(opensPicker(link('/invest/add', undefined, 'https://other.test'), here('/'))).toBe(false);
  });
  it('"Add or remove statements" on the You page still opens the page: removing needs the list', () => {
    expect(opensPicker(link('/invest/add', 'page'), here('/welcome'))).toBe(false);
    expect(src('ui/Welcome.tsx')).toMatch(/data-add="page"[^>]*>\{t\.addData\}/);
  });
  it('the files stay in memory: neither file stores or sends anything', () => {
    for (const f of ['ui/addTapCore.ts', 'ui/AddTap.tsx']) expect(src(f)).not.toMatch(/\bfetch\(|sendBeacon|localStorage|sessionStorage|indexedDB|FormData|track\(/);
  });
  it('Today\'s "Add statement" card works: its link helper isn\'t replaced by another one of the same name', () => {
    const t = src('screens/Today.jsx');
    expect(t).toContain("goTo('/invest/add')"); expect(t.match(/var goTo =/g)).toHaveLength(1); expect(t).not.toMatch(/\bgo\(('\/|TD)/);
  });
});
