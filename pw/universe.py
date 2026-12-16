"""Which symbols the site covers: every US-listed common stock, the liquid ETFs, and index members.

Stocks come from Nasdaq's screener download (one request covers NYSE, Nasdaq and NYSE American).
ETFs come from Nasdaq Trader's symbol directory. S&P 500 weights come from the SPY holdings file
State Street publishes each day, and the Nasdaq-100 list from Nasdaq.
"""
import io
import re
import time

from . import net

# names of listings that are not common shares
NOT_COMMON = re.compile(
    r"\bwarrants?\b|\brights?\b|\bunits?\b|preferred|\bpfd\b|\bnotes?\b|debentures?|\bdue \d{4}|"
    r"depositary shares,? each representing|subordinated|%|\bbonds?\b|trust preferred|contingent value",
    re.I,
)

# Nasdaq's sector names, translated to the names Yahoo (and Finviz) use
SECTOR_NAMES = {
    "Technology": "Technology",
    "Health Care": "Healthcare",
    "Finance": "Financial Services",
    "Consumer Discretionary": "Consumer Cyclical",
    "Consumer Staples": "Consumer Defensive",
    "Industrials": "Industrials",
    "Real Estate": "Real Estate",
    "Energy": "Energy",
    "Utilities": "Utilities",
    "Basic Materials": "Basic Materials",
    "Telecommunications": "Communication Services",
    "Miscellaneous": "Other",
    "": "Other",
}

# ETFs the market pages always need, whatever their volume
CORE_ETFS = [
    "SPY", "VOO", "IVV", "QQQ", "QQQM", "DIA", "IWM", "VTI", "VT", "VEA", "VWO", "EFA", "EEM",
    "XLB", "XLC", "XLE", "XLF", "XLI", "XLK", "XLP", "XLRE", "XLU", "XLV", "XLY",
    "SMH", "SOXX", "IGV", "XBI", "KRE", "XHB", "ITB", "XRT", "IYT", "TAN", "ARKK",
    "TLT", "IEF", "SHY", "BND", "AGG", "LQD", "HYG", "TIP", "GLD", "SLV", "USO", "UNG", "DBC",
    "IBIT", "SCHD", "VIG", "VYM", "RSP", "MTUM", "QUAL", "USMV", "VUG", "VTV", "IWF", "IWD",
]

# market gauges shown on the Market page (Yahoo symbols)
MARKET_SYMBOLS = {
    "^GSPC": "S&P 500", "^IXIC": "Nasdaq Composite", "^DJI": "Dow Jones", "^RUT": "Russell 2000",
    "^VIX": "VIX", "^TNX": "10-year Treasury yield", "DX-Y.NYB": "US dollar index",
    "CL=F": "Crude oil (WTI)", "GC=F": "Gold", "SI=F": "Silver", "HG=F": "Copper", "NG=F": "Natural gas",
    "BTC-USD": "Bitcoin", "ETH-USD": "Ether", "ES=F": "S&P 500 futures", "NQ=F": "Nasdaq-100 futures",
    "YM=F": "Dow futures", "RTY=F": "Russell 2000 futures", "EURUSD=X": "Euro (EUR/USD)",
    "JPY=X": "Yen (USD/JPY)", "GBPUSD=X": "Pound (GBP/USD)",
}

SECTOR_ETFS = {
    "XLK": "Technology", "XLC": "Communication Services", "XLY": "Consumer Cyclical",
    "XLF": "Financial Services", "XLV": "Healthcare", "XLI": "Industrials", "XLP": "Consumer Defensive",
    "XLE": "Energy", "XLB": "Basic Materials", "XLRE": "Real Estate", "XLU": "Utilities",
}


def num(text):
    """'$1,234.5' / '0.501%' / '' -> float or None."""
    if text is None:
        return None
    t = str(text).replace("$", "").replace(",", "").replace("%", "").strip()
    if t in ("", "NA", "N/A", "--"):
        return None
    try:
        return float(t)
    except ValueError:
        return None


def yahoo_symbol(symbol):
    """Nasdaq writes share classes as BRK/B or BF.B; Yahoo writes BRK-B."""
    s = symbol.strip().upper()
    return re.sub(r"[/.]([A-Z])$", r"-\1", s)


def is_common(symbol, name):
    s = symbol.strip()
    if not s or "^" in s or " " in s or len(s) > 7:
        return False
    if re.search(r"/[A-Z]{2,}|/W|/U|/R", s):  # warrants, units, rights written as XX/WS
        return False
    return not NOT_COMMON.search(name or "")


def parse_stocks(rows):
    """Nasdaq screener rows -> {yahoo symbol: info}."""
    out = {}
    for r in rows:
        sym, name = r.get("symbol", ""), r.get("name", "")
        if not is_common(sym, name):
            continue
        y = yahoo_symbol(sym)
        out[y] = {
            "symbol": y,
            "name": clean_name(name),
            "type": "stock",
            "sector": SECTOR_NAMES.get(r.get("sector") or "", r.get("sector") or "Other"),
            "industry": (r.get("industry") or "").strip(),
            "country": (r.get("country") or "").strip(),
            "ipo": int(r["ipoyear"]) if (r.get("ipoyear") or "").isdigit() else None,
            "mcap": num(r.get("marketCap")),
            "price": num(r.get("lastsale")),
            "chg": num(r.get("pctchange")),
            "volume": num(r.get("volume")),
        }
    return out


def clean_name(name):
    """'Agilent Technologies Inc. Common Stock' -> 'Agilent Technologies Inc.'"""
    n = re.sub(r"\s+(Class [A-C] )?(Common Stock|Ordinary Shares|Common Shares|Class [A-C] Common Stock)\b.*$",
               "", name or "", flags=re.I)
    n = re.sub(r"\s+American Depositary Shares\b.*$", " (ADR)", n, flags=re.I)
    return n.strip() or (name or "").strip()


def parse_etfs(text):
    """nasdaqtraded.txt -> {symbol: name} for ETFs (test issues left out)."""
    lines = text.splitlines()
    if not lines:
        return {}
    head = lines[0].split("|")
    idx = {h: i for i, h in enumerate(head)}
    out = {}
    for line in lines[1:]:
        f = line.split("|")
        if len(f) < len(head) or f[idx["ETF"]] != "Y" or f[idx["Test Issue"]] == "Y":
            continue
        sym = f[idx["Symbol"]].strip()
        if not sym or not re.fullmatch(r"[A-Z]{1,6}", sym):
            continue
        out[sym] = f[idx["Security Name"]].strip()
    return out


def fetch_stocks():
    for attempt in range(3):
        rows = (net.get_json(net.NASDAQ_SCREENER).get("data") or {}).get("rows")
        if rows:
            return parse_stocks(rows)
        time.sleep(3)
    raise ValueError("Nasdaq stock list came back empty")


def fetch_etfs():
    return parse_etfs(net.get_text(net.NASDAQ_TRADED))


def parse_spy_holdings(rows):
    """Rows of the SPY holdings sheet -> {yahoo symbol: weight %}."""
    out, started = {}, False
    for row in rows:
        if not started:
            started = bool(row) and row[0] == "Name" and len(row) > 4 and row[1] == "Ticker"
            continue
        if not row or row[1] is None or not isinstance(row[4], (int, float)):
            continue
        tick = str(row[1]).strip().upper()
        if not re.fullmatch(r"[A-Z]{1,5}([.-][A-Z])?", tick):
            continue  # cash lines and placeholders such as 2602335D
        out[yahoo_symbol(tick)] = float(row[4])
    return out


def fetch_sp500():
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(net.get_bytes(net.SPY_HOLDINGS)), read_only=True)
    return parse_spy_holdings(wb.active.iter_rows(values_only=True))


def fetch_nasdaq100():
    """{symbol: weight %}, weights approximated from market caps (the index caps its largest weights)."""
    rows = None
    for attempt in range(3):  # the feed now and then answers with an empty table
        rows = ((net.get_json(net.NASDAQ_100).get("data") or {}).get("data") or {}).get("rows")
        if rows:
            break
        time.sleep(3)
    if not rows:
        raise ValueError("Nasdaq-100 list came back empty")
    caps ={yahoo_symbol(r["symbol"]): num(r.get("marketCap")) or 0 for r in rows}
    total = sum(caps.values()) or 1
    return {s: round(100 * c / total, 4) for s, c in caps.items()}
