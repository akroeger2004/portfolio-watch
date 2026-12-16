"""Nightly build: fetch every source, compute the screener fields, write the site's data files.

    python -m pw.build                      # full run, writes site/data and state/
    python -m pw.build --limit 300          # quick test on the first 300 stocks

Each step can fail without stopping the others; status.json records what happened. Nothing here
knows your holdings: the site reads them from your browser and looks them up in these files.
"""
import argparse
import datetime as dt
import json
import math
import os
import time
from pathlib import Path

from . import calc, calendars, fundamentals, macro, net, universe

COLS = [
    "t", "n", "type", "sec", "ind", "ctry", "exch", "idx", "mcap", "price", "chg", "vol", "avgvol", "relvol",
    "pe", "fpe", "peg", "ps", "pb", "evebitda", "divy", "payout", "eps", "feps", "epsg", "revg",
    "gm", "om", "npm", "roe", "roa", "de", "cr", "shortf", "insown", "instown",
    "rec", "recn", "target", "upside",
    "pw", "pm", "pq", "ph", "pytd", "py", "p2y",
    "rsi", "s20", "s50", "s200", "h52", "l52", "dd", "vol1m", "beta", "beta5", "gap", "streak",
    "gc", "dc", "nh", "nl", "earn", "earnt", "er", "aum", "yld", "ipo", "emp", "fd",
]
MIN_ETF_VOLUME = 20000


def et_today():
    """Today's date in New York (close enough: UTC minus five hours)."""
    return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)).date().isoformat()


def rnd(x, nd=2):
    if x is None or isinstance(x, bool):
        return x
    if isinstance(x, float):
        if math.isnan(x) or math.isinf(x):
            return None
        return int(round(x)) if nd == 0 else round(x, nd)
    return x


def price_round(x):
    if x is None:
        return None
    return rnd(x, 2 if abs(x) >= 1 else 4)


def load_json(path, default):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def day_of(ts, gmtoffset=0):
    return dt.datetime.fromtimestamp(ts + gmtoffset, dt.timezone.utc).date().isoformat()


class Run:
    def __init__(self, args):
        self.args = args
        self.out = Path(args.out)
        self.state = Path(args.state)
        self.start = time.time()
        self.deadline = self.start + args.minutes * 60
        self.today = et_today()
        self.steps = {}

    def log(self, msg):
        print(f"[{time.time() - self.start:6.0f}s] {msg}", flush=True)

    def step(self, name, fn, *a, **kw):
        t = time.time()
        try:
            result = fn(*a, **kw)
            self.steps[name] = {"ok": True, "seconds": round(time.time() - t, 1)}
            self.log(f"{name}: ok")
            return result
        except Exception as exc:  # noqa: BLE001 - one failed source must not stop the run
            self.steps[name] = {"ok": False, "seconds": round(time.time() - t, 1), "error": repr(exc)[:300]}
            self.log(f"{name}: FAILED {exc!r}")
            return None


def build(args):
    run = Run(args)
    log = run.log
    yahoo = net.Yahoo()
    st = run.state
    fund_store = load_json(st / "fundamentals.json", {})
    insider_store = load_json(st / "insiders.json", {})
    earn_store = load_json(st / "earnings.json", {})

    # ---- universe ----
    stocks = run.step("stocks", universe.fetch_stocks)
    if not stocks:
        raise SystemExit("No stock list: nothing to build")
    if args.limit:
        keep = sorted(stocks, key=lambda s: -(stocks[s]["mcap"] or 0))[:args.limit]
        stocks = {s: stocks[s] for s in keep}
    etf_names = run.step("etfs", universe.fetch_etfs) or {}
    sp500 = run.step("sp500", universe.fetch_sp500) or load_json(st / "sp500.json", {})
    ndx = run.step("nasdaq100", universe.fetch_nasdaq100) or load_json(st / "ndx.json", {})
    if args.limit:
        etf_names = {s: n for s, n in etf_names.items() if s in universe.CORE_ETFS}
    log(f"{len(stocks)} stocks, {len(etf_names)} ETFs listed, S&P 500 {len(sp500)}, Nasdaq-100 {len(ndx)}")

    # ---- quotes ----
    market_syms = list(universe.MARKET_SYMBOLS)
    quote_syms = list(stocks) + list(etf_names) + market_syms
    quotes = {q["symbol"]: q for q in (run.step("quotes", yahoo.quote, quote_syms) or [])}
    log(f"{len(quotes)} quotes")
    etfs = {}
    for s, name in etf_names.items():
        q = quotes.get(s) or {}
        if s in universe.CORE_ETFS or (q.get("averageDailyVolume3Month") or 0) >= MIN_ETF_VOLUME:
            etfs[s] = name
    log(f"{len(etfs)} ETFs kept (average volume of {MIN_ETF_VOLUME:,}+ shares, or a core ETF)")

    # ---- daily closes for two years ----
    spark_syms = ["SPY"] + [s for s in stocks if s != "SPY"] + [s for s in etfs if s != "SPY"] + market_syms
    failures = []
    spark = run.step("closes", yahoo.spark, spark_syms, "2y", on_error=lambda b, e: failures.append(repr(e)[:120])) or {}
    if failures:
        log(f"closes: {len(failures)} batches failed, first: {failures[0]}")
    if "SPY" not in spark:
        raise SystemExit("No S&P 500 (SPY) history: nothing to build")
    gmt = quotes.get("SPY", {}).get("gmtOffSetMilliseconds", -18000000) / 1000
    dates = sorted({day_of(ts, gmt) for ts in spark["SPY"][0]})
    spy_q = quotes.get("SPY") or {}
    if spy_q.get("regularMarketTime"):
        latest = day_of(spy_q["regularMarketTime"], gmt)
        if latest > dates[-1]:
            dates.append(latest)
    known = set(dates)
    series = {}
    for s, (ts, closes) in spark.items():
        q = quotes.get(s) or {}
        offset = q.get("gmtOffSetMilliseconds", gmt * 1000) / 1000
        by_day = {}
        for t, c in zip(ts, closes):
            if c is not None:
                by_day[day_of(t, offset)] = c
        # the newest daily bar often has no close yet: the quote's price is that day's close
        if q.get("regularMarketTime") and q.get("regularMarketPrice"):
            d = day_of(q["regularMarketTime"], offset)
            if d in known:
                by_day[d] = q["regularMarketPrice"]
        series[s] = by_day
    log(f"{len(series)} symbols with closes over {len(dates)} trading days ({dates[0]} to {dates[-1]})")
    bench = series["SPY"]
    tech = {}
    for s, by_day in series.items():
        ds = [d for d in dates if d in by_day]
        tech[s] = calc.technicals(ds, [by_day[d] for d in ds], bench if s != "SPY" else None)

    # ---- calendars and macro ----
    since = (dt.date.fromisoformat(run.today) - dt.timedelta(days=760)).isoformat()
    n = run.step("earnings calendar", calendars.update_earnings, earn_store, run.today,
                 budget=args.earnings_budget, log=log)
    log(f"earnings calendar: {n} days fetched, {len(earn_store.get('days', {}))} days stored")
    econ = run.step("economic calendar", calendars.fetch_econ, since, log=log) or load_json(st / "econ.json", [])
    fred = run.step("treasury yields", macro.fetch_fred, since, log=log) or {}
    fg = run.step("fear and greed", macro.fetch_fear_greed, since[:10])
    if fg:
        fg["fetched"] = run.today
    else:
        fg = load_json(st / "feargreed.json", None)
        if fg:
            fg["stale"] = True

    # ---- fundamentals (rotating) ----
    priority = set(sp500) | set(ndx) | set(universe.CORE_ETFS)
    fund_syms = list(stocks) + list(etfs)
    res = run.step("fundamentals", fundamentals.refresh, yahoo, fund_syms, set(etfs), fund_store, insider_store,
                   run.today, args.fund_budget, priority=priority, deadline=run.deadline - 120, log=log)
    if res:
        log(f"fundamentals: {res}; {sum(1 for s in fund_syms if s in fund_store)} of {len(fund_syms)} symbols have data")

    # ---- write ----
    earn_hist = calendars.earnings_by_symbol(earn_store)
    upcoming = calendars.upcoming_earnings(earn_store, run.today)
    next_earn = {}
    for sym, day, when, *_ in upcoming:
        next_earn.setdefault(sym, (day, when))

    rows = []
    for s in list(stocks) + list(etfs):
        rows.append(screener_row(s, stocks.get(s), etfs.get(s), quotes.get(s) or {}, tech.get(s) or {},
                                 fund_store.get(s) or {}, sp500, ndx, next_earn.get(s), run.today))
    write_json(run.out / "screener.json", {"asof": dates[-1], "built": utc_now(), "cols": COLS, "rows": rows})
    log(f"screener: {len(rows)} rows")

    write_hist(run.out / "hist", dates, series, stocks, etfs, earn_hist, insider_store, fund_store, run.today)
    write_json(run.out / "market.json", market_data(dates, series, tech, quotes, sp500, stocks, fred))
    if fg:
        write_json(run.out / "feargreed.json", fg)
    write_json(run.out / "calendar.json", {
        "today": run.today, "types": calendars.ECON, "econ": econ,
        "earnings": [[s, d, w, rnd(est), n, q] for s, d, w, est, n, q in upcoming],
    })
    write_json(run.out / "insiders.json", insider_feed(insider_store, run.today))
    write_json(run.out / "indexes.json", {"sp500": sp500, "ndx": ndx})
    status = {"built": utc_now(), "asof": dates[-1], "today": run.today, "seconds": round(time.time() - run.start),
              "steps": run.steps, "counts": {"stocks": len(stocks), "etfs": len(etfs), "closes": len(series),
                                              "fundamentals": sum(1 for s in fund_syms if s in fund_store)}}
    write_json(run.out / "status.json", status)

    # ---- state for the next run ----
    write_json(st / "fundamentals.json", fund_store)
    write_json(st / "insiders.json", insider_store)
    write_json(st / "earnings.json", earn_store)
    write_json(st / "econ.json", econ)
    write_json(st / "sp500.json", sp500)
    write_json(st / "ndx.json", ndx)
    if fg and not fg.get("stale"):
        write_json(st / "feargreed.json", fg)
    log(f"done in {time.time() - run.start:.0f}s")
    return status


def utc_now():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def screener_row(s, stock, etf_name, q, t, f, sp500, ndx, next_earn, today):
    is_etf = stock is None
    price = q.get("regularMarketPrice") or (stock or {}).get("price")
    vol, avgvol = q.get("regularMarketVolume"), q.get("averageDailyVolume3Month")
    open_, prev = q.get("regularMarketOpen"), q.get("regularMarketPreviousClose")
    target = f.get("target")
    divy = q.get("dividendYield")
    if divy is None and q.get("trailingAnnualDividendYield") is not None:
        divy = q["trailingAnnualDividendYield"] * 100
    h52 = q.get("fiftyTwoWeekHighChangePercent")
    l52 = q.get("fiftyTwoWeekLowChangePercent")
    earn = next_earn
    if not earn and q.get("earningsTimestamp"):
        d = day_of(q["earningsTimestamp"])
        if d >= today:
            earn = (d, "")
    idx = ("S" if s in sp500 else "") + ("N" if s in ndx else "")
    if is_etf:
        name = q.get("longName") or q.get("shortName") or etf_name
        sec, ind, ctry = "ETF", f.get("cat") or "Exchange traded fund", ""
        mcap = f.get("aum") or q.get("netAssets")
    else:
        name = stock["name"]
        sec = f.get("sector") or stock["sector"]
        ind = f.get("industry") or stock["industry"]
        ctry = f.get("country") or stock["country"]
        mcap = q.get("marketCap") or stock.get("mcap")
    v = {
        "t": s, "n": name, "type": "etf" if is_etf else "stock", "sec": sec, "ind": ind, "ctry": ctry,
        "exch": q.get("fullExchangeName"), "idx": idx or None, "mcap": rnd(mcap, 0),
        "price": price_round(price), "chg": rnd(q.get("regularMarketChangePercent") if q.get("regularMarketChangePercent") is not None else (stock or {}).get("chg")),
        "vol": vol, "avgvol": avgvol, "relvol": rnd(vol / avgvol) if vol and avgvol else None,
        "pe": rnd(q.get("trailingPE")), "fpe": rnd(q.get("forwardPE")), "peg": rnd(f.get("peg")), "ps": rnd(f.get("ps")),
        "pb": rnd(q.get("priceToBook")), "evebitda": rnd(f.get("evebitda")), "divy": rnd(divy), "payout": rnd(f.get("payout"), 1),
        "eps": rnd(q.get("epsTrailingTwelveMonths")), "feps": rnd(q.get("epsForward")),
        "epsg": rnd(f.get("epsg"), 1), "revg": rnd(f.get("revg"), 1), "gm": rnd(f.get("gm"), 1), "om": rnd(f.get("om"), 1),
        "npm": rnd(f.get("npm"), 1), "roe": rnd(f.get("roe"), 1), "roa": rnd(f.get("roa"), 1), "de": rnd(f.get("de")),
        "cr": rnd(f.get("cr")), "shortf": rnd(f.get("shortf")), "insown": rnd(f.get("insown"), 1), "instown": rnd(f.get("instown"), 1),
        "rec": rnd(f.get("rec")), "recn": f.get("recn"), "target": price_round(target),
        "upside": rnd((target / price - 1) * 100, 1) if target and price else None,
        "pw": rnd(t.get("pw")), "pm": rnd(t.get("pm")), "pq": rnd(t.get("pq")), "ph": rnd(t.get("ph")),
        "pytd": rnd(t.get("pytd")), "py": rnd(t.get("py")), "p2y": rnd(t.get("p2y")),
        "rsi": rnd(t.get("rsi"), 1), "s20": rnd(t.get("s20")), "s50": rnd(t.get("s50")), "s200": rnd(t.get("s200")),
        "h52": rnd(h52 * 100 if h52 is not None else t.get("h52c")), "l52": rnd(l52 * 100 if l52 is not None else t.get("l52c")),
        "dd": rnd(t.get("dd")), "vol1m": rnd(t.get("vol"), 1), "beta": rnd(t.get("beta")), "beta5": rnd(f.get("beta5")),
        "gap": rnd((open_ / prev - 1) * 100) if open_ and prev else None, "streak": t.get("streak"),
        "gc": t.get("gc"), "dc": t.get("dc"), "nh": t.get("nh"), "nl": t.get("nl"),
        "earn": earn[0] if earn else None, "earnt": (earn[1] or None) if earn else None,
        "er": rnd(f.get("er") if f.get("er") is not None else q.get("netExpenseRatio"), 3), "aum": rnd(f.get("aum") or q.get("netAssets"), 0),
        "yld": rnd(f.get("yield")), "ipo": (stock or {}).get("ipo"), "emp": f.get("employees"), "fd": f.get("t"),
    }
    return [v.get(c) for c in COLS]


def write_hist(folder, dates, series, stocks, etfs, earn_hist, insider_store, fund_store, today):
    """One small file per symbol: closes aligned to dates.json, past earnings, insider trades, ETF holdings."""
    folder.mkdir(parents=True, exist_ok=True)
    write_json(folder / "_dates.json", dates)
    for s, by_day in series.items():
        doc = {"c": [price_round(by_day.get(d)) for d in dates]}
        if s in stocks:
            if earn_hist.get(s):
                doc["e"] = [[d, w, rnd(eps), rnd(est)] for d, w, eps, est in earn_hist[s]]
            if insider_store.get(s):
                doc["i"] = insider_store[s][:40]
        f = fund_store.get(s) or {}
        if s in etfs and (f.get("holdings") or f.get("sectors")):
            doc["x"] = {"holdings": f.get("holdings") or [], "sectors": f.get("sectors") or {},
                        "stockPct": rnd(f.get("stockPct"), 1), "bondPct": rnd(f.get("bondPct"), 1)}
        if s in stocks and f.get("website"):
            doc["web"] = f["website"]
        write_json(folder / f"{s}.json", doc)


def market_data(dates, series, tech, quotes, sp500, stocks, fred):
    def aligned(s):
        by_day = series.get(s) or {}
        return [by_day.get(d) for d in dates]

    gauges = []
    for s, name in universe.MARKET_SYMBOLS.items():
        q = quotes.get(s) or {}
        t = tech.get(s) or {}
        closes = [c for c in aligned(s)[-130:] if c is not None]
        gauges.append({"s": s, "name": name, "price": price_round(q.get("regularMarketPrice")),
                       "chg": rnd(q.get("regularMarketChangePercent")), "pw": rnd(t.get("pw")), "pm": rnd(t.get("pm")),
                       "pytd": rnd(t.get("pytd")), "py": rnd(t.get("py")), "spark": [price_round(c) for c in closes]})
    spy = aligned("SPY")
    sectors = []
    for etf, name in universe.SECTOR_ETFS.items():
        t = tech.get(etf) or {}
        q = quotes.get(etf) or {}
        sectors.append({"etf": etf, "name": name, "chg": rnd(q.get("regularMarketChangePercent")),
                        **{k: rnd(t.get(k)) for k in ("pw", "pm", "pq", "ph", "pytd", "py")},
                        "rotation": calc.rotation(aligned(etf), spy, dates)})
    sp_series = [aligned(s) for s in sp500 if s in series]
    big = [aligned(s) for s, info in stocks.items() if s in series and (info.get("mcap") or 0) >= 3e8]
    days = 252
    breadth = {"dates": dates[-days:], "sp500": calc.breadth_history(sp_series, days),
               "all": calc.breadth_history(big, days), "counts": {"sp500": len(sp_series), "all": len(big)}}
    curve = {}
    for sid in macro.CURVE:
        pts = fred.get(sid) or []
        if pts:
            curve[sid] = pts
    return {"asof": dates[-1], "gauges": gauges, "sectors": sectors, "breadth": breadth,
            "spy": {"dates": dates, "c": [price_round(c) for c in spy]},
            "fred": {k: v[-520:] for k, v in fred.items()}, "fredNames": macro.FRED_SERIES, "curveIds": macro.CURVE}


def insider_feed(store, today, days=90, keep=2500):
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=days)).isoformat()
    rows = []
    for s, items in store.items():
        for x in items:
            if x["d"] >= since and x["kind"] in ("Buy", "Sale"):
                rows.append([s, x["d"], x["who"], x["rel"], x["kind"], x.get("shares"), x.get("value"), x.get("price")])
    rows.sort(key=lambda r: (r[1], r[6] or 0), reverse=True)
    return {"since": since, "rows": rows[:keep]}


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default="site/data")
    ap.add_argument("--state", default="state")
    ap.add_argument("--fund-budget", type=int, default=int(os.environ.get("FUND_BUDGET", 2000)))
    ap.add_argument("--earnings-budget", type=int, default=650)
    ap.add_argument("--minutes", type=float, default=45)
    ap.add_argument("--limit", type=int, default=0, help="only the N largest stocks (for testing)")
    build(ap.parse_args())


if __name__ == "__main__":
    main()
