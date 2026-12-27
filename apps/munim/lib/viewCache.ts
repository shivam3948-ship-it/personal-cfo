'use client';
// Keeps each screen's figures for this visit, so going back to a tab shows them at once instead of asking the server again (D-175).
// In memory only: closing or reloading the page forgets them. Your own figures are kept only until your data changes: every write
// to this phone's store (lib/local/idb.ts) or to your profile moves a stamp on, and a figure made under an older stamp isn't used.
type View = Record<string, unknown>;
const FRESH_MS = 10 * 60_000;
const STAMP = 'munim_data_stamp';
let own = 0; // private mode: this tab only
export function dataChanged(): void { own++; try { localStorage.setItem(STAMP, `${Date.now()}.${Math.random()}`); } catch { /* private mode */ } }
function stamp(): string { let s = ''; try { s = localStorage.getItem(STAMP) ?? ''; } catch { /* private mode */ } return `${s}|${own}|${new Date().toDateString()}`; } // shared by every tab; figures also change at midnight

const frames = new Map<string, { at: number; day: string; p: Promise<View> }>();
export const viewUrl = (view: string, mine: boolean) => `/api/view/${view}${mine ? '?base=empty' : ''}`;

/** The first screen's request starts in the page's head, before any code has loaded (lib/firstPaint.ts). Used once. */
function early(url: string): Promise<Response> | null {
  const e = typeof window === 'undefined' ? undefined : window.__munimView;
  if (e?.url !== url) return null;
  window.__munimView = undefined; return e.p;
}
declare global { interface Window { __munimView?: { url: string; p: Promise<Response> } } }

/** One screen's view model from the server. A failure is never kept, so "Try again" asks again. */
export function loadFrame(view: string, mine: boolean): Promise<View> {
  const url = viewUrl(view, mine), day = new Date().toDateString(), have = frames.get(url);
  if (have && have.day === day && Date.now() - have.at < FRESH_MS) return have.p;
  const p = (early(url) ?? fetch(url, { cache: 'no-store' })).then(async (r) => {
    const j = (await r.json()) as { view: View; error?: string }; if (!r.ok) throw new Error(j.error ?? 'Could not load this screen.');
    return j.view;
  });
  frames.set(url, { at: Date.now(), day, p });
  p.catch(() => { if (frames.get(url)?.p === p) frames.delete(url); });
  return p;
}

const shown = new Map<string, { at: number; stamp: string; v: View }>();
/** What this screen last showed, if nothing it was made from has changed since. */
export function lastShown(view: string, mine: boolean): View | null {
  const h = shown.get(viewUrl(view, mine));
  return h && h.stamp === stamp() && Date.now() - h.at < FRESH_MS ? h.v : null;
}
/** Take the stamp before reading the data, so a change made while it was being read isn't missed. */
export const takeStamp = stamp;
export function keepShown(view: string, mine: boolean, v: View, at: string): void { shown.set(viewUrl(view, mine), { at: Date.now(), stamp: at, v }); }
