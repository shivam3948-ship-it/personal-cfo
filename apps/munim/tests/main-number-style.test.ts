import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// D-152: each tab's main number has one look (Noto Serif, 32px), and the tab titles one size (28px).
const read = (f: string) => readFileSync(new URL(`../designs/${f}.dc.html`, import.meta.url), 'utf8');
const tagBefore = (html: string, token: string) => {
  const m = [...html.matchAll(/<(?:b|h1|span)\b[^>]*>(\{\{[^}]+\}\})/g)].filter((x) => x[1] === token);
  expect(m, token).toHaveLength(1);
  return m[0][0];
};

describe('one look for the main numbers', () => {
  it.each([['Main', '{{m.total}}'], ['Spends', '{{d.outTotal}}'], ['Invest', '{{d.value}}']])('%s shows it in the serif at 32px', (file, token) => {
    const tag = tagBefore(read(file), token);
    expect(tag).toContain('font-size: 32px');
    expect(tag).toMatch(/class="serif"|font-family: \{\{df\}\}/);
  });
  it.each(['Spends', 'Invest', 'Credit'])('the %s title is 28px', (file) => {
    expect(read(file)).toMatch(/<h1 class="serif" style="[^"]*font-size: 28px[^"]*">\{\{c\.title\}\}/);
  });
});
