import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// D-172: a sheet grows up from the bottom of the screen, so one with no height limit loses its heading and close button
// off the top on a short phone, with no way to scroll to them. Every sheet stops short of the top and scrolls inside.
const dir = new URL('../designs/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.dc.html') && !/\.v\d/.test(f)); // .v1, .v2 are kept old versions, not compiled
const sheets = files.flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/<section class="sheet"[^>]*>/g)].map((m) => [f, m[0].match(/aria-label="\{\{([^}]+)\}\}"/)?.[1] ?? '?', m[0]] as const));
// The chart's info sheet is a heading and two short notes, and its swipe down closes it (touch-action: none), so it can't scroll.
const SHORT = ['Invest.dc.html c.chartHead'];

describe('sheets fit the screen', () => {
  it('finds the sheets', () => { expect(sheets.length).toBeGreaterThan(15); });
  it.each(sheets.filter(([f, name]) => !SHORT.includes(`${f} ${name}`)))('%s %s has a height limit and scrolls', (f, name, tag) => {
    expect(tag).toMatch(/max-height: (?:[89]\d%|calc\(100% - 8px\))/);
    expect(tag).toContain('box-sizing: border-box'); // or the padding is added on top of the limit
    if (`${f} ${name}` !== 'Invest.dc.html c.coverTitle') expect(tag).toContain('overflow-y: auto'); // the cover sheet scrolls its list, under a fixed heading
  });
});
