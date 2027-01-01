// A savings PDF from a bank Munim has no reader for (anyBank.ts), through the same door as every other upload.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { statementPdf, truth, type Opts } from '../../../packages/core/tests/synth/anyBankPdf';
import { propsFor } from '@/lib/telemetryCore';

const db = new Map<string, unknown>();
vi.mock('@/lib/local/idb', () => ({ idbGet: async (k: string) => db.get(k), idbPut: async (k: string, v: unknown) => { db.set(k, v); }, idbDel: async (k: string) => { db.delete(k); } }));
const upload = async (o: Opts = {}) => { const { readAny } = await import('@/lib/local/readAny'); return readAny(new File([await statementPdf('two_columns', truth(4), o) as BlobPart], 'Example.pdf')); };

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
  it('a PDF that is clearly another document is called that, and no bank or layout is recorded (D-190)', async () => {
    const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), page = doc.addPage([595, 842]);
    ['Notes for the weekend trip', 'We will meet at the station and take the early train to the hills.', 'Carry a jacket, as it is cold in the evening, and keep your water bottle with you.', 'The guide said that all of the trails are open, but it may rain on Sunday.'].forEach((t, i) => page.drawText(t, { x: 40, y: 780 - i * 20, size: 11, font }));
    const { readAny } = await import('@/lib/local/readAny'), r = await readAny(new File([await doc.save() as BlobPart], 'Example.pdf'));
    expect(r).toEqual({ type: 'unknown', fail: { why: 'not_statement', file: 'pdf', pages: 1, locked: false } }); expect(db.size).toBe(0);
    expect(propsFor('upload_failed', { ...r.fail })).toEqual(r.fail);
  });
});
