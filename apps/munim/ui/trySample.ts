'use client';
// "Try with sample data" from an empty screen: switch this phone to the sample family (your statements stay saved).
import { getProfile, saveProfile } from '@/lib/local/profile';
import { track } from '@/lib/analytics';
/** `to`: where to go instead of reloading this page (the upload screen has nothing of the sample family's to show). */
export function trySample(to?: unknown) {
  const p = getProfile();
  saveProfile({ lang: p?.lang ?? 'en', start: 'sample', name: p?.name ?? null, doneAt: p?.doneAt ?? new Date().toISOString() });
  track('switched_to_sample');
  if (typeof to === 'string') location.href = to; else location.reload();
}
