'use client';
import { useEffect, useState } from 'react';
import Spends from '@/screens/Spends';
import { Screen } from '@/ui/Screen';
import { withMyStatementsSpends } from '@/lib/local/patch';
import { trySample } from '@/ui/trySample';
import { track } from '@/lib/analytics';
import { FEATURE, loadIntents, notifiedSheets, recordIntent, type IntentLog } from '@/lib/local/intents';
import { monthParam, setMonthParam } from '@/lib/monthParam';

export default function Page() {
  // "Save" on Spends is a coming-soon door (D-063): the tap is kept on this phone and counted by feature name only
  const [intents, setIntents] = useState<IntentLog>({});
  useEffect(() => { void loadIntents().then(setIntents); }, []);
  const onIntent = (sheet: string, kind: 'opened' | 'notify') => {
    const feature = FEATURE[sheet]; if (!feature) return;
    track(kind === 'opened' ? 'fake_door_shown' : 'fake_door_notify_tapped', kind === 'opened' ? { feature, first: !intents[sheet] } : { feature });
    void recordIntent(sheet, kind).then(setIntents);
  };
  return <Screen C={Spends} view="spends" patch={withMyStatementsSpends} late={() => ({ month: monthParam() })} props={{ onMonth: setMonthParam, onTrySample: trySample, onIntent, intents: notifiedSheets(intents) }} />;
}
