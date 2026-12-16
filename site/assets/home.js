/* Portfolio page: your holdings, what they are worth, what you really own, checks, and what is coming up. */
PW.boot('index.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const S = await PW.screener();
  const [fg, cal, D] = await Promise.all([PW.optional('feargreed.json'), PW.optional('calendar.json'), PW.dates()]);
  const today = (cal && cal.today) || PW.todayISO();
  const p = PF.load();
  main.replaceChildren();

  const head = el('div', { class: 'page-head' },
    el('div', null, el('h1', { text: 'Your portfolio' }),
      el('div', { class: 'sub', text: `Prices as of the ${fmt.dateLong(S.asof)} close. Your holdings are stored only in this browser.` })),
    el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: () => editor(PF.load() || PF.blank()) }, 'Edit holdings'),
      el('button', { class: 'btn', onclick: () => importer() }, 'Import CSV'),
      el('button', { class: 'btn', onclick: () => PF.backup(), title: 'Download your holdings and settings as a file' }, 'Backup'),
      el('button', { class: 'btn', onclick: () => restorer(), title: 'Load a backup file' }, 'Restore')));
  main.append(head);

  if (!p || !p.positions.length) { welcome(); return; }
  const st = await PF.prime(S);
  const v = st.v, lt = st.lt;
  const sp = S.by['^GSPC'] || null;
  setMarketText();

  if (v.missing.length) {
    main.append(el('div', { class: 'notice warn', style: { marginBottom: '12px' } },
      `No market data for ${v.missing.join(', ')}. Check the symbol in Edit holdings (use the exchange ticker, for example BRK-B).`));
  }

  // ---- tiles ----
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
  const perfTile = tile('Your mix over 1 year', '…', null, 'Loading');
  tiles.append(perfTile);
  if (fg) tiles.append(el('a', { href: 'market.html', class: 'tile', style: { color: 'inherit', textDecoration: 'none' } },
    el('div', { class: 'label', text: 'Fear & Greed (CNN)' }), el('div', { class: 'value', text: fmt.num(fg.score, 0) }),
    el('div', { class: 'delta', style: { textTransform: 'capitalize' } }, fg.rating), el('div', { class: 'foot', text: `A week ago ${fmt.num(fg.previous['1_week'], 0)}` })));
  main.append(tiles);

  // ---- holdings table and allocation ----
  const holdCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Holdings' }),
    el('span', { class: 'muted small', text: `${v.rows.length} positions` })));
  const sparkCells = {};
  const cols = [
    { key: 's', label: 'Symbol', fmt: (r) => PW.tickerLink(r.s) },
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
  main.append(holdCard);

  // ---- checks and look-through ----
  const grid2 = el('div', { class: 'grid cols-3 section' });
  const flagsCard = el('section', { class: 'card span-2' }, el('div', { class: 'card-head' }, el('h2', { text: 'Things to look at' }),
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
  grid2.append(flagsCard, allocCard);
  main.append(grid2);

  // ---- heatmap of holdings ----
  const mapCard = el('section', { class: 'card span-2' });
  const mapBox = el('div', { class: 'map', style: { height: '420px' } });
  let period = 'chg';
  const periods = [['chg', 'Today'], ['pw', '1 week'], ['pm', '1 month'], ['pytd', 'Year to date'], ['py', '1 year'], ['gain', 'Your gain']];
  mapCard.append(el('div', { class: 'card-head' }, el('h2', { text: 'Holdings map' }),
    PW.seg(periods, period, (x) => { period = x; drawMap(); })), mapBox,
    el('div', { class: 'note', text: 'Each box is sized by what the position is worth and colored by its change. Gray is flat.' }));
  const grid3 = el('div', { class: 'grid cols-3 section' });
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
  const perfCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' },
    el('h2', { text: 'Your current holdings over the past year' }),
    el('span', { class: 'muted small', text: 'What today’s shares would have been worth each day, against the same money in the S&P 500 (SPY)' })));
  const perfChart = el('div');
  const perfStats = el('div', { class: 'tiles', style: { marginTop: '12px' } });
  perfCard.append(perfChart, perfStats);
  main.append(perfCard);

  // ---- upcoming ----
  const upCard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Coming up for your holdings' }),
    el('a', { href: 'calendar.html', text: 'Full calendar →' })));
  const upBox = el('div', null, el('div', { class: 'muted', text: 'Working out how your holdings moved on past event days…' }));
  upCard.append(upBox);
  main.append(upCard);

  // ---- async parts ----
  const hist = await PF.history(v);
  perfTile.querySelector('.value').textContent = fmt.signedPct(hist.ret, 1);
  perfTile.querySelector('.value').className = 'value ' + PW.cls(hist.ret);
  perfTile.querySelector('.foot').textContent = `S&P 500 ${fmt.signedPct(hist.spyRet, 1)} · today's shares, held all year`;
  PW.drawn(() => PW.lineChart(perfChart, {
    x: hist.dates, height: 240, yFmt: (x) => fmt.money(x, 0), tipFmt: (x) => fmt.money(x),
    series: [{ name: 'Your holdings', values: hist.values, color: PW.css('--series-1') }, { name: 'S&P 500 (SPY), same start', values: hist.spy, color: PW.css('--ink-3'), width: 1.5 }],
  }));
  const stat = (label, a, b, f, hint) => el('div', { class: 'tile' }, el('div', { class: 'label', text: label }),
    el('div', { class: 'value', style: { fontSize: '20px' }, text: f(a) }), el('div', { class: 'foot', text: `S&P 500: ${b == null ? '1.00' : f(b)}${hint ? ' · ' + hint : ''}` }));
  perfStats.append(
    stat('1-year return', hist.ret, hist.spyRet, (x) => fmt.signedPct(x, 1)),
    stat('Volatility (yearly)', hist.vol, hist.spyVol, (x) => fmt.pct(x, 1), 'how much it swings'),
    stat('Worst drop from a high', hist.mdd, hist.spyMdd, (x) => fmt.pct(x, 1)),
    stat('Beta to the S&P 500', hist.beta, null, (x) => fmt.num(x, 2), '1.2 means 20% bigger swings'));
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

  PW.claude.page = () => 'I am on the Portfolio page. Checks it shows:\n' + fl.map((f) => `- ${f.title}: ${f.detail}`).join('\n') +
    (upcoming.length ? '\nComing up:\n' + upcoming.slice(0, 8).map((u) => `- ${u.title}. ${u.detail}`).join('\n') : '') +
    `\nMy holdings held for the past year: ${fmt.signedPct(hist.ret, 1)} vs S&P 500 ${fmt.signedPct(hist.spyRet, 1)}; volatility ${fmt.pct(hist.vol, 1)} vs ${fmt.pct(hist.spyVol, 1)}; beta ${fmt.num(hist.beta, 2)}.`;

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

  function welcome() {
    main.append(el('section', { class: 'card', style: { maxWidth: '760px' } },
      el('h2', { text: 'Add your holdings to get started' }),
      el('p', { class: 'muted', text: 'Your holdings never leave this browser: they are not uploaded and not stored on GitHub. The site’s market data is the same for everyone.' }),
      el('ol', null,
        el('li', null, 'In Fidelity, open Positions and choose the download icon to export a CSV. Other brokers have a similar export.'),
        el('li', null, 'Choose ', el('b', { text: 'Import CSV' }), ' and pick the file. Account numbers in the file are ignored.'),
        el('li', null, 'Or type them in with ', el('b', { text: 'Edit holdings' }), '.')),
      el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: () => importer() }, 'Import CSV'),
        el('button', { class: 'btn', onclick: () => editor(PF.blank()) }, 'Type them in'))));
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
        el('td', null, el('input', { type: 'text', value: pos.s || '', placeholder: 'VOO', 'aria-label': 'Symbol', style: { textTransform: 'uppercase' } })),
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
    const body = el('div', null,
      el('table', { class: 'data edit-table' }, el('thead', null, el('tr', null, ['Symbol', 'Shares', 'Total cost ($)', 'Account', ''].map((h) => el('th', { text: h })))), tbody),
      el('button', { class: 'btn small', type: 'button', style: { marginTop: '8px' }, onclick: () => addRow({}) }, '+ Add a row'),
      el('div', { class: 'grid cols-2', style: { marginTop: '14px' } },
        el('label', null, 'Cash ($) ', cash), el('label', null, 'Total deposited ($) ', dep)),
      el('p', { style: { marginTop: '10px' } }, el('label', { class: 'check' }, taxable, 'Taxable account (shows tax-loss notes)')),
      el('p', { class: 'muted small', text: 'Total cost is what you paid for all the shares together (Fidelity calls it Cost Basis Total).' }));
    dialog('Edit holdings', body, (dlg) => [
      el('button', { class: 'btn', onclick: () => { if (confirm('Delete all holdings from this browser?')) { PF.clear(); location.reload(); } } }, 'Delete all'),
      el('button', { class: 'btn primary', onclick: () => {
        const positions = [...tbody.querySelectorAll('tr')].map((tr) => {
          const [s, sh, cost, acct] = [...tr.querySelectorAll('input')].map((i) => i.value.trim());
          return { s: s.toUpperCase().replace('.', '-').replace('/', '-'), sh: parseFloat(sh), cost: cost === '' ? null : parseFloat(cost), acct };
        }).filter((x) => x.s && x.sh > 0);
        PF.save({ ...port, positions, cash: parseFloat(cash.value) || 0, deposits: dep.value === '' ? null : parseFloat(dep.value), taxable: taxable.checked });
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
        try { PF.restore(await f.text()); dlg.close(); location.reload(); } catch (e) { PW.toast('That file is not a Portfolio Watch backup.'); }
      } }, 'Restore'),
    ]);
  }
});
