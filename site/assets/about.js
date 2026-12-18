/* About: how Market Manager is built, where the data comes from, how the numbers are calculated. */
PW.boot('about.html', async (main) => {
  const { el, fmt } = PW;
  const [st, S] = await Promise.all([PW.optional('status.json'), PW.screener().catch(() => null)]);
  PF.prime && S && PF.prime(S);
  main.replaceChildren();
  const repo = 'https://github.com/akroeger2004/portfolio-watch';
  main.append(el('div', { class: 'page-head' }, el('div', null, el('div', { class: 'eyebrow', text: 'About the project' }),
    el('h1', { text: 'How Market Manager works' }),
    el('div', { class: 'sub', text: 'A serverless market terminal: a scheduled Python pipeline, a static site, and portfolio math that runs in your browser.' })),
  el('div', { class: 'row' }, el('a', { class: 'btn primary', href: repo, target: '_blank', rel: 'noopener noreferrer' }, 'View the source on GitHub'),
    el('a', { class: 'btn', href: repo + '/issues', target: '_blank', rel: 'noopener noreferrer' }, 'Daily market reports'))));

  // ---------- the case study ----------
  const sec = (title, ...kids) => el('section', { class: 'card case' }, el('div', { class: 'eyebrow', text: title }), ...kids);
  const dl = (rows) => el('div', { class: 'case-dl' }, rows.map(([h, t, trade]) => el('div', null, el('h3', { text: h }), el('p', { text: t }), trade ? el('p', { class: 'case-trade', text: 'Trade-off: ' + trade }) : null)));
  main.append(el('div', { class: 'case-hero' },
    el('figure', { class: 'case-demo' }, el('img', { src: 'media/demo.gif', alt: 'A tour of Market Manager: the opening animation, the Brief, the Desk and the portfolio reports', loading: 'lazy', width: 960, height: 540 }),
      el('figcaption', { class: 'muted small', text: 'A one-minute tour: the home page, the Brief, the Desk’s three tabs and the portfolio reports.' }))),
    el('div', { class: 'grid cols-2 section' },
      sec('The problem', el('p', { text: 'Broker apps show your positions; market sites show the market. Neither puts the two together: what your ETFs really hold, how your money moves on a CPI morning, whether a deposit fixes or worsens your drift, how you are really doing after the timing of your deposits. The tools that do are expensive or built for professionals.' }),
        el('p', { text: 'I wanted one place that tells the day’s market as a story, digs into any part of it like a terminal, and measures one portfolio the way a wealth platform would, for free and without handing my holdings to anyone.' })),
      sec('What I built', el('ul', { class: 'case-list' }, [
        'A nightly Python pipeline that fetches 15 free sources, cleans them and computes 70+ fields for about 8,800 US stocks and ETFs.',
        'The Brief: the day told in ten chapters while the 503 S&P 500 companies move as one canvas of dots.',
        'The Desk: three tabs, each an overview plus twelve panels; every panel flips to explain itself and expands into a full chart, table or calculator.',
        'Portfolio analytics: time- and money-weighted returns from your transactions, rebalancing to targets, a risk report with stress tests, look-through exposure and event studies.',
        'A screener, heat maps, calendars, insider trades and comparisons, all on a static site with $0 hosting.',
      ].map((x) => el('li', { text: x }))))),
    sec('Decisions and trade-offs', dl([
      ['No server, no database', 'A scheduled GitHub Actions job writes JSON files and GitHub Pages serves them. Nothing to run, patch or pay for; the only lasting state is a git branch.', 'prices are from the close, refreshed about every hour while the market is open, not live ticks.'],
      ['Holdings never leave the browser', 'The portfolio, transactions and targets live in localStorage, and every portfolio calculation runs in the page. The pipeline only ever sees public market data.', 'no sync between devices, so there are backup and restore files instead.'],
      ['Free sources, built to fail softly', 'Each source has retries, a time budget and a fallback (Google News to Yahoo Finance, for example). Spikes are cleaned, and stale data is labelled rather than hidden.', 'more code paths to test, which the 35 pipeline tests and the browser smoke test cover.'],
      ['Two return measures, on purpose', 'Time-weighted return judges the investments and can be compared with the S&P 500; money-weighted return (IRR) is what your own deposits earned. They answer different questions, so both are shown.', 'transactions must be entered or imported for exact results; without them the page starts from cost basis and says so.'],
      ['Hand-built charts, no framework', 'Plain JavaScript with SVG and canvas keeps the site small and fast. When the Brief stuttered on slower laptops, profiling showed 100–170 ms stalls from 503 SVG dots; moving them to one canvas removed every long task.', 'more code to own than a charting library.'],
      ['Explain every number', 'Each Desk panel flips to show what it measures, how it is calculated and one fact from history. The methods are written out below.', 'more text to keep accurate as features change.'],
    ])),
    sec('What I would build next', el('ul', { class: 'case-list' }, [
      'Tax-lot selection for sales (highest cost first) to show the tax effect of rebalancing.',
      'Several accounts with different tax treatment (taxable, Roth, 401k) and asset location.',
      'A monthly client-style PDF report built from the same numbers.',
    ].map((x) => el('li', { text: x })))));

  // live numbers
  if (st) {
    const ok = (st.sources || []).filter((x) => x.ok).length;
    main.append(el('div', { class: 'tiles' },
      tile('Symbols tracked', fmt.int(st.items), 'US stocks and liquid ETFs'),
      tile('Data sources', `${ok} of ${(st.sources || []).length}`, 'answered in the last run'),
      tile('Last run', new Date(st.run_time || st.built).toLocaleDateString([], { month: 'short', day: 'numeric' }), `took ${Math.round(st.seconds / 60)} minutes`),
      tile('Daily history', fmt.int(st.days_with_success), `snapshots since ${fmt.date(st.first_run_date)}`),
      tile('Hosting cost', '$0', 'GitHub Actions and Pages')));
  }

  // who built it
  const A = PW.AUTHOR;
  main.append(el('section', { class: 'card author' }, el('div', { class: 'eyebrow', text: 'Who built it' }),
    el('h2', { text: `Designed and built by ${A.name}` }),
    el('p', { text: 'A personal project to see one portfolio in the context of the whole market: a tested Python data pipeline on GitHub Actions, a static site with hand-built charts, and the Desk. No frameworks, no paid data and no servers.' }),
    el('div', { class: 'row' }, el('a', { class: 'btn primary', href: A.github, target: '_blank', rel: 'noopener noreferrer' }, 'GitHub profile ↗'),
      A.linkedin ? el('a', { class: 'btn', href: A.linkedin, target: '_blank', rel: 'noopener noreferrer' }, 'LinkedIn ↗') : null,
      el('a', { class: 'btn', href: 'index.html' }, 'Open the Desk'))));

  // architecture
  const node = (tag, title, text) => el('div', { class: 'node' }, el('div', { class: 'tag', text: tag }), el('h3', { text: title }), el('p', { text: text }));
  const arrow = () => el('div', { class: 'arrow', 'aria-hidden': 'true', text: '→' });
  main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Architecture' })),
    el('section', { class: 'card' },
      el('div', { class: 'flow' },
        node('Sources', '15 free feeds', 'Nasdaq, Yahoo Finance, CNN, FRED, BLS, the Federal Reserve, State Street and news feeds. No logins or API keys.'), arrow(),
        node('GitHub Actions', 'Scheduled Python build', 'Runs after every close, about every hour while the market is open, and as a backup in the evening. Fetches, checks for bad prints, computes 70+ fields per symbol and gathers headlines in about 11 minutes.'), arrow(),
        node('State branch', 'Daily history', 'Fundamentals, calendars, insider trades, change logs and one snapshot per day, kept as a single replaced commit.'), arrow(),
        node('GitHub Pages', 'Static site', 'JSON data files and per-symbol histories, served from a CDN. A market report is also posted as a GitHub issue.'), arrow(),
        node('Your browser', 'The Desk and private analytics', 'The Brief tells the day as a story; the Desk has three tabs and 27 panels. Holdings live in localStorage; look-through, risk, event studies and the calculators run on your device.')),
      el('p', { class: 'note', text: 'There is no server and no database: the pipeline writes files, the site reads them, and the only state that lasts between runs is a git branch.' })));

  // stack
  main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Built with' })),
    el('section', { class: 'card' }, el('div', { class: 'stack' }, ['Python 3.12', 'curl_cffi', 'openpyxl', 'pytest (35 tests)', 'Playwright browser tests in CI', 'GitHub Actions', 'GitHub Pages', 'Vanilla JavaScript, no framework',
      'Hand-built SVG charts', 'Squarified treemaps', 'Service worker (installable, offline)', 'localStorage', 'TradingView widget', 'Claude'].map((x) => el('span', { text: x })))));

  // methodology
  const m = (title, text) => el('div', null, el('h3', { style: { marginBottom: '4px' }, text: title }), el('p', { class: 'muted small', text }));
  main.append(el('div', { class: 'section-title' }, el('h2', { text: 'How the numbers are calculated' })),
    el('section', { class: 'card' }, el('div', { class: 'grid cols-3' },
      m('Performance', 'Close-to-close percent change over 5, 21, 63, 126 and 252 trading days; year to date from the last close of the prior year.'),
      m('RSI and moving averages', '14-day RSI with Wilder’s smoothing. Distance from the 20-, 50- and 200-day simple moving averages. A golden cross is the 50-day crossing above the 200-day within 20 days.'),
      m('Volatility and beta', 'Standard deviation of daily returns × √252. Beta is the covariance of daily returns with SPY over a year, divided by SPY’s variance.'),
      m('Look-through exposure', 'VOO, SPY and IVV are split by State Street’s daily S&P 500 weights, QQQ and QQQM by Nasdaq-100 market caps, other funds by their top ten holdings.'),
      m('Event studies', 'For CPI, jobs, PPI and Fed days, your current holdings’ move on each past release day is compared with an ordinary day over two years.'),
      m('Earnings reactions', 'A report after the close is judged on the next day’s move; before the open, on the same day; with no time given, the larger of the two.'),
      m('Breadth and rotation', 'Share of stocks above their 50- and 200-day averages, counted daily. Rotation plots each sector’s 13-week return against the S&P 500 and its 4-week change.'),
      m('Fear & Greed', 'CNN’s index and its seven parts, saved daily. If the feed fails, the last reading is shown and marked as stale.'),
      m('Analyst and listing changes', 'Each daily snapshot is compared with the last: new and delisted stocks, and moves of 0.05+ in the average rating or 1%+ in the average target.'))));

  // privacy and Claude
  main.append(el('div', { class: 'grid cols-2 section' },
    el('section', { class: 'card' }, el('h2', { text: 'Privacy' }),
      el('p', { class: 'muted', text: 'Holdings, the watchlist, saved screens and settings are stored only in your browser’s local storage. They are never uploaded, never in the repository, and the pipeline never sees them. Backup downloads them as a file you can restore on another device.' })),
    el('section', { class: 'card', id: 'claude' }, el('h2', { text: 'Ask Claude' }),
      el('p', { class: 'muted', text: 'The Ask Claude button copies a plain-text summary of your portfolio and the page you are on, then opens claude.ai in a new tab. Paste it and ask your question. Nothing is sent until you paste it yourself, and no API key is involved.' }))));

  // sources
  if (st && st.sources) {
    main.append(el('div', { class: 'section-title', id: 'sources' }, el('h2', { text: 'Data sources in the latest run' }), el('a', { href: 'today.html#status', text: 'Full status →' })),
      el('section', { class: 'card' }, PW.table([
        { key: 'name', label: 'Step', fmt: (x) => x.name[0].toUpperCase() + x.name.slice(1) },
        { key: 'ok', label: 'Status', fmt: (x) => el('span', { class: x.ok ? 'src-ok' : 'src-bad', text: x.ok ? '✓ Working' : '✕ Failed' }) },
        { key: 'count', label: 'Items', num: true, fmt: (x) => fmt.int(x.count) },
        { key: 'seconds', label: 'Seconds', num: true, fmt: (x) => fmt.num(x.seconds, 1) },
      ], st.sources, { sort: 'seconds' })));
  }
  main.append(el('p', { class: 'note', style: { marginTop: '18px' }, text: 'Market Manager is a personal project for information only. It is not investment advice, and the data can be delayed or wrong.' }));
  PW.claude.page = () => 'I am on the About page of Market Manager, which explains how the site is built.';

  function tile(label, value, foot) {
    return el('div', { class: 'tile' }, el('div', { class: 'label', text: label }), el('div', { class: 'value', text: value }), el('div', { class: 'foot', text: foot }));
  }
});
