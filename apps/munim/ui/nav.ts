'use client';
// Moving between Munim's own screens without reloading the app (D-175). Before this, every tab tap threw the page away, started
// the whole app again and asked the server again.
type Go = (href: string) => void;
let push: Go | null = null;
export function setGo(f: Go | null) { push = f; }
/** For code that moves to another screen itself; before the app is ready it is an ordinary page load. */
export const go: Go = (href) => { if (push) push(href); else location.assign(href); };

/** Screens reached in place. /owner and /voicetest are the owner's own pages and load as pages. */
const IN_APP = /^\/(?:$|welcome$|ask$|credit$|invest(?:$|\/(?:xray|add)$)|spends(?:$|\/(?:transactions|rules)$|\/category\/[^/]+$)|today\/(?:month|sunday|recaps)$)/;
export function inApp(a: Pick<HTMLAnchorElement, 'href' | 'target' | 'hasAttribute'>, here: Pick<Location, 'origin' | 'pathname' | 'href'>): string | null {
  if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
  let u: URL; try { u = new URL(a.href, here.href); } catch { return null; }
  // the same screen (a # link, or the tab you're on) stays the browser's to handle
  if (u.origin !== here.origin || u.pathname === here.pathname || !IN_APP.test(u.pathname)) return null;
  return u.pathname + u.search + u.hash;
}

// Where each screen was scrolled to, so Back returns to the same place, as a page load did.
const at = new Map<string, number>();
const key = () => location.pathname + location.search;
let back = 0;
const scroller = () => [...document.querySelectorAll<HTMLElement>('body div')].filter((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientHeight - a.clientHeight)[0] ?? document.scrollingElement;
export function rememberScroll() { at.set(key(), scroller()?.scrollTop ?? 0); }
export function wentBack(now = Date.now()) { back = now; }
/** Called when a screen's figures are in place: only just after Back, and once. */
export function restoreScroll(now = Date.now()) {
  const y = back && now - back < 5000 ? at.get(key()) : 0; back = 0;
  if (y) { const s = scroller(); if (s) s.scrollTop = y; }
}
