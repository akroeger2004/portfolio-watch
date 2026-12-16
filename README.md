# Portfolio Watch

A personal, Finviz-style market site built around my own portfolio. A Python job runs on GitHub
Actions after every US market close, pulls free market data, and publishes a static site on GitHub
Pages. My holdings never touch this repository: the site keeps them in the browser's local storage.

## Pages

| Page | What it shows |
|---|---|
| **Portfolio** (`index.html`) | Holdings with value, day change, cost, gain, 52-week range, RSI and trend; totals against cost and against money deposited; what the ETFs actually hold ("look-through"), by company and sector; a holdings heatmap; the current holdings' past year against the S&P 500 (return, volatility, worst drop, beta); rule-based checks (concentration, sector weight, ETF overlap, unrealized losses for tax-loss harvesting, downtrends, analyst targets, market mood); and what is coming up, with how much the holdings usually move on those days. |
| **Screener** | About 8,800 US stocks and liquid ETFs with Finviz-style filters (descriptive, fundamental, technical), seven views, sixteen one-click signals (top gainers, unusual volume, new highs, oversold, golden cross, gap up, earnings this week, ...), sortable columns, saved screens and CSV export. The whole screen lives in the URL. |
| **Map** | Treemap heatmaps of the S&P 500, Nasdaq-100, all stocks over $10B, ETFs, or what you own, sized by market value and colored by the change over 1 day to 1 year. |
| **Market** | CNN's Fear & Greed Index with its seven parts and history, plus what the S&P 500 did after past readings in the same zone; indices, futures, VIX, yields, dollar, commodities and crypto; sector performance and a relative-rotation chart; market breadth (share above 50/200-day averages, new highs and lows); the Treasury yield curve and credit spreads; industry groups. |
| **Calendar** | CPI, jobs, PPI and Fed decision dates, each with how the current holdings moved on past release days; earnings for every company you own directly or through your ETFs, with each one's typical move in dollars for you; all earnings for the next two weeks. |
| **Insiders** | Open-market insider buys and sales (SEC Form 4, via Yahoo), cluster buys, the largest trades. |
| **Stock** (`stock.html?t=NVDA`) | TradingView chart, a Finviz-style snapshot, two years of closes with averages and earnings, moves on earnings and economic release days, earnings history with surprises, insider trades, ETF holdings and sectors, peers, and the position in your portfolio. |

Every page has an **Ask Claude** button: it copies a summary of your portfolio and the page you are
on, then opens claude.ai so you can paste it and ask a question. No API key is involved.

## Data sources

All free, no keys. Several are the JSON feeds the sources' own pages use rather than supported
APIs, so the pipeline treats a failed source as normal: it keeps the previous data and says so.

| Data | Source |
|---|---|
| Stock list, sectors, industries | Nasdaq screener download |
| ETF list | Nasdaq Trader symbol directory |
| Quotes, valuation, 52-week range, earnings date | Yahoo Finance quote endpoint (batched) |
| Two years of daily closes | Yahoo Finance spark endpoint (20 symbols per request) |
| Fundamentals, ETF holdings, insider trades | Yahoo Finance quoteSummary, about 2,000 symbols a night so each refreshes about weekly |
| S&P 500 members and weights | State Street's daily SPY holdings file |
| Nasdaq-100 members | Nasdaq (weights approximated from market caps) |
| Earnings dates, past and upcoming | Nasdaq earnings calendar, kept for two years |
| CPI, jobs report and PPI dates | BLS release archive and schedule |
| Fed meeting dates | Federal Reserve FOMC calendar |
| Treasury yields, credit spread, fed funds | FRED |
| Fear & Greed Index | CNN's data feed |

## How it runs

`.github/workflows/nightly.yml` runs on weekdays after the close (about 15 minutes):

1. Loads `state/` from the `state` branch: the fundamentals, earnings dates and insider trades that are
   built up over many runs.
2. `python -m pw.build` fetches everything, computes the technical fields (performance, RSI, moving
   averages, volatility, beta, crosses, breadth, rotation) and writes `site/data/`.
3. Pushes `state/` back to the `state` branch as a single commit (replaced each run, so the repository
   does not grow).
4. Publishes `site/` to GitHub Pages (only when the repository variable `PAGES_ENABLED` is `true`).

`site/data/` is never committed; it is built fresh each night.

## Holdings and privacy

Holdings are entered on the Portfolio page (typed in, or imported from a broker's positions CSV; account
numbers are ignored) and saved in the browser's `localStorage`. **Backup** downloads them as a file and
**Restore** loads that file on another device. The pipeline never sees them.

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
| `pw/fundamentals.py` | Rotating fundamentals, ETF holdings and insider trades |
| `pw/calendars.py` | Earnings and economic release dates |
| `pw/macro.py` | FRED series and the Fear & Greed Index |
| `pw/build.py` | The nightly build |
| `site/` | The static site: one HTML file per page, `assets/app.js` (shared UI and charts), `assets/pf.js` (portfolio math) and a script per page |

For information only, not investment advice.
