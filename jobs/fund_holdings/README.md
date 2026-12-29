# Fund holdings (D-184)

Builds the list behind the X-ray's overlap card: what each mutual fund holds. The same list goes to every phone.

**Each month, after the 10th** (SEBI gives fund houses 10 days):
1. Download each house's monthly portfolio file (xls, xlsx or zip) into `DIR/<house>/`, outside this repo. The links are found by hand for now.
2. `pip install -r requirements.txt`, then `python build.py DIR --previous last.json --out book.json`. Read the "left out" lines.
3. `python build.py DIR --previous last.json --push` stores it (needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and the table from `supabase/migrations/20261229_fund_holdings.sql`).

**What it refuses:** a fund that doesn't add up to 100% (±0.5), has no name or date, or sells more than 5% of itself forward. If more than a fifth of the funds go missing, nothing is saved. A layout change therefore drops funds instead of showing wrong numbers; a wrong weight that still adds up to 100 would get through.

**Never commit** the fund houses' files or the finished list: this repo is public and some houses limit reuse.
