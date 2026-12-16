/* Market page: Fear & Greed, the major gauges, sector rotation, breadth, Treasury yields and industry groups. */
PW.boot('market.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, M, fg] = await Promise.all([PW.screener(), PW.json('market.json'), PW.optional('feargreed.json')]);
  PF.prime(S);
  main.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Market' }),
    el('div', { class: 'sub', text: `As of the ${fmt.dateLong(M.asof)} close` }))));
  const notes = [];

  // ---------- Fear & Greed ----------
  if (fg) {
    const card = el('section', { class: 'card' });
    const histBox = el('div');
    const after = el('div');
    card.append(el('div', { class: 'card-head' }, el('h2', { text: 'Fear & Greed Index' }),
      el('span', { class: 'muted small' }, 'From CNN, updated ', fg.time ? new Date(fg.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : fg.fetched,
        fg.stale ? el('span', { class: 'pill warn', style: { marginLeft: '6px' }, text: 'Could not refresh; showing the last reading' }) : null)),
      el('div', { class: 'fg-wrap' },
        el('div', null, el('div', { style: { display: 'flex', justifyContent: 'center' } }, PW.gauge(fg.score, 280)),
          el('div', { class: 'fg-score', text: fmt.num(fg.score, 0) }), el('div', { class: 'fg-rating', text: fg.rating }),
          el('div', { class: 'fg-key', text: '0-25 extreme fear · 25-45 fear · 45-55 neutral · 55-75 greed · 75-100 extreme greed' }),
          el('div', { class: 'fg-prev' }, [['close', 'Last close'], ['1_week', 'Week ago'], ['1_month', 'Month ago'], ['1_year', 'Year ago']].map(([k, l]) =>
            el('div', null, el('div', { class: 'muted small', text: l }), el('div', { class: 'v', text: fmt.num(fg.previous[k], 0) }))))),
        el('div', null, histBox, after)));
    main.append(card);
    PW.drawn(() => PW.lineChart(histBox, {
      x: fg.history.map((h) => h[0]), height: 230, yMin: 0, yMax: 100, ticks: 4, yFmt: (v) => fmt.num(v, 0),
      series: [{ name: 'Fear & Greed', values: fg.history.map((h) => h[1]), color: PW.css('--series-1') }],
      label: 'Fear and Greed history',
    }));
    // what the S&P 500 did after similar readings (only the history we have)
    const spy = M.spy, ix = new Map(spy.dates.map((d, i) => [d, i]));
    const band = fg.score <= 25 ? [0, 25] : fg.score < 45 ? [25, 45] : fg.score <= 55 ? [45, 55] : fg.score < 75 ? [55, 75] : [75, 101];
    const fwd = (k) => {
      const outs = [];
      let lastI = -99;
      fg.history.forEach(([d, s]) => {
        const i = ix.get(d);
        if (i == null || s < band[0] || s >= band[1] || i + k >= spy.c.length) return;
        if (i - lastI < 5) return; // one reading a week, so a long streak is not counted many times
        lastI = i;
        if (isNum(spy.c[i]) && isNum(spy.c[i + k])) outs.push((spy.c[i + k] / spy.c[i] - 1) * 100);
      });
      return outs;
    };
    const rows = [[21, '1 month later'], [63, '3 months later']].map(([k, label]) => {
      const o = fwd(k);
      const med = o.length ? o.slice().sort((a, b) => a - b)[Math.floor(o.length / 2)] : null;
      return { label, n: o.length, up: o.length ? (o.filter((x) => x > 0).length / o.length) * 100 : null, med };
    });
    after.append(el('h3', { style: { margin: '10px 0 6px' }, text: `After past readings in this zone (${band[0]}-${Math.min(band[1], 100)})` }),
      PW.table([{ key: 'label', label: 'S&P 500 (SPY)' }, { key: 'n', label: 'Times', num: true },
        { key: 'up', label: 'Higher', num: true, fmt: (r) => fmt.pct(r.up, 0) }, { key: 'med', label: 'Median change', num: true, fmt: (r) => signed(r.med, fmt.signedPct, 1) }], rows),
      el('div', { class: 'note', text: `Based only on the ${Math.round(fg.history.length / 252 * 10) / 10} years of readings here, sampled about once a week. A small sample: a pattern, not a forecast.` }));
    const parts = el('div', { class: 'fg-parts', style: { marginTop: '14px' } });
    fg.parts.forEach((p) => {
      const sp = el('div', { style: { marginTop: '6px' } });
      parts.append(el('div', { class: 'fg-part' }, el('div', { class: 'h' }, el('span', { text: p.name }), el('span', { class: 'pill ' + (p.score < 45 ? 'down' : p.score > 55 ? 'up' : ''), text: `${fmt.num(p.score, 0)} · ${p.rating}` })),
        el('div', { class: 'muted small', text: p.about }), sp));
      PW.drawn(() => PW.lineChart(sp, { x: p.data.map((d) => d[0]), height: 90, yWidth: 44, ticks: 2, legend: false,
        yFmt: (v) => (Math.abs(v) >= 1000 ? fmt.int(v) : fmt.num(v, Math.abs(v) < 10 ? 2 : 0)), series: [{ name: p.name, values: p.data.map((d) => d[1]), color: PW.css('--ink-3'), width: 1.5 }] }));
    });
    card.append(el('h3', { style: { marginTop: '16px' }, text: 'The seven parts' }), parts);
    notes.push(`CNN Fear & Greed ${fmt.num(fg.score, 0)} (${fg.rating}); week ago ${fmt.num(fg.previous['1_week'], 0)}, month ago ${fmt.num(fg.previous['1_month'], 0)}. Parts: ` +
      fg.parts.map((p) => `${p.name} ${fmt.num(p.score, 0)} (${p.rating})`).join(', ') + '.');
  }

  // ---------- gauges ----------
  const gcard = el('section', { class: 'card section' }, el('h2', { text: 'Markets' }));
  const gt = el('div', { class: 'tiles' });
  M.gauges.forEach((g) => {
    const isYield = g.s === '^TNX';
    gt.append(el('div', { class: 'tile' }, el('div', { class: 'label', text: g.name }),
      el('div', { class: 'row', style: { justifyContent: 'space-between' } },
        el('div', { class: 'value', style: { fontSize: '19px' }, text: isYield ? fmt.num(g.price, 2) + '%' : fmt.price(g.price) }), PW.spark(g.spark, 80, 26)),
      el('div', { class: 'delta' }, signed(g.chg), el('span', { class: 'muted small' }, ' today · YTD ', signed(g.pytd, fmt.signedPct, 1)))));
  });
  gcard.append(gt);
  main.append(gcard);
  notes.push('Markets today: ' + M.gauges.map((g) => `${g.name} ${fmt.signedPct(g.chg)}`).join(', ') + '.');

  // ---------- sectors and rotation ----------
  const grid = el('div', { class: 'grid cols-2 section' });
  let sp = 'pm';
  const secBars = el('div');
  const secCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Sectors' }),
    PW.seg([['chg', '1D'], ['pw', '1W'], ['pm', '1M'], ['pq', '3M'], ['pytd', 'YTD'], ['py', '1Y']], sp, (x) => { sp = x; drawSec(); })), secBars,
    el('div', { class: 'note', text: 'Sector ETFs (XLK, XLF, …). Click a sector to see its stocks in the screener.' }));
  function drawSec() {
    const rows = M.sectors.slice().sort((a, b) => (b[sp] ?? -1e9) - (a[sp] ?? -1e9));
    secBars.replaceChildren(PW.bars(rows.map((s) => ({ label: `${s.name} (${s.etf})`, value: s[sp], href: 'screener.html#f=' + encodeURIComponent('sec:' + s.name) + '&v=performance' }))));
  }
  drawSec();
  const rotBox = el('div');
  const rotCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Sector rotation' }),
    el('span', { class: 'muted small', text: 'Last 5 weeks, each sector against the S&P 500' })), rotBox,
    el('div', { class: 'note', text: 'Right of center: the sector beat the S&P 500 over the last 13 weeks. Above center: its lead grew over the last 4 weeks. Sectors tend to circle clockwise: improving, leading, weakening, lagging.' }));
  grid.append(secCard, rotCard);
  main.append(grid);
  PW.drawn(() => drawRotation(rotBox, M.sectors));
  notes.push('Sector ETFs 1 month: ' + M.sectors.map((s) => `${s.name} ${fmt.signedPct(s.pm, 1)}`).join(', ') + '.');

  // ---------- breadth ----------
  const b = M.breadth;
  const bgrid = el('div', { class: 'grid cols-2 section' });
  const aboveBox = el('div'), hlBox = el('div');
  let bu = 'sp500';
  const bstats = el('div', { class: 'tiles compact', style: { marginBottom: '10px' } });
  const bcard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Market breadth' }),
    PW.seg([['sp500', 'S&P 500'], ['all', 'All over $300M']], bu, (x) => { bu = x; drawBreadth(); })), bstats, aboveBox,
    el('div', { class: 'note', text: 'Share of stocks trading above their 50- and 200-day averages. A rising index with falling breadth means fewer stocks are carrying it.' }));
  const hlcard = el('section', { class: 'card' }, el('h2', { text: 'New 52-week highs and lows' }), hlBox,
    el('div', { class: 'note', text: 'Count of stocks closing at a new one-year high (up) or low (down) each day.' }));
  bgrid.append(bcard, hlcard);
  main.append(bgrid);
  function drawBreadth() {
    const d = b[bu];
    const last = d.above50.length - 1;
    bstats.replaceChildren(
      stat('Above 50-day', fmt.pct(d.above50[last], 0)), stat('Above 200-day', fmt.pct(d.above200[last], 0)),
      stat('Up / down today', `${fmt.int(d.adv[last])} / ${fmt.int(d.dec[last])}`), stat('New highs / lows', `${fmt.int(d.highs[last])} / ${fmt.int(d.lows[last])}`));
    PW.lineChart(aboveBox, { x: b.dates, height: 200, yMin: 0, yMax: 100, ticks: 4, yFmt: (v) => fmt.num(v, 0) + '%',
      series: [{ name: 'Above 50-day', values: d.above50, color: PW.css('--series-1') }, { name: 'Above 200-day', values: d.above200, color: PW.css('--series-2') }] });
    PW.lineChart(hlBox, { x: b.dates, height: 252, yFmt: (v) => fmt.int(v), zero: true, tipFmt: (v) => fmt.int(Math.abs(v)),
      series: [{ name: 'New highs', values: d.highs, color: PW.css('--up') }, { name: 'New lows (shown below zero)', values: d.lows.map((x) => -x), color: PW.css('--down') }] });
  }
  const stat = (label, value) => el('div', { class: 'tile' }, el('div', { class: 'label', text: label }), el('div', { class: 'value', style: { fontSize: '20px' }, text: value }));
  PW.drawn(drawBreadth);
  {
    const d = b.sp500, l = d.above50.length - 1;
    notes.push(`S&P 500 breadth: ${fmt.pct(d.above50[l], 0)} above 50-day, ${fmt.pct(d.above200[l], 0)} above 200-day; ${d.highs[l]} new highs, ${d.lows[l]} new lows today.`);
  }

  // ---------- yields ----------
  const ygrid = el('div', { class: 'grid cols-2 section' });
  const curveBox = el('div'), spreadBox = el('div');
  ygrid.append(
    el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Treasury yield curve' }), el('span', { class: 'muted small', text: 'FRED' })), curveBox,
      el('div', { class: 'note', text: 'Yields by maturity today, a month ago and a year ago. When short yields sit above long ones (inverted), markets expect rate cuts, often because of slowing growth.' })),
    el('section', { class: 'card' }, el('h2', { text: 'Rates and credit' }), spreadBox,
      el('div', { class: 'note', text: 'The high-yield spread is the extra yield on junk bonds over Treasuries. It widens when investors worry about defaults.' })));
  main.append(ygrid);
  PW.drawn(() => drawCurve(curveBox));
  PW.drawn(() => {
    const keys = ['DGS10', 'DGS2', 'DFF', 'BAMLH0A0HYM2'].filter((k) => M.fred[k]);
    const dates = [...new Set(keys.flatMap((k) => M.fred[k].map((p) => p[0])))].sort().slice(-500);
    const val = (k) => { const m = new Map(M.fred[k]); let last = null; return dates.map((d) => (m.has(d) ? (last = m.get(d)) : last)); };
    const colors = [PW.css('--series-1'), PW.css('--series-2'), PW.css('--series-3'), PW.css('--ink-3')];
    PW.lineChart(spreadBox, { x: dates, height: 240, yFmt: (v) => fmt.num(v, 1) + '%', tipFmt: (v) => fmt.num(v, 2) + '%',
      series: keys.map((k, i) => ({ name: M.fredNames[k], values: val(k), color: colors[i] })) });
  });
  {
    const lastOf = (k) => (M.fred[k] && M.fred[k].length ? M.fred[k][M.fred[k].length - 1][1] : null);
    notes.push(`Yields: 2-year ${fmt.num(lastOf('DGS2'), 2)}%, 10-year ${fmt.num(lastOf('DGS10'), 2)}%, 10y minus 2y ${fmt.num(lastOf('T10Y2Y'), 2)}, fed funds ${fmt.num(lastOf('DFF'), 2)}%, high-yield spread ${fmt.num(lastOf('BAMLH0A0HYM2'), 2)}.`);
  }

  // ---------- industry groups ----------
  const groups = new Map();
  S.rows.filter((r) => r.type === 'stock' && r.mcap > 3e8 && r.ind).forEach((r) => {
    const g = groups.get(r.ind) || { name: r.ind, sec: r.sec, n: 0, cap: 0, sums: {} };
    g.n++; g.cap += r.mcap;
    ['chg', 'pw', 'pm', 'pq', 'pytd', 'py'].forEach((k) => { if (isNum(r[k])) { g.sums[k] = (g.sums[k] || 0) + r[k] * r.mcap; g.sums[k + 'w'] = (g.sums[k + 'w'] || 0) + r.mcap; } });
    groups.set(r.ind, g);
  });
  const glist = [...groups.values()].filter((g) => g.n >= 3).map((g) => {
    const o = { name: g.name, sec: g.sec, n: g.n, cap: g.cap };
    ['chg', 'pw', 'pm', 'pq', 'pytd', 'py'].forEach((k) => { o[k] = g.sums[k + 'w'] ? g.sums[k] / g.sums[k + 'w'] : null; });
    return o;
  });
  const pcol = (k, label) => ({ key: k, label, num: true, fmt: (r) => signed(r[k], fmt.signedPct, 1) });
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Industry groups' }),
    el('span', { class: 'muted small', text: `${glist.length} industries with 3+ stocks over $300M, weighted by market cap. Click a column to sort.` })),
  PW.table([
    { key: 'name', label: 'Industry', fmt: (r) => el('a', { href: 'screener.html#f=' + encodeURIComponent('ind:' + r.name) + '&v=performance', text: r.name }) },
    { key: 'sec', label: 'Sector', cls: 'muted' }, { key: 'n', label: 'Stocks', num: true }, { key: 'cap', label: 'Market cap', num: true, fmt: (r) => fmt.big(r.cap, true) },
    pcol('chg', 'Today'), pcol('pw', '1W'), pcol('pm', '1M'), pcol('pq', '3M'), pcol('pytd', 'YTD'), pcol('py', '1Y'),
  ], glist, { sort: 'pm', maxHeight: '520px' })));

  PW.claude.page = () => 'I am on the Market page.\n' + notes.join('\n');
  PF.setMarket && notes.length && PF.setMarket(notes.slice(0, 2).join(' '));

  // ---------- drawing helpers ----------
  function drawRotation(host, sectors) {
    host.replaceChildren();
    host.classList.add('chart');
    const W = Math.max(host.clientWidth, 300), H = 360, m = 30;
    const pts = sectors.flatMap((s) => s.rotation.slice(-5));
    if (!pts.length) { host.append(el('div', { class: 'empty', text: 'Not enough history yet.' })); return; }
    const xm = Math.max(2, ...pts.map((p) => Math.abs(p.x))) * 1.15, ym = Math.max(1, ...pts.map((p) => Math.abs(p.y))) * 1.15;
    const X = (x) => m + ((x + xm) / (2 * xm)) * (W - 2 * m), Y = (y) => m + ((ym - y) / (2 * ym)) * (H - 2 * m);
    const s = PW.svg('svg', { width: W, height: H, role: 'img', 'aria-label': 'Sector rotation chart' });
    const quad = [['Leading', 1, 1, '--up-fill'], ['Weakening', 1, -1, '--warn'], ['Lagging', -1, -1, '--down-fill'], ['Improving', -1, 1, '--series-1']];
    quad.forEach(([name, qx, qy, c]) => {
      const x0 = qx > 0 ? X(0) : m, y0 = qy > 0 ? m : Y(0);
      s.append(PW.svg('rect', { x: x0, y: y0, width: (W - 2 * m) / 2, height: (H - 2 * m) / 2, fill: PW.css(c), opacity: 0.06 }));
      s.append(PW.svg('text', { x: qx > 0 ? W - m - 4 : m + 4, y: qy > 0 ? m + 14 : H - m - 6, 'text-anchor': qx > 0 ? 'end' : 'start', 'font-weight': 700, fill: PW.css(c), text: name }));
    });
    s.append(PW.svg('line', { x1: X(0), x2: X(0), y1: m, y2: H - m, stroke: PW.css('--axis') }), PW.svg('line', { x1: m, x2: W - m, y1: Y(0), y2: Y(0), stroke: PW.css('--axis') }));
    s.append(PW.svg('text', { x: W - m, y: H - 10, 'text-anchor': 'end', text: 'Beating the S&P 500 →' }), PW.svg('text', { x: m, y: H - 10, text: '← Trailing it' }),
      PW.svg('text', { x: X(0), y: m - 10, 'text-anchor': 'middle', text: '↑ Lead growing' }));
    sectors.forEach((sec) => {
      const r = sec.rotation.slice(-5);
      if (!r.length) return;
      s.append(PW.svg('polyline', { points: r.map((p) => `${X(p.x)},${Y(p.y)}`).join(' '), fill: 'none', stroke: PW.css('--ink-3'), 'stroke-width': 1.2, opacity: 0.45 }));
      r.slice(0, -1).forEach((p) => s.append(PW.svg('circle', { cx: X(p.x), cy: Y(p.y), r: 2, fill: PW.css('--ink-3') })));
      const last = r[r.length - 1];
      const q = last.x >= 0 ? (last.y >= 0 ? '--up-fill' : '--warn') : (last.y >= 0 ? '--series-1' : '--down-fill');
      s.append(PW.svg('circle', { cx: X(last.x), cy: Y(last.y), r: 5, fill: PW.css(q), stroke: PW.css('--surface'), 'stroke-width': 2 }));
      s.append(PW.svg('text', { x: X(last.x) + 7, y: Y(last.y) + 4, 'font-weight': 700, fill: PW.css('--ink'), text: sec.etf }));
      const hit = PW.svg('circle', { cx: X(last.x), cy: Y(last.y), r: 13, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${sec.name} (${sec.etf})` }),
        PW.tipRow('Against the S&P 500, 13 weeks', fmt.signedPct(last.x, 1)), PW.tipRow('Change in that, 4 weeks', fmt.signedPct(last.y, 1)), PW.tipRow('1 month', fmt.signedPct(sec.pm, 1))));
      hit.addEventListener('pointerleave', PW.untip);
      s.append(hit);
    });
    host.append(s);
  }

  function drawCurve(host) {
    const ids = M.curveIds.filter((k) => M.fred[k] && M.fred[k].length);
    const labels = ids.map((k) => M.fredNames[k].replace(' months', 'M').replace(' month', 'M').replace(' years', 'Y').replace(' year', 'Y'));
    const at = (k, back) => {
      const pts = M.fred[k];
      if (!back) return pts[pts.length - 1][1];
      const target = PW.addDays(pts[pts.length - 1][0], -back);
      const p = pts.filter((x) => x[0] <= target).pop();
      return p ? p[1] : null;
    };
    const series = [[0, 'Today', PW.css('--series-1'), 2], [30, '1 month ago', PW.css('--series-2'), 1.5], [365, '1 year ago', PW.css('--ink-3'), 1.5]]
      .map(([back, name, color, width]) => ({ name, color, width, values: ids.map((k) => at(k, back)) }));
    PW.lineChart(host, { x: labels, xFmt: (d) => d, tipHead: (d) => d + ' Treasury', height: 240, yFmt: (v) => fmt.num(v, 1) + '%', tipFmt: (v) => fmt.num(v, 2) + '%', series, label: 'Treasury yield curve' });
  }
});
