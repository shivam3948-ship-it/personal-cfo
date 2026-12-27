// Runs simulated saver chats and writes them up (D-177): faults to read, most common first, not a pass rate.
import type { Dataset } from '@core/types';
import type { LlmClient } from '@core/llm';
import { rupees } from '@/lib/cost';
import { playChat, type AskFn, type Chat } from './chat';
import { CRITERIA, judgeChat, type Judged } from './judge';
import type { Pair } from './people';

export interface Result extends Chat { judged: Judged | null }
export interface Run { when: string; results: Result[]; /** pairs not started because the spending limit was reached */ skipped: string[] }

export const chatUinr = (r: Result) => (r.cost.ask.uinr ?? 0) + (r.cost.saver.uinr ?? 0) + (r.judged?.cost.uinr ?? 0);
export const unpriced = (r: Result) => [r.cost.ask, r.cost.saver, ...(r.judged ? [r.judged.cost] : [])].filter((c) => c.uinr === null).map((c) => c.model);
/** Not Munim's doing: the simulated saver failed or stopped acting like one. */
export const thrownOut = (r: Result) => r.invalid ?? (r.judged && !r.judged.inRole.ok ? `message ${r.judged.inRole.message}: ${r.judged.inRole.reason}` : null);

/** maxUinr: no new chat starts once this much has been spent (chats already running finish). */
export async function runSavers(ds: Dataset, pairs: Pair[], client: LlmClient, opts: { maxUinr: number; atOnce?: number; ask?: AskFn; onChat?: (r: Result) => void }): Promise<Run> {
  const results: Result[] = [], skipped: string[] = [], queue = [...pairs]; let spent = 0;
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      if (spent >= opts.maxUinr) { skipped.push(p.id); continue; }
      const chat = await playChat(ds, p, client, opts.ask);
      const judged = await judgeChat(p, chat, client).catch(() => null);
      const r: Result = { ...chat, judged }; spent += chatUinr(r); results.push(r); opts.onChat?.(r);
    }
  };
  await Promise.all(Array.from({ length: opts.atOnce ?? 3 }, worker));
  const order = new Map(pairs.map((p, i) => [p.id, i])); results.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { when: new Date().toISOString().slice(0, 10), results, skipped };
}

/** Each kind of fault with the chats it turned up in, most chats first. */
export function commonFaults(run: Run): { fault: string; chats: string[] }[] {
  const by = new Map<string, Set<string>>(); const hit = (f: string, id: string) => by.set(f, (by.get(f) ?? new Set()).add(id));
  for (const r of run.results) {
    if (thrownOut(r)) continue;
    for (const f of r.faults) hit(`code: ${f.check}`, r.id);
    if (r.judged) for (const c of CRITERIA) if (r.judged.scores[c].verdict === 'fail') hit(`judge: ${c}`, r.id);
  }
  return [...by].map(([fault, ids]) => ({ fault, chats: [...ids] })).sort((a, b) => b.chats.length - a.chats.length);
}

export function toMarkdown(run: Run, left: number): string {
  const scored = run.results.filter((r) => !thrownOut(r)), out = run.results.filter(thrownOut);
  const costs = run.results.map(chatUinr), total = costs.reduce((a, b) => a + b, 0), missing = [...new Set(run.results.flatMap(unpriced))];
  const cell = (s: string) => s.replace(/\s+/g, ' ').replace(/\|/g, '/');
  const L = [`# Simulated savers · ${run.when}`, '', `${scored.length} chats scored, ${out.length} left out, ${run.skipped.length} not started (spending limit). Sample family only. The judge has not been checked against a person's labels.`, '',
    '## Most common faults', '', '| Fault | Chats | Which |', '|---|---|---|', ...commonFaults(run).map((f) => `| ${f.fault} | ${f.chats.length} | ${f.chats.join(', ')} |`), '',
    '## Cost', '', `Measured: ${rupees(total)} for ${run.results.length} chats at list prices, before tax${missing.length ? ` (no price for ${missing.join(', ')}, so this is too low)` : ''}.`];
  if (costs.length && left > 0) L.push(`${left} more chats at the average: ${rupees((total / costs.length) * left)}; if all cost what the cheapest or dearest did: ${rupees(Math.min(...costs) * left)} to ${rupees(Math.max(...costs) * left)}.`);
  L.push('', '| Chat | Ask | Saver | Judge | Total |', '|---|---|---|---|---|', ...run.results.map((r) => `| ${r.id} | ${rupees(r.cost.ask.uinr ?? 0)} | ${rupees(r.cost.saver.uinr ?? 0)} | ${rupees(r.judged?.cost.uinr ?? 0)} | ${rupees(chatUinr(r))} |`));
  if (out.length) L.push('', '## Left out', '', ...out.map((r) => `- ${r.id}: ${cell(thrownOut(r)!)}`));
  for (const r of run.results) {
    L.push('', `## ${r.id}`, '', ...r.exchanges.flatMap((e, i) => [`**Saver ${i + 1}** (${e.move}): ${cell(e.saver)}`, '', `**Munim ${i + 1}**${e.tools.length ? ` (${e.tools.join(', ')})` : ''}: ${cell(e.munim)}`, '']));
    L.push(...(r.faults.length ? r.faults.map((f) => `- Code, reply ${f.reply}, ${f.check}: ${cell(f.why)}`) : ['- Code: no faults']));
    for (const [i, e] of r.exchanges.entries()) if (e.echoed.length) L.push(`- Note, reply ${i + 1}: repeats the saver's own figure (${e.echoed.join(', ')})`);
    if (!r.judged) L.push('- Judge: did not run'); else for (const c of CRITERIA) { const s = r.judged.scores[c]; L.push(`- Judge, ${c}: ${s.verdict}${s.verdict === 'pass' || s.verdict === 'na' ? '' : `, reply ${s.reply}, "${cell(s.quote)}"`}. ${cell(s.reason)}`); }
  }
  return L.join('\n') + '\n';
}
