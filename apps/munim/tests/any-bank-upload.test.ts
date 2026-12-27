// A savings PDF from a bank Munim has no reader for (anyBank.ts), through the same door as every other upload.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { statementPdf, truth, type Opts } from '../../../packages/core/tests/synth/anyBankPdf';
import { propsFor } from '@/lib/telemetryCore';

const db = new Map<string, unknown>();
vi.mock('@/lib/local/idb', () => ({ idbGet: async (k: string) => db.get(k), idbPut: async (k: string, v: unknown) => { db.set(k, v); }, idbDel: async (k: string) => { db.delete(k); } }));
const upload = async (o: Opts = {}) => { const { readAny } = await import('@/lib/local/statements'); return readAny(new File([await statementPdf('two_columns', truth(4), o) as BlobPart], 'Example.pdf')); };

describe('any-bank upload', () => {
  beforeEach(() => db.clear());
  it('one that proves itself is saved and feeds the engine, every rupee', async () => {
    const r = await upload(); expect(r).toMatchObject({ type: 'bank', ok: true, saved: true }); expect(r.fail).toBeUndefined();
    const { myDataset, loadStatements } = await import('@/lib/local/statements');
    expect(await loadStatements()).toHaveLength(1);
    const ds = (await myDataset())!, sum = (xs: { dir: string; amount: number }[], d: string) => xs.filter((x) => x.dir === d).reduce((a, x) => a + x.amount, 0);
    for (const d of ['debit', 'credit']) expect(sum(ds.txns, d)).toBe(sum(truth(4), d));
  });
  it('one that does not is refused, not saved, and says which check failed in fixed words only', async () => {
    const r = await upload({ garbleAmount: [0] }); expect(r.type).toBe('unknown'); expect(db.size).toBe(0);
    expect(r.fail).toMatchObject({ why: 'not_supported', bank: 'not_listed' }); expect(r.fail!.tried).toContain('all_read');
    expect(propsFor('upload_failed', { ...r.fail })).toEqual(r.fail); expect(JSON.stringify(r.fail)).not.toMatch(/\d{4,}|UPI|Gramin/);
  });
});
