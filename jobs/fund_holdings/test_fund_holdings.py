"""Made-up workbooks in the layouts the fund houses use. No real fund, company weight or file is copied here."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import openpyxl

sys.path.insert(0, str(Path(__file__).parent))
import build
import fetch
import refresh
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


class Finder(unittest.TestCase):
    """Made-up file names in the ways the fund houses write them."""
    END = dt.date(2026, 11, 30)

    def found(self, house, page, end=END, first=None):
        with patch.object(fetch, "text", lambda *a: page), patch.object(fetch, "get", first or (lambda *a: page.encode())):
            return [u.rsplit("/", 1)[-1] for u in fetch.HOUSES[house](end)]

    def test_picks_the_month_end_and_not_the_fortnight(self):
        page = '"/F/NIMF-FORTNIGHTLY-PORTFOLIO-30-Nov-26.xls" "/F/NIMF-MONTHLY-PORTFOLIO-31-Oct-26.xls" "/F/NIMF-MONTHLY-PORTFOLIO-30-Nov-26.xls"'
        self.assertEqual(self.found("nippon", page), ["NIMF-MONTHLY-PORTFOLIO-30-Nov-26.xls"])

    def test_each_way_of_writing_the_date(self):
        for name in ("a-30-november-2026.zip", "a_November_30_2026.xlsx", "a 30th Nov 2026.xlsx", "a%20-%2030%20November%202026_0.xlsx"):
            self.assertRegex(fetch.urllib.parse.unquote(name), "(?i)" + fetch.dated(self.END))
        for name in ("a-15-november-2026.zip", "a-30-november-2025.zip", "a-130-nov-2026.zip", "a-31-october-2026.zip"):
            self.assertNotRegex(name, "(?i)" + fetch.dated(self.END))

    def test_trading_day_dates_and_file_lists(self):
        self.assertEqual(self.found("quant", "'/Admin/disclouser/q_One_30_Oct_2026.xlsx' '/Admin/disclouser/q_Two_30_Sep_2026.xlsx'", dt.date(2026, 10, 31)), ["q_One_30_Oct_2026.xlsx"])
        rows = {"results": [{"path": "/x/Fortnightly Portfolio Report 30th Nov 2026.xlsx"}, {"path": "/x/Scheme Portfolio Details November 2026.xlsx"}]}
        self.assertEqual(self.found("motilal", json.dumps(rows)), ["Scheme Portfolio Details November 2026.xlsx"])

    def test_nothing_published_yet(self):
        self.assertEqual(self.found("nippon", "<html>new design</html>"), [])

        def missing(u, *a):
            raise fetch.urllib.error.HTTPError(u, 404, "no", {}, None)
        self.assertEqual(self.found("icici", "", first=missing), [])

    def test_one_house_failing_does_not_stop_the_rest(self):
        def boom(end):
            raise ValueError("page changed")
        with tempfile.TemporaryDirectory() as d, patch.dict(fetch.HOUSES, {"a": boom, "b": lambda end: ["https://x.test/f.xlsx"], "c": lambda end: ["https://x.test/robot.xlsx"]}, clear=True), \
                patch.object(fetch, "get", lambda u, *a: b"<html>are you a robot" if "robot" in u else b"PK.."):
            got = fetch.fetch(d, self.END)
        self.assertEqual({h: r["files"] for h, r in got.items()}, {"a": 0, "b": 1, "c": 0})
        self.assertIn("page changed", got["a"]["problem"])
        self.assertIn("weren't spreadsheets", got["c"]["problem"])

    def test_the_last_month_that_has_ended(self):
        self.assertEqual([fetch.last_month_end(dt.date(*d)) for d in ((2027, 1, 11), (2027, 3, 16))], [dt.date(2026, 12, 31), dt.date(2027, 2, 28)])


class Refresh(unittest.TestCase):
    def go(self, got, funds, prev, *flags):
        """Runs a refresh over made-up results; returns (exit code, what was saved)."""
        saved = []
        book = {"v": 1, "funds": funds, "companies": {}, "others": []}
        with patch.object(refresh.fetch, "fetch", lambda d, end: got), patch.object(refresh.build, "build", lambda d, p: (book, {"kept": 0, "tally": {}, "dropped": []})), \
                patch.object(refresh, "live", lambda s: {"funds": prev}), patch.object(refresh, "save", lambda s, b: saved.append(b) or {"funds": len(b["funds"])}), \
                patch.object(sys, "argv", ["refresh.py", "--site", "https://x.test", "--month", "2026-12", *flags]), patch("builtins.print"), patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": ""}):
            try:
                refresh.main()
                return 0, saved
            except SystemExit as e:
                return e.code, saved

    OK, LATE = {"files": 1, "problem": None}, {"files": 0, "problem": "no file"}
    NEW = [{"name": f"Banyan Fund {i}", "asOf": "2026-12-31", "w": {}} for i in range(10)]
    OLD = [{"name": f"Teak Fund {i}", "asOf": "2026-11-30", "w": {}} for i in range(2)]

    def test_a_good_month_is_saved(self):
        code, saved = self.go({"banyan": self.OK}, self.NEW, self.NEW, "--save", "--final")
        self.assertEqual((code, len(saved)), (0, 1))

    def test_a_late_house_keeps_its_old_list_and_fails_only_the_last_try(self):
        got = {"banyan": self.OK, "teak": self.LATE}
        self.assertEqual([(c, len(s)) for c, s in (self.go(got, self.NEW + self.OLD, self.NEW, "--save"), self.go(got, self.NEW + self.OLD, self.NEW, "--save", "--final"))], [(0, 1), (1, 1)])

    def test_a_house_done_by_hand_is_no_alarm(self):
        hand = [{"name": f"HDFC Fund {i}", "asOf": "2026-11-30", "w": {}} for i in range(2)]
        code, saved = self.go({"banyan": self.OK}, self.NEW + hand, self.NEW, "--save", "--final")
        self.assertEqual((code, len(saved)), (0, 1))

    def test_nothing_is_saved_when_funds_go_missing_or_there_are_no_files(self):
        self.assertEqual(self.go({"banyan": self.OK}, self.NEW[:5], self.NEW, "--save"), (1, []))
        self.assertEqual(self.go({"banyan": self.LATE}, self.NEW, self.NEW, "--save"), (1, []))

    def test_a_trial_saves_nothing(self):
        self.assertEqual(self.go({"banyan": self.OK}, self.NEW, self.NEW), (0, []))


if __name__ == "__main__":
    unittest.main()
