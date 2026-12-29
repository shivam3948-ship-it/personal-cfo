// Who may replace the public fund list (D-185): only the "Fund list" workflow on this repo's main branch. GitHub signs a
// short-lived token saying which workflow is running, so there is no key to store, copy or leak.
import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';

const ISSUER = 'https://token.actions.githubusercontent.com';
const WANT = {
  iss: ISSUER, aud: 'munim-fund-list', repository: 'shivam3948-ship-it/personal-cfo', ref: 'refs/heads/main',
  workflow_ref: 'shivam3948-ship-it/personal-cfo/.github/workflows/fund-list.yml@refs/heads/main',
};
type Key = JsonWebKey & { kid?: string };

const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as Record<string, unknown>;

export function tokenAllowed(jwt: string, keys: Key[], now = Date.now()): boolean {
  try {
    const [h, p, sig, extra] = jwt.split('.');
    if (!h || !p || !sig || extra !== undefined) return false;
    const head = part(h), claims = part(p), key = keys.find((k) => k.kid === head.kid && k.kty === 'RSA');
    if (head.alg !== 'RS256' || !key) return false;
    if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(sig, 'base64url'))) return false;
    const s = now / 1000;
    if (typeof claims.exp !== 'number' || claims.exp < s || (typeof claims.nbf === 'number' && claims.nbf > s + 60)) return false;
    return Object.entries(WANT).every(([k, v]) => claims[k] === v) && (claims.event_name === 'schedule' || claims.event_name === 'workflow_dispatch');
  } catch { return false; }
}

export async function fromFundListJob(auth: string | null): Promise<boolean> {
  if (!auth?.startsWith('Bearer ')) return false;
  const r = await fetch(`${ISSUER}/.well-known/jwks`, { cache: 'no-store' }).catch(() => null);
  if (!r?.ok) return false;
  return tokenAllowed(auth.slice(7), ((await r.json()) as { keys: Key[] }).keys);
}
