// One meaning per colour (D-154): teal text is something you can tap. Icons, chart lines and the Munim name aren't text,
// so they may stay teal. Reads the compiled screens and the hand-written ones, so a new teal label fails here.
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const files = [...readdirSync('screens').map((f) => `screens/${f}`), ...readdirSync('ui').filter((f) => f.endsWith('.tsx')).map((f) => `ui/${f}`)];
const TAP = new Set(['a', 'button', 'summary']);
const TEAL = /["']?color["']?\s*:\s*[^,}]*var\(--(?:link|btn)\)/;

/** Teal text outside anything tappable, as "file:line". */
function tealText(file: string, src = readFileSync(file, 'utf8')): string[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), out: string[] = [];
  const visit = (n: ts.Node, tap: boolean) => {
    if (ts.isJsxElement(n)) {
      const o = n.openingElement, attrs = o.attributes.getText(); tap ||= TAP.has(o.tagName.getText()) || attrs.includes('onClick');
      const inside = n.children.map((c) => c.getText()).join('').trim();
      const mark = /^(<svg|<Line)/.test(inside) || /^✓$|'✓' : '✕'/.test(inside) || inside === 'Munim';
      if (!tap && !mark && TEAL.test(attrs)) out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
    }
    ts.forEachChild(n, (c) => visit(c, tap));
  };
  visit(sf, false);
  return out;
}

describe('one meaning per colour (D-154)', () => {
  it('teal text is only on things you can tap', () => expect(files.flatMap((f) => tealText(f))).toEqual([]));
  it('the check itself catches a teal label and lets a teal link through', () => {
    expect(tealText('x.tsx', `const a = <p style={{ color: 'var(--link)' }}>Saved</p>;`)).toEqual(['x.tsx:1']);
    expect(tealText('x.tsx', `const a = <a href="/" style={{ color: 'var(--link)' }}>Open</a>;`)).toEqual([]);
  });
  it('good news picked in code is not teal either', () => {
    const src = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(src).not.toMatch(/\b(paceInk|leftInk|vsInk|okInk|heroInk|gainInk|diffInk|planInk|kickerInk|tagInk|badgeInk|stInk|labInk)\s*[:=][^,;}]*var\(--(link|btn)\)/);
  });
  it('the four menu icons on Today are neutral', () => {
    const today = readFileSync('designs/Main.dc.html', 'utf8');
    expect(/color: var\(--([a-z0-9]+)\)">\s*<sc-if value="\{\{tool\.isGoals\}\}"/.exec(today)?.[1]).toBe('ink2');
  });
});
