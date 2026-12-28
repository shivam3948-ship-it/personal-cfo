'use client';
import Spends from '@/screens/Spends';
import { Screen } from '@/ui/Screen';
import { withMyStatementsSpends } from '@/lib/local/patch';
import { trySample } from '@/ui/trySample';
import { monthParam, setMonthParam } from '@/lib/monthParam';

export default function Page() {
  return <Screen C={Spends} view="spends" patch={withMyStatementsSpends} late={() => ({ month: monthParam() })} props={{ onMonth: setMonthParam, onTrySample: trySample }} />;
}
