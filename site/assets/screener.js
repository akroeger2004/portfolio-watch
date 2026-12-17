/* Screener: every US stock and liquid ETF, Finviz-style filters, views, signals and saved screens.
   The whole screen lives in the URL (after #), so a screen can be bookmarked. */
PW.boot('screener.html', async (main) => {
  const { el, fmt, isNum } = PW;
  const S = await PW.screener();
  const cal = await PW.optional('calendar.json');
  const today = (cal && cal.today) || PW.todayISO();
  PF.prime(S);
  const mine = new Set(((PF.load() || {}).positions || []).map((p) => p.s));

  // ---------- columns ----------
  const C = {
    t: ['Ticker', 'tick'], n: ['Company', 'name'], sec: ['Sector', 'text'], ind: ['Industry', 'text'], ctry: ['Country', 'text'],
    exch: ['Exchange', 'text'], idx: ['Index', 'idx'], mcap: ['Market cap', 'big'], price: ['Price', 'price'], chg: ['Change', 'spct'],
    vol: ['Volume', 'bigv'], avgvol: ['Avg volume', 'bigv'], relvol: ['Rel volume', 'num'],
    pe: ['P/E', 'num'], fpe: ['Fwd P/E', 'num'], peg: ['PEG', 'num'], ps: ['P/S', 'num'], pb: ['P/B', 'num'], evebitda: ['EV/EBITDA', 'num'],
    divy: ['Dividend', 'pct'], payout: ['Payout', 'pct'], eps: ['EPS (ttm)', 'num'], feps: ['EPS next yr', 'num'],
    epsg: ['EPS growth', 'spct'], revg: ['Sales growth', 'spct'], gm: ['Gross margin', 'pct'], om: ['Oper. margin', 'pct'],
    npm: ['Net margin', 'pct'], roe: ['ROE', 'pct'], roa: ['ROA', 'pct'], de: ['Debt/Eq', 'num'], cr: ['Current ratio', 'num'],
    shortf: ['Short float', 'pct'], insown: ['Insider own', 'pct'], instown: ['Inst own', 'pct'], rec: ['Analyst rating', 'rec'],
    recn: ['Analysts', 'int'], target: ['Target', 'price'], upside: ['Upside', 'spct'],
    pw: ['Perf 1W', 'spct'], pm: ['Perf 1M', 'spct'], pq: ['Perf 3M', 'spct'], ph: ['Perf 6M', 'spct'], pytd: ['Perf YTD', 'spct'],
    py: ['Perf 1Y', 'spct'], p2y: ['Perf 2Y', 'spct'], rsi: ['RSI (14)', 'num1'], s20: ['vs SMA20', 'spct'], s50: ['vs SMA50', 'spct'],
    s200: ['vs SMA200', 'spct'], h52: ['From 52W high', 'spct'], l52: ['From 52W low', 'spct'], dd: ['From 2Y high', 'spct'],
    vol1m: ['Volatility', 'pct'], beta: ['Beta (1Y)', 'num'], beta5: ['Beta (5Y)', 'num'], gap: ['Gap', 'spct'], streak: ['Streak', 'streak'],
    earn: ['Earnings', 'date'], er: ['Expense ratio', 'pct3'], aum: ['Assets', 'big'], yld: ['Yield', 'pct'], ipo: ['IPO', 'text'], emp: ['Employees', 'int'],
    divrate: ['Dividend $/yr', 'num'], exdiv: ['Ex-dividend', 'date2'], gc: ['Golden cross (days ago)', 'int'], dc: ['Death cross (days ago)', 'int'],
  };
  const TITLES = {
    relvol: 'Today’s volume divided by the 3-month average', peg: 'P/E divided by expected earnings growth', rsi: 'Under 30 oversold, over 70 overbought',
    s20: 'Price against its 20-day average', s50: 'Price against its 50-day average', s200: 'Price against its 200-day average',
    vol1m: 'How much the price swung over the last month, as a yearly rate', beta: 'How much it moves when the S&P 500 moves 1% (last year, daily)',
    gap: 'Today’s open against yesterday’s close', streak: 'Days in a row up (+) or down (-)', epsg: 'Latest quarter against a year earlier',
    revg: 'Latest quarter against a year earlier', rec: '1 = strong buy, 3 = hold, 5 = sell (Yahoo average)', upside: 'Average analyst target against the price',
  };
  const VIEWS = {
    overview: ['Overview', ['t', 'n', 'sec', 'ind', 'ctry', 'mcap', 'pe', 'price', 'chg', 'vol']],
    valuation: ['Valuation', ['t', 'mcap', 'pe', 'fpe', 'peg', 'ps', 'pb', 'evebitda', 'eps', 'feps', 'divy', 'payout', 'price', 'chg']],
    financial: ['Financial', ['t', 'mcap', 'gm', 'om', 'npm', 'roe', 'roa', 'de', 'cr', 'revg', 'epsg', 'emp', 'price', 'chg']],
    ownership: ['Ownership', ['t', 'mcap', 'insown', 'instown', 'shortf', 'avgvol', 'relvol', 'recn', 'rec', 'target', 'upside', 'price', 'chg']],
    performance: ['Performance', ['t', 'pw', 'pm', 'pq', 'ph', 'pytd', 'py', 'p2y', 'vol1m', 'beta', 'relvol', 'price', 'chg']],
    technical: ['Technical', ['t', 'beta', 'rsi', 's20', 's50', 's200', 'h52', 'l52', 'gap', 'streak', 'relvol', 'earn', 'price', 'chg']],
    etf: ['ETFs', ['t', 'n', 'ind', 'aum', 'er', 'yld', 'pm', 'pytd', 'py', 'avgvol', 'price', 'chg']],
    dividends: ['Dividends', ['t', 'n', 'sec', 'divy', 'divrate', 'exdiv', 'payout', 'pe', 'epsg', 'py', 'price', 'chg']],
    charts: ['Charts', ['t', 'n', 'price', 'chg']],
    bubble: ['Bubble chart', ['t', 'n', 'price', 'chg']],
    custom: ['My columns', ['t', 'n', 'mcap', 'pe', 'fpe', 'revg', 'npm', 'pytd', 'rsi', 'upside', 'price', 'chg']],
  };

  try { const c = JSON.parse(localStorage.getItem('pw.cols')); if (Array.isArray(c) && c.length) VIEWS.custom[1] = c.filter((k) => C[k]); } catch (e) { /* default columns */ }
  const NUMERIC = Object.keys(C).filter((k) => ['big', 'bigv', 'price', 'spct', 'pct', 'pct3', 'num', 'num1', 'int', 'streak'].includes(C[k][1]));
  const parseAmount = (t) => {  // '2B', '500m', '12.5', '-5%' -> number
    const m = String(t || '').trim().replace(/[$,%\s]/g, '').match(/^(-?\d*\.?\d+)([kmbt])?$/i);
    if (!m) return null;
    return parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] || '').toLowerCase()] || 1);
  };

  // ---------- filters ----------
  const has = (k) => (r) => isNum(r[k]);
  const gt = (k, x) => (r) => isNum(r[k]) && r[k] > x;
  const lt = (k, x) => (r) => isNum(r[k]) && r[k] < x;
  const btw = (k, a, b) => (r) => isNum(r[k]) && r[k] >= a && r[k] < b;
  const under = (k, xs, f = (x) => x) => xs.map((x) => ['u' + x, 'Under ' + f(x), lt(k, x)]);
  const over = (k, xs, f = (x) => x) => xs.map((x) => ['o' + x, 'Over ' + f(x), gt(k, x)]);
  const pctOpts = (k, ups, downs) => [['up', 'Up', gt(k, 0)], ['down', 'Down', lt(k, 0)]]
    .concat(ups.map((x) => ['u' + x, `Up more than ${x}%`, gt(k, x)]), downs.map((x) => ['d' + x, `Down more than ${x}%`, lt(k, -x)]));
  const maOpts = (k) => [['above', 'Price above', gt(k, 0)], ['below', 'Price below', lt(k, 0)], ['a10', '10%+ above', gt(k, 10)],
    ['b10', '10%+ below', lt(k, -10)], ['a20', '20%+ above', gt(k, 20)], ['b20', '20%+ below', lt(k, -20)], ['near', 'Within 2%', (r) => isNum(r[k]) && Math.abs(r[k]) <= 2]];
  const uniq = (k, rows) => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort();
  const $ = (x) => '$' + x;
  const pc = (x) => x + '%';
  const B = 1e9, M = 1e6;
  const daysTo = (iso) => (iso ? PW.daysBetween(today, iso) : null);
  const FILTERS = [
    ['Descriptive', [
      ['type', 'Type', [['stock', 'Stocks', (r) => r.type === 'stock'], ['etf', 'ETFs', (r) => r.type === 'etf']]],
      ['idx', 'Index', [['sp', 'S&P 500', (r) => (r.idx || '').includes('S')], ['ndx', 'Nasdaq-100', (r) => (r.idx || '').includes('N')], ['none', 'Neither', (r) => !r.idx]]],
      ['exch', 'Exchange', [['nasdaq', 'Nasdaq', (r) => /nasdaq/i.test(r.exch || '')], ['nyse', 'NYSE', (r) => /^nyse$/i.test(r.exch || '')], ['amex', 'NYSE American / Arca', (r) => /american|arca|amex/i.test(r.exch || '')]]],
      ['sec', 'Sector', uniq('sec', S.rows).map((s) => [s, s, (r) => r.sec === s])],
      ['ind', 'Industry', uniq('ind', S.rows.filter((r) => r.type === 'stock')).map((s) => [s, s, (r) => r.ind === s])],
      ['ctry', 'Country', [['usa', 'USA', (r) => /united states|usa/i.test(r.ctry || '')], ['foreign', 'Outside the USA', (r) => r.ctry && !/united states|usa/i.test(r.ctry)]]
        .concat(uniq('ctry', S.rows).filter((c) => !/united states/i.test(c)).map((c) => [c, c, (r) => r.ctry === c]))],
      ['mcap', 'Market cap', [['mega', 'Mega ($200B+)', gt('mcap', 200 * B)], ['large', 'Large ($10B-$200B)', btw('mcap', 10 * B, 200 * B)], ['mid', 'Mid ($2B-$10B)', btw('mcap', 2 * B, 10 * B)],
        ['small', 'Small ($300M-$2B)', btw('mcap', 300 * M, 2 * B)], ['micro', 'Micro ($50M-$300M)', btw('mcap', 50 * M, 300 * M)], ['nano', 'Nano (under $50M)', lt('mcap', 50 * M)],
        ['olarge', '+Large (over $10B)', gt('mcap', 10 * B)], ['omid', '+Mid (over $2B)', gt('mcap', 2 * B)], ['osmall', '+Small (over $300M)', gt('mcap', 300 * M)], ['usmall', '-Small (under $2B)', lt('mcap', 2 * B)]]],
      ['price', 'Price', under('price', [5, 10, 20, 50], $).concat(over('price', [5, 10, 20, 50, 100, 500], $))],
      ['avgvol', 'Average volume', over('avgvol', [50e3, 100e3, 500e3, 1e6, 5e6], (x) => fmt.big(x)).concat(under('avgvol', [100e3, 500e3], (x) => fmt.big(x)))],
      ['relvol', 'Relative volume', over('relvol', [1.5, 2, 3, 5]).concat(under('relvol', [0.5, 1]))],
      ['divy', 'Dividend yield', [['none', 'None', (r) => !r.divy], ['pos', 'Positive', gt('divy', 0)]].concat(over('divy', [1, 2, 3, 4, 5, 8], pc))],
      ['exdiv', 'Ex-dividend date', [['week', 'Next 7 days', (r) => r.exdiv && daysTo(r.exdiv) >= 0 && daysTo(r.exdiv) <= 7],
        ['2weeks', 'Next 14 days', (r) => r.exdiv && daysTo(r.exdiv) >= 0 && daysTo(r.exdiv) <= 14], ['month', 'Next 30 days', (r) => r.exdiv && daysTo(r.exdiv) >= 0 && daysTo(r.exdiv) <= 30]]],
      ['earn', 'Earnings date', [['today', 'Today', (r) => daysTo(r.earn) === 0], ['tomorrow', 'Tomorrow', (r) => daysTo(r.earn) === 1],
        ['week', 'Next 7 days', (r) => r.earn && daysTo(r.earn) >= 0 && daysTo(r.earn) <= 7], ['2weeks', 'Next 14 days', (r) => r.earn && daysTo(r.earn) >= 0 && daysTo(r.earn) <= 14],
        ['month', 'Next 30 days', (r) => r.earn && daysTo(r.earn) >= 0 && daysTo(r.earn) <= 30]]],
      ['rec', 'Analyst rating', [['sbuy', 'Strong buy (1-1.5)', (r) => isNum(r.rec) && r.rec <= 1.5], ['buy', 'Buy or better (under 2.5)', lt('rec', 2.5)],
        ['hold', 'Hold (2.5-3.5)', btw('rec', 2.5, 3.5)], ['sell', 'Sell or worse (over 3.5)', gt('rec', 3.5)]]],
      ['upside', 'Target upside', [['o10', 'Over 10%', gt('upside', 10)], ['o20', 'Over 20%', gt('upside', 20)], ['o50', 'Over 50%', gt('upside', 50)], ['below', 'Below the price', lt('upside', 0)]]],
      ['shortf', 'Short float', over('shortf', [5, 10, 15, 20, 30], pc).concat(under('shortf', [5], pc))],
      ['instown', 'Institutional ownership', over('instown', [10, 30, 50, 70, 90], pc).concat(under('instown', [10, 30], pc))],
      ['insown', 'Insider ownership', over('insown', [5, 10, 20, 30, 50], pc).concat(under('insown', [1, 5], pc))],
      ['ipo', 'IPO', [['1y', 'In the last year', (r) => r.ipo >= +today.slice(0, 4) - 1], ['3y', 'In the last 3 years', (r) => r.ipo >= +today.slice(0, 4) - 3],
        ['5y', 'In the last 5 years', (r) => r.ipo >= +today.slice(0, 4) - 5], ['old', 'More than 10 years ago', (r) => r.ipo && r.ipo < +today.slice(0, 4) - 10]]],
    ]],
    ['Fundamental', [
      ['pe', 'P/E', [['low', 'Low (under 15)', btw('pe', 0, 15)], ['prof', 'Profitable (over 0)', gt('pe', 0)], ['high', 'High (over 50)', gt('pe', 50)]].concat(under('pe', [5, 10, 20, 25, 30, 40]), over('pe', [10, 20, 30, 40]))],
      ['fpe', 'Forward P/E', [['low', 'Low (under 15)', btw('fpe', 0, 15)], ['prof', 'Profitable (over 0)', gt('fpe', 0)], ['high', 'High (over 50)', gt('fpe', 50)]].concat(under('fpe', [10, 20, 30]), over('fpe', [20, 30]))],
      ['peg', 'PEG', [['low', 'Low (under 1)', btw('peg', 0, 1)], ['u2', 'Under 2', btw('peg', 0, 2)], ['high', 'High (over 2)', gt('peg', 2)]]],
      ['ps', 'Price/Sales', under('ps', [1, 2, 3, 5, 10]).concat(over('ps', [5, 10, 20]))],
      ['pb', 'Price/Book', under('pb', [1, 2, 3, 5]).concat(over('pb', [5, 10]))],
      ['evebitda', 'EV/EBITDA', [['pos', 'Positive', gt('evebitda', 0)]].concat(under('evebitda', [5, 10, 15, 20]).map((o) => [o[0], o[1], (r) => r.evebitda > 0 && r.evebitda < +o[0].slice(1)]), over('evebitda', [20, 40]))],
      ['epsg', 'EPS growth (quarter, yearly)', [['neg', 'Negative', lt('epsg', 0)], ['pos', 'Positive', gt('epsg', 0)]].concat(over('epsg', [10, 20, 30, 50, 100], pc))],
      ['revg', 'Sales growth (quarter, yearly)', [['neg', 'Negative', lt('revg', 0)], ['pos', 'Positive', gt('revg', 0)]].concat(over('revg', [5, 10, 20, 30, 50], pc))],
      ['gm', 'Gross margin', [['pos', 'Positive', gt('gm', 0)]].concat(over('gm', [20, 40, 60, 80], pc))],
      ['om', 'Operating margin', [['neg', 'Negative', lt('om', 0)], ['pos', 'Positive', gt('om', 0)]].concat(over('om', [10, 20, 30, 40], pc))],
      ['npm', 'Net margin', [['neg', 'Negative', lt('npm', 0)], ['pos', 'Positive', gt('npm', 0)]].concat(over('npm', [10, 20, 30], pc))],
      ['roe', 'Return on equity', [['neg', 'Negative', lt('roe', 0)], ['pos', 'Positive', gt('roe', 0)]].concat(over('roe', [10, 15, 20, 30], pc))],
      ['roa', 'Return on assets', [['neg', 'Negative', lt('roa', 0)], ['pos', 'Positive', gt('roa', 0)]].concat(over('roa', [5, 10, 15], pc))],
      ['de', 'Debt/Equity', under('de', [0.1, 0.5, 1]).concat(over('de', [1, 2]))],
      ['cr', 'Current ratio', over('cr', [1, 1.5, 2, 3]).concat(under('cr', [1]))],
      ['payout', 'Payout ratio', [['none', 'None', (r) => !r.payout], ['pos', 'Positive', gt('payout', 0)]].concat(under('payout', [50], pc), over('payout', [50, 100], pc))],
    ]],
    ['Technical', [
      ['chg', 'Change today', pctOpts('chg', [2, 5, 10], [2, 5, 10])],
      ['pw', 'Performance 1W', pctOpts('pw', [5, 10, 20], [5, 10, 20])],
      ['pm', 'Performance 1M', pctOpts('pm', [10, 20, 30], [10, 20, 30])],
      ['pq', 'Performance 3M', pctOpts('pq', [10, 20, 50], [10, 20, 50])],
      ['pytd', 'Performance YTD', pctOpts('pytd', [10, 20, 50, 100], [10, 20, 50])],
      ['py', 'Performance 1Y', pctOpts('py', [10, 20, 50, 100], [10, 20, 50])],
      ['rsi', 'RSI (14)', [['os', 'Oversold (under 30)', lt('rsi', 30)], ['u40', 'Under 40', lt('rsi', 40)], ['mid', 'Neutral (40-60)', btw('rsi', 40, 60)],
        ['o60', 'Over 60', gt('rsi', 60)], ['ob', 'Overbought (over 70)', gt('rsi', 70)]]],
      ['s20', '20-day average', maOpts('s20')],
      ['s50', '50-day average', maOpts('s50').concat([['x200a', '50-day above 200-day', (r) => isNum(r.s50) && isNum(r.s200) && r.s200 > r.s50], ['x200b', '50-day below 200-day', (r) => isNum(r.s50) && isNum(r.s200) && r.s200 < r.s50]])],
      ['s200', '200-day average', maOpts('s200')],
      ['cross', 'Moving-average cross (20 days)', [['golden', 'Golden cross (50 above 200)', (r) => r.gc != null], ['death', 'Death cross (50 below 200)', (r) => r.dc != null]]],
      ['h52', '52-week high/low', [['nh', 'New high', (r) => r.nh === 1], ['nl', 'New low', (r) => r.nl === 1], ['w5', 'Within 5% of high', (r) => isNum(r.h52) && r.h52 >= -5],
        ['w10', 'Within 10% of high', (r) => isNum(r.h52) && r.h52 >= -10], ['b20', '20%+ below high', lt('h52', -20)], ['b30', '30%+ below high', lt('h52', -30)],
        ['b50', '50%+ below high', lt('h52', -50)], ['l10', 'Within 10% of low', (r) => isNum(r.l52) && r.l52 <= 10], ['a50', '50%+ above low', gt('l52', 50)], ['a100', '100%+ above low', gt('l52', 100)]]],
      ['gap', 'Gap', pctOpts('gap', [2, 5], [2, 5])],
      ['vol1m', 'Volatility (1 month)', [['u20', 'Under 20%', lt('vol1m', 20)], ['m', '20-40%', btw('vol1m', 20, 40)], ['o40', 'Over 40%', gt('vol1m', 40)], ['o60', 'Over 60%', gt('vol1m', 60)], ['o100', 'Over 100%', gt('vol1m', 100)]]],
      ['beta', 'Beta (1 year)', [['u05', 'Under 0.5', lt('beta', 0.5)], ['m', '0.5 to 1', btw('beta', 0.5, 1)], ['o1', 'Over 1', gt('beta', 1)], ['o15', 'Over 1.5', gt('beta', 1.5)], ['o2', 'Over 2', gt('beta', 2)]]],
      ['streak', 'Streak', [['u3', 'Up 3+ days in a row', (r) => r.streak >= 3], ['d3', 'Down 3+ days in a row', (r) => r.streak <= -3], ['u5', 'Up 5+ days', (r) => r.streak >= 5], ['d5', 'Down 5+ days', (r) => r.streak <= -5]]],
      ['er', 'ETF expense ratio', [['u01', 'Under 0.1%', (r) => isNum(r.er) && r.er < 0.1], ['u02', 'Under 0.2%', (r) => isNum(r.er) && r.er < 0.2], ['u05', 'Under 0.5%', (r) => isNum(r.er) && r.er < 0.5], ['o05', 'Over 0.5%', gt('er', 0.5)]]],
    ]],
  ];
  const FDEF = {};
  FILTERS.forEach(([, list]) => list.forEach(([key, label, opts]) => { FDEF[key] = { key, label, opts: Object.fromEntries(opts.map(([id, l, fn]) => [id, { id, label: l, fn }])), order: opts.map((o) => o[0]) }; }));

  const SIGNALS = [
    ['gainers', 'Top gainers', { f: { mcap: 'osmall', price: 'o5' }, s: 'chg', d: 'desc' }],
    ['losers', 'Top losers', { f: { mcap: 'osmall', price: 'o5' }, s: 'chg', d: 'asc' }],
    ['active', 'Most active', { f: {}, s: 'vol', d: 'desc' }],
    ['unusual', 'Unusual volume', { f: { relvol: 'o2', avgvol: 'o100000' }, s: 'relvol', d: 'desc' }],
    ['highs', 'New 52-week high', { f: { h52: 'nh' }, s: 'mcap', d: 'desc' }],
    ['lows', 'New 52-week low', { f: { h52: 'nl' }, s: 'mcap', d: 'desc' }],
    ['oversold', 'Oversold', { f: { rsi: 'os', mcap: 'osmall' }, s: 'rsi', d: 'asc' }],
    ['overbought', 'Overbought', { f: { rsi: 'ob', mcap: 'osmall' }, s: 'rsi', d: 'desc' }],
    ['golden', 'Golden cross', { f: { cross: 'golden' }, s: 'mcap', d: 'desc' }],
    ['death', 'Death cross', { f: { cross: 'death' }, s: 'mcap', d: 'desc' }],
    ['gapup', 'Gap up', { f: { gap: 'u2', mcap: 'osmall' }, s: 'gap', d: 'desc' }],
    ['gapdown', 'Gap down', { f: { gap: 'd2', mcap: 'osmall' }, s: 'gap', d: 'asc' }],
    ['earnings', 'Earnings this week', { f: { earn: 'week' }, s: 'mcap', d: 'desc' }],
    ['value', 'Cheap and profitable', { f: { pe: 'low', roe: 'o15', mcap: 'omid', de: 'u1' }, s: 'pe', d: 'asc' }],
    ['growth', 'Fast growers', { f: { revg: 'o20', epsg: 'o20', mcap: 'omid' }, s: 'revg', d: 'desc' }],
    ['dividend', 'Dividend payers', { f: { divy: 'o3', mcap: 'olarge', payout: 'u50' }, s: 'divy', d: 'desc' }],
  ];

  // ---------- state in the URL ----------
  const st = { f: {}, v: 'overview', s: 'mcap', d: 'desc', q: '', p: 0, mine: false, sig: '', w: false, r: [] };
  const picked = new Set();  // rows ticked for Compare
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    st.f = {};
    (h.get('f') || '').split(';').filter(Boolean).forEach((x) => { const [k, o] = x.split(':'); if (FDEF[k] && FDEF[k].opts[o]) st.f[k] = o; });
    st.v = VIEWS[h.get('v')] ? h.get('v') : 'overview';
    st.s = C[h.get('s')] ? h.get('s') : 'mcap';
    st.d = h.get('d') === 'asc' ? 'asc' : 'desc';
    st.q = h.get('q') || '';
    st.p = +h.get('p') || 0;
    st.mine = h.get('mine') === '1';
    st.sig = h.get('sig') || '';
    if (st.sig && !h.get('f')) {
      const sg = SIGNALS.find((x) => x[0] === st.sig);
      if (sg) { st.f = { ...sg[2].f }; st.s = sg[2].s; st.d = sg[2].d; }
    }
    st.w = h.get('w') === '1';
    st.r = (h.get('r') || '').split(';').filter(Boolean).map((x) => { const [k, lo, hi] = x.split(':'); return { k, lo: lo === '' ? null : +lo, hi: hi === '' ? null : +hi }; })
      .filter((x) => C[x.k] && (isNum(x.lo) || isNum(x.hi)));
  }
  function writeHash() {
    const h = new URLSearchParams();
    const f = Object.entries(st.f).map(([k, o]) => k + ':' + o).join(';');
    if (f) h.set('f', f);
    if (st.v !== 'overview') h.set('v', st.v);
    if (st.s !== 'mcap') h.set('s', st.s);
    if (st.d !== 'desc') h.set('d', st.d);
    if (st.q) h.set('q', st.q);
    if (st.p) h.set('p', st.p);
    if (st.mine) h.set('mine', '1');
    if (st.sig) h.set('sig', st.sig);
    if (st.w) h.set('w', '1');
    if (st.r.length) h.set('r', st.r.map((x) => `${x.k}:${isNum(x.lo) ? x.lo : ''}:${isNum(x.hi) ? x.hi : ''}`).join(';'));
    history.replaceState(null, '', '#' + h.toString());
  }
  readHash();

  // ---------- layout ----------
  main.replaceChildren();
  const count = el('span', { class: 'muted' });
  main.append(el('div', { class: 'page-head' },
    el('div', null, el('h1', { text: 'Screener' }), el('div', { class: 'sub' }, `${fmt.int(S.rows.length)} US stocks and ETFs · prices as of the ${fmt.dateLong(S.asof)} close · `, count))));
  const signalsBox = el('div', { class: 'chips' });
  const savedBox = el('div', { class: 'chips' });
  const search = el('input', { type: 'search', placeholder: 'Search ticker or company', 'aria-label': 'Search ticker or company', value: st.q, style: { width: '220px' } });
  const mineBox = el('input', { type: 'checkbox', checked: st.mine });
  const watchBox = el('input', { type: 'checkbox', checked: st.w });
  const rangeField = el('select', { 'aria-label': 'Field for a range filter' }, NUMERIC.map((k) => el('option', { value: k, text: C[k][0] })));
  const rangeLo = el('input', { type: 'text', placeholder: 'min', 'aria-label': 'Minimum', style: { width: '80px' } });
  const rangeHi = el('input', { type: 'text', placeholder: 'max', 'aria-label': 'Maximum', style: { width: '80px' } });
  const rangeChips = el('div', { class: 'chips' });
  const compareBtn = el('button', { class: 'btn small', type: 'button', onclick: () => { if (picked.size) location.href = 'compare.html?t=' + [...picked].slice(0, 8).join(','); } }, 'Compare ticked');
  const groupTabs = el('div', { class: 'tabs' });
  const filtersBox = el('div', { class: 'filters' });
  const activeBox = el('div', { class: 'chips', style: { marginTop: '8px' } });
  let group = 'Descriptive';
  const nlInput = el('input', { type: 'text', placeholder: 'Describe a screen: “profitable tech under $50B with dividends”, “oversold large caps”, “fast-growing healthcare near highs”', 'aria-label': 'Describe a screen in plain English' });
  const understood = el('div', { class: 'understood' });
  nlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyPlain(nlInput.value); });
  main.append(el('section', { class: 'card' },
    el('div', { class: 'nl-search', style: { marginBottom: '6px' } }, nlInput, el('button', { class: 'btn primary', type: 'button', style: { height: '40px' }, onclick: () => applyPlain(nlInput.value) }, 'Screen')),
    understood,
    el('div', { class: 'row', style: { margin: '12px 0 10px' } }, el('b', { text: 'Signals' }), signalsBox),
    el('div', { class: 'row', style: { marginBottom: '10px' } }, search,
      el('label', { class: 'check' }, mineBox, 'Only my holdings'), el('label', { class: 'check' }, watchBox, 'Only my watchlist ★'), el('span', { class: 'spacer' }),
      el('button', { class: 'btn small', onclick: saveScreen }, 'Save screen'),
      el('button', { class: 'btn small', onclick: () => { st.f = {}; st.r = []; st.sig = ''; st.q = ''; search.value = ''; st.p = 0; render(); } }, 'Reset')),
    groupTabs, filtersBox, activeBox,
    el('div', { class: 'range-filter', style: { marginTop: '10px' } }, el('b', { text: 'Range on any number:' }), rangeField, rangeLo, 'to', rangeHi,
      el('button', { class: 'btn small', type: 'button', onclick: addRange }, 'Add'), el('span', { class: 'muted small', text: 'Use K, M, B or T for big numbers (2B = $2 billion). Percent fields are in %.' })),
    el('div', { style: { marginTop: '6px' } }, rangeChips),
    el('div', { class: 'row', style: { marginTop: '8px' } }, el('span', { class: 'muted small', text: 'Saved screens:' }), savedBox)));
  const viewTabs = el('div', { class: 'tabs' });
  const tableBox = el('div');
  const pager = el('div', { class: 'pager' });
  main.append(el('section', { class: 'card section' },
    el('div', { class: 'row' }, viewTabs, el('span', { class: 'spacer' }),
      el('button', { class: 'btn small', type: 'button', onclick: pickColumns }, 'My columns…'), compareBtn,
      el('button', { class: 'claude-btn small', type: 'button', onclick: () => PW.ask() }, PW.icon('claude', 14, '#fff'), 'Ask Claude about these'),
      el('button', { class: 'btn small', onclick: exportCSV }, 'Export CSV')),
    tableBox, pager));

  search.addEventListener('input', () => { st.q = search.value.trim(); st.p = 0; render(); });
  mineBox.addEventListener('change', () => { st.mine = mineBox.checked; st.p = 0; render(); });
  watchBox.addEventListener('change', () => { st.w = watchBox.checked; st.p = 0; render(); });
  function addRange() {
    const lo = parseAmount(rangeLo.value), hi = parseAmount(rangeHi.value);
    if (!isNum(lo) && !isNum(hi)) { PW.toast('Enter a minimum, a maximum, or both.'); return; }
    st.r = st.r.filter((x) => x.k !== rangeField.value).concat([{ k: rangeField.value, lo, hi }]);
    rangeLo.value = ''; rangeHi.value = ''; st.p = 0; render();
  }
  [rangeLo, rangeHi].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') addRange(); }));
  function pickColumns() {
    const chosen = new Set(VIEWS.custom[1]);
    const groups = [['Descriptive', ['t', 'n', 'sec', 'ind', 'ctry', 'exch', 'idx', 'mcap', 'price', 'chg', 'vol', 'avgvol', 'relvol', 'earn', 'exdiv', 'ipo', 'emp']],
      ['Valuation', ['pe', 'fpe', 'peg', 'ps', 'pb', 'evebitda', 'eps', 'feps', 'divy', 'divrate', 'payout']],
      ['Financial', ['gm', 'om', 'npm', 'roe', 'roa', 'de', 'cr', 'revg', 'epsg']],
      ['Ownership and analysts', ['insown', 'instown', 'shortf', 'rec', 'recn', 'target', 'upside']],
      ['Performance', ['pw', 'pm', 'pq', 'ph', 'pytd', 'py', 'p2y']],
      ['Technical', ['rsi', 's20', 's50', 's200', 'h52', 'l52', 'dd', 'vol1m', 'beta', 'beta5', 'gap', 'streak', 'gc', 'dc']],
      ['ETF', ['er', 'aum', 'yld']]];
    const boxes = {};
    const dlg = el('dialog');
    dlg.append(el('div', { class: 'dlg-head' }, el('h2', { text: 'My columns' }), el('button', { class: 'btn ghost', type: 'button', onclick: () => dlg.close() }, 'Close')),
      el('div', { class: 'dlg-body' }, groups.map(([g, keys]) => el('div', { style: { marginBottom: '12px' } }, el('h3', { style: { marginBottom: '6px' }, text: g }),
        el('div', { class: 'check-grid' }, keys.filter((k) => C[k]).map((k) => el('label', { class: 'check' }, (boxes[k] = el('input', { type: 'checkbox', checked: chosen.has(k), disabled: k === 't' })), C[k][0])))))),
      el('div', { class: 'dlg-foot' }, el('button', { class: 'btn', type: 'button', onclick: () => { localStorage.removeItem('pw.cols'); location.reload(); } }, 'Reset to default'),
        el('button', { class: 'btn primary', type: 'button', onclick: () => {
          const keys = ['t'].concat(Object.keys(boxes).filter((k) => k !== 't' && boxes[k].checked));
          VIEWS.custom[1] = keys;
          localStorage.setItem('pw.cols', JSON.stringify(keys));
          st.v = 'custom'; dlg.close(); render();
        } }, 'Show these columns')));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  let result = [];
  const PAGE = 100;

  function drawControls() {
    signalsBox.replaceChildren(...SIGNALS.map(([id, label, cfg]) => el('button', {
      class: 'chip' + (st.sig === id ? ' on' : ''), type: 'button',
      onclick: () => {
        if (st.sig === id) { st.sig = ''; st.f = {}; } else { st.sig = id; st.f = { ...cfg.f }; st.s = cfg.s; st.d = cfg.d; }
        st.p = 0; render();
      },
    }, label)));
    groupTabs.replaceChildren(...FILTERS.map(([g, list]) => {
      const n = list.filter(([k]) => st.f[k]).length;
      return el('button', { class: g === group ? 'on' : null, type: 'button', onclick: () => { group = g; drawControls(); } }, g + (n ? ` (${n})` : ''));
    }), el('button', { class: group === 'All' ? 'on' : null, type: 'button', onclick: () => { group = 'All'; drawControls(); } }, 'All'));
    const list = FILTERS.filter(([g]) => group === 'All' || g === group).flatMap(([, l]) => l);
    filtersBox.replaceChildren(...list.map(([key, label]) => {
      const def = FDEF[key];
      let ids = def.order;
      if (key === 'ind' && st.f.sec) ids = ids.filter((id) => S.rows.some((r) => r.sec === st.f.sec && r.ind === id));
      const sel = el('select', { 'aria-label': label }, el('option', { value: '', text: 'Any' }),
        ids.map((id) => el('option', { value: id, selected: st.f[key] === id, text: def.opts[id].label })));
      sel.addEventListener('change', () => { if (sel.value) st.f[key] = sel.value; else delete st.f[key]; st.sig = ''; st.p = 0; render(); });
      return el('div', { class: 'filter' + (st.f[key] ? ' on' : '') }, el('label', { text: label }), sel);
    }));
    activeBox.replaceChildren(...Object.entries(st.f).map(([k, o]) => el('button', {
      class: 'chip on', type: 'button', title: 'Remove this filter',
      onclick: () => { delete st.f[k]; st.sig = ''; st.p = 0; render(); },
    }, `${FDEF[k].label}: ${FDEF[k].opts[o].label}`, el('span', { class: 'x', text: '✕' }))));
    const show = (k, x) => (!isNum(x) ? '' : ['big', 'bigv'].includes(C[k][1]) ? fmt.big(x) : fmt.num(x, Math.abs(x) < 10 ? 2 : 0));
    rangeChips.replaceChildren(...st.r.map((x) => el('button', { class: 'chip on', type: 'button', title: 'Remove this range',
      onclick: () => { st.r = st.r.filter((y) => y !== x); st.p = 0; render(); } },
    `${C[x.k][0]}: ${isNum(x.lo) ? show(x.k, x.lo) : 'any'} to ${isNum(x.hi) ? show(x.k, x.hi) : 'any'}`, el('span', { class: 'x', text: '✕' }))));
    compareBtn.textContent = `Compare ticked (${picked.size})`;
    compareBtn.disabled = !picked.size;
    const saved = JSON.parse(localStorage.getItem('pw.screens') || '[]');
    savedBox.replaceChildren(...(saved.length ? saved.map((x, i) => el('span', { class: 'row', style: { gap: '2px' } },
      el('a', { class: 'chip', href: '#' + x.hash, onclick: () => setTimeout(() => { readHash(); search.value = st.q; mineBox.checked = st.mine; watchBox.checked = st.w; render(); }, 0) }, x.name),
      el('button', { class: 'btn small ghost', title: 'Delete', onclick: () => { saved.splice(i, 1); localStorage.setItem('pw.screens', JSON.stringify(saved)); drawControls(); } }, '✕')))
      : [el('span', { class: 'faint small', text: 'none yet' })]));
    viewTabs.replaceChildren(...Object.entries(VIEWS).map(([k, [label]]) => el('button', { class: st.v === k ? 'on' : null, type: 'button', onclick: () => { st.v = k; render(); } }, label)));
  }

  function filtered() {
    const fns = Object.entries(st.f).map(([k, o]) => FDEF[k].opts[o].fn);
    const q = st.q.toUpperCase();
    let rows = S.rows.filter((r) => fns.every((fn) => fn(r)));
    if (q) rows = rows.filter((r) => r.t.startsWith(q) || (r.n || '').toUpperCase().includes(q));
    if (st.mine) rows = rows.filter((r) => mine.has(r.t));
    if (st.w) { const w = new Set(PW.watch.list()); rows = rows.filter((r) => w.has(r.t)); }
    st.r.forEach((x) => { rows = rows.filter((r) => isNum(r[x.k]) && (!isNum(x.lo) || r[x.k] >= x.lo) && (!isNum(x.hi) || r[x.k] <= x.hi)); });
    if (st.v === 'etf' && !st.f.type) rows = rows.filter((r) => r.type === 'etf');
    const k = st.s, dir = st.d === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const va = a[k], vb = b[k];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
    });
    return rows;
  }

  function cell(r, k) {
    const v = r[k], type = C[k][1];
    switch (type) {
      case 'tick': return el('td', null, el('span', { class: 'tk-live' }, PW.tickerLink(r.t), PW.liveBtn(r.t, { row: r, name: r.n, label: '' })));
      case 'name': return el('td', { class: 'name', title: v || '' }, v || '–');
      case 'text': return el('td', { class: 'name' }, v == null ? '–' : String(v));
      case 'idx': return el('td', null, v ? v.replace('S', 'S&P ').replace('N', 'NDX').trim() : '');
      case 'big': return el('td', { class: 'num' }, fmt.big(v));
      case 'bigv': return el('td', { class: 'num' }, fmt.big(v));
      case 'price': return el('td', { class: 'num' }, fmt.price(v));
      case 'spct': return el('td', { class: 'num ' + PW.cls(v) }, fmt.signedPct(v));
      case 'pct': return el('td', { class: 'num' }, fmt.pct(v));
      case 'pct3': return el('td', { class: 'num' }, isNum(v) ? fmt.num(v, 2) + '%' : '–');
      case 'num1': return el('td', { class: 'num' + (isNum(v) && v < 30 ? ' up' : isNum(v) && v > 70 ? ' down' : '') }, fmt.num(v, 1));
      case 'int': return el('td', { class: 'num' }, fmt.int(v));
      case 'date': return el('td', { class: 'num' }, v ? fmt.date(v) + (r.earnt ? ' ' + r.earnt.toUpperCase() : '') : '–');
      case 'date2': return el('td', { class: 'num' }, v ? fmt.date(v) : '–');
      case 'rec': return el('td', { class: 'num', title: recLabel(v) }, isNum(v) ? fmt.num(v, 1) + ' ' + recLabel(v) : '–');
      case 'streak': return el('td', { class: 'num ' + PW.cls(v) }, isNum(v) && v ? (v > 0 ? '+' : '') + v : '0');
      default: return el('td', { class: 'num' }, fmt.num(v));
    }
  }
  const recLabel = (v) => (!isNum(v) ? '' : v <= 1.5 ? 'Strong buy' : v <= 2.5 ? 'Buy' : v <= 3.5 ? 'Hold' : v <= 4.5 ? 'Underperform' : 'Sell');

  function drawTable() {
    if (st.v === 'charts') { drawCharts(); return; }
    if (st.v === 'bubble') { drawBubbles(); return; }
    const keys = VIEWS[st.v][1];
    const pages = Math.max(1, Math.ceil(result.length / PAGE));
    st.p = Math.min(st.p, pages - 1);
    const rows = result.slice(st.p * PAGE, st.p * PAGE + PAGE);
    const t = el('table', { class: 'data' },
      el('thead', null, el('tr', null, el('th', { title: 'Tick to compare' }, '⇄'), el('th', { title: 'Watchlist' }, '★'), el('th', { class: 'num', text: 'No.' }), keys.map((k) => el('th', {
        class: 'sortable' + (C[k][1] !== 'text' && C[k][1] !== 'name' && C[k][1] !== 'tick' ? ' th-num' : '') + (st.s === k ? ' sorted' + (st.d === 'asc' ? ' asc' : '') : ''),
        title: TITLES[k] || null, scope: 'col',
        onclick: () => { if (st.s === k) st.d = st.d === 'asc' ? 'desc' : 'asc'; else { st.s = k; st.d = ['t', 'n', 'sec', 'ind', 'ctry', 'earn'].includes(k) ? 'asc' : 'desc'; } st.p = 0; render(); },
      }, C[k][0])))),
      el('tbody', null, rows.map((r, i) => el('tr', { class: mine.has(r.t) ? 'mine' : null },
        el('td', null, tick(r.t)), el('td', null, PW.star(r.t)), el('td', { class: 'num faint', text: String(st.p * PAGE + i + 1) }), keys.map((k) => cell(r, k))))));
    tableBox.replaceChildren(el('div', { class: 'table-wrap' }, t));
    if (!result.length) tableBox.append(el('div', { class: 'empty', text: 'No matches. Loosen a filter.' }));
    pager.replaceChildren(
      el('span', { class: 'muted small', text: result.length ? `${fmt.int(st.p * PAGE + 1)}-${fmt.int(Math.min(result.length, (st.p + 1) * PAGE))} of ${fmt.int(result.length)}` : '' }),
      el('button', { class: 'btn small', disabled: st.p === 0, onclick: () => { st.p--; render(); scrollTo(0, tableBox.offsetTop - 80); } }, '‹ Prev'),
      el('span', { class: 'small', text: `Page ${st.p + 1} of ${pages}` }),
      el('button', { class: 'btn small', disabled: st.p >= pages - 1, onclick: () => { st.p++; render(); scrollTo(0, tableBox.offsetTop - 80); } }, 'Next ›'));
  }

  function tick(t) {
    const c = el('input', { type: 'checkbox', checked: picked.has(t), 'aria-label': 'Compare ' + t });
    c.addEventListener('change', () => {
      if (c.checked) { if (picked.size >= 8) { c.checked = false; PW.toast('Eight at most.'); return; } picked.add(t); } else picked.delete(t);
      compareBtn.textContent = `Compare ticked (${picked.size})`; compareBtn.disabled = !picked.size;
    });
    return c;
  }
  // ---------- plain English to filters ----------
  function applyPlain(text) {
    const q = ' ' + (text || '').toLowerCase().replace(/[,.;]/g, ' ') + ' ';
    if (!q.trim()) return;
    const f = {}, r = [], said = [];
    const has = (re) => re.test(q);
    const SEC = [[/\b(tech|technology|software|semis?|semiconductors?|chips?)\b/, 'Technology'], [/\b(health ?care|biotech|pharma|medical)\b/, 'Healthcare'],
      [/\b(banks?|financials?|insurance|finance)\b/, 'Financial Services'], [/\b(energy|oil|gas)\b/, 'Energy'], [/\b(utilit(y|ies))\b/, 'Utilities'],
      [/\b(real estate|reits?)\b/, 'Real Estate'], [/\b(industrials?|defense|aerospace|machinery)\b/, 'Industrials'], [/\b(materials?|mining|chemicals?)\b/, 'Basic Materials'],
      [/\b(staples|consumer defensive|food|beverages?)\b/, 'Consumer Defensive'], [/\b(retail|consumer discretionary|consumer cyclical|autos?|restaurants?)\b/, 'Consumer Cyclical'],
      [/\b(media|telecom|communication|internet)\b/, 'Communication Services']];
    const secHit = SEC.find(([re]) => has(re));
    if (secHit) { f.sec = secHit[1]; said.push('sector ' + secHit[1]); }
    if (has(/\betfs?\b|\bfunds?\b/)) { f.type = 'etf'; said.push('ETFs'); } else if (has(/\bstocks?\b|\bcompan(y|ies)\b/)) { f.type = 'stock'; }
    if (has(/\bs&p ?500\b|\bs&p\b/)) { f.idx = 'sp'; said.push('in the S&P 500'); } else if (has(/\bnasdaq ?100\b/)) { f.idx = 'ndx'; said.push('in the Nasdaq-100'); }
    if (has(/\bmega ?caps?\b/)) { f.mcap = 'mega'; said.push('mega caps'); } else if (has(/\blarge ?caps?\b|\bbig compan/)) { f.mcap = 'olarge'; said.push('over $10B'); }
    else if (has(/\bmid ?caps?\b/)) { f.mcap = 'mid'; said.push('$2B–$10B'); } else if (has(/\bsmall ?caps?\b/)) { f.mcap = 'small'; said.push('$300M–$2B'); }
    else if (has(/\bmicro ?caps?\b|\bpenny\b/)) { f.mcap = 'micro'; said.push('micro caps'); }
    const amt = (m) => parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] || '').toLowerCase()] || 1);
    let m = q.match(/(?:under|below|less than|smaller than)\s+\$?(\d+(?:\.\d+)?)\s*([kmbt])\b/);
    if (m) { r.push({ k: 'mcap', lo: null, hi: amt(m) }); said.push('market cap under ' + fmt.big(amt(m), true)); }
    m = q.match(/(?:over|above|more than|bigger than|at least)\s+\$?(\d+(?:\.\d+)?)\s*([kmbt])\b/);
    if (m) { r.push({ k: 'mcap', lo: amt(m), hi: null }); said.push('market cap over ' + fmt.big(amt(m), true)); }
    m = q.match(/(?:price |priced |shares )?(?:under|below)\s+\$(\d+(?:\.\d+)?)(?!\s*[kmbt])\b/);
    if (m) { r.push({ k: 'price', lo: null, hi: +m[1] }); said.push('price under $' + m[1]); }
    if (has(/\bprofitable\b|\bmaking money\b|\bearnings positive\b/)) { f.pe = 'prof'; said.push('profitable'); }
    if (has(/\bcheap\b|\bvalue\b|\bundervalued\b|\blow p\/?e\b/)) { f.pe = 'low'; said.push('P/E under 15'); }
    if (has(/\bexpensive\b|\bhigh p\/?e\b/)) { f.pe = 'high'; said.push('P/E over 50'); }
    if (has(/\bhigh dividends?\b|\bhigh yield\b|\bincome\b/)) { f.divy = 'o3'; said.push('dividend over 3%'); }
    else if (has(/\bdividends?\b|\bpays? (a )?dividend/)) { f.divy = 'pos'; said.push('pays a dividend'); }
    if (has(/\bfast[- ]growing\b|\bhigh growth\b|\bgrowth\b|\bgrowing\b/)) { f.revg = 'o20'; said.push('sales growth over 20%'); }
    if (has(/\bhigh margins?\b|\bvery profitable\b/)) { f.npm = 'o20'; said.push('net margin over 20%'); }
    if (has(/\blow debt\b|\bno debt\b/)) { f.de = 'u0.5'; said.push('debt/equity under 0.5'); }
    if (has(/\boversold\b/)) { f.rsi = 'os'; said.push('RSI under 30'); }
    if (has(/\boverbought\b/)) { f.rsi = 'ob'; said.push('RSI over 70'); }
    if (has(/\bnew highs?\b|\b52[- ]week highs?\b|\ball[- ]time highs?\b/)) { f.h52 = 'nh'; said.push('new 52-week high'); }
    else if (has(/\bnear (their |its )?highs?\b/)) { f.h52 = 'w5'; said.push('within 5% of the high'); }
    else if (has(/\bnew lows?\b|\b52[- ]week lows?\b/)) { f.h52 = 'nl'; said.push('new 52-week low'); }
    else if (has(/\bbeaten[- ]down\b|\bcrushed\b|\bfallen\b|\bdown big\b/)) { f.h52 = 'b30'; said.push('30%+ below the high'); }
    if (has(/\buptrend\b|\bmomentum\b|\btrending up\b|\bstrong trend\b/)) { f.s200 = 'above'; f.s50 = 'x200a'; said.push('above the 200-day, 50-day over 200-day'); }
    if (has(/\bdowntrend\b|\btrending down\b/)) { f.s200 = 'below'; said.push('below the 200-day'); }
    if (has(/\bgolden cross\b/)) { f.cross = 'golden'; said.push('golden cross'); }
    if (has(/\blow volatility\b|\bsafe\b|\bstable\b|\bdefensive\b/)) { f.vol1m = 'u20'; said.push('volatility under 20%'); }
    if (has(/\bvolatile\b|\bhigh volatility\b/)) { f.vol1m = 'o60'; said.push('volatility over 60%'); }
    if (has(/\bshort squeeze\b|\bhighly shorted\b|\bhigh short\b/)) { f.shortf = 'o20'; said.push('short float over 20%'); }
    if (has(/\banalysts? (like|love|buy)\b|\bstrong buy\b|\bbuy rated\b/)) { f.rec = 'buy'; said.push('analysts rate buy or better'); }
    if (has(/\bupside\b|\bundervalued by analysts\b/)) { f.upside = 'o20'; said.push('target upside over 20%'); }
    if (has(/\bunusual volume\b|\bheavy volume\b/)) { f.relvol = 'o2'; said.push('volume 2× normal'); }
    if (has(/\bearnings (this|next) week\b|\breporting soon\b/)) { f.earn = 'week'; said.push('earnings in the next 7 days'); }
    if (has(/\bipos?\b|\bnew listings?\b/)) { f.ipo = '1y'; said.push('IPO in the last year'); }
    if (has(/\bgainers?\b|\bup today\b/)) { f.chg = 'up'; st.s = 'chg'; st.d = 'desc'; said.push('up today'); }
    if (has(/\blosers?\b|\bdown today\b/)) { f.chg = 'down'; st.s = 'chg'; st.d = 'asc'; said.push('down today'); }
    Object.keys(f).forEach((k) => { if (!FDEF[k] || !FDEF[k].opts[f[k]]) delete f[k]; });
    st.f = f; st.r = r; st.sig = ''; st.p = 0;
    understood.replaceChildren(said.length ? el('span', { text: 'Understood as:' }) : el('span', { text: 'No filters recognised. Try words like tech, profitable, under $50B, dividends, oversold, near highs, fast-growing.' }),
      ...said.map((x) => el('span', { class: 'pill blue', text: x })));
    render();
  }

  // ---------- bubble chart: each result a bubble, drag to select ----------
  const AXES = { pe: 'P/E', fpe: 'Forward P/E', ps: 'Price/sales', revg: 'Sales growth %', epsg: 'EPS growth %', npm: 'Net margin %', roe: 'ROE %',
    pytd: 'Perf YTD %', py: 'Perf 1Y %', pm: 'Perf 1M %', rsi: 'RSI (14)', vol1m: 'Volatility %', beta: 'Beta (1Y)', divy: 'Dividend %', upside: 'Target upside %', s200: 'vs 200-day %' };
  const bub = { x: 'fpe', y: 'revg', c: 'chg', sel: null };
  function drawBubbles() {
    const axisSel = (key, label) => {
      const sel = el('select', { 'aria-label': label }, Object.entries(AXES).map(([k, l]) => el('option', { value: k, selected: bub[key] === k, text: l })));
      sel.addEventListener('change', () => { bub[key] = sel.value; bub.sel = null; drawBubbles(); });
      return el('label', { class: 'row', style: { gap: '6px' } }, el('span', { class: 'muted small', text: label }), sel);
    };
    const colSel = el('select', { 'aria-label': 'Color' }, [['chg', 'Change today'], ['pm', 'Perf 1M'], ['pytd', 'Perf YTD'], ['py', 'Perf 1Y']].map(([k, l]) => el('option', { value: k, selected: bub.c === k, text: l })));
    colSel.addEventListener('change', () => { bub.c = colSel.value; drawBubbles(); });
    const pts = result.filter((r) => isNum(r[bub.x]) && isNum(r[bub.y]) && r.mcap > 0).sort((a, b) => b.mcap - a.mcap).slice(0, 700);
    const host = el('div', { class: 'bubbles' });
    const selBox = el('div', { style: { marginTop: '10px' } });
    tableBox.replaceChildren(el('div', { class: 'row', style: { gap: '14px', marginBottom: '8px' } }, axisSel('x', 'Across'), axisSel('y', 'Up'),
      el('label', { class: 'row', style: { gap: '6px' } }, el('span', { class: 'muted small', text: 'Color' }), colSel),
      el('span', { class: 'muted small', text: `${pts.length} largest matches with both numbers · bubble size = market cap · drag to select` })), host, selBox);
    pager.replaceChildren();
    if (!pts.length) { host.append(el('div', { class: 'empty', text: 'No matches have both of these numbers.' })); return; }
    const q = (arr, p) => { const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))]; };
    const xs = pts.map((r) => r[bub.x]), ys = pts.map((r) => r[bub.y]);
    const x0 = q(xs, 0.03), x1 = q(xs, 0.97), y0 = q(ys, 0.03), y1 = q(ys, 0.97);
    const W = Math.max(host.clientWidth || tableBox.clientWidth || 900, 500), H = 520, m = { l: 54, r: 16, t: 12, b: 40 };
    const X = (v) => m.l + ((Math.max(x0, Math.min(x1, v)) - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
    const Y = (v) => m.t + (1 - (Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);
    const maxCap = Math.max(...pts.map((r) => r.mcap));
    const R = (r) => 3 + 26 * Math.sqrt(r.mcap / maxCap);
    const root = PW.svg('svg', { width: W, height: H, role: 'img', 'aria-label': `Bubble chart of ${AXES[bub.x]} against ${AXES[bub.y]}` });
    PW.niceTicks(x0, x1, 6).forEach((t) => { if (t < x0 || t > x1) return; root.append(PW.svg('line', { x1: X(t), x2: X(t), y1: m.t, y2: H - m.b, stroke: PW.css('--grid') }), PW.svg('text', { x: X(t), y: H - m.b + 16, 'text-anchor': 'middle', text: fmt.num(t, Math.abs(t) < 10 ? 1 : 0) })); });
    PW.niceTicks(y0, y1, 5).forEach((t) => { if (t < y0 || t > y1) return; root.append(PW.svg('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), stroke: PW.css('--grid') }), PW.svg('text', { x: m.l - 6, y: Y(t) + 4, 'text-anchor': 'end', text: fmt.num(t, Math.abs(t) < 10 ? 1 : 0) })); });
    root.append(PW.svg('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-weight': 700, text: AXES[bub.x] + ' →' }),
      PW.svg('text', { x: 14, y: m.t + (H - m.t - m.b) / 2, 'text-anchor': 'middle', 'font-weight': 700, transform: `rotate(-90 14 ${m.t + (H - m.t - m.b) / 2})`, text: AXES[bub.y] + ' →' }));
    const lim = { chg: 3, pm: 10, pytd: 30, py: 40 }[bub.c];
    const circles = pts.slice().reverse().map((r) => {
      const c = PW.svg('circle', { class: 'b', cx: X(r[bub.x]), cy: Y(r[bub.y]), r: R(r), fill: PW.heat(r[bub.c], lim), 'fill-opacity': '.85' });
      c.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${r.n}` }), PW.tipRow(AXES[bub.x], fmt.num(r[bub.x], 1)), PW.tipRow(AXES[bub.y], fmt.num(r[bub.y], 1)),
        PW.tipRow('Market cap', fmt.big(r.mcap, true)), PW.tipRow(colSel.selectedOptions[0].text, fmt.signedPct(r[bub.c]))));
      c.addEventListener('pointerleave', PW.untip);
      c._r = r;
      root.append(c);
      if (R(r) > 13) root.append(PW.svg('text', { x: X(r[bub.x]), y: Y(r[bub.y]) + 4, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 700, 'pointer-events': 'none', 'font-size': 10.5, text: r.t }));
      return c;
    });
    // drag a rectangle to select
    let start = null, startOn = null;
    const brush = PW.svg('rect', { class: 'brush', x: 0, y: 0, width: 0, height: 0, visibility: 'hidden' });
    root.append(brush);
    const at = (e) => { const b = root.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    root.addEventListener('pointerdown', (e) => { start = at(e); startOn = e.target; root.setPointerCapture(e.pointerId); });
    root.addEventListener('pointermove', (e) => {
      if (!start) return;
      const [x, y] = at(e);
      brush.setAttribute('x', Math.min(x, start[0])); brush.setAttribute('y', Math.min(y, start[1]));
      brush.setAttribute('width', Math.abs(x - start[0])); brush.setAttribute('height', Math.abs(y - start[1])); brush.setAttribute('visibility', 'visible');
    });
    root.addEventListener('pointerup', (e) => {
      if (!start) return;
      const [x, y] = at(e);
      const [ax, bx, ay, by] = [Math.min(x, start[0]), Math.max(x, start[0]), Math.min(y, start[1]), Math.max(y, start[1])];
      start = null;
      if (bx - ax < 6 && by - ay < 6) {  // a click, not a drag: open the bubble's stock, or clear the selection
        brush.setAttribute('visibility', 'hidden');
        if (startOn && startOn._r) { location.href = 'stock.html?t=' + startOn._r.t; return; }
        circles.forEach((c) => c.classList.remove('dim')); selBox.replaceChildren(); return;
      }
      const chosen = circles.filter((c) => { const cx = +c.getAttribute('cx'), cy = +c.getAttribute('cy'); return cx >= ax && cx <= bx && cy >= ay && cy <= by; });
      const set = new Set(chosen);
      circles.forEach((c) => c.classList.toggle('dim', !set.has(c)));
      const rows = chosen.map((c) => c._r).sort((a, b) => b.mcap - a.mcap);
      selBox.replaceChildren(el('div', { class: 'row' }, el('b', { text: `${rows.length} selected` }),
        el('button', { class: 'btn small primary', type: 'button', disabled: !rows.length, onclick: () => { location.href = 'compare.html?t=' + rows.slice(0, 8).map((r) => r.t).join(','); } }, 'Compare the largest 8'),
        el('button', { class: 'btn small', type: 'button', onclick: () => { st.q = ''; picked.clear(); rows.slice(0, 8).forEach((r) => picked.add(r.t)); PW.toast('Ticked for Compare: ' + [...picked].join(', ')); } }, 'Tick for compare')),
      el('div', { class: 'chips', style: { marginTop: '8px' } }, rows.slice(0, 40).map((r) => el('a', { class: 'chip', href: 'stock.html?t=' + r.t, title: r.n, text: `${r.t} ${fmt.signedPct(r[bub.c], 1)}` }))));
    });
    host.append(root);
  }

  const CHARTS_PAGE = 48;
  function drawCharts() {
    const pages = Math.max(1, Math.ceil(result.length / CHARTS_PAGE));
    st.p = Math.min(st.p, pages - 1);
    const rows = result.slice(st.p * CHARTS_PAGE, st.p * CHARTS_PAGE + CHARTS_PAGE);
    const slots = {};
    tableBox.replaceChildren(el('div', { class: 'grid-cards' }, rows.map((r) => el('div', { class: 'mini' + (mine.has(r.t) ? ' mine' : '') },
      el('div', { class: 'top' }, el('span', null, PW.tickerLink(r.t), ' ', PW.star(r.t), ' ', PW.liveBtn(r.t, { row: r, name: r.n, label: '' })), el('span', null, el('b', { text: fmt.price(r.price) }), ' ', PW.signed(r.chg))),
      el('div', { class: 'nm', title: r.n, text: r.n }),
      (slots[r.t] = el('div', { style: { height: '46px', marginTop: '4px' } })),
      el('div', { class: 'row small', style: { justifyContent: 'space-between', marginTop: '2px' } },
        el('span', null, '1M ', PW.signed(r.pm, fmt.signedPct, 1)), el('span', null, 'YTD ', PW.signed(r.pytd, fmt.signedPct, 1)), el('span', null, '1Y ', PW.signed(r.py, fmt.signedPct, 1)))))));
    if (!result.length) tableBox.append(el('div', { class: 'empty', text: 'No matches. Loosen a filter.' }));
    PW.hists(rows.map((r) => r.t)).then((H) => rows.forEach((r) => {
      const c = H[r.t] && H[r.t].c;
      if (c && slots[r.t]) slots[r.t].replaceChildren(PW.spark(c.slice(-126), Math.max(150, slots[r.t].clientWidth || 180), 44));
    }));
    pager.replaceChildren(
      el('span', { class: 'muted small', text: result.length ? `${fmt.int(st.p * CHARTS_PAGE + 1)}-${fmt.int(Math.min(result.length, (st.p + 1) * CHARTS_PAGE))} of ${fmt.int(result.length)} · six months of closes` : '' }),
      el('button', { class: 'btn small', disabled: st.p === 0, onclick: () => { st.p--; render(); scrollTo(0, tableBox.offsetTop - 80); } }, '‹ Prev'),
      el('span', { class: 'small', text: `Page ${st.p + 1} of ${pages}` }),
      el('button', { class: 'btn small', disabled: st.p >= pages - 1, onclick: () => { st.p++; render(); scrollTo(0, tableBox.offsetTop - 80); } }, 'Next ›'));
  }

  function render() {
    result = filtered();
    count.textContent = `${fmt.int(result.length)} match`;
    writeHash();
    drawControls();
    drawTable();
  }

  function saveScreen() {
    const name = prompt('Name this screen:', Object.entries(st.f).map(([k, o]) => FDEF[k].opts[o].label).join(', ').slice(0, 40) || 'My screen');
    if (!name) return;
    const saved = JSON.parse(localStorage.getItem('pw.screens') || '[]');
    saved.push({ name, hash: location.hash.slice(1) });
    localStorage.setItem('pw.screens', JSON.stringify(saved));
    drawControls();
    PW.toast('Saved. It is stored in this browser and included in Backup.');
  }

  function exportCSV() {
    const keys = ['t', 'n'].concat(VIEWS[st.v][1].filter((k) => k !== 't' && k !== 'n'));
    const esc = (x) => (x == null ? '' : /[",\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x));
    const lines = [keys.map((k) => esc(C[k][0])).join(',')].concat(result.map((r) => keys.map((k) => esc(r[k])).join(',')));
    const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: `screen-${S.asof}.csv` });
    document.body.append(a); a.click(); a.remove();
  }

  PW.claude.page = () => {
    const keys = VIEWS[st.v][1].filter((k) => k !== 'n');
    const f = Object.entries(st.f).map(([k, o]) => `${FDEF[k].label}: ${FDEF[k].opts[o].label}`).concat(st.r.map((x) => `${C[x.k][0]} ${isNum(x.lo) ? '>= ' + x.lo : ''} ${isNum(x.hi) ? '<= ' + x.hi : ''}`)).join('; ') || 'none';
    const top = result.slice(0, 25).map((r) => keys.map((k) => `${C[k][0]} ${r[k] == null ? '–' : r[k]}`).join(', '));
    return `I am on the Screener (data as of ${S.asof}). Filters: ${f}${st.q ? '; search ' + st.q : ''}. ${result.length} matches, sorted by ${C[st.s][0]} ${st.d}. Top ${top.length}:\n` + top.map((x) => '- ' + x).join('\n');
  };
  render();

  // ---------- the overview header ----------
  {
    const mem = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg)), up = mem.filter((r) => r.chg > 0).length, big = S.rows.filter((r) => r.type === 'stock' && r.mcap >= 2e9 && isNum(r.chg));
    const med = (a) => { const b = a.filter(isNum).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
    const head = main.querySelector('.page-head');
    if (head) head.after(PW.pageOverview({ eyebrow: `THE WHOLE MARKET · ${fmt.date(S.asof, { month: 'short', day: 'numeric' }).toUpperCase()} CLOSE`,
      title: `${up > mem.length / 2 ? up : mem.length - up} of ${mem.length} S&P 500 stocks ${up > mem.length / 2 ? 'rose' : 'fell'}.`,
      deck: 'Every US stock and liquid ETF with 70+ fields each. Filter below, pick a one-click signal, or describe a screen in plain English.',
      stats: [['Symbols', fmt.int(S.rows.length), `${fmt.int(S.rows.filter((r) => r.type === 'etf').length)} ETFs`], ['New highs', fmt.int(big.filter((r) => r.nh === 1).length), 'stocks over $2B', PW.css('--up')],
        ['New lows', fmt.int(big.filter((r) => r.nl === 1).length), 'stocks over $2B', PW.css('--down')], ['Unusual volume', fmt.int(S.rows.filter((r) => r.relvol >= 2 && r.mcap >= 1e9).length), '2× normal, over $1B'],
        ['Median P/E', fmt.num(med(mem.map((r) => (r.pe > 0 ? r.pe : null))), 1), 'S&P 500 members']],
      chart: el('div', null, el('div', { class: 'pov-ch', text: 'TODAY’S MOVES · STOCKS OVER $2B' }), PW.histogram(big.map((r) => r.chg), { lo: -8, hi: 8, bins: 32, label: 'How stocks over $2 billion moved today' })) }));
  }
});
