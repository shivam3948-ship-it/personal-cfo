"""Tests for the personal data check: python -m unittest discover -s scripts

Every value here is made up. The ones that must be caught are joined at run time, because the
check would otherwise block the push of its own tests.
"""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scan_personal_data import scan_line  # noqa: E402

MOBILE = "70" + "2468" + "1357"
ACCOUNT = "50100" + "2468" + "13579"
UPI = "asha.verma77" + "@" + "okaxis"


def kinds(line: str) -> list[str]:
    return [k for k, _ in scan_line(line)]


class Lines(unittest.TestCase):
    def test_caught(self):
        for line in [
            f"// e.g. UPI-ASHA V-{MOBILE}-4" + "@" + "axl-PAYMENT",  # the shape of the 24 Dec mistake
            f"// UPI-ASHA V-{MOBILE}",
            f"call {MOBILE[:5]} {MOBILE[5:]}",
            f"+91-{MOBILE}",
            f"+91{MOBILE}",
            f"0{MOBILE}",
            f"wa: https://wa.me/91{MOBILE}",
            f"'{MOBILE}'",
            f"phone_{MOBILE}",
            "".join(chr(0x0966 + int(d)) for d in MOBILE),
            f"pay {UPI} now",
            "UPI/DR/1/A SHOP/YESB/" + "q48213907" + "@" + "ybl/UPI",
            "UPI-ASHA V-ASHAVERMA" + "@" + "OKSB",  # a handle the statement cut short
            f"A/c {ACCOUNT}",
            f"00000{ACCOUNT}",
            "Ref " + "6123" + "98765102",
            "card 4539 " + "1488 " + "0343 " + "6467",
            "folio " + "4821" + "39075",
            "ABCPK" + "4821" + "L",
            "asha.verma" + "@" + "gmail.com",
        ]:
            self.assertTrue(kinds(line), line)

    def test_made_up_and_harmless_values_pass(self):
        for line in [
            "9876543210", "98765 43210", "+91 98765-43210", "9876543210@ybl", "rajesh.k@okaxis",
            "UPI-SWIGGY-SWIGGY@AXIS", "UPI/DR/1/A SHOP/YESB/a.shop@examplebank/UPI", "A/c 50100012345678",
            "Ref 612345678901", "asha@example.com", "care@bank.example", "ABCPE1234F",
            "uses: actions/checkout@v4", "@types/node@22", "range 60000-70000", "[1000 1500 2000 2500]",
            "const LAKH = 127828450;", "₹12,78,284.50", "2026-10-14 11:30", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
            "https://sebi.gov.in/doc-126012100349_1.htm", "run 43727686243", "call 1800 1111 109",
            "Co-Authored-By: Claude <noreply@anthropic.com>", "7a18e94c33cc1ba85858038dde123ccd16832c3d",
        ]:  # fmt: skip
            self.assertEqual(kinds(line), [], line)

    def test_output_never_repeats_the_value(self):
        for line in (MOBILE, f"A/c {ACCOUNT}", f"pay {UPI}"):
            shown = scan_line(line)[0][1]
            self.assertNotIn(line[-6:], shown)
            self.assertLess(sum(c.isdigit() for c in shown.split("(")[0]), 2)

    def test_known_gaps(self):
        """What it can't see. If one of these starts failing, update AGENTS.md and D-169."""
        for line in ["UPI-ASHA VERMA-PAYMENT", "ASHA 48213", "₹28,417.35 paid on 4 Oct"]:
            self.assertEqual(kinds(line), [], line)


class Pushes(unittest.TestCase):
    """Real pushes to a real (local) remote, through the installed hook."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.env = {
            **{k: v for k, v in os.environ.items() if not k.startswith("GIT_")},
            "HOME": str(root), "XDG_CONFIG_HOME": str(root / "xdg"), "GIT_CONFIG_NOSYSTEM": "1",
        }  # fmt: skip
        for k, v in {"user.name": "T", "user.email": "t@example.com", "init.defaultBranch": "main"}.items():
            self.git(root, "config", "--global", k, v)
        self.remote = root / "personal-cfo.git"
        self.git(root, "init", "-q", "--bare", str(self.remote))
        seed = root / "seed"
        self.git(root, "clone", "-q", str(self.remote), str(seed))
        (seed / "scripts").mkdir()
        (seed / "scripts/scan_personal_data.py").write_text((HERE / "scan_personal_data.py").read_text())
        (seed / "old.txt").write_text(f"already published {MOBILE}\n")
        self.commit(seed, "seed")
        self.git(seed, "push", "-q", "origin", "main")
        subprocess.run(
            ["sh", str(HERE / "install_push_check.sh")], cwd=root, env=self.env, check=True, capture_output=True
        )
        self.clone = root / "clone"  # a fresh clone: nothing is installed in it by hand
        self.git(root, "clone", "-q", "--depth", "1", f"file://{self.remote}", str(self.clone))
        self.git(self.clone, "checkout", "-q", "-b", "work")

    def git(self, cwd, *args, ok=True):
        r = subprocess.run(["git", *args], cwd=cwd, env=self.env, capture_output=True, text=True)
        if ok:
            self.assertEqual(r.returncode, 0, r.stderr)
        return r

    def commit(self, cwd, message):
        self.git(cwd, "add", "-A")
        self.git(cwd, "commit", "-q", "-m", message)

    def push(self, *args):
        return self.git(self.clone, "push", *(args or ("origin", "work")), ok=False)

    def on_remote(self, name="work"):
        return bool(self.git(self.remote, "branch", "--list", name).stdout.strip())

    def assertBlocked(self, r):
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Blocked", r.stderr)
        self.assertNotIn(MOBILE, r.stderr)
        self.assertFalse(self.on_remote())

    def test_clean_push_goes_through_and_old_lines_are_not_blamed(self):
        (self.clone / "old.txt").write_text(f"already published {MOBILE}\nnew line 9876543210\n")
        self.commit(self.clone, "feat: clean")
        r = self.push()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(self.on_remote())

    def test_number_in_a_comment_is_blocked(self):
        (self.clone / "a.ts").write_text(f"// UPI-ASHA V-{MOBILE}-PAYMENT\n")
        self.commit(self.clone, "fix: read wrapped lines")
        self.assertBlocked(self.push())

    def test_removing_it_in_a_later_commit_is_not_enough(self):
        (self.clone / "a.ts").write_text(f"// {MOBILE}\n")
        self.commit(self.clone, "one")
        (self.clone / "a.ts").write_text("// 9876543210\n")
        self.commit(self.clone, "two")
        self.assertBlocked(self.push())

    def test_commit_message_file_name_branch_tag_and_merge(self):
        self.git(self.clone, "commit", "-q", "--allow-empty", "-m", f"call {MOBILE}")
        self.assertBlocked(self.push())
        self.git(self.clone, "reset", "-q", "--hard", "HEAD~1")
        (self.clone / f"{MOBILE}.txt").write_text("x\n")
        self.commit(self.clone, "file")
        self.assertBlocked(self.push())
        self.git(self.clone, "reset", "-q", "--hard", "HEAD~1")
        self.assertBlocked(self.push("origin", f"work:refs/heads/fix-{MOBILE}"))
        self.git(self.clone, "tag", "-a", "v1", "-m", f"for {MOBILE}")
        self.assertBlocked(self.push("origin", "v1"))
        self.git(self.clone, "checkout", "-q", "-b", "side")
        (self.clone / "s.txt").write_text("side\n")
        self.commit(self.clone, "side")
        self.git(self.clone, "checkout", "-q", "work")
        (self.clone / "w.txt").write_text("work\n")
        self.commit(self.clone, "work")
        self.git(self.clone, "merge", "-q", "--no-commit", "--no-ff", "side")
        (self.clone / "s.txt").write_text(f"side {MOBILE}\n")
        self.commit(self.clone, "merge")
        self.assertBlocked(self.push())

    def test_a_statement_file_is_blocked(self):
        (self.clone / "x.pdf").write_bytes(b"%PDF-1.4\n")
        self.git(self.clone, "add", "-f", "x.pdf")
        self.git(self.clone, "commit", "-q", "-m", "x")
        self.assertBlocked(self.push())

    def test_weakening_the_check_in_the_same_push_does_not_help(self):
        (self.clone / "scripts/scan_personal_data.py").write_text("raise SystemExit(0)\n")
        (self.clone / "a.ts").write_text(f"// {MOBILE}\n")
        self.commit(self.clone, "weaken")
        self.assertBlocked(self.push())

    def test_other_repos_and_branch_deletion_are_left_alone(self):
        self.git(self.clone, "push", "-q", "origin", "work")
        self.assertEqual(self.push("origin", "--delete", "work").returncode, 0)
        other = Path(self.tmp.name) / "other.git"
        self.git(self.tmp.name, "init", "-q", "--bare", str(other))
        clone = Path(self.tmp.name) / "o"
        self.git(self.tmp.name, "clone", "-q", str(other), str(clone))
        (clone / "a").write_text(MOBILE)
        self.commit(clone, "x")
        self.assertEqual(self.git(clone, "push", "origin", "main", ok=False).returncode, 0)


if __name__ == "__main__":
    unittest.main()
