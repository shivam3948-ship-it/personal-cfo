'use client';
import Transactions from '@/screens/Transactions';
import { Screen } from '@/ui/Screen';
import { withMyStatementsTx } from '@/lib/local/patch';
import { monthParam } from '@/lib/monthParam';

export default function Page() { return <Screen C={Transactions} view="transactions" patch={withMyStatementsTx} late={() => ({ month: monthParam() })} />; }
