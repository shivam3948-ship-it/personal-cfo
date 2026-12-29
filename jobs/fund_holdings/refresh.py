"""The monthly refresh of the fund list (D-185): download, read, compare with the live list, save. Run by .github/workflows/fund-list.yml.

  python refresh.py --site URL             try it: everything except saving
  python refresh.py --site URL --save      save it through the site (only works from that workflow on main)
  python refresh.py --site URL --save --final   the month's last try: exits with an error if a fund house is still behind

A house we can't read keeps its last list, with its own date. If too many funds would go missing, nothing is saved.
"""
import argparse
import calendar
import datetime as dt
import json
import os
import sys
import tempfile
import urllib.error
import urllib.request
from collections import Counter

import build
import fetch

AUDIENCE = "munim-fund-list"  # the site accepts only a token made for this


def behind(book, end):
    """How many funds per house are still on an older month, by the first word of the fund's name."""
    old, every = Counter(), Counter()
    for f in book["funds"]:
        house = f["name"].split()[0].upper()
        every[house] += 1
        if f["asOf"][:7] < end.strftime("%Y-%m"):
            old[house] += 1
    return {h: (old[h], every[h]) for h in sorted(old)}


def problems(got, book, end):
    out = [f"{h}: {r['problem']}" for h, r in got.items() if r["problem"]]
    return out + [f"{h}: {o} of {n} funds are still on an older month" for h, (o, n) in behind(book, end).items() if o > 0.2 * n and h not in fetch.BY_HAND]


def live(site):
    req = urllib.request.Request(f"{site}/api/holdings", headers={"User-Agent": fetch.UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)["book"]


def token():
    """A short-lived signed note from GitHub saying which workflow is calling. There is no stored key."""
    url, bearer = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"], os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]
    req = urllib.request.Request(f"{url}&audience={AUDIENCE}", headers={"Authorization": f"Bearer {bearer}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["value"]


def save(site, book):
    body = json.dumps(book, ensure_ascii=False, separators=(",", ":")).encode()
    req = urllib.request.Request(f"{site}/api/holdings", body, {"Authorization": f"Bearer {token()}", "Content-Type": "application/json", "User-Agent": fetch.UA}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"The site refused the list ({e.code}): {e.read()[:300].decode('utf-8', 'replace')}. The old list stays.")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--site", required=True)
    a.add_argument("--month")
    a.add_argument("--save", action="store_true")
    a.add_argument("--final", action="store_true")
    a = a.parse_args()
    end = fetch.last_month_end(dt.date.today())
    if a.month:
        y, m = map(int, a.month.split("-"))
        end = dt.date(y, m, calendar.monthrange(y, m)[1])
    prev = live(a.site.rstrip("/"))
    with tempfile.TemporaryDirectory() as d:
        got = fetch.fetch(d, end)
        book, report = build.build(d, prev)
    lines = [f"Fund list for {end:%B %Y}: {len(book['funds'])} funds with shares, {report['kept']} of them kept from the last list ({len(prev['funds']) if prev else 0} funds)."]
    lines += [f"- {h}: {r['files']} files, {report['tally'].get(h, {}).get('read', 0)} funds read, {report['tally'].get(h, {}).get('left out', 0)} left out" for h, r in got.items()]
    late = problems(got, book, end)
    lines += ["", "Needs a look:"] + [f"- {p}" for p in late] if late else ["", "Every fund house the job reads is up to date."]
    lines += [f"By hand: {o} of {n} {h} funds are on an older month, because its site refuses automated visits." for h, (o, n) in behind(book, end).items() if h in fetch.BY_HAND]
    missing = bool(prev) and len(book["funds"]) < 0.8 * len(prev["funds"])
    empty = not any(r["files"] for r in got.values())
    if missing or empty:
        lines += ["", "Nothing saved: " + ("no files at all." if empty else "more than a fifth of the funds went missing.")]
    elif a.save:
        lines += ["", f"Saved {save(a.site.rstrip('/'), book)['funds']} funds."]
    else:
        lines += ["", "Trial run, nothing saved."]
    print("\n".join(lines))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write("\n".join(lines) + "\n")
    if missing or empty or (a.final and late):
        sys.exit(1)


if __name__ == "__main__":
    main()
