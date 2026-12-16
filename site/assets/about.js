/* About: how Portfolio Watch is built, where the data comes from, how the numbers are calculated. */
PW.boot('about.html', async (main) => {
  const { el, fmt } = PW;
  const [st, S] = await Promise.all([PW.optional('status.json'), PW.screener().catch(() => null)]);
  PF.prime && S && PF.prime(S);
  main.replaceChildren();
  const repo = 'https://github.com/akroeger2004/portfolio-watch';
  main.append(el('div', { class: 'page-head' }, el('div', null, el('div', { class: 'eyebrow', text: 'About the project' }),
    el('h1', { text: 'How Portfolio Watch works' }),
    el('div', { class: 'sub', text: 'A serverless market terminal: a scheduled Python pipeline, a static site, and portfolio math that runs in your browser.' })),
  el('div', { class: 'row' }, el('a', { class: 'btn primary', href: repo, target: '_blank', rel: 'noopener noreferrer' }, 'View the source on GitHub'),
    el('a', { class: 'btn', href: repo + '/issues', target: '_blank', rel: 'noopener noreferrer' }, 'Daily market reports'))));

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

  // architecture
  const node = (tag, title, text) => el('div', { class: 'node' }, el('div', { class: 'tag', text: tag }), el('h3', { text: title }), el('p', { text: text }));
  const arrow = () => el('div', { class: 'arrow', 'aria-hidden': 'true', text: '→' });
  main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Architecture' })),
    el('section', { class: 'card' },
      el('div', { class: 'flow' },
        node('Sources', '15 free feeds', 'Nasdaq, Yahoo Finance, CNN, FRED, BLS, the Federal Reserve, State Street and news feeds. No logins or API keys.'), arrow(),
        node('GitHub Actions', 'Nightly Python build', 'Runs after every close (plus a backup run). Fetches, cleans and computes 70+ fields per symbol in about 11 minutes.'), arrow(),
        node('State branch', 'Daily history', 'Fundamentals, calendars, insider trades, change logs and one snapshot per day, kept as a single replaced commit.'), arrow(),
        node('GitHub Pages', 'Static site', 'JSON data files and per-symbol histories, served from a CDN. A market report is also posted as a GitHub issue.'), arrow(),
        node('Your browser', 'Private analytics', 'Holdings live in localStorage. Look-through, risk, event studies and the calculator all run on your device.')),
      el('p', { class: 'note', text: 'There is no server and no database: the pipeline writes files, the site reads them, and the only state that lasts between runs is a git branch.' })));

  // stack
  main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Built with' })),
    el('section', { class: 'card' }, el('div', { class: 'stack' }, ['Python 3.12', 'curl_cffi', 'openpyxl', 'pytest (30 tests)', 'GitHub Actions', 'GitHub Pages', 'Vanilla JavaScript, no framework',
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
    main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Data sources in the latest run' }), el('a', { href: 'today.html#status', text: 'Full status →' })),
      el('section', { class: 'card' }, PW.table([
        { key: 'name', label: 'Step', fmt: (x) => x.name[0].toUpperCase() + x.name.slice(1) },
        { key: 'ok', label: 'Status', fmt: (x) => el('span', { class: x.ok ? 'src-ok' : 'src-bad', text: x.ok ? '✓ Working' : '✕ Failed' }) },
        { key: 'count', label: 'Items', num: true, fmt: (x) => fmt.int(x.count) },
        { key: 'seconds', label: 'Seconds', num: true, fmt: (x) => fmt.num(x.seconds, 1) },
      ], st.sources, { sort: 'seconds' })));
  }
  main.append(el('p', { class: 'note', style: { marginTop: '18px' }, text: 'Portfolio Watch is a personal project for information only. It is not investment advice, and the data can be delayed or wrong.' }));
  PW.claude.page = () => 'I am on the About page of Portfolio Watch, which explains how the site is built.';

  function tile(label, value, foot) {
    return el('div', { class: 'tile' }, el('div', { class: 'label', text: label }), el('div', { class: 'value', text: value }), el('div', { class: 'foot', text: foot }));
  }
});
