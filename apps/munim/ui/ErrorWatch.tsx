'use client';
// Counts the times Munim breaks on someone's phone (D-125): one event per page load, saying only that it happened. Never the
// message, which can hold anything. Errors from browser extensions and other sites' scripts aren't Munim's and aren't counted.
import { useEffect } from 'react';
import { track } from '@/lib/analytics';

export const isOurs = (e: { filename?: string; error?: unknown }, origin: string) => {
  const from = e.filename || String((e.error as Error | undefined)?.stack ?? '');
  return from.includes(origin) && !/(chrome|moz|safari-web)-extension:/.test(from);
};
export function ErrorWatch() {
  useEffect(() => {
    let told = false;
    const tell = (kind: 'error' | 'promise') => { if (!told) { told = true; track('app_error', { kind }); } };
    const onError = (e: ErrorEvent) => { if (isOurs(e, location.origin)) tell('error'); };
    const onReject = (e: PromiseRejectionEvent) => { if (isOurs({ error: e.reason }, location.origin)) tell('promise'); };
    window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onReject);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject); };
  }, []);
  return null;
}
