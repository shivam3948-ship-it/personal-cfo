// Design review of 10 Dec 2026: the fixes that are easy to undo by accident get a test.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Recaps from '@/screens/Recaps';
import MonthClose from '@/screens/MonthClose';

type Props = Record<string, unknown>;
const render = (C: (p: Props) => unknown, p: Props) => renderToStaticMarkup(createElement(C as never, { theme: 'light', ...p }));
const text = (html: string) => {
  const h = html.replace(/<style>[\s\S]*?<\/style>/g, '');
  const aria = [...h.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]).join(' ');
  return (h.replace(/<[^>]+>/g, ' ') + ' ' + aria).replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
};
const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
// the same allowed Latin terms as tests/invest-xray-hindi.test.ts, plus the sample family's subscription names
const ALLOW = new Set(['SIP', 'EMI', 'UPI', 'FD', 'RD', 'KYC', 'PDF', 'CAS', 'XIRR', 'ELSS', 'NAV', 'app', 'SEBI', 'WhatsApp',
  'cult', 'fit', 'Netflix', 'LingoPro', 'JioHotstar', 'YouTube', 'Premium', 'Amazon', 'Prime', 'Spotify']);
const latin = (t: string) => [...new Set(t.match(/[A-Za-z][A-Za-z'’]*/g) ?? [])].filter((w) => !ALLOW.has(w));

describe('design review fixes (10 Dec)', () => {
  it('Recaps and Close your month read in Hindi in every state (finding 7)', () => {
    for (const state of ['ready', 'loading', 'error', 'empty']) {
      expect(latin(text(render(Recaps, { variant: 'bharat', state }))), `Recaps/${state}`).toEqual([]);
      expect(latin(text(render(MonthClose, { variant: 'bharat', state }))), `MonthClose/${state}`).toEqual([]);
    }
    // steps 2 to 6 of the month close live in screen state, so also check the designs' own markup: no English text left outside the copy tables
    for (const f of ['designs/Recaps.dc.html', 'designs/MonthClose.dc.html']) {
      const d = src(f); const body = d.slice(d.indexOf('</helmet>'), d.indexOf('<script type="text/x-dc"'));
      const words = body.replace(/<[^>]+>/g, '|').replace(/\{\{[^}]*\}\}/g, '').match(/[A-Za-z]{3,}/g) ?? [];
      expect(words, f).toEqual([]);
    }
    expect(text(render(Recaps, { variant: 'standard', state: 'ready' }))).toContain('Next Sunday Money Call'); // English unchanged
    expect(text(render(MonthClose, { variant: 'standard', state: 'ready' }))).toContain('September report card');
  });

  it('no screen tells the user to keep units, claims something happened that did not, or promises a notice nobody sends (findings 1, 8, 26, 27, 29)', () => {
    const banned = ['Leave units', 'रहने दें', 'moved to savings', 'बचत में डाल दिए', 'saved as a PDF', 'almost here', 'बस आने वाल', 'We’ll tell you', 'हम बता देंगे', 'हम बताएँगे',
      'Tell me when it', 'तैयार होने पर बताएँ', 'notify me', 'मुझे बताएँ', 'remind you', 'याद दिलाएँगे', 'Remind me to pay', 'Remind me this weekend', 'remind me this weekend']; // nothing notifies or reminds anyone yet
    for (const f of ['Xray', 'Category', 'Today', 'Spends', 'Credit', 'Invest']) {
      const s = src(`screens/${f}.jsx`).normalize('NFC');
      for (const b of banned) expect(s.includes(b.normalize('NFC')), `${f}: "${b}"`).toBe(false);
    }
  });

  it('every list of supported banks names what the reader handles (finding 13)', () => {
    const formats = /export type BankFormat = ([^;]+);/.exec(src('../../packages/core/src/ingest/banks.ts'))![1];
    const banks = [...new Set([...formats.matchAll(/'([a-z]+)_/g)].map((m) => m[1]))]; // hdfc, sbi, canara, federal, axis, icici
    expect(banks.length).toBeGreaterThanOrEqual(6);
    const lists = [/emptyNote: 'Reads today:[^']*'/.exec(src('designs/Spends.dc.html'))![0], ...src('ui/AddCas.tsx').split('\n').filter((l) => /Federal Bank savings/.test(l)),
      ...src('ui/AddCas.tsx').split('\n').filter((l) => /\['Savings'|\['सेविंग्स'/.test(l))]; // the Add screen's "What Munim reads" table, both languages (D-171)
    expect(lists.length).toBe(5); // Spends' empty state, and on the Add screen two lines (incl. "Can't read this one yet") and the table
    for (const l of lists) for (const b of banks) expect(l.toLowerCase(), `${b} in "${l.slice(0, 60)}…"`).toContain(b);
  });

  it('the Spends save buttons open a sheet, and the Subscriptions row has a real page (findings 2, 3)', () => {
    const s = src('designs/Spends.dc.html');
    expect([...s.matchAll(/onClick="\{\{openSoon\}\}"/g)].length).toBe(2);
    for (const f of ['designs/Spends.dc.html', 'designs/Category.dc.html']) expect(src(f)).not.toContain('Subscriptions.dc.html');
  });
});
