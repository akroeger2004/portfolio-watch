"""Check that every data source answers from this machine (or a GitHub runner).

    python tools/probe_sources.py

Prints one line per source: OK or FAIL, the time it took, and a short sample.
"""
import re
import sys
import time

sys.path.insert(0, ".")
from pw import net  # noqa: E402


def probe(name, fn):
    t = time.time()
    try:
        out = fn()
        print(f"OK   {name:22} {time.time() - t:5.1f}s  {out}"[:400], flush=True)
        return True
    except Exception as exc:  # noqa: BLE001 - a probe reports every failure
        print(f"FAIL {name:22} {time.time() - t:5.1f}s  {exc!r}"[:400], flush=True)
        return False


def main():
    y = net.Yahoo()
    checks = [
        ("nasdaq screener", lambda: f"{len(net.get_json(net.NASDAQ_SCREENER)['data']['rows'])} stocks"),
        ("nasdaq symbol dir", lambda: f"{len(net.get_text(net.NASDAQ_TRADED).splitlines())} lines"),
        ("yahoo quote", lambda: f"{len(y.quote(['AAPL', 'NVDA', 'VOO', '^VIX']))} quotes"),
        ("yahoo spark", lambda: f"{len(y.spark(['AAPL', 'NVDA', 'VOO'], '2y'))} series"),
        ("yahoo quoteSummary", lambda: f"{sorted(y.summary('NVDA', ['financialData'])['financialData'])[:4]}"),
        ("cnn fear & greed", lambda: f"score {net.get_json(net.CNN_FG + '2025-01-01', headers=net.CNN_HEADERS)['fear_and_greed']['score']:.1f}"),
        ("fred", lambda: net.get_text(net.FRED_CSV + "DGS10").strip().splitlines()[-1]),
        ("spy holdings", lambda: f"{len(net.get_bytes(net.SPY_HOLDINGS))} bytes"),
        ("nasdaq-100", lambda: f"{len(net.get_json(net.NASDAQ_100)['data']['data']['rows'])} members"),
        ("earnings calendar", lambda: f"{len(net.get_json(net.NASDAQ_EARNINGS + '2025-02-26')['data']['rows'])} reports"),
        ("bls cpi archive", lambda: f"{len(re.findall(r'archives/cpi_(\d{8})', net.get_text(net.BLS_ARCHIVE.format('cpi'))))} dates"),
        ("bls schedule", lambda: f"{len(net.get_text(net.BLS_SCHEDULE.format('cpi')))} bytes"),
        ("fomc calendar", lambda: f"{'FOMC Meetings' in net.get_text(net.FOMC_PAGE)}"),
    ]
    ok = [probe(n, f) for n, f in checks]
    print(f"{sum(ok)} of {len(ok)} sources answered")


if __name__ == "__main__":
    main()
