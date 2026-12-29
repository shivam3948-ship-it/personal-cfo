// What each fund holds, for fund overlap on your own CAS (D-184). The same public list for everyone: the request carries
// nothing about the user, and the phone finds its own funds in it. Cached for six hours; "no list" only for a minute.
import { NextResponse } from 'next/server';
import { readFundBook } from '@/lib/server/holdings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const book = await readFundBook();
  return NextResponse.json({ book }, { headers: { 'Cache-Control': book ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'public, s-maxage=60' } });
}
