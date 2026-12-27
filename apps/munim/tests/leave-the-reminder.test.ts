// With the AI unavailable, the rules engine saved a reminder when told "Leave the reminder" (found 27 Dec, D-178).
import { describe, expect, it } from 'vitest';
import { loadDemo } from '@core/demo';
import { withoutDeclined } from '@/lib/agent/offers';
import { respond } from '@/lib/agent';
import { allowedActions } from '@/lib/agent/claude';

const ds = await loadDemo(); let n = 0;
const ask = async (...qs: string[]) => { const sid = `leave-${n++}`, h: { role: 'user' | 'assistant'; content: string }[] = []; let r!: Awaited<ReturnType<typeof respond>>;
  for (const q of qs) { h.push({ role: 'user', content: q }); r = await respond(h, sid, ds, 'auto', true, 'guided'); h.push({ role: 'assistant', content: r.answer }); } return r; };

describe('a reminder turned down is not saved', () => {
  for (const q of ['Leave the reminder.', 'No reminder please', "Don't set a reminder", 'Forget the reminder', 'ok leave the reminder', 'Cancel my reminder', 'Reminder rehne do', 'Reminder ki zaroorat nahi hai', 'Yaad mat dilana', 'रिमाइंडर रहने दो', 'रिमाइंडर मत लगाओ', 'याद मत दिलाना'])
    it(q, async () => { const r = await ask(q); expect(r.actions).toEqual([]); expect(r.trace.map((t) => t.tool)).not.toContain('create_reminder'); expect(r.answer).toMatch(/no reminder|कोई रिमाइंडर नहीं/); });
  it('the question beside it is still answered', async () => { const r = await ask('Leave the reminder. When does my car loan end?'); expect(r.actions).toEqual([]); expect(r.answer).toMatch(/loan|EMI/i); });
  it('right after Munim offered one', async () => { for (const no of ['ok leave the reminder', "ok, don't do it", 'theek hai, rehne do', 'haan chhodo', 'ok stop', 'ok, not interested', 'ok I will do it myself', 'ok cancel it', 'haan rehne do', 'हाँ, रहने दो', 'yes leave it', 'ok skip it', 'okay never mind', 'ok drop it', 'haan baad mein', 'ok not today', 'ok not required', 'ok nothing', 'ok band karo']) { const r = await ask('What payments are coming up?', no); expect(r.actions, no).toEqual([]); } });
});
it('an amount beside it stays whole', () => {
  expect(withoutDeclined('Leave the reminder, make a goal of ₹50,000 by 15 October 2029')).toEqual({ rest: 'make a goal of ₹50,000 by 15 October 2029', declined: true });
  expect(withoutDeclined('Save ₹50,000  for a trip').rest).toBe('Save ₹50,000  for a trip');
});
describe('a reminder asked for is still saved', () => {
  for (const q of ['Remind me to pay my card bill', "Don't forget to remind me about my card bill", "Don't let me miss it, set a reminder for my card bill", 'No, remind me about the card bill', 'कार्ड बिल का रिमाइंडर लगा दो', 'Card bill yaad dila dena'])
    it(q, async () => { expect((await ask(q)).actions.map((a) => a.kind)).toEqual(['reminder']); });
  it('a yes to the offer, "haan kyun nahi" included', async () => { for (const y of ['yes', 'haan kyun nahi']) expect((await ask('What payments are coming up?', y)).actions, y).toHaveLength(1); });
});
it('with the AI too, and "cancel it" still says yes to a cancellation email', () => {
  const offer = 'Your card bill is due on 5 November. Shall I set a reminder?';
  for (const no of ['haan rehne do', 'हाँ, रहने दो', 'हाँ छोड़ो', 'yes leave it', 'ok skip it', 'ok cancel it', 'ok stop', 'ok I will do it myself']) expect(allowedActions(no, offer), no).toEqual([]);
  for (const yes of ['yes', 'haan laga do', 'ok']) expect(allowedActions(yes, offer), yes).not.toEqual([]);
  for (const no of ["ok don't bother", 'haan, zarurat nahi', 'हाँ, बाद में']) expect(allowedActions(no, offer), no).toEqual([]);
  for (const no of ['ok stop', 'yes stop']) expect(allowedActions(no, 'You pay for cult.fit. Want me to draft an email to cancel it?'), no).toEqual([]);
  expect(allowedActions('ok cancel it', 'Want me to draft an email for your claim?')).toEqual([]);
  expect(allowedActions('ok, cancel it', 'You pay for cult.fit. Want me to draft an email to cancel it?')).not.toEqual([]);
});
