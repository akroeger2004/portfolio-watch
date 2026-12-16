/* Market map: boxes sized by market value, grouped by sector, colored by the change over a period. */
PW.boot('map.html', async (main) => {
  const { el, fmt, isNum } = PW;
  const S = await PW.screener();
  const st = await PF.prime(S);
  const lt = st && st.lt;
  main.replaceChildren();

  const params = new URLSearchParams(location.search);
  let universe = params.get('u') || 'sp500';
  let period = params.get('p') || 'chg';
  const PERIODS = [['chg', '1 day'], ['pw', '1 week'], ['pm', '1 month'], ['pq', '3 months'], ['ph', '6 months'], ['pytd', 'YTD'], ['py', '1 year']];
  const LIMIT = { chg: 3, pw: 6, pm: 10, pq: 15, ph: 25, pytd: 30, py: 40 };
  const UNIVERSES = [['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['large', 'All over $10B'], ['etf', 'ETFs'], ['mine', 'What you own']];

  const legend = el('div', { class: 'map-legend' });
  const box = el('div', { class: 'map' });
  const sub = el('div', { class: 'sub' });
  const movers = el('div', { class: 'grid cols-2 section' });
  main.append(
    el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Market map' }), sub),
      el('div', { class: 'row' }, PW.seg(UNIVERSES, universe, (u) => { universe = u; update(); }), PW.seg(PERIODS, period, (p) => { period = p; update(); }))),
    el('section', { class: 'card' }, box, el('div', { class: 'row', style: { marginTop: '8px' } }, legend, el('span', { class: 'spacer' }),
      el('span', { class: 'muted small', text: 'Box size: market value (for “What you own”, your dollars). Click a box for details.' }))),
    movers);

  function pick() {
    if (universe === 'mine') {
      if (!lt) return [];
      return lt.companies.filter((c) => S.by[c.s]).slice(0, 250).map((c) => ({ r: S.by[c.s], size: c.value, group: S.by[c.s].sec || 'Other', mine: c }));
    }
    let rows = S.rows;
    if (universe === 'sp500') rows = rows.filter((r) => (r.idx || '').includes('S'));
    else if (universe === 'ndx') rows = rows.filter((r) => (r.idx || '').includes('N'));
    else if (universe === 'large') rows = rows.filter((r) => r.type === 'stock' && r.mcap >= 10e9);
    else if (universe === 'etf') rows = rows.filter((r) => r.type === 'etf' && r.mcap > 0).sort((a, b) => b.mcap - a.mcap).slice(0, 150);
    return rows.filter((r) => r.mcap > 0).map((r) => ({ r, size: r.mcap, group: universe === 'etf' ? groupEtf(r.ind) : r.sec || 'Other' }));
  }
  function groupEtf(cat) {
    const c = (cat || '').toLowerCase();
    if (/bond|treasury|government|corporate|muni|ultrashort|short-term|inflation|high yield|bank loan/.test(c)) return 'Bonds';
    if (/foreign|world|emerging|europe|japan|china|india|international|pacific|latin|global/.test(c)) return 'International';
    if (/commodit|gold|silver|precious|energy limited|oil|natural gas|digital|bitcoin/.test(c)) return 'Commodities and crypto';
    if (/trading|leveraged|inverse|volatility/.test(c)) return 'Leveraged and inverse';
    if (/large|mid|small|blend|growth|value|derivative income|options/.test(c)) return 'US stock funds';
    return 'Sector and other';
  }

  function draw() {
    const items = pick();
    const W = box.clientWidth || 1000;
    const H = Math.max(460, Math.min(820, Math.round(W * 0.56)));
    box.style.height = H + 'px';
    const groups = new Map();
    items.forEach((it) => { const g = groups.get(it.group) || []; g.push(it); groups.set(it.group, g); });
    const glist = [...groups.entries()].map(([name, list]) => ({ name, list: list.sort((a, b) => b.size - a.size), total: list.reduce((a, b) => a + b.size, 0) }))
      .sort((a, b) => b.total - a.total);
    const grects = PW.squarify(glist.map((g) => g.total), 0, 0, W, H);
    const limit = LIMIT[period];
    const nodes = [];
    glist.forEach((g, gi) => {
      const R = grects[gi];
      const head = R.w > 60 && R.h > 40 ? 16 : 0;
      const sec = el('div', { class: 'sector', style: { left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' } },
        head ? el('div', { class: 'sector-label', text: g.name }) : null);
      const rects = PW.squarify(g.list.map((it) => it.size), 0, head, R.w, R.h - head);
      g.list.forEach((it, i) => {
        const b = rects[i];
        if (b.w < 1 || b.h < 1) return;
        const v = it.r[period];
        const area = b.w * b.h;
        const fs = Math.max(8, Math.min(30, Math.sqrt(area) / 5));
        const showT = b.w > 22 && b.h > 13;
        const showP = b.w > 40 && b.h > 30;
        const t = el('a', { class: 'tile-m', href: 'stock.html?t=' + encodeURIComponent(it.r.t), style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: PW.heat(v, limit) } },
          showT ? el('span', { class: 'tk', style: { fontSize: fs + 'px' }, text: it.r.t }) : null,
          showP ? el('span', { class: 'pc', style: { fontSize: Math.max(9, fs * 0.55) + 'px' }, text: fmt.signedPct(v) }) : null);
        t.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${it.r.t} · ${it.r.n}` }),
          el('div', { class: 'muted small', style: { marginBottom: '4px' }, text: it.r.type === 'etf' ? it.r.ind : `${it.r.sec} · ${it.r.ind}` }),
          PW.tipRow(PERIODS.find((p) => p[0] === period)[1], fmt.signedPct(v)), PW.tipRow('Price', fmt.price(it.r.price)),
          PW.tipRow(it.mine ? 'Your money in it' : it.r.type === 'etf' ? 'Assets' : 'Market cap', it.mine ? fmt.money(it.mine.value) : fmt.big(it.r.mcap, true)),
          it.mine ? PW.tipRow('Through', Object.keys(it.mine.via).join(', ')) : null));
        t.addEventListener('pointerleave', PW.untip);
        sec.append(t);
      });
      nodes.push(sec);
    });
    box.replaceChildren(...nodes);
    if (!items.length) box.append(el('div', { class: 'empty', text: universe === 'mine' ? 'Add your holdings on the Portfolio page to see this map.' : 'No data.' }));
    legend.replaceChildren(...[-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1].map((k) => el('span', { style: { background: PW.heat(k * limit, limit) }, text: fmt.signedPct(k * limit, k === 0 ? 0 : 1) })));
    // movers in this universe
    const withV = items.filter((it) => isNum(it.r[period]));
    const top = withV.slice().sort((a, b) => b.r[period] - a.r[period]);
    const list = (title, arr) => el('section', { class: 'card' }, el('h2', { text: title }),
      PW.bars(arr.slice(0, 10).map((it) => ({ label: `${it.r.t} · ${it.r.n}`, value: it.r[period], href: 'stock.html?t=' + it.r.t }))));
    movers.replaceChildren(list('Biggest gains', top), list('Biggest losses', top.slice().reverse()));
    const label = UNIVERSES.find((u) => u[0] === universe)[1], plabel = PERIODS.find((p) => p[0] === period)[1];
    const up = withV.filter((it) => it.r[period] > 0).length;
    sub.textContent = `${label}, ${plabel}: ${fmt.int(up)} up, ${fmt.int(withV.length - up)} down · prices as of the ${fmt.dateLong(S.asof)} close`;
    PW.claude.page = () => {
      const bySector = glist.map((g) => {
        const w = g.list.reduce((a, it) => a + (isNum(it.r[period]) ? it.size * it.r[period] : 0), 0) / (g.total || 1);
        return `${g.name} ${fmt.signedPct(w)}`;
      });
      return `I am on the Market map (${label}, ${plabel}, as of ${S.asof}). ${up} up, ${withV.length - up} down. Size-weighted change by sector: ${bySector.join(', ')}. ` +
        `Biggest gains: ${top.slice(0, 8).map((it) => `${it.r.t} ${fmt.signedPct(it.r[period])}`).join(', ')}. Biggest losses: ${top.slice(-8).reverse().map((it) => `${it.r.t} ${fmt.signedPct(it.r[period])}`).join(', ')}.`;
    };
  }
  function update() {
    history.replaceState(null, '', `?u=${universe}&p=${period}`);
    draw();
  }
  PW.drawn(draw);
});
