'use client';
// Reads the file you chose, on this phone: which bank or CAS it is, whether it adds up, and only then saves it (lib/local/statements.ts).
import { pdfLines } from '@core/ingest/pdfLines';
import { readBank, detectFormat, layoutReport, type BankRead } from '@core/ingest/banks';
import { readAnyBank } from '@core/ingest/anyBank';
import { notStatement } from '@core/ingest/notStatement';
import type { AnyTest, Bank, DateStyle } from '@core/ingest/layoutWords';
import type { UPLOAD_WHY } from '../eventNames';
import { parseCas } from '@core/portfolio/cas';
import { readCasLines, type ReadResult } from './cas';
import { loadStatements, store, type SavedStatement } from './statements';
import { switchToMyData } from './profile';

/** Why a file wasn't used, in fixed words only (D-124): the props of the upload_failed event. */
export interface UploadFail { why: (typeof UPLOAD_WHY)[number]; file: 'pdf' | 'text'; pages?: number; locked: boolean; bank?: Bank | 'not_listed'; format?: BankRead['format']; passed?: string; failed?: string; tried?: string; dates?: DateStyle }
export type AnyRead = { fail?: UploadFail } & ({ type: 'cas'; cas: ReadResult } | { type: 'bank'; read: BankRead; ok: boolean; saved: boolean } | { type: 'unknown' });

async function save(read: BankRead) {
  const key = `${read.account.id}:${read.period?.from ?? read.txns[0]?.date}:${read.period?.to ?? read.txns.at(-1)?.date}`;
  const s: SavedStatement = { key, format: read.format, account: read.account, period: read.period, txns: read.txns, stmt: read.stmt, checks: read.checks, addedAt: new Date().toISOString() };
  await store([...(await loadStatements()).filter((x) => x.key !== key), s]); // same account and period: the newer copy replaces it
  switchToMyData();
}

/** Read any supported file on the device: a CAS, an HDFC/SBI/Canara/Federal savings or HDFC/Axis/ICICI card statement, or a savings
 *  PDF from another bank that proves itself (anyBank.ts). Saves only what reconciles. */
export async function readAny(file: File, password?: string): Promise<AnyRead> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  const pdf = isPdf ? await pdfLines(bytes, password) : null;
  const lines = pdf ? pdf.lines : new TextDecoder().decode(bytes).split(/\r?\n/);
  const about = { file: isPdf ? 'pdf' as const : 'text' as const, ...(pdf ? { pages: pdf.pages } : {}), locked: !!password };
  if (detectFormat(lines)) {
    const read = readBank(lines, file.name.replace(/[^\w.-]/g, '_'))!;
    const ok = read.txns.length > 0 && read.checks.every((c) => c.ok);
    if (ok) await save(read);
    const failed = [...read.checks.filter((c) => !c.ok).map((c) => c.id), ...(read.txns.length ? [] : ['no_rows'])];
    return { type: 'bank', read, ok, saved: ok, ...(ok ? {} : { fail: { why: 'totals', ...about, bank: read.format.split('_')[0] as Bank, format: read.format, failed: failed.join(','), dates: layoutReport(lines).dates } }) };
  }
  const cas = parseCas(lines.join('\n'));
  if (cas.kind !== 'unknown' || /Consolidated Account Statement|Unit Balance/i.test(lines.slice(0, 80).join(' '))) {
    const r = await readCasLines(lines, cas), why = r.kind === 'summary' ? 'cas_summary' : r.kind === 'partial' ? 'cas_partial' : r.cas ? null : 'cas_no_funds';
    return { type: 'cas', cas: r, ...(why ? { fail: { why, ...about } } : {}) };
  }
  const text = lines.join('').trim().length;
  if (text < 40) return { type: 'unknown', fail: { why: isPdf ? 'scan' : 'empty', ...about } }; // a photo of a page has no text in it
  // no reader knows this layout: go by the table's own headings, and use it only if it proves itself
  const any = pdf ? readAnyBank(pdf.rows, file.name.replace(/[^\w.-]/g, '_')) : null;
  if (any?.ok) { await save(any.read); return { type: 'bank', read: any.read, ok: true, saved: true }; }
  if (notStatement(lines)) return { type: 'unknown', fail: { why: 'not_statement', ...about } }; // clearly another document: no bank or layout to name (D-190)
  const tried: AnyTest[] | null = pdf ? any?.failed ?? ['table'] : null;
  const l = layoutReport(lines);
  return { type: 'unknown', fail: { why: l.bank ? 'layout' : 'not_supported', ...about, bank: l.bank ?? 'not_listed', ...(l.format ? { format: l.format, passed: l.passed.join(','), failed: l.failed.join(',') } : {}), ...(tried ? { tried: tried.join(',') } : {}), dates: l.dates } };
}
