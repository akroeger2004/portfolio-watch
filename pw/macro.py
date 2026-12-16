"""Treasury yields and credit spreads (FRED) and CNN's Fear & Greed Index."""
import datetime as dt

from . import net

FRED_SERIES = {
    "DGS1MO": "1 month", "DGS3MO": "3 months", "DGS6MO": "6 months", "DGS1": "1 year", "DGS2": "2 years",
    "DGS5": "5 years", "DGS10": "10 years", "DGS30": "30 years",
    "T10Y2Y": "10-year minus 2-year", "BAMLH0A0HYM2": "High-yield bond spread", "DFF": "Fed funds rate",
}
CURVE = ["DGS1MO", "DGS3MO", "DGS6MO", "DGS1", "DGS2", "DGS5", "DGS10", "DGS30"]

FG_PARTS = {
    "market_momentum_sp500": ("Market momentum", "S&P 500 against its 125-day average"),
    "stock_price_strength": ("Stock price strength", "Stocks at 52-week highs against those at lows"),
    "stock_price_breadth": ("Stock price breadth", "Volume in rising stocks against falling ones"),
    "put_call_options": ("Put and call options", "Put/call ratio: more puts is more fear"),
    "market_volatility_vix": ("Market volatility", "VIX against its 50-day average"),
    "junk_bond_demand": ("Junk bond demand", "Extra yield on junk bonds over safe bonds"),
    "safe_haven_demand": ("Safe haven demand", "Stocks' 20-day return against Treasuries'"),
}


def parse_fred_csv(text):
    out = []
    for line in text.strip().splitlines()[1:]:
        parts = line.split(",")
        if len(parts) != 2:
            continue
        try:
            out.append([parts[0], float(parts[1])])
        except ValueError:
            continue  # FRED writes '.' for days with no value
    return out


def fetch_fred(start, log=print):
    out = {}
    for sid in FRED_SERIES:
        try:
            out[sid] = parse_fred_csv(net.get_text(f"{net.FRED_CSV}{sid}&cosd={start}"))
        except Exception as exc:  # noqa: BLE001
            log(f"fred: {sid} failed: {exc!r}")
    return out


def _day(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).date().isoformat()


def parse_cnn(j):
    fg = j["fear_and_greed"]
    hist = {}
    for p in (j.get("fear_and_greed_historical") or {}).get("data") or []:
        hist[_day(p["x"])] = round(p["y"], 1)
    parts = []
    for key, (name, about) in FG_PARTS.items():
        p = j.get(key) or {}
        data = [[_day(x["x"]), round(x["y"], 4)] for x in (p.get("data") or [])][-260:]
        parts.append({"key": key, "name": name, "about": about, "score": round(p.get("score") or 0, 1),
                      "rating": p.get("rating") or "", "data": data})
    return {
        "score": round(fg["score"], 1),
        "rating": fg["rating"],
        "time": fg.get("timestamp"),
        "previous": {k: round(fg[f"previous_{k}"], 1) for k in ("close", "1_week", "1_month", "1_year") if fg.get(f"previous_{k}") is not None},
        "history": sorted(hist.items()),
        "parts": parts,
    }


def fetch_fear_greed(start):
    return parse_cnn(net.get_json(net.CNN_FG + start, headers=net.CNN_HEADERS))
