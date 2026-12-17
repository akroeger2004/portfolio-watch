/* Live charts: open any market, rate, economic series, fund or stock full screen in TradingView's chart,
   with a sidebar to jump between markets. Each symbol below was checked to load data in TradingView's free
   widget; where the index itself is not available, a tracking CFD (indices, futures) or FRED (yields) is used.
   Series TradingView doesn't carry (Fear & Greed, new highs and lows) open full screen from the nightly data. */
(() => {
  'use strict';
  const { el } = PW;
  const TV = {
    '^GSPC': 'FOREXCOM:SPXUSD', '^IXIC': 'CAPITALCOM:US100', '^DJI': 'FOREXCOM:DJI', '^RUT': 'CAPITALCOM:RTY', '^VIX': 'CAPITALCOM:VIX',
    '^TNX': 'FRED:DGS10', 'DX-Y.NYB': 'CAPITALCOM:DXY', 'EURUSD=X': 'FX:EURUSD', 'JPY=X': 'FX:USDJPY', 'GBPUSD=X': 'FX:GBPUSD',
    'CL=F': 'TVC:USOIL', 'NG=F': 'CAPITALCOM:NATURALGAS', 'GC=F': 'TVC:GOLD', 'SI=F': 'TVC:SILVER', 'HG=F': 'CAPITALCOM:COPPER',
    'BTC-USD': 'BITSTAMP:BTCUSD', 'ETH-USD': 'BITSTAMP:ETHUSD', 'ES=F': 'CAPITALCOM:US500', 'NQ=F': 'CAPITALCOM:US100', 'YM=F': 'CAPITALCOM:US30', 'RTY=F': 'CAPITALCOM:RTY',
    DGS1MO: 'FRED:DGS1MO', DGS3MO: 'FRED:DGS3MO', DGS6MO: 'FRED:DGS6MO', DGS1: 'FRED:DGS1', DGS2: 'FRED:DGS2', DGS5: 'FRED:DGS5', DGS10: 'FRED:DGS10', DGS30: 'FRED:DGS30',
    T10Y2Y: 'FRED:T10Y2Y', DFF: 'FRED:DFF', BAMLH0A0HYM2: 'FRED:BAMLH0A0HYM2',
    CPIAUCSL: 'ECONOMICS:USIRYY', CPILFESL: 'FRED:CPILFESL', PCEPILFE: 'FRED:PCEPILFE', UNRATE: 'ECONOMICS:USUR', PAYEMS: 'ECONOMICS:USNFP', ICSA: 'ECONOMICS:USIJC',
    A191RL1Q225SBEA: 'ECONOMICS:USGDPQQ', RSAFS: 'ECONOMICS:USRSYY', UMCSENT: 'FRED:UMCSENT', MORTGAGE30US: 'ECONOMICS:USMR',
    S5FI: 'INDEX:S5FI', S5TH: 'INDEX:S5TH',
  };
  const NAMES = {
    '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq 100', '^DJI': 'Dow Jones', '^RUT': 'Russell 2000', '^VIX': 'VIX', '^TNX': '10-year yield', 'DX-Y.NYB': 'US dollar index',
    'EURUSD=X': 'Euro (EUR/USD)', 'JPY=X': 'Yen (USD/JPY)', 'GBPUSD=X': 'Pound (GBP/USD)', 'CL=F': 'Crude oil (WTI)', 'NG=F': 'Natural gas', 'GC=F': 'Gold', 'SI=F': 'Silver', 'HG=F': 'Copper',
    'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ether', 'ES=F': 'S&P 500 futures', 'NQ=F': 'Nasdaq 100 futures', 'YM=F': 'Dow futures', 'RTY=F': 'Russell 2000 futures',
    DGS1MO: '1-month bill', DGS3MO: '3-month bill', DGS6MO: '6-month bill', DGS1: '1-year', DGS2: '2-year', DGS5: '5-year', DGS10: '10-year', DGS30: '30-year',
    T10Y2Y: '10-year minus 2-year', DFF: 'Fed funds rate', BAMLH0A0HYM2: 'Junk-bond spread', CPIAUCSL: 'Inflation (CPI, yearly)', CPILFESL: 'Core CPI (index)', PCEPILFE: 'Core PCE (index)',
    UNRATE: 'Unemployment rate', PAYEMS: 'Jobs added (payrolls)', ICSA: 'Initial jobless claims', A191RL1Q225SBEA: 'GDP growth', RSAFS: 'Retail sales (yearly)', UMCSENT: 'Consumer sentiment', MORTGAGE30US: '30-year mortgage rate',
    S5FI: 'S&P 500: share above 50-day', S5TH: 'S&P 500: share above 200-day',
    XLK: 'Technology', XLC: 'Communication', XLY: 'Consumer cyclical', XLF: 'Financials', XLV: 'Healthcare', XLI: 'Industrials', XLP: 'Staples', XLE: 'Energy', XLB: 'Materials', XLRE: 'Real estate', XLU: 'Utilities',
  };
  const GROUPS = [
    ['Indices', ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX']], ['Futures', ['ES=F', 'NQ=F', 'YM=F', 'RTY=F']],
    ['Rates', ['DGS3MO', 'DGS2', 'DGS5', 'DGS10', 'DGS30', 'T10Y2Y', 'DFF', 'BAMLH0A0HYM2']], ['Dollar and currencies', ['DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GBPUSD=X']],
    ['Commodities', ['CL=F', 'NG=F', 'GC=F', 'SI=F', 'HG=F']], ['Crypto', ['BTC-USD', 'ETH-USD']],
    ['Sectors', ['XLK', 'XLC', 'XLY', 'XLF', 'XLV', 'XLI', 'XLP', 'XLE', 'XLB', 'XLRE', 'XLU']], ['Breadth', ['S5FI', 'S5TH']],
    ['Economy', ['CPIAUCSL', 'CPILFESL', 'PCEPILFE', 'UNRATE', 'PAYEMS', 'ICSA', 'A191RL1Q225SBEA', 'RSAFS', 'UMCSENT', 'MORTGAGE30US']],
  ];
  const SECTOR_ETF = /^XL(K|C|Y|F|V|I|P|E|B|RE|U)$/;
  function tvSym(key, row) {
    if (TV[key]) return TV[key];
    if (SECTOR_ETF.test(key)) return 'AMEX:' + key;
    const ex = (row && row.exch) || '', base = key.replace('-', '.');
    const pre = /nasdaq/i.test(ex) ? 'NASDAQ' : /^nyse$/i.test(ex) ? 'NYSE' : /arca|american|amex/i.test(ex) ? 'AMEX' : /bats|cboe/i.test(ex) ? 'CBOE' : '';
    return pre ? pre + ':' + base : base;
  }
  const source = (tv) => (tv.startsWith('FRED:') ? 'Daily from the Federal Reserve (FRED), via TradingView' : tv.startsWith('ECONOMICS:') ? 'Official releases, via TradingView' : /^(CAPITALCOM|FOREXCOM):/.test(tv) ? 'Live, from a CFD that tracks it, via TradingView' : 'Live from TradingView');
  const intervalOf = (tv) => (tv.startsWith('ECONOMICS:') ? 'M' : 'D');
  const rangeOf = (tv) => (tv.startsWith('ECONOMICS:') || tv.startsWith('FRED:') ? '60M' : '12M');

  let open = null;
  function close() {
    if (!open) return;
    open.node.remove(); document.body.style.overflow = open.overflow; removeEventListener('keydown', open.key);
    if (open.focus && open.focus.focus) open.focus.focus();
    open = null;
  }
  function widget(host, tv) {
    host.replaceChildren();
    const wrap = el('div', { class: 'tradingview-widget-container', style: { height: '100%', width: '100%' } }, el('div', { class: 'tradingview-widget-container__widget', style: { height: '100%', width: '100%' } }));
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    s.async = true;
    s.textContent = JSON.stringify({ autosize: true, symbol: tv, interval: intervalOf(tv), range: rangeOf(tv), timezone: 'America/New_York', theme: PW.isDark() ? 'dark' : 'light', style: tv.startsWith('ECONOMICS:') || tv.startsWith('FRED:') ? '3' : '1',
      locale: 'en', allow_symbol_change: true, calendar: false, hide_volume: true, withdateranges: true, details: false, support_host: 'https://www.tradingview.com',
      backgroundColor: PW.isDark() ? 'rgba(11, 15, 23, 1)' : 'rgba(237, 230, 214, 1)', gridColor: PW.isDark() ? 'rgba(237, 230, 214, 0.06)' : 'rgba(11, 15, 23, 0.06)' });
    wrap.append(s);
    host.append(wrap);
  }
  /* PW.live(key, {name, row, local}): key is a Yahoo symbol, a FRED id, a sector fund or any ticker.
     local(host) draws a chart from the nightly data instead, for series TradingView doesn't carry. */
  function live(key, opts = {}) {
    if (open) close();
    const main = el('div', { class: 'live-main' }), title = el('h2', { class: 'live-t' }), sub = el('div', { class: 'live-s' }), ext = el('a', { class: 'live-ext', target: '_blank', rel: 'noopener noreferrer', text: 'Open on TradingView ↗' });
    const side = el('nav', { class: 'live-side', 'aria-label': 'Markets' });
    const show = (k, o = {}) => {
      side.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
      title.textContent = o.name || NAMES[k] || k;
      if (o.local) { sub.textContent = o.localNote || 'From the nightly data: TradingView doesn’t carry this series'; ext.hidden = true; main.replaceChildren(); const host = el('div', { class: 'live-local' }); main.append(host); requestAnimationFrame(() => o.local(host)); return; }
      const tv = tvSym(k, o.row);
      sub.textContent = `${source(tv)} · ${tv}`;
      ext.hidden = false; ext.href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(tv);
      widget(main, tv);
    };
    side.append(...GROUPS.map(([g, keys]) => el('div', { class: 'live-g' }, el('div', { class: 'live-gh', text: g }), keys.map((k) => el('button', { type: 'button', 'data-k': k, onclick: () => show(k), text: NAMES[k] || k })))));
    const node = el('div', { class: 'live-back', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Live chart', onclick: (e) => { if (e.target === node) close(); } },
      el('div', { class: 'live' }, el('header', { class: 'live-h' }, el('div', null, title, sub), el('span', { class: 'spacer' }), ext, el('button', { type: 'button', class: 'live-x', 'aria-label': 'Close', onclick: close, text: '✕' })),
        el('div', { class: 'live-body' }, side, main)));
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    open = { node, overflow: document.body.style.overflow, key: onKey, focus: document.activeElement };
    document.body.style.overflow = 'hidden';
    addEventListener('keydown', onKey);
    document.body.append(node);
    node.querySelector('.live-x').focus();
    show(key, opts);
    const cur = side.querySelector(`button[data-k="${CSS.escape(key)}"]`);
    if (cur) cur.scrollIntoView({ block: 'center' });
  }
  // a small LIVE control for any card or row
  const liveBtn = (key, opts = {}) => el('button', { type: 'button', class: 'live-btn', title: `Open ${opts.name || NAMES[key] || key} as a live chart`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); live(key, opts); } }, el('i'), opts.label || 'LIVE');
  // a row of LIVE chips for a list of keys
  const liveRow = (label, keys) => el('div', { class: 'live-row' }, el('span', { class: 'live-rl', text: label }), keys.map((k) => el('button', { type: 'button', class: 'live-chip', onclick: () => live(k), title: `Open ${NAMES[k] || k} as a live chart` }, el('i'), NAMES[k] || k)));
  Object.assign(PW, { live, liveBtn, liveRow, liveName: (k) => NAMES[k] || k, tvSym });
})();
