/* The Desk (desk.html): the day in one full-screen place. Brief tells the session as a scrolling story
   while one chart of the S&P 500's companies changes shape beside the text; Terminal is a workspace of
   panels run from a command line. Panels live in desk-panels.js; the pop-up views (a stock, lists,
   comparisons, help) in desk-views.js. Each layout opens with an overview (desk-overview.js). */
(async () => {
  'use strict';
  const { el, svg, fmt, isNum } = PW;
  document.documentElement.dataset.theme = 'dark';
  document.body.classList.add('desk');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- boot sequence while the data loads ----------
  const bootLines = el('div', { class: 'boot-lines' });
  const boot = el('div', { class: 'desk-boot' }, el('div', null, el('div', { class: 'boot-h', text: 'MARKET MANAGER' }),
    el('div', { class: 'boot-by', text: 'built by ' + PW.AUTHOR.name }), bootLines));
  document.body.append(boot);
  const say = (t) => bootLines.append(el('div', { text: '› ' + t }));
  say('connecting to the latest close…');
  const t0 = Date.now();
  const [S, M, fg, cal, ch, D, idx, news] = await Promise.all([PW.screener(), PW.json('market.json'), PW.optional('feargreed.json'), PW.optional('calendar.json'),
    PW.optional('changes.json'), PW.dates(), PW.optional('indexes.json'), PW.optional('news.json')]);
  say(`${fmt.int(S.rows.length)} symbols loaded` + (news && news.by ? `, headlines for ${Object.keys(news.by).length} companies` : ''));
  const pst = await PF.prime(S).catch(() => null);
  const v = pst && pst.v, lt = pst && pst.lt;
  const port = PF.load() || {};
  const isSample = !!(v && port.sample);  // the made-up sample portfolio is always labelled
  say(v ? `${isSample ? 'sample portfolio' : 'portfolio'}: ${v.rows.length} holdings, ${fmt.money(v.total, 0)}` : 'no portfolio in this browser: showing the market');
  let hist = null;
  if (v) {
    say('working out the history since you started…');
    const from = /^\d{4}-\d{2}$/.test(port.since || '') ? port.since + '-01' : null;
    hist = await PF.history(v, from ? { from } : { days: 252 }).catch(() => null);
    if (hist) hist.from = from;
  }
  say('ready.');

  // ---------- shared context for the panels and views ----------
  const today = (cal && cal.today) || PW.todayISO();
  const g = Object.fromEntries(M.gauges.map((x) => [x.s, x]));
  const css = PW.css;
  const pos = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : 'zer');
  const short = (n) => (n || '').replace(/,? (Inc\.?|Corporation|Corp\.?|Co\.?|Company|Ltd\.?|plc|Holdings|Group)( .*)?$/i, '').replace(/ \(The\)$/, '');
  const heat = (x, lim = 3) => {  // vivid red / slate / green that reads on the dark background
    const t = Math.max(-1, Math.min(1, (isNum(x) ? x : 0) / lim)), mid = [58, 64, 78], to = t < 0 ? [236, 118, 100] : [96, 200, 146], a = Math.abs(t);
    return `rgb(${mid.map((c, k) => Math.round(c + (to[k] - c) * a)).join(',')})`;
  };
  const members = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg)).sort((a, b) => a.chg - b.chg);
  const expo = new Map();  // your dollars per company, or the S&P 500 weight when there is no portfolio
  if (lt) lt.companies.forEach((c) => expo.set(c.s, c.value));
  else Object.entries((idx && idx.sp500) || {}).forEach(([s, w]) => expo.set(s, w));
  const SHORT = { 'Technology': 'Tech', 'Healthcare': 'Health', 'Financial Services': 'Financials', 'Consumer Cyclical': 'Cons. cyc.', 'Communication Services': 'Comm.',
    'Industrials': 'Industrials', 'Consumer Defensive': 'Staples', 'Energy': 'Energy', 'Utilities': 'Utilities', 'Real Estate': 'Real est.', 'Basic Materials': 'Materials' };
  const ago = (ts) => {
    const t = Date.parse(ts || '');
    if (!isFinite(t)) return '';
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
  };
  const vt = (fn) => (document.startViewTransition && !reduce ? document.startViewTransition(fn) : fn());
  function message(t) { const m = el('div', { class: 'cmd-msg', role: 'status', text: t }); document.body.append(m); setTimeout(() => m.remove(), 2800); }
  const link = { sec: null };
  const askWith = (text) => { const prev = PW.claude.page; PW.claude.page = () => text; try { PW.ask(); } finally { PW.claude.page = prev; } };
  const DK = { el, svg, fmt, isNum, S, M, fg, cal, ch, D, idx, news, v, lt, isSample, hist, port, today, g, css, pos, short, heat, members, expo, SHORT, ago, link, vt, message, reduce, askWith };
  Object.assign(DK, window.DESK_VIEWS(DK));
  const PANELS = window.DESK_PANELS(DK);
  DK.PANELS_REF = PANELS;
  const OV = window.DESK_OVERVIEW(DK);
  const DETAIL = window.DESK_FULL(DK);  // each panel's detailed view, shown when it is expanded  // each layout's overview, the centrepiece above its panels

  // (no background particle field: like the home page, only the content moves)

  // ---------- status strip: clock, market hours (holidays included), and how fresh the prices are ----------
  const HOLIDAYS = { '2026-01-01': 'New Year’s Day', '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': 'Presidents’ Day', '2026-04-03': 'Good Friday',
    '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day', '2026-09-07': 'Labor Day', '2026-11-26': 'Thanksgiving',
    '2026-12-25': 'Christmas', '2027-01-01': 'New Year’s Day', '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': 'Presidents’ Day', '2027-03-26': 'Good Friday',
    '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth', '2027-07-05': 'Independence Day', '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving', '2027-12-24': 'Christmas' };
  const EARLY = { '2026-11-27': 780, '2026-12-24': 780, '2027-11-26': 780 };  // 1 p.m. closes (NYSE)
  function marketState(now = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short' })
      .formatToParts(now).map((x) => [x.type, x.value]));
    const iso = `${p.year}-${p.month}-${p.day}`, hh = +p.hour % 24, mins = hh * 60 + +p.minute, close = EARLY[iso] || 960;
    let state = 'closed', label = 'MARKET CLOSED';
    if (p.weekday === 'Sat' || p.weekday === 'Sun') label = 'MARKET CLOSED · WEEKEND';
    else if (HOLIDAYS[iso]) label = `MARKET CLOSED · ${HOLIDAYS[iso].toUpperCase()}`;
    else if (mins >= 570 && mins < close) { state = 'open'; label = close < 960 ? 'MARKET OPEN · CLOSES 1 P.M.' : 'MARKET OPEN'; }
    else if (mins >= 240 && mins < 570) { state = 'pre'; label = 'PRE-MARKET'; }
    else if (mins >= close && mins < 1200) { state = 'after'; label = 'AFTER HOURS'; }
    return { state, label, time: `${String(hh).padStart(2, '0')}:${p.minute}:${p.second}`, wd: p.weekday.toUpperCase() };
  }
  const modeBtns = { brief: el('button', { type: 'button', onclick: () => setMode('brief'), text: 'BRIEF' }), term: el('button', { type: 'button', onclick: () => setMode('term'), text: 'DESK' }) };
  // the third tab is its own page: slide the pill over, then go
  const pfTab = el('a', { class: 'dk-tab', href: 'portfolio.html', text: 'PORTFOLIO', onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); pillBg.style.left = pfTab.offsetLeft + 'px'; pillBg.style.width = pfTab.offsetWidth + 'px'; pfTab.classList.add('on');
    Object.values(modeBtns).forEach((b) => b.classList.remove('on')); setTimeout(() => { location.href = 'portfolio.html'; }, 180);
  } });
  const pillBg = el('span', { class: 'pill-bg' });
  const clock = el('span', { class: 'dk-clock' });
  const asof = el('span', { class: 'dk-asof' });
  document.body.append(el('header', { class: 'desk-top' },
    el('a', { class: 'dk-brand', href: 'index.html', title: 'Market Manager home' }, el('span', { text: 'MARKET MANAGER' })),
    clock, asof,
    el('div', { class: 'dk-mode', role: 'group', 'aria-label': 'View' }, pillBg, modeBtns.brief, modeBtns.term, pfTab),
    el('div', { class: 'dk-right' },
      el('button', { class: 'dk-btn', type: 'button', 'aria-haspopup': 'true', title: 'The detailed pages', onclick: (e) => { e.stopPropagation(); PW.exploreMenu(e.currentTarget); } }, el('span', { class: 'dk-hide-sm', text: 'EXPLORE ▾' }), el('span', { class: 'dk-show-sm', text: '☰' })),
      el('button', { class: 'dk-btn claude', type: 'button', onclick: () => PW.ask(), title: 'Copy this view and open Claude' }, el('span', { class: 'dk-hide-sm', text: 'ASK CLAUDE' }), el('span', { class: 'dk-show-sm', text: '✦' })))));
  let pagesMenu = null;
  function togglePages(anchor) {  // the Desk is the home page, so it links to every other page
    if (pagesMenu) { pagesMenu.remove(); pagesMenu = null; return; }
    const ABOUT = { 'portfolio.html': 'Holdings, look-through, what-if, deposit calculator', 'today.html': 'The day in one page', 'screener.html': '8,800 stocks and ETFs, 60+ filters',
      'map.html': 'Heatmaps and the 60-day time-lapse', 'market.html': 'Fear & Greed, breadth, rates, economy', 'calendar.html': 'Earnings, economy, dividends, IPOs',
      'insiders.html': 'Insider buys and sales', 'compare.html': 'Up to eight side by side', 'about.html': 'How it is built, and who built it' };
    pagesMenu = el('div', { class: 'add-menu pages-menu', role: 'menu' },
      PW.PAGES.filter(([h]) => h !== 'index.html').map(([h, label]) => el('a', { href: h, role: 'menuitem' }, el('strong', { text: label }), el('em', { text: ABOUT[h] || '' }))),
      el('a', { href: PW.AUTHOR.github, target: '_blank', rel: 'noopener noreferrer', role: 'menuitem' }, el('strong', { text: `Built by ${PW.AUTHOR.name} ↗` }), el('em', { text: 'GitHub profile and source code' })),
      PW.AUTHOR.linkedin ? el('a', { href: PW.AUTHOR.linkedin, target: '_blank', rel: 'noopener noreferrer', role: 'menuitem' }, el('strong', { text: 'LinkedIn ↗' }), el('em', { text: PW.AUTHOR.name })) : null);
    const r = anchor.getBoundingClientRect();
    pagesMenu.style.top = r.bottom + 6 + 'px';
    pagesMenu.style.right = Math.max(8, innerWidth - r.right) + 'px';
    document.body.append(pagesMenu);
    setTimeout(() => document.addEventListener('click', (e) => { if (pagesMenu && !pagesMenu.contains(e.target)) { pagesMenu.remove(); pagesMenu = null; } }, { once: true }), 0);
  }
  const builtET = S.built ? new Date(S.built).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) : '';
  const tick = () => {
    const ms = marketState();
    clock.replaceChildren(el('b', { text: ms.time.slice(0, 5) + ' ET' }), ' · ', el('span', { class: 'mk mk-' + ms.state, text: ms.label }));
    const stale = ms.state !== 'closed' && S.asof < today;
    asof.className = 'dk-asof' + (ms.state === 'open' || stale ? ' warn' : '');
    asof.textContent = S.intraday ? `PRICES ${fmt.date(S.asof).toUpperCase()} ${builtET} ET` : `PRICES AS OF ${fmt.date(S.asof).toUpperCase()} CLOSE`;
    asof.title = S.intraday ? 'From the hourly intraday update; the closing prices arrive after 4 p.m. New York time.'
      : ms.state === 'open' ? 'The market is trading now. Prices on the Desk refresh about every hour while the market is open; turn on LIVE in the tape for moving prices.' : 'Rebuilt every weekday after the close.';
  };
  tick();
  setInterval(tick, 1000);

  // ---------- ticker tape: the last close, or TradingView's live tape for market symbols only ----------
  const tape = el('div', { class: 'dk-tape', role: 'region', 'aria-label': 'Ticker tape' });
  const TAPE = { '^GSPC': 'S&P 500', '^IXIC': 'NASDAQ', '^DJI': 'DOW', '^RUT': 'RUSSELL 2000', '^VIX': 'VIX', '^TNX': '10Y', 'DX-Y.NYB': 'DOLLAR', 'CL=F': 'OIL', 'GC=F': 'GOLD', 'BTC-USD': 'BITCOIN' };
  function tapeItems() {
    const items = [];
    const add = (label, price, c, cls) => items.push(el('span', { class: 'ti' + (cls ? ' ' + cls : '') }, el('b', { text: label }), ' ' + price + ' ', el('em', { class: pos(c), text: (c > 0 ? '▲ ' : c < 0 ? '▼ ' : '') + fmt.signedPct(c) })));
    Object.entries(TAPE).forEach(([s, label]) => { const x = g[s]; if (x) add(label, s === '^TNX' ? fmt.num(x.price, 2) + '%' : fmt.price(x.price), x.chg); });
    if (v) { items.push(el('span', { class: 'ti sep', text: isSample ? 'SAMPLE' : 'YOURS' })); v.rows.forEach((r) => { if (r.row) add(r.s, fmt.price(r.price), r.chg, 'mine'); }); }
    const w = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    if (w.length) { items.push(el('span', { class: 'ti sep', text: 'WATCHING' })); w.forEach((r) => add(r.t, fmt.price(r.price), r.chg)); }
    items.push(el('span', { class: 'ti sep', text: 'MOVERS' }));
    members.slice(-4).reverse().concat(members.slice(0, 4)).forEach((r) => add(r.t, fmt.price(r.price), r.chg));
    return items;
  }
  function tvTape() {  // live prices from TradingView; market symbols and public movers only, never holdings
    const box = el('div', { class: 'tradingview-widget-container' }, el('div', { class: 'tradingview-widget-container__widget' }));
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js';
    s.async = true;
    s.textContent = JSON.stringify({
      symbols: [{ proName: 'FOREXCOM:SPXUSD', title: 'S&P 500' }, { proName: 'FOREXCOM:NSXUSD', title: 'Nasdaq 100' }, { proName: 'FOREXCOM:DJI', title: 'Dow 30' },
        { proName: 'NASDAQ:TLT', title: 'Treasuries (TLT)' }, { proName: 'FX_IDC:EURUSD', title: 'EUR/USD' }, { proName: 'TVC:USOIL', title: 'Oil' }, { proName: 'TVC:GOLD', title: 'Gold' },
        { proName: 'BITSTAMP:BTCUSD', title: 'Bitcoin' }, ...members.slice(-3).reverse().concat(members.slice(0, 3)).map((r) => ({ proName: r.t, title: r.t }))],
      showSymbolLogo: true, isTransparent: true, displayMode: 'adaptive', colorTheme: 'dark', locale: 'en',
    });
    box.append(s);
    return box;
  }
  const isLive = () => localStorage.getItem('pw.desk.live') === '1';
  function renderTape() {
    const live = isLive();
    const btn = el('button', { type: 'button', class: 'tape-live' + (live ? ' on' : ''), onclick: toggleLive,
      title: live ? 'Back to the last close' : 'Live prices from TradingView (market symbols only; nothing about your holdings is sent)', text: live ? '● LIVE' : '○ LIVE' });
    const body = el('div', { class: 'tape-body' }, live ? tvTape() : el('div', { class: 'tape-run' }, tapeItems(), tapeItems()));
    tape.replaceChildren(btn, el('span', { class: 'tape-tag', text: live ? 'TRADINGVIEW' : S.intraday ? 'INTRADAY' : 'LAST CLOSE' }), body);
    document.body.classList.toggle('tape-live-on', live);
  }
  function toggleLive() { localStorage.setItem('pw.desk.live', isLive() ? '0' : '1'); renderTape(); message(isLive() ? 'Live tape on: prices from TradingView.' : 'Tape back to the last close.'); }
  document.body.append(tape);
  renderTape();

  // ---------- story mode ----------
  const PER = {
    '1d': { key: 'chg', word: 'today', span: 'today', label: 'TODAY', fg: 'close', fgWord: 'yesterday' },
    '1w': { key: 'pw', word: 'over the past week', span: 'the past week', label: 'WEEK', fg: '1_week', fgWord: 'a week ago' },
    '1m': { key: 'pm', word: 'over the past month', span: 'the past month', label: 'MONTH', fg: '1_month', fgWord: 'a month ago' },
    'ytd': { key: 'pytd', word: 'so far this year', span: 'this year so far', label: 'YTD', fg: '1_year', fgWord: 'a year ago' },
  };
  let per = '1d', PD = null, chapters = [], current = null;
  const story = el('section', { class: 'desk-story', 'aria-label': 'The day as a story' });
  const text = el('div', { class: 'st-text' });
  const chWrap = el('div', { class: 'st-chapters' });
  const rail = el('nav', { class: 'st-rail', 'aria-label': 'Chapters' });
  const stage = el('div', { class: 'st-stage' });
  const perBtns = {};
  const playBtn = el('button', { type: 'button', class: 'st-play', onclick: () => (playing ? stopPlay() : startPlay()), title: 'Play the story (← and → step through it)', text: '▶ PLAY' });
  const playProg = el('i', { class: 'st-prog' });
  const bar = el('div', { class: 'st-bar' },
    el('div', { class: 'st-per', role: 'group', 'aria-label': 'Tell the story for' }, Object.entries(PER).map(([k, p]) => (perBtns[k] = el('button', { type: 'button', class: k === per ? 'on' : null, onclick: () => setPeriod(k), text: p.label })))),
    playBtn, el('span', { class: 'st-progwrap' }, playProg));
  text.append(bar, rail, chWrap);
  story.append(text, stage);
  story.prepend(el('h1', { class: 'sr-only', text: 'Market Manager: the day in the market, told as a story' }));
  document.body.append(story);

  const W = 900, H = 640, CX = W / 2, CY = 330;
  // three stacked surfaces with one coordinate system: the charts under the dots, the dots on a canvas, the labels on top.
  // One canvas and one animation loop keep the 503 dots smooth while you scroll (as SVG circles they repainted the whole chart every frame).
  const art = el('div', { class: 'st-art' });
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'The S&P 500 companies as dots' });
  const cv = el('canvas', { class: 'st-dots', 'aria-hidden': 'true' });
  const rootTop = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'st-top', 'aria-hidden': 'true' });
  art.append(root, cv, rootTop);
  stage.append(art);
  const L = {};
  const addLayer = (n, into) => { L[n] = svg('g', { class: 'layer', opacity: '0' }); into.append(L[n]); };
  ['line', 'axis', 'egrid', 'bgrid'].forEach((n) => addLayer(n, root));
  ['tm', 'breadth', 'sectors', 'movers', 'earnings', 'rates', 'gauge', 'yours', 'since', 'next'].forEach((n) => addLayer(n, rootTop));
  const rgbOf = (c) => { if (!c) return null; if (c[0] === '#') { const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7); return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)); } const m = c.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : null; };
  const dots = members.map((r, i) => ({ _r: r, _tm: null, d: reduce ? 0 : (i % 40) * 9, t0: 0, f: { x: CX, y: CY, s: 0.3, o: 0, c: [58, 64, 78] }, to: { x: CX, y: CY, s: 0.3, o: 0, c: [58, 64, 78] } }));
  const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const easeO = (k) => 1 - Math.pow(1 - k, 2);
  const MOVE_MS = 1000, FADE_MS = 700;
  let nowT = performance.now();
  function cur(c, now) {  // where a dot is at this moment, between its last place and its next
    const k1 = Math.max(0, Math.min(1, (now - c.t0) / MOVE_MS)), k2 = Math.max(0, Math.min(1, (now - c.t0) / FADE_MS)), e = easeIO(k1), e2 = easeO(k2), a = c.f, b = c.to;
    return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, s: a.s + (b.s - a.s) * e, o: a.o + (b.o - a.o) * e2, c: [0, 1, 2].map((j) => a.c[j] + (b.c[j] - a.c[j]) * e2) };
  }
  const place = (c, x, y, s = 1, fill, op = 1) => {
    const now = performance.now(), at = cur(c, now);
    c.f = at;
    c.to = { x, y, s, o: op, c: (fill && rgbOf(fill)) || c.to.c };
    c.t0 = now + c.d;
    kick();
  };
  const where = (c) => [c.to.x, c.to.y];
  // the canvas: sized to the stage, mapped like the SVG's viewBox (centered, aspect kept)
  const ctx2 = cv.getContext('2d');
  let geo = { k: 1, ox: 0, oy: 0, dpr: 1 }, raf = 0, hover = null;
  function fit() {
    const r = art.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const k = Math.min(r.width / W, r.height / H);
    geo = { k, ox: (r.width - W * k) / 2, oy: (r.height - H * k) / 2, dpr };
    draw(performance.now());
  }
  function draw(now) {
    ctx2.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
    ctx2.clearRect(0, 0, cv.width, cv.height);
    let busy = false;
    for (const c of dots) {
      if (now < c.t0 + MOVE_MS) busy = true;
      const p = cur(c, now);
      c._p = p;
      if (p.o < 0.004) continue;
      ctx2.globalAlpha = Math.min(1, p.o);
      ctx2.fillStyle = `rgb(${p.c[0] | 0},${p.c[1] | 0},${p.c[2] | 0})`;
      ctx2.beginPath();
      ctx2.arc(geo.ox + p.x * geo.k, geo.oy + p.y * geo.k, Math.max(0.4, 4 * p.s * geo.k), 0, 6.2832);
      ctx2.fill();
    }
    if (hover && hover._p && hover._p.o > 0.2) {
      ctx2.globalAlpha = 1; ctx2.strokeStyle = '#EDE6D6'; ctx2.lineWidth = 1.5;
      ctx2.beginPath(); ctx2.arc(geo.ox + hover._p.x * geo.k, geo.oy + hover._p.y * geo.k, 4 * hover._p.s * geo.k + 2.5, 0, 6.2832); ctx2.stroke();
    }
    ctx2.globalAlpha = 1;
    return busy;
  }
  function kick() {
    if (raf) return;
    const loop = (now) => { nowT = now; raf = draw(now) ? requestAnimationFrame(loop) : 0; };
    raf = requestAnimationFrame(loop);
  }
  new ResizeObserver(fit).observe(art);
  requestAnimationFrame(fit);
  // hover and click: the nearest visible dot under the pointer
  const pick = (e) => {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - geo.ox) / geo.k, y = (e.clientY - r.top - geo.oy) / geo.k;
    let best = null, bd = Infinity;
    for (const c of dots) { const p = c._p; if (!p || p.o < 0.3) continue; const d = (p.x - x) ** 2 + (p.y - y) ** 2, rr = (4 * p.s + 3) ** 2; if (d < rr && d < bd) { bd = d; best = c; } }
    return best;
  };
  cv.addEventListener('pointermove', (e) => {
    const c = pick(e);
    if (c !== hover) { hover = c; cv.style.cursor = c ? 'pointer' : ''; if (!raf) draw(performance.now()); }
    if (!c) { PW.untip(); return; }
    const r = c._r;
    PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow('Today', fmt.signedPct(r.chg)),
      per !== '1d' ? PW.tipRow(PER[per].label, fmt.signedPct(r[PER[per].key])) : null, isNum(c._tm) ? PW.tipRow('That day', fmt.signedPct(c._tm)) : null,
      PW.tipRow('Sector', r.sec || '–'), expo.has(r.t) ? PW.tipRow(v ? (isSample ? 'Sample money in it' : 'Your money in it') : 'Index weight', v ? fmt.money(expo.get(r.t)) : fmt.pct(expo.get(r.t), 2)) : null);
  });
  cv.addEventListener('pointerleave', () => { hover = null; PW.untip(); if (!raf) draw(performance.now()); });
  cv.addEventListener('click', (e) => { const c = pick(e); if (c) { PW.untip(); DK.openSecurity(c._r.t); } });
  const dust = () => dots.forEach((c) => { const [x, y] = where(c); place(c, x, y, 0.6, null, 0.05); });
  const niceLim = (x) => [3, 4, 6, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100].find((n) => n >= x * 1.05) || 100;
  const sgn = (x, d = 2) => (x >= 0 ? '+' : '−') + fmt.num(Math.abs(x), d);
  const money$ = (x) => fmt.signedMoney(x, Math.abs(x) < 10 ? 2 : 0);

  function periodData(k) {
    const P = PER[k], key = P.key;
    const val = (r) => (isNum(r[key]) ? r[key] : null);
    const mem = members.filter((r) => isNum(val(r)));
    const sorted = mem.slice().sort((a, b) => val(a) - val(b));
    const secs = (M.sectors || []).filter((x) => isNum(x[key])).map((x) => ({ k: x.name, avg: x[key], etf: x.etf })).sort((a, b) => b.avg - a.avg);
    const abs = mem.map((r) => Math.abs(val(r))).sort((a, b) => a - b);
    return {
      k, P, key, val, mem, sorted, secs, idxChg: g['^GSPC'] ? g['^GSPC'][key] : null, ndxChg: g['^IXIC'] ? g['^IXIC'][key] : null,
      up: mem.filter((r) => val(r) > 0).length, down: mem.filter((r) => val(r) < 0).length,
      median: sorted.length ? val(sorted[Math.floor(sorted.length / 2)]) : 0, lim: niceLim(abs.length ? abs[Math.floor(abs.length * 0.95)] : 6),
      top: sorted.slice(-5).reverse(), bottom: sorted.slice(0, 5),
    };
  }
  const Xp = (c, lim) => 70 + ((Math.max(-lim, Math.min(lim, c)) + lim) / (2 * lim)) * (W - 140);

  // the line: the S&P 500 over six months, or this year
  let lineY = () => CY;
  function buildLine() {
    L.line.replaceChildren();
    const dates = (M.spy && M.spy.dates) || [], c = (M.spy && M.spy.c) || [];
    let start = Math.max(0, c.length - 127);
    if (per === 'ytd') { const i = dates.findIndex((d) => d >= today.slice(0, 4) + '-01-01'); if (i > 0) start = i - 1; }
    const ys = c.slice(start).filter(isNum);
    if (ys.length < 2) { lineY = () => CY; return; }
    const lo = Math.min(...ys), hi = Math.max(...ys);
    lineY = (t) => { const f = t * (ys.length - 1), i = Math.floor(f), k = f - i; const val = ys[i] + (ys[Math.min(i + 1, ys.length - 1)] - ys[i]) * k; return 520 - ((val - lo) / (hi - lo || 1)) * 380; };
    const pts = ys.map((_, i) => [70 + (i / (ys.length - 1)) * (W - 140), lineY(i / (ys.length - 1))]);
    const d = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');
    const last = pts[pts.length - 1], before = pts[Math.max(0, pts.length - 8)];
    L.line.append(svg('path', { d: d + `L${W - 70} 560L70 560Z`, fill: css('--mood-1'), opacity: '.08' }),
      svg('path', { d, fill: 'none', stroke: css('--mood-2'), 'stroke-width': 2.5, 'stroke-linejoin': 'round', opacity: '.9' }),
      svg('text', { x: 70, y: 600, text: per === 'ytd' ? 'S&P 500 · THIS YEAR' : 'S&P 500 · LAST 6 MONTHS' }),
      svg('circle', { cx: last[0], cy: last[1], r: 6, fill: '#fff' }),
      svg('text', { class: 'big', x: last[0] - 14, y: last[1] > before[1] ? last[1] + 44 : last[1] - 22, 'text-anchor': 'end', 'font-size': 30, text: fmt.num(g['^GSPC'] ? g['^GSPC'].price : ys[ys.length - 1], 0) }));
  }
  function buildAxis(lim) {
    L.axis.replaceChildren();
    [-lim, -lim / 2, 0, lim / 2, lim].forEach((t) => L.axis.append(svg('line', { class: 'axis', x1: Xp(t, lim), x2: Xp(t, lim), y1: 80, y2: 580, opacity: t === 0 ? '1' : '.4' }),
      svg('text', { x: Xp(t, lim), y: 604, 'text-anchor': 'middle', text: (t > 0 ? '+' : '') + fmt.num(t, Number.isInteger(t) ? 0 : 1) + '%' })));
    L.axis.append(svg('text', { x: Xp(-lim, lim), y: 66, text: '◀ FELL' }), svg('text', { x: Xp(lim, lim), y: 66, 'text-anchor': 'end', text: 'ROSE ▶' }));
  }
  const STATES = {};
  STATES.line = () => dots.forEach((c, i) => { const t = i / (dots.length - 1); place(c, 70 + t * (W - 140), lineY(t), 0.55, css('--mood-2'), 0.9); });
  function swarm(valOf, lim) {
    const bins = new Map();
    dots.forEach((c) => {
      const x = valOf(c._r);
      if (!isNum(x)) { place(c, CX, CY, 0.3, null, 0); return; }
      const b = Math.round(Xp(x, lim) / 9), k = bins.get(b) || 0;
      bins.set(b, k + 1);
      place(c, b * 9, CY + Math.max(-250, Math.min(250, Math.ceil(k / 2) * 9 * (k % 2 ? -1 : 1))), 1, heat(x, lim / 2), 1);
    });
  }
  STATES.swarm = () => { if (tm.on) tmShow(tm.i); else { dots.forEach((c) => { c._tm = null; }); swarm(PD.val, PD.lim); } };

  // under the surface: a waffle of the companies above and below their 50-day average
  const BW = { cols: 22, gap: 15, x1: 70, x2: 70 + 22 * 15 + 60, y: 158 };
  STATES.breadth = () => {
    const withS = dots.filter((c) => isNum(c._r.s50));
    const above = withS.filter((c) => c._r.s50 > 0).sort((a, b) => b._r.s50 - a._r.s50), below = withS.filter((c) => c._r.s50 <= 0).sort((a, b) => b._r.s50 - a._r.s50);
    const grid = (list, x0) => list.forEach((c, i) => place(c, x0 + (i % BW.cols) * BW.gap, BW.y + Math.floor(i / BW.cols) * BW.gap, 1.25, heat(c._r.s50, 6), 1));
    grid(above, BW.x1);
    grid(below, BW.x2);
    dots.filter((c) => !isNum(c._r.s50)).forEach((c) => place(c, CX, CY, 0.2, null, 0));
  };
  function buildBreadth() {
    const withS = members.filter((r) => isNum(r.s50)), n = withS.length || 1, a = withS.filter((r) => r.s50 > 0).length;
    L.breadth.append(svg('text', { x: BW.x1, y: 128, style: 'fill:#6fcf9f;letter-spacing:.12em;font-weight:600', text: `ABOVE THE 50-DAY AVERAGE · ${Math.round((a / n) * 100)}%` }),
      svg('text', { x: BW.x2, y: 128, style: 'fill:#ee8a76;letter-spacing:.12em;font-weight:600', text: `BELOW IT · ${Math.round(((n - a) / n) * 100)}%` }));
    const b = M.breadth && M.breadth.sp500;
    if (b && b.above50 && b.above50.length > 20) {
      const arr = b.above50, X0 = 90, X1 = W - 90, Y = (x) => 610 - (x / 100) * 100;
      let d = '';
      arr.forEach((x, i) => { if (isNum(x)) d += (d ? 'L' : 'M') + (X0 + (i / (arr.length - 1)) * (X1 - X0)).toFixed(1) + ' ' + Y(x).toFixed(1); });
      const lastV = arr[arr.length - 1];
      L.breadth.append(svg('text', { x: X0, y: 494, text: '% OF S&P 500 ABOVE ITS 50-DAY AVERAGE · PAST YEAR' }),
        svg('line', { x1: X0, x2: X1, y1: Y(50), y2: Y(50), stroke: 'rgba(255,255,255,.2)', 'stroke-dasharray': '4 5' }),
        svg('text', { x: X1, y: Y(50) - 5, 'text-anchor': 'end', 'font-size': 10, text: '50%' }),
        svg('path', { d, fill: 'none', stroke: css('--mood-2'), 'stroke-width': 2 }),
        svg('circle', { cx: X1, cy: Y(lastV), r: 5, fill: '#fff' }),
        svg('text', { class: 'lab', x: X1 - 10, y: Y(lastV) + (lastV < 50 ? -10 : 18), 'text-anchor': 'end', text: Math.round(lastV) + '% now' }));
    }
  }

  // sectors: one column per sector fund, the companies inside as dots
  const colX = (i) => 70 + ((i + 0.5) / Math.max(1, PD.secs.length)) * (W - 140);
  const Yc = (c) => CY - (Math.max(-PD.lim, Math.min(PD.lim, c)) / PD.lim) * 230;
  function buildSectors() {
    L.sectors.replaceChildren();
    PD.secs.forEach((s, i) => L.sectors.append(...[svg('text', { class: 'lab', x: colX(i), y: i % 2 ? 630 : 610, 'text-anchor': 'middle', 'font-size': 11.5, text: SHORT[s.k] || s.k }),
      svg('text', { x: colX(i), y: 74, 'text-anchor': 'middle', 'font-size': 11.5, style: `fill:${s.avg >= 0 ? '#6fcf9f' : '#ee8a76'};font-weight:600`, text: fmt.signedPct(s.avg, 1) }),
      s.etf ? svg('text', { x: colX(i), y: 56, 'text-anchor': 'middle', 'font-size': 10, text: s.etf }) : null].filter(Boolean)));
    L.sectors.append(svg('line', { class: 'axis', x1: 70, x2: W - 70, y1: CY, y2: CY }));
  }
  STATES.sectors = () => {
    const bins = new Map();
    dots.forEach((c) => {
      const i = PD.secs.findIndex((s) => s.k === (c._r.sec || 'Other')), x = PD.val(c._r);
      if (i < 0 || !isNum(x)) { place(c, CX, CY, 0.2, null, 0); return; }
      const y = Yc(x), b = `${i}:${Math.round(y / 8)}`, k = bins.get(b) || 0;
      bins.set(b, k + 1);
      place(c, colX(i) + Math.max(-30, Math.min(30, Math.ceil(k / 2) * 8 * (k % 2 ? -1 : 1))), y, 1, heat(x, PD.lim / 2), 1);
    });
  };

  // the standouts: gainers rise to the top, decliners sink, the rest is a faint river between them
  const dotOf = Object.fromEntries(dots.map((c) => [c._r.t, c]));
  const mx = (i) => 150 + i * ((W - 300) / 4);
  function buildMovers() {
    L.movers.replaceChildren(svg('text', { x: CX, y: 84, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:#6fcf9f;letter-spacing:.16em;font-weight:600', text: 'BIGGEST GAINERS' }),
      svg('text', { x: CX, y: 448, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:#ee8a76;letter-spacing:.16em;font-weight:600', text: 'BIGGEST DECLINERS' }));
    [[PD.top, 136], [PD.bottom, 500]].forEach(([list, y]) => list.forEach((r, i) => L.movers.append(
      svg('text', { class: 'lab', x: mx(i), y: y + 44, 'text-anchor': 'middle', 'font-size': 15, text: r.t }),
      svg('text', { x: mx(i), y: y + 62, 'text-anchor': 'middle', 'font-size': 12, style: `fill:${PD.val(r) >= 0 ? '#6fcf9f' : '#ee8a76'};font-weight:600`, text: fmt.signedPct(PD.val(r), 1) }))));
  }
  STATES.movers = () => {
    const mv = new Set(PD.top.concat(PD.bottom).map((r) => r.t)), bins = new Map();
    dots.forEach((c) => {
      const x = PD.val(c._r);
      if (mv.has(c._r.t)) return;
      if (!isNum(x)) { place(c, CX, CY, 0.2, null, 0); return; }
      const b = Math.round(Xp(x, PD.lim) / 7), k = bins.get(b) || 0;
      bins.set(b, k + 1);
      place(c, b * 7, CY + Math.max(-70, Math.min(70, Math.ceil(k / 2) * 5 * (k % 2 ? -1 : 1))), 0.7, heat(x, PD.lim / 2), 0.28);
    });
    PD.top.forEach((r, i) => dotOf[r.t] && place(dotOf[r.t], mx(i), 136, 3.2, heat(PD.val(r), PD.lim / 2), 1));
    PD.bottom.forEach((r, i) => dotOf[r.t] && place(dotOf[r.t], mx(i), 500, 3.2, heat(PD.val(r), PD.lim / 2), 1));
  };

  // earnings: each company that reported this season, by surprise (across) and the price reaction (up)
  const ER = (() => {
    if (!cal || !cal.results) return null;
    const latest = new Map();
    cal.results.forEach((x) => {
      const r = S.by[x[0]];
      if (!r || !(r.idx || '').includes('S') || !isNum(x[5]) || !isNum(x[6])) return;
      if (!latest.has(x[0]) || latest.get(x[0])[1] < x[1]) latest.set(x[0], x);
    });
    if (latest.size < 20) return null;
    const all = [...latest.values()], beat = all.filter((x) => x[5] > 0).length;
    return {
      by: latest, n: all.length, beat, beatPct: (beat / all.length) * 100, since: all.reduce((a, x) => (x[1] < a ? x[1] : a), today),
      avgMove: all.reduce((a, x) => a + Math.abs(x[6]), 0) / all.length,
      week: all.filter((x) => x[1] >= PW.addDays(today, -7)).sort((a, b) => Math.abs(b[6]) - Math.abs(a[6])),
      next: ((cal && cal.earnings) || []).filter(([s, d]) => d >= today && d <= PW.addDays(today, 7) && S.by[s] && (S.by[s].idx || '').includes('S'))
        .sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).slice(0, 5),
    };
  })();
  const EX = (s) => 110 + ((Math.max(-40, Math.min(40, s)) + 40) / 80) * (W - 220), EY = (m) => CY - (Math.max(-20, Math.min(20, m)) / 20) * 230;
  function buildEarnings() {
    if (!ER) return;
    [-40, -20, 0, 20, 40].forEach((t) => L.egrid.append(svg('line', { class: 'axis', x1: EX(t), x2: EX(t), y1: 90, y2: 570, opacity: t === 0 ? '1' : '.3' }),
      svg('text', { x: EX(t), y: 592, 'text-anchor': 'middle', text: (t > 0 ? '+' : '') + t + '%' })));
    [-20, -10, 10, 20].forEach((t) => L.egrid.append(svg('line', { class: 'axis', x1: 110, x2: W - 110, y1: EY(t), y2: EY(t), opacity: '.2' }),
      svg('text', { x: 100, y: EY(t) + 4, 'text-anchor': 'end', text: (t > 0 ? '+' : '') + t + '%' })));
    L.egrid.append(svg('line', { class: 'axis', x1: 110, x2: W - 110, y1: CY, y2: CY }),
      svg('text', { x: 110, y: 612, text: '◀ MISSED ESTIMATES' }), svg('text', { x: W - 110, y: 612, 'text-anchor': 'end', text: 'BEAT ESTIMATES ▶' }),
      svg('text', { x: 110, y: 78, text: '▲ STOCK ROSE ON THE NEWS' }), svg('text', { x: 110, y: 562, text: '▼ STOCK FELL' }));
    const placed = [];  // label the biggest reactions, skipping any that would overlap a label already placed
    [...ER.by.values()].sort((a, b) => Math.abs(b[6]) - Math.abs(a[6])).forEach((x) => {
      if (placed.length >= 7) return;
      const lx = EX(x[5]) + 10, ly = EY(x[6]) + 4, wd = 8 * (x[0].length + 5);
      const right = lx + wd > W - 20, x0 = right ? lx - wd - 20 : lx;
      if (placed.some((p) => Math.abs(p.y - ly) < 16 && x0 < p.x + p.w && p.x < x0 + wd)) return;
      placed.push({ x: x0, y: ly, w: wd });
      L.earnings.append(svg('text', { class: 'lab', x: right ? lx - 20 : lx, y: ly, 'text-anchor': right ? 'end' : 'start', 'font-size': 12, text: `${x[0]} ${fmt.signedPct(x[6], 0)}` }));
    });
  }
  STATES.earnings = () => dots.forEach((c) => {
    const x = ER && ER.by.get(c._r.t);
    if (!x) { const [px, py] = where(c); place(c, px, py, 0.4, null, 0.04); return; }
    place(c, EX(x[5]), EY(x[6]), 1.15, heat(x[6], 6), 0.95);
  });

  // rates: the Treasury curve morphs from a month ago (or the start of the year) to today
  const curveAt = DK.curveAt;
  const LAB = { DGS1MO: '1M', DGS3MO: '3M', DGS6MO: '6M', DGS1: '1Y', DGS2: '2Y', DGS5: '5Y', DGS10: '10Y', DGS30: '30Y' };
  const refDate = () => (per === 'ytd' ? today.slice(0, 4) + '-01-01' : PW.addDays(today, -30));
  const refWord = () => (per === 'ytd' ? 'since the start of the year' : 'in a month');
  let curveAnim = null;
  function drawRates() {
    L.rates.replaceChildren();
    cancelAnimationFrame(curveAnim);
    const ids = M.curveIds || [], now = curveAt(today), then = curveAt(refDate());
    const all = now.concat(then).filter(isNum);
    if (all.length < 3) return;
    const lo = Math.floor(Math.min(...all) * 2) / 2 - 0.25, hi = Math.ceil(Math.max(...all) * 2) / 2 + 0.25;
    const xs = (i) => 110 + (i / (ids.length - 1)) * (W - 220), ys = (y) => 520 - ((y - lo) / (hi - lo)) * 380;
    for (let y = Math.ceil(lo * 2) / 2; y <= hi; y += 0.5) L.rates.append(svg('line', { class: 'axis', x1: 100, x2: W - 100, y1: ys(y), y2: ys(y), opacity: '.25' }), svg('text', { x: 92, y: ys(y) + 4, 'text-anchor': 'end', text: fmt.num(y, 1) + '%' }));
    ids.forEach((id, i) => L.rates.append(svg('text', { class: 'lab', x: xs(i), y: 560, 'text-anchor': 'middle', 'font-size': 12, text: LAB[id] || id })));
    const pathOf = (vals) => 'M' + vals.map((y, i) => `${xs(i).toFixed(1)} ${ys(isNum(y) ? y : now[i] || lo).toFixed(1)}`).join('L');
    L.rates.append(svg('text', { x: 110, y: 84, text: `TREASURY YIELD CURVE · TODAY vs ${per === 'ytd' ? 'JAN 1' : 'A MONTH AGO'}` }),
      svg('path', { d: pathOf(then), fill: 'none', stroke: 'rgba(255,255,255,.4)', 'stroke-width': 2, 'stroke-dasharray': '6 6' }));
    const nowPath = svg('path', { d: pathOf(then), fill: 'none', stroke: '#EDE6D6', 'stroke-width': 3.5, 'stroke-linejoin': 'round' });
    const marks = ids.map((_, i) => svg('circle', { cx: xs(i), cy: ys(isNum(then[i]) ? then[i] : now[i]), r: 5.5, fill: '#EDE6D6' }));
    const labels = ids.map((_, i) => svg('text', { class: 'lab', x: xs(i), y: ys(now[i]) - 14, 'text-anchor': 'middle', 'font-size': 12, opacity: '0', text: isNum(now[i]) ? fmt.num(now[i], 2) + '%' : '' }));
    L.rates.append(nowPath, ...marks, ...labels);
    const t1 = performance.now(), dur = reduce ? 1 : 1300;
    const step = (t) => {
      const k = Math.min(1, (t - t1) / dur), e = 1 - Math.pow(1 - k, 3);
      const cur = now.map((y, i) => (isNum(y) && isNum(then[i]) ? then[i] + (y - then[i]) * e : y));
      nowPath.setAttribute('d', pathOf(cur));
      marks.forEach((m, i) => isNum(cur[i]) && m.setAttribute('cy', ys(cur[i]).toFixed(1)));
      if (k < 1) curveAnim = requestAnimationFrame(step); else labels.forEach((l) => l.setAttribute('opacity', '1'));
    };
    curveAnim = requestAnimationFrame(step);
  }
  STATES.rates = dust;

  // the mood: Fear & Greed as a gauge, its past year underneath
  function buildGauge() {
    if (!fg) return;
    const cx = CX, cy = 300, R = 190, pt = (s, r) => { const a = Math.PI * (1 - s / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
    [[0, 25, '#ee8a76'], [25, 45, '#e3a27a'], [45, 55, 'rgba(237,230,214,.32)'], [55, 75, '#a7dcc0'], [75, 100, '#6fcf9f']].forEach(([a, b, col]) => {
      const [x1, y1] = pt(a + 0.5, R), [x2, y2] = pt(b - 0.5, R), [x3, y3] = pt(b - 0.5, R - 30), [x4, y4] = pt(a + 0.5, R - 30);
      L.gauge.append(svg('path', { d: `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${R - 30} ${R - 30} 0 0 0 ${x4} ${y4}Z`, fill: col, opacity: '.85' }));
    });
    const needle = svg('g', { style: `transform-origin:${cx}px ${cy}px; transform: rotate(0deg); transition: transform 1.6s cubic-bezier(.2,.9,.2,1)` },
      svg('line', { x1: cx, y1: cy, x2: cx - R + 22, y2: cy, stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round' }));
    L.gauge.append(needle, svg('circle', { cx, cy, r: 8, fill: '#fff' }),
      svg('text', { class: 'big', x: cx, y: cy + 62, 'text-anchor': 'middle', 'font-size': 56, text: String(Math.round(fg.score)) }),
      svg('text', { x: cx, y: cy + 88, 'text-anchor': 'middle', 'font-size': 13, style: 'fill:#D9D0BC;letter-spacing:.12em', text: fg.rating.toUpperCase() }));
    L.gauge._needle = needle;
    L.gauge._ang = (180 * fg.score) / 100;
    const hst = (fg.history || []).filter(([d]) => d >= PW.addDays(today, -365));
    if (hst.length > 20) {
      const X0 = 90, X1 = W - 90, Y = (x) => 612 - (x / 100) * 120;
      [[0, 25, 'rgba(255,95,98,.10)'], [75, 100, 'rgba(34,216,138,.10)']].forEach(([a, b, f]) => L.gauge.append(svg('rect', { x: X0, y: Y(b), width: X1 - X0, height: Y(a) - Y(b), fill: f })));
      let d = '';
      hst.forEach(([, x], i) => { d += (d ? 'L' : 'M') + (X0 + (i / (hst.length - 1)) * (X1 - X0)).toFixed(1) + ' ' + Y(x).toFixed(1); });
      L.gauge.append(svg('text', { x: X0, y: 478, text: 'FEAR & GREED · PAST YEAR' }), svg('text', { x: X1, y: 478, 'text-anchor': 'end', 'font-size': 10, text: 'GREED ▲  ▼ FEAR' }),
        svg('path', { d, fill: 'none', stroke: '#D9D0BC', 'stroke-width': 1.8 }), svg('circle', { cx: X1, cy: Y(fg.score), r: 4.5, fill: '#fff' }));
    }
  }
  STATES.mood = dust;

  // your money: dots sized by your dollars (or index weight), packed biggest-first from the middle out
  let packed = null;
  function pack() {
    const items = dots.map((c) => ({ c, e: expo.get(c._r.t) || 0 })).sort((a, b) => b.e - a.e);
    const sum = items.reduce((a, it) => a + it.e, 0) || 1;
    items.forEach((it) => { it.r = Math.max(2.6, Math.sqrt((it.e / sum) * 40000)); });
    packCircles(items);
    const R = items.reduce((m, it) => Math.max(m, Math.hypot(it.x, it.y) + it.r), 1), k = 285 / R;
    items.forEach((it) => { it.x = CX + it.x * k; it.y = CY + it.y * k; it.r *= k; });
    items.slice(0, 12).forEach((it) => {
      if (it.r < 14) return;
      L.yours.append(svg('text', { class: 'lab', x: it.x, y: it.y + 5, 'text-anchor': 'middle', 'font-size': Math.min(18, 8 + it.r / 3.2), text: it.c._r.t }));
    });
    return items;
  }
  // Front-chain circle packing (Wang et al. 2006, as in d3-hierarchy's packSiblings): each circle is placed
  // tangent to two on the current outer chain, as close to the middle as it will fit.
  function packCircles(cs) {
    const n = cs.length;
    if (!n) return;
    const placeC = (b, a, c) => {
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (!d2) { c.x = a.x + c.r; c.y = a.y; return; }
      let a2 = a.r + c.r, b2 = b.r + c.r;
      a2 *= a2; b2 *= b2;
      if (a2 > b2) { const x = (d2 + b2 - a2) / (2 * d2), y = Math.sqrt(Math.max(0, b2 / d2 - x * x)); c.x = b.x - x * dx - y * dy; c.y = b.y - x * dy + y * dx; }
      else { const x = (d2 + a2 - b2) / (2 * d2), y = Math.sqrt(Math.max(0, a2 / d2 - x * x)); c.x = a.x + x * dx - y * dy; c.y = a.y + x * dy + y * dx; }
    };
    const hits = (a, b) => { const dr = a.r + b.r - 1e-6, dx = b.x - a.x, dy = b.y - a.y; return dr > 0 && dr * dr > dx * dx + dy * dy; };
    const score = (node) => { const a = node._, b = node.next._, ab = a.r + b.r, dx = (a.x * b.r + b.x * a.r) / ab, dy = (a.y * b.r + b.y * a.r) / ab; return dx * dx + dy * dy; };
    const Node = (c) => ({ _: c, next: null, previous: null });
    cs[0].x = 0; cs[0].y = 0;
    if (n === 1) return;
    cs[0].x = -cs[1].r; cs[1].x = cs[0].r; cs[1].y = 0;
    if (n === 2) return;
    placeC(cs[1], cs[0], cs[2]);
    let a = Node(cs[0]), b = Node(cs[1]), c = Node(cs[2]);
    a.next = c.previous = b; b.next = a.previous = c; c.next = b.previous = a;
    pack: for (let i = 3; i < n; ++i) {
      placeC(a._, b._, cs[i]);
      c = Node(cs[i]);
      let j = b.next, k = a.previous, sj = b._.r, sk = a._.r;
      do {
        if (sj <= sk) {
          if (hits(j._, c._)) { b = j; a.next = b; b.previous = a; --i; continue pack; }
          sj += j._.r; j = j.next;
        } else {
          if (hits(k._, c._)) { a = k; a.next = b; b.previous = a; --i; continue pack; }
          sk += k._.r; k = k.previous;
        }
      } while (j !== k.next);
      c.previous = a; c.next = b; a.next = b.previous = b = c;
      let aa = score(a), ca;
      while ((c = c.next) !== b) if ((ca = score(c)) < aa) { a = c; aa = ca; }
      b = a.next;
    }
  }
  STATES.yours = () => { packed = packed || pack(); packed.forEach((it) => place(it.c, it.x, it.y, it.r / 4, heat(PD.val(it.c._r), PD.lim / 2), 1)); };

  // since you started: your holdings against the same money in the S&P 500
  function buildSince() {
    if (!hist || !hist.values || hist.values.length < 3) return;
    const vals = hist.values, spyv = hist.spy, n = vals.length;
    const all = vals.concat(spyv).concat(isNum(v.deposits) ? [v.deposits] : []).filter(isNum);
    const lo0 = Math.min(...all), hi0 = Math.max(...all), padv = (hi0 - lo0) * 0.1 || 1, lo = lo0 - padv, hi = hi0 + padv;
    const xs = (i) => 100 + (i / (n - 1)) * (W - 230), ys = (y) => 540 - ((y - lo) / (hi - lo)) * 400;
    const pathOf = (arr) => { let d = ''; arr.forEach((y, i) => { if (isNum(y)) d += (d ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(y).toFixed(1); }); return d; };
    PW.niceTicks(lo, hi, 4).forEach((t) => L.since.append(svg('line', { class: 'axis', x1: 100, x2: W - 130, y1: ys(t), y2: ys(t), opacity: '.2' }), svg('text', { x: 92, y: ys(t) + 4, 'text-anchor': 'end', text: '$' + fmt.int(t) })));
    if (isNum(v.deposits) && v.deposits > lo && v.deposits < hi) {
      L.since.append(svg('line', { x1: 100, x2: W - 130, y1: ys(v.deposits), y2: ys(v.deposits), stroke: '#EDE6D6', 'stroke-dasharray': '3 6', opacity: '.7' }),
        svg('text', { x: W - 134, y: ys(v.deposits) - 7, 'text-anchor': 'end', 'font-size': 11, style: 'fill:#D9D0BC', text: `DEPOSITED ${fmt.money(v.deposits, 0)}` }));
    }
    const pS = svg('path', { d: pathOf(spyv), fill: 'none', stroke: 'rgba(237,230,214,.55)', 'stroke-width': 2, 'stroke-dasharray': '1 0' });
    const pY = svg('path', { d: pathOf(vals), fill: 'none', stroke: css('--mood-2'), 'stroke-width': 3, 'stroke-linejoin': 'round' });
    const lastY = vals[n - 1], lastS = [...spyv].reverse().find(isNum);
    L.since.append(pS, pY,
      svg('text', { class: 'lab', x: xs(n - 1) + 10, y: ys(lastY) + 5, 'font-size': 13, text: `${isSample ? 'SAMPLE' : 'YOU'} ${fmt.money(lastY, 0)}` }),
      svg('text', { x: 100, y: 572, text: fmt.dateLong(hist.dates[0]).toUpperCase() }), svg('text', { x: W - 130, y: 572, 'text-anchor': 'end', text: fmt.dateLong(hist.dates[n - 1]).toUpperCase() }),
      svg('text', { x: 100, y: 92, text: 'SAME SHARES HELD THE WHOLE TIME · AGAINST THE SAME MONEY IN THE S&P 500' }));
    if (isNum(lastS)) L.since.append(svg('text', { x: xs(n - 1) + 10, y: ys(lastS) + (Math.abs(ys(lastS) - ys(lastY)) < 18 ? (lastS > lastY ? -14 : 22) : 5), 'font-size': 12, style: 'fill:rgba(237,230,214,.6)', text: `S&P 500 ${fmt.money(lastS, 0)}` }));
    L.since._paths = [pS, pY];
  }
  function drawSinceIn() {
    (L.since._paths || []).forEach((p) => {
      const len = p.getTotalLength();
      p.style.transition = 'none';
      p.style.strokeDasharray = `${len} ${len}`;
      p.style.strokeDashoffset = String(len);
      p.getBoundingClientRect();
      p.style.transition = reduce ? 'none' : 'stroke-dashoffset 1.8s cubic-bezier(.3,.7,.2,1)';
      p.style.strokeDashoffset = '0';
    });
  }
  STATES.since = dust;

  // what's next: a timeline of the coming weeks
  function buildNext() {
    const ev = DK.upcoming();
    if (!ev.length) return;
    const d0 = new Date(today + 'T12:00:00').getTime(), d1 = new Date(ev[ev.length - 1].d + 'T12:00:00').getTime() + 864e5 * 3;
    const tx = (d) => 90 + ((new Date(d + 'T12:00:00').getTime() - d0) / (d1 - d0)) * (W - 180);
    const COL = { econ: '#EDE6D6', earn: css('--mood-1'), div: '#6fcf9f' };
    L.next.append(svg('line', { x1: 90, x2: W - 90, y1: CY, y2: CY, stroke: css('--mood-2'), 'stroke-width': 2 }), svg('text', { x: 90, y: CY + 30, text: 'TODAY' }),
      svg('text', { x: 90, y: 600, style: 'fill:#EDE6D6', text: '● ECONOMY' }), svg('text', { x: 200, y: 600, style: `fill:${COL.earn}`, text: '● EARNINGS' }), svg('text', { x: 320, y: 600, style: 'fill:#6fcf9f', text: '● DIVIDENDS' }));
    const slots = {};
    ev.forEach((e) => {
      const x = tx(e.d), half = 34;
      let side = -1, level = 0;
      search: for (level = 0; level < 6; level++) {
        for (side of [-1, 1]) { const key = side + ':' + level; if ((slots[key] ?? -1e9) < x - half - 6) { slots[key] = x + half; break search; } }
      }
      const y = CY + side * (56 + Math.min(level, 5) * 42), col = COL[e.k] || '#fff';
      L.next.append(svg('line', { x1: x, x2: x, y1: CY, y2: y + (side < 0 ? 4 : -4), stroke: col, 'stroke-width': 1.5, opacity: '.7' }),
        svg('circle', { cx: x, cy: CY, r: 5, fill: col }),
        svg('text', { class: 'lab', x, y: side < 0 ? y - 16 : y + 14, 'text-anchor': 'middle', 'font-size': 13, text: e.t + (e.k === 'div' ? ' div' : '') }),
        svg('text', { x, y: side < 0 ? y - 2 : y + 30, 'text-anchor': 'middle', 'font-size': 11, text: fmt.date(e.d) }));
    });
  }
  STATES.next = dust;

  const SHOW = { line: ['line'], swarm: ['axis', 'tm'], breadth: ['breadth'], sectors: ['sectors'], movers: ['movers'], earnings: ['egrid', 'earnings'],
    rates: ['rates'], mood: ['gauge'], yours: ['yours'], since: ['since'], next: ['next'] };
  function setState(name, force) {
    if (name === current && !force) return;
    if (current === 'swarm' && name !== 'swarm') tmStop(true);
    current = name;
    STATES[name]();
    Object.entries(L).forEach(([k, gEl]) => gEl.setAttribute('opacity', SHOW[name].includes(k) ? '1' : '0'));
    if (L.gauge._needle) L.gauge._needle.style.transform = `rotate(${name === 'mood' ? L.gauge._ang : 0}deg)`;
    if (name === 'rates') drawRates();
    if (name === 'since') drawSinceIn();
  }

  // ---------- the time machine: replay the crowd over the last 60 sessions ----------
  const tm = { on: false, i: 0, timer: null, data: null };
  let tmUI = null;
  function tmControls() {
    const playB = el('button', { type: 'button', class: 'tm-btn', onclick: () => (tm.timer ? tmPause() : tmStart(true)) });
    const slider = el('input', { type: 'range', min: '0', max: '59', value: '59', class: 'tm-range', 'aria-label': 'Pick a day to replay' });
    const label = el('span', { class: 'tm-lab' });
    const todayB = el('button', { type: 'button', class: 'tm-btn ghost', onclick: () => tmStop(true), text: 'BACK TO TODAY' });
    slider.addEventListener('input', async () => { if (!tm.on && !(await tmStart(false))) return; tmPause(); tmShow(+slider.value); });
    tmUI = { playB, slider, label, todayB };
    syncTm();
    return el('div', { class: 'tm' }, el('div', { class: 'tm-h', text: 'TIME MACHINE' }), el('div', { class: 'tm-row' }, playB, slider, label), todayB);
  }
  function syncTm() {
    if (!tmUI) return;
    tmUI.playB.textContent = tm.timer ? '❚❚ PAUSE' : tm.on ? '▶ PLAY' : '▶ REPLAY THE LAST 60 SESSIONS';
    tmUI.todayB.style.display = tm.on ? '' : 'none';
    if (tm.data) tmUI.slider.max = String(tm.data.dates.length - 1);
    tmUI.label.textContent = tm.on && tm.data ? fmt.date(tm.data.dates[tm.i]) : 'drag to pick a day';
  }
  async function tmStart(autoplay) {
    if (per !== '1d') setPeriod('1d');
    tm.data = tm.data || await PW.optional('maphistory.json');
    if (!tm.data || !tm.data.dates || !tm.data.dates.length) { message('The 60-day history is not available.'); return false; }
    if (!tm.on) { tm.on = true; tm.i = 0; }
    if (tm.i >= tm.data.dates.length - 1) tm.i = 0;
    if (current !== 'swarm') { const i = chapters.findIndex((c) => c.dataset.state === 'swarm'); if (i >= 0) goChapter(i); }
    tmShow(tm.i);
    if (autoplay) tmPlay();
    syncTm();
    return true;
  }
  function tmShow(i) {
    const d = tm.data, day = d.dates[i];
    tm.i = i;
    const valOf = (r) => { const a = d.chg[r.t]; return a && isNum(a[i]) ? a[i] : null; };
    dots.forEach((c) => { c._tm = valOf(c._r); });
    swarm(valOf, PD.lim);
    const vals = members.map(valOf).filter(isNum), up = vals.filter((x) => x > 0).length, spy = d.chg.SPY ? d.chg.SPY[i] : null;
    L.tm.replaceChildren(svg('text', { class: 'big', x: CX, y: 44, 'text-anchor': 'middle', 'font-size': 26, text: `${fmt.weekday(day)}, ${fmt.date(day, { month: 'short', day: 'numeric', year: 'numeric' })}` }),
      svg('text', { x: CX, y: 66, 'text-anchor': 'middle', 'font-size': 12.5, style: `fill:${spy >= 0 ? '#6fcf9f' : '#ee8a76'};font-weight:600`, text: `S&P 500 ${fmt.signedPct(spy)} · ${up} UP, ${vals.length - up} DOWN` }));
    if (tmUI) { tmUI.slider.value = String(i); tmUI.label.textContent = fmt.date(day); }
  }
  function tmPlay() {
    clearInterval(tm.timer);
    tm.timer = setInterval(() => { if (tm.i >= tm.data.dates.length - 1) { tmPause(); return; } tmShow(tm.i + 1); }, reduce ? 1200 : 650);
    syncTm();
  }
  function tmPause() { clearInterval(tm.timer); tm.timer = null; syncTm(); }
  function tmStop(reset) {
    tmPause();
    if (reset && tm.on) {
      tm.on = false;
      L.tm.replaceChildren();
      dots.forEach((c) => { c._tm = null; });
      if (current === 'swarm') swarm(PD.val, PD.lim);
    }
    syncTm();
  }

  // ---------- the chapters ----------
  const hl = (s) => el('em', { text: s });
  const span = (cls, s) => el('span', { class: cls, text: s });
  const MOODS = { 'extreme fear': ['Investors are in ', 'extreme fear.'], fear: ['Investors are ', 'fearful.'], neutral: ['Investors are ', 'on the fence.'],
    greed: ['Investors are ', 'greedy.'], 'extreme greed': ['Investors are in ', 'extreme greed.'] };
  const moveVerb = (c, k) => (k === '1d'
    ? (c <= -1.5 ? 'Stocks tumbled' : c <= -0.6 ? 'Stocks slid' : c < -0.15 ? 'Stocks dipped' : c < 0.15 ? 'Stocks barely moved' : c < 0.6 ? 'Stocks edged up' : c < 1.5 ? 'Stocks rose' : 'Stocks rallied')
    : (c <= -5 ? 'A rough stretch for stocks' : c < -1 ? 'Stocks lost ground' : c < 1 ? 'Stocks went nowhere' : c < 5 ? 'Stocks gained' : 'Stocks ran higher'));
  const broadText = (med, x) => {
    if (!isNum(med) || !isNum(x)) return '';
    if (Math.sign(med) !== Math.sign(x) && Math.abs(x) > 0.2) return 'the index and the typical stock went opposite ways, so a few giants set the index’s direction.';
    if (Math.abs(med) >= Math.abs(x) * 0.8) return x < 0 ? 'the selling was broad, not just a few big names.' : 'the buying was broad, not just a few big names.';
    if (Math.abs(med) < Math.abs(x) * 0.5) return 'the biggest companies did most of the work.';
    return 'a fairly even move for the typical stock.';
  };
  function contribution(n) {
    const list = Object.entries((idx && idx.sp500) || {}).map(([s, w]) => ({ s, w, x: S.by[s] ? S.by[s][PD.key] : null })).filter((x) => isNum(x.x));
    if (list.length < 100) return null;
    const tw = list.reduce((a, x) => a + x.w, 0), pts = (arr) => arr.reduce((a, x) => a + (x.w / tw) * x.x, 0);
    const top = list.slice().sort((a, b) => b.w - a.w).slice(0, n);
    return { pts: pts(top), total: pts(list), weight: (top.reduce((a, x) => a + x.w, 0) / tw) * 100 };
  }
  const sinceWhen = (arr, dates, now, lower) => { for (let i = arr.length - 2; i >= 0; i--) if (isNum(arr[i]) && (lower ? arr[i] <= now : arr[i] >= now)) return dates[i]; return null; };
  const fgAfter = (() => {  // what the S&P 500 did a month after similar readings
    if (!fg || !fg.history || !M.spy) return null;
    const ix = new Map(M.spy.dates.map((d, i) => [d, i])), c = M.spy.c;
    const fwd = fg.history.filter(([d, s]) => Math.abs(s - fg.score) <= 5 && ix.has(d) && ix.get(d) + 21 < c.length)
      .map(([d]) => { const i = ix.get(d); return isNum(c[i]) && isNum(c[i + 21]) ? (c[i + 21] / c[i] - 1) * 100 : null; }).filter(isNum);
    if (fwd.length < 5) return null;
    const upN = fwd.filter((x) => x > 0).length, avg = fwd.reduce((a, x) => a + x, 0) / fwd.length;
    return `In the past two years the index read within five points of today on ${fwd.length} days. A month later the S&P 500 was higher after ${upN} of them, by ${fmt.signedPct(avg, 1)} on average. That is history, not a forecast.`;
  })();
  const ECO = (id) => (M.economy || []).find((e) => e.id === id && e.points && e.points.length);
  const ecoLast = (id) => { const e = ECO(id); return e ? e.points[e.points.length - 1] : null; };
  function wrapBox(items) {
    return el('div', { class: 'wrap' }, el('div', { class: 'wrap-h', text: 'WHAT THE HEADLINES SAID' }),
      items.map((x) => el('a', { class: 'wrap-i', href: x.link, target: '_blank', rel: 'noopener noreferrer' }, el('b', { text: x.t }), el('span', { text: `${x.src} · ${ago(x.ts)}` }))));
  }

  function buildChapters() {
    const P = PD.P, k = PD.k, w = P.word, spx = PD.idxChg, nas = PD.ndxChg, list = [];
    const chap = (state, title, ...kids) => { const a = el('article', { class: 'chapter', 'data-state': state }, el('div', { class: 'ch-num' }, el('b', { text: '/ ' + title })), ...kids); list.push(a); return a; };
    const lead = PD.secs.length ? (spx < 0 ? PD.secs[PD.secs.length - 1] : PD.secs[0]) : null;
    const spxPrice = g['^GSPC'] ? g['^GSPC'].price : null;

    chap('line', k === '1d' ? 'The day' : k === '1w' ? 'The week' : k === '1m' ? 'The month' : 'The year',
      el('h2', null, `${moveVerb(spx, k)}${k === '1d' ? '' : ' ' + w}. `, hl(lead ? `${lead.k} led the ${spx < 0 ? 'retreat' : 'advance'}.` : '')),
      el('p', null, ...(k === '1d' ? (S.intraday ? ['The S&P 500 is ', span(pos(spx), fmt.signedPct(spx)), ` at ${fmt.num(spxPrice, 2)} as of ${builtET} New York time`]
        : ['The S&P 500 closed ', span(pos(spx), fmt.signedPct(spx)), ` at ${fmt.num(spxPrice, 2)} on ${fmt.dateLong(S.asof)}`]) : ['The S&P 500 is ', span(pos(spx), fmt.signedPct(spx)), ` ${w}, at ${fmt.num(spxPrice, 2)}`]),
        isNum(nas) ? `, and the Nasdaq ${k === '1d' ? (nas >= 0 ? 'gained' : 'lost') : (nas >= 0 ? 'is up' : 'is down')} ${fmt.pct(Math.abs(nas), 2)}.` : '.'),
      k === '1d' && news && news.market && news.market.length ? wrapBox(news.market.slice(0, 3)) : null,
      el('p', null, `This line is ${k === 'ytd' ? 'the S&P 500 so far this year' : 'the last six months'}. Scroll, and it breaks apart into the ${PD.mem.length} companies inside it.`),
      el('div', { class: 'scroll-hint', text: '↓  SCROLL, OR PRESS ▶ PLAY' }));

    const more = PD.up >= PD.down;
    chap('swarm', 'The crowd', el('h2', null, `${more ? PD.up : PD.down} of ${PD.mem.length} companies `, hl(`${more ? 'rose' : 'fell'}${k === '1d' ? '' : ' ' + w}.`)),
      el('p', null, `Every dot is one S&P 500 company, placed by how far it moved ${w}: losers to the left, winners to the right. `, el('b', { text: `${PD.up} rose, ${PD.down} fell` }),
        `, and the middle stock ${PD.median >= 0 ? 'rose' : 'fell'} ${fmt.pct(Math.abs(PD.median), 2)}.`),
      k === '1d' ? tmControls() : el('p', { class: 'ch-note', text: 'Switch to TODAY to replay the last 60 sessions day by day.' }),
      el('p', null, 'Hover any dot to see which company it is. Click it to open that stock.'));

    const b = M.breadth && M.breadth.sp500, lastB = (key) => (b && b[key] && b[key].length ? b[key][b[key].length - 1] : null);
    const a50 = lastB('above50'), a200 = lastB('above200'), since50 = b && isNum(a50) ? sinceWhen(b.above50, M.breadth.dates, a50, a50 < 50) : null, top10 = contribution(10);
    chap('breadth', 'Under the surface', el('h2', null, ...(isNum(a50) ? [`${a50 < 50 ? 'Only ' : ''}${Math.round(a50)}% of stocks `, hl('are above their 50-day average.')] : ['How broad ', hl('was the move?')])),
      el('p', null, since50 ? `That is the ${a50 < 50 ? 'fewest' : 'most'} since ${fmt.date(since50)}. ` : '', isNum(a200) ? `${Math.round(a200)}% are above their 200-day average; ` : '',
        isNum(lastB('highs')) ? `${lastB('highs')} hit 52-week highs and ${lastB('lows')} hit lows on the latest day.` : ''),
      el('p', null, `The middle stock ${PD.median >= 0 ? 'rose' : 'fell'} ${fmt.pct(Math.abs(PD.median), 2)} ${w} against the index’s ${fmt.signedPct(spx)}: `, el('b', { text: broadText(PD.median, spx) }),
        top10 ? ` The ten largest companies, ${fmt.pct(top10.weight, 0)} of the index, accounted for ${sgn(top10.pts)} of its ${sgn(top10.total)} percentage points.` : ''),
      el('p', { class: 'ch-note', text: 'Left: companies above their 50-day average. Right: those below. Underneath: the share above it over the past year.' }));

    const lastSec = PD.secs[PD.secs.length - 1];
    if (PD.secs.length) {
      chap('sectors', 'The sectors', el('h2', null, `${lead.k} `, hl(spx < 0 ? 'took the hardest hit.' : 'carried the market.')),
        el('p', null, `Sorted into the eleven sectors, ${PD.secs[0].k.toLowerCase()} held up best (`, span(pos(PD.secs[0].avg), fmt.signedPct(PD.secs[0].avg, 2)),
          `) and ${lastSec.k.toLowerCase()} did worst (`, span(pos(lastSec.avg), fmt.signedPct(lastSec.avg, 2)), `) ${w}.`),
        el('p', null, `The numbers on top are the sector funds (SPDR ETFs such as ${PD.secs[0].etf || 'XLK'}); each column of dots is the companies inside that sector.`));
    }

    const best = PD.top[0], worst = PD.bottom[0];
    const why = k === '1d' && news && news.by ? [best, worst, ...PD.top.slice(1, 3), ...PD.bottom.slice(1, 3)].filter((r) => r && news.by[r.t]).slice(0, 4) : [];
    chap('movers', 'The standouts', el('h2', null, `${short(best.n)} `, hl(`${fmt.signedPct(PD.val(best), 1)}.`)),
      el('p', null, `The biggest gain ${w} belonged to ${short(best.n)} (${best.t}); the biggest drop to ${short(worst.n)} (${worst.t}, `, span('neg', fmt.signedPct(PD.val(worst), 1)), ').'),
      why.length ? el('div', { class: 'why' }, el('div', { class: 'why-h', text: 'WHY THEY MOVED' }), why.map((r) => el('div', { class: 'why-i' },
        el('button', { type: 'button', class: 'tk-chip ' + pos(PD.val(r)), onclick: () => DK.openSecurity(r.t, 'news'), text: `${r.t} ${fmt.signedPct(PD.val(r), 1)}` }),
        el('a', { href: news.by[r.t][0].link, target: '_blank', rel: 'noopener noreferrer', text: news.by[r.t][0].t }), el('span', { text: news.by[r.t][0].src })))) : null,
      el('p', null, `Also moving: ${PD.top.slice(1).map((r) => `${r.t} ${fmt.signedPct(PD.val(r), 1)}`).join(', ')} up; ${PD.bottom.slice(1).map((r) => `${r.t} ${fmt.signedPct(PD.val(r), 1)}`).join(', ')} down.`));

    if (ER) {
      chap('earnings', 'Earnings', el('h2', null, `${Math.round(ER.beatPct)}% beat `, hl('estimates this season.')),
        el('p', null, `Since ${fmt.date(ER.since)}, ${ER.n} S&P 500 companies reported: `, el('b', { text: `${ER.beat} beat, ${ER.n - ER.beat} fell short` }), `, and the typical stock moved ±${fmt.num(ER.avgMove, 1)}% on its report.`),
        ER.week.length ? el('p', null, 'This week: ', ...ER.week.slice(0, 5).flatMap((x, i) => [i ? ', ' : '', el('b', { text: `${x[0]} ${fmt.signedPct(x[6], 1)}` }), ` (${x[5] >= 0 ? 'beat' : 'missed'} by ${fmt.pct(Math.abs(x[5]), 0)})`]), '.') : null,
        ER.next.length ? el('p', null, 'Next up: ', ...ER.next.flatMap((x, i) => [i ? ', ' : '', el('b', { text: x[0] }), ` (${fmt.weekday(x[1])}${expo.has(x[0]) && v ? `, ${isSample ? 'sample' : 'you'}: ${fmt.money(expo.get(x[0]), 0)}` : ''})`]), '.') : null,
        el('p', { class: 'ch-note', text: 'Each dot is a company that reported this season: further right beat estimates by more, higher rose more on the news.' }));
    }

    const ten = curveAt(today)[(M.curveIds || []).indexOf('DGS10')], tenRef = curveAt(refDate())[(M.curveIds || []).indexOf('DGS10')];
    const two = curveAt(today)[(M.curveIds || []).indexOf('DGS2')];
    if (isNum(ten)) {
      const bp = isNum(tenRef) ? Math.round((ten - tenRef) * 100) : null, spread = isNum(two) ? Math.round((ten - two) * 100) : null;
      const hy = M.fred && M.fred.BAMLH0A0HYM2 && M.fred.BAMLH0A0HYM2.length ? M.fred.BAMLH0A0HYM2[M.fred.BAMLH0A0HYM2.length - 1][1] : null;
      const oil = g['CL=F'], dxy = g['DX-Y.NYB'];
      const eco = [['CPIAUCSL', 'inflation', (x) => fmt.pct(x, 2)], ['UNRATE', 'unemployment', (x) => fmt.pct(x, 1)], ['PAYEMS', 'payrolls', (x) => `${x >= 0 ? '+' : ''}${fmt.num(x, 0)}K jobs`],
        ['A191RL1Q225SBEA', 'GDP growth', (x) => fmt.pct(x, 1)]].map(([id, name, f]) => { const p = ecoLast(id); return p ? `${name} ${f(p[1])} (${fmt.date(p[0], { month: 'short' })})` : null; }).filter(Boolean);
      chap('rates', 'Rates & the economy', el('h2', null, `The 10-year yields ${fmt.num(ten, 2)}%, `, hl(bp == null ? 'the market’s benchmark rate.' : `${bp >= 0 ? 'up' : 'down'} ${Math.abs(bp)} bp ${refWord()}.`)),
        el('p', null, isNum(two) ? `The 2-year yields ${fmt.num(two, 2)}%, so ${spread < 0 ? `the curve is inverted by ${-spread} basis points (short rates above long ones).` : `long rates sit ${spread} basis points above short ones.`} ` : '',
          isNum(hy) ? `Junk bonds pay ${fmt.num(hy, 2)} points more than Treasuries. ` : '',
          oil ? `Oil is $${fmt.num(oil.price, 2)} (${fmt.signedPct(oil[PD.key], 1)} ${w})` : '', dxy ? ` and the dollar index ${fmt.num(dxy.price, 1)}.` : '.'),
        eco.length ? el('p', null, 'The latest economy: ', el('b', { text: eco.join(', ') }), '.') : null,
        el('p', { class: 'ch-note', text: `The yellow line is today’s Treasury curve, from 1-month bills to 30-year bonds; the dashed line is where it was ${per === 'ytd' ? 'on January 1' : 'a month ago'}.` }));
    }

    const m = fg && MOODS[fg.rating];
    chap('mood', 'The mood', el('h2', null, ...(m ? [m[0], hl(m[1])] : ['The mood is ', hl('hard to read.')])),
      fg ? el('p', null, 'CNN’s Fear & Greed Index reads ', el('b', { text: String(Math.round(fg.score)) }), `, against ${Math.round(fg.previous[P.fg])} ${P.fgWord}` +
        (P.fg !== '1_month' ? ` and ${Math.round(fg.previous['1_month'])} a month ago` : '') + `. Its weakest part is ${fg.parts.slice().sort((x, y) => x.score - y.score)[0].name.toLowerCase()}.`) : null,
      fgAfter ? el('p', null, fgAfter) : null,
      g['^VIX'] ? el('p', null, `The VIX, Wall Street’s fear gauge, is at ${fmt.num(g['^VIX'].price, 1)}.`) : null);

    if (v) {
      const dollars = k === '1d' ? v.day : v.rows.reduce((a, r) => a + (r.row && isNum(r.row[PD.key]) && isNum(r.value) ? r.value * (1 - 1 / (1 + r.row[PD.key] / 100)) : 0), 0);
      const base = v.total - dollars;
      const drivers = lt ? lt.companies.map((c) => { const x = S.by[c.s] ? S.by[c.s][PD.key] : null; return { s: c.s, d: isNum(x) ? c.value * (1 - 1 / (1 + x / 100)) : 0 }; }).sort((a, b2) => a.d - b2.d) : [];
      const drags = drivers.filter((x) => x.d < 0).slice(0, 3), helps = drivers.filter((x) => x.d > 0).slice(-3).reverse();
      chap('yours', 'Your money', el('h2', null, isSample ? 'The sample portfolio ' : 'Your holdings ', hl(`${money$(dollars)} ${k === '1d' ? 'today' : w}.`)),
        el('p', null, 'That is ', span(pos(dollars), fmt.signedPct(base ? (dollars / base) * 100 : null)), ` on ${fmt.money(v.total, 0)}${k === '1d' ? '' : ', counting today’s holdings'}. Now the dots are sized by how much of the money sits in each company, counting what is inside the ETFs.`),
        drags.length || helps.length ? el('p', null, drags.length ? ['Biggest drags: ', el('b', { text: drags.map((x) => `${x.s} ${money$(x.d)}`).join(', ') }), '. '] : '',
          helps.length ? ['Biggest help: ', el('b', { text: helps.map((x) => `${x.s} ${money$(x.d)}`).join(', ') }), '.'] : '') : null,
        lt ? el('p', null, 'Largest: ', el('b', { text: lt.companies.slice(0, 4).map((c) => `${c.s} ${fmt.money(c.value, 0)}`).join(', ') }), '.') : null,
        DK.checks()[0] ? el('p', { class: 'swing' }, el('b', { text: 'Worth a look: ' }), `${DK.checks()[0].title}. ${DK.checks()[0].detail}`) : null);
    } else {
      chap('yours', 'Your money', el('h2', null, 'Where the index ', hl('puts its money.')),
        el('p', null, 'Each dot is now sized by its weight in the S&P 500. With your holdings loaded, they are sized by your own dollars instead, counting what is inside your ETFs.'),
        el('div', { class: 'ch-actions' }, el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }), el('a', { class: 'ch-cta ghost', href: 'portfolio.html#sample-desk', text: 'TRY A SAMPLE' })));
    }

    if (hist && isNum(hist.ret) && L.since._paths) {
      const fromTxt = hist.from ? fmt.date(hist.from, { month: 'long', year: 'numeric' }) : 'a year ago';
      chap('since', 'Since you started', el('h2', null, `${hist.from ? 'Since ' + fromTxt : 'Over the past year'}: `, hl(`${fmt.signedPct(hist.ret, 1)} vs ${fmt.signedPct(hist.spyRet, 1)}.`)),
        el('p', null, `${isSample ? 'The sample’s current holdings have' : 'Your current holdings have'} returned `, span(pos(hist.ret), fmt.signedPct(hist.ret, 1)), ` since ${hist.from ? fromTxt : 'a year ago'}, against `,
          span(pos(hist.spyRet), fmt.signedPct(hist.spyRet, 1)), ' for the S&P 500, counting the same shares held the whole time.'),
        isNum(v.depGain) ? el('p', null, `Against the ${fmt.money(v.deposits, 0)} deposited, the account is worth ${fmt.money(v.total, 0)}: `, span(pos(v.depGain), `${fmt.signedMoney(v.depGain, 0)} (${fmt.signedPct(v.depGainPct, 1)})`), '.') : null,
        el('p', null, `The worst drop from a peak was ${fmt.pct(Math.abs(hist.mdd), 1)} (the S&P 500’s was ${fmt.pct(Math.abs(hist.spyMdd), 1)}), and day to day ${isSample ? 'it moves' : 'you move'} about ${fmt.num(hist.beta, 2)}× as much as the market.`));
    }

    const ev = DK.upcoming();
    const swingP = el('p', { class: 'swing' }, ev.length ? 'Working out the typical swings…' : '');
    chap('next', 'What’s next', el('h2', null, 'Coming up: ', hl(ev[0] ? `${ev[0].t}${ev[0].k === 'div' ? ' dividend' : ''} on ${fmt.date(ev[0].d)}.` : 'a quiet calendar.')),
      el('p', null, ev.length ? `On the calendar: ${ev.slice(0, 6).map((e) => `${e.t}${e.k === 'div' ? ' dividend' : ''} (${fmt.date(e.d)})`).join(', ')}.` : 'No scheduled events in the next few weeks.'),
      swingP,
      el('div', { class: 'ch-actions' }, el('button', { class: 'ch-cta', type: 'button', onclick: () => setMode('term'), text: 'CONTINUE TO THE DESK  →' }),
        el('a', { class: 'ch-cta ghost', href: 'calendar.html', text: 'CALENDAR' }), el('a', { class: 'ch-cta ghost', href: 'map.html', text: 'MARKET MAP' })),
      el('p', { class: 'ch-credit' }, 'Built by ', el('a', { href: PW.AUTHOR.github, target: '_blank', rel: 'noopener noreferrer', text: PW.AUTHOR.name }),
        PW.AUTHOR.linkedin ? [' · ', el('a', { href: PW.AUTHOR.linkedin, target: '_blank', rel: 'noopener noreferrer', text: 'LinkedIn' })] : '', ' · ', el('a', { href: 'about.html', text: 'how it works' })));
    if (ev.length) fillSwings(swingP, ev);

    list.forEach((a, i) => a.querySelector('.ch-num').prepend(String(i + 1).padStart(2, '0') + ' '));
    return list;
  }

  // the typical dollar swing on the coming events, from how the holdings moved on past ones
  let swingCache = null;
  async function fillSwings(node, ev) {
    if (!swingCache) {
      const out = [];
      const econ = ev.filter((e) => e.k === 'econ'), seen = new Set();
      for (const e of econ) {
        if (seen.has(e.type)) continue;
        seen.add(e.type);
        const past = cal.econ.filter((x) => x.type === e.type && x.date < today).map((x) => x.date);
        if (past.length < 3) continue;
        if (v && hist && hist.H) {
          const em = PF.eventMoves(v.rows, hist.H, hist.D, past);
          if (isNum(em.avgAbs) && em.n >= 3) out.push(`On past ${e.t} days ${isSample ? 'the sample' : 'your holdings'} moved ±${fmt.money(em.avgAbs, 0)} on average, against ±${fmt.money(em.normalAbs, 0)} on a normal day.`);
        } else if (M.spy) {
          const ix = new Map(M.spy.dates.map((d, i) => [d, i])), c = M.spy.c, ret = (i) => (i > 0 && isNum(c[i]) && isNum(c[i - 1]) ? Math.abs(c[i] / c[i - 1] - 1) * 100 : null);
          const evr = past.map((d) => ret(ix.get(d))).filter(isNum), all = c.map((_, i) => ret(i)).filter(isNum);
          if (evr.length >= 3) out.push(`On past ${e.t} days the S&P 500 moved ±${fmt.num(evr.reduce((a, x) => a + x, 0) / evr.length, 2)}% on average, against ±${fmt.num(all.reduce((a, x) => a + x, 0) / all.length, 2)}% on a normal day.`);
        }
        if (out.length >= 2) break;
      }
      for (const e of ev.filter((x) => x.k === 'earn').slice(0, 2)) {
        const h = await PW.hist(e.t), typ = PF.typicalMove(PF.earningsMoves(h, D, today));
        if (!isNum(typ)) continue;
        out.push(expo.has(e.t) && v ? `${e.t} usually moves ±${fmt.num(typ, 1)}% on its report; on ${isSample ? 'the sample’s' : 'your'} ${fmt.money(expo.get(e.t), 0)} that is about ±${fmt.money((expo.get(e.t) * typ) / 100, 2)}.`
          : `${e.t} usually moves ±${fmt.num(typ, 1)}% on its report.`);
      }
      swingCache = out;
    }
    node.textContent = swingCache.join(' ');
  }

  // ---------- building and running the story ----------
  const io = new IntersectionObserver((ents) => ents.forEach((e) => {
    if (!e.isIntersecting) return;
    const i = chapters.indexOf(e.target);
    if (i < 0) return;
    markActive(i);
    setState(e.target.dataset.state);
  }), { rootMargin: matchMedia('(max-width: 900px)').matches ? '-68% 0px -22% 0px' : '-45% 0px -45% 0px' });  // phones: the text sits below the chart
  function markActive(i) {
    chapters.forEach((c, j) => c.classList.toggle('on', j === i));
    [...rail.children].forEach((d, j) => d.classList.toggle('on', j === i));
  }
  const activeIndex = () => Math.max(0, chapters.findIndex((c) => c.classList.contains('on')));
  function goChapter(i) {
    const c = chapters[Math.max(0, Math.min(chapters.length - 1, i))];
    if (c) c.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }
  function renderStory() {
    PD = periodData(per);
    buildLine();
    buildAxis(PD.lim);
    buildSectors();
    buildMovers();
    tmUI = null;
    chapters = buildChapters();
    chWrap.replaceChildren(...chapters);
    rail.replaceChildren(...chapters.map((c, i) => el('i', { title: c.querySelector('.ch-num').textContent, onclick: () => goChapter(i) })));
    io.disconnect();
    chapters.forEach((c) => io.observe(c));
  }
  function setPeriod(k) {
    if (k === per || !PER[k]) return;
    const st = current;
    tmStop(true);
    per = k;
    Object.entries(perBtns).forEach(([kk, b2]) => b2.classList.toggle('on', kk === k));
    renderStory();
    const i = Math.max(0, chapters.findIndex((c) => c.dataset.state === st));
    chapters[i].scrollIntoView({ block: 'center' });
    markActive(i);
    setState(chapters[i].dataset.state, true);
    message(`The story now covers ${PER[k].span}.`);
  }
  buildBreadth();
  buildEarnings();
  buildGauge();
  buildSince();
  buildNext();
  renderStory();
  markActive(0);
  setState('line', true);

  // play mode: the story advances by itself
  let playing = false, playTimer = null;
  const STEP = 8000;
  function startPlay() {
    if (mode !== 'brief') setMode('brief');
    playing = true;
    playBtn.textContent = '❚❚ PAUSE';
    playBtn.classList.add('on');
    if (activeIndex() >= chapters.length - 1) goChapter(0);
    nextStep();
  }
  function nextStep() {
    clearTimeout(playTimer);
    playProg.style.animation = 'none';
    void playProg.offsetWidth;
    playProg.style.animation = reduce ? 'none' : `stProg ${STEP}ms linear forwards`;
    playTimer = setTimeout(() => {
      const i = activeIndex();
      if (i >= chapters.length - 1) { stopPlay(); return; }
      goChapter(i + 1);
      nextStep();
    }, STEP);
  }
  function stopPlay() {
    playing = false;
    clearTimeout(playTimer);
    playBtn.textContent = '▶ PLAY';
    playBtn.classList.remove('on');
    playProg.style.animation = 'none';
  }
  ['wheel', 'touchstart'].forEach((ev) => addEventListener(ev, () => { if (playing) stopPlay(); }, { passive: true }));

  // ---------- terminal mode ----------
  const term = el('section', { class: 'desk-term off', 'aria-label': 'Terminal' });
  document.body.append(term);
  const LAYOUTS = {
    // an overview on top, then twelve panels in four rows; everything else is one ADD away
    MORNING: ['HEAT:4', 'NEWS:4', 'MOVE:4', 'IDX:4', 'SECT:4', 'FG:4', 'EARN:4', 'CAL:4', 'MKT:4', 'UVOL:4', 'INSC:4', 'ANR:4'],
    MACRO: ['RATE:4', 'ECO:4', 'BRDT:4', 'FG:4', 'SECT:4', 'CAL:4', 'MKT:4', 'HILO:4', 'IDX:4', 'NEWS:4', 'EARN:4', 'ANR:4'],
  };
  const savedLayouts = () => { try { return JSON.parse(localStorage.getItem('pw.desk.layouts')) || {}; } catch (e) { return {}; } };
  const parseLay = (arr) => arr.map((x) => { const [c, w] = String(x).split(':'); return { c, w: +w || null }; }).filter((x) => PANELS[x.c]);
  const layOf = (name) => LAYOUTS[name] || savedLayouts()[name];
  let open = (() => { try { const a = JSON.parse(localStorage.getItem('pw.desk.open7')); if (Array.isArray(a) && a.length) return parseLay(a); } catch (e) { /* first visit */ } return parseLay(LAYOUTS.MORNING); })();
  let layoutName = localStorage.getItem('pw.desk.layout7') || 'MORNING';
  let maxed = null, dragging = null, addMenu = null;
  const PANEL_PER = (() => { try { return JSON.parse(localStorage.getItem('pw.desk.per')) || {}; } catch (e) { return {}; } })();  // each panel's chosen period
  const openCodes = () => open.map((x) => x.c + (x.w ? ':' + x.w : ''));
  const saveOpen = () => { localStorage.setItem('pw.desk.open7', JSON.stringify(openCodes())); localStorage.setItem('pw.desk.layout7', layoutName); };
  function toolbar() {
    const chip = (name) => el('button', { type: 'button', class: 'chip' + (name === layoutName ? ' on' : ''), onclick: () => useLayout(name), text: name });
    return el('div', { class: 'term-bar' }, Object.keys(LAYOUTS).map(chip), Object.keys(savedLayouts()).map(chip),
      link.sec ? el('span', { class: 'chip linked' }, `LINKED: ${link.sec.toUpperCase()}`, el('button', { type: 'button', title: 'Unlink', onclick: () => setLink(null), text: '✕' })) : null,
      el('span', { class: 'tb-sp' }), el('button', { type: 'button', class: 'chip add', onclick: (e) => toggleAddMenu(e.currentTarget), text: '+ ADD PANEL', title: 'More panels: portfolio, calendar, earnings, rates, insiders and more' }));
  }
  const FULL = { MKT: 'market.html', NEWS: 'market.html', FG: 'market.html#fear-greed', HEAT: 'map.html', MOVE: 'screener.html#sig=gainers', SECT: 'market.html',
    PORT: 'portfolio.html', CAL: 'calendar.html', WATCH: 'portfolio.html', INS: 'market.html', EARN: 'calendar.html', UVOL: 'screener.html#sig=unusual',
    BRDT: 'market.html', RATE: 'market.html', ECO: 'market.html', INSD: 'insiders.html', ANR: 'screener.html', HILO: 'screener.html#sig=highs',
    DVD: 'calendar.html', SIG: 'screener.html', CHK: 'portfolio.html', MIX: 'portfolio.html', WHAT: 'portfolio.html', DEP: 'portfolio.html' };
  function panelNode(o, i) {
    const P = PANELS[o.c];
    let made;
    const perKey = P.periods ? (P.periods.some(([, k]) => k === PANEL_PER[o.c]) ? PANEL_PER[o.c] : P.periods[0][1]) : null;
    try { made = maxed === o.c && DETAIL[o.c] ? DETAIL[o.c](perKey) : P.make(perKey); } catch (e) { console.error(e); made = { say: 'This panel could not load.', body: el('div') }; }
    const back = DK.backOf ? DK.backOf(o.c) : null;
    const w = o.w || P.w;
    const node = el('section', { class: 'pnl' + (maxed === o.c ? ' max' : ''), 'data-k': o.c, style: { viewTransitionName: 'pnl-' + o.c, animationDelay: `${i * 40}ms` } },
      el('div', { class: 'pnl-h', draggable: 'true', title: 'Drag to move' }, el('span', { class: 'ttl', text: P.t }),
        P.periods ? el('div', { class: 'pnl-per', role: 'group', 'aria-label': 'Period' }, P.periods.map(([lab, k]) => el('button', { type: 'button', class: k === perKey ? 'on' : '', 'aria-pressed': String(k === perKey),
          onclick: (e) => { e.stopPropagation(); PANEL_PER[o.c] = k; localStorage.setItem('pw.desk.per', JSON.stringify(PANEL_PER)); node.replaceWith(panelNode(o, i)); }, text: lab }))) : null,
        back ? el('button', { type: 'button', class: 'flip', title: 'What this panel shows', 'aria-label': 'What this panel shows', onclick: () => node.classList.toggle('flipped') }, 'i') : null,
        P.link && link.sec ? el('span', { class: 'ltag', text: '● ' + (SHORT[link.sec] || link.sec).toUpperCase() }) : null,
        FULL[o.c] ? el('a', { class: 'pnl-go', href: FULL[o.c], title: 'Open the full page' }, '↗') : null,
        el('button', { type: 'button', class: 'ask', title: 'Ask Claude about this panel', onclick: () => DK.askWith(`On my Market Manager Desk (data from the ${S.asof} ${S.intraday ? 'intraday update' : 'close'}), the ${P.t} panel${P.link && link.sec ? ` (linked to ${link.sec})` : ''} shows:\n` +
          [node.querySelector('.pnl-say'), node.querySelector('.pnl-b')].filter(Boolean).map((x) => x.innerText.trim()).join('\n').slice(0, 2400)) }, '✦'),
        el('button', { type: 'button', title: maxed === o.c ? 'Restore' : 'Expand', onclick: () => vt(() => { maxed = maxed === o.c ? null : o.c; renderTerm(); if (maxed) requestAnimationFrame(() => { const n = term.querySelector('.pnl.max'); if (n) term.scrollTo({ top: n.offsetTop - 70, behavior: 'smooth' }); }); }) }, maxed === o.c ? '⤡' : '⤢'),
        el('button', { type: 'button', title: 'Close (+ ADD PANEL brings it back)', onclick: () => closePanel(o.c) }, '✕')),
      el('div', { class: 'pnl-face' }, el('div', { class: 'pnl-front' }, made.say ? el('div', { class: 'pnl-say' }, made.say) : null, el('div', { class: 'pnl-b' }, made.body)),
        back ? el('div', { class: 'pnl-back' }, back) : null));
    node.style.setProperty('--w', String(w));
    node.style.setProperty('--h', String(P.h || 3));
    const h = node.firstChild;
    h.addEventListener('dragstart', (e) => { dragging = o.c; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', o.c); });
    node.addEventListener('dragover', (e) => { if (dragging && dragging !== o.c) { e.preventDefault(); node.classList.add('drag-over'); } });
    node.addEventListener('dragleave', () => node.classList.remove('drag-over'));
    node.addEventListener('drop', (e) => {
      e.preventDefault();
      node.classList.remove('drag-over');
      if (!dragging || dragging === o.c) return;
      const from = open.findIndex((x) => x.c === dragging), to = open.findIndex((x) => x.c === o.c), moved = dragging;
      dragging = null;
      vt(() => { const [it] = open.splice(from, 1); open.splice(to, 0, it); layoutName = 'CUSTOM'; saveOpen(); renderTerm(); });
      message(`Moved ${moved}.`);
    });
    if (made.after) requestAnimationFrame(() => requestAnimationFrame(made.after));
    return node;
  }
  function renderTerm() {
    if (addMenu) { addMenu.remove(); addMenu = null; }
    term.replaceChildren(toolbar(), maxed ? '' : OV.build(LAYOUTS[layoutName] ? layoutName : 'MORNING'), ...open.map((o, i) => panelNode(o, i)));
  }
  function closePanel(c) { vt(() => { open = open.filter((x) => x.c !== c); if (maxed === c) maxed = null; layoutName = 'CUSTOM'; saveOpen(); renderTerm(); }); }
  function addPanel(c) {
    if (!PANELS[c]) return;
    if (addMenu) { addMenu.remove(); addMenu = null; }
    if (!open.some((x) => x.c === c)) { open.push({ c, w: null }); layoutName = 'CUSTOM'; saveOpen(); }
    vt(() => renderTerm());
    setTimeout(() => { const n = term.querySelector(`.pnl[data-k="${c}"]`); if (n) { n.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); n.classList.add('flash'); } }, 420);
  }
  function toggleAddMenu(anchor) {
    if (addMenu) { addMenu.remove(); addMenu = null; return; }
    const shown = new Set(open.map((x) => x.c)), items = Object.entries(PANELS).filter(([c]) => !shown.has(c));
    addMenu = el('div', { class: 'add-menu', role: 'menu' }, items.length ? items.map(([c, P]) => el('button', { type: 'button', role: 'menuitem', onclick: () => addPanel(c) },
      el('b', { text: c }), el('span', null, el('strong', { text: P.t }), el('em', { text: P.about || '' })))) : el('div', { class: 'am-empty', text: 'Every panel is already open.' }));
    const r = anchor.getBoundingClientRect();
    addMenu.style.top = r.bottom + 6 + 'px';
    addMenu.style.right = Math.max(8, innerWidth - r.right) + 'px';
    document.body.append(addMenu);
    setTimeout(() => document.addEventListener('click', (e) => { if (addMenu && !addMenu.contains(e.target)) { addMenu.remove(); addMenu = null; } }, { once: true }), 0);
  }
  function useLayout(name) {
    const lay = layOf(name);
    if (!lay) { message(`No layout called ${name}.`); return; }
    vt(() => { open = parseLay(lay); layoutName = name; maxed = null; saveOpen(); renderTerm(); });
  }
  function saveLayout(name) {
    if (!name || LAYOUTS[name]) { message(name ? `${name} is a built-in layout; pick another name.` : 'Give the layout a name: SAVE MINE'); return; }
    const all = savedLayouts();
    all[name] = openCodes();
    localStorage.setItem('pw.desk.layouts', JSON.stringify(all));
    layoutName = name;
    saveOpen();
    renderTerm();
    message(`Saved this layout as ${name}.`);
  }
  function forgetLayout(name) {
    const all = savedLayouts();
    if (!all[name]) { message(`No saved layout called ${name}.`); return; }
    delete all[name];
    localStorage.setItem('pw.desk.layouts', JSON.stringify(all));
    if (layoutName === name) layoutName = 'CUSTOM';
    renderTerm();
    message(`Forgot ${name}.`);
  }
  DK.setLink = (sec) => setLink(sec);
  function setLink(sec) {
    link.sec = sec;
    vt(() => renderTerm());
    message(sec ? `Panels linked to ${sec}.` : 'Panels unlinked.');
  }
  DK.setLink = setLink;

  // ---------- command line ----------
  const cmdInput = el('input', { type: 'text', placeholder: 'Type a ticker or a command — try NVDA, AAPL VS MSFT or HELP', 'aria-label': 'Command line', autocomplete: 'off', spellcheck: 'false' });
  const sug = el('div', { class: 'cmd-sug', role: 'listbox' });
  const cmdBar = el('div', { class: 'cmdline off' }, el('span', { class: 'pr', text: '>' }), cmdInput, el('button', { class: 'go', type: 'button', onclick: () => run(cmdInput.value), text: 'GO' }));
  document.body.append(cmdBar, sug);
  const go = (url) => { location.href = url; };
  const TABS = { DES: 'overview', GP: 'overview', CHART: 'overview', EARN: 'earnings', EARNINGS: 'earnings', ERN: 'earnings', INS: 'insiders', INSIDERS: 'insiders',
    ANR: 'analysts', ANALYSTS: 'analysts', DVD: 'dividends', DIV: 'dividends', DIVIDENDS: 'dividends', PEERS: 'peers', RV: 'peers', HOLD: 'holdings', HOLDINGS: 'holdings',
    NEWS: 'news', CN: 'news', STAKE: 'stake' };
  const SIGWORDS = { GAINERS: 'gainers', LOSERS: 'losers', ACTIVE: 'active', UNUSUAL: 'unusual', VOLUME: 'unusual', HIGHS: 'highs', LOWS: 'lows', OVERSOLD: 'oversold',
    OVERBOUGHT: 'overbought', GOLDEN: 'golden', DEATH: 'death', GAPUP: 'gapup', GAPDOWN: 'gapdown', EARNINGS: 'earnings', VALUE: 'value', GROWTH: 'growth', DIVIDEND: 'dividend', DIVIDENDS: 'dividend' };
  const SECT = { ENERGY: 'Energy', TECH: 'Technology', TECHNOLOGY: 'Technology', HEALTH: 'Healthcare', HEALTHCARE: 'Healthcare', FINANCIALS: 'Financial Services', FINANCE: 'Financial Services',
    BANKS: 'Financial Services', UTILITIES: 'Utilities', MATERIALS: 'Basic Materials', INDUSTRIALS: 'Industrials', STAPLES: 'Consumer Defensive', RETAIL: 'Consumer Cyclical',
    CONSUMER: 'Consumer Cyclical', DISCRETIONARY: 'Consumer Cyclical', REALESTATE: 'Real Estate', REITS: 'Real Estate', MEDIA: 'Communication Services', COMM: 'Communication Services', COMMUNICATION: 'Communication Services' };
  const HELP = [
    ['Look something up', [['NVDA', 'Open a stock or ETF'], ['NVDA EARN', 'Its earnings (also INS, ANR, DVD, PEERS, HOLD, NEWS, STAKE)'], ['NVDA VS AMD', 'Compare two to six'], ['SCREEN cheap profitable tech', 'A screen in plain English']]],
    ['Lists', [['GAINERS · LOSERS', 'Today’s top movers'], ['HIGHS · LOWS', 'New 52-week highs and lows'], ['UNUSUAL · ACTIVE', 'Unusual volume, most traded'], ['OVERSOLD · OVERBOUGHT', 'RSI extremes'], ['SIG GOLDEN', 'Any signal: GOLDEN, DEATH, GAPUP, VALUE, GROWTH, DIVIDEND, EARNINGS']]],
    ['Panels', [['NEWS, MKT, PORT…', 'Expand a panel, or open it if it is closed'], ['ADD RATE', 'Add a panel'], ['SECT ENERGY', 'Link the panels to a sector; UNLINK clears it'], ['LAYOUT MACRO', 'Switch layout: MORNING or MACRO (your portfolio lives on the Portfolio page)'], ['SAVE MINE', 'Save this layout; FORGET MINE deletes it'], ['RESET', 'Back to the morning layout']]],
    ['The Desk', [['BRIEF · TERM', 'Story or terminal'], ['PLAY', 'Play the story'], ['WEEK · MONTH · YTD · DAY', 'Tell the story for a longer stretch'], ['LIVE', 'Live prices in the tape'], ['CLAUDE', 'Ask Claude about this view']]],
    ['Pages', [['MAP ENERGY', 'The market map, optionally one sector'], ['PORTFOLIO · TODAY · SCRN · MARKET', 'Open a page'], ['CALENDAR · INSIDERS · ABOUT', 'Open a page']]],
  ];
  const SUGGEST = [['HELP', 'Every command'], ['BRIEF', 'The day as a story'], ['TERM', 'The terminal'], ['PLAY', 'Play the story'], ['GAINERS', 'Top gainers'], ['LOSERS', 'Top losers'],
    ['HIGHS', 'New 52-week highs'], ['LOWS', 'New 52-week lows'], ['UNUSUAL', 'Unusual volume'], ['ACTIVE', 'Most active'], ['OVERSOLD', 'RSI under 30'], ['OVERBOUGHT', 'RSI over 70'],
    ['SIG', 'SIG GOLDEN, SIG VALUE…'], ['SCREEN', 'SCREEN profitable tech under $50B'], ['COMPARE', 'COMPARE AAPL MSFT'], ['SECT', 'SECT ENERGY links the panels'], ['UNLINK', 'Clear the sector link'],
    ['ADD', 'ADD RATE adds a panel'], ['LAYOUT', 'LAYOUT MACRO'], ['MORNING', 'The morning layout'], ['MACRO', 'The macro layout'], ['SAVE', 'SAVE <NAME> keeps this layout'], ['FORGET', 'FORGET <NAME>'],
    ['RESET', 'Back to the morning layout'], ['WEEK', 'The story for the past week'], ['MONTH', 'The story for the past month'], ['YTD', 'The story for this year'], ['DAY', 'The story for today'],
    ['LIVE', 'Live prices in the tape'], ['MAP', 'MAP ENERGY'], ['SCRN', 'The screener page'], ['TODAY', 'The Today page'], ['CALENDAR', 'The calendar page'], ['INSIDERS', 'The insiders page'],
    ['CLAUDE', 'Ask Claude'], ['PORTFOLIO', 'The portfolio page'], ['MARKET', 'The market page'], ['ABOUT', 'How it is built'], ...Object.entries(PANELS).map(([c, P]) => [c, P.t + ' panel'])];
  const CMDWORDS = new Set([...SUGGEST.map(([c]) => c), 'LINK', 'STORY', 'TERMINAL', 'SCREENER', 'TOP', 'COMPARE', '?']);
  const complete = (s2) => { const p = s2.split(/\s+/); return CMDWORDS.has(p[0]) || (p.length === 1 && !!S.by[p[0].replace('.', '-')]) || (p.length >= 2 && (!!TABS[p[1]] || p.includes('VS'))); };
  const cmdHist = JSON.parse(sessionStorage.getItem('pw.desk.hist') || '[]');
  let hi = cmdHist.length, sugItems = [], sugAt = -1;
  function run(raw) {
    const text0 = (raw || '').trim(), q = text0.toUpperCase().replace(/\s*<GO>\s*$/, '');
    if (!q) return;
    cmdHist.push(q);
    sessionStorage.setItem('pw.desk.hist', JSON.stringify(cmdHist.slice(-50)));
    hi = cmdHist.length;
    cmdInput.value = '';
    hideSug();
    const [cmd, ...args] = q.split(/\s+/);
    const rest = text0.split(/\s+/).slice(1).join(' ');
    if (args.length && TABS[args[0]] && S.by[cmd.replace('.', '-')]) return DK.openSecurity(cmd.replace('.', '-'), TABS[args[0]]);
    if (/\sVS\s/.test(q) || cmd === 'COMPARE') return DK.openCompare(q.replace(/^COMPARE\s+/, '').split(/\s+VS\s+|\s+/).map((t) => t.replace('.', '-')));
    switch (cmd) {
      case 'HELP': case '?': return DK.openHelp(HELP);
      case 'BRIEF': case 'STORY': return setMode('brief');
      case 'TERM': case 'TERMINAL': return setMode('term');
      case 'PLAY': return startPlay();
      case 'DAY': case 'WEEK': case 'MONTH': case 'YTD': { setMode('brief'); return setPeriod({ DAY: '1d', WEEK: '1w', MONTH: '1m', YTD: 'ytd' }[cmd]); }
      case 'LIVE': return toggleLive();
      case 'RESET': link.sec = null; return useLayout('MORNING');
      case 'ADD': return args[0] && PANELS[args[0]] ? (setMode('term'), addPanel(args[0])) : message('Add which panel? Try ADD RATE, or click + ADD PANEL.');
      case 'LAYOUT': return useLayout(args.join(' ') || 'MORNING');
      case 'MORNING': case 'MACRO': setMode('term'); return useLayout(cmd);
      case 'SAVE': return saveLayout(args.join('-'));
      case 'FORGET': return forgetLayout(args.join('-'));
      case 'SECT': case 'LINK': { if (!args.length) return setLink(null); const s = SECT[args.join('')]; setMode('term'); return s ? setLink(s) : message('Try SECT ENERGY, SECT TECH, SECT BANKS…'); }
      case 'UNLINK': return setLink(null);
      case 'MAP': { const s = SECT[args.join('')]; return go('map.html' + (s ? '?u=sp500&s=' + encodeURIComponent(s) : '')); }
      case 'SCRN': case 'SCREENER': return go('screener.html');
      case 'SCREEN': {
        const p = DK.parseScreen(rest);
        if (!p) return message('No filters recognised. Try words like tech, profitable, under $50B, dividends, oversold, near highs.');
        const rows = S.rows.filter((r) => p.tests.every((f) => f(r))).sort(p.sort);
        return DK.openList('Screen: ' + p.said.join(', '), rows, { col: p.col, note: 'from “' + rest + '”', href: 'screener.html' });
      }
      case 'TOP': if (SIGWORDS[args[0]]) return DK.openSignal(SIGWORDS[args[0]]); break;
      case 'SIG': if (args[0]) return SIGWORDS[args[0]] ? DK.openSignal(SIGWORDS[args[0]]) : message('Signals: ' + Object.keys(SIGWORDS).join(', ')); break;
      case 'TODAY': return setMode('brief');
      case 'HOME': return go('index.html');
      case 'CALENDAR': return go('calendar.html');
      case 'INSIDERS': return go('insiders.html');
      case 'CLASSIC': case 'PORTFOLIO': return go('portfolio.html');
      case 'MARKET': return go('market.html');
      case 'ABOUT': return go('about.html');
      case 'CLAUDE': return PW.ask();
      default: break;
    }
    if (PANELS[cmd]) {
      setMode('term');
      if (!open.some((x) => x.c === cmd)) return addPanel(cmd);
      return vt(() => { maxed = maxed === cmd ? null : cmd; renderTerm(); });
    }
    if (!args.length && SIGWORDS[cmd] && !S.by[cmd]) return DK.openSignal(SIGWORDS[cmd]);
    const t = cmd.replace('.', '-');
    if (S.by[t]) return DK.openSecurity(t);
    if (SIGWORDS[cmd]) return DK.openSignal(SIGWORDS[cmd]);
    message(`Unknown: ${q}. Type HELP for the list.`);
  }
  function showSug() {
    const raw = cmdInput.value.trim().toUpperCase();
    if (!raw) { hideSug(); return; }
    const parts = raw.split(/\s+/);
    let items = [];
    if (parts.length === 2 && S.by[parts[0].replace('.', '-')] && !/^VS$/.test(parts[1])) {
      const t = parts[0].replace('.', '-'), r = S.by[t];
      items = [['DES', 'Overview'], ['EARN', 'Earnings'], ['INS', 'Insider trades'], ['ANR', 'Analysts'], ['DVD', 'Dividends'], [r.type === 'etf' ? 'HOLD' : 'PEERS', r.type === 'etf' ? 'Holdings' : 'Peers'], ['NEWS', 'Headlines']]
        .filter(([k]) => k.startsWith(parts[1])).map(([k, d]) => ({ k: `${t} ${k}`, d: `${short(r.n)} · ${d}`, run: `${t} ${k}` }));
    } else if (parts.length === 1) {
      const q = parts[0];
      const cmds = SUGGEST.filter(([c]) => c.startsWith(q)).slice(0, 5).map(([c, d]) => ({ k: c, d, run: c }));
      const ticks = S.rows.filter((r) => r.t.startsWith(q)).sort((a, b) => (a.t === q ? -1 : b.t === q ? 1 : (b.mcap || 0) - (a.mcap || 0))).slice(0, 6)
        .map((r) => ({ k: r.t, d: `${short(r.n)} · ${fmt.signedPct(r.chg)}`, run: CMDWORDS.has(r.t) || SIGWORDS[r.t] ? `${r.t} DES` : r.t }));
      items = cmds.concat(ticks);
    }
    sugItems = items.slice(0, 9);
    sugAt = sugItems.length ? 0 : -1;
    sug.replaceChildren(...sugItems.map((x, i) => el('div', { class: i === sugAt ? 'on' : null, onmousedown: (e) => { e.preventDefault(); run(x.run); } }, el('b', { text: x.k }), el('span', { text: x.d }))));
    sug.style.display = sugItems.length ? 'block' : 'none';
  }
  function hideSug() { sug.style.display = 'none'; sugItems = []; sugAt = -1; }
  cmdInput.addEventListener('input', showSug);
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const typed = cmdInput.value.trim().toUpperCase(), pick = sugAt >= 0 && sugItems[sugAt];
      run(pick && !complete(typed) ? pick.run : cmdInput.value);
    } else if (e.key === 'ArrowDown' && sugItems.length) { e.preventDefault(); sugAt = (sugAt + 1) % sugItems.length; [...sug.children].forEach((c, i) => c.classList.toggle('on', i === sugAt)); }
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (sugItems.length) { sugAt = (sugAt - 1 + sugItems.length) % sugItems.length; [...sug.children].forEach((c, i) => c.classList.toggle('on', i === sugAt)); }
      else if (hi > 0) { hi--; cmdInput.value = cmdHist[hi] || ''; }
    } else if (e.key === 'Escape') { hideSug(); cmdInput.blur(); }
  });
  cmdInput.addEventListener('blur', () => setTimeout(hideSug, 150));
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === 'Escape') { DK.close(); if (addMenu) { addMenu.remove(); addMenu = null; } return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); setMode('term', true); cmdInput.focus(); }  // instant, so no keystroke is lost
    else if (e.key === 'b' || e.key === 'B') setMode('brief');
    else if (e.key === 't' || e.key === 'T') setMode('term');
    else if (mode === 'brief' && !DK.isOpen() && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      if (playing) stopPlay();
      goChapter(activeIndex() + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });

  // ---------- modes ----------
  let mode = null;
  function setMode(m, instant) {  // resolves once the new mode is on the page; instant skips the fade
    if (m === mode) return Promise.resolve();
    const apply = () => {
      mode = m;
      story.classList.toggle('off', m !== 'brief');
      term.classList.toggle('off', m !== 'term');
      cmdBar.classList.toggle('off', m !== 'term');
      document.body.classList.toggle('term-on', m === 'term');
      modeBtns.brief.classList.toggle('on', m === 'brief');
      modeBtns.term.classList.toggle('on', m === 'term');
      modeBtns.brief.setAttribute('aria-pressed', String(m === 'brief'));
      modeBtns.term.setAttribute('aria-pressed', String(m === 'term'));
      const b2 = modeBtns[m];
      pillBg.style.left = b2.offsetLeft + 'px';
      pillBg.style.width = b2.offsetWidth + 'px';
      if (m === 'term' && !term.children.length) { term.classList.add('intro'); renderTerm(); setTimeout(() => term.classList.remove('intro'), 1400); }
      if (m === 'term' && playing) stopPlay();
      if (m === 'brief') DK.close();
      window.history.replaceState(null, '', m === 'term' ? 'desk.html' : 'brief.html');
      localStorage.setItem('pw.desk.mode', m);
    };
    if (mode && !instant && document.startViewTransition && !reduce) return document.startViewTransition(apply).updateCallbackDone;
    apply();
    return Promise.resolve();
  }
  const start = location.hash === '#term' || location.hash === '#brief' ? location.hash.slice(1) : document.body.dataset.page || 'brief';
  setMode(start === 'term' ? 'term' : 'brief');
  addEventListener('hashchange', () => setMode(location.hash === '#term' ? 'term' : 'brief'));
  requestAnimationFrame(() => { const b2 = modeBtns[mode]; pillBg.style.left = b2.offsetLeft + 'px'; pillBg.style.width = b2.offsetWidth + 'px'; });

  PW.claude.page = () => `I am on the Desk (${mode === 'term' ? 'terminal' : 'story'} view, ${PER[per].word}) for the ${S.asof} close. ` +
    `S&P 500 ${fmt.signedPct(PD.idxChg)} ${PER[per].word}; ${PD.up} of ${PD.mem.length} members rose. Best sector: ${PD.secs[0] ? PD.secs[0].k + ' ' + fmt.signedPct(PD.secs[0].avg, 2) : 'n/a'}; ` +
    `weakest: ${PD.secs.length ? PD.secs[PD.secs.length - 1].k + ' ' + fmt.signedPct(PD.secs[PD.secs.length - 1].avg, 2) : 'n/a'}. ` + (link.sec ? `Panels are linked to ${link.sec}. ` : '') +
    (fg ? `Fear & Greed ${Math.round(fg.score)} (${fg.rating}). ` : '') + 'Readings: ' + DK.insights().join(' ');

  // ---------- a welcome on the first visit, a catch-up when there is a new close since the last one ----------
  const SEEN = 'pw.desk.seen';
  const seen = (() => { try { return JSON.parse(localStorage.getItem(SEEN)); } catch (e) { return null; } })();
  function noteCard(kicker, title, lines, actions) {
    const card = el('aside', { class: 'dk-note', role: 'dialog', 'aria-label': title },
      el('button', { type: 'button', class: 'x', title: 'Close', 'aria-label': 'Close', onclick: () => card.remove() }, '✕'),
      el('div', { class: 'k', text: kicker }), el('h2', { class: 'note-h', text: title }), lines.map((x) => el('p', null, x)), actions ? el('div', { class: 'ch-actions' }, actions) : null);
    return card;
  }
  function welcomeCard() {
    return noteCard('WELCOME', 'A personal market terminal.', [
      ['Built by ', el('a', { href: PW.AUTHOR.linkedin || PW.AUTHOR.github, target: '_blank', rel: 'noopener noreferrer', text: PW.AUTHOR.name }),
        `. Every weekday after the close (and about every hour while the market is open), a Python pipeline on GitHub Actions gathers prices, fundamentals, calendars, insider trades and headlines for ${fmt.int(S.rows.length)} US stocks and ETFs from free sources.`],
      'This page tells the day as a story; the terminal lets you dig into anything. Holdings you add stay in your browser.'],
    [el('button', { type: 'button', class: 'ch-cta', onclick: (e) => { e.currentTarget.closest('.dk-note').remove(); startPlay(); }, text: '▶ PLAY THE STORY' }),
      el('button', { type: 'button', class: 'ch-cta ghost', onclick: (e) => { e.currentTarget.closest('.dk-note').remove(); setMode('term'); }, text: 'OPEN THE TERMINAL' }),
      v ? null : el('a', { class: 'ch-cta ghost', href: 'portfolio.html#sample-desk', text: 'TRY A SAMPLE PORTFOLIO' }),
      el('a', { class: 'ch-cta ghost', href: 'about.html', text: 'HOW IT’S BUILT' })]);
  }
  function catchUpCard(prev) {
    const lines = [], spx = g['^GSPC'];
    if (isNum(prev.spx) && spx) lines.push(['S&P 500 ', span(pos(spx.price - prev.spx), fmt.signedPct((spx.price / prev.spx - 1) * 100)), ` (${fmt.num(prev.spx, 0)} → ${fmt.num(spx.price, 0)}).`]);
    if (v) {
      const moves = v.rows.filter((r) => prev.px && isNum(prev.px[r.s]) && isNum(r.price)).map((r) => ({ s: r.s, d: r.sh * (r.price - prev.px[r.s]), pct: (r.price / prev.px[r.s] - 1) * 100 }));
      if (moves.length) {
        const d = moves.reduce((a, m) => a + m.d, 0), top = moves.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
        lines.push([`${isSample ? 'The sample' : 'Your holdings'}: `, span(pos(d), money$(d)), `; ${top.s} moved most (${fmt.signedPct(top.pct, 1)}).`]);
      }
      const ext = v.rows.filter((r) => r.row && (r.row.nh === 1 || r.row.nl === 1)).map((r) => `${r.s} is at a 52-week ${r.row.nh === 1 ? 'high' : 'low'}`);
      if (ext.length) lines.push(ext.join('; ') + '.');
      const rep = cal ? cal.results.filter(([sym, d]) => d > prev.asof && expo.has(sym)).sort((a, b) => (expo.get(b[0]) || 0) - (expo.get(a[0]) || 0)).slice(0, 3) : [];
      if (rep.length) lines.push('Reported: ' + rep.map((x) => `${x[0]} ${isNum(x[5]) ? (x[5] >= 0 ? 'beat' : 'missed') + ', ' : ''}${fmt.signedPct(x[6], 1)}`).join('; ') + '.');
    }
    if (fg && isNum(prev.fg)) lines.push(`Fear & Greed went from ${Math.round(prev.fg)} to ${Math.round(fg.score)} (${fg.rating}).`);
    const next = DK.upcoming()[0];
    if (next) lines.push(`Next: ${next.t}${next.k === 'div' ? ' dividend' : ''} on ${fmt.date(next.d)}.`);
    return noteCard('SINCE YOU WERE LAST HERE', `Since ${fmt.weekday(prev.asof)}, ${fmt.date(prev.asof)}`, lines);
  }
  const note = seen && seen.asof && seen.asof < S.asof ? catchUpCard(seen) : null;  // the home page does the welcoming
  if (note) setTimeout(() => document.body.append(note), 900);
  localStorage.setItem(SEEN, JSON.stringify({ asof: S.asof, spx: g['^GSPC'] ? g['^GSPC'].price : null, fg: fg ? fg.score : null,
    px: v ? Object.fromEntries(v.rows.filter((r) => isNum(r.price)).map((r) => [r.s, r.price])) : {} }));

  setTimeout(() => { boot.classList.add('done'); setTimeout(() => boot.remove(), 500); }, Math.max(0, 700 - (Date.now() - t0)));
})();
