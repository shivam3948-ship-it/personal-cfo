// Real health checks (D-123). Munim's fallbacks protect the saver but hid three outages from the owner, because the status
// routes only say that a key is set. Each check here does the real thing once: one Claude reply, one spoken word from
// Sarvam (and the voice relay awake), one event row written and deleted. Server only.
// What leaves this file is a name, a state, a reason CODE and a time: never a key, a provider's error text or user data.
import { getClient, MODEL } from '@core/llm';
import { sarvamConfigured, sarvamTts } from '@/lib/voice/sarvam';
import { probeStore, storeConfigured } from '@/lib/eventStore';

export const CHECKS = ['claude', 'voice', 'store'] as const;
export type CheckName = (typeof CHECKS)[number];
export type Reason = 'not_set_up' | 'key_rejected' | 'no_credit' | 'model_not_found' | 'rate_limited' | 'provider_error' | 'timeout' | 'unreachable' | 'relay_down' | 'write_refused' | 'delete_refused' | 'unknown';
/** `off` = switched off on purpose (MUNIM_AI=off and friends): shown, but never an alert. */
export interface Health { check: CheckName; state: 'up' | 'down' | 'off'; reason: Reason | null; at: string; ms: number }

const LIMIT_MS = 8_000;
const RETRY: ReadonlySet<Reason> = new Set(['timeout', 'unreachable', 'provider_error', 'relay_down', 'unknown']); // a blip shouldn't wake anyone
class Fail extends Error { constructor(readonly reason: Reason) { super(reason); } }

/** A provider's HTTP status (and, for the billing case only, its wording) as one of our codes. */
export function reasonFor(status: number | undefined, text = ''): Reason {
  if (/credit balance|billing|insufficient.{0,20}(credit|quota|balance)/i.test(text)) return 'no_credit';
  if (status === 401 || status === 403) return 'key_rejected';
  if (status === 402) return 'no_credit';
  if (status === 404) return 'model_not_found';
  if (status === 429) return 'rate_limited';
  if (status !== undefined && status >= 500) return 'provider_error';
  return 'unknown';
}

const within = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Fail('timeout')), ms); })]).finally(() => clearTimeout(t));
};

async function claude(): Promise<'up' | 'off'> {
  if (process.env.MUNIM_AI === 'off') return 'off';
  const client = getClient(); if (!client) throw new Fail('not_set_up');
  try { await client.messages.create({ model: MODEL, max_tokens: 1, messages: [{ role: 'user', content: 'Say OK' }] }, { signal: AbortSignal.timeout(LIMIT_MS) }); return 'up'; }
  catch (e) {
    const x = e as { status?: number; name?: string; message?: string };
    if (x.status === undefined) throw new Fail(/abort|timeout|timed out/i.test(`${x.name} ${x.message}`) ? 'timeout' : /connection/i.test(`${x.name} ${x.message}`) ? 'unreachable' : 'unknown');
    throw new Fail(reasonFor(x.status, x.message));
  }
}

async function voice(): Promise<'up' | 'off'> {
  const e = process.env;
  if (e.MUNIM_AI === 'off' || (e.MUNIM_STT === 'browser' && e.MUNIM_TTS === 'browser')) return 'off';
  if (!sarvamConfigured()) throw new Fail('not_set_up');
  if (e.MUNIM_STREAM_VOICE !== 'off') {
    const url = (e.VOICE_RELAY_URL || 'wss://munim-voice.fly.dev/v1').replace(/^ws/, 'http').replace(/\/v1$/, '/health');
    const ok = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(LIMIT_MS) }).then((r) => r.ok, () => false);
    if (!ok) throw new Fail('relay_down');
  }
  // the relay's /health only says it holds a key, so ask Sarvam to speak
  try { await sarvamTts('ok', 'en'); return 'up'; }
  catch (err) { const m = (err as Error).message; const s = /failed: (\d{3})/.exec(m)?.[1]; throw new Fail(s ? reasonFor(Number(s), m) : /fetch failed/i.test(m) ? 'unreachable' : 'unknown'); }
}

async function store(): Promise<'up'> {
  if (!storeConfigured()) throw new Fail('not_set_up');
  const bad = await probeStore(LIMIT_MS); if (bad) throw new Fail(bad);
  return 'up';
}

const RUN: Record<CheckName, () => Promise<'up' | 'off'>> = { claude, voice, store };

async function once(check: CheckName): Promise<Health> {
  const t0 = Date.now();
  const done = (state: Health['state'], reason: Reason | null): Health => ({ check, state, reason, at: new Date().toISOString(), ms: Date.now() - t0 });
  try { return done(await within(RUN[check](), LIMIT_MS + 1_000), null); }
  catch (e) { return done('down', e instanceof Fail ? e.reason : 'unknown'); }
}

// One result is reused for 30 s per server instance, so reloading the owner page doesn't spend on the providers again.
const recent = new Map<CheckName, { until: number; p: Promise<Health> }>();
export function runCheck(check: CheckName, now = Date.now()): Promise<Health> {
  const hit = recent.get(check); if (hit && hit.until > now) return hit.p;
  const p = once(check).then((h) => (h.state === 'down' && h.reason && RETRY.has(h.reason) ? once(check) : h));
  recent.set(check, { until: now + 30_000, p });
  return p;
}
export const forgetChecksForTests = () => recent.clear();
