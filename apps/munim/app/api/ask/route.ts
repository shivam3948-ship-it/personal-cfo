// Ask Munim: one POST per question. The server picks whose money (session), the agent answers from engine figures only,
// and every number in the answer is checked against the tool results (checkNumbers) before it is shown.
import { NextResponse, after } from 'next/server';
import { VOICE_MODEL } from '@core/llm';
import { randomUUID } from 'node:crypto';
import { getSession, DISCLAIMER } from '@/lib/session';
import { respond, type Turn } from '@/lib/agent';
import { HISTORY } from '@/lib/agent/claude';
import { clearPending } from '@/lib/agent/offline';
import { PROMPT_VERSION } from '@/lib/agent/prompt';
import { storeConfigured, storeSampleTrace } from '@/lib/eventStore';
import { isInstallId, traceId } from '@/lib/telemetryCore';
import { aiConfig } from '@/lib/aiConfig';
import { redact } from '@core/privacy/redact';
import { cardForAnswer } from '@/lib/spendCard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** D-095: MUNIM_PREFETCH=on for everyone; =test only for requests that ask (the latency benchmark, the site eval, #prefetch=on). */
const prefetchOn = (asked: unknown) => process.env.MUNIM_PREFETCH === 'on' || (process.env.MUNIM_PREFETCH === 'test' && asked === true);
const traces = new WeakMap<object, string>();
const traceOf = (r: object) => { let t = traces.get(r); if (!t) { t = traceId(); traces.set(r, t); } return t; }; // lets a thumbs up or down point at this answer
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'Cache-Control': 'no-store' } });

/** The disclaimer for this session's advice mode, so the screen shows the right one before the first answer. */
export async function GET(req: Request) {
  const session = await getSession(req);
  return json({ disclaimer: DISCLAIMER[session.adviceMode], testMode: session.adviceMode === 'demo' || session.adviceMode === 'internal' });
}

export async function POST(req: Request) {
  const session = await getSession(req);
  // Conversation id for follow-ups ("yes, set it"): issued by the server in an httpOnly cookie, never taken from the client,
  // and scoped under the session, so pending actions can't cross between visitors.
  const cookie = /(?:^|;\s*)munim_chat=([a-f0-9-]{36})/.exec(req.headers.get('cookie') ?? '')?.[1];
  const chat = cookie ?? randomUUID();
  const sid = `${session.id}:${chat}`;
  const body = (await req.json().catch(() => ({}))) as { messages?: Turn[]; lang?: 'hi' | 'en' | 'auto'; offline?: boolean; reset?: boolean; install?: unknown; via?: unknown; prefetch?: unknown; stream?: unknown };
  if (body.reset) { clearPending(sid); return json({ ok: true }); }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-HISTORY).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!messages.length || messages.at(-1)!.role !== 'user') return json({ error: 'Ask a question first.' }, 400);
  try {
    const ai = aiConfig(req); // ?ai=off or MUNIM_AI=off: the rules engine answers, no model is called (D-062)
    const ds = await session.dataset();
    const opts = { ...(body.via === 'voice' && VOICE_MODEL ? { model: VOICE_MODEL } : {}), ...(prefetchOn(body.prefetch) ? { prefetch: true } : {}) }; // voice turns may use the faster model (D-075)
    const run = (onSentence?: (s: string) => void, onTool?: (n: string) => void) => respond(messages, sid, ds, body.lang ?? 'auto', !!body.offline || ai.chat === 'rules', session.adviceMode, { ...opts, ...(onSentence ? { onSentence } : {}), ...(onTool ? { onTool } : {}) });
    // Voice (D-100): stream:true sends each checked sentence as it is written ({"t":"say"}), then the whole reply ({"t":"done"});
    // each tool's name as it starts ({"t":"tool"}, D-104), so the voice can say what Munim is looking at. Names only, never results.
    if (body.stream === true && body.via === 'voice') {
      const enc = new TextEncoder();
      const out = new ReadableStream({ async start(ctrl) {
        const line = (o: unknown) => { try { ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { /* client went away */ } };
        try { const r = await run((s) => line({ t: 'say', s }), (n) => line({ t: 'tool', n })); line({ t: 'done', ...payload(r) }); try { keep(r); } catch { /* debug trace only */ } }
        catch (e) { console.error('[ask]', (e as Error).message); line({ t: 'error', error: 'Munim could not answer just now. Try again.' }); }
        ctrl.close();
      } });
      const res = new NextResponse(out, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
      if (!cookie) res.cookies.set('munim_chat', chat, { httpOnly: true, sameSite: 'lax', path: '/api/ask', maxAge: 60 * 60 * 6 });
      return res;
    }
    const r = await run();
    // the client gets the answer, which engine answered, the number check and any drafted actions; tool names only, no raw results
    const res = json(payload(r));
    keep(r);
    if (!cookie) res.cookies.set('munim_chat', chat, { httpOnly: true, sameSite: 'lax', path: '/api/ask', maxAge: 60 * 60 * 6 });
    return res;
  } catch (e) {
    console.error('[ask]', (e as Error).message);
    return json({ error: 'Munim could not answer just now. Try again.' }, 500);
  }
  // the client gets the answer, which engine answered, the number check and any drafted actions; tool names only, no raw results
  // except the one month's figures a spending answer already names, drawn as a card (D-137)
  function payload(r: Awaited<ReturnType<typeof respond>>) {
    return { answer: r.answer, lang: r.lang, engine: r.engine, model: r.model, prompt: PROMPT_VERSION, ms: r.ms, llm: r.llm, judge: r.judgeLlm, check: r.check, actions: r.actions, card: cardForAnswer(r.answer, r.trace), tools: r.trace.map((t) => t.tool), fallback: !!r.fallbackReason, repaired: !!r.repaired, adviceFired: !!r.adviceFired, guard: r.guard ?? 'none', guardMs: r.guardMs ?? 0, trace: traceOf(r), disclaimer: DISCLAIMER[session.adviceMode][r.lang] };
  }
  function keep(r: Awaited<ReturnType<typeof respond>>) {
    const trace = traceOf(r);
    // Sample family only (synthetic data): keep the redacted question, answer and tool calls to debug the agent (D-057).
    // Only when the phone sent its install id (usage counts on, notice shown) and the browser sends no privacy signal,
    // so a deletion covers these too. Saved after the reply is sent. Real statement data never reaches this route.
    const privacy = req.headers.get('sec-gpc') === '1' || req.headers.get('dnt') === '1';
    if (session.kind === 'sample' && storeConfigured() && isInstallId(body.install) && !privacy) {
      const install = body.install;
      const q = messages.at(-1)!.content;
      after(() => storeSampleTrace({ id: trace, install, question: redact(q).slice(0, 2000), answer: redact(r.answer).slice(0, 4000), engine: r.engine, model: r.model ?? 'none', prompt: PROMPT_VERSION, lang: r.lang, ms: r.ms,
        grounded: r.check.ok, unverified: r.check.unverified.length, calls: r.trace.map((t) => ({ tool: t.tool, input: redact(JSON.stringify(t.input)).slice(0, 500), ms: t.ms })) }).then(() => undefined));
    }
  }
}

