'use client';
// Every link between Munim's screens opens in place (D-175; ui/nav.ts says why). AskTap and AddTap come first and take the
// links that also need the mic or the file picker. A tapped link stays pressed until its screen is there.
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getProfile } from '@/lib/local/profile';
import { loadFrame } from '@/lib/viewCache';
import { inApp, rememberScroll, setGo, wentBack } from './nav';

const TABS: [string, string | null][] = [['/', 'today'], ['/invest', 'invest'], ['/spends', 'spends'], ['/credit', 'credit'], ['/ask', null]];
/** The one screen most people open from a tab: got ready with the tabs, after them. */
const NEXT: Record<string, [string, string]> = { '/invest': ['/invest/xray', 'xray'], '/spends': ['/spends/transactions', 'transactions'] };
type Net = { saveData?: boolean; effectiveType?: string };
/** Getting the other tabs ready spends data before it is asked for, so not on Data Saver or a 2G line. */
export const canPrepare = (c: Net | undefined) => !c?.saveData && !/2g/.test(c?.effectiveType ?? '');

export function LinkNav() {
  const router = useRouter(), path = usePathname();
  useEffect(() => {
    const goTo = (href: string) => { rememberScroll(); router.push(href); };
    setGo(goTo);
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a'); if (!a) return;
      if (e.defaultPrevented) { rememberScroll(); return; } // Ask, or the file picker: they open their screen themselves
      const href = inApp(a, location); if (!href) return;
      e.preventDefault(); a.dataset.going = ''; goTo(href);
    };
    // a finger going down is a head start on the tap itself
    const onDown = (e: PointerEvent) => { const a = (e.target as Element | null)?.closest?.('a'), href = a && inApp(a, location); if (href) router.prefetch(href); };
    const onPop = () => wentBack();
    document.addEventListener('click', onClick); document.addEventListener('pointerdown', onDown, { passive: true }); window.addEventListener('popstate', onPop);
    return () => { setGo(null); document.removeEventListener('click', onClick); document.removeEventListener('pointerdown', onDown); window.removeEventListener('popstate', onPop); };
  }, [router]);
  useEffect(() => { document.querySelectorAll<HTMLElement>('a[data-going]').forEach((a) => { delete a.dataset.going; }); }, [path]);
  // once this screen has settled, get the other tabs ready
  useEffect(() => {
    if (!canPrepare((navigator as Navigator & { connection?: Net }).connection)) return;
    if (path === '/welcome') { const w = setTimeout(() => router.prefetch('/'), 1500); return () => clearTimeout(w); } // where every way out of Welcome leads
    if (!TABS.some(([p]) => p === path)) return;
    const t = setTimeout(() => {
      const mine = getProfile()?.start === 'mine';
      for (const [p, view] of [...TABS, ...(NEXT[path] ? [NEXT[path]] : [])]) if (p !== path) { router.prefetch(p); if (view) loadFrame(view, mine).catch(() => {}); }
    }, 1500);
    return () => clearTimeout(t);
  }, [router, path]);
  return null;
}
