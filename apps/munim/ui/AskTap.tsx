'use client';
// Opens Ask without reloading the page (D-134). A reload would lose the tap, and phones only let a page play sound after a tap
// on that same page, so Munim could listen but not answer aloud. The screen you came from goes along as ?from=, for the
// suggested questions and the way back.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { markAskTap, showsMic } from './askTapCore';

export function AskTap() {
  const router = useRouter();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a'); if (!a || (a.target && a.target !== '_self')) return;
      const u = new URL(a.href, location.href); if (u.origin !== location.origin || u.pathname !== '/ask' || location.pathname === '/ask') return;
      e.preventDefault(); if (showsMic(a)) markAskTap();
      if (!u.searchParams.has('from')) u.searchParams.set('from', location.pathname);
      router.push(u.pathname + u.search);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [router]);
  return null;
}
