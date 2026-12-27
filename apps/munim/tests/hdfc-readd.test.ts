// An HDFC statement saved before D-170 has cut-off descriptions. Adding a newer file that overlaps it must not count a row twice.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Txn } from '@core/types';

const db = new Map<string, unknown>();
vi.mock('@/lib/local/idb', () => ({ idbGet: async (k: string) => db.get(k), idbPut: async (k: string, v: unknown) => { db.set(k, v); }, idbDel: async (k: string) => { db.delete(k); } }));
beforeEach(() => db.clear());

const account = { id: 'bank:1111', kind: 'bank' as const, label: 'b', last4: '1111' };
const row = (n: number, desc: string, ref?: string): Txn => ({ id: `${desc}${n}`, date: `2026-08-0${n}`, desc, amount: n * 1000, dir: 'debit', balance: 90000 - n, account: account.id, source: 'bank_statement', sourceFile: 's', ...(ref ? { ref } : {}) });
const saved = (key: string, txns: Txn[]) => ({ key, format: 'hdfc_savings', account, txns, checks: [], addedAt: '2026-08-10' });

it('the newer copy of a row counts, and a row only the old file has stays', async () => {
  db.set('statements', [
    saved('old', [row(1, 'UPI-MOHAN'), row(2, 'UPI-GEETA')]),
    saved('new', [row(2, 'UPI-GEETA RAO-9876543210@YBL-SBIN0001234-612345678902-RAPIDO', '612345678902'), row(3, 'UPI-SITA DEVI-9876543211@YBL-SBIN0001234-612345678903-CHAI', '612345678903')]),
  ]);
  const { myDataset } = await import('@/lib/local/statements');
  const t = (await myDataset())!.txns;
  expect(t.map((x) => [x.amount, x.category])).toEqual([[1000, 'Other'], [2000, 'Cabs'], [3000, 'Dining']]);
});
