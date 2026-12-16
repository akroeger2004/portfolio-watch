from pw import report


def test_report_body_lists_movers_and_rule():
    by_sym = {"AAA": {"t": "AAA", "n": "Aaa Inc", "idx": "S", "chg": 5.0, "mcap": 1e9},
              "BBB": {"t": "BBB", "n": "Bbb Inc", "idx": "S", "chg": -4.0, "mcap": 2e9}}
    market = {"gauges": [{"s": "^GSPC", "name": "S&P 500", "price": 6000.0, "chg": -1.0, "pytd": 2.0}],
              "sectors": [{"name": "Energy", "chg": -2.0}], "breadth": {"sp500": {"above50": [40.0], "above200": [55.0]}}}
    status = {"asof": "2026-12-15", "sources": [{"name": "quotes", "ok": True}, {"name": "cnn", "ok": False}],
              "items": 2, "days_with_success": 3, "first_run_date": "2026-12-11"}
    text = report.body(status, by_sym, market, None, {"analysts": [], "listings": []}, [], [], {}, [], "2026-12-15")
    assert "| AAA Aaa Inc | +5.00% | BBB Bbb Inc | -4.00% |" in text
    assert "failed cnn" in text and "Move rule" in text and "1 rose and 1 fell" in text
