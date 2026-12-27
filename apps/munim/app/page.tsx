'use client';
// Today. First visit on this phone (no profile yet) goes to onboarding (D-049).
import { useEffect, useLayoutEffect, useState } from 'react';
import Today from '@/screens/Today';
import { go } from '@/ui/nav';
import { Loading, Screen } from '@/ui/Screen';
import { withMyToday } from '@/lib/local/patch';
import { getProfile } from '@/lib/local/profile';
import { saveSubAnswer, type SubAnswer } from '@/lib/local/subAnswers';
import { track } from '@/lib/analytics';
import { addToCalendar, useCalendarWay } from '@/ui/ActionCards';
import { loadGoals } from '@/lib/local/goals';
import { trySample } from '@/ui/trySample';
import { FEATURE, loadIntents, notifiedSheets, recordIntent, type IntentLog } from '@/lib/local/intents';

// "Still using it?" (D-052): the answer stays on this phone; the event carries the answer only, never the merchant
const onSubAnswer = (merchant: string, answer: SubAnswer) => { void saveSubAnswer(merchant, answer); track('sub_answered', { answer }); };

export default function Page() {
  const calendar = useCalendarWay();
  const [ok, setOk] = useState(false);
  const [intents, setIntents] = useState<IntentLog>({});
  useLayoutEffect(() => { if (getProfile()) setOk(true); else location.replace('/welcome'); }, []);
  useEffect(() => { void loadIntents().then(setIntents); }, []);
  // "coming soon" doors (D-063): kept on this phone, counted as usage events by feature only
  const onIntent = (sheet: string, kind: 'opened' | 'notify') => {
    const feature = FEATURE[sheet]; if (!feature) return;
    track(kind === 'opened' ? 'fake_door_shown' : 'fake_door_notify_tapped', kind === 'opened' ? { feature, first: !intents[sheet] } : { feature });
    void recordIntent(sheet, kind).then(setIntents);
  };
  // Goals (D-141): the saved list on Invest, or, with none saved, the sheet that says how to set one
  const onGoals = (none: () => void) => void loadGoals(getProfile()?.start === 'mine').then((g) => (g.list.length ? go('/invest#goals') : none())).catch(none);
  const onCheckinDone = () => track('checkin_done', { data: getProfile()?.start === 'mine' ? 'mine' : 'sample' }); // all of today's cards answered (D-125)
  return ok ? <Screen C={Today} view="today" patch={withMyToday} props={{ onTrySample: trySample, onSubAnswer, onIntent, onGoals, onCheckinDone, onCalendar: addToCalendar, calendar, intents: notifiedSheets(intents) }} /> : <Loading />; // the outline is in the page itself, so it shows before the app has loaded
}
