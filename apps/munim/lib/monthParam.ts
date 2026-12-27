// The past month in the address (/spends?m=09, /spends/transactions?m=09), so the list opens on the month picked on Spends and
// Back returns to it. "09" is the month number the screens key past months by; one they don't have falls back to this month.
export function monthParam(): string | null {
  if (typeof window === 'undefined') return null; // drawn on the server: Screen shows its loading state there, not the month
  return /^(0[1-9]|1[0-2])$/.exec(new URLSearchParams(window.location.search).get('m') ?? '')?.[0] ?? null;
}
export function setMonthParam(m: string | null) {
  window.history.replaceState(null, '', window.location.pathname + (m ? `?m=${m}` : ''));
}
