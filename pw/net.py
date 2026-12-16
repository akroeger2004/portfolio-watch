"""HTTP for the pipeline: one browser-like session, retries, and the Yahoo Finance endpoints.

Every source here is free and needs no key. Several (Yahoo, Nasdaq, CNN) are the JSON feeds their
own web pages use, not supported APIs, so the pipeline treats any of them failing as normal: the
caller keeps yesterday's data and the site says the data is stale.
"""
import time

from curl_cffi import requests as cr

NASDAQ_SCREENER = "https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true"
NASDAQ_TRADED = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt"
NASDAQ_100 = "https://api.nasdaq.com/api/quote/list-type/nasdaq100"
NASDAQ_EARNINGS = "https://api.nasdaq.com/api/calendar/earnings?date="
CNN_FG = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata/"
CNN_HEADERS = {"Referer": "https://www.cnn.com/", "Origin": "https://www.cnn.com"}
FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
SPY_HOLDINGS = ("https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/"
                "holdings-daily-us-en-spy.xlsx")
BLS_ARCHIVE = "https://www.bls.gov/bls/news-release/{}.htm"
BLS_SCHEDULE = "https://www.bls.gov/schedule/news_release/{}.htm"
FOMC_PAGE = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
YAHOO = "https://query1.finance.yahoo.com"

RETRY_STATUS = {429, 500, 502, 503, 504}
_session = None


class HTTPError(Exception):
    def __init__(self, status, url):
        super().__init__(f"HTTP {status} for {url[:120]}")
        self.status = status


def session():
    global _session
    if _session is None:
        _session = cr.Session(impersonate="chrome")
    return _session


def get(url, params=None, headers=None, timeout=45, retries=3, method="GET", json=None):
    """One request with retries on network errors, 429 and 5xx. Raises HTTPError otherwise."""
    for attempt in range(retries + 1):
        try:
            r = session().request(method, url, params=params, headers=headers, timeout=timeout, json=json)
        except Exception:  # noqa: BLE001 - curl errors: timeouts, resets
            if attempt == retries:
                raise
            time.sleep(2 * 2 ** attempt)
            continue
        if r.status_code == 200:
            return r
        if r.status_code in RETRY_STATUS and attempt < retries:
            wait = r.headers.get("Retry-After")
            time.sleep(min(float(wait), 60) if wait and wait.isdigit() else 3 * 2 ** attempt)
            continue
        raise HTTPError(r.status_code, url)


def get_json(url, **kw):
    return get(url, **kw).json()


def get_text(url, **kw):
    return get(url, **kw).text


def get_bytes(url, **kw):
    return get(url, **kw).content


def chunks(seq, n):
    for i in range(0, len(seq), n):
        yield seq[i:i + n]


class Yahoo:
    """Yahoo Finance's own JSON endpoints. They need a cookie and a 'crumb' token, fetched once."""

    QUOTE_BATCH = 150   # symbols per /v7/finance/quote request
    SPARK_BATCH = 20    # the spark endpoint allows at most 20

    def __init__(self, pause=0.15):
        self._crumb = None
        self.pause = pause

    def crumb(self, refresh=False):
        if self._crumb is None or refresh:
            try:
                get("https://fc.yahoo.com", retries=0)  # sets the cookie; it answers 404 by design
            except Exception:  # noqa: BLE001
                pass
            self._crumb = get_text(YAHOO + "/v1/test/getcrumb").strip()
        return self._crumb

    def _get(self, path, params):
        params = dict(params, crumb=self.crumb())
        try:
            return get_json(YAHOO + path, params=params)
        except HTTPError as exc:
            if exc.status != 401:
                raise
            params["crumb"] = self.crumb(refresh=True)  # the crumb expired
            return get_json(YAHOO + path, params=params)

    def quote(self, symbols):
        """Latest quote fields for each symbol (price, volume, P/E, 52-week range, ...)."""
        out = []
        for batch in chunks(list(symbols), self.QUOTE_BATCH):
            j = self._get("/v7/finance/quote", {"symbols": ",".join(batch)})
            out.extend(j.get("quoteResponse", {}).get("result") or [])
            time.sleep(self.pause)
        return out

    def spark(self, symbols, range_="2y", on_error=None):
        """Daily closes: {symbol: (unix timestamps, closes)}. Batches that fail are skipped."""
        out = {}
        for batch in chunks(list(symbols), self.SPARK_BATCH):
            try:
                j = get_json(YAHOO + "/v7/finance/spark",
                             params={"symbols": ",".join(batch), "range": range_, "interval": "1d"})
            except Exception as exc:  # noqa: BLE001
                if on_error:
                    on_error(batch, exc)
                continue
            for item in (j.get("spark") or {}).get("result") or []:
                resp = (item.get("response") or [None])[0]
                if not resp or not resp.get("timestamp"):
                    continue
                closes = ((resp.get("indicators") or {}).get("quote") or [{}])[0].get("close") or []
                out[item["symbol"]] = (resp["timestamp"], closes)
            time.sleep(self.pause)
        return out

    def summary(self, symbol, modules):
        """quoteSummary modules for one symbol, e.g. ['financialData', 'summaryDetail']."""
        j = self._get(f"/v10/finance/quoteSummary/{symbol}", {"modules": ",".join(modules)})
        res = (j.get("quoteSummary") or {}).get("result") or []
        return res[0] if res else {}
