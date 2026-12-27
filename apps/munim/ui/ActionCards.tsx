'use client';
// What Ask just made, right under the answer (D-122): a reminder you can add to a calendar, an email draft you can read and
// open, a goal you can see on Invest. Before this, answers pointed at an "Actions" page that never existed.
import { useEffect, useState } from 'react';
import { calendarDay, calendarWay, gcalLink, gcalOpen, toIcs, type Action, type CalendarDay, type CalendarWay } from '@/lib/actionsCore';
import { inr } from '@core/money';

const T = {
  en: { cal: 'Add to calendar', gcal: 'Google Calendar', once: 'Munim can’t alert you itself. Your calendar does, once you save this there.', gcalAdd: 'Add to Google Calendar', other: 'Use another calendar', saved: 'This downloads a calendar file. Open it with your calendar app to add the reminder.',
    gonce: 'Google Calendar opens with this title and date filled in. Save it there: your calendar alerts you, Munim can’t.', gweekly: 'Before you save, check that it repeats every week.', gmonthly: 'Before you save, check that it repeats every month.', past: 'This date has already passed, so there is nothing to add.',
    open: 'Open in email', show: 'Read the draft', hide: 'Hide the draft', to: 'To', noTo: 'add the address yourself', goal: 'See it on Invest', weekly: 'every week', monthly: 'every month', plan: 'Prepayment plan' },
  hi: { cal: 'कैलेंडर में जोड़ें', gcal: 'Google कैलेंडर', once: 'मुनीम खुद याद नहीं दिला सकता। कैलेंडर में सेव करने पर कैलेंडर याद दिलाएगा।', gcalAdd: 'Google कैलेंडर में जोड़ें', other: 'दूसरा कैलेंडर इस्तेमाल करें', saved: 'इससे एक कैलेंडर फ़ाइल डाउनलोड होती है। रिमाइंडर जोड़ने के लिए उसे अपने कैलेंडर ऐप से खोलें।',
    gonce: 'Google कैलेंडर यह नाम और तारीख़ भरकर खुलेगा। वहाँ सेव करें: याद कैलेंडर दिलाएगा, मुनीम नहीं।', gweekly: 'सेव करने से पहले देख लें कि यह हर हफ़्ते दोहराया जाएगा।', gmonthly: 'सेव करने से पहले देख लें कि यह हर महीने दोहराया जाएगा।', past: 'यह तारीख़ निकल चुकी है, इसलिए जोड़ने को कुछ नहीं है।',
    open: 'ईमेल में खोलें', show: 'ड्राफ़्ट पढ़ें', hide: 'ड्राफ़्ट छिपाएँ', to: 'किसे', noTo: 'पता आप खुद डालें', goal: 'निवेश टैब पर देखें', weekly: 'हर हफ़्ते', monthly: 'हर महीने', plan: 'जल्दी चुकाने का प्लान' },
};
const day = (iso: string, hi: boolean) => new Date(iso + 'T00:00:00Z').toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** "₹50,000 by 31 Mar 2027 · ₹16,700 a month from 1 Jan" (D-143): the amount never shows without the day it starts. */
const goalLine = (g: NonNullable<Action['goal']>, hi: boolean) => {
  const from = g.first && okDay(g.first) ? new Date(g.first + 'T00:00:00Z').toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '', x = inr(g.monthlyNeeded);
  if (g.instalments === 1) return hi ? `${inr(g.target)} · ${day(g.byDate, hi)} तक · ${from ? `${from} को ` : ''}एक बार ${x}` : `${inr(g.target)} by ${day(g.byDate, hi)} · ${x} once${from ? `, on ${from}` : ''}`;
  return hi ? `${inr(g.target)} · ${day(g.byDate, hi)} तक · ${from ? `${from} से ` : ''}हर महीने ${x}` : `${inr(g.target)} by ${day(g.byDate, hi)} · ${x} a month${from ? ` from ${from}` : ''}`;
};
const okDay = (x?: string) => !!x && !Number.isNaN(Date.parse(x + 'T00:00:00Z'));
const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };

/** Opens the reminder as a calendar file, made on this phone; nothing is sent anywhere. */
export function openIcs(a: Action) {
  const url = URL.createObjectURL(new Blob([toIcs(a)], { type: 'text/calendar;charset=utf-8' }));
  const l = document.createElement('a'); l.href = url; l.download = 'munim-reminder.ics'; document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
/** Which way this browser gets to a calendar; 'file' until the page knows its browser. */
export function useCalendarWay(): CalendarWay {
  const [way, setWay] = useState<CalendarWay>('file');
  useEffect(() => setWay(calendarWay(navigator.userAgent, navigator.maxTouchPoints)), []);
  return way;
}
/** A screen's "Add to calendar" button (D-122, D-133): tomorrow, the coming Sunday, or every 1st, counted from the real today, never the sample's. */
export function addToCalendar(title: string, on: CalendarDay) {
  const n = new Date(), date = calendarDay(on, today());
  const a: Action = { id: `cal-${n.getTime()}`, kind: 'reminder', title, createdAt: n.toISOString(), reminder: { date, ...(on === 'first' ? { repeat: 'monthly' as const } : {}) } };
  const url = calendarWay(navigator.userAgent, navigator.maxTouchPoints) === 'google' ? gcalOpen(a, navigator.userAgent) : null;
  if (url) window.open(url, url.startsWith('intent:') ? '_self' : '_blank', 'noopener'); else openIcs(a);
}
export const mailto = (e: NonNullable<Action['email']>) => `mailto:${encodeURIComponent(e.to).replace(/%40/g, '@')}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`;

export function ActionCards({ actions, hi }: { actions: Action[]; hi: boolean }) {
  return <>{actions.map((a) => <Card key={a.id} a={a} hi={hi} />)}</>;
}
function Card({ a, hi }: { a: Action; hi: boolean }) {
  const t = T[hi ? 'hi' : 'en'], [open, setOpen] = useState(false), [file, setFile] = useState(false);
  const day0 = a.reminder?.date ?? a.plan?.date, when = okDay(day0) ? day0 : undefined, // one bad date must not take the page down
     repeat = a.reminder?.repeat;
  const past = !!when && !repeat && when < today();
  const way = useCalendarWay(), google = way === 'google';
  const g = when && !past ? (google ? gcalOpen(a, navigator.userAgent) : gcalLink(a)) : null;
  return (
    <div style={{ display: 'grid', gap: 6, background: 'var(--tint)', borderRadius: 16, padding: '12px 14px' }}>
      <b style={{ fontSize: 14.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{a.title}</b>
      {when && <span style={{ fontSize: 13, color: 'var(--ink2)' }}>{day(when, hi)}{a.reminder?.time ? `, ${a.reminder.time}` : ''}{repeat ? ` · ${t[repeat]}` : ''}</span>}
      {a.reminder?.notes && <span style={{ fontSize: 13, color: 'var(--ink2)', overflowWrap: 'anywhere' }}>{a.reminder.notes}</span>}
      {when && past && <span style={{ fontSize: 13, color: 'var(--ink2)' }}>{t.past}</span>}
      {when && !past && <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {google && g
            ? <a href={g} {...(g.startsWith('intent:') ? {} : { target: '_blank' })} rel="noopener noreferrer" style={{ ...btn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>{t.gcalAdd}</a>
            : <><button type="button" onClick={() => openIcs(a)} style={btn}>{t.cal}</button>
              {g && <a href={g} target="_blank" rel="noopener noreferrer" style={link}>{t.gcal}</a>}</>}
        </div>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{google ? t.gonce + (repeat ? ` ${t[repeat === 'weekly' ? 'gweekly' : 'gmonthly']}` : '') : t.once}</span>
        {google && g && <button type="button" onClick={() => { openIcs(a); setFile(true); }} style={small}>{t.other}</button>}
        {file && <span role="status" style={{ fontSize: 13, color: 'var(--ink2)' }}>{t.saved}</span>}</>}
      {a.email && <>
        <span style={{ fontSize: 13, color: 'var(--ink2)', overflowWrap: 'anywhere' }}>{t.to}: {a.email.to || t.noTo}</span>
        {open && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b style={{ fontWeight: 600 }}>{a.email.subject}</b>{'\n\n'}{a.email.body}</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <a href={mailto(a.email)} style={{ ...btn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>{t.open}</a>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={link}>{open ? t.hide : t.show}</button>
        </div></>}
      {a.goal && okDay(a.goal.byDate) && <span style={{ fontSize: 13, color: 'var(--ink2)' }}>{goalLine(a.goal, hi)}</span>}
      {a.goal && <a href="/invest" style={{ ...link, padding: 0, justifySelf: 'start' }}>{t.goal} ›</a>}
    </div>
  );
}
const btn: React.CSSProperties = { minHeight: 44, padding: '0 16px', borderRadius: 999, border: 0, background: 'var(--btn)', color: 'var(--on-btn)', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' };
const link: React.CSSProperties = { minHeight: 44, padding: '0 10px', border: 0, background: 'transparent', color: 'var(--link)', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' };
// the way out for people who don't use Google Calendar: a quiet text link, still a full-size tap
const small: React.CSSProperties = { ...link, padding: 0, justifySelf: 'start', fontSize: 13, fontWeight: 400, textDecoration: 'underline' };
