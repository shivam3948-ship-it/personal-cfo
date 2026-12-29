"""Made-up workbooks in the layouts the fund houses use. No real fund, company weight or file is copied here."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).parent))
import build
from reader import fund_key, fund_name, portfolio_date, read_sheet

HEAD = ["Name of Instrument", "ISIN", "Quantity", "Market Value (Rs. in Lakhs)", "% to NAV"]
A, B, C = "INE000A01011", "INE000B01019", "INE000C01017"
KA, KB, KC = "INE000A", "INE000B", "INE000C"  # one id per company


def sheet(*rows, title="Banyan Flexi Cap Fund (An open ended equity scheme)", date="Portfolio as on 30-Nov-2026", below=()):
    return [[title, "", "", "", ""], [date, "", "", "", ""], HEAD, *map(list, rows), *map(list, below)]


SHARES = [("Alpha Bank Ltd.", A, 10, 60, 60.0), ("Beta Motors Limited", B, 10, 30, 30.0), ("Cash", "", "", 10, 10.0)]
TOTAL = ("Grand Total", "", "", 100, 100.0)


class Reader(unittest.TestCase):
    def test_reads_a_fund_that_adds_up(self):
        f = read_sheet(sheet(*SHARES, TOTAL))
        self.assertEqual((f["name"], f["asOf"], f["why"], f["weights"]), ("Banyan Flexi Cap Fund", "2026-11-30", None, {KA: 60.0, KB: 30.0}))

    def test_weights_as_fractions(self):
        f = read_sheet(sheet(*[(n, i, q, v, w / 100) for n, i, q, v, w in SHARES], ("Grand Total", "", "", 100, 1.0)))
        self.assertEqual(f["weights"], {KA: 60.0, KB: 30.0})

    def test_a_missing_row_leaves_the_fund_out(self):
        self.assertIn("not 100", read_sheet(sheet(SHARES[0], SHARES[2], TOTAL))["why"])

    def test_a_heading_with_its_own_subtotal_is_not_counted_twice(self):
        f = read_sheet(sheet(("Equity", "", "", 90, 90.0), *SHARES, TOTAL))
        self.assertEqual((f["why"], f["weights"]), (None, {KA: 60.0, KB: 30.0}))

    def test_futures_bought_are_not_shares_held(self):
        rows = [SHARES[0], ("Beta Motors Limited-DEC2026", B, 5, 30, 30.0), SHARES[2], TOTAL]
        f = read_sheet(sheet(*rows))
        self.assertEqual((f["why"], f["weights"]), (None, {KA: 60.0}))

    def test_shares_sold_forward_leave_the_fund_out(self):
        inside = [("Alpha Bank Ltd.", A, 10, 90, 90.0), ("Alpha Bank Ltd.-DEC2026", A, -5, -40, -40.0), ("Cash", "", "", 10, 10.0), TOTAL]
        self.assertEqual(read_sheet(sheet(*inside))["why"], "hedged")
        below = [("DERIVATIVES", "", "", "", ""), ("Stock Futures", "", "", "", ""), ("Alpha Bank Ltd. 29.12.2026", "", -5, -40, -40.0)]
        self.assertEqual(read_sheet(sheet(*SHARES, TOTAL, below=below))["why"], "hedged")

    def test_a_company_called_future_is_a_share(self):
        f = read_sheet(sheet(("Quadrant Future Tek Limited", A, 1, 90, 90.0), SHARES[2], TOTAL))
        self.assertEqual(f["weights"], {KA: 90.0})

    def test_bonds_are_not_shares_and_a_page_without_a_table_is_skipped(self):
        f = read_sheet(sheet(("7% Alpha Bank 2030", "INE000A08011", 1, 90, 90.0), SHARES[2], TOTAL))
        self.assertEqual(f["weights"], {})
        self.assertIsNone(read_sheet([["Index"], ["Banyan Flexi Cap Fund"]]))

    def test_a_new_share_code_is_still_the_same_company(self):
        f = read_sheet(sheet(("Alpha Bank Ltd.", "INE000A01029", 1, 50, 50.0), ("Alpha Bank Ltd. partly paid", "IN9000A01019", 1, 40, 40.0), SHARES[2], TOTAL))
        self.assertEqual(f["weights"], {KA: 90.0})

    def test_fund_keys_match_the_phones(self):
        cases = json.loads((Path(__file__).parents[2] / "packages/core/tests/fixtures/fund-keys.json").read_text())
        for name, key in cases.items():
            self.assertEqual(fund_key(name), key, name)

    def test_dates_and_names(self):
        for cell, want in [("as on 30-Nov-2026", "2026-11-30"), ("AS ON NOVEMBER 30, 2026", "2026-11-30"), ("Nov 30,2026", "2026-11-30"), (dt.datetime(2026, 11, 30), "2026-11-30"),
                           ("Kestrel Nifty 50 Value 20 ETF as on 30-Nov-2026", "2026-11-30"), ("Banyan Fund", None)]:
            self.assertEqual(portfolio_date([[cell]]), want, cell)
        self.assertEqual(fund_name([["Banyan Mutual Fund"], ["Portfolio of Kestrel Nifty 50 ETF as on 30-Nov-2026"]]), "Kestrel Nifty 50 ETF")
        self.assertEqual(fund_name([["Teak Fund (Formerly Teak Old Fund) (An open ended scheme)"]]), "Teak Fund (Formerly Teak Old Fund)")


class Build(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)

    def save(self, name, rows):
        p = Path(self.dir.name, "house", name)
        p.parent.mkdir(exist_ok=True)
        wb = openpyxl.Workbook()
        for r in rows:
            wb.active.append(r)
        wb.save(p)

    def test_one_list_with_company_names(self):
        self.save("a.xlsx", sheet(*SHARES, TOTAL))
        book, _ = build.build(self.dir.name, today="2026-12-12")
        self.assertEqual(book, {"v": 1, "funds": [{"name": "Banyan Flexi Cap Fund", "asOf": "2026-11-30", "w": {KA: 60.0, KB: 30.0}}], "companies": {KA: "Alpha Bank", KB: "Beta Motors"}, "others": []})

    def test_last_months_list_stands_in_with_its_date_until_it_is_too_old(self):
        old = {"v": 1, "funds": [{"name": "Teak Fund", "asOf": "2026-10-31", "w": {KC: 50.0}}], "companies": {KC: "Gamma Soft"}}
        self.save("a.xlsx", sheet(*SHARES, TOTAL))
        book, r = build.build(self.dir.name, old, today="2026-12-12")
        self.assertEqual(([f["name"] for f in book["funds"]], r["kept"], book["companies"][KC]), (["Banyan Flexi Cap Fund", "Teak Fund"], 1, "Gamma Soft"))
        self.assertEqual(len(build.build(self.dir.name, old, today="2027-02-20")[0]["funds"]), 1)

    def test_a_fund_that_starts_selling_forward_does_not_keep_its_old_list(self):
        old = {"v": 1, "funds": [{"name": "Banyan Flexi Cap Fund", "asOf": "2026-10-31", "w": {KA: 50.0}}], "companies": {KA: "Alpha Bank"}}
        self.save("a.xlsx", sheet(("Alpha Bank Ltd.", A, 10, 90, 90.0), ("Alpha Bank Ltd.-DEC2026", A, -5, -40, -40.0), ("Cash", "", "", 10, 10.0), TOTAL))
        self.assertEqual(build.build(self.dir.name, old, today="2026-12-12")[0]["funds"], [])

    def test_a_name_in_another_case_or_a_renamed_fund_replaces_last_months(self):
        old = {"v": 1, "funds": [{"name": n, "asOf": "2026-10-31", "w": {KA: 50.0}} for n in ("BANYAN FLEXI CAP FUND", "Teak Old Fund")], "companies": {KA: "Alpha Bank"}}
        self.save("a.xlsx", sheet(*SHARES, TOTAL))
        self.save("b.xlsx", sheet(*SHARES, TOTAL, title="Teak Fund (Formerly Teak Old Fund)"))
        book, r = build.build(self.dir.name, old, today="2026-12-12")
        self.assertEqual(([f["name"] for f in book["funds"]], r["kept"]), (["Banyan Flexi Cap Fund", "Teak Fund (Formerly Teak Old Fund)"], 0))

    def test_two_portfolios_under_one_name_are_both_left_out(self):
        self.save("a.xlsx", sheet(*SHARES, TOTAL))
        self.save("b.xlsx", sheet(("Gamma Soft Ltd", C, 1, 90, 90.0), SHARES[2], TOTAL))
        self.save("c.xlsx", sheet(*SHARES, TOTAL))
        book, _ = build.build(self.dir.name, today="2026-12-12")
        self.assertEqual((book["funds"], book["others"]), ([], [{"name": "Banyan Flexi Cap Fund", "hedged": False}]))

    def test_bracketed_plans_stay_two_funds(self):
        for n, code in (("Equity", A), ("Hybrid", B)):
            self.save(n + ".xlsx", sheet(("Share", code, 1, 90, 90.0), SHARES[2], TOTAL, title=f"Teak Retirement Fund ({n} Plan)"))
        self.assertEqual(len(build.build(self.dir.name, today="2026-12-12")[0]["funds"]), 2)

    def test_a_broken_file_does_not_stop_the_rest(self):
        self.save("a.xlsx", sheet(*SHARES, TOTAL))
        Path(self.dir.name, "house", "b.xlsx").write_text("not a workbook")
        book, r = build.build(self.dir.name, today="2026-12-12")
        self.assertEqual((len(book["funds"]), len(r["dropped"])), (1, 1))


if __name__ == "__main__":
    unittest.main()
