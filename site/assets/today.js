/* Today: what the latest run found. Run and source status, the market's day, your holdings and
   watchlist, the biggest moves, analyst changes, earnings just reported, new listings, what is next. */
PW.boot('today.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, M, fg, cal, ch, st] = await Promise.all([PW.screener(), PW.json('market.json'), PW.optional('feargreed.json'),
    PW.optional('calendar.json'), PW.optional('changes.json'), PW.optional('status.json')]);
  const today = (cal && cal.today) || PW.todayISO();
  const ps = await PF.prime(S);
  const v = ps && ps.v;
  const mine = new Set((v ? v.rows.map((r) => r.s) : []).concat(PW.watch.list()));
  const notes = [];
  const an = (ch && ch.analysts) || [];
  const ratingMove = (e) => (isNum(e.rec0) && isNum(e.rec1) ? e.rec0 - e.rec1 : 0);  // a lower number is more bullish
  main.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Today' }),
    el('div', { class: 'sub', text: `The ${fmt.dateLong(S.asof)} close` + (st ? ` · data updated ${new Date(st.built).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : '') }))));

  // ---------- the market's day ----------
  const g = Object.fromEntries(M.gauges.map((x) => [x.s, x]));
  main.append(briefing());
  const kpis = el('div', { class: 'kpi-row' }, ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX', '^TNX', 'DX-Y.NYB', 'CL=F', 'GC=F', 'BTC-USD'].filter((s) => g[s]).map((s) =>
    el('div', null, el('div', { class: 'k', text: g[s].name }), el('div', { class: 'v', text: s === '^TNX' ? fmt.num(g[s].price, 2) + '%' : fmt.price(g[s].price) }), signed(g[s].chg))));
  const spRows = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg));
  const up = spRows.filter((r) => r.chg > 0).length;
  const b = M.breadth.sp500, L = b.above50.length - 1;
  main.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'The market today' }),
    fg ? el('a', { href: 'market.html', class: 'pill ' + (fg.score < 45 ? 'down' : fg.score > 55 ? 'up' : ''), text: `Fear & Greed ${fmt.num(fg.score, 0)} · ${fg.rating} (yesterday ${fmt.num(fg.previous.close, 0)})` }) : null),
  kpis, el('p', { class: 'note' }, `S&P 500: ${up} stocks rose and ${spRows.length - up} fell. ${fmt.pct(b.above50[L], 0)} are above their 50-day average and ${fmt.pct(b.above200[L], 0)} above their 200-day; ${b.highs[L]} made new 52-week highs and ${b.lows[L]} new lows.`)));
  notes.push(`Market on ${S.asof}: ` + ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX'].filter((s) => g[s]).map((s) => `${g[s].name} ${fmt.signedPct(g[s].chg)}`).join(', ') +
    `. S&P 500 ${up} up / ${spRows.length - up} down.` + (fg ? ` Fear & Greed ${fmt.num(fg.score, 0)} (${fg.rating}).` : ''));

  // ---------- your holdings and watchlist ----------
  const myRows = [...mine].map((s) => S.by[s]).filter(Boolean);
  const held = v ? Object.fromEntries(v.rows.map((r) => [r.s, r])) : {};
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Your holdings and watchlist' }),
    el('span', { class: 'muted small', text: myRows.length ? `${myRows.length} symbols` : '' })),
  myRows.length ? PW.table([
    { key: 'star', label: '', nosort: true, fmt: (r) => PW.star(r.t) },
    { key: 't', label: 'Symbol', fmt: (r) => PW.tickerLink(r.t) },
    { key: 'n', label: 'Name', cls: 'name' },
    { key: 'own', label: 'You', sort: (r) => (held[r.t] ? held[r.t].value : 0), fmt: (r) => (held[r.t] ? el('span', { class: 'pill blue', text: 'own ' + fmt.money(held[r.t].value, 0) }) : el('span', { class: 'pill', text: 'watching' })) },
    { key: 'price', label: 'Price', num: true, fmt: (r) => fmt.price(r.price) },
    { key: 'chg', label: 'Today', num: true, fmt: (r) => signed(r.chg) },
    { key: 'day', label: 'Your $ today', num: true, sort: (r) => held[r.t] && held[r.t].day, fmt: (r) => (held[r.t] ? signed(held[r.t].day, fmt.signedMoney) : '–') },
    { key: 'relvol', label: 'Rel volume', num: true, fmt: (r) => fmt.num(r.relvol) },
    { key: 'pw', label: '1W', num: true, fmt: (r) => signed(r.pw, fmt.signedPct, 1) },
    { key: 'pm', label: '1M', num: true, fmt: (r) => signed(r.pm, fmt.signedPct, 1) },
    { key: 'rsi', label: 'RSI', num: true, fmt: (r) => fmt.num(r.rsi, 0) },
    { key: 'note', label: 'Worth knowing', nosort: true, fmt: (r) => el('span', { class: 'small muted', text: noteFor(r) }) },
  ], myRows, { sort: 'chg' }) : el('div', { class: 'empty' }, 'Add holdings on the Portfolio page, or star stocks anywhere on the site (☆) to follow them here.')));
  if (myRows.length) notes.push('My holdings and watchlist today: ' + myRows.map((r) => `${r.t} ${fmt.signedPct(r.chg)}${noteFor(r) ? ' (' + noteFor(r) + ')' : ''}`).join('; ') + '.');

  // ---------- biggest moves ----------
  let scope = 'sp';
  const movesBox = el('div', { class: 'grid cols-3' });
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Biggest moves since the last close' }),
    PW.seg([['sp', 'S&P 500'], ['big', 'All over $2B'], ['etf', 'ETFs']], scope, (x) => { scope = x; drawMoves(); })), movesBox));
  function drawMoves() {
    const pool = S.rows.filter((r) => isNum(r.chg) && (scope === 'sp' ? (r.idx || '').includes('S') : scope === 'etf' ? r.type === 'etf' && r.mcap > 1e9 : r.type === 'stock' && r.mcap >= 2e9));
    const sorted = pool.slice().sort((a, b) => b.chg - a.chg);
    const active = pool.filter((r) => isNum(r.relvol) && r.avgvol > 2e5).sort((a, b) => b.relvol - a.relvol);
    const list = (title, rows, f) => el('div', null, el('h3', { style: { marginBottom: '6px' }, text: title }),
      PW.bars(rows.slice(0, 10).map((r) => ({ label: `${r.t} · ${r.n}`, value: f(r), href: 'stock.html?t=' + r.t, title: `${r.n}: ${fmt.signedPct(r.chg)} today, ${fmt.big(r.mcap, true)}` })),
        f === relv ? { fmt: (x) => fmt.num(x, 1) + '×', color: PW.css('--series-1') } : {}));
    const relv = (r) => r.relvol;
    movesBox.replaceChildren(list('Rose most', sorted, (r) => r.chg), list('Fell most', sorted.slice().reverse(), (r) => r.chg), list('Unusual volume (× normal)', active, relv));
  }
  drawMoves();
  {
    const s = spRows.slice().sort((a, b2) => b2.chg - a.chg);
    notes.push(`S&P 500 biggest risers: ${s.slice(0, 5).map((r) => `${r.t} ${fmt.signedPct(r.chg)}`).join(', ')}; biggest fallers: ${s.slice(-5).reverse().map((r) => `${r.t} ${fmt.signedPct(r.chg)}`).join(', ')}.`);
  }

  // ---------- sectors and new highs / lows ----------
  const grid = el('div', { class: 'grid cols-2 section' });
  const highs = S.rows.filter((r) => r.nh === 1 && r.type === 'stock' && r.mcap >= 2e9).sort((a, b2) => b2.mcap - a.mcap);
  const lows = S.rows.filter((r) => r.nl === 1 && r.type === 'stock' && r.mcap >= 2e9).sort((a, b2) => b2.mcap - a.mcap);
  grid.append(el('section', { class: 'card' }, el('h2', { text: 'Sectors today' }),
    PW.bars(M.sectors.slice().sort((a, b2) => (b2.chg ?? -99) - (a.chg ?? -99)).map((x) => ({ label: `${x.name} (${x.etf})`, value: x.chg, href: 'stock.html?t=' + x.etf })))),
  el('section', { class: 'card' }, el('h2', { text: 'New 52-week highs and lows (over $2B)' }),
    el('p', { class: 'small' }, el('b', { class: 'up', text: `${highs.length} new highs` }), ' · ', el('b', { class: 'down', text: `${lows.length} new lows` })),
    el('div', { class: 'chips', style: { marginBottom: '8px' } }, highs.slice(0, 24).map((r) => el('a', { class: 'chip', href: 'stock.html?t=' + r.t, title: r.n, text: r.t }))),
    el('div', { class: 'chips' }, lows.slice(0, 24).map((r) => el('a', { class: 'chip', style: { color: PW.css('--down') }, href: 'stock.html?t=' + r.t, title: r.n, text: r.t })))));
  main.append(grid);

  // ---------- analyst changes ----------
  let aScope = 'big';
  const anBox = el('div');
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Analyst rating and target changes' }),
    el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Spotted when each company’s data is refreshed (about weekly)' }),
      PW.seg([['big', 'Over $10B'], ['mine', 'Yours'], ['all', 'All']], aScope, (x) => { aScope = x; drawAn(); }))), anBox));
  function drawAn() {
    const rows = an.filter((e) => S.by[e.s] && (aScope === 'all' || (aScope === 'mine' ? mine.has(e.s) : S.by[e.s].mcap >= 1e10))).slice(0, 200);
    anBox.replaceChildren(PW.table([
      { key: 'd', label: 'Noticed', fmt: (e) => fmt.date(e.d) },
      { key: 's', label: 'Stock', fmt: (e) => el('span', null, PW.tickerLink(e.s), ' ', el('span', { class: 'muted small', text: (S.by[e.s].n || '').slice(0, 30) })) },
      { key: 'dir', label: 'Change', sort: (e) => ratingMove(e), fmt: (e) => { const m = ratingMove(e); return el('span', { class: 'pill ' + (m > 0 ? 'up' : m < 0 ? 'down' : ''), text: m > 0 ? 'Upgrade' : m < 0 ? 'Downgrade' : 'Target change' }); } },
      { key: 'rec', label: 'Rating (1 buy – 5 sell)', sort: (e) => e.rec1, fmt: (e) => (isNum(e.rec0) && isNum(e.rec1) ? `${fmt.num(e.rec0)} → ${fmt.num(e.rec1)}` : '–') },
      { key: 'tgt', label: 'Average target', sort: (e) => e.tgt1, fmt: (e) => (e.tgt0 && e.tgt1 ? `${fmt.money(e.tgt0)} → ${fmt.money(e.tgt1)}` : '–') },
      { key: 'tchg', label: 'Target change', num: true, sort: (e) => tgtChg(e), fmt: (e) => signed(tgtChg(e), fmt.signedPct, 1) },
      { key: 'up', label: 'Upside now', num: true, sort: (e) => S.by[e.s].upside, fmt: (e) => signed(S.by[e.s].upside, fmt.signedPct, 0) },
      { key: 'n', label: 'Analysts', num: true },
    ], rows, { sort: 'd', limit: 60, empty: an.length ? 'None in this group yet.' : 'Changes appear here from the second refresh of each company (within about a week).' }));
  }
  const tgtChg = (e) => (e.tgt0 && e.tgt1 ? (e.tgt1 / e.tgt0 - 1) * 100 : null);
  drawAn();

  // ---------- earnings just reported ----------
  const res = ((cal && cal.results) || []).filter(([s, d]) => S.by[s] && d >= PW.addDays(S.asof, -3));
  const resRows = res.map(([s, d, w, eps, est, surprise, move]) => ({ s, d, w, eps, est, surprise, move, r: S.by[s] })).sort((a, b2) => (b2.r.mcap || 0) - (a.r.mcap || 0));
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings just reported' }),
    el('a', { href: 'calendar.html', text: 'Earnings calendar →' })),
  PW.table([
    { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) },
    { key: 's', label: 'Stock', fmt: (x) => el('span', null, PW.tickerLink(x.s), ' ', el('span', { class: 'muted small', text: (x.r.n || '').slice(0, 30) })) },
    { key: 'mcap', label: 'Market cap', num: true, sort: (x) => x.r.mcap, fmt: (x) => fmt.big(x.r.mcap, true) },
    { key: 'res', label: 'Result', sort: (x) => x.surprise, fmt: (x) => (isNum(x.surprise) ? el('span', { class: 'pill ' + (x.surprise >= 0 ? 'up' : 'down'), text: x.surprise >= 0 ? 'Beat' : 'Missed' }) : '–') },
    { key: 'eps', label: 'EPS vs estimate', fmt: (x) => `${fmt.num(x.eps)} vs ${fmt.num(x.est)}` },
    { key: 'surprise', label: 'Surprise', num: true, fmt: (x) => signed(x.surprise, fmt.signedPct, 1) },
    { key: 'move', label: 'Stock move', num: true, fmt: (x) => signed(x.move, fmt.signedPct, 1) },
  ], resRows, { sort: 'mcap', limit: 40, empty: 'No reports in the last few days.' })));
  if (resRows.length) notes.push('Just reported: ' + resRows.slice(0, 10).map((x) => `${x.s} ${isNum(x.surprise) ? (x.surprise >= 0 ? 'beat' : 'missed') + ' by ' + fmt.pct(Math.abs(x.surprise), 1) : ''}, stock ${fmt.signedPct(x.move, 1)}`).join('; ') + '.');

  // ---------- coming up ----------
  const soon = [];
  if (cal) {
    cal.econ.filter((e) => e.date >= today && e.date <= PW.addDays(today, 3)).forEach((e) => soon.push({ d: e.date, text: cal.types[e.type].name + ' (' + cal.types[e.type].time + ')', kind: 'econ' }));
    const er = cal.earnings.filter(([s, d]) => d >= today && d <= PW.addDays(today, 3) && S.by[s] && (mine.has(s) || S.by[s].mcap >= 5e10));
    er.sort((a, b2) => (S.by[b2[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).slice(0, 16)
      .forEach(([s, d, w]) => soon.push({ d, text: `${s} earnings${w === 'amc' ? ' after the close' : w === 'bmo' ? ' before the open' : ''}${mine.has(s) ? ' (yours)' : ''}`, kind: 'earn', s }));
    (cal.dividends || []).filter(([s, ex]) => mine.has(s) && ex >= today && ex <= PW.addDays(today, 10))
      .forEach(([s, ex, amt]) => soon.push({ d: ex, text: `${s} goes ex-dividend ($${fmt.num(amt, 4)} a share)`, kind: 'div', s }));
  }
  soon.sort((a, b2) => a.d.localeCompare(b2.d));
  main.append(el('section', { class: 'card section' }, el('h2', { text: 'Next three days' }),
    soon.length ? el('ul', null, soon.map((x) => el('li', null, el('b', { text: fmt.weekday(x.d) + ' ' + fmt.date(x.d) + ': ' }), x.s ? PW.tickerLink(x.s, x.text) : x.text))) : el('div', { class: 'empty', text: 'Nothing big scheduled.' })));

  // ---------- listings ----------
  const lst = ((ch && ch.listings) || []).filter((e) => e.d >= PW.addDays(today, -30));
  if (lst.length) {
    main.append(el('section', { class: 'card section' }, el('h2', { text: 'Listed and delisted (last 30 days)' }), PW.table([
      { key: 'd', label: 'Date', fmt: (e) => fmt.date(e.d) },
      { key: 'kind', label: '', fmt: (e) => el('span', { class: 'pill ' + (e.kind === 'new' ? 'up' : 'down'), text: e.kind === 'new' ? (e.ipo && e.ipo >= +today.slice(0, 4) ? 'New (IPO)' : 'New') : 'Gone' }) },
      { key: 's', label: 'Symbol', fmt: (e) => (S.by[e.s] ? PW.tickerLink(e.s) : e.s) },
      { key: 'n', label: 'Name', cls: 'name' },
      { key: 'p', label: 'Price', num: true, sort: (e) => S.by[e.s] && S.by[e.s].price, fmt: (e) => (S.by[e.s] ? fmt.price(S.by[e.s].price) : '–') },
    ], lst, { sort: 'd', limit: 80 })));
  }

  // ---------- data status ----------
  if (st) {
    const nextRun = nextRunText();
    main.append(el('section', { class: 'card section', id: 'status' }, el('div', { class: 'card-head' }, el('h2', { text: 'Data status' }),
      el('span', { class: 'muted small', text: nextRun })),
    el('div', { class: 'kpi-row', style: { marginBottom: '10px' } },
      el('div', null, el('div', { class: 'k', text: 'Last run' }), el('div', { class: 'v', text: new Date(st.run_time || st.built).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })),
      el('div', null, el('div', { class: 'k', text: 'Took' }), el('div', { class: 'v', text: Math.round(st.seconds / 60) + ' min' })),
      el('div', null, el('div', { class: 'k', text: 'Symbols' }), el('div', { class: 'v', text: fmt.int(st.items) })),
      el('div', null, el('div', { class: 'k', text: 'Days of history' }), el('div', { class: 'v', text: fmt.int(st.days_with_success) + (st.first_run_date ? ' since ' + fmt.date(st.first_run_date) : '') })),
      el('div', null, el('div', { class: 'k', text: 'New / gone today' }), el('div', { class: 'v', text: `${st.new_today ?? 0} / ${st.gone_today ?? 0}` }))),
    PW.table([
      { key: 'name', label: 'Source', fmt: (x) => x.name[0].toUpperCase() + x.name.slice(1) },
      { key: 'ok', label: 'Status', fmt: (x) => el('span', { class: x.ok ? 'src-ok' : 'src-bad', text: x.ok ? '✓ Working' : '✕ Failed' }) },
      { key: 'count', label: 'Items', num: true, fmt: (x) => fmt.int(x.count) },
      { key: 'seconds', label: 'Seconds', num: true, fmt: (x) => fmt.num(x.seconds, 1) },
      { key: 'error', label: 'Problem', cls: 'name muted', fmt: (x) => x.error || '' },
    ], st.sources || [], { sort: 'ok', asc: true }),
    el('div', { class: 'note', text: 'A failed source keeps the previous day’s data for that part of the site. Each weekday the job runs after the close, with a backup run later in the evening.' })));
  }

  PW.claude.page = () => 'I am on the Today page.\n' + notes.join('\n');

  // a written briefing: a headline and a deck worked out from the numbers
  function briefing() {
    const spx = g['^GSPC'], nas = g['^IXIC'], tnx = g['^TNX'], oil = g['CL=F'], vix = g['^VIX'];
    if (!spx) return el('div');
    const c = spx.chg;
    const verb = c <= -1.5 ? 'Stocks tumbled' : c <= -0.6 ? 'Stocks slid' : c < -0.15 ? 'Stocks dipped' : c < 0.15 ? 'Stocks were little changed' : c < 0.6 ? 'Stocks edged higher' : c < 1.5 ? 'Stocks rose' : 'Stocks rallied';
    const secs = M.sectors.filter((x) => isNum(x.chg)).slice().sort((a, b2) => a.chg - b2.chg);
    const lead = c < 0 ? secs[0] : secs[secs.length - 1];
    const sp = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg));
    const down = sp.filter((r) => r.chg < 0).length, upN = sp.length - down;
    const breadthWord = c < 0 ? (down / sp.length > 0.75 ? 'a broad selloff' : 'the decline') : (upN / sp.length > 0.75 ? 'a broad rally' : 'the gains');
    let mood = '';
    if (fg) {
      const prev = fg.previous.close, sc = fg.score;
      const zone = sc < 25 ? 'extreme fear' : sc < 45 ? 'fear' : sc <= 55 ? 'neutral' : sc < 75 ? 'greed' : 'extreme greed';
      mood = sc < 45 ? (sc < prev - 0.5 ? `fear deepened to ${Math.round(sc)}` : sc > prev + 0.5 ? `fear eased to ${Math.round(sc)}` : `sentiment held at ${Math.round(sc)} (${zone})`)
        : sc > 55 ? (sc > prev + 0.5 ? `greed grew to ${Math.round(sc)}` : sc < prev - 0.5 ? `greed cooled to ${Math.round(sc)}` : `sentiment held at ${Math.round(sc)} (${zone})`)
          : `sentiment sat at a neutral ${Math.round(sc)}`;
    }
    const sorted = sp.slice().sort((a, b2) => b2.chg - a.chg);
    const best = sorted[0], worst = sorted[sorted.length - 1];
    const h1 = el('h2', { class: 'headline' }, `${verb} as `, el('em', { text: lead ? lead.name.toLowerCase() : 'the market' }), ` led ${breadthWord}` + (mood ? `; ${mood}` : '') + '.');
    const bits = [
      `The S&P 500 closed ${c >= 0 ? 'up' : 'down'} ${fmt.pct(Math.abs(c), 2)} at ${fmt.num(spx.price, 2)}` + (nas ? ` and the Nasdaq ${nas.chg >= 0 ? 'gained' : 'lost'} ${fmt.pct(Math.abs(nas.chg), 2)}` : '') + '.',
      `${down} of ${sp.length} S&P 500 stocks fell` + (lead ? `, with ${lead.name} ${fmt.signedPct(lead.chg, 2)}` : '') + '.',
      best && worst ? `${best.n.replace(/,? (Inc|Corporation|Corp|Co|Ltd|plc|Holdings).*$/i, '')} (${best.t}) led gainers at ${fmt.signedPct(best.chg, 1)}; ${worst.n.replace(/,? (Inc|Corporation|Corp|Co|Ltd|plc|Holdings).*$/i, '')} (${worst.t}) fell the most at ${fmt.signedPct(worst.chg, 1)}.` : '',
      tnx ? `The 10-year yield ${tnx.chg > 0 ? 'rose' : tnx.chg < 0 ? 'slipped' : 'held'} to ${fmt.num(tnx.price, 2)}%` + (oil ? `, oil ${oil.chg >= 0 ? 'climbed' : 'fell'} ${fmt.pct(Math.abs(oil.chg), 1)}` : '') + (vix ? ` and the VIX ${vix.chg >= 0 ? 'rose' : 'eased'} to ${fmt.num(vix.price, 1)}` : '') + '.' : '',
    ].filter(Boolean);
    let mine = null;
    if (v && v.rows.length) {
      const mover = v.rows.filter((r) => isNum(r.day)).sort((a, b2) => Math.abs(b2.day) - Math.abs(a.day))[0];
      mine = el('p', { class: 'deck', style: { marginTop: '10px', color: 'var(--ink)' } }, el('b', { text: 'Your holdings: ' }),
        el('span', { class: PW.cls(v.day), text: `${fmt.signedMoney(v.day)} (${fmt.signedPct(v.dayPct)})` }),
        mover ? ` · biggest mover ${mover.s} ${fmt.signedMoney(mover.day)} (${fmt.signedPct(mover.chg)}).` : '.');
    }
    const day = new Date(S.asof + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    notes.unshift('Headline: ' + h1.textContent + ' ' + bits.join(' '));
    return el('section', { class: 'briefing' }, el('div', { class: 'dateline', text: `${day} · ${S.intraday ? 'Midday' : 'Market close'}` }), h1, el('p', { class: 'deck', text: bits.join(' ') }), mine);
  }

  function noteFor(r) {
    const bits = [];
    if (r.earn && r.earn >= today && PW.daysBetween(today, r.earn) <= 7) bits.push(`earnings ${fmt.date(r.earn)}`);
    if (r.exdiv && r.exdiv >= today && PW.daysBetween(today, r.exdiv) <= 10) bits.push(`ex-dividend ${fmt.date(r.exdiv)}`);
    if (r.nh === 1) bits.push('new 52-week high');
    if (r.nl === 1) bits.push('new 52-week low');
    if (isNum(r.relvol) && r.relvol >= 2) bits.push(`${fmt.num(r.relvol, 1)}× normal volume`);
    if (isNum(r.rsi) && r.rsi < 30) bits.push('oversold (RSI)');
    if (isNum(r.rsi) && r.rsi > 70) bits.push('overbought (RSI)');
    if (r.gc != null) bits.push('golden cross');
    if (r.dc != null) bits.push('death cross');
    const a = an.find((e) => e.s === r.t && e.d >= PW.addDays(today, -7));
    if (a) bits.push(ratingMove(a) > 0 ? 'analyst upgrade' : ratingMove(a) < 0 ? 'analyst downgrade' : 'analyst target change');
    return bits.join(', ');
  }
  function nextRunText() {
    const d = new Date();
    for (let i = 0; i < 8; i++) {
      const x = new Date(d.getTime() + i * 86400000);
      const wd = x.getUTCDay();
      if (wd === 0 || wd === 6) continue;
      const run = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 21, 45));
      if (run > d) return 'Next update about ' + run.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    }
    return '';
  }
});
