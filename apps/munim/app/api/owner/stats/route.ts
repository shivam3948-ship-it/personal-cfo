// The owner's dashboard numbers (D-126). Owner's browsers only; anyone else gets the same 404 as a page that isn't there.
// Totals only: the event rows and their install ids are read and counted here and never sent on.
import { NextResponse } from 'next/server';
import { isOwner } from '@/lib/ownerUnlock';
import { readEvents, storeConfigured } from '@/lib/eventStore';
import { ownerStats } from '@/lib/ownerStats';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: Request) {
  if (!isOwner(req)) return json({ error: 'not found' }, 404);
  if (!storeConfigured()) return json({ error: 'No event store is set up, so there is nothing to count.' }, 503);
  const got = await readEvents();
  if (!got) return json({ error: 'The event store could not be read.' }, 503);
  const now = Date.now();
  return json({ at: new Date(now).toISOString(), capped: got.capped, week: ownerStats(got.rows, 7, now), month: ownerStats(got.rows, 28, now) });
}
