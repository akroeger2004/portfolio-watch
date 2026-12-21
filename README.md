# Market Manager

[![tests](https://github.com/akroeger2004/portfolio-watch/actions/workflows/tests.yml/badge.svg)](https://github.com/akroeger2004/portfolio-watch/actions/workflows/tests.yml)
[![nightly](https://github.com/akroeger2004/portfolio-watch/actions/workflows/nightly.yml/badge.svg)](https://github.com/akroeger2004/portfolio-watch/actions/workflows/nightly.yml)

**A personal market terminal built around one portfolio. Live at https://akroeger2004.github.io/portfolio-watch/**
(on the Portfolio page, choose *Try a sample portfolio* to see every feature with made-up holdings).

![A one-minute tour: the home page, the Brief, the Desk and the portfolio reports](docs/demo.gif)

**[Read the case study](https://akroeger2004.github.io/portfolio-watch/about.html)**: the problem, what I built, and the decisions and trade-offs behind it.

Designed and built by **Andrew Kroeger** ([LinkedIn](https://www.linkedin.com/in/andrew-kroeger-850742383/) · [GitHub](https://github.com/akroeger2004)).

A Finviz- and TradingView-style site for one investor: a screener of every US stock and liquid ETF,
market heatmaps, CNN's Fear & Greed Index, earnings, dividend and economic calendars, insider trades
and portfolio analytics. A Python pipeline on GitHub Actions rebuilds the data after every US market
close, keeps a daily history and posts a market report; GitHub Pages serves the site. There is no
server and no database, the data comes from 15 free sources with no API keys, and holdings never
leave the browser.

**Highlights**

- **Home, then three tabs (Brief, Desk, Portfolio), then Explore:** the home page opens on the name, the Brief tells the day, the Desk digs in, the Portfolio hub is where you manage your money, and Explore holds every market tool.
- **The Portfolio hub:** your holdings as one packed picture of bubbles sized by value, seen through five lenses: today's move (with pre-market and after-hours prices), gain since bought, look-through (each fund bursts into the companies inside it, merged across funds), through time (replay your holdings from the day you started) and what if (try buys and sales and see every weight, sector, beta, yield, fee and company count change, then backtest it or apply it). Beside it: the live value and the holding you pick; below it, what moved you today and seven tabs (overview, holdings, performance, allocation, plan, income, risk).
- **The Brief and the Desk:** *Brief* tells the session in ten scrolling chapters while the 503
  S&P 500 companies move as one canvas of dots between a price line, a crowd of daily moves, a
  breadth waffle, sector columns, the biggest movers with the headline behind each, an
  earnings-season scatter, the yield curve, the Fear & Greed gauge, a cluster sized by your money and
  a timeline of what is next. *Desk* has three tabs (Morning, Portfolio, Macro), each an overview plus
  twelve of 27 panels; every panel flips to explain what it shows and expands into its own full chart,
  table or calculator, and a command line (`NVDA EARN`, `AAPL VS MSFT`, `SCREEN cheap profitable
  tech`) opens any security.
- **Portfolio analytics a wealth platform would report:** time-weighted return (comparable with the
  S&P 500) and money-weighted return (IRR on your own deposits) replayed from your transactions,
  with gain and contribution by holding and FIFO realized gains split short and long term; broker
  activity import; rebalancing to target weights with or without selling, drift bands and the tax
  cost of sales; and a risk report (Sharpe, Sortino, 95% value at risk, worst month, largest drop)
  with stress tests that run 2008, 2000–02, 2020, 2022 and a rate shock through each holding's
  measured beta and rate sensitivity.
- **Look-through exposure:** splits ETFs into the companies they hold (S&P 500 and Nasdaq-100
  weights), writes plain-English findings, and shows what a deposit does to your weights before you
  buy.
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
| **Home** (`index.html`) | The opening: fine particles stream in along a curl-noise current and engrave the name, then the tagline and the four ways in: Brief, Desk, Portfolio and Explore. |
| **Brief** (`brief.html`) and **Desk** (`desk.html`) | The day in one full-screen view, with a catch-up ("since you were last here") after each new close. *Brief*: ten chapters with one chart that changes shape as you scroll; switch it to the week, month or year, replay the last 60 sessions, or press Play. *Desk*: two tabs, Morning and Macro, each with an overview (the day's headline and key numbers; rates and the economy) and twelve panels from 27 (markets, headlines, Fear & Greed, heat map with a 60-day replay, movers, what moved the index, sectors with a rotation map, earnings scatter, calendar, your returns, risk and stress tests, rebalancing, the deposit planner, sector mix, correlations, checks, what-if, dividends, watchlist, breadth, rates, economy, insider trades and clusters, analyst changes, highs and lows, signals). Each panel flips to explain itself and expands into a detailed view; panels can be added, dragged, linked to a sector and saved as layouts, and a command line runs it all (type `HELP`). |
| **Portfolio** (`portfolio.html`) | The hub: the holdings picture with its five lenses, the latest value including pre-market and after-hours trades, the selected holding, and what moved you today. Then tabs: *Overview* (alerts, checks, findings, what is coming up), *Holdings* (the table and watchlist), *Performance* (returns from your transactions: time- and money-weighted, against the S&P 500, realized gains), *Allocation* (sectors, look-through, overlap, the holdings map and sunburst), *Plan* (the scenario lab's one-year backtest of a what-if, the deposit calculator, rebalancing by holding or asset class), *Income* (dividends expected over the next twelve months by month and holding) and *Risk* (Sharpe, drawdowns, value at risk, stress tests and market shocks). |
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
evening that only works if the first did not finish (GitHub sometimes drops scheduled runs). Hourly
runs from 7:30 a.m. to 7:30 p.m. New York time (`--midday`) refresh prices and headlines, including
pre-market and after-hours trades (columns `xp`, `xc`, `xs`, and `session` in `screener.json`); they
skip fundamentals, the daily snapshot and the report. During the session the site labels prices with
the time of the update; after the close it keeps the closing prices and shows the after-hours move
beside them. After the close there are extra runs on the half hour, since GitHub drops or delays many
evening runs; one that starts after 8:05 p.m. still goes once if the live site has nothing from after
8 p.m., so the final after-hours prices are always captured. Hourly runs have their own queue, never
save state, step aside while the after-close build is running, and never publish over a newer build
that is already live. Every run also fixes bad prints: a one-day spike that fully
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
