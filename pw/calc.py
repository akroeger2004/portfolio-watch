"""Indicators computed from daily closes. Pure functions: no network, no files."""
import math
from collections import deque

PERIODS = {"pw": 5, "pm": 21, "pq": 63, "ph": 126, "py": 252}  # trading days in a week, month, ...


def clean(dates, closes):
    """Drop days with no close."""
    pairs = [(d, c) for d, c in zip(dates, closes) if c is not None and c > 0]
    return [p[0] for p in pairs], [p[1] for p in pairs]


def pct(a, b):
    """Percent change from a to b."""
    if not a or b is None:
        return None
    return (b / a - 1) * 100


def perf(closes, n):
    return pct(closes[-1 - n], closes[-1]) if len(closes) > n else None


def perf_ytd(dates, closes):
    """From the last close of last year to the latest close."""
    year = dates[-1][:4]
    prev = [c for d, c in zip(dates, closes) if d[:4] < year]
    return pct(prev[-1], closes[-1]) if prev else None


def sma(closes, n):
    return sum(closes[-n:]) / n if len(closes) >= n else None


def sma_series(closes, n):
    out, s = [None] * len(closes), 0.0
    for i, c in enumerate(closes):
        s += c
        if i >= n:
            s -= closes[i - n]
        if i >= n - 1:
            out[i] = s / n
    return out


def rsi(closes, n=14):
    """Relative Strength Index with Wilder's smoothing (the usual 14-day RSI)."""
    if len(closes) <= n:
        return None
    gain = loss = 0.0
    for i in range(1, n + 1):
        d = closes[i] - closes[i - 1]
        gain, loss = gain + max(d, 0), loss + max(-d, 0)
    ag, al = gain / n, loss / n
    for i in range(n + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        ag = (ag * (n - 1) + max(d, 0)) / n
        al = (al * (n - 1) + max(-d, 0)) / n
    if al == 0:
        return 100.0 if ag > 0 else 50.0
    return 100 - 100 / (1 + ag / al)


def returns(closes):
    return [closes[i] / closes[i - 1] - 1 for i in range(1, len(closes))]


def volatility(closes, n=21):
    """Annualized standard deviation of the last n daily returns, in percent."""
    if len(closes) <= n:
        return None
    r = returns(closes[-n - 1:])
    m = sum(r) / len(r)
    var = sum((x - m) ** 2 for x in r) / (len(r) - 1)
    return math.sqrt(var * 252) * 100


def beta(by_date, bench_by_date, n=252):
    """Beta of daily returns against a benchmark over the last n common days."""
    common = sorted(set(by_date) & set(bench_by_date))[-(n + 1):]
    if len(common) < 60:
        return None
    ra = returns([by_date[d] for d in common])
    rb = returns([bench_by_date[d] for d in common])
    ma, mb = sum(ra) / len(ra), sum(rb) / len(rb)
    var = sum((y - mb) ** 2 for y in rb)
    if not var:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(ra, rb)) / var


def last_cross(closes, fast=50, slow=200, lookback=20):
    """('golden' | 'death', days ago) if the fast average crossed the slow one in the last
    `lookback` days, else (None, None). Golden: the 50-day crossed above the 200-day."""
    f, s = sma_series(closes, fast), sma_series(closes, slow)
    last = len(closes) - 1
    for i in range(last, max(last - lookback, slow), -1):
        if (f[i] > s[i]) != (f[i - 1] > s[i - 1]):
            return ("golden" if f[i] > s[i] else "death", last - i)
    return (None, None)


def streak(closes):
    """Consecutive closes up (positive) or down (negative)."""
    n = 0
    for i in range(len(closes) - 1, 0, -1):
        d = closes[i] - closes[i - 1]
        if d > 0 and n >= 0:
            n += 1
        elif d < 0 and n <= 0:
            n -= 1
        else:
            break
    return n


def technicals(dates, closes, bench_by_date=None):
    """Every price-based screener field for one symbol."""
    d, c = clean(dates, closes)
    if len(c) < 2:
        return {}
    last = c[-1]
    out = {k: perf(c, n) for k, n in PERIODS.items()}
    out["pytd"] = perf_ytd(d, c)
    out["p2y"] = pct(c[0], last) if len(c) > 400 else None
    out["rsi"] = rsi(c)
    for n in (20, 50, 200):
        out[f"s{n}"] = pct(sma(c, n), last)
    year = c[-252:]
    out["h52c"] = pct(max(year), last)
    out["l52c"] = pct(min(year), last)
    prior = c[-253:-1]
    out["nh"] = 1 if len(c) > 200 and last >= max(prior) else 0
    out["nl"] = 1 if len(c) > 200 and last <= min(prior) else 0
    out["dd"] = pct(max(c), last)  # below the highest close in the data (about 2 years)
    out["vol"] = volatility(c)
    out["streak"] = streak(c)
    kind, ago = last_cross(c)
    out["gc"] = ago if kind == "golden" else None
    out["dc"] = ago if kind == "death" else None
    if bench_by_date:
        out["beta"] = beta(dict(zip(d, c)), bench_by_date)
    return out


def ffill(values):
    out, last = [], None
    for v in values:
        if v is not None:
            last = v
        out.append(last)
    return out


def breadth_history(series, days=252):
    """Market breadth for each of the last `days` dates.

    series: lists of closes aligned to the same dates (None where a symbol has no close).
    Returns lists, one value per date: percent of symbols above their 50- and 200-day averages,
    advancers, decliners, new 52-week highs and new 52-week lows."""
    n = len(series[0]) if series else 0
    start = max(n - days, 1)
    above50, above200, counted50, counted200 = [0] * n, [0] * n, [0] * n, [0] * n
    adv, dec, highs, lows = [0] * n, [0] * n, [0] * n, [0] * n
    for raw in series:
        c = ffill(raw)
        first = next((i for i, v in enumerate(c) if v is not None), None)
        if first is None:
            continue
        s50 = [None] * first + sma_series(c[first:], 50)
        s200 = [None] * first + sma_series(c[first:], 200)
        maxq, minq = deque(), deque()  # rolling 252-day max and min of earlier closes
        for i in range(first, n):
            if i >= start:
                if s50[i] is not None:
                    counted50[i] += 1
                    above50[i] += c[i] > s50[i]
                if s200[i] is not None:
                    counted200[i] += 1
                    above200[i] += c[i] > s200[i]
                if raw[i] is not None and i > first:
                    adv[i] += c[i] > c[i - 1]
                    dec[i] += c[i] < c[i - 1]
                if i - first >= 252 and raw[i] is not None:
                    highs[i] += c[i] >= c[maxq[0]]
                    lows[i] += c[i] <= c[minq[0]]
            # add day i to the windows used for day i + 1
            while maxq and c[maxq[-1]] <= c[i]:
                maxq.pop()
            maxq.append(i)
            while minq and c[minq[-1]] >= c[i]:
                minq.pop()
            minq.append(i)
            while maxq[0] <= i - 252:
                maxq.popleft()
            while minq[0] <= i - 252:
                minq.popleft()

    def share(a, b):
        return [round(100 * x / y, 1) if y else None for x, y in zip(a, b)]

    sl = slice(start, n)
    return {
        "above50": share(above50, counted50)[sl],
        "above200": share(above200, counted200)[sl],
        "adv": adv[sl], "dec": dec[sl], "highs": highs[sl], "lows": lows[sl],
    }


def rotation(series, bench, dates, weeks=8, window=13, momentum=4):
    """Relative-rotation points for one sector against the market, one per week.

    x: how much the sector beat (+) or trailed (-) the market over the last `window` weeks, in
       percentage points.
    y: how much x changed over the last `momentum` weeks (is the lead growing or shrinking).
    Returns [{date, x, y}] for the last `weeks` weeks, oldest first."""
    idx = list(range(len(bench) - 1, -1, -5))[::-1]  # one trading day a week, ending today
    s = [series[i] for i in idx]
    b = [bench[i] for i in idx]
    rel = []
    for k in range(window, len(idx)):
        if None in (s[k], s[k - window], b[k], b[k - window]):
            rel.append(None)
            continue
        rel.append(((s[k] / s[k - window]) / (b[k] / b[k - window]) - 1) * 100)
    pts = []
    for k in range(momentum, len(rel)):
        if rel[k] is None or rel[k - momentum] is None:
            continue
        pts.append({"date": dates[idx[k + window]], "x": round(rel[k], 2), "y": round(rel[k] - rel[k - momentum], 2)})
    return pts[-weeks:]


def clean_spikes(by_day, dates, jump=0.45, back=0.08):
    """Fix one-day spikes that fully reverse (bad prints): a close more than `jump` away from the day
    before while the next close is back within `back` of it. The bad close becomes the average of its
    neighbours. Real moves that hold are left alone. Returns how many closes were fixed."""
    ds = [d for d in dates if d in by_day]
    fixed = 0
    for i in range(1, len(ds) - 1):
        a, b, c = by_day[ds[i - 1]], by_day[ds[i]], by_day[ds[i + 1]]
        if not a or not b or not c:
            continue
        if abs(b / a - 1) > jump and abs(c / a - 1) < back:
            by_day[ds[i]] = (a + c) / 2
            fixed += 1
    return fixed
