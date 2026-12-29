# Fund holdings (D-184)

Builds the list behind the X-ray's overlap card: what each mutual fund holds. The same list goes to every phone.

**Each month** the "Fund list" workflow (`.github/workflows/fund-list.yml`, D-185) runs `refresh.py` on the 11th and 16th: SEBI gives fund houses 10 days. `fetch.py` finds and downloads the files, `build.py` reads them, and the site saves the list after its own checks. A house that can't be read keeps its last list.

**If the 16th fails**, the run's summary names the fund house. Usually its page moved or its file has a new name: fix its finder in `fetch.py`. Pushing a `claude/` branch with a change here tries everything without saving. To try one house: `python fetch.py /tmp/x --only sbi`.

**HDFC isn't fetched:** its site refuses automated visits, and we don't disguise the job.

**By hand:** `pip install -r requirements.txt`, then `python refresh.py --site URL` for a trial, or `python build.py DIR --previous last.json --out book.json` on files you already have in `DIR/<house>/`, outside this repo. The table is in `supabase/migrations/20261229_fund_holdings.sql`.

**What it refuses:** a fund that doesn't add up to 100% (±0.5), has no name or date, or sells more than 5% of itself forward. If more than a fifth of the funds go missing, nothing is saved. A layout change therefore drops funds instead of showing wrong numbers; a wrong weight that still adds up to 100 would get through.

**Never commit** the fund houses' files or the finished list: this repo is public and some houses limit reuse.
