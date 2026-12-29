"""Read a fund house's monthly portfolio workbook into {fund, date, stock weights} (D-184).

Each house lays its file out differently, so nothing is assumed about columns: the header row is found by its words, every
row is scaled by the printed grand total, and a fund is kept only if its rows add up to 100% (within 0.5). A fund that
doesn't add up, or whose layout isn't understood, is left out; the app then says "Not checked yet". Nothing is guessed.
"""
import datetime as dt
import re
from collections import defaultdict

ISIN = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}[0-9]$")
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
# a futures or options row: "HDFC Bank Ltd. DEC 2026", "Nifty 29-Dec-26 Future"
DERIVATIVE = re.compile(r"\b(" + "|".join(MONTHS) + r")[a-z]*[ -]?'?(20)?\d\d\b|futures?\b|covered call|\boptions?\b", re.I)
# some houses print the share's own ISIN on its futures row, so a share's name that ends in a month and year is a futures row too
SHARE_FUTURE = re.compile(r"\b(" + "|".join(MONTHS) + r")[a-z]*[ -]?'?(20)?\d\d( *-? *futures?)?$|- *futures?$|\boptions?$|covered call", re.I)
NOT_A_SHARE = re.compile(r"\brepo\b|treps|\bgold\b(?! fin)|\bsilver\b|\betf\b|\bfund\b|treasury", re.I)  # foreign codes don't say what they are
HEDGE_LIMIT = 5.0  # % of the fund sold forward above which its stocks overstate where the money is
TOLERANCE = 0.5


def number(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        s = v.replace(",", "").replace("%", "").strip()
        if re.fullmatch(r"\(?-?\d+(\.\d+)?\)?", s):
            return -float(s.strip("()-")) if s[0] in "(-" else float(s)
    return None


def _flat(c):
    return re.sub(r"\s+", " ", str(c if c is not None else "")).strip()


def _is_weight(h):
    return re.search(r"%\s*(to|of)|to\s*(nav|net|aum)|% ?age", h)


PLAN = "direct|regular|growth|plan|option|idcw|dividend|payout|reinvestment|cumulative|bonus|demat|non|daily|weekly|monthly|quarterly|yearly|annual|of|and"


def fund_key(name):
    """One spelling for a fund. The phone has the same rule (fundKey in packages/core/src/portfolio/fundName.ts)."""
    keep = lambda m: f" {m[1]} " if re.search(r"\bplan\b", m[1]) and not re.match(r"\s*(formerly|erstwhile|ex\b)", m[1]) else " "
    s = re.sub(r"\(([^)]*)\)?", keep, name.lower())
    s = re.sub(r"\bprudential\b", "pru", s.replace("&", " and "))
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    while m := re.search(f" ({PLAN})$", s):
        s = s[: m.start()]
    s = re.sub(r" (direct|regular)( plan)?(?= )", "", s)
    s = re.sub(r"\bfund of funds?\b", "fof", s)
    return re.sub(r"\b(fund|scheme|the)\b", "", s).replace(" ", "")


def old_names(name):
    return [m.strip() for m in re.findall(r"\(\s*(?:formerly|erstwhile|ex\b)(?:\s+known\s+as)?\s*:?\s*([^)]+)\)?", name, re.I)]


def portfolio_date(rows):
    """The 'as on' date above the table, whichever way it is written."""
    for r in rows:
        for c in r:
            if isinstance(c, (dt.datetime, dt.date)):
                return c.strftime("%Y-%m-%d")
            t, mon = _flat(c), "(" + "|".join(MONTHS) + ")"
            if m := re.search(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?[ -]{mon}[a-z]*[ ,-]+(\d{{4}}|\d{{2}})\b", t, re.I):
                d, name, y = m.groups()
            elif m := re.search(rf"\b{mon}[a-z]*\.? (\d{{1,2}})(?:st|nd|rd|th)? ?, ?(\d{{4}})", t, re.I):
                name, d, y = m.groups()
            else:
                continue
            return f"{int(y) % 100 + 2000}-{MONTHS.index(name.lower()) + 1:02d}-{int(d):02d}"
    return None


def fund_name(rows):
    """The scheme's own name from the lines above the table, with '(formerly …)' kept and descriptions dropped."""
    for r in rows:
        for c in r:
            t = re.sub(r"^(monthly )?(portfolio|scheme name)( statement)?( of)?\s*:?\s*", "", _flat(c), flags=re.I)
            t = re.split(r"\s+(?:\d+ Days )?as (?:on|at)\b", t, flags=re.I)[0]
            t = re.split(r"[(\[]?\bAn? open", t, flags=re.I)[0]
            t = re.sub(r"\(\s*(?!formerly|erstwhile|ex\b|[^)]*\bplan\b)[^)]*\)?", "", t, flags=re.I).strip(" -:(")
            if len(t) > 110 or re.search(r"mutual fund$|limited|asset management|back to|index$|investment manager", t, re.I):
                continue
            if re.search(r"\b(fund|fof|etf|scheme|plan|bees)\b", t, re.I) and len(t.split()) >= 2:
                return t
    return None


def _short(row):
    """A sold (short) futures row: it says so, or its quantity or value is negative."""
    return any(_flat(c).lower() == "short" or (number(c) or 0) < 0 for c in row)


def short_below(rows, wc):
    """Shares sold forward that some houses list under the grand total, not in the table: how much of the fund they cover."""
    total, inside = 0.0, False
    for r in rows:
        text = " ".join(_flat(c) for c in r if isinstance(c, str)).strip()
        if re.search("total hedged exposure", text, re.I):
            return max((abs(number(c)) for c in r if number(c) is not None), default=0.0)
        if re.match(r"details of stock futures?|derivatives$|(stock|index)( / index)? futures$", text, re.I):
            inside = True
        elif re.match(r"notes?\b|\(?\d+[.)]|plan|.*\btotal\b", text, re.I):
            if inside:
                break
        elif inside and len(r) > wc and text and number(r[wc]) is not None and _short(r):
            total += abs(number(r[wc]))
    return total


def read_sheet(rows):
    """One fund, or None when the sheet isn't a portfolio. `why` is set when the fund must be left out."""
    head = next((i for i, r in enumerate(rows[:40]) if any("isin" in _flat(c).lower() for c in r) and any(_is_weight(_flat(c).lower()) for c in r)), None)
    if head is None:
        return None
    cols = [_flat(c).lower() for c in rows[head]]
    ic = next(i for i, c in enumerate(cols) if "isin" in c)
    wc = next(i for i, c in enumerate(cols) if _is_weight(c))
    nc = next((i for i, c in enumerate(cols) if i != ic and re.search("name|instrument|issuer|company", c)), None)
    vc = next((i for i, c in enumerate(cols) if re.search("market|fair value|exposure", c)), None)
    out = {"name": fund_name(rows[:head]), "asOf": portfolio_date(rows[:head]), "why": None, "weights": {}, "names": {}}

    items, grand, section, arbitrage, end = [], None, "", False, len(rows)
    for n, r in enumerate(rows[head + 1:], head + 1):
        if len(r) <= max(ic, wc):
            continue
        code, w = _flat(r[ic]), number(r[wc])
        name = " ".join(_flat(c) for j, c in enumerate(r[:wc]) if isinstance(c, str) and c.strip() and j != ic)
        text = " ".join(_flat(c) for c in r if isinstance(c, str))
        value = number(r[vc]) if vc is not None else None
        isin = bool(ISIN.match(code))
        if w is not None and re.search(r"grand\s*total|total net assets", text, re.I):
            grand, end = w, n
            break
        if not isin and w is None and not (value and name):
            if name:
                section = name
                if name.lower() == "arbitrage":
                    arbitrage = True
                elif re.match(r"\(?[a-z]\)", name):
                    arbitrage = False
            continue
        if not isin and re.search("total", text, re.I):
            continue
        if isin or name:
            share_row = isin and (code[7:9] == "01" or not code.startswith("IN"))
            deriv = bool(SHARE_FUTURE.search(name)) if share_row else not isin and bool(DERIVATIVE.search(name))
            deriv = deriv or ((not isin or share_row) and bool(re.search("futures|derivativ", section, re.I)) and not re.search("margin|repo|current|receiv", name, re.I))
            items.append({"isin": code if isin else None, "name": name or code, "company": nc is not None and _flat(r[nc]) or name, "w": w or 0.0, "deriv": deriv, "short": _short(r), "value": value or 0, "arb": arbitrage})

    # some houses print a heading's subtotal in the same column as its rows: drop a heading whose rupee value is the sum below it
    parents = set()
    for i in range(len(items) - 1, -1, -1):
        if items[i]["isin"] or not items[i]["value"]:
            continue
        below = 0
        for j in range(i + 1, len(items)):
            if j in parents:
                continue
            below += items[j]["value"]
            if abs(below - items[i]["value"]) < 0.25:
                parents.add(i)
                break
    kept = [x for i, x in enumerate(items) if i not in parents]
    def check(xs):
        scale = 100 / (grand or (100.0 if sum(abs(x["w"]) for x in xs) > 3 else 1.0))
        return scale, min(abs(sum(x["w"] for x in xs) * scale - 100), abs(sum(x["w"] for x in xs if not x["deriv"]) * scale - 100))
    # only drop headings when that is what makes the fund add up
    scale, off = check(items)
    if off > TOLERANCE and parents:
        items = kept
        scale, off = check(items)

    if not out["name"] or not out["asOf"]:
        out["why"] = "no name or date"
    elif off > TOLERANCE:
        out["why"] = f"adds up to {100 - off:.1f} or {100 + off:.1f}, not 100"
    elif sum(abs(x["w"]) for x in items if x["deriv"] and x["short"]) * scale + short_below(rows[end + 1:], wc) * 100 / (grand or 100) > HEDGE_LIMIT:
        out["why"] = "hedged"  # bought futures are not a problem: the shares it holds are still really held
    weights = defaultdict(float)
    for x in items:
        c = x["isin"]
        share = c and not NOT_A_SHARE.search(x["name"]) and ((c[:3] in ("INE", "IN9") and c[7:9] == "01") or not c.startswith("IN"))
        if share and not x["deriv"] and not x["arb"] and x["w"] > 0:
            # one company, one id: a share's code changes after a split, and partly paid shares have their own
            c = "INE" + c[3:7] if c.startswith("IN") else c
            weights[c] += x["w"] * scale
            out["names"][c] = x["company"]
    out["weights"] = {c: round(w, 2) for c, w in weights.items() if w >= 0.005}
    return out
