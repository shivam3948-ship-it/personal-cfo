#!/usr/bin/env python3
"""Block personal data before it leaves the machine (D-169).

Looks for mobile numbers, UPI IDs, account, card and bank reference numbers, PANs and
email addresses in everything a push would publish: every added line of every new commit
(not only the final result, because GitHub keeps the old commits), commit messages, file
names, and branch and tag names. Values are masked in the output, so a log never repeats them.

It cannot recognise a person's name, a rupee amount or anything inside a picture. That is
why the rule in AGENTS.md is to invent examples and never copy a real statement line.

Usage:
  scan_personal_data.py --pre-push REMOTE      # git pre-push hook, refs on stdin
  scan_personal_data.py --range A..B           # commits in a range (CI)
  scan_personal_data.py --history              # every commit on every ref
  scan_personal_data.py --text FILE|-          # PR title or body, before posting it
Exit 0: clean. 1: personal-looking data found. 2: the check could not run (also blocks).

There is no ignore comment and no allow list, on purpose. Change the example instead:
  mobile    9876543210, 9123456789 or 9812345678
  UPI ID    anything@examplebank, or a made-up name listed in MADE_UP_UPI
  account   a run such as 12345678 or 000000, e.g. 50100012345678
  email     anything@example.com or anything@<name>.example
A plain number in code that isn't personal can use separators: 1_800_000_000_000.
"""

from __future__ import annotations

import re
import subprocess
import sys
from collections.abc import Iterable, Iterator

ZERO = "0" * 40
FORBIDDEN_FILES = (".pdf", ".xls", ".xlsx", ".ods", ".zip", ".7z", ".rar")

MADE_UP_MOBILES = {"9876543210", "9123456789", "9812345678"}
# Local parts used by the made-up people in tests, and handles nobody can own.
MADE_UP_UPI = {"rajesh.k", "ramesh", "asha", "sunita", "rohan", "rahul.k", "winner", "winner.prize", "prizedesk"}
GENERIC_UPI = {
    "shop",
    "pay",
    "me",
    "self",
    "friend",
    "name",
    "someone",
    "merchant",
    "example",
    "test",
    "user",
    "abc",
    "xyz",
    "upi",
    "a.b",
}
MADE_UP_HANDLES = {"examplebank", "bank", "example"}
BRANDS = {
    "swiggy", "zomato", "rapido", "uber", "ola", "blinkit", "zepto", "bigbasket", "amazon", "flipkart",
    "netflix", "spotify", "irctc", "jio", "airtel", "cred", "phonepe", "paytm", "gpay", "bharatpe", "razorpay",
}  # fmt: skip
UPI_HANDLES = (
    r"ok(?:axis|hdfcbank|hdfc|icici|sbi)|ybl|ibl|axl|yapl|apl|rapl|upi|p?tyes|pty[se]|pt(?:axis|hdfc|sbi|yes)|paytm|"
    r"wa(?:axis|hdfcbank|icici|sbi)|axis(?:bank|b|gokwik)?|hdfc(?:bank|bankjd)?|icici(?:bank)?|sbi|kotak|kbl|"
    r"kmbl|yes(?:bank|bankltd|g|pop)|idfc(?:bank|first|firstbank)?|indus(?:ind)?|federal|fbl|fam|slice|slc|"
    r"jupiteraxis|naviaxis|superyes|freecharge|ikwik|airtel|postbank|pnb|boi|barodampay|cnrb|canara|unionbank(?:ofindia)?|"
    r"uboi|indianbank|aubank|rbl|dbs|hsbc|sc|citi|timecosmos|tapicici|cred|jio|bpunity|mbk|mk|pz|pingpay|trans|axisbank"
)

INDIC = {0x0966 + d: str(d) for d in range(10)}  # Devanagari digits
# 98765 43210, 987-654-3210 and 9876 543 210 as well as the plain ten digits, with or without +91 or 0.
MOBILE = re.compile(
    r"(?<![\w.])(?:\+?91[ -]?|0)?([6-9](?:\d{9}|\d{4}[ -]\d{5}|\d\d[ -]\d{3}[ -]\d{4}|\d{3}[ -]\d{3}[ -]\d{3}))(?!\d)"
)
GLUED_MOBILE = re.compile(r"(?<=[A-Za-z_])([6-9]\d{9})(?!\d)")
# Nine digits or more together, or 4-4-4 and 4-4-4-4 as printed on Aadhaar and cards.
LONG = re.compile(r"(?<!\d)(?<!\d[.,])(?:\d{9,}|\d{4}([ -])\d{4}\1\d{4}(?:\1\d{4})?)(?!\d)")
UPI = re.compile(rf"(?<![\w.+-])([A-Za-z0-9][\w.-]{{1,}})\s?@\s?({UPI_HANDLES}|examplebank)(?![\w-]|\.\w)", re.I)
# On a line about UPI any handle counts, known or cut short: statements break IDs across lines.
UPI_ANY = re.compile(r"(?<![\w.+-])([A-Za-z0-9][\w.-]{1,})@([A-Za-z]{2,})(?![\w-]|\.\w)")
UPI_LINE = re.compile(r"(?<![A-Za-z])(?:UPI|VPA)(?![A-Za-z])", re.I)
EMAIL = re.compile(r"[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,})\b")
PAN = re.compile(r"(?<![A-Za-z0-9])[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z](?![A-Za-z0-9])")
ACCOUNT_WORDS = re.compile(
    r"a/?c\b|acc(?:oun)?t\b|folio|ref(?:erence)?\b|\brrn\b|\butr\b|customer|crn\b|imps|neft|upi", re.I
)
OK_EMAIL = re.compile(r"(?:^|\.)(?:users\.noreply\.github\.com|example(?:\.(?:com|org|net|in))?|test|invalid)$", re.I)
TRAILER = re.compile(r"^(?:co-authored-by|signed-off-by|reviewed-by):.*", re.I)
# Not about a person: links (a number in a path is a document ID), CI run numbers, toll-free lines.
NOT_PERSONAL = re.compile(
    r"https?://(?!wa\.me|api\.whatsapp)[^\s?#)\"']+|\bruns?[ /]\d+|(?<!\d)18[06]0[ -]?\d{3}[ -]?\d{4}(?!\d)"
)
OK_EMAIL_FULL = {"noreply@anthropic.com", "git@github.com", "noreply@github.com"}


def mask(value: str) -> str:
    """Enough to find it in the file, not enough to identify anyone."""
    return f"{value[:1]}{'•' * 5} ({len(value)} characters)"


def looks_invented(digits: str) -> bool:
    """A run no real number is likely to have: 12345678 or 98765432 in order, or five zeros or
    eight of one digit in a row. Leading zeros don't count, because banks pad with them."""
    d = digits.lstrip("0")
    if len(d) < 9:
        return True
    return bool(re.search(r"0{5}|(\d)\1{7}|12345678|98765432", d))


def scan_line(line: str) -> list[tuple[str, str]]:
    """(kind, masked value) for each personal-looking value in one line."""
    line = NOT_PERSONAL.sub(" ", TRAILER.sub("", line.translate(INDIC)))
    found: list[tuple[str, str]] = []
    taken: list[tuple[int, int]] = []

    def add(kind: str, m: re.Match[str]) -> None:
        if not any(m.start() < e and s < m.end() for s, e in taken):
            taken.append(m.span())
            found.append((kind, mask(m.group(0).strip())))

    for m in [*UPI.finditer(line), *(UPI_ANY.finditer(line) if UPI_LINE.search(line) else ())]:
        local, handle = m.group(1).lower(), m.group(2).lower()
        digits = re.sub(r"\D", "", local)
        if handle in MADE_UP_HANDLES or local in MADE_UP_UPI | GENERIC_UPI | BRANDS or digits in MADE_UP_MOBILES:
            continue
        # Bank narrations glue the payee's name on: UPI-ASHA RAO-ASHA@OKSBI, UPI-SWIGGY-SWIGGY@AXIS
        if local.rsplit("-", 1)[-1] in MADE_UP_UPI | GENERIC_UPI | BRANDS:
            continue
        if set(re.split(r"[-._]", local)) <= BRANDS | GENERIC_UPI:
            continue
        add("UPI ID", m)
    for m in EMAIL.finditer(line):
        if not OK_EMAIL.search(m.group(1)) and m.group(0).lower() not in OK_EMAIL_FULL:
            add("email address", m)
    for m in PAN.finditer(line):
        if m.group(0) != "ABCPE1234F":
            add("PAN", m)
    for pattern in (MOBILE, GLUED_MOBILE):
        for m in pattern.finditer(line):
            digits = re.sub(r"\D", "", m.group(1))
            if re.fullmatch(r"\d+000[ -]\d+000", m.group(1)):
                continue  # a range, such as 60000-70000
            if digits not in MADE_UP_MOBILES and not looks_invented(digits):
                add("mobile number", m)
    for m in LONG.finditer(line):
        digits = re.sub(r"\D", "", m.group(0))
        if m.group(1) and all(g.endswith("00") for g in re.split(r"[ -]", m.group(0))):
            continue  # a list of round numbers
        # 9 and 10 digits are often amounts in paise or IDs, so they need an account word beside them.
        if len(digits) <= 10 and not ACCOUNT_WORDS.search(line):
            continue
        if digits[-10:] in MADE_UP_MOBILES or looks_invented(digits):
            continue
        add("account or reference number", m)
    return found


def git(*args: str) -> str:
    r = subprocess.run(["git", *args], capture_output=True)
    if r.returncode:
        raise RuntimeError(f"git {args[0]} failed: {r.stderr.decode('utf-8', 'replace').strip()}")
    return r.stdout.decode("utf-8", "replace")


def scan_text(text: str, where: str) -> list[str]:
    return [f"{where}:{n}: {kind} {v}" for n, line in enumerate(text.splitlines(), 1) for kind, v in scan_line(line)]


def scan_commit(sha: str) -> list[str]:
    short = sha[:8]
    errs = scan_text(git("show", "-s", "--format=%B", sha), f"{short} commit message")
    # --cc: for a merge, only lines that are in neither parent, since each parent is scanned itself.
    patch = git(
        "-c", "core.quotePath=false", "show", "--format=", "--cc", "-U0", "--no-renames", "--no-color",
        "--no-ext-diff", "--no-textconv", "--text", "--src-prefix=a/", "--dst-prefix=b/", sha,
    )  # fmt: skip
    path, line_no, parents, in_hunk = "?", 0, 1, False
    for raw in patch.split("\n"):
        if raw.startswith("diff --"):
            in_hunk = False
        elif not in_hunk and raw.startswith("+++ "):
            path = raw[4:].strip().removeprefix("b/")
            if path != "/dev/null":
                errs += [f"{short} file name {path_shown(path)}: {k} {v}" for k, v in scan_line(path)]
                if path.lower().endswith(FORBIDDEN_FILES):
                    errs.append(f"{short} {path_shown(path)}: statements, spreadsheets and archives can't be pushed")
        elif m := re.match(r"(@@+) .*?\+(\d+)(?:,\d+)? @@", raw):
            in_hunk, parents, line_no = True, len(m.group(1)) - 1, int(m.group(2))
        elif in_hunk:
            mark = raw[:parents]
            if mark == "+" * parents and not is_binary(raw):
                errs += [f"{short} {path_shown(path)}:{line_no}: {k} {v}" for k, v in scan_line(raw[parents:])]
            if "-" not in mark:
                line_no += 1
    return errs


def path_shown(path: str) -> str:
    return "(name hidden)" if scan_line(path) else path


def is_binary(line: str) -> bool:
    return "\0" in line or line.count("\ufffd") > 2


def new_commits(refs: Iterable[str], remote: str) -> Iterator[tuple[str, list[str]]]:
    """For each pushed ref: a label and the commits the remote doesn't have yet."""
    for row in refs:
        parts = row.split()
        if len(parts) != 4 or parts[1] == ZERO[: len(parts[1])]:
            continue  # a deletion publishes nothing
        _, local_sha, remote_ref, remote_sha = parts
        args = ["rev-list", local_sha, "--not", f"--remotes={remote}"]
        if set(remote_sha) != {"0"} and known(remote_sha):
            args.append(remote_sha)
        yield remote_ref, git(*args).split()
        if git("cat-file", "-t", local_sha).strip() == "tag":
            yield remote_ref + "\n" + git("cat-file", "-p", local_sha).split("\n\n", 1)[-1], []


def known(sha: str) -> bool:
    return subprocess.run(["git", "cat-file", "-e", sha], capture_output=True).returncode == 0


def main(argv: list[str]) -> int:
    errs: list[str] = []
    count, unit = 0, "commit(s)"
    if argv[:1] == ["--pre-push"] and len(argv) == 2:
        seen: set[str] = set()
        for label, shas in new_commits(sys.stdin.read().splitlines(), argv[1]):
            errs += scan_text(label, "branch or tag name")
            for sha in shas:
                if sha not in seen:
                    seen.add(sha)
                    errs += scan_commit(sha)
        count = len(seen)
    elif argv[:1] == ["--range"] and len(argv) == 2:
        shas = git("rev-list", argv[1], "--").split()
        count = len(shas)
        for sha in shas:
            errs += scan_commit(sha)
    elif argv == ["--history"]:
        shas = git("rev-list", "--all").split()
        count = len(shas)
        for sha in shas:
            errs += scan_commit(sha)
    elif argv[:1] == ["--text"] and len(argv) == 2:
        text = sys.stdin.read() if argv[1] == "-" else open(argv[1], encoding="utf-8").read()
        count, unit = len(text.splitlines()), "line(s) of text"
        errs += scan_text(text, "text")
    else:
        print(__doc__, file=sys.stderr)
        return 2
    for e in errs:
        print(f"  {e}", file=sys.stderr)
    print(f"Personal data check: {count} {unit}, {len(errs)} problem(s)", file=sys.stderr)
    if errs:
        print(
            "Blocked. Replace each value with a made-up one (the accepted forms are at the top of\n"
            "scripts/scan_personal_data.py), then rewrite the commit that added it: a later commit\n"
            "that removes it still publishes the old one. Don't use --no-verify.",
            file=sys.stderr,
        )
    return 1 if errs else 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except (RuntimeError, OSError) as e:
        print(f"Personal data check could not run, so the push is blocked: {e}", file=sys.stderr)
        sys.exit(2)
