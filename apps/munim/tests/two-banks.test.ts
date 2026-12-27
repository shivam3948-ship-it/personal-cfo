// More than one bank account (D-168): the total is right, and nothing says "covered" on the strength of a total no single account has.
import { describe, expect, it } from 'vitest';
import { cashflowCheck } from '@core/finance/picture';
import type { Dataset } from '@core/types';
import { twoBanksData } from '../evals/twoBanks';
import { runTool, type ToolCtx } from '@/lib/agent/tools';
import { buildTodayMine } from '@/lib/views/todayMine';
import { buildSpendsMain } from '@/lib/views/spendsMain';

const withBill = (rupees: number): Dataset => { const ds = twoBanksData(), p = rupees * 100;
  ds.accounts.push({ id: 'card:3333', kind: 'card', last4: '3333', label: 'Card ••3333' });
  ds.cardStatements.push({ account: 'card:3333', file: 'c.pdf', periodStart: '2026-07-21', periodEnd: '2026-08-20', dueDate: '2026-09-08', prevBalance: 0, payments: 0, purchases: p, credits: 0, charges: 0, totalDue: p, minDue: Math.round(p / 20) } as never);
  return ds; };
const oneBank = (ds: Dataset): Dataset => ({ ...ds, accounts: ds.accounts.filter((a) => a.id !== 'bank:2222'), txns: ds.txns.filter((t) => t.account !== 'bank:2222') });

describe('two bank accounts', () => {
  it('Today: a bill the accounts can only pay together is not "covered"; a bill bigger than all of them falls short', () => {
    expect(buildTodayMine(withBill(60000)).bill).toMatchObject({ covered: null, manyBanks: true });
    expect(buildTodayMine(withBill(90000)).bill).toMatchObject({ covered: false });
    expect(buildTodayMine(oneBank(withBill(30000))).bill).toMatchObject({ covered: true });
    expect(buildTodayMine(oneBank(withBill(30000))).bill).not.toHaveProperty('manyBanks');
  });
  it('the money path counts the linked deposit; Spends keeps it out of what could still be saved, and says so', () => {
    expect(buildSpendsMain(twoBanksData(), { reportFrom: null }).META).toMatchObject({ bankHas: 5000000, bankDeposit: 1500000 });
    expect(cashflowCheck(twoBanksData()).balance).toBe(6500000);
  });
  it('Ask gets each account with its own date, by bank name only; one plain account adds nothing', async () => {
    const ctx = (ds: Dataset) => ({ ds, lang: 'en', adviceMode: 'guided' }) as unknown as ToolCtx;
    for (const tool of ['money_overview', 'emergency_fund', 'upcoming_dues']) {
      const out = JSON.stringify((await runTool(tool, {}, ctx(twoBanksData()))).result);
      expect(out, tool).toContain('{"bank":"SBI","balance":"₹40,000","as_of":"2026-08-31","linked_deposit":"₹15,000"}');
      expect(out, tool).toContain('{"bank":"HDFC Bank","balance":"₹10,000","as_of":"2026-08-28"}');
      expect(out, tool).toContain('never say the bank covers it'); expect(out, tool).not.toMatch(/1111|2222/);
      const plain = oneBank(twoBanksData()); delete plain.accounts[0].linkedDeposit;
      expect(JSON.stringify((await runTool(tool, {}, ctx(plain))).result), tool).not.toContain('bank_accounts');
    }
  });
});
