from pw import calendars, fundamentals, macro, universe


def test_common_stock_filter():
    assert universe.is_common("AAPL", "Apple Inc. Common Stock")
    assert universe.is_common("BRK/B", "Berkshire Hathaway Inc.")
    assert not universe.is_common("ABR^D", "Arbor Realty 6.375% Series D Preferred")
    assert not universe.is_common("ACAHW", "Acme Acquisition Corp Warrants")
    assert not universe.is_common("XYZU", "XYZ Corp Units")


def test_symbols_and_numbers():
    assert universe.yahoo_symbol("BRK/B") == "BRK-B"
    assert universe.yahoo_symbol("BF.B") == "BF-B"
    assert universe.yahoo_symbol("AAPL") == "AAPL"
    assert universe.num("$1,234.50") == 1234.5
    assert universe.num("0.501%") == 0.501
    assert universe.num("") is None and universe.num("NA") is None


def test_clean_name():
    assert universe.clean_name("Agilent Technologies Inc. Common Stock") == "Agilent Technologies Inc."
    assert universe.clean_name("Alibaba Group Holding Limited American Depositary Shares each representing eight Ordinary share") == "Alibaba Group Holding Limited (ADR)"


def test_parse_stocks_maps_sectors():
    rows = [{"symbol": "A", "name": "Agilent Technologies Inc. Common Stock", "lastsale": "$175.58", "pctchange": "0.501%",
             "volume": "100", "marketCap": "49,499,658,541.00", "country": "United States", "ipoyear": "1999",
             "industry": "Biotechnology", "sector": "Health Care"},
            {"symbol": "ABR^D", "name": "Preferred", "sector": ""}]
    out = universe.parse_stocks(rows)
    assert list(out) == ["A"]
    assert out["A"]["sector"] == "Healthcare" and out["A"]["mcap"] == 49499658541.0 and out["A"]["ipo"] == 1999


def test_parse_etfs():
    text = ("Nasdaq Traded|Symbol|Security Name|Listing Exchange|Market Category|ETF|Round Lot Size|Test Issue|"
            "Financial Status|CQS Symbol|NASDAQ Symbol|NextShares\n"
            "Y|VOO|Vanguard S&P 500 ETF|P| |Y|100|N||VOO|VOO|N\n"
            "Y|AAPL|Apple Inc. - Common Stock|Q|Q|N|100|N|N||AAPL|N\n"
            "Y|ZZZT|Test ETF|P| |Y|100|Y||ZZZT|ZZZT|N\n")
    assert universe.parse_etfs(text) == {"VOO": "Vanguard S&P 500 ETF"}


def test_parse_spy_holdings():
    rows = [("Fund Name:", "SPY"), (), ("Name", "Ticker", "Identifier", "SEDOL", "Weight", "Sector"),
            ("APPLE INC", "AAPL", "x", "y", 8.02, "-"), ("BROWN FORMAN", "BF.B", "x", "y", 0.01, "-"),
            ("CONTRA HOLOGIC", "2602335D", "x", "y", 0.000004, "-"), (None, None, None, None, None, None)]
    assert universe.parse_spy_holdings(rows) == {"AAPL": 8.02, "BF-B": 0.01}


def test_parse_bls_pages():
    html = '<a href="/news.release/archives/cpi_11102026.htm">x</a> <a href="/news.release/archives/cpi_11102026.pdf">'
    assert calendars.parse_bls_archive(html, "cpi") == ["2026-11-10"]
    sched = "<td>October 2026</td>\n<td>Nov. 10, 2026</td>\n<td>08:30 AM</td><td>May 12, 2027</td><td>Sept. 11, 2026</td>"
    assert calendars.parse_bls_schedule(sched) == ["2026-09-11", "2026-11-10", "2027-05-12"]


def test_parse_fomc():
    html = """<h4>2027 FOMC Meetings</h4>
      <div class="fomc-meeting__month col"><strong>January</strong></div><div class="fomc-meeting__date col">26-27</div>
      <div class="fomc-meeting__month col"><strong>Apr/May</strong></div><div class="fomc-meeting__date col">30-1*</div>
      <h4>2026 FOMC Meetings</h4>
      <div class="fomc-meeting__month col"><strong>March</strong></div><div class="fomc-meeting__date col">17-18*</div>"""
    assert calendars.parse_fomc(html) == ["2026-03-18", "2027-01-27", "2027-05-01"]


def test_parse_earnings_day():
    rows = [{"symbol": "MU", "time": "time-after-hours", "epsForecast": "$38.22", "noOfEsts": "8", "fiscalQuarterEnding": "Nov/2026"},
            {"symbol": "BRK/B", "time": "time-not-supplied", "eps": "$1.00", "surprise": "5.2"}]
    out = calendars.parse_earnings_day(rows)
    assert out[0] == {"s": "MU", "time": "amc", "eps": None, "est": 38.22, "surprise": None, "n": 8, "q": "Nov/2026"}
    assert out[1]["s"] == "BRK-B" and out[1]["time"] == ""


def test_earnings_store_helpers():
    store = {"days": {"2026-11-19": [{"s": "NVDA", "time": "amc", "eps": 1.1, "est": 1.0}],
                      "2027-01-14": [{"s": "JPM", "time": "bmo", "est": 5.0, "n": 20, "q": "Dec/2026"}]}}
    assert calendars.earnings_by_symbol(store)["NVDA"] == [["2026-11-19", "amc", 1.1, 1.0]]
    assert calendars.upcoming_earnings(store, "2026-12-16") == [["JPM", "2027-01-14", "bmo", 5.0, 20, "Dec/2026"]]


def test_fred_csv():
    text = "observation_date,DGS10\n2026-12-11,4.80\n2026-12-12,.\n2026-12-14,4.86\n"
    assert macro.parse_fred_csv(text) == [["2026-12-11", 4.8], ["2026-12-14", 4.86]]


def test_fundamentals_extract_and_rotation():
    res = {"financialData": {"grossMargins": {"raw": 0.5}, "debtToEquity": {"raw": 41.0}, "targetMeanPrice": {"raw": 200}},
           "assetProfile": {"sector": "Technology", "industry": "Semiconductors"},
           "insiderTransactions": {"transactions": [
               {"startDate": {"raw": 1765756800}, "filerName": "JANE DOE", "filerRelation": "Director",
                "transactionText": "Sale at price 118.20 - 120.10 per share.", "shares": {"raw": 1000}, "value": {"raw": 119000}},
               {"startDate": {"raw": 1600000000}, "transactionText": "Purchase"}]}}
    f = fundamentals.extract_stock(res)
    assert f["gm"] == 50 and f["de"] == 0.41 and f["sector"] == "Technology" and f["target"] == 200
    ins = fundamentals.extract_insiders(res, "2025-01-01")
    assert len(ins) == 1 and ins[0]["kind"] == "Sale" and ins[0]["who"] == "Jane Doe" and ins[0]["price"] == 118.2
    assert "text" not in ins[0]
    store = {"OLD": {"t": "2026-12-01"}, "NEW": {"t": "2026-12-15"}}
    assert fundamentals.pick_due(["NEW", "OLD", "MISS", "IDX"], store, 3, priority={"IDX"}) == ["IDX", "MISS", "OLD"]


def test_etf_extract():
    res = {"topHoldings": {"holdings": [{"symbol": "AAPL", "holdingPercent": {"raw": 0.08}}],
                           "sectorWeightings": [{"technology": {"raw": 0.33}}, {"energy": {"raw": 0}}]},
           "fundProfile": {"categoryName": "Large Blend", "feesExpensesInvestment": {"annualReportExpenseRatio": {"raw": 0.0003}}}}
    e = fundamentals.extract_etf(res)
    assert e["holdings"] == [["AAPL", 8.0]] and e["sectors"] == {"technology": 33.0}
    assert e["cat"] == "Large Blend" and abs(e["er"] - 0.03) < 1e-9
