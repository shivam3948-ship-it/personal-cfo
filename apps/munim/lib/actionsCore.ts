// Actions the agent can take, the pure part: shapes, the duplicate key, calendar files and links. Used on the server
// (lib/actions.ts keeps them per chat) and on the phone (lib/local/askLocal.ts keeps them in this browser).
import { goalPlan } from '@core/finance/goal';
export type ActionKind = 'reminder' | 'email' | 'goal' | 'prepayment_plan';
export interface Action {
  id: string; kind: ActionKind; title: string; createdAt: string;
  reminder?: { date: string; time?: string; notes?: string; repeat?: 'weekly' | 'monthly' };
  email?: { to: string; subject: string; body: string };
  goal?: { target: number; byDate: string; monthlyNeeded: number; /** set since D-143: how many instalments, on the 1st of each month, and the day of the first */ instalments?: number; first?: string; avgSurplus: number | null; feasible: boolean | null };
  plan?: { loanId: string; amount: number; date: string; interestSaved: number; monthsSaved: number };
}

/** What makes two actions "the same": a retry, a double "haan" or a repeated tool call must not create a second one. */
export const isGoal = (a: Action) => a.kind === 'goal' && !!a.goal && a.goal.target > 0 && Number.isFinite(a.goal.monthlyNeeded) && /^\d{4}-\d{2}-\d{2}$/.test(a.goal.byDate);
/** A saved goal's amounts (D-143). Goals saved before that rule, whose months were rounded up, are worked out again from the
 *  day they were saved in India, so an old goal never shows the old amount anywhere. */
export function goalTerms(a: Pick<Action, 'createdAt' | 'goal'>) {
  const at = Date.parse(a.createdAt), savedOn = Number.isFinite(at) ? new Date(at + 5.5 * 3600e3).toISOString().slice(0, 10) : a.createdAt.slice(0, 10), g = a.goal!;
  if (g.instalments && g.first) return { savedOn, monthlyNeeded: g.monthlyNeeded, instalments: g.instalments, first: g.first };
  const p = /^\d{4}-\d{2}-\d{2}$/.test(savedOn) && g.byDate > savedOn ? goalPlan(g.target, savedOn, g.byDate) : { monthly: g.monthlyNeeded, instalments: 1, first: savedOn };
  return { savedOn, monthlyNeeded: p.monthly, instalments: p.instalments, first: p.first };
}
export function actionKey(a: Omit<Action, 'id' | 'createdAt'>): string {
  return [a.kind, a.title.trim().toLowerCase(), a.reminder?.date, a.reminder?.time, a.reminder?.repeat, a.email?.to, a.goal?.target, a.goal?.byDate, a.plan?.loanId, a.plan?.amount, a.plan?.date].map((x) => x ?? '').join('|');
}

/** RFC 5545 all-day event (or timed, IST) that alerts at its time, or at 9 am on its day (a day-before alert never fires for a reminder set for tomorrow, D-122). */
export function toIcs(a: Action): string {
  const r: { date: string; time?: string; notes?: string; repeat?: 'weekly' | 'monthly' } | null = a.reminder ?? (a.plan ? { date: a.plan.date, notes: a.title } : null);
  if (!r) throw new Error('Not a reminder');
  const d = r.date.replace(/-/g, '');
  const esc = (s: string) => s.replace(/\r/g, '').replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Munim voice CFO//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${a.id}@munim.local`, `DTSTAMP:${stamp}`,
    ...(r.time ? [`DTSTART;TZID=Asia/Kolkata:${d}T${r.time.replace(':', '')}00`, `DURATION:PT15M`] : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nextDay(r.date).replace(/-/g, '')}`]),
    ...(r.repeat ? [`RRULE:FREQ=${r.repeat === 'weekly' ? 'WEEKLY' : 'MONTHLY'}`] : []),
    `SUMMARY:${esc(a.title)}`, `DESCRIPTION:${esc(r.notes ?? '')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(a.title)}`, r.time ? 'TRIGGER:PT0S' : 'TRIGGER:PT9H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}
export const nextDay = (iso: string) => new Date(Date.parse(iso + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);

export type CalendarDay = 'tomorrow' | 'sunday' | 'first';
/** The next such day after `now`: today never counts, because its 9 am alert may already be behind. */
export function calendarDay(on: CalendarDay, now: string): string {
  let d = nextDay(now);
  while (on === 'sunday' ? new Date(d + 'T00:00:00Z').getUTCDay() !== 0 : on === 'first' && !d.endsWith('-01')) d = nextDay(d);
  return d;
}

/** How "Add to calendar" gets there (D-133). iPhone Safari and computers open a calendar file. Android browsers only download
 *  one, and other iPhone browsers often can't hand it to a calendar, so there the button opens Google Calendar instead. */
export type CalendarWay = 'file' | 'google';
export function calendarWay(ua: string, touchPoints = 0): CalendarWay {
  if (/android/i.test(ua)) return 'google';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1); // an iPad says it is a Mac
  return ios && !(/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\//i.test(ua)) ? 'google' : 'file';
}
/** The link that opens Google Calendar with the event filled in. On Android it asks for the app and falls back to the website;
 *  a page inside another app (a web view) can't open an app that way, so it gets the website link. */
export function gcalOpen(a: Action, ua: string): string | null {
  const url = gcalLink(a);
  if (!url || !/android/i.test(ua) || /; ?wv\)/.test(ua)) return url;
  return `intent://${url.slice('https://'.length)}#Intent;scheme=https;package=com.google.android.calendar;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** Google Calendar "add event" link: the title, date, time and repeat. The notes stay on the phone, since this link goes to Google. */
export function gcalLink(a: Action): string | null {
  const r: { date: string; time?: string; repeat?: 'weekly' | 'monthly' } | null = a.reminder ?? (a.plan ? { date: a.plan.date } : null);
  if (!r) return null;
  const d = r.date.replace(/-/g, '');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: a.title, dates: `${d}T${(r.time ?? '09:00').replace(':', '')}00/${d}T${(r.time ?? '09:00').replace(':', '')}00`, /* always timed: an all-day event may not alert */ ctz: 'Asia/Kolkata', ...(r.repeat ? { recur: `RRULE:FREQ=${r.repeat === 'weekly' ? 'WEEKLY' : 'MONTHLY'}` } : {}) });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** A line added to Munim's own earlier answer when it is sent back as history, so the model knows what it already saved:
 *  without it, a "yes" to a follow-up made it apologise for a reminder it had in fact saved and save a second (29 Oct). */
export function doneNote(actions?: Pick<Action, 'kind' | 'title' | 'reminder' | 'email'>[] | null): string {
  if (!actions?.length) return '';
  const one = (a: Pick<Action, 'kind' | 'title' | 'reminder' | 'email'>) => a.kind === 'reminder' ? `reminder "${a.title}" for ${a.reminder?.date ?? 'the date given'}${a.reminder?.repeat ? `, repeating ${a.reminder.repeat}` : ''}`
    : a.kind === 'email' ? `email draft "${a.title}"` : a.kind === 'goal' ? `savings goal "${a.title}"` : `prepayment plan "${a.title}"`;
  return `(Already saved in this answer: ${actions.map(one).join('; ')}.)`;
}
