// Is Munim really working? (D-123) Two callers, everyone else gets 404:
//   · an outside monitor holding MUNIM_HEALTH_KEY (header x-health-key only: an address ends up in access logs).
//     ?check=claude|voice|store runs one, so each monitor's alert names what broke. 200 = up, 503 = down.
//   · the owner's browser (lib/ownerUnlock.ts), for the strip on /owner. Always 200, so the page can show what is down.
// The key only ever reveals up or down, so it is separate from the owner and advice keys, and refused if it equals one.
import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { CHECKS, runCheck, type CheckName } from '@/lib/health';
import { isOwner } from '@/lib/ownerUnlock';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'Cache-Control': 'no-store' } });
const digest = (s: string) => createHash('sha256').update(s).digest();
function monitor(req: Request, url: URL): boolean {
  const want = process.env.MUNIM_HEALTH_KEY, got = req.headers.get('x-health-key');
  if (!want || want.length < 16 || want === process.env.MUNIM_OWNER_KEY || want === process.env.MUNIM_ADVICE_KEY || !got) return false;
  return timingSafeEqual(digest(got), digest(want));
}

export async function GET(req: Request) {
  const url = new URL(req.url), byMonitor = monitor(req, url);
  if (!byMonitor && !isOwner(req)) return json({ error: 'not found' }, 404);
  const one = url.searchParams.get('check');
  if (one !== null && !(CHECKS as readonly string[]).includes(one)) return json({ error: 'unknown check' }, 400);
  const checks = await Promise.all((one ? [one as CheckName] : CHECKS).map((c) => runCheck(c)));
  const ok = checks.every((c) => c.state !== 'down');
  return json({ ok, checks }, ok || !byMonitor ? 200 : 503);
}
