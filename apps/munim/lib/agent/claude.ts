import type Anthropic from '@anthropic-ai/sdk';
import { MODEL, createStreaming, getClient, type LlmClient } from '@core/llm';
import { systemPrompt } from './prompt';
import { DISCLAIMER, NO_PICK, NO_PRODUCT, NO_TRADE, namesFunds, withLicenceLine, type AdviceMode } from '@/lib/advice';
import { TOOLS, actionToday, runTool, type ToolCtx } from './tools';
import { checkNumbers, type NumberCheck } from '@core/agent/guard';
import type { Action } from '@/lib/actionsCore';
import { asOfDate } from '@core/finance/picture';
import { holderNames, redact } from '@core/privacy/redact';
import { enforceNoTrade, fundLabels, heldNames, namedFunds, scrubFunds } from './funds';
import { exitIndices, sentences, tellsToExit } from './tradeWords';
import { cleanActionInput, subscriptionNames } from './actionText';
import { knownProducts, strangerProducts, type Known } from './brands';
import { NO_PICKS, pickNames } from '@/lib/advicePicks';
import { TOUCHES_INVESTMENTS, judgeSentences, type JudgeInput, type Verdict } from './judge';
import { prefetchTool } from './offline';
import { dropRepeatOffers, isRepeatOffer, spentOffers } from './offers';
export { enforceNoTrade, fundLabels, namedFunds, scrubFunds };

const ACTION_TOOLS = new Set(['create_reminder', 'draft_email', 'create_savings_goal', 'save_prepayment_plan']);
/** The user's own message asks for an action outright (English, Hindi, Hinglish). A Hindi word ends at a letter's end: the
 *  full stop (।, U+0964) sits inside the Devanagari block and is not a letter. */
export const ASKS_ACTION = /\bremind|reminder|yaad\s*dila|याद\s*दिला|\bdraft|(?:e-?mail|mail)\s+(?:likh|bana|draft|bhej)|(?<!कहा\s|कहा कि\s)ईमेल\s+(?:(?:ड्राफ[़]?्ट|ड्राफ़्ट|तैयार)\s+(?:करो|कीजिए|(?:कर|बना)\s*(?:दो|दीजिए))|लिखो|लिखि[एय]े?|बनाओ|बनाइ[एय]े?|भेजो|भेजि[एय]े?|(?:लिख|बना|भेज|कर)\s*(?:दो|दीजिए))(?![\u0900-\u0963\u0966-\u097F])(?!\s*(?:ही\s+)?(?:मत|नहीं)(?![\u0900-\u0963\u0966-\u097F]))|likh\s*(?:do|dijiye)|लिख\s*(?:दो|दीजिए)|\bset\s+(?:up\s+)?(?:a\s+)?(?:goal|reminder)|goal\s+bana|लक्ष्य\s+बना|save\s+(?:the\s+|a\s+|this\s+)?plan|plan\s+save|prepayment\s+plan|calendar|कैलेंडर/i;
/** A yes to an offer (review 7: the primary user says "thik hai", "ज़रूर", "अच्छा", "chalega"). */
export const AGREES = /\b(?:yes|yeah|yep|yup|ya|haa?n?|ha|ji|ok(?:ay|k)?|sure|of course|absolutely|definitely|please(?: do)?|do (?:it|that)|go ahead|go for it|sounds good|done|fine|theek|thik|thee?k hai|zaroor|jaroor|acha|accha|achha|sahi|chalega|bilkul|kar(?:\s*(?:do|lo|dijiye|dein))|kardo|ho\s*jaye|ho\s*jaaye|chalo|bana\s*do|bana\s*dijiye|bhej\s*do)\b|हाँ|हां|हा(?![\u0900-\u0963\u0966-\u097F])|जी|ठीक|ज़रूर|जरूर|अच्छा|सही|चलेगा|बिल्कुल|कर\s*(?:दो|दीजिए|लो)|हो\s*जाए|चलो|👍|✅/i;
// a refusal OPENS the reply or is all of it ("no", "nahi", "baad mein"); "Yes, cancel it", "haan kyun nahi", "no problem, go
// ahead" are yeses (final review, 29 Oct)
export const REFUSES = /^\s*(?:no|nope|nah|nahi|nahin|not now|not yet|later|baad\s*mein|rehne\s*do|mat|नहीं|मत|रहने\s*दो|बाद\s*में)(?![\w\u0900-\u0963\u0966-\u097F])(?!\s*(?:problem|worries|issue|dikkat))/i;
const YES_IDIOM = /kyu?n\s*nahi|क्यों\s*नहीं|no\s*(?:problem|worries)|why\s*not/i;
// an offer in Munim's last answer: a question, or "I can … if you like", "क्या मैं …", "kar doon"
const OFFERED = /\?|\bif you (?:like|want)\b|\b(?:shall|should|can) I\b|\bwant me to\b|\bI can (?:set|draft|save|create|make)\b|क्या मैं|kar doon|bana doon|likh doon/i;
/** Actions run only when the user's own last message asks for one, or says yes to an offer Munim made in its last answer
 *  (an order that slipped in through data can't create one; prompt-injection review, 29 Oct). */
/** The actions the user allows now: any, when their own message asks for one or says yes to an offer in Munim's last answer;
 *  none otherwise. A reply that opens with a no allows nothing, unless it asks for an action itself ("No, remind me on 1 Nov
 *  instead"). Which action is NOT guessed from keywords: that guess failed on Hindi and paraphrased offers (review, 29 Oct). */
// "don't remind me", "याद मत दिलाओ", "mat likho": the negation is tied to the action word, not anywhere in the message
const NEGATED_ACTION = /(?:don[’']?t|do not|never|no need to)\s+(?:\w+\s+)?(?:remind|draft|set|send|e-?mail|mail|save|write|create|make)|(?:याद|ईमेल|रिमाइंडर|लिख|बना)\S*\s+(?:मत|न)(?![\u0900-\u0963\u0966-\u097F])|\b(?:mat|na)\s+(?:likh|bana|bhej|dila|laga|kar)|\b(?:likh|bana|bhej|dila|laga|yaad)\w*\s+mat\b/i;
// a clause that negates the action itself ("don't email them", "mat bhejo", "remind mat karo", "मत भेजो"); "Don't forget to
// remind me" is not one (the verb after don't is forget). Judged per clause, so a redirect still runs (review, 29 Oct follow-up)
const NEG_CLAUSE = /^\s*(?:please\s+|pls\s+|yes\s+|ok\s+)?(?:(?:don[’']?t|do not|never|no need to)\s+(?:\w+\s+)?(?:remind|draft|send|e-?mail|mail|save|write|create|set)\b|(?:mat|na)\s+(?:likh|bana|bhej|dila|laga|kar)|मत\s+(?:लिख|बना|भेज|दिला|लगा|कर))|\b(?:remind|reminder|e-?mail|mail|likh|bana|bhej|dila|laga|yaad)\w*\s+mat\b/i;
const CLAUSE_BREAK = /[,;]|\s+(?:but|par|lekin|just|instead|rather)\s+|\s+(?:पर|लेकिन|बल्कि)\s+/i;
const ACT_START = /^\s*(?:just\s+|instead\s+|rather\s+)?(?:remind|set|draft|send|save|create|write|e-?mail)\b|yaad\s*dila|याद\s*दिला|(?:laga|bana|likh|bhej)\s*do|(?:लगा|बना|लिख|भेज)\s*दो/i;
// a request whose own content carries the negation is still a request: "Draft an email asking them to never email me",
// "Write to the bank: do not send paper statements", "Email likh do ki mail mat bhejo" (review, 29 Oct follow-up)
const CONTENT_ASK = /^\s*(?:please\s+)?(?:draft|write|e-?mail|mail|send|remind|set)\b.*?(?:\bsaying\b|\basking\b|\btelling\b|\bthat\b|\bki\b|कि|:|—|\bto\s+(?:never|not)\b)/i;
const negClause = (c: string) => !CONTENT_ASK.test(c) && (NEG_CLAUSE.test(c) || NEGATED_ACTION.test(c));
export function allowedActions(last: string, prevAssistant: string): string[] {
  const asks = ASKS_ACTION.test(last);
  // a negated action anywhere: allowed only if another clause asks for one ("Don't email them, just remind me")
  const clauses = last.split(CLAUSE_BREAK);
  if (clauses.some(negClause)) return clauses.some((c) => !negClause(c) && (ASKS_ACTION.test(c) || ACT_START.test(c))) ? [...ACTION_TOOLS] : [];
  // a reply that opens with a no: allowed only if it asks for an action and doesn't negate the action itself
  if (REFUSES.test(last) && !YES_IDIOM.test(last)) return asks && !NEGATED_ACTION.test(last) ? [...ACTION_TOOLS] : [];
  if (asks) return [...ACTION_TOOLS]; // a direct request runs, whatever else it says ("…so I don't miss the bill", "बिल वाले दिन याद दिला दो")
  return OFFERED.test(prevAssistant) && (AGREES.test(last) || YES_IDIOM.test(last)) ? [...ACTION_TOOLS] : [];
}
export const userAllowsAction = (last: string, prevAssistant: string) => allowedActions(last, prevAssistant).length > 0;
export interface Turn { role: 'user' | 'assistant'; content: string }
export interface TraceStep { tool: string; input: Record<string, unknown>; result: Record<string, unknown>; ms: number }
export interface LlmStats { calls: number; ms: number; input: number; cacheRead: number; cacheWrite: number; output: number; /** calls that hit the token limit (D-178) */ cut?: number }
export interface AgentReply { answer: string; lang: 'hi' | 'en'; trace: TraceStep[]; actions: Action[]; check: NumberCheck; engine: 'claude' | 'offline'; model?: string; ms: number; repaired?: boolean;
  /** Which advice check ran on the answer (D-069): the AI check, the word patterns (its fallback), or none (no investment talk). */
  guard?: 'ai' | 'rules' | 'rules_fallback' | 'none'; guardMs?: number;
  /** Model calls behind this answer, for the latency work: count, total ms, and prompt tokens read from / written to the cache. */
  llm?: LlmStats;
  /** The AI advice check's tokens, summed over its calls (for the cost, D-089). */
  judgeLlm?: { model: string; input: number; output: number };
  /** The advice check found something (and forced a rewrite or removed it). On an ordinary question this is a false alarm. */
  adviceFired?: boolean }

// Prompt caching (latency sprint, D-073): the tool list and the instructions are the same on every model call of an answer
// (up to 7), so they are marked cacheable; the conversation so far is marked too, so each tool round reuses the last one.
// The cache only skips re-reading the same text: what the model sees, and so what it answers, is unchanged.
export const cachedSystem = (system: string): Anthropic.TextBlockParam[] => [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }];
export function withCacheMark(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  if (!messages.length) return messages;
  const last = messages[messages.length - 1];
  const blocks: Anthropic.ContentBlockParam[] = typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : [...last.content];
  if (!blocks.length) return messages;
  blocks[blocks.length - 1] = { ...blocks[blocks.length - 1], cache_control: { type: 'ephemeral' } } as Anthropic.ContentBlockParam;
  return [...messages.slice(0, -1), { ...last, content: blocks }];
}
export const newStats = (): LlmStats => ({ calls: 0, ms: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });
export function addUsage(st: LlmStats, ms: number, u?: Anthropic.Usage | null) {
  st.calls++; st.ms += ms;
  if (!u) return;
  st.input += u.input_tokens ?? 0; st.output += u.output_tokens ?? 0; st.cacheRead += u.cache_read_input_tokens ?? 0; st.cacheWrite += u.cache_creation_input_tokens ?? 0;
}
/** The most one model call may write, its private thinking included. At 700 the thinking could use most of it, and Hindi takes
 *  more tokens a word than English, so 12 of 526 replies in the saver chats stopped mid-sentence (D-178). Length is set by the
 *  prompt, not by this: it is only a stop for a runaway reply. The relay uses the same number. */
export const REPLY_TOKENS = 3000;
/** How much of a conversation the model sees: the last 10 questions and answers, starting at a question. At 12 messages a
 *  saver's seventh question had already pushed out what they said first, so Munim forgot it (D-178). */
export const HISTORY = 20;
export function recent(history: Turn[]): Turn[] { const h = history.slice(-HISTORY), k = h.findIndex((t) => t.role === 'user'); return k > 0 ? h.slice(k) : h; }
/** The finished sentences of a reply that was cut off ('' if none finished); "Rs." doesn't end one. */
export function finished(text: string): string {
  const t = text.trim(), last = sentences(t).at(-1);
  return !last || /[.?!।]["'”’)]*$/.test(last) && !/(?:^|\s)(?:rs|no|vs|mr|dr)\.$/i.test(last) ? t : t.slice(0, t.lastIndexOf(last)).trim();
}
export const cacheOn = (env: Record<string, string | undefined> = process.env) => env.MUNIM_PROMPT_CACHE !== 'off';

export async function runClaude(history: Turn[], ctx: ToolCtx, client: LlmClient | null = getClient()): Promise<AgentReply> {
  if (!client) throw new Error('No ANTHROPIC_API_KEY');
  const t0 = Date.now();
  const system = systemPrompt({ asOf: asOfDate(ctx.ds), today: actionToday(ctx.ds), lang: ctx.lang, dataLabel: ctx.ds.label, sources: ctx.ds.log.filter((l) => l.file !== '(all documents)').map((l) => `${l.file} (${l.kind})`), testMode: ctx.adviceMode === 'demo' || ctx.adviceMode === 'internal', disclaimer: DISCLAIMER[ctx.adviceMode][ctx.lang], adviceMode: ctx.adviceMode });
  // The user's own words can carry PII too ("my PAN is…"): scrub them like document text before they reach the model.
  const names = [...holderNames(ctx.ds.docs.map((d) => d.text)), ...(ctx.names ?? [])];
  const messages: Anthropic.MessageParam[] = recent(history).map((t) => ({ role: t.role, content: redact(t.content, { names }) })); // both sides: an answer the rules engine gave can hold a payee's name (review, D-178)
  const trace: TraceStep[] = []; const actions: Action[] = []; const results: unknown[] = [];
  const lastUser = history.filter((t) => t.role === 'user').at(-1)?.content ?? '';
  // the saved-actions note (doneNote) is a record, not Munim's words: a "?" in a saved title must never read as an offer (review, 29 Oct)
  const prevAssistant = (history.slice(0, -1).filter((t) => t.role === 'assistant').at(-1)?.content ?? '').replace(/\s*\(Already saved in this answer: [^\n]*\)\s*$/, '');
  let emptyRetried = false; const llm = newStats(); const model = ctx.model || MODEL; let usedModel = model;
  let repaired = false, fundsRepaired = false; let known: Known | undefined; let guard: AgentReply['guard'] = 'none', guardMs = 0; let judgeLlm: AgentReply['judgeLlm'];
  const funds = namesFunds(ctx.adviceMode) ? [] : fundLabels(ctx.ds.portfolio?.holdings ?? [], ctx.lang);
  // Voice speed (D-095): the likely tool's result goes in as if the model had asked for it, through the same sanitize and number
  // check as any tool call, so most answers take one model call instead of two. Off unless the server turns it on.
  const pre = ctx.prefetch && history.at(-1)?.role === 'user' ? prefetchTool(lastUser) : null;
  if (pre && TOOLS.some((t) => t.name === pre)) {
    const s = Date.now(); let out: Awaited<ReturnType<typeof runTool>>;
    try { ctx.onTool?.(pre); } catch { /* the voice's status line is never worth a failed turn */ }
    try { out = await runTool(pre, {}, ctx); } catch (e) { out = { result: { error: (e as Error).message } }; }
    trace.push({ tool: pre, input: {}, result: out.result, ms: Date.now() - s });
    const shown = ctx.sanitize ? ctx.sanitize(out.result) : out.result; results.push(shown);
    const id = `prefetch_${pre}`;
    messages.push({ role: 'assistant', content: [{ type: 'tool_use', id, name: pre, input: {} }] });
    messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: JSON.stringify(shown), is_error: 'error' in shown }] });
  }
  // Voice (D-100): each finished sentence is handed to the voice as soon as it is written, if it passes the same checks the
  // whole answer gets: every figure from a tool result, no instruction to act on a holding, no product the user doesn't
  // hold, and nothing the AI check would need to see (an investment sentence while that check is on). The first sentence
  // that fails stops it for the rest of this answer; the finished answer still goes through every check below, and the
  // voice then says only what it hasn't said. Never in advice mode, where the server may tighten the answer afterwards.
  const spent = spentOffers(history); // offers already made in this chat: neither shown nor spoken again (D-178)
  const speaker = ctx.onSentence && !namesFunds(ctx.adviceMode) ? sentenceSpeaker(ctx, results, funds, knownProducts(ctx.ds.portfolio?.holdings ?? [], ctx.ds.policies ?? [], [], history.filter((t) => t.role === 'user').map((t) => t.content)), ctx.onSentence, (x) => isRepeatOffer(x, spent)) : null;
  for (let step = 0; step < 7; step++) {
    const tc = Date.now();
    const body = cacheOn() ? { model, max_tokens: REPLY_TOKENS, system: cachedSystem(system), tools: TOOLS, messages: withCacheMark(messages) } : { model, max_tokens: REPLY_TOKENS, system, tools: TOOLS, messages };
    const res = speaker && !speaker.stopped ? await createStreaming(client, body, (d) => speaker.push(d)) : await client.messages.create(body);
    if (speaker && !speaker.stopped) { if (res.stop_reason === 'tool_use' || res.stop_reason === 'max_tokens') speaker.reset(); else speaker.end(); } // a cut-off sentence is never spoken
    addUsage(llm, Date.now() - tc, res.usage); if (res.stop_reason === 'max_tokens') llm.cut = (llm.cut ?? 0) + 1; if (res.model) usedModel = res.model; // the model that actually answered (the relay may use the voice model)
    const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (res.stop_reason !== 'tool_use' || !uses.length) {
      const cut = res.stop_reason === 'max_tokens', text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join(' ').trim();
      const part = cut ? finished(text) : text, line = DISCLAIMER[ctx.adviceMode][ctx.lang];
      const answer = cut && part && emptyRetried && ctx.adviceMode !== 'private' && !part.includes(line) ? `${part} ${line}` : part; // the disclaimer may come last, so it is the first thing a cut takes
      // An empty reply (the model ended after its tools) or one cut off at the token limit: ask once for the whole answer. Cut off
      // again: show only its finished sentences (D-178). Nothing at all: the rules engine answers (live eval 28 Oct, sa-elss).
      if (!answer || (cut && !emptyRetried)) {
        speaker?.stop();
        if (emptyRetried) throw new Error('empty answer');
        emptyRetried = true;
        messages.push({ role: 'assistant', content: [{ type: 'text', text: '…' }] }); // a cut-off tool call can't be replayed: keep the turn order only
        messages.push({ role: 'user', content: `[system check] Your reply ${text ? 'was cut off before it ended' : 'had no answer'}. Answer the user's last question now in 2 to 4 short sentences, using the tool results you already have.` });
        continue;
      }
      const check = checkNumbers(answer, results);
      // One repair round: if a spoken figure is not in any tool result, ask the model to fix it before anyone hears it.
      if (!check.ok && !repaired) {
        repaired = true; speaker?.stop();
        messages.push({ role: 'assistant', content: res.content });
        messages.push({ role: 'user', content: `[system check] These figures are not in any tool result: ${check.unverified.join(', ')}. Call a tool if you need the number, or rewrite the answer without it. Reply with the corrected spoken answer only.` });
        continue;
      }
      // The advice check (D-051, D-066, D-069), then one repair round, then the hard guard, so none of these is ever shown or
      // spoken: outside advice mode, a call to sell, switch, exit, stop or top up a holding; in any mode, a fund or insurer the
      // user doesn't hold (advice mode: that the owner hasn't picked). The AI check decides when it can run; the word patterns
      // decide when it can't (no key, AI off, a timeout).
      if (!known) known = knownProducts(ctx.ds.portfolio?.holdings ?? [], ctx.ds.policies ?? [], namesFunds(ctx.adviceMode) && ctx.picks ? pickNames(await ctx.picks().catch(() => NO_PICKS)) : [], history.filter((t) => t.role === 'user').map((t) => t.content));
      const said = known.said; // product names the user mentioned, not their raw words (review 6: their words can carry orders to the check)
      const g = await checkAdvice(answer, ctx, funds, known, said);
      guard = g.by === 'none' ? 'rules' : g.by; guardMs += g.ms; if (g.judge) judgeLlm = { model: g.judge.model, input: (judgeLlm?.input ?? 0) + g.judge.input, output: (judgeLlm?.output ?? 0) + g.judge.output }; // the word patterns always run, so 'none' only means nothing touched investments
      if (g.flagged.length && !fundsRepaired) {
        fundsRepaired = true; speaker?.stop();
        messages.push({ role: 'assistant', content: res.content });
        const why = g.flagged.map((f) => `"${f.s}" (${f.why === 'trade' ? `tells the user to act on something they hold: Munim has no investment adviser licence, so give the facts and trade-offs only${f.name ? `, or call it "${funds[0]?.label ?? 'your small cap fund'}"` : ''}` : namesFunds(ctx.adviceMode) ? 'names a product that is not in advice_picks: name only products from advice_picks, or give the category and say no pick is set up yet' : 'names a product the user does not hold as a choice: name the category instead'})`).join('; ');
        messages.push({ role: 'user', content: `[system check] These sentences break Munim's advice rules: ${why}. Rewrite them. Reply with the corrected spoken answer only.` });
        continue;
      }
      const cleaned = dropRepeatOffers(g.flagged.length ? removeFlagged(answer, g.flagged, ctx.adviceMode, ctx.lang, funds) : answer, history, ctx.lang);
      // advice mode (D-066): its not-registered line goes on every answer in code, not left to the model (live eval, 15 Nov: pv-hi dropped it on v5 and v6)
      const priv = DISCLAIMER.private;
      const final = ctx.adviceMode === 'private' && !cleaned.includes(priv[ctx.lang]) && !cleaned.includes(priv.en) ? `${cleaned} ${priv[ctx.lang]}` : withLicenceLine(cleaned, history.filter((t) => t.role === 'user').map((t) => t.content), ctx.adviceMode, ctx.lang);
      return { answer: final, lang: ctx.lang, trace, actions, check: final === answer ? check : checkNumbers(final, results), engine: 'claude', model: usedModel, ms: Date.now() - t0, llm, judgeLlm, repaired: repaired || fundsRepaired, guard, guardMs, adviceFired: fundsRepaired || g.flagged.length > 0 };
    }
    messages.push({ role: 'assistant', content: res.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const u of uses) {
      const s = Date.now();
      let out: Awaited<ReturnType<typeof runTool>>;
      // Actions (a reminder, an email draft, a goal, a prepayment plan) only when the user's own last message asks for one or
      // says yes to an offer: an order that slipped in through data can't create one (prompt-injection review, 29 Oct).
      if (ACTION_TOOLS.has(u.name) && !allowedActions(lastUser, prevAssistant).includes(u.name)) out = { result: { error: 'Actions run only when the user asks for one or says yes to your offer. Offer it in one sentence instead.' } };
      else try { if (TOOLS.some((t) => t.name === u.name)) try { ctx.onTool?.(u.name); } catch { /* as above */ } {
        let input = (u.input ?? {}) as Record<string, unknown>;
        if (ACTION_TOOLS.has(u.name)) { // its words are shown on a card and kept: checked like an answer (D-122)
          if (!known) known = knownProducts(ctx.ds.portfolio?.holdings ?? [], ctx.ds.policies ?? [], namesFunds(ctx.adviceMode) && ctx.picks ? pickNames(await ctx.picks().catch(() => NO_PICKS)) : [], history.filter((t) => t.role === 'user').map((t) => t.content));
          input = cleanActionInput(u.name, input, { mode: ctx.adviceMode, lang: ctx.lang, held: heldNames(fundLabels(ctx.ds.portfolio?.holdings ?? [], ctx.lang)), known, everyday: subscriptionNames(ctx.ds), facts: [...results, history.filter((t) => t.role === 'user').map((t) => t.content)] });
        }
        out = await runTool(u.name, input, ctx); } }
      catch (e) { out = { result: { error: (e as Error).message } }; }
      trace.push({ tool: u.name, input: (u.input ?? {}) as Record<string, unknown>, result: out.result, ms: Date.now() - s });
      const shown = ctx.sanitize ? ctx.sanitize(out.result) : out.result; // what the AI sees is what the number check trusts
      results.push(shown); if (out.action && !actions.some((x) => x.id === out.action!.id)) actions.push(out.action); // one saved earlier is shown again, not saved again (D-122)
      toolResults.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(shown), is_error: 'error' in shown });
    }
    messages.push({ role: 'user', content: toolResults });
  }
  const answer = ctx.lang === 'hi' ? 'माफ़ कीजिए, मैं इसका जवाब पूरा नहीं कर पाया। क्या आप सवाल थोड़ा छोटा करके पूछेंगे?' : "Sorry, I couldn't finish that one. Could you ask it a bit more simply?";
  return { answer, lang: ctx.lang, trace, actions, check: checkNumbers(answer, results), engine: 'claude', model: usedModel, ms: Date.now() - t0, llm, judgeLlm, guard, guardMs };
}

/** What the guard objects to in an answer (D-051, D-066). */
export function violations(answer: string, mode: AdviceMode, funds: ReturnType<typeof fundLabels>, known: Known) {
  const guarded = !namesFunds(mode);
  return { named: guarded ? namedFunds(answer, funds) : [], exits: guarded && tellsToExit(answer, heldNames(funds)), strangers: strangerProducts(answer, known) };
}
/** The hard guard, after the repair round: also used on the phone when the relay answered in a stricter mode than the
 *  phone asked for (D-066 review, #5). Outside advice mode, trade sentences lose their fund names and exit instructions are
 *  removed; in every mode, a sentence naming a product the user doesn't hold (and, in advice mode, that isn't a pick) goes. */
export function guardAnswer(answer: string, mode: AdviceMode, funds: ReturnType<typeof fundLabels>, known: Known, lang: 'hi' | 'en') {
  const v = violations(answer, mode, funds, known);
  let a = answer;
  if (v.strangers.length) {
    for (const st of sentences(a).filter((x) => strangerProducts(x, known).length)) a = a.replace(st, '');
    a = a.replace(/[ \t]{2,}/g, ' ').trim();
    const line = namesFunds(mode) ? NO_PICK[lang] : NO_PRODUCT[lang];
    a = a ? `${a} ${line}` : line;
  }
  if (!namesFunds(mode) && (v.named.length || v.exits)) a = enforceNoTrade(a, funds, lang);
  return a;
}

type Flag = { i: number; s: string; why: 'trade' | 'product'; name?: boolean };
/** Which sentences break the advice rules (D-051, D-066, D-069). The word patterns and the product check ALWAYS run; the AI
 *  check, when it is on and can run, may only ADD sentences (review 6: a missed sell call without a licence is a regulatory
 *  event, a false alarm is a stiffer sentence, and the AI check hasn't been measured yet). Positions, not text, so a
 *  repeated sentence loses the right copy. */
export async function checkAdvice(answer: string, ctx: Pick<ToolCtx, 'adviceMode' | 'lang' | 'judge'>, funds: ReturnType<typeof fundLabels>, known: Known, said: string[]): Promise<{ flagged: Flag[]; by: 'ai' | 'rules' | 'rules_fallback' | 'none'; ms: number; judge?: { model: string; input: number; output: number } }> {
  const t0 = Date.now();
  const list = judgeSentences(answer);
  const held = heldNames(funds), guarded = !namesFunds(ctx.adviceMode);
  const flagged: Flag[] = [];
  if (guarded) for (const i of exitIndices(answer, held)) flagged.push({ i, s: list[i], why: 'trade', name: namedFunds(list[i], funds).length > 0 });
  list.forEach((s, i) => { if (!flagged.some((f) => f.i === i) && strangerProducts(s, known).length) flagged.push({ i, s, why: 'product' }); });
  const heldMentioned = held.some((n) => answer.toLowerCase().includes(n.toLowerCase()));
  if (!ctx.judge || !(TOUCHES_INVESTMENTS.test(answer) || flagged.length || heldMentioned)) return { flagged, by: flagged.length ? 'rules' : 'none', ms: Date.now() - t0 };
  const input: JudgeInput = { sentences: list, held: [...new Set([...known.names, ...held])].slice(0, 40), picks: [], said: said.slice(0, 5), lang: ctx.lang, advice: namesFunds(ctx.adviceMode) };
  const v: Verdict | null = await ctx.judge(input).catch(() => null);
  if (!v) return { flagged, by: 'rules_fallback', ms: Date.now() - t0 }; // the AI check was asked and couldn't answer: measurable once it is on
  for (const r of v.remove) if (!flagged.some((f) => f.i === r.i)) flagged.push({ i: r.i, s: list[r.i], why: r.why });
  return { flagged, by: 'ai', ms: Date.now() - t0, judge: { model: v.model, input: v.input ?? 0, output: v.output ?? 0 } };
}
/** Remove the flagged sentences (by position) and say once why something is missing (no-licence line, or no pick set up). */
export function removeFlagged(answer: string, flagged: Flag[], mode: AdviceMode, lang: 'hi' | 'en', funds: ReturnType<typeof fundLabels>) {
  // cut each flagged sentence out of the ORIGINAL text by its position, so line breaks and lists elsewhere stay (review 7)
  const drop = new Set(flagged.map((f) => f.i));
  let out = '', at = 0;
  judgeSentences(answer).forEach((sent, i) => {
    const k = answer.indexOf(sent, at); if (k < 0) return;
    out += answer.slice(at, k); if (!drop.has(i)) out += sent; at = k + sent.length;
  });
  out += answer.slice(at);
  const a = scrubFunds(out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/^\s*\d+\.\s*$/gm, '').trim(), namesFunds(mode) ? [] : funds);
  const lines = [...new Set(flagged.map((f) => (f.why === 'trade' ? NO_TRADE[lang] : namesFunds(mode) ? NO_PICK[lang] : NO_PRODUCT[lang])))];
  return [a, ...lines].filter(Boolean).join(' ');
}

/** Cuts streamed text into sentences and passes each one on only if it would pass the whole-answer checks (D-100). */
export function sentenceSpeaker(ctx: Pick<ToolCtx, 'adviceMode' | 'judge'>, results: unknown[], funds: ReturnType<typeof fundLabels>, known: Known, say: (s: string) => void, skip: (s: string) => boolean = () => false) {
  let buf = '';
  const held = heldNames(funds), guarded = !namesFunds(ctx.adviceMode);
  const sp = {
    stopped: false,
    stop() { sp.stopped = true; buf = ''; },
    /** a tool call followed the text: what was said stands, the partial sentence is dropped */
    reset() { buf = ''; },
    push(d: string) { if (sp.stopped) return; buf += d; drain(false); },
    end() { if (!sp.stopped) drain(true); buf = ''; },
  };
  // Any sentence about selling, stopping, redeeming, switching or exiting, in English, Hindi or Hinglish, waits for the finished-
  // answer checks (the AI check catches phrasings the word patterns miss, e.g. "उसे बेच दीजिए" after naming the fund).
  const TRADE_HINT = /\b(?:sell|sold|redeem|exit|switch|stop|pause|withdraw|surrender|book|cash out|keep|hold\w*|stay invested|continue|ride|rakh\w*|bane rah\w*|bech\w*|nikal\w*|band kar\w*|rok\w*)\b|बेच|निकाल|बने\s*रह|रखे\s*रह|टिके\s*रह|जारी\s*रख|होल्ड|निकल\s*(?:जा|ल|आ)|निकलिए|बंद|रोक|स्विच|सरेंडर|रिडीम|छोड़/i;
  let spoken = ''; // what has been said so far: the trade check reads a sentence with what came before ("…small cap fund? Sell it.")
  const ok = (x: string) => {
    if (!checkNumbers(x, results).ok || strangerProducts(x, known).length || TRADE_HINT.test(x)) return false;
    if (guarded) { const all = `${spoken} ${x}`.trim(), before = spoken ? sentences(spoken).length : 0; if (exitIndices(all, held).some((i) => i >= before)) return false; }
    // with the AI check on, anything it would read (an investment word, or a fund the user holds) waits for it
    // ("निकले", money that went out, isn't an investment word: the exit verbs are TRADE_HINT's job, so they're left out here)
    if (ctx.judge && (TOUCHES_INVESTMENTS.test(x.replace(/निकल\S*|छोड़\S*/g, ' ')) || held.some((n) => n && x.toLowerCase().includes(n.toLowerCase())))) return false;
    return true;
  };
  const emit = (x: string) => { const t = x.trim(); if (!t || skip(t)) return; if (!ok(t)) { sp.stop(); return; } spoken = `${spoken} ${t}`.trim(); say(t); };
  function drain(final: boolean) {
    // a sentence ends at . ? ! । followed by space or a line break, or at a line break; "₹1.5" and "Rs." stay whole
    const re = /([^\n]*?(?:[.?!।](?=\s)|\n))/g;
    let m: RegExpExecArray | null, used = 0;
    while (!sp.stopped && (m = re.exec(buf))) {
      const piece = m[1]; if (/(?:^|\s)(?:rs|e\.g|i\.e|vs|no|mr|dr)\.$/i.test(piece.trim())) continue;
      emit(buf.slice(used, m.index + piece.length)); used = m.index + piece.length;
    }
    buf = buf.slice(used);
    if (final && !sp.stopped) { emit(buf); buf = ''; }
  }
  return sp;
}
