'use client';
// Your bank and card statements, on this phone only (D-036 option C, D-046). Read in the browser, checked against the
// statement's own totals, saved in IndexedDB. A statement that doesn't reconcile is shown but never saved or used.
import { pdfLines, PdfPasswordError } from '@core/ingest/pdfLines';
import { readBank, detectFormat, layoutReport, type BankRead } from '@core/ingest/banks';
import { readAnyBank } from '@core/ingest/anyBank';
import type { AnyTest, Bank, DateStyle } from '@core/ingest/layoutWords';
import type { UPLOAD_WHY } from '../eventNames';
import { parseCas } from '@core/portfolio/cas';
import { finalise } from '@core/ingest/finalise';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { readCasLines, type ReadResult } from './cas';
import { idbGet, idbPut, idbDel } from './idb';
import { forgetTopics, forgetEverything } from './memory';
const CAS_KEY = 'cas'; // lib/local/cas.ts
import { loadSubAnswers } from './subAnswers';
import { switchToMyData } from './profile';

export { PdfPasswordError };
export interface SavedStatement { key: string; format: BankRead['format']; account: BankRead['account']; period?: { from: string; to: string }; txns: Txn[]; stmt?: BankRead['stmt']; checks: BankRead['checks']; addedAt: string }

const KEY = 'statements';
let memory: SavedStatement[] = [];

export async function loadStatements(): Promise<SavedStatement[]> { return ((await idbGet<SavedStatement[]>(KEY)) ?? memory) || []; }
async function store(list: SavedStatement[]) { memory = list; await idbPut(KEY, list); }
export async function deleteStatement(key: string) { const left = (await loadStatements()).filter((s) => s.key !== key); await store(left); if (!left.length && !(await idbGet(CAS_KEY))) await forgetEverything(); } // the last of your data: what Munim remembered goes too (D-108)
export async function deleteAllStatements() { memory = []; await idbDel(KEY); if (!(await idbGet(CAS_KEY))) await forgetEverything(); else await forgetTopics(); } // what Munim remembered goes with your data (D-108)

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
  const tried: AnyTest[] | null = pdf ? any?.failed ?? ['table'] : null;
  const l = layoutReport(lines);
  return { type: 'unknown', fail: { why: l.bank ? 'layout' : 'not_supported', ...about, bank: l.bank ?? 'not_listed', ...(l.format ? { format: l.format, passed: l.passed.join(','), failed: l.failed.join(',') } : {}), ...(tried ? { tried: tried.join(',') } : {}), dates: l.dates } };
}

/** Your statements as a Dataset for the engine (same shape the server builds for the sample family). */
export async function myDataset(): Promise<Dataset | null> {
  const list = await loadStatements(); if (!list.length) return null; // bank SMS rows were removed with the paste flow (29 Oct)
  const ds = emptyDataset('Your statements');
  const seen = new Set<string>();
  // An HDFC statement saved before D-170 has cut-off descriptions and no bank reference. Where a newer copy covers the same row, the
  // newer one counts and the old one doesn't, even if the two files end on different days.
  const row = (t: Txn) => [t.account, t.date, t.amount, t.dir, t.balance ?? ''].join('|');
  const reread = new Set(list.filter((s) => s.format === 'hdfc_savings').flatMap((s) => s.txns.filter((t) => t.ref).map(row)));
  for (const s of list) {
    // one entry per account, from its latest statement: that one has the closing balance and linked deposit that are true now (D-168)
    const at = ds.accounts.findIndex((a) => a.id === s.account.id);
    if (at < 0) ds.accounts.push(s.account); else if ((s.account.closingDate ?? '') > (ds.accounts[at].closingDate ?? '')) ds.accounts[at] = s.account;
    if (s.stmt) ds.cardStatements.push(s.stmt);
    const old = s.format === 'hdfc_savings' && !s.txns.some((t) => t.ref);
    for (const t of s.txns) {
      if (old && reread.has(row(t))) continue;
      const k = [t.account, t.date, t.amount, t.dir, t.balance ?? '', t.desc.slice(0, 40)].join('|'); // overlapping statements: count a row once
      if (!seen.has(k)) { seen.add(k); ds.txns.push(t); }
    }
  }
  finalise(ds); // categories, then the cross-document checks: a bank debit that paid a card bill stops counting as spend
  ds.subAnswers = await loadSubAnswers(); // "Still using it?" answers (D-052)
  { const n = new Date(); ds.today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; }
  return ds;
}
