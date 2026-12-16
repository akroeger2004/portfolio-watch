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


def test_dividend_and_ipo_parsing():
    rows = [{"symbol": "QQQM", "dividend_Ex_Date": "9/21/2026", "payment_Date": "9/25/2026", "dividend_Rate": 0.31266,
             "indicated_Annual_Dividend": 1.25}, {"symbol": "", "dividend_Ex_Date": "1/1/2026"}]
    out = calendars.parse_dividend_day(rows)
    assert out == [{"s": "QQQM", "ex": "2026-09-21", "pay": "2026-09-25", "amt": 0.31266, "annual": 1.25}]
    store = {"days": {"2026-09-21": out}}
    assert calendars.dividends_by_symbol(store) == {"QQQM": [["2026-09-21", 0.31266, "2026-09-25"]]}
    j = {"data": {"priced": {"rows": [{"proposedTickerSymbol": "ABCD", "companyName": "Abc Corp", "proposedExchange": "NASDAQ",
                                       "proposedSharePrice": "10.00", "sharesOffered": "8,000,000", "pricedDate": "12/04/2026",
                                       "dollarValueOfSharesOffered": "$80,000,000"}]},
                  "upcoming": {"upcomingTable": {"rows": [{"proposedTickerSymbol": "XYZ", "companyName": "Xyz", "expectedPriceDate": "12/20/2026"}]}}}}
    ipos = calendars.parse_ipos(j)
    assert [(x["s"], x["date"], x["status"]) for x in ipos] == [("ABCD", "2026-12-04", "priced"), ("XYZ", "2026-12-20", "upcoming")]
    assert ipos[0]["value"] == 80000000


def test_earnings_results_move_rule():
    dates = ["2026-11-17", "2026-11-18", "2026-11-19"]
    series = {"NVDA": {"2026-11-17": 100.0, "2026-11-18": 102.0, "2026-11-19": 96.9}}
    store = {"days": {"2026-11-18": [{"s": "NVDA", "time": "amc", "eps": 1.1, "est": 1.0}]}}
    (row,) = calendars.earnings_results(store, series, dates, "2026-12-01")
    assert row[0] == "NVDA" and row[5] == 10.0 and row[6] == -5.0  # after-close report: next day's move


def test_economy_transforms():
    from pw import macro
    pts = [["2025-01-01", 100.0], ["2025-02-01", 101.0], ["2026-01-01", 103.0]]
    assert macro.transform(pts, "yoy") == [["2026-01-01", 3.0]]
    assert macro.transform(pts, "diff") == [["2025-02-01", 1.0], ["2026-01-01", 2.0]]
    assert macro.transform([["2026-01-03", 193000.0]], "level_k") == [["2026-01-03", 193.0]]


def test_snapshots_and_change_logs(tmp_path):
    from pw import history
    rows = [{"t": "AAA", "type": "stock", "price": 1.5, "n": "Aaa"}, {"t": "ETF1", "type": "etf", "price": 2}]
    history.write_snapshot(tmp_path, "2026-12-15", rows)
    first = (tmp_path / "2026-12-15.csv.gz").read_bytes()
    history.write_snapshot(tmp_path, "2026-12-15", rows)  # a second run the same day gives the same file
    assert (tmp_path / "2026-12-15.csv.gz").read_bytes() == first
    prev = history.read_snapshot(tmp_path / "2026-12-15.csv.gz")
    assert prev["AAA"]["price"] == "1.5" and history.previous_day(tmp_path, "2026-12-16") == "2026-12-15"
    new, gone = history.listing_changes(prev, [{"t": "BBB", "type": "stock"}, {"t": "ETF2", "type": "etf"}], "2026-12-16")
    assert [e["s"] for e in new] == ["BBB"] and [e["s"] for e in gone] == ["AAA"]  # ETFs are ignored
    log = history.merge_log([], new + gone, "2026-12-16", replace_kinds=("new", "gone"))
    log = history.merge_log(log, [], "2026-12-16", replace_kinds=("new", "gone"))  # a re-run that finds nothing
    assert log == []
    a = [{"d": "2026-12-16", "s": "AAA", "kind": "analyst"}]
    assert len(history.merge_log(history.merge_log([], a, "2026-12-16"), a, "2026-12-16")) == 1


def test_analyst_change_threshold():
    old = {"t": "2026-12-01", "rec": 2.0, "target": 100.0}
    assert fundamentals.analyst_change(old, {"rec": 2.02, "target": 100.5}, "X", "2026-12-08") is None
    e = fundamentals.analyst_change(old, {"rec": 1.8, "target": 100.0, "recn": 20}, "X", "2026-12-08")
    assert e["kind"] == "analyst" and e["rec1"] == 1.8 and e["since"] == "2026-12-01"
    assert fundamentals.analyst_change({}, {"rec": 1.0}, "X", "2026-12-08") is None


def test_news_parse_and_relevance():
    import datetime as dt
    from pw import news
    rss = """<?xml version="1.0"?><rss><channel>
    <item><title>Oracle (ORCL) Stock Jumps As Q2 Results Clash With CapEx Risk - Yahoo Finance</title>
      <link>https://example.com/a</link><pubDate>Wed, 16 Dec 2026 15:44:25 GMT</pubDate><source url="https://finance.yahoo.com">Yahoo Finance</source></item>
    <item><title>Oracle (ORCL) stock jumps as Q2 results clash with capex risk - Other Site</title>
      <link>https://example.com/b</link><pubDate>Wed, 16 Dec 2026 15:40:00 GMT</pubDate></item>
    <item><title>Stocks settle lower on the prospects of higher interest rates</title>
      <link>https://example.com/c</link><pubDate>Wed, 16 Dec 2026 17:26:03 +0000</pubDate></item>
    <item><title>Oracle news from last month - Old News</title>
      <link>https://example.com/d</link><pubDate>Mon, 16 Nov 2026 10:00:00 GMT</pubDate></item>
    </channel></rss>"""
    now = dt.datetime(2026, 12, 16, 22, 0, tzinfo=dt.timezone.utc)
    items = news.parse_rss(rss, now)
    assert [x["link"] for x in items] == ["https://example.com/c", "https://example.com/a"]  # newest first, no repeat, no old item
    assert items[1]["t"] == "Oracle (ORCL) Stock Jumps As Q2 Results Clash With CapEx Risk" and items[1]["src"] == "Yahoo Finance"
    assert items[1]["ts"] == "2026-12-16T15:44Z"
    assert [x["link"] for x in news.relevant(items, "ORCL", "Oracle Corporation")] == ["https://example.com/a"]
    assert news.short_name("Meta Platforms, Inc.") == "Meta Platforms"
    assert news.short_name("Oracle Corporation") == "Oracle"


def test_news_symbols_picks_movers_then_large():
    from pw.build import news_symbols
    rows = {f"S{i}": {"t": f"S{i}", "type": "stock", "idx": "S", "chg": i - 10, "mcap": (i + 1) * 1e9} for i in range(21)}
    rows["BIG"] = {"t": "BIG", "type": "stock", "idx": "", "chg": -12, "mcap": 5e11}
    rows["FUND"] = {"t": "FUND", "type": "etf", "idx": "", "chg": 9, "mcap": 9e11}
    movers, large = news_symbols(rows, n_movers=2, n_big=1, n_large=3)
    assert movers == ["S20", "S19", "S0", "S1", "BIG"]
    assert "FUND" not in movers + large and not set(movers) & set(large)


def test_news_skips_roundups_when_there_is_real_news():
    from pw import news
    assert news.is_listicle("Top 5 Consumer Quality Stocks by Return Profile: Are Hasbro (NASDAQ:HAS), Choice (NYSE:CHH), Colgate (NYSE:CL) Worth Watching?")
    assert news.is_listicle("Datadog vs. SentinelOne: Which Tech Stock Is a Better Buy for 2027?")
    assert news.is_listicle("3 Stocks to Buy Before the Fed Meets")
    assert not news.is_listicle("Jabil (JBL) Stock Jumps 15% After Q1 Beat and Raised Fiscal 2027 Outlook")
    assert not news.is_listicle("Why Trimble (TRMB) Stock Is Jumping Today: $2.2 Billion Asset Sale")
    items = [{"t": "Datadog vs. SentinelOne: Which Tech Stock Is a Better Buy?", "ts": "2026-12-16T18:00Z"},
             {"t": "Datadog (DDOG) price target cut to $275 by Mizuho", "ts": "2026-12-16T12:00Z"}]
    assert [x["t"] for x in news.relevant(items, "DDOG", "Datadog, Inc.")] == ["Datadog (DDOG) price target cut to $275 by Mizuho"]
    only = [items[0]]
    assert news.relevant(only, "DDOG", "Datadog, Inc.") == only  # a roundup is still better than nothing
