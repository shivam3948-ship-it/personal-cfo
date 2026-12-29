"""Build the public fund list behind the X-ray's overlap card (D-184): what each fund holds, the same list for every phone.

  python build.py DIR --out book.json          DIR/<house>/*.xls, *.xlsx or *.zip, as downloaded from the fund houses
  python build.py DIR --previous old.json ...  a fund that can't be read this month keeps its last list, with its own date
  python build.py DIR --push                   also stores it in Supabase (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

The fund houses' files and the finished list never go in this repo (it is public; see D-184 on reuse terms).
"""
import argparse
import io
import json
import os
import re
import sys
import urllib.request
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from python_calamine import CalamineWorkbook

from reader import fund_key, old_names, read_sheet

MIN_SHARES = 5  # % of the fund in shares; below it there is nothing to compare
MAX_AGE_DAYS = 100  # a list older than this is dropped: better "Not checked yet" than a stale answer


def company(names):
    """One tidy name per company: "HDFC Bank Ltd. £" and "HDFC BANK LIMITED" both read "HDFC Bank"."""
    def tidy(n):
        n = re.sub(r"[£$@#^*~]+", " ", n)
        n = re.sub(r"\((?!i\b|india)[^)]*\)?", " ", n, flags=re.I)
        n = re.sub(r"\b(ltd|limited)\b\.?.*$", "", n, flags=re.I)
        return re.sub(r"\s+", " ", n).strip(" -.,|")
    seen = Counter(t for n in names if (t := tidy(n)))
    if not seen:
        return None
    mixed = {n: c for n, c in seen.items() if n != n.upper() or len(n) <= 5}  # NTPC, ITC and BSE are names, not shouting
    if mixed:
        return min(mixed, key=lambda n: (-mixed[n], len(n), n))
    n = min(seen, key=lambda n: (-seen[n], len(n), n))
    return " ".join(w if len(w) <= 3 or not w.isalpha() else w.capitalize() for w in n.split())


def books(path):
    if path.suffix.lower() == ".zip":
        with zipfile.ZipFile(path) as z:
            return [(f"{path.name}/{n}", z.read(n)) for n in z.namelist() if re.search(r"\.xlsx?$", n, re.I)]
    return [(path.name, path.read_bytes())]


def read_file(job):
    house, name, data = job
    try:
        wb = CalamineWorkbook.from_filelike(io.BytesIO(data))
        sheets = [(s, wb.get_sheet_by_name(s).to_python(skip_empty_area=False)) for s in wb.sheet_names]
    except Exception as e:  # one unreadable file must not stop the others
        return house, [(name, "", {"why": f"can't open: {type(e).__name__}"})]
    return house, [(name, s, read_sheet(rows)) for s, rows in sheets]


def build(folder, previous=None, today=None):
    jobs = [(p.parent.name, n, d) for p in sorted(Path(folder).glob("*/*")) if re.search(r"\.(xlsx?|zip)$", p.name, re.I) for n, d in books(p)]
    with ProcessPoolExecutor() as ex:
        read = list(ex.map(read_file, jobs, chunksize=4))
    funds, names, tally, dropped, others = {}, defaultdict(list), defaultdict(Counter), [], {}  # funds and others by fund_key
    for house, sheets in read:
        for file, sheet, f in sheets:
            if f is None:
                continue
            why, key = f["why"], fund_key(f.get("name") or "")
            if not why and sum(f["weights"].values()) < MIN_SHARES:
                tally[house]["read"] += 1
                others[key] = {"name": f["name"], "hedged": False}  # debt, gold or fund of funds: no shares to compare
                continue
            twin = funds.get(key)
            if not why and twin and twin["asOf"] == f["asOf"] and twin["w"] != f["weights"]:
                why = "two different portfolios under one name"
            if not why and key in others and others[key].get("clash"):
                why = "two different portfolios under one name"
            if why:
                tally[house]["left out"] += 1
                dropped.append((house, f.get("name") or f"{file} {sheet}".strip(), why))
                if key:
                    others[key] = {"name": f["name"], "hedged": why == "hedged", "clash": why.startswith("two")}
                continue
            tally[house]["read"] += 1
            if twin and twin["asOf"] >= f["asOf"]:
                continue
            funds[key] = {"name": f["name"], "asOf": f["asOf"], "w": f["weights"]}
            for code, n in f["names"].items():
                names[code].append(n)
    clash = [k for k, o in others.items() if k in funds and (o.get("clash") or o["hedged"])]
    for k in clash:
        del funds[k]
    kept, renamed = 0, {fund_key(o) for f in [*funds.values(), *others.values()] for o in old_names(f["name"])}
    for f in (previous or {}).get("funds", []):
        k = fund_key(f["name"])
        # hedged, clashing or renamed funds were read this month, so last month's list doesn't stand in for them
        if k in funds or k in renamed or (k in others and (others[k]["hedged"] or others[k].get("clash"))) or not fresh(f["asOf"], today):
            continue
        funds[k] = f
        kept += 1
        for code in f["w"]:
            if code not in names and previous["companies"].get(code):
                names[code].append(previous["companies"][code])
    funds = {k: f for k, f in funds.items() if fresh(f["asOf"], today)}
    used = {c for f in funds.values() for c in f["w"]}
    book = {"v": 1, "funds": sorted(funds.values(), key=lambda f: f["name"].lower()), "companies": {c: company(names[c]) or c for c in sorted(used)},
            "others": sorted(({"name": o["name"], "hedged": o["hedged"]} for k, o in others.items() if k not in funds), key=lambda o: o["name"].lower())}
    return book, {"tally": {h: dict(c) for h, c in tally.items()}, "dropped": dropped, "kept": kept}


def fresh(as_of, today=None):
    import datetime as dt
    now = dt.date.fromisoformat(today) if today else dt.date.today()
    return 0 <= (now - dt.date.fromisoformat(as_of)).days <= MAX_AGE_DAYS


def push(book):
    url, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    head = {"apikey": key, "content-type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"}
    if key.startswith("eyJ"):
        head["Authorization"] = f"Bearer {key}"
    body = json.dumps([{"id": "current", "body": book}]).encode()
    urllib.request.urlopen(urllib.request.Request(f"{url}/rest/v1/fund_holdings?on_conflict=id", body, head, method="POST"), timeout=60)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("folder")
    a.add_argument("--out")
    a.add_argument("--previous")
    a.add_argument("--push", action="store_true")
    a = a.parse_args()
    prev = json.loads(Path(a.previous).read_text()) if a.previous else None
    book, report = build(a.folder, prev)
    for h, c in sorted(report["tally"].items()):
        print(h, c)
    for h, n, why in report["dropped"]:
        print("  left out:", h, "|", n, "|", why)
    print(len(book["funds"]), "funds with shares,", report["kept"], "of them kept from the last list;", len(book["companies"]), "companies")
    if prev and len(book["funds"]) < 0.8 * len(prev["funds"]):
        sys.exit("More than a fifth of the funds went missing. Nothing saved; check the files first.")
    text = json.dumps(book, ensure_ascii=False, separators=(",", ":"))
    if a.out:
        Path(a.out).write_text(text)
    if a.push:
        push(book)
        print("stored")


if __name__ == "__main__":
    main()
