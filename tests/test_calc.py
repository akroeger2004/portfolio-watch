import math

import pytest

from pw import calc


def test_pct_and_perf():
    assert calc.pct(100, 110) == pytest.approx(10)
    assert calc.pct(None, 110) is None
    closes = [100, 101, 102, 103, 104, 105, 110]
    assert calc.perf(closes, 5) == pytest.approx((110 / 101 - 1) * 100)
    assert calc.perf(closes, 10) is None


def test_perf_ytd_uses_last_close_of_last_year():
    dates = ["2025-12-30", "2025-12-31", "2026-01-02", "2026-01-05"]
    assert calc.perf_ytd(dates, [90, 100, 105, 120]) == pytest.approx(20)
    assert calc.perf_ytd(["2026-01-02"], [5]) is None


def test_sma_and_series():
    assert calc.sma([1, 2, 3, 4], 2) == 3.5
    assert calc.sma([1], 2) is None
    assert calc.sma_series([1, 2, 3, 4], 2) == [None, 1.5, 2.5, 3.5]


def test_rsi_extremes_and_known_value():
    assert calc.rsi(list(range(1, 30))) == 100.0
    assert calc.rsi(list(range(30, 1, -1))) == pytest.approx(0)
    assert calc.rsi([1] * 5) is None
    # Wilder's classic example data (RSI of the first value is 70.53)
    closes = [44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826,
              45.8931, 46.0328, 45.6140, 46.2820, 46.2820]
    assert calc.rsi(closes) == pytest.approx(70.53, abs=0.05)


def test_volatility_of_constant_growth_is_zero():
    closes = [100 * 1.01 ** i for i in range(30)]
    assert calc.volatility(closes) == pytest.approx(0, abs=1e-9)


def test_beta_of_a_doubled_series_is_two():
    bench = {f"d{i:03}": 100 + 3 * math.sin(i) + i * 0.1 for i in range(100)}
    keys = sorted(bench)
    doubled, prev = {}, None
    for k in keys:  # each day's return is twice the benchmark's
        doubled[k] = 100.0 if prev is None else doubled[prev] * (1 + 2 * (bench[k] / bench[prev] - 1))
        prev = k
    assert calc.beta(doubled, bench) == pytest.approx(2, rel=1e-6)


def test_last_cross_finds_golden_cross():
    closes = [100.0] * 210 + [80.0] * 30 + [150.0] * 60  # dips under, then rallies far above
    kind, ago = calc.last_cross(closes, lookback=300)
    assert kind == "golden" and 0 <= ago < 60
    assert calc.last_cross([100.0] * 260) == (None, None)


def test_streak():
    assert calc.streak([1, 2, 3, 4]) == 3
    assert calc.streak([4, 3, 2, 3, 2, 1]) == -2
    assert calc.streak([1, 1]) == 0


def test_technicals_fields():
    dates = [f"2025-{(i // 28) + 1:02}-{(i % 28) + 1:02}" for i in range(300)]
    closes = [100 + i for i in range(300)]
    t = calc.technicals(dates, closes)
    assert t["nh"] == 1 and t["nl"] == 0
    assert t["streak"] == 299
    assert t["s50"] > 0 and t["rsi"] == 100.0
    assert calc.technicals(["2025-01-01"], [1]) == {}


def test_breadth_history_counts():
    up = [float(i) for i in range(1, 301)]
    down = [float(i) for i in range(300, 0, -1)]
    gap = [None] * 150 + [float(i) for i in range(150)]
    b = calc.breadth_history([up, down, gap], days=5)
    assert len(b["above50"]) == 5
    assert b["above50"][-1] == pytest.approx(200 / 3, abs=0.1)  # up and gap are above, down is not
    assert b["above200"][-1] == pytest.approx(50)  # gap has fewer than 200 closes, so 1 of 2
    assert b["adv"][-1] == 2 and b["dec"][-1] == 1
    assert b["highs"][-1] == 1 and b["lows"][-1] == 1  # gap lacks a full year


def test_rotation_leader_has_positive_x():
    dates = [f"d{i:03}" for i in range(200)]
    bench = [100.0] * 200
    leader = [100 * 1.002 ** i for i in range(200)]
    pts = calc.rotation(leader, bench, dates)
    assert len(pts) == 8 and all(p["x"] > 0 for p in pts)
    assert pts[-1]["date"] == "d199"


def test_map_history_daily_changes():
    from pw.build import map_history
    dates = ["d1", "d2", "d3"]
    series = {"AAA": {"d1": 100.0, "d2": 110.0, "d3": 99.0}, "ETF": {"d1": 10.0, "d3": 11.0}}
    by_sym = {"AAA": {"t": "AAA", "type": "stock", "idx": "S", "mcap": 1e9}, "ETF": {"t": "ETF", "type": "etf", "mcap": 5e9},
              "TINY": {"t": "TINY", "type": "stock", "mcap": 1e8}}
    out = map_history(dates, series, by_sym, days=2)
    assert out["dates"] == ["d2", "d3"]
    assert out["chg"]["AAA"] == [10.0, -10.0] and out["chg"]["ETF"] == [None, None] and "TINY" not in out["chg"]


def test_clean_spikes_fixes_reversing_bad_prints_only():
    from pw.calc import clean_spikes
    dates = [f"2026-01-{d:02d}" for d in range(1, 8)]
    s = dict(zip(dates, [5.0, 5.1, 10.8, 5.05, 5.0, 7.5, 7.6]))   # one bad print, then a real jump that holds
    assert clean_spikes(s, dates) == 1
    assert s["2026-01-03"] == (5.1 + 5.05) / 2
    assert s["2026-01-06"] == 7.5
