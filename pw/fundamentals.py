"""Company fundamentals, ETF details and insider trades from Yahoo's quoteSummary endpoint.

That endpoint answers one symbol per request, so the whole market cannot be refreshed every night.
Instead each run refreshes a budget of symbols, the ones never fetched first (index members before
the rest) and then the oldest, so every symbol is refreshed about once a week. Results are kept in
state/fundamentals.json and state/insiders.json between runs.
"""
import datetime as dt
import re
import time

STOCK_MODULES = ["financialData", "defaultKeyStatistics", "summaryDetail", "assetProfile", "insiderTransactions"]
ETF_MODULES = ["summaryDetail", "defaultKeyStatistics", "fundProfile", "topHoldings"]


def raw(d, key):
    """Yahoo wraps numbers as {'raw': 1.2, 'fmt': '1.20'}; return the number or None."""
    v = (d or {}).get(key)
    if isinstance(v, dict):
        v = v.get("raw")
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def pct100(v):
    return None if v is None else v * 100


def extract_stock(res):
    fd, ks, sd, ap = (res.get(k) or {} for k in ("financialData", "defaultKeyStatistics", "summaryDetail", "assetProfile"))
    de = raw(fd, "debtToEquity")
    return {
        "sector": ap.get("sector") or None,
        "industry": ap.get("industry") or None,
        "country": ap.get("country") or None,
        "employees": raw(ap, "fullTimeEmployees"),
        "website": ap.get("website") or None,
        "beta5": raw(ks, "beta") or raw(sd, "beta"),
        "ps": raw(sd, "priceToSalesTrailing12Months"),
        "peg": raw(ks, "pegRatio") or raw(ks, "trailingPegRatio"),
        "evebitda": raw(ks, "enterpriseToEbitda"),
        "evrev": raw(ks, "enterpriseToRevenue"),
        "ev": raw(ks, "enterpriseValue"),
        "gm": pct100(raw(fd, "grossMargins")),
        "om": pct100(raw(fd, "operatingMargins")),
        "npm": pct100(raw(fd, "profitMargins")),
        "roe": pct100(raw(fd, "returnOnEquity")),
        "roa": pct100(raw(fd, "returnOnAssets")),
        "revg": pct100(raw(fd, "revenueGrowth")),
        "epsg": pct100(raw(fd, "earningsGrowth")),
        "de": None if de is None else de / 100,  # Yahoo reports debt/equity in percent
        "cr": raw(fd, "currentRatio"),
        "qr": raw(fd, "quickRatio"),
        "rev": raw(fd, "totalRevenue"),
        "ebitda": raw(fd, "ebitda"),
        "fcf": raw(fd, "freeCashflow"),
        "cash": raw(fd, "totalCash"),
        "debt": raw(fd, "totalDebt"),
        "target": raw(fd, "targetMeanPrice"),
        "targetLo": raw(fd, "targetLowPrice"),
        "targetHi": raw(fd, "targetHighPrice"),
        "rec": raw(fd, "recommendationMean"),
        "recn": raw(fd, "numberOfAnalystOpinions"),
        "shortf": pct100(raw(ks, "shortPercentOfFloat")),
        "float": raw(ks, "floatShares"),
        "insown": pct100(raw(ks, "heldPercentInsiders")),
        "instown": pct100(raw(ks, "heldPercentInstitutions")),
        "payout": pct100(raw(sd, "payoutRatio")),
    }


def extract_etf(res):
    sd, ks, fp, th = (res.get(k) or {} for k in ("summaryDetail", "defaultKeyStatistics", "fundProfile", "topHoldings"))
    fees = fp.get("feesExpensesInvestment") or {}
    er = raw(fees, "annualReportExpenseRatio") or raw(ks, "annualReportExpenseRatio")
    holdings = []
    for h in th.get("holdings") or []:
        w = raw(h, "holdingPercent")
        if h.get("symbol") and w:
            holdings.append([h["symbol"], round(w * 100, 3)])
    sectors = {}
    for item in th.get("sectorWeightings") or []:
        for name, v in item.items():
            w = raw(item, name) if isinstance(v, dict) else v
            if isinstance(w, (int, float)) and w > 0:
                sectors[name] = round(w * 100, 2)
    return {
        "er": pct100(er),
        "aum": raw(sd, "totalAssets") or raw(ks, "totalAssets"),
        "yield": pct100(raw(sd, "yield")),
        "cat": fp.get("categoryName") or ks.get("category") or None,
        "family": fp.get("family") or ks.get("fundFamily") or None,
        "beta5": raw(ks, "beta3Year"),
        "holdings": holdings,
        "sectors": sectors,
        "stockPct": pct100(raw(th, "stockPosition")),
        "bondPct": pct100(raw(th, "bondPosition")),
    }


def insider_kind(text):
    t = (text or "").lower()
    if t.startswith("sale") or " sale" in t:
        return "Sale"
    if t.startswith("purchase") or "buy" in t:
        return "Buy"
    if "award" in t or "grant" in t:
        return "Award"
    if "exercise" in t or "conversion" in t:
        return "Option exercise"
    if "gift" in t:
        return "Gift"
    return "Other"


def extract_insiders(res, since):
    """Insider transactions on or after `since` (YYYY-MM-DD), newest first."""
    out = []
    for t in (res.get("insiderTransactions") or {}).get("transactions") or []:
        ts = raw(t, "startDate")
        if ts is None:
            continue
        day = dt.datetime.fromtimestamp(ts, dt.timezone.utc).date().isoformat()
        if day < since:
            continue
        text = (t.get("transactionText") or "").strip()
        kind = insider_kind(text)
        if kind not in ("Buy", "Sale", "Option exercise"):
            continue  # grants, awards and gifts are not trading decisions
        price = None
        m = re.search(r"price ([\d.]+)", text)
        if m:
            price = float(m.group(1))
        out.append({
            "d": day,
            "who": (t.get("filerName") or "").title(),
            "rel": t.get("filerRelation") or "",
            "kind": kind,
            "shares": raw(t, "shares"),
            "value": raw(t, "value"),
            "price": price,
            "own": t.get("ownership") or "",
        })
    out.sort(key=lambda x: x["d"], reverse=True)
    return out[:30]


def pick_due(symbols, store, budget, priority=frozenset()):
    """Symbols to refresh this run: never fetched first (priority ones first), then the oldest."""
    def key(s):
        rec = store.get(s)
        return (rec is not None, s not in priority, rec["t"] if rec else "", s)
    return sorted(symbols, key=key)[:budget]


def refresh(yahoo, symbols, etfs, fund_store, insider_store, today, budget, priority=frozenset(),
            pause=0.12, deadline=None, log=print):
    """Refresh up to `budget` symbols in place. Returns counts."""
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=365)).isoformat()
    done = failed = 0
    blocked = 0
    changes = []
    for sym in pick_due(symbols, fund_store, budget, priority):
        if deadline and time.time() > deadline:
            log("fundamentals: out of time")
            break
        is_etf = sym in etfs
        try:
            res = yahoo.summary(sym, ETF_MODULES if is_etf else STOCK_MODULES)
        except Exception as exc:  # noqa: BLE001
            failed += 1
            status = getattr(exc, "status", None)
            if status == 429:
                blocked += 1
                if blocked >= 3:
                    log("fundamentals: Yahoo is rate-limiting; stopping for today")
                    break
                time.sleep(30)
            elif status == 404:  # no data for this symbol: mark it so it waits a full cycle
                fund_store[sym] = {"t": today}
            continue
        rec = extract_etf(res) if is_etf else extract_stock(res)
        rec = {k: v for k, v in rec.items() if v not in (None, [], {})}
        rec["t"] = today
        change = analyst_change(fund_store.get(sym) or {}, rec, sym, today)
        if change:
            changes.append(change)
        fund_store[sym] = rec
        if not is_etf:
            insider_store[sym] = extract_insiders(res, since)
        done += 1
        time.sleep(pause)
    return {"refreshed": done, "failed": failed, "changes": changes}


def analyst_change(old, new, sym, today):
    """An analyst change log entry when the average rating moved 0.05+ or the average target 1%+."""
    if not old.get("t") or old.get("t") == today:
        return None
    r0, r1, t0, t1 = old.get("rec"), new.get("rec"), old.get("target"), new.get("target")
    moved_rating = r0 is not None and r1 is not None and abs(r1 - r0) >= 0.05
    moved_target = t0 and t1 and abs(t1 / t0 - 1) >= 0.01
    if not (moved_rating or moved_target):
        return None
    return {"d": today, "s": sym, "kind": "analyst", "rec0": r0, "rec1": r1, "tgt0": t0, "tgt1": t1,
            "n": new.get("recn"), "since": old.get("t")}
