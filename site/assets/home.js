/* Portfolio page: your holdings, what they are worth, what you really own, checks, and what is coming up. */
PW.boot('portfolio.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const S = await PW.screener();
  const [fg, cal, D] = await Promise.all([PW.optional('feargreed.json'), PW.optional('calendar.json'), PW.dates()]);
  const today = (cal && cal.today) || PW.todayISO();
  const p = PF.load();
  let calcText = '';  // the deposit calculator's latest result, for Ask Claude
  let calcWhatIf = '';  // the what-if sliders' latest result
  const pts0 = (x) => (Math.abs(x) < 0.05 ? 0 : x);  // weight changes that round to 0.0 points
  main.replaceChildren();

  const head = el('div', { class: 'page-head' },
    el('div', null, el('h1', { text: 'Portfolio' }),
      el('div', { class: 'sub', text: `${S.intraday ? `Prices from ${new Date(S.built).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} New York time` : `Prices as of the ${fmt.dateLong(S.asof)} close`}, refreshed about hourly from 7:30 a.m. to 7:30 p.m. Your holdings are stored only in this browser.` })),
    el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: () => editor(PF.load() || PF.blank()) }, 'Edit holdings'),
      el('button', { class: 'btn', onclick: () => importer() }, 'Import CSV'),
      el('button', { class: 'btn', onclick: () => PF.backup(), title: 'Download your holdings and settings as a file' }, 'Backup'),
      el('button', { class: 'btn', onclick: () => restorer(), title: 'Load a backup file' }, 'Restore')));
  if ((location.hash === '#sample' || location.hash === '#sample-desk') && (!p || !p.positions.length)) {  // from the Desk's welcome card
    const back = location.hash === '#sample-desk';
    history.replaceState(null, '', location.pathname);
    await loadSample(back ? 'index.html' : null);
    return;
  }
  if (!p || !p.positions.length) { await welcome(); return; }
  main.append(head);
  if (p.sample) main.append(el('div', { class: 'sample-bar' }, el('span', { class: 'pill blue', text: 'Sample' }),
    el('span', null, 'You are looking at a ', el('b', { text: 'made-up sample portfolio' }), '. Every number is live market data; the holdings are not real.'),
    el('span', { class: 'spacer' }),
    el('button', { class: 'btn small primary', onclick: () => importer() }, 'Import your own'),
    el('button', { class: 'btn small', onclick: () => editor(PF.blank()) }, 'Type yours in'),
    el('button', { class: 'btn small ghost', onclick: () => { if (p.sampleWatch) localStorage.removeItem('pw.watch'); PF.clear(); location.reload(); } }, 'Remove sample')));
  const st = await PF.prime(S);
  const v = st.v, lt = st.lt;
  const sp = S.by['^GSPC'] || null;
  setMarketText();

  if (v.missing.length) {
    main.append(el('div', { class: 'notice warn', style: { marginBottom: '12px' } },
      `No market data for ${v.missing.join(', ')}. Check the symbol in Edit holdings (use the exchange ticker, for example BRK-B).`));
  }

  // ---- the hub: the holdings picture, the live value, what moved you; then the sections as tabs ----
  const hub = HUB.build({ S, v, lt, cal, today, D });
  main.append(hub.node);
  const tabBar = HUB.tabs(main, [['overview', 'Overview'], ['holdings', 'Holdings'], ['performance', 'Performance'], ['allocation', 'Allocation'], ['plan', 'Plan'], ['income', 'Income'], ['risk', 'Risk']]);
  main.append(tabBar);
  const tab = (node, k) => { if (node) node.dataset.tab = k; return node; };

  // ---- tiles (kept for their numbers; the hub shows them) ----
  const tiles = el('div', { class: 'tiles' });
  const tile = (label, value, delta, foot) => el('div', { class: 'tile' }, el('div', { class: 'label', text: label }),
    el('div', { class: 'value', text: value }), delta ? el('div', { class: 'delta' }, delta) : null, foot ? el('div', { class: 'foot' }, foot) : null);
  tiles.append(
    tile('Total value', fmt.money(v.total), el('span', null, signed(v.day, fmt.signedMoney), ' ', signed(v.dayPct, fmt.signedPct), ' today')),
    tile('Gain or loss on what you paid', isNum(v.gain) ? fmt.signedMoney(v.gain) : '–', isNum(v.gainPct) ? signed(v.gainPct) : null,
      isNum(v.cost) ? `Cost ${fmt.money(v.cost)}` : 'Add costs in Edit holdings'),
    isNum(v.deposits) ? tile('Against money deposited', fmt.signedMoney(v.depGain), signed(v.depGainPct), `Deposited ${fmt.money(v.deposits)}`)
      : tile('Against money deposited', '–', null, el('a', { href: '#', onclick: (e) => { e.preventDefault(); editor(PF.load()); } }, 'Add your deposits')),
    tile('Cash', fmt.money(v.cash), null, `${fmt.pct((v.cash / (v.total || 1)) * 100, 1)} of the portfolio`));
  const since = /^\d{4}-\d{2}$/.test(p.since || '') ? p.since : null;
  const sinceLabel = since ? fmt.date(since + '-01', { month: 'short', year: 'numeric' }) : null;
  const perfTile = tile(since ? `Since you started (${sinceLabel})` : 'Your mix over 1 year', '…', null, 'Loading');
  tiles.append(perfTile);
  if (fg) tiles.append(el('a', { href: 'market.html', class: 'tile', style: { color: 'inherit', textDecoration: 'none' } },
    el('div', { class: 'label', text: 'Fear & Greed (CNN)' }), el('div', { class: 'value', text: fmt.num(fg.score, 0) }),
    el('div', { class: 'delta', style: { textTransform: 'capitalize' } }, fg.rating), el('div', { class: 'foot', text: `A week ago ${fmt.num(fg.previous['1_week'], 0)}` })));


  // ---- holdings table and allocation ----
  const holdCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Holdings' }),
    el('span', { class: 'row' }, el('span', { class: 'muted small', text: `${v.rows.length} positions` }),
      el('a', { class: 'btn small', href: 'compare.html?t=' + v.rows.map((r) => r.s).concat(['SPY']).join(','), text: 'Compare them' }))));
  const sparkCells = {};
  const cols = [
    { key: 's', label: 'Symbol', fmt: (r) => el('span', { class: 'tk-live' }, PW.tickerLink(r.s), PW.liveBtn(r.s, { row: r.row, name: r.name, label: '' })) },
    { key: 'name', label: 'Name', cls: 'name', fmt: (r) => el('span', { title: r.name, text: r.name }) },
    { key: 'sh', label: 'Shares', num: true, fmt: (r) => fmt.num(r.sh, r.sh % 1 ? 3 : 0) },
    { key: 'price', label: 'Price', num: true, fmt: (r) => fmt.price(r.price) },
    { key: 'chg', label: 'Today', num: true, fmt: (r) => signed(r.chg) },
    { key: 'value', label: 'Value', num: true, fmt: (r) => fmt.money(r.value) },
    { key: 'weight', label: 'Weight', num: true, fmt: (r) => fmt.pct(r.weight, 1) },
    { key: 'cost', label: 'Cost', num: true, fmt: (r) => fmt.money(r.cost) },
    { key: 'gain', label: 'Gain', num: true, fmt: (r) => signed(r.gain, fmt.signedMoney) },
    { key: 'gainPct', label: 'Gain %', num: true, fmt: (r) => signed(r.gainPct, fmt.signedPct, 1) },
    { key: 'h52', label: '52-week range', nosort: true, title: 'Where the price sits between its 52-week low and high',
      fmt: (r) => range52(r.row) },
    { key: 'rsi', label: 'RSI', num: true, sort: (r) => r.row && r.row.rsi, fmt: (r) => fmt.num(r.row && r.row.rsi, 0), title: '14-day Relative Strength Index: under 30 oversold, over 70 overbought' },
    { key: 's200', label: 'vs 200-day', num: true, sort: (r) => r.row && r.row.s200, fmt: (r) => signed(r.row && r.row.s200, fmt.signedPct, 1), title: 'Price against its 200-day average' },
    { key: 'earn', label: 'Earnings', sort: (r) => r.row && r.row.earn, fmt: (r) => (r.row && r.row.earn ? fmt.date(r.row.earn) : r.type === 'etf' ? 'ETF' : '–') },
    { key: 'spark', label: '6 months', nosort: true, fmt: (r) => (sparkCells[r.s] = el('span')) },
  ];
  holdCard.append(PW.table(cols, v.rows, { sort: 'value' }));
  if (v.cash) holdCard.append(el('div', { class: 'note', text: `Plus ${fmt.money(v.cash)} cash.` }));
  const allocCard = el('section', { class: 'card' }, el('h2', { text: 'Where your money is' }));
  allocCard.append(el('h3', { class: 'muted', style: { margin: '6px 0' }, text: 'By holding' }),
    PW.bars(v.rows.map((r) => ({ label: r.s, value: r.weight, href: 'stock.html?t=' + r.s })).concat(v.cash ? [{ label: 'Cash', value: (v.cash / v.total) * 100 }] : []),
      { fmt: (x) => fmt.pct(x, 1), color: PW.css('--series-1') }));
  if (lt) {
    allocCard.append(el('h3', { class: 'muted', style: { margin: '14px 0 6px' }, text: 'By sector, counting what the ETFs hold' }),
      PW.bars(lt.sectors.slice(0, 11).map((s) => ({ label: s.name, value: s.pct, title: isNum(s.sp500) ? `S&P 500: ${fmt.pct(s.sp500, 1)}` : null })),
        { fmt: (x) => fmt.pct(x, 1), color: PW.css('--series-1') }),
      el('div', { class: 'note', text: 'Hover a sector to see its weight in the S&P 500.' }));
  }
  main.append(tab(holdCard, 'holdings'));
  const watchCard = tab(el('section', { class: 'card section' }), 'holdings');
  main.append(watchCard);
  drawWatch();
  document.addEventListener('watchchange', drawWatch);
  main.append(tab(HUB.labCard({ S, v }), 'plan'), tab(depositCard(), 'plan'), tab(HUB.incomeCard({ v, cal, today }), 'income'));

  // ---- checks and look-through ----
  const flagsCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Things to look at' }),
    el('span', { class: 'muted small', text: 'Rule-based checks on your holdings. Facts to weigh, not instructions.' })));
  const flagsBox = el('div', { class: 'flags' }, el('div', { class: 'muted', text: 'Checking…' }));
  flagsCard.append(flagsBox);
  const ownCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'What you really own' })),
    el('p', { class: 'muted small', text: 'Your ETFs opened up into the companies inside them, added to the shares you hold directly.' }));
  if (lt) {
    ownCard.append(PW.table([
      { key: 's', label: 'Company', fmt: (c) => PW.tickerLink(c.s) },
      { key: 'value', label: 'Your $', num: true, fmt: (c) => fmt.money(c.value) },
      { key: 'pct', label: 'Share', num: true, fmt: (c) => fmt.pct(c.pct, 1) },
      { key: 'via', label: 'Through', nosort: true, fmt: (c) => el('span', { class: 'muted small', text: Object.keys(c.via).map((k) => (k === 'direct' ? 'direct' : k)).join(', ') }) },
    ], lt.companies.slice(0, 15), { sort: 'value' }));
    const n = lt.companies.length;
    ownCard.append(el('div', { class: 'note', text: `You own a slice of ${fmt.int(n)} companies.` +
      (lt.unlisted > 1 ? ` ${fmt.money(lt.unlisted)} sits in fund holdings outside each fund's top ten.` : '') }));
  }
  allocCard.classList.add('section');
  main.append(tab(flagsCard, 'overview'), tab(allocCard, 'allocation'));

  // ---- heatmap of holdings ----
  const mapCard = el('section', { class: 'card span-2' });
  const mapBox = el('div', { class: 'map', style: { height: '420px' } });
  let period = 'chg';
  const periods = [['chg', 'Today'], ['pw', '1 week'], ['pm', '1 month'], ['pytd', 'Year to date'], ['py', '1 year'], ['gain', 'Your gain']];
  mapCard.append(el('div', { class: 'card-head' }, el('h2', { text: 'Holdings map' }),
    PW.seg(periods, period, (x) => { period = x; drawMap(); })), mapBox,
    el('div', { class: 'note', text: 'Each box is sized by what the position is worth and colored by its change. Gray is flat.' }));
  const grid3 = tab(el('div', { class: 'grid cols-3 section' }), 'allocation');
  grid3.append(ownCard, mapCard);
  main.append(grid3);
  function drawMap() {
    const W = mapBox.clientWidth || 800, H = 420;
    if (!mapBox.isConnected) return;
    const items = v.rows.filter((r) => r.value > 0);
    const rects = PW.squarify(items.map((r) => r.value), 0, 0, W, H);
    const limit = { chg: 3, pw: 6, pm: 10, pytd: 25, py: 30, gain: 30 }[period];
    mapBox.replaceChildren(...items.map((r, i) => {
      const val = period === 'gain' ? r.gainPct : r.row ? r.row[period] : null;
      const b = rects[i];
      const big = b.w > 70 && b.h > 40;
      const t = el('a', { class: 'tile-m', href: 'stock.html?t=' + r.s, style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: PW.heat(val, limit) } },
        el('span', { class: 'tk', style: { fontSize: Math.min(28, Math.max(11, Math.sqrt(b.w * b.h) / 6)) + 'px' }, text: r.s }),
        big ? el('span', { class: 'pc', text: fmt.signedPct(val) }) : null,
        big && b.h > 70 ? el('span', { class: 'pc small', text: fmt.money(r.value, 0) }) : null);
      t.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.s} · ${r.name}` }),
        PW.tipRow('Change', fmt.signedPct(val)), PW.tipRow('Value', fmt.money(r.value)), PW.tipRow('Weight', fmt.pct(r.weight, 1))));
      t.addEventListener('pointerleave', PW.untip);
      return t;
    }));
  }
  PW.drawn(drawMap);

  // ---- performance with today's holdings ----
  const PERIODS = (since ? [['start', 'Since ' + sinceLabel]] : []).concat([['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['ytd', 'YTD'], ['1y', '1Y'], ['2y', '2Y']]);
  const PERIOD_OPTS = { start: { from: since + '-01' }, '1m': { days: 21 }, '3m': { days: 63 }, '6m': { days: 126 }, ytd: { from: today.slice(0, 4) + '-01-01' }, '1y': { days: 252 }, '2y': { days: 600 } };
  const PERIOD_WORDS = { start: `since you started investing (${sinceLabel})`, '1m': 'over the past month', '3m': 'over the past 3 months', '6m': 'over the past 6 months', ytd: 'this year', '1y': 'over the past year', '2y': 'over the past 2 years' };
  let perfPeriod = since ? 'start' : '1y';
  const perfTitle = el('h2');
  const perfCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, perfTitle,
    PW.seg(PERIODS, perfPeriod, (k) => { perfPeriod = k; drawPerf(); })),
  el('div', { class: 'muted small', style: { marginBottom: '8px' }, text: 'What today’s shares would have been worth each day, against the same money in the S&P 500 (SPY). ' +
    'Your account itself grew as you deposited, so its return differs: Fidelity’s time-weighted return accounts for when money went in.' }));
  const perfChart = el('div');
  const perfStats = el('div', { class: 'tiles', style: { marginTop: '12px' } });
  perfCard.append(perfChart, perfStats);
  if (!since) {
    const m = el('input', { type: 'month', max: today.slice(0, 7), 'aria-label': 'Month you started investing' });
    perfCard.append(el('div', { class: 'notice row', style: { marginTop: '12px' } }, el('span', { text: 'When did you start investing?' }), m,
      el('button', { class: 'btn small primary', type: 'button', onclick: () => { if (m.value) { PF.save({ ...PF.load(), since: m.value }); location.reload(); } } }, 'Use it'),
      el('span', { class: 'muted small', text: 'The chart and returns will start there.' })));
  }
  main.append(tab(perfCard, 'performance'));
  // what a wealth platform reports: returns from your transactions, rebalancing to targets, risk and stress tests
  main.append(tab(PRO_UI.perfCard({ today, cal }), 'performance'), tab(PRO_UI.rebalCard({ v, S }), 'plan'), tab(PRO_UI.riskCard({ v }), 'risk'));
  tabBar.after(tab(PRO_UI.alertsCard({ v, lt, S, cal, today }), 'overview'));
  let perfText = '';
  async function drawPerf() {
    const h = await PF.history(v, PERIOD_OPTS[perfPeriod]);
    const words = PERIOD_WORDS[perfPeriod];
    perfTitle.textContent = 'Your current holdings ' + words;
    PW.drawn(() => PW.lineChart(perfChart, {
      x: h.dates, height: 240, yFmt: (x) => fmt.money(x, 0), tipFmt: (x) => fmt.money(x),
      series: [{ name: 'Your holdings', values: h.values, color: PW.css('--series-1') }, { name: 'S&P 500 (SPY), same start', values: h.spy, color: PW.css('--ink-3'), width: 1.5 }],
    }));
    const stat = (label, a, b, f, hint) => el('div', { class: 'tile' }, el('div', { class: 'label', text: label }),
      el('div', { class: 'value', style: { fontSize: '20px' }, text: f(a) }), el('div', { class: 'foot', text: `S&P 500: ${b == null ? '1.00' : f(b)}${hint ? ' · ' + hint : ''}` }));
    perfStats.replaceChildren(
      stat('Return', h.ret, h.spyRet, (x) => fmt.signedPct(x, 1), `from the ${fmt.dateLong(h.dates[0])} close`),
      stat('Volatility (yearly)', h.vol, h.spyVol, (x) => fmt.pct(x, 1), 'how much it swings'),
      stat('Worst drop from a high', h.mdd, h.spyMdd, (x) => fmt.pct(x, 1)),
      stat('Beta to the S&P 500', h.beta, null, (x) => fmt.num(x, 2), '1.2 means 20% bigger swings'));
    perfText = `My current holdings ${words}: ${fmt.signedPct(h.ret, 1)} vs S&P 500 ${fmt.signedPct(h.spyRet, 1)}; volatility ${fmt.pct(h.vol, 1)} vs ${fmt.pct(h.spyVol, 1)}; worst drop ${fmt.pct(h.mdd, 1)}; beta ${fmt.num(h.beta, 2)}.`;
    return h;
  }

  // ---- upcoming ----
  const upCard = tab(el('section', { class: 'card section' }), 'overview');
  upCard.append( el('div', { class: 'card-head' }, el('h2', { text: 'Coming up for your holdings' }),
    el('a', { href: 'calendar.html', text: 'Full calendar →' })));
  const upBox = el('div', null, el('div', { class: 'muted', text: 'Working out how your holdings moved on past event days…' }));
  upCard.append(upBox);
  main.append(upCard);

  // ---- async parts ----
  const first = await drawPerf();
  perfTile.querySelector('.value').textContent = fmt.signedPct(first.ret, 1);
  perfTile.querySelector('.value').className = 'value ' + PW.cls(first.ret);
  perfTile.querySelector('.foot').textContent = `S&P 500 ${fmt.signedPct(first.spyRet, 1)} · today's shares, held ${since ? 'since ' + sinceLabel : 'all year'}`;
  const hist = await PF.history(v, { days: 600 });
  hub.setPerf(first, since ? 'Since ' + sinceLabel : 'Your mix, 1 year');
  main.insertBefore(tab(insightsCard(first), 'overview'), grid3);
  grid3.after(tab(explorerCard(), 'allocation'), tab(whatIfCard(hist), 'risk'));
  v.rows.forEach((r) => {
    const c = hist.H[r.s] && hist.H[r.s].c;
    if (c && sparkCells[r.s]) sparkCells[r.s].replaceChildren(PW.spark(c.slice(-126)));
  });

  // upcoming events with typical moves
  const upcoming = [];
  if (cal) {
    const rows = v.rows.filter((r) => isNum(r.value));
    const types = cal.types;
    const nextByType = {};
    cal.econ.filter((e) => e.date >= today).forEach((e) => { if (!nextByType[e.type]) nextByType[e.type] = e.date; });
    for (const [type, date] of Object.entries(nextByType)) {
      const past = cal.econ.filter((e) => e.type === type && e.date < today).map((e) => e.date);
      const m = PF.eventMoves(rows, hist.H, D, past);
      const days = PW.daysBetween(today, date);
      if (days > 45) continue;
      upcoming.push({
        date, days, kind: 'econ', title: `${types[type].name}: ${fmt.date(date)} (${days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'})`,
        detail: m.n ? `On the last ${m.n} of these days your current holdings moved ${fmt.money(m.avgAbs)} on average, against ${fmt.money(m.normalAbs)} on an ordinary day.` : types[type].about,
        swing: m.avgAbs, ratio: m.ratio,
      });
    }
    // earnings: your stocks, then the biggest companies inside your ETFs
    const companies = (lt ? lt.companies : []).slice(0, 30);
    const reportBy = {};
    cal.earnings.forEach(([s, d, w]) => { if (d >= today && !reportBy[s]) reportBy[s] = [d, w]; });
    const watch = companies.filter((c) => reportBy[c.s] || (S.by[c.s] && S.by[c.s].earn && S.by[c.s].earn >= today));
    const H2 = await PW.hists(watch.map((c) => c.s));
    for (const c of watch) {
      const [date, when] = reportBy[c.s] || [S.by[c.s].earn, S.by[c.s].earnt];
      const days = PW.daysBetween(today, date);
      if (days > 45) continue;
      const moves = PF.earningsMoves(H2[c.s], D, today);
      const typ = PF.typicalMove(moves);
      const direct = c.via.direct ? ' (you own it directly)' : ' (inside ' + Object.keys(c.via).join(' and ') + ')';
      if (!c.via.direct && (!isNum(typ) || (c.value * typ) / 100 < 1)) continue;
      upcoming.push({
        date, days, kind: 'earn', title: `${c.s} earnings: ${fmt.date(date)}${when === 'amc' ? ' after the close' : when === 'bmo' ? ' before the open' : ''}`,
        detail: `${fmt.money(c.value)} of your money${direct}.` + (isNum(typ) ? ` It has moved ${fmt.pct(typ, 1)} on average after its last ${Math.min(8, moves.length)} reports, about ${fmt.money((c.value * typ) / 100)} for you.` : ''),
        swing: isNum(typ) ? (c.value * typ) / 100 : null,
      });
    }
    upcoming.sort((a, b) => a.date.localeCompare(b.date));
  }
  upBox.replaceChildren(upcoming.length ? el('div', null, upcoming.slice(0, 10).map((u) => el('div', { class: 'event' },
    dateBox(u.date), el('div', null, el('div', { class: 'title', text: u.title }), el('div', { class: 'muted small', text: u.detail })),
    el('div', { class: 'impact' }, isNum(u.swing) ? el('b', { text: '±' + fmt.money(u.swing, 0) }) : null, isNum(u.swing) ? el('div', { class: 'muted small', text: 'typical swing' }) : null))))
    : el('div', { class: 'empty', text: 'Nothing scheduled in the next six weeks.' }));

  // checks
  const fl = PF.flags({ v, lt, S, fg, upcoming, today });
  flagsBox.replaceChildren(...(fl.length ? fl.map((f) => el('div', { class: 'flag ' + f.level },
    el('div', { class: 'ic', text: f.level === 'alert' ? '!' : f.level === 'watch' ? '•' : 'i' }),
    el('div', null, el('div', { class: 'ft' }, f.href ? el('a', { href: f.href, text: f.title }) : f.title), el('div', { class: 'fd', text: f.detail }))))
    : [el('div', { class: 'muted', text: 'Nothing stands out today.' })]));

  PW.claude.page = () => hub.text() + ' I am on the Portfolio page. Checks it shows:\n' + fl.map((f) => `- ${f.title}: ${f.detail}`).join('\n') +
    (upcoming.length ? '\nComing up:\n' + upcoming.slice(0, 8).map((u) => `- ${u.title}. ${u.detail}`).join('\n') : '') +
    '\n' + perfText + (since ? ` I started investing in ${sinceLabel}.` : '') + (calcText ? '\n' + calcText : '') + (calcWhatIf ? '\n' + calcWhatIf : '');

  // ---------- deposit calculator ----------

  function depositCard() {
    const card = el('section', { class: 'card section' });
    const base = v.rows.filter((r) => isNum(r.value) && r.price > 0);
    const invested = base.reduce((a, r) => a + r.value, 0) || 1;
    const st = { amount: 500, mode: 'same', whole: false, targets: {}, amounts: {}, extra: [] };
    const modeBox = el('span');
    const drawMode = () => modeBox.replaceChildren(PW.seg([['same', 'Keep my current mix'], ['target', 'Move toward target weights'], ['custom', 'I pick the amounts']], st.mode, (m) => { st.mode = m; drawEdit(); recalc(); }));
    drawMode();
    base.forEach((r) => { st.targets[r.s] = +((r.value / invested) * 100).toFixed(1); st.amounts[r.s] = 0; });
    const amountIn = el('input', { type: 'number', min: '0', step: '50', value: String(st.amount), style: { width: '120px' }, 'aria-label': 'Deposit amount in dollars' });
    const wholeIn = el('input', { type: 'checkbox' });
    const editBox = el('div', { style: { marginTop: '10px' } });
    const summary = el('div', { class: 'tiles compact', style: { marginTop: '12px' } });
    const out = el('div', { style: { marginTop: '12px' } });
    const after = el('div', { class: 'grid cols-2', style: { marginTop: '12px' } });
    const actions = el('div', { class: 'row', style: { marginTop: '12px' } });
    card.append(el('div', { class: 'card-head' }, el('h2', { text: 'Deposit calculator' }),
      el('span', { class: 'muted small', text: 'Try a deposit before you make it: what to buy, and how your mix and risk change. Uses the latest closing prices.' })),
    el('div', { class: 'row', style: { gap: '14px' } }, el('label', { class: 'row', style: { gap: '6px' } }, el('b', { text: 'Deposit $' }), amountIn),
      modeBox,
      el('label', { class: 'check' }, wholeIn, 'Whole shares only')),
    editBox, summary, out, after, actions);
    amountIn.addEventListener('input', () => { st.amount = Math.max(0, parseFloat(amountIn.value) || 0); drawEdit(); recalc(); });
    wholeIn.addEventListener('change', () => { st.whole = wholeIn.checked; recalc(); });

    const rowsNow = () => base.map((r) => ({ s: r.s, name: r.name, price: r.price, value: r.value, sh: r.sh, cost: r.cost, row: r.row }))
      .concat(st.extra.map((s) => ({ s, name: S.by[s].n, price: S.by[s].price, value: 0, sh: 0, cost: 0, row: S.by[s] })));

    function drawEdit() {
      const addTicker = (sym) => {
        if (!S.by[sym] || !(S.by[sym].price > 0)) { PW.toast(`${sym} has no price in the data.`); return; }
        if (rowsNow().some((r) => r.s === sym)) return;
        st.extra.push(sym); st.amounts[sym] = 0; st.targets[sym] = 0;
        if (st.mode === 'same') {  // a new holding needs a share of its own: switch to targets and give it 10%
          const rows = rowsNow();
          const tot = rows.filter((r) => r.s !== sym).reduce((a, r) => a + (st.targets[r.s] || 0), 0) || 1;
          rows.forEach((r) => { if (r.s !== sym) st.targets[r.s] = +(((st.targets[r.s] || 0) / tot) * 90).toFixed(1); });
          st.targets[sym] = 10;
          st.mode = 'target';
          drawMode();
          PW.toast(`Switched to target weights with ${sym} at 10%. Change any target to see the effect.`);
        } else if (st.mode === 'target') st.targets[sym] = 5;
        else st.amounts[sym] = Math.round(st.amount * 0.2);
        drawEdit(); recalc();
      };
      const addRow = el('div', { class: 'row', style: { gap: '8px', marginTop: '10px' } }, el('b', { text: 'Add a stock or ETF:' }),
        PW.picker(S, addTicker, { exclude: () => rowsNow().map((r) => r.s) }));
      if (st.mode === 'same') {
        editBox.replaceChildren(el('div', { class: 'muted small', text: 'Splits the deposit in the proportions you hold now, so your weights stay where they are.' }), addRow);
        return;
      }
      const isT = st.mode === 'target';
      const sumNode = el('span');
      const updSum = () => {
        const tot = rowsNow().reduce((a, r) => a + ((isT ? st.targets : st.amounts)[r.s] || 0), 0);
        sumNode.textContent = isT
          ? `Targets add up to ${fmt.num(tot, 1)}%` + (Math.abs(tot - 100) > 0.05 ? ' (scaled to 100% for the math)' : '') + '. The deposit goes first to whatever is furthest below its target; nothing is sold.'
          : `${fmt.money(tot)} of ${fmt.money(st.amount)} assigned` + (tot > st.amount + 0.005 ? ' (more than the deposit, so each amount is scaled down)' : tot < st.amount - 0.005 ? `; the other ${fmt.money(st.amount - tot)} stays as cash` : '');
      };
      const inputs = rowsNow().map((r) => {
        const inp = el('input', { type: 'number', step: 'any', min: '0', value: String((isT ? st.targets : st.amounts)[r.s] ?? 0), style: { width: '86px' }, 'aria-label': (isT ? 'Target percent for ' : 'Dollars for ') + r.s });
        inp.addEventListener('input', () => { (isT ? st.targets : st.amounts)[r.s] = Math.max(0, parseFloat(inp.value) || 0); updSum(); recalc(); });
        const remove = st.extra.includes(r.s) ? el('button', { class: 'btn small ghost', type: 'button', title: 'Remove ' + r.s, 'aria-label': 'Remove ' + r.s, onclick: () => {
          st.extra = st.extra.filter((x) => x !== r.s); delete st.targets[r.s]; delete st.amounts[r.s]; drawEdit(); recalc();
        } }, '✕') : null;
        return el('span', { class: 'row calc-in', style: { gap: '6px' } }, el('b', { text: r.s }), isT ? null : '$', inp, isT ? '%' : null, remove);
      });
      editBox.replaceChildren(el('div', { class: 'row', style: { gap: '16px' } }, inputs), addRow, el('div', { class: 'note' }, sumNode));
      updSum();
    }

    function volOf(weights, Hm) {
      const n = D.length, start = Math.max(1, n - 252), rets = [];
      for (let i = start; i < n; i++) {
        let r = 0;
        for (const [s, w] of Object.entries(weights)) {
          const c = Hm[s] && Hm[s].c;
          if (c && isNum(c[i]) && isNum(c[i - 1])) r += w * (c[i] / c[i - 1] - 1);
        }
        rets.push(r);
      }
      const m = rets.reduce((a, b) => a + b, 0) / rets.length;
      return Math.sqrt((rets.reduce((a, b) => a + (b - m) ** 2, 0) / (rets.length - 1)) * 252) * 100;
    }

    let seq = 0;
    async function recalc() {
      const my = ++seq;
      const rows = rowsNow();
      const dep = st.amount;
      const inv = rows.reduce((a, r) => a + r.value, 0);
      const buy = {};
      if (st.mode === 'same') rows.forEach((r) => { buy[r.s] = inv ? (dep * r.value) / inv : dep / rows.length; });
      else if (st.mode === 'target') {
        const tsum = rows.reduce((a, r) => a + (st.targets[r.s] || 0), 0) || 1;
        const total = inv + dep, short = {};
        let ssum = 0;
        rows.forEach((r) => { short[r.s] = Math.max(0, ((st.targets[r.s] || 0) / tsum) * total - r.value); ssum += short[r.s]; });
        rows.forEach((r) => { buy[r.s] = ssum <= dep ? short[r.s] + (dep - ssum) * ((st.targets[r.s] || 0) / tsum) : (dep * short[r.s]) / ssum; });
      } else {
        const asum = rows.reduce((a, r) => a + (st.amounts[r.s] || 0), 0);
        const k = asum > dep && asum > 0 ? dep / asum : 1;
        rows.forEach((r) => { buy[r.s] = (st.amounts[r.s] || 0) * k; });
      }
      const res = rows.map((r) => {
        let b = buy[r.s] || 0;
        let shares = b / r.price;
        if (st.whole) { shares = Math.floor(shares + 1e-9); b = shares * r.price; }
        return { ...r, buy: b, shares, newSh: r.sh + shares, newValue: r.value + b, newCost: isNum(r.cost) ? r.cost + b : null };
      });
      const spent = res.reduce((a, r) => a + r.buy, 0), left = dep - spent;
      const newCash = v.cash + left, newTotal = v.total + dep;
      res.forEach((r) => { r.wNow = (r.value / v.total) * 100; r.wNew = (r.newValue / newTotal) * 100; });

      out.replaceChildren(PW.table([
        { key: 's', label: 'Holding', fmt: (r) => el('span', null, PW.tickerLink(r.s), r.value ? null : el('span', { class: 'pill blue', style: { marginLeft: '6px' }, text: 'new' })) },
        { key: 'price', label: 'Price', num: true, fmt: (r) => fmt.price(r.price) },
        { key: 'buy', label: 'Buy', num: true, fmt: (r) => el('b', { text: fmt.money(r.buy) }) },
        { key: 'shares', label: 'Shares to buy', num: true, fmt: (r) => fmt.num(r.shares, st.whole ? 0 : 3) },
        { key: 'newSh', label: 'Shares after', num: true, fmt: (r) => fmt.num(r.newSh, 3) },
        { key: 'newValue', label: 'Value after', num: true, fmt: (r) => fmt.money(r.newValue) },
        { key: 'wNow', label: 'Weight now', num: true, fmt: (r) => fmt.pct(r.wNow, 1) },
        { key: 'wNew', label: 'Weight after', num: true, fmt: (r) => el('b', { text: fmt.pct(r.wNew, 1) }) },
        { key: 'dw', label: 'Change', num: true, sort: (r) => r.wNew - r.wNow, fmt: (r) => signed(pts0(r.wNew - r.wNow), (x) => (x === 0 ? '0.0 pts' : (x > 0 ? '+' : '') + fmt.num(x, 1) + ' pts')) },
        { key: 'avg', label: 'Avg cost / share', num: true, sort: (r) => r.newCost / r.newSh, fmt: (r) => (isNum(r.newCost) && r.newSh ? (r.sh ? `${fmt.money(r.cost / r.sh)} → ` : '') + fmt.money(r.newCost / r.newSh) : '–') },
      ], res, { sort: 'buy' }));

      // risk and income, before and after
      const Hm = await PW.hists(rows.map((r) => r.s));
      if (my !== seq) return;
      const wNow = {}, wNew = {};
      res.forEach((r) => { wNow[r.s] = r.value / v.total; wNew[r.s] = r.newValue / newTotal; });
      const betaOf = (w) => res.reduce((a, r) => a + w[r.s] * (isNum(r.row && r.row.beta) ? r.row.beta : 1), 0);
      const incomeOf = (field) => res.reduce((a, r) => a + r[field] * ((r.row && (isNum(r.row.divy) ? r.row.divy : r.row.yld)) || 0) / 100, 0);
      const sumTile = (label, a, b, f) => el('div', { class: 'tile' }, el('div', { class: 'label', text: label }),
        el('div', { class: 'value', style: { fontSize: '18px' } }, f(b)), el('div', { class: 'foot', text: `now ${f(a)}` }));
      summary.replaceChildren(
        sumTile('Portfolio after', v.total, newTotal, (x) => fmt.money(x)),
        sumTile('Cash after', v.cash, newCash, (x) => fmt.money(x)),
        sumTile('Beta to the S&P 500', betaOf(wNow), betaOf(wNew), (x) => fmt.num(x, 2)),
        sumTile('Volatility (yearly)', volOf(wNow, Hm), volOf(wNew, Hm), (x) => fmt.pct(x, 1)),
        sumTile('Dividends per year', incomeOf('value'), incomeOf('newValue'), (x) => fmt.money(x)));

      // what you really own, before and after
      const port2 = { positions: res.filter((r) => r.newSh > 0).map((r) => ({ s: r.s, sh: r.newSh, cost: r.newCost })), cash: newCash, taxable: v.taxable };
      const v2 = PF.value(port2, S);
      const lt2 = await PF.lookThrough(v2, S);
      if (my !== seq || !lt) return;
      const nowC = new Map(lt.companies.map((c) => [c.s, c.pct]));
      const nowS = new Map(lt.sectors.map((c) => [c.name, c.pct]));
      const cmp = (title, list, nowMap, key) => el('section', null, el('h3', { style: { marginBottom: '6px' }, text: title }), PW.table([
        { key: 'k', label: key, fmt: (x) => (key === 'Company' ? PW.tickerLink(x.k) : x.k) },
        { key: 'a', label: 'Now', num: true, fmt: (x) => fmt.pct(x.a, 1) },
        { key: 'b', label: 'After', num: true, fmt: (x) => el('b', { text: fmt.pct(x.b, 1) }) },
        { key: 'd', label: 'Change', num: true, fmt: (x) => signed(pts0(x.b - x.a), (y) => (y === 0 ? '0.0 pts' : (y > 0 ? '+' : '') + fmt.num(y, 1) + ' pts')) },
      ], list.slice(0, 6).map((x) => ({ k: x.s || x.name, a: nowMap.get(x.s || x.name) || 0, b: x.pct })), { sort: 'b' }));
      after.replaceChildren(cmp('Biggest companies you own, counting the ETFs', lt2.companies, nowC, 'Company'),
        cmp('Sectors, counting the ETFs', lt2.sectors, nowS, 'Sector'));

      actions.replaceChildren(el('button', { class: 'btn', type: 'button', disabled: spent <= 0, onclick: () => {
        if (!confirm('Add these buys and the deposit to your holdings? Do this after your trades go through, then fix shares and costs in Edit holdings if your prices were different.')) return;
        const port = PF.load();
        res.filter((r) => r.shares > 0).forEach((r) => {
          const pos = port.positions.find((x) => x.s === r.s);
          if (pos) { pos.sh = +(pos.sh + r.shares).toFixed(6); if (isNum(pos.cost)) pos.cost = +(pos.cost + r.buy).toFixed(2); }
          else port.positions.push({ s: r.s, sh: +r.shares.toFixed(6), cost: +r.buy.toFixed(2), acct: (port.positions[0] || {}).acct || '' });
        });
        port.cash = +((port.cash || 0) + left).toFixed(2);
        if (isNum(port.deposits)) port.deposits = +(port.deposits + dep).toFixed(2);
        PF.save(port);
        location.reload();
      } }, 'I made these buys: update my holdings'),
      el('span', { class: 'muted small', text: 'Fidelity lets you buy fractional shares of most stocks and ETFs ($1 minimum).' }));

      const topNow = lt.companies[0];
      calcText = `Deposit calculator: ${fmt.money(dep)} split as "${{ same: 'keep my current mix', target: 'move toward target weights', custom: 'I pick the amounts' }[st.mode]}" would buy ` +
        res.filter((r) => r.buy > 0).map((r) => `${r.s} ${fmt.money(r.buy)} (${fmt.num(r.shares, 3)} sh), weight ${fmt.pct(r.wNow, 1)} → ${fmt.pct(r.wNew, 1)}`).join('; ') +
        (topNow ? `; ${topNow.s} look-through ${fmt.pct(topNow.pct, 1)} → ${fmt.pct((lt2.companies.find((c) => c.s === topNow.s) || {}).pct, 1)}` : '') + '.';
    }
    drawEdit();
    recalc();
    return card;
  }

  // ---------- explorer: a zoomable sunburst of holdings, sectors and companies ----------
  function explorerCard() {
    const card = el('section', { class: 'card section' });
    if (!lt) return card;
    const idx = lt.idx || {};
    const PALETTE = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'];
    const secName = (k) => PF.SECTOR_KEYS[k] || k;
    const tree = { name: 'Your portfolio', value: 0, children: [] };
    v.rows.filter((r) => r.value > 0).forEach((r, i) => {
      const node = { name: r.s, t: r.s, value: r.value, color: PW.css(PALETTE[i % 8]), children: [] };
      const w = PF.SP500_FUNDS.includes(r.s) ? idx.sp500 : PF.NDX_FUNDS.includes(r.s) ? idx.ndx : null;
      if (r.type !== 'etf') node.children.push({ name: (r.row && r.row.sec) || 'Other', value: r.value, children: [{ name: r.s, t: r.s, value: r.value }] });
      else if (w && Object.keys(w).length) {
        const tot = Object.values(w).reduce((a, b) => a + b, 0);
        const bySec = new Map();
        Object.entries(w).forEach(([u, x]) => { const k = (S.by[u] && S.by[u].sec) || 'Other'; const g = bySec.get(k) || []; g.push([u, (r.value * x) / tot]); bySec.set(k, g); });
        bySec.forEach((list, k) => {
          list.sort((a, b) => b[1] - a[1]);
          const top = list.slice(0, 8).map(([u, val]) => ({ name: u, t: u, value: val }));
          const rest = list.slice(8).reduce((a, [, val]) => a + val, 0);
          if (rest > 0) top.push({ name: `${list.length - 8} more`, value: rest });
          node.children.push({ name: k, value: list.reduce((a, [, val]) => a + val, 0), children: top });
        });
      } else {
        node.children.push({ name: (r.row && r.row.ind) || 'Fund', value: r.value });
      }
      node.children.sort((a, b) => b.value - a.value);
      tree.children.push(node);
    });
    if (v.cash > 0) tree.children.push({ name: 'Cash', value: v.cash, color: PW.css('--ink-3') });
    tree.value = tree.children.reduce((a, c) => a + c.value, 0);
    const parentOf = new Map();
    const walk = (n, depth, color) => { n.depth = depth; n.color = n.color || color; (n.children || []).forEach((c) => { parentOf.set(c, n); walk(c, depth + 1, n.color); }); };
    walk(tree, 0, PW.css('--ink-3'));
    const host = el('div', { class: 'sunburst', style: { display: 'flex', justifyContent: 'center' } });
    const side = el('div');
    card.append(el('div', { class: 'card-head' }, el('h2', { text: 'Explore your money' }),
      el('span', { class: 'muted small', text: 'Inner ring: your holdings. Then the sectors inside them, then the companies. Click any slice to zoom in; click the center to zoom out.' })),
    el('div', { class: 'grid cols-2', style: { alignItems: 'center' } }, host, side));
    let root = tree;
    const total = v.total || 1;
    function draw() {
      const size = Math.min(520, Math.max(300, host.clientWidth || 480)), cx = size / 2, cy = size / 2;
      const rings = 3, r0 = size * 0.17, rw = (size / 2 - r0 - 4) / rings;
      const g = PW.svg('svg', { width: size, height: size, role: 'img', 'aria-label': 'Sunburst of your holdings, sectors and companies' });
      const arc = (a0, a1, ri, ro) => {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (a, r) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
        if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
        return `M${p(a0, ro)}A${ro} ${ro} 0 ${large} 1 ${p(a1, ro)}L${p(a1, ri)}A${ri} ${ri} 0 ${large} 0 ${p(a0, ri)}Z`;
      };
      const lay = (n, a0, a1, level) => {
        if (level > rings) return;
        const kids = n.children || [];
        const sum = kids.reduce((a, c) => a + c.value, 0) || 1;
        let a = a0;
        kids.forEach((c) => {
          const span = ((a1 - a0) * c.value) / sum;
          if (span > 0.003) {
            const path = PW.svg('path', { d: arc(a, a + span, r0 + (level - 1) * rw, r0 + level * rw), fill: c.color, opacity: String(1 - (level - 1) * 0.22) });
            const trail = [];
            for (let x = c; x && x !== tree; x = parentOf.get(x)) trail.unshift(x.name);
            path.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: trail.join(' › ') }),
              PW.tipRow('Your money', fmt.money(c.value)), PW.tipRow('Share of portfolio', fmt.pct((c.value / total) * 100, 1)),
              c.children ? el('div', { class: 'small muted', text: 'Click to zoom in' }) : c.t ? el('div', { class: 'small muted', text: 'Click to open ' + c.t }) : null));
            path.addEventListener('pointerleave', PW.untip);
            path.addEventListener('click', () => { PW.untip(); if (c.children && c.children.length) { root = c; draw(); } else if (c.t) location.href = 'stock.html?t=' + c.t; });
            g.append(path);
            if (span > 0.22 && level <= 2) {
              const mid = a + span / 2, rr = r0 + (level - 0.5) * rw;
              g.append(PW.svg('text', { x: cx + rr * Math.sin(mid), y: cy - rr * Math.cos(mid) + 4, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': 700, 'pointer-events': 'none', text: c.name.length > 14 ? c.name.slice(0, 13) + '…' : c.name }));
            }
            lay(c, a, a + span, level + 1);
          }
          a += span;
        });
      };
      lay(root, 0, Math.PI * 2, 1);
      const center = PW.svg('circle', { cx, cy, r: r0 - 2, fill: PW.css('--surface'), style: root === tree ? null : 'cursor:zoom-out' });
      center.addEventListener('click', () => { if (root !== tree) { root = parentOf.get(root) || tree; draw(); } });
      g.append(center,
        PW.svg('text', { class: 'center-t', x: cx, y: cy - 2, 'text-anchor': 'middle', 'font-size': 20, 'pointer-events': 'none', text: fmt.money(root.value, 0) }),
        PW.svg('text', { class: 'center-s', x: cx, y: cy + 16, 'text-anchor': 'middle', 'pointer-events': 'none', text: root === tree ? 'everything' : root.name + (root !== tree ? ' · back ↑' : '') }));
      host.replaceChildren(g);
      // the side panel: what this level is made of
      const kids = (root.children || []).slice().sort((a, b) => b.value - a.value);
      side.replaceChildren(el('h3', { style: { marginBottom: '8px' }, text: root === tree ? 'Your holdings' : `Inside ${root.name}` }),
        PW.bars(kids.slice(0, 14).map((c) => ({ label: c.name, value: (c.value / total) * 100, href: c.t ? 'stock.html?t=' + c.t : null, title: fmt.money(c.value) })),
          { fmt: (x) => fmt.pct(x, 1), color: root === tree ? PW.css('--series-1') : root.color }),
        el('p', { class: 'note', text: `Shares of your whole portfolio. ${root === tree ? '' : fmt.money(root.value) + ' in ' + root.name + ' (' + fmt.pct((root.value / total) * 100, 1) + ').'}` }));
    }
    PW.drawn(draw);
    return card;
  }

  // ---------- what if: shocks priced with each holding's measured sensitivities ----------
  function whatIfCard(hist) {
    const card = el('section', { class: 'card section' });
    const rows = v.rows.filter((r) => isNum(r.value) && r.value > 0);
    const extra = ['^TNX', 'CL=F', 'SPY'];
    const out = el('div'), bars = el('div');
    card.append(el('div', { class: 'card-head' }, el('h2', { text: 'What if…' }),
      el('span', { class: 'muted small', text: 'Move the sliders. Each holding responds by how it has actually moved with the market, rates and oil over the past year.' })));
    const body = el('div', { class: 'grid cols-2' }, el('div', null, out), bars);
    card.append(body);
    PW.hists(extra).then((HX) => {
      const H = { ...hist.H, ...HX };
      const n = D.length, start = Math.max(1, n - 252);
      const rets = (c) => { const o = []; for (let i = start; i < n; i++) o.push(c && isNum(c[i]) && isNum(c[i - 1]) ? c[i] / c[i - 1] - 1 : null); return o; };
      const diffs = (c) => { const o = []; for (let i = start; i < n; i++) o.push(c && isNum(c[i]) && isNum(c[i - 1]) ? c[i] - c[i - 1] : null); return o; };
      const slope = (yv, xv) => {
        const pairs = yv.map((y, i) => [xv[i], y]).filter(([x, y]) => isNum(x) && isNum(y));
        if (pairs.length < 60) return 0;
        const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length, my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
        let c = 0, vv = 0;
        pairs.forEach(([x, y]) => { c += (x - mx) * (y - my); vv += (x - mx) ** 2; });
        return vv ? c / vv : 0;
      };
      const mkt = rets(H.SPY && H.SPY.c), rate = diffs(H['^TNX'] && H['^TNX'].c), oil = rets(H['CL=F'] && H['CL=F'].c);
      const sens = rows.map((r) => {
        const rr = rets(H[r.s] && H[r.s].c);
        return { s: r.s, value: r.value, beta: slope(rr, mkt), rate: slope(rr, rate), oil: slope(rr, oil) };
      });
      const comps = (lt ? lt.companies : []).slice(0, 15);
      const st = { mkt: 0, rate: 0, oil: 0, co: comps[0] ? comps[0].s : '', coMove: 0 };
      const slider = (label, key, min, max, step, show) => {
        const val = el('b', { class: 'num', text: show(0) });
        const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: '0', 'aria-label': label });
        input.addEventListener('input', () => { st[key] = +input.value; val.textContent = show(st[key]); calc(); });
        return el('div', { class: 'slider-row' }, el('span', { text: label }), input, val);
      };
      const coSel = el('select', { 'aria-label': 'Company' }, comps.map((c) => el('option', { value: c.s, text: `${c.s} (${fmt.money(c.value, 0)} of yours)` })));
      coSel.addEventListener('change', () => { st.co = coSel.value; calc(); });
      const coVal = el('b', { class: 'num', text: '0%' });
      const coInput = el('input', { type: 'range', min: '-50', max: '50', step: '5', value: '0', 'aria-label': 'Company move' });
      coInput.addEventListener('input', () => { st.coMove = +coInput.value; coVal.textContent = fmt.signedPct(st.coMove, 0); calc(); });
      const totalBox = el('div');
      out.append(totalBox,
        slider('S&P 500 moves', 'mkt', -30, 30, 1, (x) => fmt.signedPct(x, 0)),
        slider('10-year yield changes', 'rate', -1.5, 1.5, 0.25, (x) => (x > 0 ? '+' : '') + fmt.num(x, 2) + ' pts'),
        slider('Oil moves', 'oil', -40, 40, 5, (x) => fmt.signedPct(x, 0)),
        comps.length ? el('div', { class: 'slider-row' }, el('span', null, 'One company: ', coSel), coInput, coVal) : null,
        el('p', { class: 'note', text: 'Sensitivities are regression slopes of each holding’s daily returns on the S&P 500 (beta), on daily changes in the 10-year yield, and on oil, over the past year. Effects are added together, so a combination is only a rough guide.' }));
      function calc() {
        const per = sens.map((x) => {
          let d = x.value * (x.beta * st.mkt / 100 + x.rate * st.rate + x.oil * st.oil / 100);
          return { s: x.s, d };
        });
        const co = comps.find((c) => c.s === st.co);
        if (co && st.coMove) per.push({ s: co.s + ' (look-through)', d: (co.value * st.coMove) / 100 });
        const dsum = per.reduce((a, x) => a + x.d, 0);
        totalBox.replaceChildren(el('div', { class: 'muted small', text: 'Estimated value after' }),
          el('div', { class: 'whatif-total', text: fmt.money(v.total + dsum) }),
          el('div', { class: PW.cls(dsum), style: { fontWeight: 650, marginBottom: '8px' }, text: `${fmt.signedMoney(dsum)} (${fmt.signedPct((dsum / v.total) * 100, 1)})` }));
        bars.replaceChildren(el('h3', { style: { marginBottom: '8px' }, text: 'Effect by holding' }),
          PW.bars(per.map((x) => ({ label: x.s, value: x.d })), { fmt: (x) => fmt.signedMoney(x, 0) }),
          el('h3', { style: { margin: '14px 0 8px' }, text: 'Measured sensitivities' }),
          PW.table([{ key: 's', label: 'Holding' }, { key: 'beta', label: 'Market beta', num: true, fmt: (x) => fmt.num(x.beta, 2) },
            { key: 'rate', label: '% per +1 pt yield', num: true, fmt: (x) => PW.signed(x.rate * 100, fmt.signedPct, 1) },
            { key: 'oil', label: 'Oil beta', num: true, fmt: (x) => fmt.num(x.oil, 2) }], sens, { sort: 's', asc: true }));
        calcWhatIf = `What-if: S&P ${fmt.signedPct(st.mkt, 0)}, 10y ${st.rate >= 0 ? '+' : ''}${st.rate} pts, oil ${fmt.signedPct(st.oil, 0)}${co && st.coMove ? `, ${co.s} ${fmt.signedPct(st.coMove, 0)}` : ''} → about ${fmt.signedMoney(dsum, 0)}.`;
      }
      calc();
    });
    return card;
  }

  // ---------- watchlist ----------
  function drawWatch() {
    const list = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    const sparks = {};
    watchCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'Watchlist' }),
      el('span', { class: 'row' }, el('span', { class: 'muted small', text: list.length ? `${list.length} symbols · star (☆) any stock on the site to add it` : '' }),
        list.length ? el('a', { class: 'btn small', href: 'compare.html?t=' + list.slice(0, 8).map((r) => r.t).join(','), text: 'Compare' }) : null,
        list.length ? el('a', { class: 'btn small', href: 'screener.html#w=1&v=performance', text: 'Open in screener' }) : null)),
    list.length ? PW.table([
      { key: 'star', label: '', nosort: true, fmt: (r) => PW.star(r.t) },
      { key: 't', label: 'Symbol', fmt: (r) => el('span', { class: 'tk-live' }, PW.tickerLink(r.t), PW.liveBtn(r.t, { row: r, name: r.n, label: '' })) },
      { key: 'n', label: 'Name', cls: 'name' },
      { key: 'price', label: 'Price', num: true, fmt: (r) => fmt.price(r.price) },
      { key: 'chg', label: 'Today', num: true, fmt: (r) => signed(r.chg) },
      { key: 'pw', label: '1W', num: true, fmt: (r) => signed(r.pw, fmt.signedPct, 1) },
      { key: 'pm', label: '1M', num: true, fmt: (r) => signed(r.pm, fmt.signedPct, 1) },
      { key: 'pytd', label: 'YTD', num: true, fmt: (r) => signed(r.pytd, fmt.signedPct, 1) },
      { key: 'pe', label: 'P/E', num: true, fmt: (r) => fmt.num(r.pe, 1) },
      { key: 'rsi', label: 'RSI', num: true, fmt: (r) => fmt.num(r.rsi, 0) },
      { key: 'h52', label: 'From high', num: true, fmt: (r) => signed(r.h52, fmt.signedPct, 0) },
      { key: 'upside', label: 'Target upside', num: true, fmt: (r) => signed(r.upside, fmt.signedPct, 0) },
      { key: 'earn', label: 'Earnings', fmt: (r) => (r.earn ? fmt.date(r.earn) : '–') },
      { key: 'spark', label: '6 months', nosort: true, fmt: (r) => (sparks[r.t] = el('span')) },
    ], list, { sort: 'chg' }) : el('div', { class: 'empty' }, 'Your watchlist is empty. Star (☆) any stock in the screener, on the map’s stock pages, or anywhere else to follow it here.'));
    PW.hists(list.map((r) => r.t)).then((H) => list.forEach((r) => { const c = H[r.t] && H[r.t].c; if (c && sparks[r.t]) sparks[r.t].replaceChildren(PW.spark(c.slice(-126))); }));
  }

  // ---------- findings ----------
  function insightsCard(h) {
    const card = el('section', { class: 'section' }, el('div', { class: 'card-head' }, el('h2', { text: 'What the numbers say' }),
      el('span', { class: 'muted small', text: `Worked out in your browser from your holdings and the price history ${since ? 'since you started (' + sinceLabel + ')' : 'over the past year'}` })));
    const words = since ? `since ${sinceLabel}` : 'over the past year';
    const contrib = v.rows.map((r) => {
      const c = h.H[r.s] && h.H[r.s].c;
      const start = c ? c.slice(h.D.length - h.dates.length).find(isNum) : null;
      return { label: r.s, value: c && start ? r.sh * (r.price - start) : null };
    }).filter((x) => isNum(x.value)).sort((a, b) => a.value - b.value);
    const total = contrib.reduce((a, x) => a + x.value, 0);
    const lead = total < 0 ? contrib[0] : contrib[contrib.length - 1];
    const items = [];
    if (lead) {
      const share = total ? (lead.value / total) * 100 : 0;
      items.push({
        title: total < 0 ? `${lead.label} explains ${fmt.pct(Math.min(share, 999), 0)} of your ${fmt.money(Math.abs(total), 0)} loss ${words}` : `${lead.label} drove ${fmt.pct(Math.min(share, 999), 0)} of your ${fmt.money(total, 0)} gain ${words}`,
        text: `Holding today's shares ${words}, the portfolio would have ${total < 0 ? 'lost' : 'made'} ${fmt.money(Math.abs(total))}. By holding: ` + contrib.map((x) => `${x.label} ${fmt.signedMoney(x.value, 0)}`).join(', ') + '.',
        how: 'For each holding, shares × (latest close − close on the start date). The bars add up to the total.',
        draw: (host) => PW.columns(host, contrib, { fmt: (x) => fmt.signedMoney(x, 0), name: 'Gain or loss', label: 'Contribution by holding' }),
      });
    }
    if (lt) {
      const top10 = lt.companies.slice(0, 10).reduce((a, c) => a + c.pct, 0);
      const spw = Object.values(lt.idx.sp500 || {}).sort((a, b) => b - a);
      const spTot = spw.reduce((a, b) => a + b, 0) || 1;
      const sp10 = (spw.slice(0, 10).reduce((a, b) => a + b, 0) / spTot) * 100;
      items.push({
        title: `Your 10 largest companies are ${fmt.pct(top10, 0)} of your money (S&P 500: ${fmt.pct(sp10, 0)})`,
        text: `Counting what is inside your ETFs, ${lt.companies.slice(0, 3).map((c) => `${c.s} (${fmt.pct(c.pct, 1)})`).join(', ')} lead. ` +
          (top10 > sp10 + 5 ? 'You are more concentrated than the index, so a few companies decide most of your results.' : 'That is close to the index itself.'),
        how: 'Each ETF is split into its holdings (S&P 500 and Nasdaq-100 weights for VOO, SPY, IVV, QQQ and QQQM; the top ten for other funds) and added to the shares you own directly.',
        draw: (host) => PW.columns(host, lt.companies.slice(0, 10).map((c) => ({ label: c.s, value: c.pct })), { fmt: (x) => fmt.num(x, 0) + '%', tipFmt: (x) => fmt.pct(x, 1), color: PW.css('--series-1'), name: 'Share of your money' }),
      });
    }
    {
      const vols = v.rows.map((r) => {
        const c = (h.H[r.s] && h.H[r.s].c) || [];
        const sl = c.slice(h.D.length - h.dates.length);
        const rets = [];
        for (let i = 1; i < sl.length; i++) if (isNum(sl[i]) && isNum(sl[i - 1])) rets.push(sl[i] / sl[i - 1] - 1);
        const m = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
        return { label: r.s, value: Math.sqrt(rets.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, rets.length - 1) * 252) * 100 };
      }).concat([{ label: 'S&P 500', value: h.spyVol }, { label: 'Yours', value: h.vol }]);
      items.push({
        title: `Your holdings swing ${fmt.num(h.vol / h.spyVol, 2)}× as much as the S&P 500`,
        text: `Volatility ${words}: your mix ${fmt.pct(h.vol, 1)} a year against ${fmt.pct(h.spyVol, 1)} for the S&P 500. Beta ${fmt.num(h.beta, 2)}: on a day the S&P 500 moves 1%, your holdings have moved about ${fmt.num(h.beta, 2)}%. The worst drop from a high was ${fmt.pct(h.mdd, 1)} (S&P 500 ${fmt.pct(h.spyMdd, 1)}).`,
        how: 'Standard deviation of daily returns × √252. Beta is the covariance of your daily returns with the S&P 500’s, divided by the S&P 500’s variance.',
        draw: (host) => PW.columns(host, vols, { fmt: (x) => fmt.num(x, 0) + '%', tipFmt: (x) => fmt.pct(x, 1), color: PW.css('--series-2'), name: 'Volatility (yearly)' }),
      });
    }
    {
      const days = [];
      for (let i = 1; i < h.values.length; i++) days.push({ label: fmt.date(h.dates[i]), d: h.dates[i], value: h.values[i] - h.values[i - 1] });
      const worst = days.reduce((a, x) => (x.value < a.value ? x : a), days[0] || { value: 0 });
      const best = days.reduce((a, x) => (x.value > a.value ? x : a), days[0] || { value: 0 });
      const ups = days.filter((x) => x.value > 0).length;
      if (days.length) {
        items.push({
          title: `Your worst day ${words} cost ${fmt.money(Math.abs(worst.value), 0)} (${fmt.date(worst.d)})`,
          text: `Best day: ${fmt.signedMoney(best.value, 0)} on ${fmt.dateLong(best.d)}. Your holdings rose on ${ups} of ${days.length} trading days (${fmt.pct((ups / days.length) * 100, 0)}). An average day moved ${fmt.money(days.reduce((a, x) => a + Math.abs(x.value), 0) / days.length, 0)}.`,
          how: 'The daily change in what today’s shares were worth, close to close.',
          draw: (host) => PW.columns(host, days, { fmt: (x) => fmt.signedMoney(x, 0), name: 'Change that day', height: 160 }),
        });
      }
    }
    card.append(PW.findings(items));
    return card;
  }

  // ---------- helpers ----------
  function setMarketText() {
    const g = (s) => S.by[s];
    const bits = [];
    if (sp) bits.push(`S&P 500 ${fmt.signedPct(sp.chg)} today`);
    const spy = g('SPY');
    if (spy) bits.push(`SPY ${fmt.signedPct(spy.chg)} today, ${fmt.signedPct(spy.pytd)} this year`);
    if (fg) bits.push(`CNN Fear & Greed ${fmt.num(fg.score, 0)} (${fg.rating})`);
    PF.setMarket('Market: ' + bits.join('; ') + '.');
  }
  function range52(row) {
    if (!row || !isNum(row.h52) || !isNum(row.l52)) return '–';
    const hi = row.price / (1 + row.h52 / 100), lo = row.price / (1 + row.l52 / 100);
    const pos = hi > lo ? ((row.price - lo) / (hi - lo)) * 100 : 50;
    return el('span', { class: 'range52', title: `52-week low ${fmt.price(lo)}, high ${fmt.price(hi)}` }, el('i', { style: { left: `calc(${Math.max(0, Math.min(100, pos))}% - 1px)` } }));
  }
  function dateBox(iso) {
    return el('div', { class: 'date' }, el('div', { class: 'm', text: fmt.date(iso, { month: 'short' }) }),
      el('div', { class: 'd', text: fmt.date(iso, { day: 'numeric' }) }), el('div', { class: 'w', text: fmt.weekday(iso) }));
  }

  // ---------- the S&P 500's last year behind the landing headline ----------
  function heroLine(hero, M) {
    const c = M && M.spy ? M.spy.c.slice(-252).filter(isNum) : [];
    if (c.length < 30) return;
    const W = 1000, H = 300, lo = Math.min(...c), hi = Math.max(...c);
    const y = (v) => H - 16 - ((v - lo) / (hi - lo || 1)) * (H - 50);
    const d = 'M' + c.map((v, i) => `${((i / (c.length - 1)) * W).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
    const svgEl = PW.svg('svg', { class: 'hero-line', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      PW.svg('defs', null,
        PW.svg('linearGradient', { id: 'heroGrad', x1: '0', x2: '1', y1: '0', y2: '0' }, PW.svg('stop', { offset: '0', 'stop-color': PW.css('--mood-1'), 'stop-opacity': '.35' }), PW.svg('stop', { offset: '1', 'stop-color': PW.css('--mood-2') })),
        PW.svg('linearGradient', { id: 'heroFill', x1: '0', x2: '0', y1: '0', y2: '1' }, PW.svg('stop', { offset: '0', 'stop-color': PW.css('--mood-1'), 'stop-opacity': '.22' }), PW.svg('stop', { offset: '1', 'stop-color': PW.css('--mood-1'), 'stop-opacity': '0' }))),
      PW.svg('path', { class: 'a', d: d + `L${W} ${H}L0 ${H}Z`, fill: 'url(#heroFill)' }),
      PW.svg('path', { class: 'l', d }));
    const last = c[c.length - 1];
    const dot = el('i', { class: 'hero-dot', style: { left: 'calc(100% - 5px)', top: `calc(${(y(last) / H) * 100}% - 5px)` } });
    const wrap = el('div', { class: 'hero-line-wrap', title: `S&P 500 (SPY), the last 12 months: ${fmt.signedPct((last / c[0] - 1) * 100, 1)}` }, svgEl, dot);
    hero.prepend(wrap);
  }

  // ---------- landing page (no holdings yet) ----------
  async function welcome() {
    const [M, ch] = await Promise.all([PW.optional('market.json'), PW.optional('changes.json')]);
    const g = M ? Object.fromEntries(M.gauges.map((x) => [x.s, x])) : {};
    const stat = (big, small) => el('div', null, el('b', { text: big }), el('span', { text: small }));
    const quote = (s, label) => (g[s] ? el('div', { class: 'q' }, el('span', { text: label || g[s].name }),
      el('b', { text: s === '^TNX' ? fmt.num(g[s].price, 2) + '%' : fmt.price(g[s].price) }),
      el('span', { class: g[s].chg >= 0 ? 'u' : 'd', text: fmt.signedPct(g[s].chg) })) : null);
    const snapshot = el('div', { class: 'glass' },
      el('h3', null, 'Market snapshot', el('span', { text: `${fmt.dateLong(S.asof)} close` })),
      quote('^GSPC'), quote('^IXIC', 'Nasdaq'), quote('^DJI'), quote('^RUT'), quote('^VIX', 'VIX (volatility)'), quote('^TNX', '10-year yield'), quote('BTC-USD'),
      fg ? el('div', { class: 'fgmini' }, el('div', null, el('div', { class: 'small', style: { color: 'var(--ink-3)' }, text: 'Fear & Greed' }), el('b', { text: fmt.num(fg.score, 0) })),
        el('div', { style: { flex: '1' } }, el('div', { class: 'fgbar' }, el('i', { style: { left: `calc(${Math.max(0, Math.min(100, fg.score))}% - 2px)` } })),
          el('div', { class: 'small', style: { color: 'var(--ink-2)', marginTop: '8px', textTransform: 'capitalize' }, text: fg.rating }))) : null);
    const hero = el('section', { class: 'hero' }, el('div', { class: 'hero-in' },
      el('div', null,
        el('div', { class: 'eyebrow', text: 'Personal market terminal' }),
        el('h1', null, 'Your portfolio, ', el('span', { text: 'in full market context.' })),
        el('p', { class: 'lead', text: 'A Finviz-style terminal built around one portfolio: a screener of every US stock and liquid ETF, market heatmaps, CNN’s Fear & Greed Index, earnings and economic calendars, insider trades and portfolio analytics. A Python pipeline rebuilds it automatically after every market close.' }),
        el('div', { class: 'hero-actions' },
          el('button', { class: 'btn lg primary', type: 'button', onclick: loadSample }, 'Try a sample portfolio'),
          el('button', { class: 'btn lg', type: 'button', onclick: () => importer() }, 'Import your holdings'),
          el('a', { class: 'btn lg', href: 'index.html' }, 'Open the Desk →')),
        el('div', { class: 'hero-stats' }, stat(fmt.int(S.rows.length), 'stocks and ETFs'), stat('15', 'free data sources'),
          stat('70+', 'fields per symbol'), stat('0', 'logins or API keys'))),
      snapshot));
    main.before(hero);
    heroLine(hero, M);

    // what is inside, each card with a live number
    const sp = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg));
    const up = sp.filter((r) => r.chg > 0).length;
    const highs = S.rows.filter((r) => r.nh === 1 && r.mcap >= 2e9).length, lows = S.rows.filter((r) => r.nl === 1 && r.mcap >= 2e9).length;
    const nextEcon = cal ? cal.econ.find((e) => e.date >= today) : null;
    const reports = cal ? cal.earnings.filter(([, d]) => d >= today && d <= PW.addDays(today, 7)).length : 0;
    const best = sp.slice().sort((a, b) => b.chg - a.chg)[0];
    const features = [
      ['portfolio', 'Portfolio analytics', 'Look-through exposure to every company inside your ETFs, risk against the S&P 500, rule-based checks, a deposit calculator and findings written in plain English.', '#', 'Try the sample', loadSample],
      ['today', 'Brief', `The day as a story: ${up} of ${sp.length} S&P 500 stocks rose${best ? `, led by ${best.t} (${fmt.signedPct(best.chg, 1)})` : ''}. Plus analyst changes, earnings and data status.`, 'brief.html', 'Read the Brief'],
      ['screener', 'Screener', `${fmt.int(S.rows.length)} symbols, 60+ filters, a range on any number, 16 one-click signals, a chart grid and your own columns.`, 'screener.html', 'Open the screener'],
      ['map', 'Market map', `Finviz-style heatmaps you can zoom into by sector, color against the S&P 500 and size by market cap or dollar volume.`, 'map.html', 'Open the map'],
      ['market', 'Market', `Fear & Greed at ${fg ? fmt.num(fg.score, 0) + ' (' + fg.rating + ')' : '–'}, sector rotation, breadth (${highs} new highs, ${lows} new lows), yields, the economy and an earnings-season scoreboard.`, 'market.html', 'Open Market'],
      ['calendar', 'Calendar', `${reports} earnings reports in the next week${nextEcon && cal ? `; next up: ${cal.types[nextEcon.type].name} on ${fmt.date(nextEcon.date)}` : ''}. Month grid, dividends and IPOs.`, 'calendar.html', 'Open the calendar'],
      ['insiders', 'Insider trades', 'Open-market buys and sales from SEC Form 4, cluster buys, net buying by sector and each company’s trades on its price chart.', 'insiders.html', 'Open Insiders'],
      ['compare', 'Compare', 'Up to eight stocks or ETFs: performance from a common start, risk, correlation and every key number side by side.', 'compare.html?t=SPY,QQQ,NVDA,AAPL', 'Compare four'],
      ['claude', 'Ask Claude', 'One click copies your portfolio and the page you are on, then opens Claude, so questions come with the numbers already attached.', 'about.html#claude', 'How it works'],
    ];
    main.append(el('div', { class: 'section-title' }, el('h2', { text: 'Everything in one place' }), el('span', { class: 'muted small', text: 'Live numbers from the latest close' })),
      el('div', { class: 'features' }, features.map(([ic, title, text, href, cta, onclick], i) => el('a', {
        class: 'feature', href, style: { animationDelay: i * 40 + 'ms' }, onclick: onclick ? (e) => { e.preventDefault(); onclick(); } : null,
      }, el('div', { class: 'fi' }, PW.icon(ic, 20)), el('h3', { text: title }), el('p', { text: text }), el('span', { class: 'go', text: cta + ' →' })))),
    el('div', { class: 'section-title' }, el('h2', { text: 'How it works' }), el('a', { href: 'about.html', text: 'Architecture and methodology →' })),
    el('div', { class: 'steps' },
      el('div', { class: 'step' }, el('h3', { text: 'Fetch' }), el('p', { text: 'After every close, GitHub Actions pulls quotes, two years of prices, fundamentals, calendars, insider trades, macro data and headlines from 15 free sources.' })),
      el('div', { class: 'step' }, el('h3', { text: 'Compute' }), el('p', { text: 'Python works out 70+ fields per symbol (performance, RSI, moving averages, volatility, beta), plus breadth, sector rotation and a daily history.' })),
      el('div', { class: 'step' }, el('h3', { text: 'Publish' }), el('p', { text: 'The site is rebuilt on GitHub Pages and a market report is posted as a GitHub issue. A backup run covers a dropped schedule.' })),
      el('div', { class: 'step' }, el('h3', { text: 'Analyze privately' }), el('p', { text: 'Your holdings never leave your browser: the portfolio math runs locally, works offline as an installed app, and is backed up to a file.' }))),
    el('div', { class: 'section-title' }, el('h2', { text: 'Start with your own holdings' })),
    el('section', { class: 'card' }, el('div', { class: 'grid cols-3' },
      el('div', null, el('h3', { text: '1. Export from your broker' }), el('p', { class: 'muted small', text: 'In Fidelity, open Positions and choose the download icon. Schwab, Vanguard and others have a similar CSV export.' })),
      el('div', null, el('h3', { text: '2. Import the CSV' }), el('p', { class: 'muted small', text: 'Choose Import CSV and pick the file. Account numbers in the file are ignored; nothing is uploaded.' })),
      el('div', null, el('h3', { text: '3. Or type them in' }), el('p', { class: 'muted small', text: 'Symbol, shares and what you paid. Add the month you started investing to see your returns since then.' }))),
    el('div', { class: 'row', style: { marginTop: '14px' } }, el('button', { class: 'btn primary', type: 'button', onclick: () => importer() }, 'Import CSV'),
      el('button', { class: 'btn', type: 'button', onclick: () => editor(PF.blank()) }, 'Type them in'),
      el('button', { class: 'btn ghost', type: 'button', onclick: loadSample }, 'Or try the sample portfolio'))));
    PW.claude.page = () => `I am on the Market Manager home page. S&P 500: ${up} of ${sp.length} stocks rose on ${S.asof}.` + (fg ? ` Fear & Greed ${fmt.num(fg.score, 0)} (${fg.rating}).` : '');
  }

  /* A made-up, diversified sample portfolio so visitors can see every feature. Bought a year ago. */
  async function loadSample(next) {
    const picks = [['VTI', 22], ['VXUS', 40], ['BND', 30], ['AAPL', 12], ['MSFT', 6], ['NVDA', 20], ['AMZN', 10], ['JPM', 8], ['COST', 2], ['SCHD', 50]]
      .filter(([t]) => S.by[t] && S.by[t].price > 0);
    const H = await PW.hists(picks.map(([t]) => t));
    const i0 = Math.max(0, D.length - 253);
    const cash = 350;
    const tx = PRO.sampleTx(picks, H, D, i0, cash);  // made-up quarterly buys, so the transaction returns have something to show
    const positions = picks.map(([t]) => {
      const buys = tx.filter((x) => x.type === 'buy' && x.s === t), sh = buys.reduce((a, x) => a + x.sh, 0);
      return { s: t, sh: +sh.toFixed(4), cost: +buys.reduce((a, x) => a + x.sh * x.px, 0).toFixed(2), acct: 'Sample' };
    }).filter((x) => x.sh > 0);
    const targets = { VTI: 25, VXUS: 12, BND: 10, AAPL: 10, MSFT: 8, NVDA: 8, AMZN: 8, JPM: 7, COST: 5, SCHD: 6, CASH: 1 };
    const since = D[i0] ? D[i0].slice(0, 7) : null;
    const sampleWatch = !PW.watch.list().length;
    if (sampleWatch) localStorage.setItem('pw.watch', JSON.stringify(['GOOGL', 'LLY', 'TSLA', 'AVGO']));
    PF.save({ positions, cash, deposits: +tx.filter((x) => x.type === 'deposit').reduce((a, x) => a + x.amt, 0).toFixed(2), taxable: true, since, sample: true, sampleWatch, tx, targets });
    if (typeof next === 'string' && next) location.href = next; else location.reload();
  }

  function dialog(title, body, actions) {
    // create the dialog first: the action buttons need it to close it
    const dlg = el('dialog');
    dlg.append(el('div', { class: 'dlg-head' }, el('h2', { text: title }), el('button', { class: 'btn ghost', type: 'button', onclick: () => dlg.close() }, 'Close')),
      el('div', { class: 'dlg-body' }, body), el('div', { class: 'dlg-foot' }, actions(dlg)));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }

  function editor(port) {
    port = JSON.parse(JSON.stringify(port || PF.blank()));
    const tbody = el('tbody');
    const addRow = (pos) => {
      const tr = el('tr', null,
        el('td', null, el('input', { type: 'text', class: 'upper', value: pos.s || '', placeholder: 'VOO', 'aria-label': 'Symbol' })),
        el('td', null, el('input', { type: 'number', step: 'any', value: pos.sh ?? '', placeholder: '0', 'aria-label': 'Shares' })),
        el('td', null, el('input', { type: 'number', step: 'any', value: pos.cost ?? '', placeholder: 'total paid', 'aria-label': 'Total cost' })),
        el('td', null, el('input', { type: 'text', value: pos.acct || '', placeholder: 'Individual', 'aria-label': 'Account' })),
        el('td', null, el('button', { class: 'btn small ghost', type: 'button', onclick: () => tr.remove(), 'aria-label': 'Remove' }, '✕')));
      tbody.append(tr);
    };
    port.positions.forEach(addRow);
    if (!port.positions.length) addRow({});
    const cash = el('input', { type: 'number', step: 'any', value: port.cash ?? 0 });
    const dep = el('input', { type: 'number', step: 'any', value: port.deposits ?? '', placeholder: 'optional' });
    const taxable = el('input', { type: 'checkbox', checked: port.taxable !== false });
    const sinceIn = el('input', { type: 'month', value: port.since || '', max: PW.todayISO().slice(0, 7) });
    const body = el('div', null,
      el('table', { class: 'data edit-table' }, el('thead', null, el('tr', null, ['Symbol', 'Shares', 'Total cost ($)', 'Account', ''].map((h) => el('th', { text: h })))), tbody),
      el('button', { class: 'btn small', type: 'button', style: { marginTop: '8px' }, onclick: () => addRow({}) }, '+ Add a row'),
      el('div', { class: 'grid cols-3', style: { marginTop: '14px' } },
        el('label', null, 'Cash ($) ', cash), el('label', null, 'Total deposited ($) ', dep), el('label', null, 'Started investing ', sinceIn)),
      el('p', { style: { marginTop: '10px' } }, el('label', { class: 'check' }, taxable, 'Taxable account (shows tax-loss notes)')),
      el('p', { class: 'muted small', text: 'Total cost is what you paid for all the shares together (Fidelity calls it Cost Basis Total).' }));
    dialog('Edit holdings', body, (dlg) => [
      el('button', { class: 'btn', onclick: () => { if (confirm('Delete all holdings from this browser?')) { PF.clear(); location.reload(); } } }, 'Delete all'),
      el('button', { class: 'btn primary', onclick: () => {
        const positions = [...tbody.querySelectorAll('tr')].map((tr) => {
          const [s, sh, cost, acct] = [...tr.querySelectorAll('input')].map((i) => i.value.trim());
          return { s: s.toUpperCase().replace('.', '-').replace('/', '-'), sh: parseFloat(sh), cost: cost === '' ? null : parseFloat(cost), acct };
        }).filter((x) => x.s && x.sh > 0);
        PF.save({ ...port, positions, cash: parseFloat(cash.value) || 0, deposits: dep.value === '' ? null : parseFloat(dep.value), taxable: taxable.checked, since: sinceIn.value || null });
        dlg.close();
        location.reload();
      } }, 'Save'),
    ]);
  }

  function importer() {
    const file = el('input', { type: 'file', accept: '.csv,text/csv' });
    const paste = el('textarea', { rows: 6, placeholder: 'Or paste the CSV text here' });
    const out = el('div', { class: 'note' });
    let parsed = null;
    const read = (text) => {
      try {
        parsed = PF.importCSV(text);
        out.replaceChildren(el('b', { text: `Found ${parsed.positions.length} positions` }), ` (${parsed.positions.map((x) => x.s).join(', ')}) and ${fmt.money(parsed.cash)} cash.`,
          parsed.skipped.length ? ` Skipped: ${parsed.skipped.join(', ')}.` : '');
      } catch (e) { parsed = null; out.textContent = e.message; }
    };
    file.addEventListener('change', () => { const f = file.files[0]; if (f) f.text().then(read); });
    paste.addEventListener('input', () => read(paste.value));
    const body = el('div', null, el('p', null, file), paste, out,
      el('p', { class: 'muted small', style: { marginTop: '8px' }, text: 'Account numbers and names in the file are not kept, except the account name for each row.' }));
    dialog('Import holdings from a CSV', body, (dlg) => [
      el('button', { class: 'btn primary', onclick: () => {
        if (!parsed || !parsed.positions.length) { out.textContent = 'Choose a file with at least one position first.'; return; }
        const prev = PF.load() || PF.blank();
        PF.save({ ...prev, positions: parsed.positions, cash: parsed.cash });
        dlg.close();
        location.reload();
      } }, 'Replace my holdings with these'),
    ]);
  }

  function restorer() {
    const file = el('input', { type: 'file', accept: '.json,application/json' });
    dialog('Restore from a backup', el('div', null, el('p', { class: 'muted', text: 'Pick a portfolio-watch-backup file. It replaces the holdings and settings in this browser.' }), file), (dlg) => [
      el('button', { class: 'btn primary', onclick: async () => {
        const f = file.files[0];
        if (!f) return;
        try { PF.restore(await f.text()); dlg.close(); location.reload(); } catch (e) { PW.toast('That file is not a Market Manager backup.'); }
      } }, 'Restore'),
    ]);
  }
});
