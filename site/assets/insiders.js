/* Insider trades: open-market buys and sales by officers, directors and big holders (SEC Form 4, via Yahoo). */
PW.boot('insiders.html', async (main) => {
  const { el, fmt, isNum } = PW;
  const [S, feed] = await Promise.all([PW.screener(), PW.json('insiders.json')]);
  const st = await PF.prime(S);
  const myCos = new Set(st && st.lt ? st.lt.companies.slice(0, 60).map((c) => c.s) : []);
  const held = new Set(st && st.v ? st.v.rows.map((r) => r.s) : []);
  const rows = feed.rows.map(([s, d, who, rel, kind, shares, value, price]) => ({ s, d, who, rel, kind, shares, value, price, r: S.by[s] }))
    .filter((x) => x.r);
  const today = PW.todayISO();

  let scope = 'all', kind = 'Buy', minV = 0;
  main.replaceChildren(el('div', { class: 'page-head' },
    el('div', null, el('h1', { text: 'Insider trades' }),
      el('div', { class: 'sub', text: `Open-market buys and sales reported on SEC Form 4 since ${fmt.dateLong(feed.since)}. Each company is rechecked about once a week, so the newest trades can lag by a few days.` })),
    el('div', { class: 'row' },
      PW.seg([['all', 'All stocks'], ['sp', 'S&P 500'], ['mine', 'Your companies']], scope, (x) => { scope = x; draw(); }),
      PW.seg([['Buy', 'Buys'], ['Sale', 'Sales'], ['both', 'Both']], kind, (x) => { kind = x; draw(); }),
      (() => {
        const sel = el('select', { 'aria-label': 'Minimum value' }, [[0, 'Any size'], [1e5, '$100K+'], [1e6, '$1M+'], [1e7, '$10M+']].map(([v, l]) => el('option', { value: v, text: l })));
        sel.addEventListener('change', () => { minV = +sel.value; draw(); });
        return sel;
      })())));
  const clusterCard = el('section', { class: 'card' });
  const grid = el('div', { class: 'grid cols-2 section' });
  const latestCard = el('section', { class: 'card section' });
  main.append(clusterCard, grid, latestCard);
  const notes = [];

  function inScope(x) {
    if (scope === 'sp') return (x.r.idx || '').includes('S');
    if (scope === 'mine') return myCos.has(x.s) || held.has(x.s);
    return true;
  }
  const tradeCols = [
    { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) },
    { key: 's', label: 'Ticker', fmt: (x) => PW.tickerLink(x.s) },
    { key: 'n', label: 'Company', cls: 'name', sort: (x) => x.r.n, fmt: (x) => x.r.n },
    { key: 'who', label: 'Insider', cls: 'name' },
    { key: 'rel', label: 'Role', cls: 'name muted' },
    { key: 'kind', label: 'Trade', fmt: (x) => el('span', { class: 'pill ' + (x.kind === 'Buy' ? 'up' : 'down'), text: x.kind }) },
    { key: 'shares', label: 'Shares', num: true, fmt: (x) => fmt.int(x.shares) },
    { key: 'price', label: 'Price', num: true, fmt: (x) => fmt.price(x.price) },
    { key: 'value', label: 'Value', num: true, fmt: (x) => fmt.big(x.value, true) },
    { key: 'since', label: 'Stock since', num: true, title: 'Change from the trade price to the latest close', sort: (x) => since(x), fmt: (x) => PW.signed(since(x), fmt.signedPct, 1) },
  ];
  const since = (x) => (isNum(x.price) && x.price > 0 && isNum(x.r.price) ? (x.r.price / x.price - 1) * 100 : null);

  function draw() {
    const base = rows.filter((x) => inScope(x) && (!minV || (x.value || 0) >= minV));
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
      { key: 's', label: 'Ticker', fmt: (c) => PW.tickerLink(c.s) }, { key: 'n', label: 'Company', cls: 'name', sort: (c) => c.r.n, fmt: (c) => c.r.n },
      { key: 'who', label: 'Insiders', num: true, sort: (c) => c.who.size, fmt: (c) => String(c.who.size) },
      { key: 'value', label: 'Total bought', num: true, fmt: (c) => fmt.big(c.value, true) }, { key: 'last', label: 'Latest', fmt: (c) => fmt.date(c.last) },
      { key: 'mcap', label: 'Market cap', num: true, sort: (c) => c.r.mcap, fmt: (c) => fmt.big(c.r.mcap, true) },
      { key: 'chg', label: '1 month', num: true, sort: (c) => c.r.pm, fmt: (c) => PW.signed(c.r.pm, fmt.signedPct, 1) },
    ], clusters, { sort: 'who', limit: 25, empty: 'No cluster buys in this group.' }));
    const buys = base.filter((x) => x.kind === 'Buy').sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 15);
    const sales = base.filter((x) => x.kind === 'Sale').sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 15);
    const small = tradeCols.filter((c) => ['d', 's', 'who', 'value', 'since'].includes(c.key));
    grid.replaceChildren(
      el('section', { class: 'card' }, el('h2', { text: 'Biggest buys' }), PW.table(small, buys, { sort: 'value', empty: 'None.' })),
      el('section', { class: 'card' }, el('h2', { text: 'Biggest sales' }), PW.table(small, sales, { sort: 'value', empty: 'None.' })));
    const latest = base.filter((x) => kind === 'both' || x.kind === kind);
    latestCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'Latest trades' }), el('span', { class: 'muted small', text: `${fmt.int(latest.length)} trades` })),
      PW.table(tradeCols, latest, { sort: 'd', limit: 300, maxHeight: '640px', rowClass: (x) => (held.has(x.s) ? 'mine' : null), empty: 'No trades in this group.' }));
    notes.length = 0;
    notes.push(`Cluster buys (last 30 days): ${clusters.slice(0, 10).map((c) => `${c.s} (${c.who.size} insiders, ${fmt.big(c.value, true)})`).join(', ') || 'none'}.`,
      `Biggest buys: ${buys.slice(0, 8).map((x) => `${x.s} ${x.who} ${fmt.big(x.value, true)} on ${x.d}`).join('; ')}.`,
      `Biggest sales: ${sales.slice(0, 8).map((x) => `${x.s} ${x.who} ${fmt.big(x.value, true)} on ${x.d}`).join('; ')}.`);
  }
  draw();
  PW.claude.page = () => 'I am on the Insider trades page.\n' + notes.join('\n');
});
