// Why no reader took a statement (D-124): fixed words only, and never a line of the file.
import { describe, expect, it } from 'vitest';
import { detectFormat, layoutReport } from '../src/ingest/banks';

const SBI_NEW = ['State Bank of India', 'Account Statement', 'Mr Ramesh Kumar Verma', 'Account No 00000031234567890', 'Date  Details  Debit  Credit  Balance', '01 Nov 2026  UPI/DR/ramesh@ybl/HDFC  1,250.00  -  48,310.55', '03 Nov 2026  Salary  -  32,000.00  80,310.55'];
describe('layoutReport', () => {
  it('an SBI statement in a new layout: names the bank, the checks and the date style', () => {
    expect(detectFormat(SBI_NEW)).toBeNull();
    expect(layoutReport(SBI_NEW)).toEqual({ bank: 'sbi', format: 'sbi_savings', passed: [], failed: ['title', 'two_dates', 'summary'], dates: 'dd mon yyyy' });
  });
  it('carries nothing from the file', () => { expect(JSON.stringify(layoutReport(SBI_NEW))).not.toMatch(/ramesh|verma|1234567|1,250|48,310|salary/i); });
  it('a payment to another bank does not name that bank', () => { expect(layoutReport(['Some Co-operative Bank', '01/11/2026 NEFT HDFC0001234 500.00', '02/11/2026 UPI SBI ramesh']).bank).toBeNull(); });
  it('a card is measured against the card reader', () => { expect(layoutReport(['HDFC Bank', 'Your Credit Card bill']).format).toBe('hdfc_card'); expect(layoutReport(['HDFC Bank', 'Savings account']).format).toBe('hdfc_savings'); });
  it('an empty file', () => { expect(layoutReport([])).toEqual({ bank: null, format: null, passed: [], failed: [], dates: 'none' }); });
});
