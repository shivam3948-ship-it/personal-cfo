import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ingest } from '@core/ingest';
import { DEMO_DIR, demoFiles, samplePortfolio } from '@core/demo';
import type { Dataset } from '@core/types';

export const expected = JSON.parse(fs.readFileSync(path.join(DEMO_DIR, 'expected.json'), 'utf8'));
let ds: Promise<Dataset> | null = null;
export const demo = () => (ds ??= ingest(demoFiles(), 'Sample data', { useLlm: false }));

/** The loan papers, policies and credit report the sample family had until D-186. No real user can add one yet, so the sample no longer
 *  has them; they stay here so that the readers and the loan, insurance and score maths keep their tests until phase 2 needs them. */
export const PAPERS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'documents');
let papers: Promise<Dataset> | null = null;
export const demoWithPapers = () => (papers ??= ingest([...demoFiles(), ...demoFiles(PAPERS_DIR)], 'Sample data', { useLlm: false }));
/** The same, with the sample's mutual funds, as loadDemo() gives them. */
export const loadDemoWithPapers = async (): Promise<Dataset> => ({ ...(await demoWithPapers()), portfolio: samplePortfolio() });
