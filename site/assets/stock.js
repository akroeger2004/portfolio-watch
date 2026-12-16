/* Stock or ETF page (stock.html?t=NVDA): chart, snapshot, earnings, event sensitivity, insiders,
   holdings for ETFs, peers, and what it means for your portfolio. */
PW.boot('', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const t = (new URLSearchParams(location.search).get('t') || 'SPY').toUpperCase().replace('.', '-');
  const [S, D, cal, changes] = await Promise.all([PW.screener(), PW.dates(), PW.optional('calendar.json'), PW.optional('changes.json')]);
  const today = (cal && cal.today) || PW.todayISO();
  const r = S.by[t];
  const st = await PF.prime(S);
  const h = await PW.hist(t);
  document.title = `${t} · Portfolio Watch`;
  main.replaceChildren();
  const notes = [];

  if (!r) {
    main.append(el('div', { class: 'page-head' }, el('h1', { text: t })),
      el('div', { class: 'notice warn' }, `${t} is not in the screener data (it may be an OTC stock, a fund, or a typo). The TradingView chart below may still find it.`));
    main.append(el('section', { class: 'card section' }, tvChart(t)));
    return;
  }

  // ---------- header ----------
  const pills = [r.type === 'etf' ? 'ETF' : r.sec, r.ind, r.ctry, r.exch, (r.idx || '').includes('S') ? 'S&P 500' : null, (r.idx || '').includes('N') ? 'Nasdaq-100' : null].filter(Boolean);
  main.append(el('div', { class: 'page-head' },
    el('div', null,
      el('h1', null, t, ' ', el('span', { class: 'muted', style: { fontWeight: 500 }, text: r.n }), ' ', PW.star(t, { big: true })),
      el('div', { class: 'row', style: { marginTop: '6px' } }, pills.map((p) => el('span', { class: 'pill', text: p })),
        h && h.web ? el('a', { href: h.web, target: '_blank', rel: 'noopener noreferrer', class: 'small', text: 'Website ↗' }) : null,
        el('a', { class: 'small', href: 'compare.html?t=' + [t, t === 'SPY' ? 'QQQ' : 'SPY'].join(','), text: 'Compare ⇄' }),
        r.type === 'stock' ? el('a', { class: 'small', href: 'insiders.html?t=' + encodeURIComponent(t) + '#company', text: 'Insider timeline' }) : null,
        el('a', { class: 'small', href: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(t.replace('-', '.'))}&type=&dateb=&owner=include&count=40`, target: '_blank', rel: 'noopener noreferrer', text: 'SEC filings ↗' }))),
    el('div', { class: 'quote-head' },
      el('div', null, el('div', { class: 'px', text: '$' + fmt.price(r.price) }), el('div', { class: 'muted small', text: `Close on ${fmt.dateLong(S.asof)}` })),
      el('div', { class: 'chg ' + PW.cls(r.chg), text: `${fmt.signedPct(r.chg)} today` }))));

  // ---------- your stake ----------
  const pos = st && st.v ? st.v.rows.find((x) => x.s === t) : null;
  const exp = st && st.lt ? st.lt.companies.find((c) => c.s === t) : null;
  if (pos || exp) {
    const box = el('section', { class: 'card', style: { marginBottom: '14px', borderColor: PW.css('--accent') } }, el('h2', { text: 'In your portfolio' }));
    const tiles = el('div', { class: 'tiles' });
    if (pos) {
      tiles.append(tileS('Your shares', fmt.num(pos.sh, 4)), tileS('Value', fmt.money(pos.value), `${fmt.pct(pos.weight, 1)} of your portfolio`),
        tileS('Gain or loss', fmt.signedMoney(pos.gain), isNum(pos.gainPct) ? fmt.signedPct(pos.gainPct, 1) + ` on ${fmt.money(pos.cost)}` : ''),
        tileS('Today', fmt.signedMoney(pos.day), fmt.signedPct(pos.chg)));
    }
    if (exp && (!pos || Object.keys(exp.via).some((k) => k !== 'direct'))) {
      tiles.append(tileS('All your money in ' + t, fmt.money(exp.value), `${fmt.pct(exp.pct, 1)} of your portfolio, through ${Object.keys(exp.via).join(' and ')}`));
    }
    box.append(tiles);
    main.append(box);
    notes.push(pos ? `I own ${fmt.num(pos.sh, 4)} shares of ${t} worth ${fmt.money(pos.value)} (${fmt.pct(pos.weight, 1)} of my portfolio), cost ${fmt.money(pos.cost)}, gain ${fmt.signedMoney(pos.gain)}.` : '',
      exp ? `Counting my ETFs, I have ${fmt.money(exp.value)} in ${t} (${fmt.pct(exp.pct, 1)} of my portfolio).` : '');
  }

  // ---------- chart ----------
  main.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Chart' }),
    el('span', { class: 'muted small', text: 'Interactive chart by TradingView. Use its toolbar for indicators and drawing tools.' })), tvChart(t, r)));

  // ---------- snapshot ----------
  const snap = el('div', { class: 'snap' });
  const add = (label, value, cls) => snap.append(el('div', null, el('span', { text: label }), el('span', { class: cls || null, text: value })));
  const P = (v) => fmt.pct(v, 1), SP = (v) => fmt.signedPct(v, 1);
  const pairs = r.type === 'etf' ? [
    ['Assets', fmt.big(r.aum || r.mcap, true)], ['Expense ratio', isNum(r.er) ? fmt.num(r.er, 2) + '%' : '–'], ['Yield', P(r.yld ?? r.divy)], ['Category', r.ind],
    ['P/E (holdings)', fmt.num(r.pe)], ['Beta (1Y)', fmt.num(r.beta)], ['Volatility (1M)', P(r.vol1m)], ['RSI (14)', fmt.num(r.rsi, 1)],
  ] : [
    ['Market cap', fmt.big(r.mcap, true)], ['P/E', fmt.num(r.pe)], ['Forward P/E', fmt.num(r.fpe)], ['PEG', fmt.num(r.peg)], ['P/S', fmt.num(r.ps)], ['P/B', fmt.num(r.pb)],
    ['EV/EBITDA', fmt.num(r.evebitda)], ['EPS (ttm)', fmt.num(r.eps)], ['EPS next year', fmt.num(r.feps)], ['EPS growth (qtr)', SP(r.epsg)], ['Sales growth (qtr)', SP(r.revg)],
    ['Gross margin', P(r.gm)], ['Operating margin', P(r.om)], ['Net margin', P(r.npm)], ['ROE', P(r.roe)], ['ROA', P(r.roa)], ['Debt/Equity', fmt.num(r.de)],
    ['Current ratio', fmt.num(r.cr)], ['Dividend', P(r.divy)], ['Payout', P(r.payout)], ['Short float', P(r.shortf)], ['Insider own', P(r.insown)], ['Inst own', P(r.instown)],
    ['Analysts', fmt.int(r.recn)], ['Rating (1-5)', fmt.num(r.rec, 1)], ['Target', fmt.price(r.target)], ['Upside', SP(r.upside)],
    ['Beta (1Y)', fmt.num(r.beta)], ['Beta (5Y)', fmt.num(r.beta5)], ['Volatility (1M)', P(r.vol1m)], ['RSI (14)', fmt.num(r.rsi, 1)], ['Employees', fmt.int(r.emp)], ['IPO', r.ipo || '–'],
  ];
  pairs.forEach(([l, v]) => add(l, v));
  [['vs SMA20', r.s20], ['vs SMA50', r.s50], ['vs SMA200', r.s200], ['From 52W high', r.h52], ['From 52W low', r.l52], ['Perf 1W', r.pw], ['Perf 1M', r.pm],
    ['Perf 3M', r.pq], ['Perf 6M', r.ph], ['Perf YTD', r.pytd], ['Perf 1Y', r.py], ['Perf 2Y', r.p2y], ['Gap today', r.gap]].forEach(([l, v]) => add(l, SP(v), PW.cls(v)));
  add('Volume', fmt.big(r.vol)); add('Avg volume', fmt.big(r.avgvol)); add('Rel volume', fmt.num(r.relvol));
  add('Next earnings', r.earn ? fmt.dateLong(r.earn) + (r.earnt ? ` (${r.earnt === 'amc' ? 'after close' : 'before open'})` : '') : '–');
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Snapshot' }),
    el('span', { class: 'muted small', text: r.fd ? `Fundamentals updated ${fmt.dateLong(r.fd)}` : 'Fundamentals not fetched yet; they fill in over the first week' })), snap));
  notes.push(`${t} (${r.n}), ${r.type === 'etf' ? 'ETF' : r.sec + ' / ' + r.ind}. Snapshot: ` + pairs.map(([l, v]) => `${l} ${v}`).join(', ') +
    `. Performance: 1W ${SP(r.pw)}, 1M ${SP(r.pm)}, 3M ${SP(r.pq)}, YTD ${SP(r.pytd)}, 1Y ${SP(r.py)}. vs 50-day ${SP(r.s50)}, vs 200-day ${SP(r.s200)}, from 52-week high ${SP(r.h52)}.`);

  // ---------- letter grades against sector peers ----------
  if (r.type === 'stock' && r.sec) {
    const peers = S.rows.filter((x) => x.type === 'stock' && x.sec === r.sec && x.mcap >= 3e8);
    const pctile = (k, higher, ok) => {
      const val = r[k];
      const arr = peers.map((x) => x[k]).filter((x) => isNum(x) && (!ok || ok(x)));
      if (!isNum(val) || (ok && !ok(val)) || arr.length < 15) return null;
      const p = (arr.filter((x) => x < val).length / arr.length) * 100;
      return higher ? p : 100 - p;
    };
    const pos = (x) => x > 0;
    const G = [
      ['Valuation', 'Cheaper than sector peers scores higher', [['fpe', false, pos, 'Forward P/E'], ['ps', false, pos, 'Price/sales'], ['evebitda', false, pos, 'EV/EBITDA'], ['pb', false, pos, 'Price/book']]],
      ['Growth', 'Sales and earnings growth against peers', [['revg', true, null, 'Sales growth'], ['epsg', true, null, 'EPS growth']]],
      ['Profitability', 'Margins and returns against peers', [['npm', true, null, 'Net margin'], ['om', true, null, 'Operating margin'], ['roe', true, null, 'Return on equity'], ['gm', true, null, 'Gross margin']]],
      ['Momentum', 'Price trend against peers', [['pq', true, null, '3-month return'], ['ph', true, null, '6-month return'], ['py', true, null, '1-year return'], ['s200', true, null, 'vs 200-day']]],
      ['Safety', 'Steadier and less indebted scores higher', [['vol1m', false, null, 'Volatility'], ['beta', false, null, 'Beta'], ['dd', true, null, 'Drop from high'], ['de', false, null, 'Debt/equity']]],
    ];
    const letter = (sc) => (sc >= 90 ? 'A+' : sc >= 80 ? 'A' : sc >= 70 ? 'A-' : sc >= 62 ? 'B+' : sc >= 54 ? 'B' : sc >= 46 ? 'B-' : sc >= 38 ? 'C+' : sc >= 30 ? 'C' : sc >= 20 ? 'C-' : sc >= 10 ? 'D' : 'F');
    const colorOf = (l) => ({ A: '#059669', B: '#0d9488', C: '#d97706', D: '#dc2626', F: '#991b1b' }[l[0]]);
    const cards = G.map(([name, about, metrics]) => {
      const parts = metrics.map(([k, hi, ok, label]) => [label, pctile(k, hi, ok)]).filter(([, v2]) => isNum(v2));
      if (!parts.length) return el('div', { class: 'grade' }, el('div', { class: 'g', style: { background: PW.css('--ink-3') }, text: '–' }), el('div', { class: 'gl', text: name }), el('div', { class: 'gs', text: 'Not enough data' }));
      const sc = parts.reduce((a, [, v2]) => a + v2, 0) / parts.length;
      const l = letter(sc);
      const card = el('div', { class: 'grade', title: parts.map(([lab, v2]) => `${lab}: better than ${Math.round(v2)}% of peers`).join('\n') },
        el('div', { class: 'g', style: { background: colorOf(l) }, text: l }), el('div', { class: 'gl', text: name }), el('div', { class: 'gs', text: `${Math.round(sc)}/100 · ${about}` }));
      notes.push(`${name} grade ${l} (${Math.round(sc)}/100 vs ${peers.length} ${r.sec} peers).`);
      return card;
    });
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Scorecard' }),
      el('span', { class: 'muted small', text: `Grades against ${peers.length} ${r.sec} companies over $300M. Hover a grade for the details.` })),
    el('div', { class: 'grades' }, cards)));
  }

  // ---------- price history with averages and earnings ----------
  const grid = el('div', { class: 'grid cols-2 section' });
  const priceBox = el('div');
  grid.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Two years of closes' }),
    el('span', { class: 'muted small', text: 'With 50- and 200-day averages. Dots mark earnings reports.' })), priceBox));
  const moves = PF.earningsMoves(h, D, today);
  if (h && h.c) {
    const sma = (n) => h.c.map((_, i) => {
      if (i < n - 1) return null;
      let s = 0, k = 0;
      for (let j = i - n + 1; j <= i; j++) if (isNum(h.c[j])) { s += h.c[j]; k++; }
      return k === n ? s / n : null;
    });
    const ix = new Map(D.map((d, i) => [d, i]));
    const markers = moves.map((m) => { let i = ix.get(m.d); if (i == null) i = D.findIndex((x) => x > m.d); return { i, label: `Earnings ${fmt.date(m.d)}: moved ${fmt.signedPct(m.r, 1)}`, color: m.r >= 0 ? PW.css('--up') : PW.css('--down') }; });
    PW.drawn(() => PW.lineChart(priceBox, { x: D, height: 260, yFmt: (v) => '$' + fmt.num(v, v < 10 ? 2 : 0), tipFmt: (v) => '$' + fmt.price(v), markers,
      series: [{ name: t, values: h.c, color: PW.css('--series-1') }, { name: '50-day', values: sma(50), color: PW.css('--series-2'), width: 1.5 }, { name: '200-day', values: sma(200), color: PW.css('--ink-3'), width: 1.5 }] }));
  } else priceBox.append(el('div', { class: 'empty', text: 'No price history.' }));

  // ---------- event sensitivity ----------
  const evCard = el('section', { class: 'card' }, el('h2', { text: 'How it moves on big days' }));
  if (cal && h) {
    const H = { [t]: h };
    const rowsE = Object.entries(cal.types).map(([type, info]) => {
      const m = PF.eventMoves([{ s: t, value: 100 }], H, D, cal.econ.filter((e) => e.type === type && e.date < today).map((e) => e.date));
      const p = m.per[0];
      return { name: info.name, n: p.n, ev: p.evAbs, normal: p.normalAbs, ratio: p.ratio, up: m.n ? (m.up / m.n) * 100 : null };
    });
    const typ = PF.typicalMove(moves);
    if (moves.length) rowsE.unshift({ name: 'Its own earnings reports', n: Math.min(8, moves.length), ev: typ, normal: rowsE[0] && rowsE[0].normal, ratio: typ && rowsE[0] && rowsE[0].normal ? typ / rowsE[0].normal : null, up: (moves.slice(-8).filter((m) => m.r > 0).length / Math.min(8, moves.length)) * 100 });
    evCard.append(PW.table([
      { key: 'name', label: 'Day' }, { key: 'n', label: 'Times', num: true },
      { key: 'ev', label: 'Average move', num: true, fmt: (x) => '±' + fmt.pct(x.ev, 2) }, { key: 'ratio', label: 'vs normal day', num: true, fmt: (x) => (isNum(x.ratio) ? fmt.num(x.ratio, 1) + '×' : '–') },
      { key: 'up', label: 'Up days', num: true, fmt: (x) => fmt.pct(x.up, 0) },
    ], rowsE), el('div', { class: 'note', text: `A normal day's move is ±${fmt.pct(rowsE[rowsE.length - 1] && rowsE[rowsE.length - 1].normal, 2)}. Two years of data.` }));
    notes.push(`${t} on big days: ` + rowsE.map((x) => `${x.name} ±${fmt.pct(x.ev, 2)} (${fmt.num(x.ratio, 1)}× normal)`).join('; ') + '.');
  }
  grid.append(evCard);
  main.append(grid);

  // ---------- earnings history ----------
  if (r.type === 'stock') {
    const ecard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings reports' }),
      el('span', { class: 'muted small', text: r.earn ? `Next report ${fmt.dateLong(r.earn)}` : '' })));
    ecard.append(PW.table([
      { key: 'd', label: 'Date', fmt: (m) => fmt.dateLong(m.d) }, { key: 'time', label: 'When', fmt: (m) => (m.time === 'amc' ? 'After close' : m.time === 'bmo' ? 'Before open' : '–') },
      { key: 'est', label: 'EPS estimate', num: true, fmt: (m) => fmt.num(m.est) }, { key: 'eps', label: 'EPS actual', num: true, fmt: (m) => fmt.num(m.eps) },
      { key: 'surprise', label: 'Surprise', num: true, fmt: (m) => signed(m.surprise, fmt.signedPct, 1) }, { key: 'r', label: 'Stock move', num: true, fmt: (m) => signed(m.r, fmt.signedPct, 1) },
    ], moves.slice().reverse(), { empty: 'No earnings history in the data yet.' }));
    main.append(ecard);
    if (moves.length) notes.push(`Last earnings reactions: ${moves.slice(-6).map((m) => `${m.d} ${fmt.signedPct(m.r, 1)}${isNum(m.surprise) ? ' (EPS surprise ' + fmt.signedPct(m.surprise, 1) + ')' : ''}`).join('; ')}.`);
  }

  // ---------- ETF holdings ----------
  if (r.type === 'etf') {
    const idx = (st && st.lt && st.lt.idx) || (await PW.optional('indexes.json')) || {};
    const w = PF.SP500_FUNDS.includes(t) ? idx.sp500 : PF.NDX_FUNDS.includes(t) ? idx.ndx : null;
    let top = [];
    if (w) {
      const tot = Object.values(w).reduce((a, b) => a + b, 0);
      top = Object.entries(w).map(([s, x]) => [s, (x / tot) * 100]).sort((a, b) => b[1] - a[1]).slice(0, 15);
    } else if (h && h.x) top = h.x.holdings;
    const gridE = el('div', { class: 'grid cols-2 section' });
    gridE.append(el('section', { class: 'card' }, el('h2', { text: w ? 'Largest holdings' : 'Top holdings' }),
      top.length ? PW.bars(top.map(([s, x]) => ({ label: `${s} · ${S.by[s] ? S.by[s].n : ''}`, value: x, href: 'stock.html?t=' + s })), { fmt: (x) => fmt.pct(x, 2), color: PW.css('--series-1') })
        : el('div', { class: 'empty', text: 'Holdings not fetched yet.' })));
    if (h && h.x && h.x.sectors && Object.keys(h.x.sectors).length) {
      gridE.append(el('section', { class: 'card' }, el('h2', { text: 'Sectors' }), PW.bars(Object.entries(h.x.sectors).sort((a, b) => b[1] - a[1])
        .map(([k, x]) => ({ label: PF.SECTOR_KEYS[k] || k, value: x })), { fmt: (x) => fmt.pct(x, 1), color: PW.css('--series-1') })));
    }
    main.append(gridE);
    if (top.length) notes.push(`Top holdings: ${top.slice(0, 10).map(([s, x]) => `${s} ${fmt.pct(x, 1)}`).join(', ')}.`);
  }

  // ---------- insiders ----------
  if (h && h.i && h.i.length) {
    main.append(el('section', { class: 'card section' }, el('h2', { text: 'Insider trades (last 12 months)' }), PW.table([
      { key: 'd', label: 'Date', fmt: (x) => fmt.dateLong(x.d) }, { key: 'who', label: 'Insider' }, { key: 'rel', label: 'Role', cls: 'muted' },
      { key: 'kind', label: 'Trade', fmt: (x) => el('span', { class: 'pill ' + (x.kind === 'Buy' ? 'up' : x.kind === 'Sale' ? 'down' : ''), text: x.kind }) },
      { key: 'shares', label: 'Shares', num: true, fmt: (x) => fmt.int(x.shares) }, { key: 'price', label: 'Price', num: true, fmt: (x) => fmt.price(x.price) },
      { key: 'value', label: 'Value', num: true, fmt: (x) => fmt.big(x.value, true) },
    ], h.i, { sort: 'd' })));
    const buys = h.i.filter((x) => x.kind === 'Buy'), sales = h.i.filter((x) => x.kind === 'Sale');
    notes.push(`Insiders in the last 12 months: ${buys.length} buys (${fmt.big(buys.reduce((a, x) => a + (x.value || 0), 0), true)}), ${sales.length} sales (${fmt.big(sales.reduce((a, x) => a + (x.value || 0), 0), true)}).`);
  }

  // ---------- dividends and analyst changes ----------
  {
    const divs = ((h && h.d) || []).slice().reverse();
    const next = cal && (cal.dividends || []).find(([s, ex]) => s === t && ex >= today);
    const an = ((changes && changes.analysts) || []).filter((e) => e.s === t);
    const gridD = el('div', { class: 'grid cols-2 section' });
    if (divs.length || next || isNum(r.divy)) {
      const yearAgo = PW.addDays(today, -365);
      const ttm = divs.filter(([ex]) => ex > yearAgo && ex <= today).reduce((a, [, amt]) => a + (amt || 0), 0);
      gridD.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Dividends' }),
        el('span', { class: 'muted small', text: next ? `Next ex-dividend ${fmt.dateLong(next[1])}: $${fmt.num(next[2], 4)} a share, paid ${next[3] ? fmt.date(next[3]) : 'later'}` : 'No upcoming ex-date announced' })),
      el('div', { class: 'kpi-row', style: { marginBottom: '8px' } },
        el('div', null, el('div', { class: 'k', text: 'Yield' }), el('div', { class: 'v', text: fmt.pct(r.divy ?? r.yld, 2) })),
        el('div', null, el('div', { class: 'k', text: 'Last 12 months' }), el('div', { class: 'v', text: ttm ? '$' + fmt.num(ttm, 2) : '–' })),
        el('div', null, el('div', { class: 'k', text: 'Payout ratio' }), el('div', { class: 'v', text: fmt.pct(r.payout, 0) }))),
      divs.length ? PW.table([{ key: 0, label: 'Ex-date', fmt: (x) => fmt.dateLong(x[0]) }, { key: 1, label: 'Amount', num: true, fmt: (x) => '$' + fmt.num(x[1], 4) },
        { key: 2, label: 'Paid', fmt: (x) => (x[2] ? fmt.date(x[2]) : '–') }], divs.slice(0, 12)) : el('div', { class: 'muted small', text: 'No dividend history in the data.' })));
      notes.push(`Dividends: yield ${fmt.pct(r.divy ?? r.yld, 2)}, ${ttm ? '$' + fmt.num(ttm, 2) + ' a share in the last 12 months' : 'no history'}${next ? ', next ex-date ' + next[1] : ''}.`);
    }
    if (r.type === 'stock') {
      gridD.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Analysts' }),
        el('span', { class: 'muted small', text: `${fmt.int(r.recn)} analysts · average rating ${fmt.num(r.rec, 1)} (1 strong buy – 5 sell)` })),
      el('div', { class: 'kpi-row', style: { marginBottom: '8px' } },
        el('div', null, el('div', { class: 'k', text: 'Average target' }), el('div', { class: 'v', text: fmt.money(r.target) })),
        el('div', null, el('div', { class: 'k', text: 'Upside' }), el('div', { class: 'v' }, signed(r.upside, fmt.signedPct, 1))),
        el('div', null, el('div', { class: 'k', text: 'Forward EPS' }), el('div', { class: 'v', text: fmt.num(r.feps) }))),
      targetRange(),
      an.length ? PW.table([
        { key: 'd', label: 'Noticed', fmt: (e) => fmt.date(e.d) },
        { key: 'rec', label: 'Rating', fmt: (e) => (isNum(e.rec0) && isNum(e.rec1) ? `${fmt.num(e.rec0)} → ${fmt.num(e.rec1)}` : '–') },
        { key: 'tgt', label: 'Average target', fmt: (e) => (e.tgt0 && e.tgt1 ? `${fmt.money(e.tgt0)} → ${fmt.money(e.tgt1)}` : '–') },
      ], an, { sort: 'd' }) : el('div', { class: 'muted small', text: 'Changes in the average rating and target show here as they are noticed (each company is rechecked about weekly).' })));
    }
    if (gridD.children.length) main.append(gridD);
  }

  // ---------- peers ----------
  if (r.type === 'stock' && r.ind) {
    const peers = S.rows.filter((x) => x.type === 'stock' && x.ind === r.ind && x.mcap > 0).sort((a, b) => b.mcap - a.mcap).slice(0, 12);
    if (!peers.includes(r)) peers.push(r);
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: `Peers: ${r.ind}` }),
      el('a', { href: 'screener.html#f=' + encodeURIComponent('ind:' + r.ind) + '&v=valuation', text: 'All in the screener →' })),
    PW.table([
      { key: 't', label: 'Ticker', fmt: (x) => PW.tickerLink(x.t) }, { key: 'n', label: 'Company', cls: 'name' },
      { key: 'mcap', label: 'Market cap', num: true, fmt: (x) => fmt.big(x.mcap, true) }, { key: 'pe', label: 'P/E', num: true, fmt: (x) => fmt.num(x.pe, 1) },
      { key: 'fpe', label: 'Fwd P/E', num: true, fmt: (x) => fmt.num(x.fpe, 1) }, { key: 'npm', label: 'Net margin', num: true, fmt: (x) => fmt.pct(x.npm, 1) },
      { key: 'revg', label: 'Sales growth', num: true, fmt: (x) => signed(x.revg, fmt.signedPct, 1) }, { key: 'pytd', label: 'YTD', num: true, fmt: (x) => signed(x.pytd, fmt.signedPct, 1) },
      { key: 'py', label: '1Y', num: true, fmt: (x) => signed(x.py, fmt.signedPct, 1) },
    ], peers, { sort: 'mcap', rowClass: (x) => (x.t === t ? 'mine' : null) })));
    notes.push(`Peers (${r.ind}): ` + peers.slice(0, 8).map((x) => `${x.t} P/E ${fmt.num(x.pe, 1)}, 1Y ${fmt.signedPct(x.py, 1)}`).join('; ') + '.');
  }

  PW.claude.page = () => `I am looking at ${t}.\n` + notes.filter(Boolean).join('\n');

  function targetRange() {
    if (!(r.tlo > 0 && r.thi > 0 && r.target > 0 && r.price > 0)) return null;
    const lo = Math.min(r.tlo, r.price) * 0.96, hi = Math.max(r.thi, r.price) * 1.04;
    const at = (x) => `${((x - lo) / (hi - lo)) * 100}%`;
    const mk = (x, label, cls) => el('div', { class: 'mk ' + (cls || ''), style: { left: at(x) } }, el('i'), el('span', { text: label }));
    return el('div', { style: { margin: '18px 0 12px' } }, el('div', { class: 'muted small', text: 'Analyst price targets: lowest, average and highest, against today’s price' }),
      el('div', { class: 'trange' }, el('div', { class: 'track' }), mk(r.tlo, 'Low ' + fmt.money(r.tlo, 0)), mk(r.target, 'Avg ' + fmt.money(r.target, 0)), mk(r.thi, 'High ' + fmt.money(r.thi, 0)), mk(r.price, 'Now ' + fmt.money(r.price, 0), 'now')));
  }
  function tileS(label, value, foot) {
    return el('div', { class: 'tile' }, el('div', { class: 'label', text: label }), el('div', { class: 'value', style: { fontSize: '20px' }, text: value }), foot ? el('div', { class: 'foot', text: foot }) : null);
  }
  function tvChart(sym, row) {
    const ex = (row && row.exch) || '';
    const base = sym.replace('-', '.');
    const pre = /nasdaq/i.test(ex) ? 'NASDAQ' : /^nyse$/i.test(ex) ? 'NYSE' : /arca|american|amex/i.test(ex) ? 'AMEX' : /bats|cboe/i.test(ex) ? 'CBOE' : '';
    const box = el('div', { class: 'tv-box' });
    const wrap = el('div', { class: 'tradingview-widget-container' }, el('div', { class: 'tradingview-widget-container__widget' }));
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    s.async = true;
    s.textContent = JSON.stringify({
      autosize: true, symbol: pre ? pre + ':' + base : base, interval: 'D', timezone: 'America/New_York', theme: PW.isDark() ? 'dark' : 'light',
      style: '1', locale: 'en', allow_symbol_change: true, calendar: false, hide_volume: false, support_host: 'https://www.tradingview.com',
    });
    wrap.append(s);
    box.append(wrap);
    return box;
  }
});
