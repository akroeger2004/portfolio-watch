# Market Manager

[![tests](https://github.com/akroeger2004/portfolio-watch/actions/workflows/tests.yml/badge.svg)](https://github.com/akroeger2004/portfolio-watch/actions/workflows/tests.yml)
[![nightly](https://github.com/akroeger2004/portfolio-watch/actions/workflows/nightly.yml/badge.svg)](https://github.com/akroeger2004/portfolio-watch/actions/workflows/nightly.yml)

**A personal market terminal built around one portfolio. Live at https://akroeger2004.github.io/portfolio-watch/**
(on the Portfolio page, choose *Try a sample portfolio* to see every feature with made-up holdings).

![The Desk telling the day as a story](docs/desk.gif)

Designed and built by **Andrew Kroeger** ([LinkedIn](https://www.linkedin.com/in/andrew-kroeger-850742383/) · [GitHub](https://github.com/akroeger2004)).

A Finviz- and TradingView-style site for one investor: a screener of every US stock and liquid ETF,
market heatmaps, CNN's Fear & Greed Index, earnings, dividend and economic calendars, insider trades
and portfolio analytics. A Python pipeline on GitHub Actions rebuilds the data after every US market
close, keeps a daily history and posts a market report; GitHub Pages serves the site. There is no
server and no database, the data comes from 15 free sources with no API keys, and holdings never
leave the browser.

**Highlights**

- **Home, Brief, Desk, Explore:** one path through the site. The home page opens on the name, the Brief tells the day, the Desk digs in, and Explore holds the detailed pages.
- **The Brief and the Desk:** a full-screen, dark view of the day with two modes. *Brief* tells the session as
  eleven scrolling chapters while the 503 S&P 500 companies move as dots between a price line, a
  crowd of daily moves, a breadth waffle, sector columns, the biggest movers (with the headline
  behind each), an earnings-season scatter, a morphing yield curve, the Fear & Greed gauge, a cluster
  sized by your own money, your return since you started and a timeline of what is next. It can be
  told for the day, week, month or year, replayed over the last 60 sessions, or played like a video.
  *Terminal* is a Bloomberg-style workspace of 20 panels you can add, drag, link to a sector and
  save as layouts, run from a command line (`NVDA EARN`, `AAPL VS MSFT`, `SCREEN cheap profitable
  tech`, `GAINERS`) that opens any security with tabs for earnings, insiders, analysts, dividends,
  peers or holdings, headlines and your stake. A ticker tape can switch to TradingView's live
  prices, and the background drifts faster when the VIX is high.
- **Look-through portfolio analytics:** splits ETFs into the companies they hold (S&P 500 and
  Nasdaq-100 weights), measures risk against the S&P 500, writes plain-English findings, and runs a
  deposit calculator that shows new weights, risk and dividends before you buy.
- **Market data at scale:** about 8,800 symbols with 70+ fields each (valuation, growth, margins,
  performance, RSI, moving averages, volatility, beta), refreshed nightly in about 11 minutes.
- **Event studies:** how your holdings have moved on CPI, jobs, PPI and Fed days and on each
  company's earnings, turned into a typical dollar swing for the days ahead.
- **Engineering:** a tested Python pipeline (pytest, 35 tests, plus a browser test that loads every page in CI on every push), retries and
  graceful degradation when a source fails, an idempotent daily history on its own git branch, a
  backup schedule, and a framework-free front end with hand-built SVG charts and treemaps that
  installs as an offline-capable app.

| | |
|---|---|
| ![The Desk, story mode](docs/desk.png) | ![The Desk, terminal mode](docs/desk-terminal.png) |
| ![Portfolio](docs/portfolio.png) | ![Market map](docs/map.png) |
| ![Screener](docs/screener.png) | ![Market](docs/market.png) |

## Pages

| Page | What it shows |
|---|---|
| **Home** (`index.html`) | The opening: the S&P 500's last six months draw across the screen and reveal the name, then today's numbers and the three ways in: Brief, Desk and Explore. |
| **Brief** (`brief.html`) and **Desk** (`desk.html`) | The day in one full-screen view, with a welcome on the first visit and a catch-up ("since you were last here") after each new close. *Brief*: eleven chapters (the day, the crowd, under the surface, the sectors, the standouts and why they moved, earnings, rates and the economy, the mood, your money, since you started, what's next) with one chart that changes shape as you scroll; switch it to the week, month or year, replay the last 60 sessions, or press Play. *Terminal*: 24 panels (markets, headlines, Fear & Greed, heatmap, movers, sectors, portfolio, checks, sector mix against the S&P 500, what-if sliders, a deposit planner, calendar, watchlist, readings, earnings, unusual volume, breadth, rates and the curve, economy, insider trades, analyst changes, highs and lows, dividends, signals), each with an Ask Claude button, in saved layouts, linked by sector, run from a command line (type `HELP`). Press B or T to switch, / to type a command, ← → to step through the story. |
| **Portfolio** (`portfolio.html`) | Holdings (value, day change, cost, gain, 52-week range, RSI, trend, earnings, sparkline); totals against cost and against money deposited; a watchlist; a deposit calculator (keep the mix, move toward targets without selling, or pick amounts; any stock or ETF by sector list, stock list or search; shares to buy, new weights, average cost, beta, volatility, dividends and look-through before and after); rule-based checks; what the ETFs really hold, by company and sector; a holdings heatmap; findings worked out from your holdings (what explains your gain or loss, concentration, risk, best and worst days); performance since you started investing (or 1M to 2Y) against the S&P 500; what is coming up and how much your holdings usually move on those days. |
| **Screener** | About 8,800 US stocks and liquid ETFs. Finviz-style filters (descriptive, fundamental, technical), a min/max range on any number, sixteen one-click signals, nine views including dividends, a chart grid and your own columns, stars for the watchlist, ticks to compare, saved screens, CSV export and an "Ask Claude about these" button. The whole screen lives in the URL. |
| **Map** | Treemaps of the S&P 500, Nasdaq-100, stocks over $10B, $2B–$10B, ETFs, what is inside a fund, or what you own. Size by market value, dollar volume or equally; color by change or by change against the S&P 500, from 1 day to 1 year. Click a sector to zoom into its industries; hover for a six-month chart. |
| **Market** | Findings, CNN's Fear & Greed Index (its seven parts, history, time in each zone, what the S&P 500 did after similar readings), indices and futures, sector performance and rotation, breadth, Treasury yields and credit, the economy (inflation, jobs, GDP, retail sales, sentiment, mortgage rates), an earnings season scoreboard, sector valuations and industry groups. |
| **Calendar** | A list or a month grid of economic releases, earnings (with your typical dollar swing), earnings results (beat or miss and the move), your dividends (ex-dates, payments, yearly income) and IPOs. |
| **Insiders** | Open-market insider buys and sales by role and size, cluster buys, net buying by sector, and one company's insider trades on its price chart, with links to the SEC filings. |
| **Compare** | Up to eight stocks or ETFs: performance from a common start, return and risk, how closely they move together, and the key numbers side by side. |
| **Stock** (`stock.html?t=NVDA`) | TradingView chart, a Finviz-style snapshot, two years of closes with averages and earnings, moves on earnings and economic release days, earnings history, dividends, analyst changes, insider trades, ETF holdings and sectors, peers, and your stake. |

Every page has an **Ask Claude** button: it copies a summary of your portfolio and the page you are
on, then opens claude.ai so you can paste it and ask a question. No API key is involved.

## Data sources

All free, no keys. Several are the JSON feeds the sources' own pages use rather than supported
APIs, so the pipeline treats a failed source as normal: it keeps the previous data and says so.

| Data | Source | Format |
|---|---|---|
| Stock list, sectors, industries | Nasdaq screener download | JSON |
| ETF list | Nasdaq Trader symbol directory | pipe-delimited text |
| Quotes, valuation, 52-week range, earnings date, dividend rate | Yahoo Finance quote endpoint (batched) | JSON |
| Two years of daily closes | Yahoo Finance spark endpoint (20 symbols per request) | JSON |
| Fundamentals, ETF holdings, insider trades, analyst rating and target | Yahoo Finance quoteSummary, about 2,000 symbols a night so each refreshes about weekly | JSON |
| S&P 500 members and weights | State Street's daily SPY holdings file | Excel |
| Nasdaq-100 members | Nasdaq (weights approximated from market caps) | JSON |
| Earnings dates and results, past and upcoming | Nasdaq earnings calendar, kept for two years | JSON |
| Headlines for the day's movers and the largest companies | Google News search and Yahoo Finance feeds (titles and links only) | RSS |
| Dividend ex-dates and amounts | Nasdaq dividend calendar, kept for 400 days | JSON |
| IPOs | Nasdaq IPO calendar | JSON |
| CPI, jobs report and PPI dates | BLS release archive and schedule | HTML |
| Fed meeting dates | Federal Reserve FOMC calendar | HTML |
| Treasury yields, credit spread, fed funds, and ten economic series | FRED | CSV |
| Fear & Greed Index | CNN's data feed | JSON |

## How it runs

`.github/workflows/nightly.yml` runs on weekdays after the close, with a backup run later in the
evening that only works if the first did not finish (GitHub sometimes drops scheduled runs). A
midday run around noon New York time (`--midday`) refreshes prices and headlines while the market
is open; it skips fundamentals, the daily snapshot and the report, and the site labels its prices as
midday rather than closing prices. Every run also fixes bad prints: a one-day spike that fully
reverses the next day is replaced by the average of its neighbours.

1. Loads `state/` from the `state` branch: fundamentals, calendars, insider trades, change logs and
   the daily snapshots that are built up over many runs.
2. `python -m pw.build --issue` fetches everything, computes the technical fields (performance, RSI,
   moving averages, volatility, beta, crosses, breadth, rotation), writes `site/data/`, writes today's
   snapshot, and opens (or, on a second run the same day, updates) the issue "Market report <date>",
   closing the previous one.
3. Pushes `state/` back to the `state` branch as a single commit (replaced each run).
4. Publishes `site/` to GitHub Pages (only when the repository variable `PAGES_ENABLED` is `true`).

`site/data/` is never committed; it is built fresh each night.

### Daily history and change logs

Each run writes `state/snapshots/<date>.csv.gz`, one row per symbol with: `t` (ticker), `type`
(stock or etf), `price` (USD), `chg` (percent change on the day), `mcap` (market cap or fund assets,
USD), `pe`, `fpe` (trailing and forward P/E), `rec` (average analyst rating, 1 strong buy to 5 sell),
`recn` (number of analysts), `target` (average price target, USD), `shortf` (short interest, percent of
float), `rsi` (14-day RSI), `h52` (percent from the 52-week high), `divy` (dividend yield, percent),
`sec` (sector) and `n` (name). A second run on the same day replaces that day's file. Snapshots are
kept for 400 days.

- **Listings:** stocks in today's snapshot and not the previous one are logged as new (an IPO when the
  IPO year is this year); the reverse as gone. ETFs are left out because they enter and leave the
  list as their volume crosses the cut-off.
- **Analyst changes:** when a company's fundamentals are refreshed, a move of 0.05 or more in the
  average rating, or 1% or more in the average target, is logged with the before and after values.

### The daily report issue

Move rule: a stock's move is its percent change from the previous close. The issue lists the five
largest rises and falls among S&P 500 members, plus the indices, Fear & Greed, sectors, analyst
changes, listings, earnings reported, the week ahead and any data source that failed. The repository
is public, so the report covers the market only.

## Holdings and privacy

Holdings, the watchlist, saved screens and settings are kept in the browser's `localStorage`.
**Backup** downloads them as a file and **Restore** loads that file on another device. The pipeline
never sees them.

## Running it locally

```
uv run python -m pw.build --limit 300 --fund-budget 50   # quick build of the 300 largest stocks
cd site && python -m http.server 8000                    # then open http://localhost:8000
uv run --with pytest python -m pytest -q                 # tests
python tools/probe_sources.py                            # check every data source answers
```

## Layout

| Path | What it is |
|---|---|
| `pw/net.py` | HTTP session (browser-like), retries, Yahoo endpoints |
| `pw/universe.py` | Stock and ETF lists, index members |
| `pw/calc.py` | Indicators, breadth and rotation (pure functions, tested) |
| `pw/fundamentals.py` | Rotating fundamentals, ETF holdings, insider trades, analyst change detection |
| `pw/calendars.py` | Earnings, dividends, IPOs and economic release dates; earnings results with moves |
| `pw/macro.py` | FRED yields and economic series, the Fear & Greed Index |
| `pw/history.py` | Daily snapshots and the listing and analyst change logs |
| `pw/report.py` | The daily GitHub issue |
| `pw/build.py` | The nightly build |
| `site/` | The static site: one HTML file per page, `assets/app.js` (shared UI, charts, watchlist, stock picker), `assets/pf.js` (portfolio math), a script per page, `manifest.webmanifest`, `sw.js` (offline) and `icons/` |
| `tests/` | pytest suite for the parsers, indicators, history logic and the report |

For information only, not investment advice.
