"""Find and download last month's portfolio files from each fund house (D-185).

  python fetch.py DIR                 the last month that has ended, into DIR/<house>/
  python fetch.py DIR --month 2026-11

Each house has its own small finder, because each publishes in its own way. A house that hasn't published yet, moved its
page or refuses us is reported and skipped: build.py then keeps that house's last list. We only read pages and files that
are open to everyone, one house at a time, and never answer an "are you a robot" check.
"""
import argparse
import calendar
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

UA = "Mozilla/5.0 (compatible; fund-list-refresh)"
MAX_FILE = 60_000_000
MONTH = list(calendar.month_name)


def get(url, data=None):
    """Bytes at a URL. Spaces and dashes such as – in file names are escaped; what is already escaped is left alone."""
    url = urllib.parse.quote(url, safe="%/:?=&,+@!$'()*;~#")
    head = {"User-Agent": UA, **({"Content-Type": "application/json; charset=utf-8"} if data else {})}
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data, head), timeout=90) as r:
                body = r.read(MAX_FILE + 1)
            if len(body) > MAX_FILE:
                raise ValueError("file too large")
            return body
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(3 * (attempt + 1))


def text(url, data=None):
    return html.unescape(get(url, data).decode("utf-8", "replace").replace("\\/", "/").replace("\\u0026", "&").replace("\\u0027", "'").replace("\\u003e", ">").replace("\\u003c", "<"))


def links(page, base):
    found = re.findall(r"""["'(]([^"'()<>\\]{4,400}?\.(?:xlsx?|zip)(?:\?[^"'()<>\\ ]*)?)["')\\]""", page, re.I)
    return list(dict.fromkeys(urllib.parse.urljoin(base, u.strip()) for u in found))


def pick(urls, *patterns):
    """Links whose readable name matches every pattern."""
    return [u for u in urls if all(re.search(p, urllib.parse.unquote(u), re.I) for p in patterns)]


def dated(end):
    """Ways houses write a month end in a file name: 30-november-2026, November_30_2026, 30-Nov-26."""
    mon, d, y = MONTH[end.month], end.day, end.year
    m = f"{mon[:3]}(?:{mon[3:]})?" if mon != "September" else "Sept?(?:ember)?"
    s = r"[ _,-]*"
    return rf"(?<!\d)(?:{d}(?:st|nd|rd|th)?{s}{m}{s}(?:{y}|{y % 100})|{m}{s}{d}{s}{y})(?!\d)"


def sbi(end):
    ask = {"FundId": 0, "PSYear": str(end.year), "PSMonth": MONTH[end.month], "PSFrequency": "Monthly"}
    site = "https://www.sbimf.com"
    return pick(links(text(site + "/ajaxcall/CMS/GetSchemePortfolioSheets", json.dumps(ask).encode()), site), "all-schemes-monthly-portfolio", f"{MONTH[end.month]}-{end.year}")[:1]


def icici(end):
    mon = MONTH[end.month]
    base = "https://www.icicipruamc.com/blob/downloads/Files/Monthly%20Portfolio%20Disclosures"
    return first_open(f"{base}/{end.year}/{folder}/Monthly-Portfolio-Disclosure-{mon}-{end.year}.zip" for folder in dict.fromkeys([mon[:3], mon, mon[:4]]))


def hdfc(end):
    page = "https://www.hdfcfund.com/statutory-disclosure/portfolio/monthly-portfolio"
    return pick(links(text(page), page), r"files\.hdfcfund\.com", r"/Monthly ", dated(end))


def nippon(end):
    page = "https://mf.nipponindiaim.com/investor-service/downloads/factsheet-portfolio-and-other-disclosures"
    return pick(links(text(page), page), r"NIMF-MONTHLY-PORTFOLIO", dated(end))[:1]


def kotak(end):
    mon, y = MONTH[end.month], end.year
    base = "https://vatseelabs-s3.kotakmf.com/FormsDownloads/Portfolios"
    folders = [f"Consolidated-{sebi}Portfolio-as-on-{when}" for when in (f"{mon}-{end.day},-{y}", f"{mon}-{y}") for sebi in ("SEBI-", "")]
    return first_open(f"{base}/{f}/ConsolidatedSEBIPortfolio{mon}{y}.xlsx" for f in folders)


def dsp(end):
    page = "https://www.dspim.com/mandatory-disclosures/portfolio-disclosures"
    m = MONTH[end.month]
    return pick(links(text(page), page), r"month-?end-portfolio", rf"{dated(end)}|{m[:3]}[a-z]*[-_ ]{end.day}[-_ ]{end.year}")[:1]


def motilal(end):
    site = "https://www.motilaloswalmf.com"
    rows = json.loads(get(site + "/content/aem-cloud-dept-backend-motilal-oswal/api/search-documents.json?year=&category=month%20end%20portfolio&month=&type=mf"))["results"]
    return [site + r["path"] for r in rows if re.search(rf"scheme portfolio details {MONTH[end.month]} {end.year}", r["path"].rsplit("/", 1)[-1], re.I)][:1]


def quant(end):
    site = "https://www.quantmutual.com"
    ask = "{id:'%d',cat:'MONTHLY PORTFOLIO - FUND - WISE',tab:'%d'}" % (end.month, end.year)
    return pick(links(text(site + "/statutorydisclosures.aspx/displaydisclouser2", ask.encode()), site), "/disclouser/", rf"_{MONTH[end.month][:3]}[a-z]*_{end.year}")  # dated by the last trading day, not the month end


def canara(end):
    """The page lists only ten files, whatever page you ask for, so its own search box is asked for each kind of fund too."""
    page = "https://www.canararobeco.com/documents/statutory-disclosures/scheme-dashboard/scheme-monthly-portfolio/"
    kinds, found = ["", "cap", "tax", "focus", "value", "consumption", "manufacturing", "banking", "balanced", "hybrid", "index", "opportunities"], {}
    for k in kinds:
        for u in pick(links(text(f"{page}?filteryear={end.year}&filtermonth={end.month:02d}" + (f"&search_query={k}" if k else "")), page), "/wp-content/uploads/", f"{MONTH[end.month]}-{end.year}"):
            found[u] = 1
    return list(found)


def ppfas(end):
    page = "https://amc.ppfas.com/downloads/portfolio-disclosure/"
    return pick(links(text(page), page), r"/PP[A-Z]+_PPFAS_Monthly_Portfolio_Report_", dated(end))


HOUSES = {f.__name__: f for f in (sbi, icici, hdfc, nippon, kotak, dsp, motilal, quant, canara, ppfas)}


def first_open(urls):
    """For houses with a fixed address: the first one that has a file behind it."""
    for u in urls:
        try:
            if get(u)[:2] in (b"PK", b"\xd0\xcf"):
                return [u]
        except urllib.error.HTTPError as e:
            if e.code not in (403, 404):  # an open file store answers 403 for a name that isn't there
                raise
    return []


def last_month_end(today):
    return today.replace(day=1) - dt.timedelta(days=1)


def fetch_house(name, end, out):
    urls = HOUSES[name](end)
    if not urls:
        return 0, "no file for this month yet, or its page changed"
    folder, bad = Path(out) / name, 0
    folder.mkdir(parents=True, exist_ok=True)
    for i, u in enumerate(urls):
        body = get(u)
        if body[:2] not in (b"PK", b"\xd0\xcf"):  # xlsx and zip, or old xls: anything else is an error page
            bad += 1
            continue
        end_of = re.search(r"\.(xlsx?|zip)", u, re.I).group(0).lower()
        (folder / f"{i:03d}{end_of}").write_bytes(body)
        time.sleep(0.3)
    return len(urls) - bad, f"{bad} of {len(urls)} files weren't spreadsheets" if bad else None


def fetch(out, end, houses=None):
    """{house: {"files": n, "problem": why or None}}. One house failing never stops the others."""
    def one(name):
        try:
            n, why = fetch_house(name, end, out)
        except Exception as e:
            n, why = 0, f"{type(e).__name__}: {e}"[:200]
        return name, {"files": n, "problem": why}
    with ThreadPoolExecutor(5) as ex:
        return dict(ex.map(one, houses or HOUSES))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("folder")
    a.add_argument("--month")
    a.add_argument("--only", nargs="*")
    a = a.parse_args()
    end = last_month_end(dt.date.today())
    if a.month:
        y, m = map(int, a.month.split("-"))
        end = dt.date(y, m, calendar.monthrange(y, m)[1])
    got = fetch(a.folder, end, a.only)
    for h, r in got.items():
        print(f"{h}: {r['files']} files" + (f", {r['problem']}" if r["problem"] else ""))
    if not any(r["files"] for r in got.values()):
        sys.exit("No files at all.")


if __name__ == "__main__":
    main()
