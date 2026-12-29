// What each fund holds, for fund overlap on your own CAS (D-184). The same public list for everyone: the request carries
// nothing about the user, and the phone finds its own funds in it. Cached for six hours; "no list" only for a minute.
import { NextResponse } from 'next/server';
import type { FundBook } from '@core/portfolio/fundBook';
import { fromFundListJob } from '@/lib/server/fundListToken';
import { bookProblem, readFundBook, saveFundBook } from '@/lib/server/holdings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const book = await readFundBook();
  return NextResponse.json({ book }, { headers: { 'Cache-Control': book ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'public, s-maxage=60' } });
}

/** The monthly job hands in a new list (D-185). A list that fails a check leaves the old one in place. */
export async function POST(req: Request) {
  if (!(await fromFundListJob(req.headers.get('authorization')))) return NextResponse.json({ error: 'not allowed' }, { status: 401 });
  const book = (await req.json().catch(() => null)) as FundBook | null, why = bookProblem(book, await readFundBook());
  if (why) return NextResponse.json({ error: why }, { status: 422 });
  return (await saveFundBook(book!)) ? NextResponse.json({ funds: book!.funds.length }) : NextResponse.json({ error: 'the store refused it' }, { status: 502 });
}
