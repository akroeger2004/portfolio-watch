"""Earnings dates (Nasdaq's earnings calendar) and economic release dates (BLS and the Fed).

Earnings: Nasdaq's calendar answers one date per request with every company reporting that day.
The pipeline keeps every day it has fetched in state/earnings.json, back to two years ago, so each
company's past report dates are known (for "how much does it usually move on earnings").

Economic releases: the BLS publishes past release dates (its news release archive) and the coming
schedule; the Fed's FOMC calendar page lists meeting dates for the current and nearby years.
"""
import datetime as dt
import re
import time

from . import net
from .universe import num, yahoo_symbol

TIME = {"time-after-hours": "amc", "time-pre-market": "bmo"}

ECON = {
    "cpi": {"name": "CPI inflation report", "short": "CPI", "time": "8:30 a.m. ET",
            "about": "Consumer prices. A hotter number than expected tends to push yields up and growth stocks down."},
    "empsit": {"name": "Jobs report", "short": "Jobs", "time": "8:30 a.m. ET",
               "about": "Payrolls and unemployment for the month, out on the first Friday most months."},
    "ppi": {"name": "PPI producer prices", "short": "PPI", "time": "8:30 a.m. ET",
            "about": "Prices businesses receive; an early read on inflation in the pipeline."},
    "fomc": {"name": "Fed rate decision (FOMC)", "short": "Fed", "time": "2:00 p.m. ET",
             "about": "The Federal Reserve's interest-rate decision and statement, then the chair's press conference."},
}


def weekdays(start, end):
    d, out = start, []
    while d <= end:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += dt.timedelta(days=1)
    return out


def parse_earnings_day(rows):
    out = []
    for r in rows or []:
        sym = (r.get("symbol") or "").strip()
        if not sym or not re.fullmatch(r"[A-Z.\-/]{1,7}", sym):
            continue
        n = num(r.get("noOfEsts"))
        out.append({
            "s": yahoo_symbol(sym),
            "time": TIME.get(r.get("time") or "", ""),
            "eps": num(r.get("eps")),
            "est": num(r.get("epsForecast")),
            "surprise": num(r.get("surprise")),
            "n": int(n) if n is not None else None,
            "q": (r.get("fiscalQuarterEnding") or "").strip(),
        })
    return out


def update_earnings(store, today, back_days=760, ahead_days=42, budget=650, pause=0.2, log=print):
    """Fetch the days the store lacks (newest first) and re-fetch the last week and every upcoming
    day, since companies confirm and move dates. Returns the number of days fetched."""
    t = dt.date.fromisoformat(today)
    days = store.setdefault("days", {})
    recent = weekdays(t - dt.timedelta(days=7), t + dt.timedelta(days=ahead_days))
    missing = [d for d in weekdays(t - dt.timedelta(days=back_days), t - dt.timedelta(days=8)) if d not in days]
    todo = recent + sorted(missing, reverse=True)
    fetched = failed = 0
    for day in todo[:budget]:
        try:
            j = net.get_json(net.NASDAQ_EARNINGS + day, retries=2)
        except Exception as exc:  # noqa: BLE001
            failed += 1
            if failed >= 10:
                log(f"earnings calendar: stopping after {failed} failures ({exc!r})")
                break
            continue
        days[day] = parse_earnings_day(((j or {}).get("data") or {}).get("rows"))
        fetched += 1
        time.sleep(pause)
    oldest = (t - dt.timedelta(days=back_days + 30)).isoformat()
    for day in [d for d in days if d < oldest]:
        del days[day]
    return fetched


def earnings_by_symbol(store):
    """{symbol: [[date, time, eps, estimate], ...]} oldest first."""
    out = {}
    for day in sorted(store.get("days", {})):
        for r in store["days"][day]:
            out.setdefault(r["s"], []).append([day, r["time"], r.get("eps"), r.get("est")])
    return out


def upcoming_earnings(store, today, days=42):
    end = (dt.date.fromisoformat(today) + dt.timedelta(days=days)).isoformat()
    out = []
    for day in sorted(store.get("days", {})):
        if today <= day <= end:
            for r in store["days"][day]:
                out.append([r["s"], day, r["time"], r.get("est"), r.get("n"), r.get("q")])
    return out


# ---- economic releases ----

def parse_bls_archive(html, name):
    """Past release dates from a BLS news release archive page (file names carry the date)."""
    dates = set()
    for mmddyyyy in re.findall(rf"archives/{name}_(\d{{8}})\.(?:htm|pdf)", html):
        try:
            dates.add(dt.date(int(mmddyyyy[4:]), int(mmddyyyy[:2]), int(mmddyyyy[2:4])).isoformat())
        except ValueError:
            continue
    return sorted(dates)


MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def parse_us_date(text):
    """'Nov. 10, 2026' / 'May 12, 2026' / 'Sept. 11, 2026' -> '2026-11-10'."""
    m = re.match(r"\s*([A-Za-z]+)\.?\s+(\d{1,2}),\s*(\d{4})", text)
    if not m or m.group(1)[:3].lower() not in MONTHS:
        return None
    return dt.date(int(m.group(3)), MONTHS[m.group(1)[:3].lower()], int(m.group(2))).isoformat()


def parse_bls_schedule(html):
    """Release dates from a BLS release schedule page (a table of reference month, date, time)."""
    out = []
    for cell in re.findall(r"<td>\s*([A-Z][a-z]+\.? \d{1,2}, \d{4})\s*</td>", html):
        d = parse_us_date(cell)
        if d:
            out.append(d)
    return sorted(set(out))


def parse_fomc(html):
    """FOMC statement dates (the last day of each scheduled meeting) from the Fed's calendar page."""
    out = []
    parts = re.split(r"(\d{4}) FOMC Meetings", html)
    for i in range(1, len(parts) - 1, 2):
        year, body = int(parts[i]), parts[i + 1]
        months = re.findall(r"fomc-meeting__month[^>]*>\s*<strong>([^<]+)</strong>", body)
        days = re.findall(r"fomc-meeting__date[^>]*>([^<]+)<", body)
        for month, day in zip(months, days):
            nums = [int(x) for x in re.findall(r"\d+", day)]
            if not nums:
                continue
            # a meeting across two months is labelled 'Apr/May' and '30-1': the statement is in May
            names = [x.strip()[:3].lower() for x in month.split("/")]
            if names[-1] not in MONTHS:
                continue
            mon = MONTHS[names[-1]]
            try:
                out.append(dt.date(year, mon, nums[-1]).isoformat())
            except ValueError:
                continue
    return sorted(set(out))


def fetch_econ(since, log=print):
    """[{type, date}] from `since` through every scheduled future date."""
    events = []
    for name in ("cpi", "empsit", "ppi"):
        dates = set()
        try:
            dates |= set(parse_bls_archive(net.get_text(net.BLS_ARCHIVE.format(name)), name))
        except Exception as exc:  # noqa: BLE001
            log(f"econ: {name} archive failed: {exc!r}")
        try:
            dates |= set(parse_bls_schedule(net.get_text(net.BLS_SCHEDULE.format(name))))
        except Exception as exc:  # noqa: BLE001
            log(f"econ: {name} schedule failed: {exc!r}")
        events += [{"type": name, "date": d} for d in sorted(dates) if d >= since]
    try:
        events += [{"type": "fomc", "date": d} for d in parse_fomc(net.get_text(net.FOMC_PAGE)) if d >= since]
    except Exception as exc:  # noqa: BLE001
        log(f"econ: FOMC calendar failed: {exc!r}")
    events.sort(key=lambda e: (e["date"], e["type"]))
    return events


# ---- dividends (Nasdaq's dividend calendar: one date per request, by ex-dividend date) ----

NASDAQ_DIVIDENDS = "https://api.nasdaq.com/api/calendar/dividends?date="
NASDAQ_IPOS = "https://api.nasdaq.com/api/ipo/calendar?date="


def us_date(text):
    """'12/15/2026' -> '2026-12-15'; anything else -> None."""
    m = re.fullmatch(r"\s*(\d{1,2})/(\d{1,2})/(\d{4})\s*", text or "")
    if not m:
        return None
    try:
        return dt.date(int(m.group(3)), int(m.group(1)), int(m.group(2))).isoformat()
    except ValueError:
        return None


def parse_dividend_day(rows):
    out = []
    for r in rows or []:
        sym = (r.get("symbol") or "").strip()
        if not sym or not re.fullmatch(r"[A-Z.\-/]{1,7}", sym):
            continue
        amt = r.get("dividend_Rate")
        out.append({
            "s": yahoo_symbol(sym),
            "ex": us_date(r.get("dividend_Ex_Date")),
            "pay": us_date(r.get("payment_Date")),
            "amt": float(amt) if isinstance(amt, (int, float)) else num(amt),
            "annual": num(r.get("indicated_Annual_Dividend")) if not isinstance(r.get("indicated_Annual_Dividend"), (int, float)) else float(r["indicated_Annual_Dividend"]),
        })
    return out


def update_dividends(store, today, back_days=400, ahead_days=45, budget=450, pause=0.2, log=print):
    """Same scheme as update_earnings: fill missing days, refresh the last week and what is ahead."""
    t = dt.date.fromisoformat(today)
    days = store.setdefault("days", {})
    recent = weekdays(t - dt.timedelta(days=7), t + dt.timedelta(days=ahead_days))
    missing = [d for d in weekdays(t - dt.timedelta(days=back_days), t - dt.timedelta(days=8)) if d not in days]
    fetched = failed = 0
    for day in (recent + sorted(missing, reverse=True))[:budget]:
        try:
            j = net.get_json(NASDAQ_DIVIDENDS + day, retries=2)
        except Exception as exc:  # noqa: BLE001
            failed += 1
            if failed >= 10:
                log(f"dividend calendar: stopping after {failed} failures ({exc!r})")
                break
            continue
        days[day] = parse_dividend_day((((j or {}).get("data") or {}).get("calendar") or {}).get("rows"))
        fetched += 1
        time.sleep(pause)
    oldest = (t - dt.timedelta(days=back_days + 30)).isoformat()
    for day in [d for d in days if d < oldest]:
        del days[day]
    return fetched


def dividends_by_symbol(store):
    """{symbol: [[ex date, amount, pay date], ...]} oldest first."""
    out = {}
    for day in sorted(store.get("days", {})):
        for r in store["days"][day]:
            out.setdefault(r["s"], []).append([r.get("ex") or day, r.get("amt"), r.get("pay")])
    return out


def upcoming_dividends(store, today, days=45):
    end = (dt.date.fromisoformat(today) + dt.timedelta(days=days)).isoformat()
    out = []
    for day in sorted(store.get("days", {})):
        if today <= day <= end:
            for r in store["days"][day]:
                out.append([r["s"], r.get("ex") or day, r.get("amt"), r.get("pay"), r.get("annual")])
    return out


# ---- IPOs ----

def parse_ipos(j):
    """Nasdaq's IPO calendar for one month -> [{s, name, exch, price, shares, value, date, status}]."""
    d = (j or {}).get("data") or {}
    out = []

    def rows(block):
        if not isinstance(block, dict):
            return []
        r = block.get("rows")
        if r is None and isinstance(block.get("upcomingTable"), dict):
            r = block["upcomingTable"].get("rows")
        return r or []

    for status, block in (("priced", d.get("priced")), ("upcoming", d.get("upcoming")), ("filed", d.get("filed"))):
        for r in rows(block):
            date = us_date(r.get("pricedDate") or r.get("expectedPriceDate") or r.get("filedDate") or "")
            out.append({
                "s": (r.get("proposedTickerSymbol") or "").strip(), "name": (r.get("companyName") or "").strip(),
                "exch": (r.get("proposedExchange") or "").strip(), "price": (r.get("proposedSharePrice") or "").strip(),
                "shares": num(r.get("sharesOffered")), "value": num(r.get("dollarValueOfSharesOffered")),
                "date": date, "status": status,
            })
    return out


def fetch_ipos(today, log=print):
    t = dt.date.fromisoformat(today)
    months = []
    for k in (-1, 0, 1):
        m = (t.month - 1 + k) % 12 + 1
        y = t.year + (t.month - 1 + k) // 12
        months.append(f"{y}-{m:02d}")
    out, seen = [], set()
    for ym in months:
        try:
            for x in parse_ipos(net.get_json(NASDAQ_IPOS + ym, retries=2)):
                key = (x["s"], x["name"], x["status"])
                if key not in seen:
                    seen.add(key)
                    out.append(x)
        except Exception as exc:  # noqa: BLE001
            log(f"ipo calendar {ym} failed: {exc!r}")
    out.sort(key=lambda x: (x["date"] or "9999", x["name"]))
    return out


def earnings_results(store, series, dates, today, days=75):
    """Reports in the last `days` days with EPS, estimate, surprise and the stock's move.
    series: {symbol: {date: close}}. Returns [[sym, date, time, eps, est, surprise %, move %], ...]."""
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=days)).isoformat()
    ix = {d: i for i, d in enumerate(dates)}
    out = []
    for day in sorted(store.get("days", {})):
        if not (since <= day < today):
            continue
        i = ix.get(day)
        if i is None:
            i = next((k for k, d in enumerate(dates) if d > day), None)
        for r in store["days"][day]:
            if r.get("eps") is None:
                continue
            by = series.get(r["s"])
            move = None
            if by and i is not None and i >= 1:
                def ret(k):
                    if k < 1 or k >= len(dates):
                        return None
                    a, b = by.get(dates[k - 1]), by.get(dates[k])
                    return (b / a - 1) * 100 if a and b else None
                r0, r1 = ret(i), ret(i + 1)
                if r["time"] == "amc":
                    move = r1
                elif r["time"] == "bmo":
                    move = r0
                else:
                    move = max((x for x in (r0, r1) if x is not None), key=abs, default=None)
            est = r.get("est")
            surprise = (r["eps"] - est) / abs(est) * 100 if est not in (None, 0) else None
            out.append([r["s"], day, r["time"], r["eps"], est, None if surprise is None else round(surprise, 1),
                        None if move is None else round(move, 2)])
    return out
