'use client';
// The three real health checks on the owner page (D-123). Shows nothing in anyone else's browser (the API answers 404).
import { useEffect, useState } from 'react';
import type { CheckName, Health, Reason } from '@/lib/health';

export const NAME: Record<CheckName, string> = { claude: 'Claude (Ask)', voice: 'Voice', store: 'Event store' };
export const WHY: Record<Reason, string> = {
  not_set_up: 'No key is set on the server', key_rejected: 'Key rejected: expired or wrong', no_credit: 'Out of credit', model_not_found: 'Model or address not found', rate_limited: 'Rate limit reached',
  provider_error: 'The provider has a problem', timeout: 'No answer in time', unreachable: 'Could not be reached', relay_down: 'The voice server is not answering',
  write_refused: 'Refused to save an event', delete_refused: 'Saved an event but could not delete it', unknown: 'Failed for a reason we don’t recognise',
};

export type Checks = 'loading' | 'hidden' | 'failed' | Health[];
export function useHealth(): [Checks, () => void] {
  const [s, setS] = useState<Checks>('loading');
  const load = () => { setS('loading'); fetch('/api/health', { cache: 'no-store' }).then(async (r) => setS(r.ok ? ((await r.json()) as { checks: Health[] }).checks : r.status === 404 ? 'hidden' : 'failed')).catch(() => setS('failed')); };
  useEffect(load, []);
  return [s, load];
}

export function HealthStrip({ s, load }: { s: Checks; load: () => void }) {
  if (s === 'hidden') return null;
  return (
    <section aria-label="Health checks" aria-busy={s === 'loading'} style={{ minWidth: 0 }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, margin: '0 0 8px', color: 'var(--ink)' }}>Is Munim working?</h2>
      {s === 'loading' && <p role="status" style={muted}>Testing Claude, voice and the event store…</p>}
      {s === 'failed' && <p role="status" style={muted}>The checks could not run. Munim may be down, or you may be offline.</p>}
      {Array.isArray(s) && <ul style={{ listStyle: 'none', padding: 0, margin: 0, background: 'var(--card)', border: '1px solid var(--hair)', borderRadius: 12 }}>
        {s.map((h, i) => (
          <li key={h.check} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 14px', borderTop: i ? '1px solid var(--hair)' : 0 }}>
            <div><div style={{ fontWeight: 600, color: 'var(--ink)' }}>{NAME[h.check]}</div>
              <div style={muted}>{h.reason ? `${WHY[h.reason]} · ` : ''}{h.state === 'off' ? 'Switched off on the server · ' : ''}{new Date(h.at).toLocaleTimeString('en-IN', { timeStyle: 'short' })}</div></div>
            <span style={{ fontSize: 13, fontWeight: 600, padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap', ...(h.state === 'down' ? { background: 'var(--mari-tint)', color: 'var(--mari-ink)' } : { background: 'var(--tint)', color: 'var(--ink)' }) }}>{h.state === 'up' ? 'Working' : h.state === 'down' ? 'Down' : 'Off'}</span>
          </li>))}
      </ul>}
      <button type="button" onClick={load} disabled={s === 'loading'} style={{ font: 'inherit', fontSize: 13, color: 'var(--ink)', background: 'var(--card)', border: '1px solid var(--hair2)', borderRadius: 999, padding: '6px 14px', minHeight: 44, marginTop: 10, cursor: 'pointer' }}>Check again</button>
    </section>
  );
}
const muted = { color: 'var(--muted)', fontSize: 13, margin: 0, lineHeight: 1.45 } as React.CSSProperties;
