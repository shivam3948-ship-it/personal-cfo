'use client';
// Your bank and card statements, on this phone only (D-036 option C, D-046). Read in the browser by readAny.ts, a file of its own so
// that only the upload screen downloads the readers (D-175); checked against the statement's own totals, saved in IndexedDB. A statement that doesn't reconcile is shown but never saved or used.
import type { BankRead } from '@core/ingest/banks';
import { finalise } from '@core/ingest/finalise';
import { emptyDataset, type Dataset, type Txn } from '@core/types';
import { idbGet, idbPut, idbDel } from './idb';
import { forgetTopics, forgetEverything } from './memory';
const CAS_KEY = 'cas'; // lib/local/cas.ts
import { loadSubAnswers } from './subAnswers';

export interface SavedStatement { key: string; format: BankRead['format']; account: BankRead['account']; period?: { from: string; to: string }; txns: Txn[]; stmt?: BankRead['stmt']; checks: BankRead['checks']; addedAt: string }

const KEY = 'statements';
let memory: SavedStatement[] = [];

export async function loadStatements(): Promise<SavedStatement[]> { return ((await idbGet<SavedStatement[]>(KEY)) ?? memory) || []; }
export async function store(list: SavedStatement[]) { memory = list; await idbPut(KEY, list); }
export async function deleteStatement(key: string) { const left = (await loadStatements()).filter((s) => s.key !== key); await store(left); if (!left.length && !(await idbGet(CAS_KEY))) await forgetEverything(); } // the last of your data: what Munim remembered goes too (D-108)
export async function deleteAllStatements() { memory = []; await idbDel(KEY); if (!(await idbGet(CAS_KEY))) await forgetEverything(); else await forgetTopics(); } // what Munim remembered goes with your data (D-108)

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
