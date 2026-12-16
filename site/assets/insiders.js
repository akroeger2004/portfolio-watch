/* Insider trades: open-market buys and sales by officers, directors and big holders (SEC Form 4, via
   Yahoo). Filter by role and size, see clusters and net buying by sector, and follow one company's
   insiders on its price chart. */
PW.boot('insiders.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, feed, D] = await Promise.all([PW.screener(), PW.json('insiders.json'), PW.dates()]);
  const st = await PF.prime(S);
  const held = new Set(st && st.v ? st.v.rows.map((r) => r.s) : []);
  const myCos = new Set((st && st.lt ? st.lt.companies.slice(0, 60).map((c) => c.s) : []).concat(PW.watch.list(), [...held]));
  const roleOf = (rel) => {
    const r = (rel || '').toLowerCase();
    if (/chief executive|\bceo\b/.test(r)) return 'CEO';
    if (/chief financial|\bcfo\b/.test(r)) return 'CFO';
    if (/president|chief operating|\bcoo\b|chief technology|\bcto\b|officer|vice|general counsel|secretary|treasurer/.test(r)) return 'Other officer';
    if (/chairman/.test(r)) return 'Chair';
    if (/director/.test(r)) return 'Director';
    if (/beneficial|10%|owner/.test(r)) return '10% owner';
    return 'Other';
  };
  const rows = feed.rows.map(([s, d, who, rel, kind, shares, value, price]) => ({ s, d, who, rel, role: roleOf(rel), kind, shares, value, price, r: S.by[s] }))
    .filter((x) => x.r);
  const today = PW.todayISO();
  const sec = (t) => `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(t.replace('-', '.'))}&type=4&dateb=&owner=include&count=40`;

  let scope = 'all', kind = 'Buy', minV = 0, role = '';
  const roles = ['CEO', 'CFO', 'Chair', 'Other officer', 'Director', '10% owner', 'Other'];
  const roleSel = el('select', { 'aria-label': 'Role' }, el('option', { value: '', text: 'Any role' }), roles.map((x) => el('option', { value: x, text: x })));
  roleSel.addEventListener('change', () => { role = roleSel.value; draw(); });
  const sizeSel = el('select', { 'aria-label': 'Minimum value' }, [[0, 'Any size'], [1e5, '$100K+'], [1e6, '$1M+'], [1e7, '$10M+']].map(([v, l]) => el('option', { value: v, text: l })));
  sizeSel.addEventListener('change', () => { minV = +sizeSel.value; draw(); });
  main.replaceChildren(el('div', { class: 'page-head' },
    el('div', null, el('h1', { text: 'Insider trades' }),
      el('div', { class: 'sub', text: `Open-market buys and sales reported on SEC Form 4 since ${fmt.dateLong(feed.since)}. Each company is rechecked about once a week, so the newest trades can lag by a few days.` }))),
  el('section', { class: 'card' }, el('div', { class: 'row', style: { gap: '10px' } },
    PW.seg([['all', 'All stocks'], ['sp', 'S&P 500'], ['mine', 'Yours']], scope, (x) => { scope = x; draw(); }),
    PW.seg([['Buy', 'Buys'], ['Sale', 'Sales'], ['both', 'Both']], kind, (x) => { kind = x; draw(); }), roleSel, sizeSel,
    el('span', { class: 'muted small', text: '“Yours” = your holdings, the biggest companies inside your ETFs, and your watchlist.' }))));
  const clusterCard = el('section', { class: 'card section' });
  const grid = el('div', { class: 'grid cols-2 section' });
  const sectorCard = el('section', { class: 'card section' });
  const companyCard = el('section', { class: 'card section' });
  const latestCard = el('section', { class: 'card section' });
  main.append(clusterCard, grid, sectorCard, companyCard, latestCard);
  const notes = [];

  const inScope = (x) => (scope === 'sp' ? (x.r.idx || '').includes('S') : scope === 'mine' ? myCos.has(x.s) : true);
  const since = (x) => (isNum(x.price) && x.price > 0 && isNum(x.r.price) ? (x.r.price / x.price - 1) * 100 : null);
  const tradeCols = [
    { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) },
    { key: 's', label: 'Ticker', fmt: (x) => el('span', null, el('a', { href: '#company', onclick: (e) => { e.preventDefault(); showCompany(x.s); }, class: 'tick', text: x.s }), ' ', PW.star(x.s)) },
    { key: 'n', label: 'Company', cls: 'name', sort: (x) => x.r.n, fmt: (x) => x.r.n },
    { key: 'who', label: 'Insider', cls: 'name' },
    { key: 'role', label: 'Role', fmt: (x) => el('span', { class: 'pill', title: x.rel, text: x.role }) },
    { key: 'kind', label: 'Trade', fmt: (x) => el('span', { class: 'pill ' + (x.kind === 'Buy' ? 'up' : 'down'), text: x.kind }) },
    { key: 'shares', label: 'Shares', num: true, fmt: (x) => fmt.int(x.shares) },
    { key: 'price', label: 'Price', num: true, fmt: (x) => fmt.price(x.price) },
    { key: 'value', label: 'Value', num: true, fmt: (x) => fmt.big(x.value, true) },
    { key: 'since', label: 'Stock since', num: true, title: 'Change from the trade price to the latest close', sort: (x) => since(x), fmt: (x) => signed(since(x), fmt.signedPct, 1) },
    { key: 'sec', label: 'SEC', nosort: true, fmt: (x) => el('a', { href: sec(x.s), target: '_blank', rel: 'noopener noreferrer', title: 'Form 4 filings on SEC EDGAR', text: 'Form 4 ↗' }) },
  ];

  function draw() {
    const base = rows.filter((x) => inScope(x) && (!minV || (x.value || 0) >= minV) && (!role || x.role === role));
    // clusters: two or more different insiders buying in the last 30 days
    const cutoff = PW.addDays(today, -30);
    const by = new Map();
    base.filter((x) => x.kind === 'Buy' && x.d >= cutoff).forEach((x) => {
      const c = by.get(x.s) || { s: x.s, r: x.r, who: new Set(), value: 0, last: '' };
      c.who.add(x.who); c.value += x.value || 0; c.last = c.last > x.d ? c.last : x.d;
      by.set(x.s, c);
    });
    const clusters = [...by.values()].filter((c) => c.who.size >= 2).sort((a, b) => b.who.size - a.who.size || b.value - a.value);
    clusterCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'Cluster buys' }),
      el('span', { class: 'muted small', text: 'Two or more insiders buying the same stock in the last 30 days. Insiders sell for many reasons, but they usually buy for one.' })),
    PW.table([
      { key: 's', label: 'Ticker', fmt: (c) => el('span', null, el('a', { href: '#company', class: 'tick', onclick: (e) => { e.preventDefault(); showCompany(c.s); }, text: c.s }), ' ', PW.star(c.s)) },
      { key: 'n', label: 'Company', cls: 'name', sort: (c) => c.r.n, fmt: (c) => c.r.n },
      { key: 'who', label: 'Insiders', num: true, sort: (c) => c.who.size, fmt: (c) => String(c.who.size) },
      { key: 'value', label: 'Total bought', num: true, fmt: (c) => fmt.big(c.value, true) }, { key: 'last', label: 'Latest', fmt: (c) => fmt.date(c.last) },
      { key: 'mcap', label: 'Market cap', num: true, sort: (c) => c.r.mcap, fmt: (c) => fmt.big(c.r.mcap, true) },
      { key: 'pm', label: '1 month', num: true, sort: (c) => c.r.pm, fmt: (c) => signed(c.r.pm, fmt.signedPct, 1) },
      { key: 'h52', label: 'From 52W high', num: true, sort: (c) => c.r.h52, fmt: (c) => signed(c.r.h52, fmt.signedPct, 0) },
    ], clusters, { sort: 'who', limit: 25, empty: 'No cluster buys in this group.' }));
    const buys = base.filter((x) => x.kind === 'Buy').sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 15);
    const sales = base.filter((x) => x.kind === 'Sale').sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 15);
    const small = tradeCols.filter((c) => ['d', 's', 'who', 'role', 'value', 'since'].includes(c.key));
    grid.replaceChildren(
      el('section', { class: 'card' }, el('h2', { text: 'Biggest buys' }), PW.table(small, buys, { sort: 'value', empty: 'None.' })),
      el('section', { class: 'card' }, el('h2', { text: 'Biggest sales' }), PW.table(small, sales, { sort: 'value', empty: 'None.' })));
    // net buying by sector (last 90 days)
    const secMap = new Map();
    base.forEach((x) => {
      const k = x.r.sec || 'Other';
      const g = secMap.get(k) || { name: k, buy: 0, sale: 0, nb: 0, ns: 0 };
      if (x.kind === 'Buy') { g.buy += x.value || 0; g.nb++; } else { g.sale += x.value || 0; g.ns++; }
      secMap.set(k, g);
    });
    const secRows = [...secMap.values()].map((g) => ({ ...g, ratio: g.ns ? g.nb / g.ns : null })).sort((a, b) => b.buy - a.buy);
    sectorCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'By sector' }),
      el('span', { class: 'muted small', text: 'Insider dollars bought and sold since ' + fmt.date(feed.since) + ' in this group' })),
    PW.table([
      { key: 'name', label: 'Sector' },
      { key: 'buy', label: 'Bought', num: true, fmt: (g) => el('span', { class: 'up', text: fmt.big(g.buy, true) }) },
      { key: 'nb', label: 'Buys', num: true }, { key: 'sale', label: 'Sold', num: true, fmt: (g) => el('span', { class: 'down', text: fmt.big(g.sale, true) }) },
      { key: 'ns', label: 'Sales', num: true }, { key: 'ratio', label: 'Buys per sale', num: true, fmt: (g) => fmt.num(g.ratio, 2) },
    ], secRows, { sort: 'buy' }));
    const latest = base.filter((x) => kind === 'both' || x.kind === kind);
    latestCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'Latest trades' }), el('span', { class: 'muted small', text: `${fmt.int(latest.length)} trades` })),
      PW.table(tradeCols, latest, { sort: 'd', limit: 300, maxHeight: '640px', rowClass: (x) => (held.has(x.s) ? 'mine' : null), empty: 'No trades in this group.' }));
    notes.length = 0;
    notes.push(`Filters: ${scope}, ${kind}, role ${role || 'any'}, size ${minV ? fmt.big(minV, true) + '+' : 'any'}.`,
      `Cluster buys (last 30 days): ${clusters.slice(0, 10).map((c) => `${c.s} (${c.who.size} insiders, ${fmt.big(c.value, true)})`).join(', ') || 'none'}.`,
      `Biggest buys: ${buys.slice(0, 8).map((x) => `${x.s} ${x.who} (${x.role}) ${fmt.big(x.value, true)} on ${x.d}`).join('; ')}.`,
      `Biggest sales: ${sales.slice(0, 8).map((x) => `${x.s} ${x.who} (${x.role}) ${fmt.big(x.value, true)} on ${x.d}`).join('; ')}.`);
  }

  // one company's insiders on its price chart
  let company = new URLSearchParams(location.search).get('t') || (rows.find((x) => myCos.has(x.s)) || rows[0] || {}).s;
  async function showCompany(t) {
    company = t;
    history.replaceState(null, '', '?t=' + t);
    const h = await PW.hist(t);
    const r = S.by[t];
    const trades = ((h && h.i) || []).filter((x) => x.kind === 'Buy' || x.kind === 'Sale');
    const host = el('div');
    const ix = new Map(D.map((d, i) => [d, i]));
    const start = Math.max(0, D.length - 253);
    const markers = trades.map((x) => {
      let i = ix.get(x.d);
      if (i == null) i = D.findIndex((d) => d > x.d);
      return i >= start ? { i: i - start, label: `${x.who} (${roleOf(x.rel)}) ${x.kind === 'Buy' ? 'bought' : 'sold'} ${fmt.big(x.value, true)} at ${fmt.price(x.price)}`, color: PW.css(x.kind === 'Buy' ? '--up' : '--down') } : null;
    }).filter(Boolean);
    const bought = trades.filter((x) => x.kind === 'Buy').reduce((a, x) => a + (x.value || 0), 0);
    const sold = trades.filter((x) => x.kind === 'Sale').reduce((a, x) => a + (x.value || 0), 0);
    companyCard.replaceChildren(el('a', { id: 'company', style: { position: 'relative', top: '-70px', display: 'block' } }),
      el('div', { class: 'card-head' }, el('h2', null, 'One company: ', r ? PW.tickerLink(t, `${t} · ${r.n}`) : t, ' ', PW.star(t)),
        el('div', { class: 'row' }, PW.picker(S, showCompany, { placeholder: 'another company' }), el('a', { class: 'btn small', href: sec(t), target: '_blank', rel: 'noopener noreferrer', text: 'SEC filings ↗' }))),
      el('div', { class: 'kpi-row', style: { marginBottom: '8px' } },
        el('div', null, el('div', { class: 'k', text: 'Insider buys' }), el('div', { class: 'v up', text: fmt.big(bought, true) })),
        el('div', null, el('div', { class: 'k', text: 'Insider sales' }), el('div', { class: 'v down', text: fmt.big(sold, true) })),
        el('div', null, el('div', { class: 'k', text: 'Trades' }), el('div', { class: 'v', text: String(trades.length) })),
        r ? el('div', null, el('div', { class: 'k', text: 'Insider ownership' }), el('div', { class: 'v', text: fmt.pct(r.insown, 1) })) : null),
      host,
      el('div', { class: 'note', text: 'Dots mark trades on the day they happened: green buys, red sales. Hover a dot’s day to see who traded.' }),
      trades.length ? PW.table(tradeCols.filter((c) => !['s', 'n'].includes(c.key)), trades.map((x) => ({ ...x, s: t, r: r || {}, role: roleOf(x.rel) })), { sort: 'd', limit: 40 })
        : el('div', { class: 'empty', text: 'No insider buys or sales in the last 12 months.' }));
    if (h && h.c) PW.drawn(() => PW.lineChart(host, { x: D.slice(start), height: 240, markers, legend: false, yFmt: (x) => '$' + fmt.num(x, x < 10 ? 2 : 0), tipFmt: (x) => '$' + fmt.price(x),
      series: [{ name: t, values: h.c.slice(start), color: PW.css('--series-1') }] }));
    notes.push(`Looking at ${t}: insiders bought ${fmt.big(bought, true)} and sold ${fmt.big(sold, true)} in the last 12 months (${trades.length} trades).`);
  }
  draw();
  if (company) showCompany(company);
  PW.claude.page = () => 'I am on the Insider trades page.\n' + notes.join('\n');
});
