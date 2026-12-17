/* Market page: Fear & Greed, the major gauges, sector rotation, breadth, Treasury yields and industry groups. */
PW.boot('market.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, M, fg, cal] = await Promise.all([PW.screener(), PW.json('market.json'), PW.optional('feargreed.json'), PW.optional('calendar.json')]);
  PF.prime(S);
  main.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Market' }),
    el('div', { class: 'sub', text: `As of the ${fmt.dateLong(M.asof)} close` })),
  el('div', { class: 'row' }, ['Findings', 'Fear & Greed', 'Markets', 'Sectors', 'Breadth', 'Rates', 'Economy', 'Earnings season', 'Valuations', 'Industries'].map((x) =>
    el('a', { class: 'chip', href: '#' + x.toLowerCase().replace(/[^a-z]+/g, '-'), text: x })))));
  const notes = [];
  const anchor = (id) => el('a', { id, style: { position: 'relative', top: '-70px', display: 'block' } });
  main.append(anchor('findings'), marketFindings());
  main.append(anchor('fear-greed'));

  // ---------- Fear & Greed ----------
  if (fg) {
    const card = el('section', { class: 'card' });
    const histBox = el('div');
    const after = el('div');
    const zones = el('div');
    let fgRange = '252';
    const fgFull = PW.liveBtn('fg', { name: 'CNN Fear & Greed Index', label: 'FULL SCREEN', local: (host) => PW.lineChart(host, { x: fg.history.map((h) => h[0]), height: host.clientHeight - 10, yMin: 0, yMax: 100, ticks: 4, yFmt: (v) => fmt.num(v, 0),
      series: [{ name: 'Fear & Greed', values: fg.history.map((h) => h[1]), color: PW.css('--series-1') }] }) });
    card.append(el('div', { class: 'card-head' }, el('div', { class: 'row' }, el('h2', { text: 'Fear & Greed Index' }), fgFull),
      el('span', { class: 'muted small' }, 'From CNN, updated ', fg.time ? new Date(fg.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : fg.fetched,
        fg.stale ? el('span', { class: 'pill warn', style: { marginLeft: '6px' }, text: 'Could not refresh; showing the last reading' }) : null)),
      el('div', { class: 'fg-wrap' },
        el('div', null, el('div', { style: { display: 'flex', justifyContent: 'center' } }, PW.gauge(fg.score, 280)),
          el('div', { class: 'fg-score', text: fmt.num(fg.score, 0) }), el('div', { class: 'fg-rating', text: fg.rating }),
          el('div', { class: 'fg-key', text: '0-25 extreme fear · 25-45 fear · 45-55 neutral · 55-75 greed · 75-100 extreme greed' }),
          el('div', { class: 'fg-prev' }, [['close', 'Last close'], ['1_week', 'Week ago'], ['1_month', 'Month ago'], ['1_year', 'Year ago']].map(([k, l]) =>
            el('div', null, el('div', { class: 'muted small', text: l }), el('div', { class: 'v', text: fmt.num(fg.previous[k], 0) }))))),
        el('div', null, el('div', { class: 'row', style: { justifyContent: 'flex-end', marginBottom: '4px' } }, PW.seg([['63', '3M'], ['126', '6M'], ['252', '1Y'], ['all', 'All']], fgRange, (x) => { fgRange = x; drawFg(); })),
          histBox, zones, after)));
    main.append(card);
    PW.drawn(drawFg);
    function drawFg() {
      const hist = fgRange === 'all' ? fg.history : fg.history.slice(-(+fgRange));
      PW.lineChart(histBox, {
        x: hist.map((h) => h[0]), height: 230, yMin: 0, yMax: 100, ticks: 4, yFmt: (v) => fmt.num(v, 0),
        series: [{ name: 'Fear & Greed', values: hist.map((h) => h[1]), color: PW.css('--series-1') }],
        label: 'Fear and Greed history',
      });
      const bands = [['Extreme fear', 0, 25], ['Fear', 25, 45], ['Neutral', 45, 55], ['Greed', 55, 75], ['Extreme greed', 75, 101]];
      const share = bands.map(([n, a, b]) => [n, (hist.filter((h) => h[1] >= a && h[1] < b).length / (hist.length || 1)) * 100]);
      const zoneOf = (x) => bands.findIndex(([, a, b]) => x >= a && x < b);
      const cur = zoneOf(fg.score);
      let streak = 0;
      for (let i = fg.history.length - 1; i >= 0 && zoneOf(fg.history[i][1]) === cur; i--) streak++;
      zones.replaceChildren(el('div', { class: 'small', style: { marginTop: '6px' } },
        el('b', { text: `${streak} reading${streak === 1 ? '' : 's'} in a row in ${bands[cur][0].toLowerCase()}. ` }),
        'Time spent in each zone over this range: ', share.map(([n, x], i) => el('span', { style: { marginRight: '10px' } }, `${n} ${fmt.pct(x, 0)}${i < share.length - 1 ? '' : ''}`))));
    }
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
      const PART_LIVE = { market_momentum_sp500: '^GSPC', market_volatility_vix: '^VIX', junk_bond_demand: 'BAMLH0A0HYM2', stock_price_strength: 'S5FI' };
      parts.append(el('div', { class: 'fg-part' }, el('div', { class: 'h' }, el('span', { text: p.name }), PART_LIVE[p.key] ? PW.liveBtn(PART_LIVE[p.key]) : null, el('span', { class: 'pill ' + (p.score < 45 ? 'down' : p.score > 55 ? 'up' : ''), text: `${fmt.num(p.score, 0)} · ${p.rating}` })),
        el('div', { class: 'muted small', text: p.about }), sp));
      PW.drawn(() => PW.lineChart(sp, { x: p.data.map((d) => d[0]), height: 90, yWidth: 44, ticks: 2, legend: false,
        yFmt: (v) => (Math.abs(v) >= 1000 ? fmt.int(v) : fmt.num(v, Math.abs(v) < 10 ? 2 : 0)), series: [{ name: p.name, values: p.data.map((d) => d[1]), color: PW.css('--ink-3'), width: 1.5 }] }));
    });
    card.append(el('h3', { style: { marginTop: '16px' }, text: 'The seven parts' }), parts);
    notes.push(`CNN Fear & Greed ${fmt.num(fg.score, 0)} (${fg.rating}); week ago ${fmt.num(fg.previous['1_week'], 0)}, month ago ${fmt.num(fg.previous['1_month'], 0)}. Parts: ` +
      fg.parts.map((p) => `${p.name} ${fmt.num(p.score, 0)} (${p.rating})`).join(', ') + '.');
  }

  main.append(anchor('markets'));
  // ---------- gauges ----------
  const gcard = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Markets' }), el('span', { class: 'muted small', text: 'Click any market for a live chart' })));
  const gt = el('div', { class: 'tiles' });
  M.gauges.forEach((g) => {
    const isYield = g.s === '^TNX';
    gt.append(el('div', { class: 'tile live-tile', role: 'button', tabindex: '0', title: `Open ${g.name} as a live chart`, onclick: () => PW.live(g.s, { name: g.name }), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); PW.live(g.s, { name: g.name }); } } },
      el('span', { class: 'live-tag' }, el('i'), 'LIVE'), el('div', { class: 'label', text: g.name }),
      el('div', { class: 'row', style: { justifyContent: 'space-between' } },
        el('div', { class: 'value', style: { fontSize: '19px' }, text: isYield ? fmt.num(g.price, 2) + '%' : fmt.price(g.price) }), PW.spark(g.spark, 80, 26)),
      el('div', { class: 'delta' }, signed(g.chg), el('span', { class: 'muted small' }, ' today · YTD ', signed(g.pytd, fmt.signedPct, 1)))));
  });
  gcard.append(gt);
  main.append(gcard);
  notes.push('Markets today: ' + M.gauges.map((g) => `${g.name} ${fmt.signedPct(g.chg)}`).join(', ') + '.');

  main.append(anchor('sectors'));
  // ---------- sectors and rotation ----------
  const grid = el('div', { class: 'grid cols-2 section' });
  let sp = 'pm';
  const secBars = el('div');
  const secCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Sectors' }),
    PW.seg([['chg', '1D'], ['pw', '1W'], ['pm', '1M'], ['pq', '3M'], ['pytd', 'YTD'], ['py', '1Y']], sp, (x) => { sp = x; drawSec(); })), secBars,
    el('div', { class: 'note', text: 'Sector ETFs (XLK, XLF, …). Click a sector to see its stocks in the screener.' }), PW.liveRow('Live charts', M.sectors.map((x) => x.etf)));
  function drawSec() {
    const rows = M.sectors.slice().sort((a, b) => (b[sp] ?? -1e9) - (a[sp] ?? -1e9));
    secBars.replaceChildren(PW.bars(rows.map((s) => ({ label: `${s.name} (${s.etf})`, value: s[sp], href: 'screener.html#f=' + encodeURIComponent('sec:' + s.name) + '&v=performance' }))));
  }
  drawSec();
  const rotBox = el('div');
  const rotLen = Math.max(0, ...M.sectors.map((x) => x.rotation.length));
  let rotUpto = rotLen, rotTimer = null;
  const rotLabel = el('span', { class: 'frame-label' });
  const rotScrub = el('input', { type: 'range', min: '5', max: String(rotLen), value: String(rotLen), 'aria-label': 'Week', style: { width: '200px' } });
  const rotPlay = el('button', { class: 'play-btn', type: 'button', onclick: () => {
    if (rotTimer) { clearInterval(rotTimer); rotTimer = null; rotPlay.textContent = '▶ Play 6 months'; return; }
    if (rotUpto >= rotLen) rotUpto = 5;
    rotPlay.textContent = '❚❚ Pause';
    rotTimer = setInterval(() => { rotUpto++; rotScrub.value = String(rotUpto); drawRotation(rotBox, M.sectors); if (rotUpto >= rotLen) { clearInterval(rotTimer); rotTimer = null; rotPlay.textContent = '▶ Play again'; } }, 650);
  } }, '▶ Play 6 months');
  rotScrub.addEventListener('input', () => { rotUpto = +rotScrub.value; drawRotation(rotBox, M.sectors); });
  const rotCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Sector rotation' }),
    el('span', { class: 'muted small', text: 'Each sector against the S&P 500, with its last 5 weeks as a trail' })),
    el('div', { class: 'row', style: { marginBottom: '6px' } }, rotPlay, rotScrub, rotLabel), rotBox,
    el('div', { class: 'note', text: 'Right of center: the sector beat the S&P 500 over the last 13 weeks. Above center: its lead grew over the last 4 weeks. Sectors tend to circle clockwise: improving, leading, weakening, lagging.' }));
  grid.append(secCard, rotCard);
  main.append(grid);
  PW.drawn(() => drawRotation(rotBox, M.sectors));
  notes.push('Sector ETFs 1 month: ' + M.sectors.map((s) => `${s.name} ${fmt.signedPct(s.pm, 1)}`).join(', ') + '.');

  main.append(anchor('breadth'));
  // ---------- breadth ----------
  const b = M.breadth;
  const bgrid = el('div', { class: 'grid cols-2 section' });
  const aboveBox = el('div'), hlBox = el('div');
  let bu = 'sp500';
  const bstats = el('div', { class: 'tiles compact', style: { marginBottom: '10px' } });
  const bcard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Market breadth' }),
    PW.seg([['sp500', 'S&P 500'], ['all', 'All over $300M']], bu, (x) => { bu = x; drawBreadth(); })), bstats, aboveBox,
    el('div', { class: 'note', text: 'Share of stocks trading above their 50- and 200-day averages. A rising index with falling breadth means fewer stocks are carrying it.' }), PW.liveRow('Live charts', ['S5FI', 'S5TH']));
  const hlcard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'New 52-week highs and lows' }),
    PW.liveBtn('hilo', { name: 'New 52-week highs and lows', label: 'FULL SCREEN', local: (host) => { const d = b[bu]; PW.lineChart(host, { x: b.dates, height: host.clientHeight - 10, yFmt: (v) => fmt.int(v), zero: true, tipFmt: (v) => fmt.int(Math.abs(v)),
      series: [{ name: 'New highs', values: d.highs, color: PW.css('--up') }, { name: 'New lows (below zero)', values: d.lows.map((x) => -x), color: PW.css('--down') }] }); } })), hlBox,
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

  main.append(anchor('rates'));
  // ---------- yields ----------
  const ygrid = el('div', { class: 'grid cols-2 section' });
  const curveBox = el('div'), spreadBox = el('div');
  const curveDates = ((M.fred.DGS10 || []).map((x) => x[0])).slice(-500);
  let curveAt = null, curveTimer = null;
  const curveLabel = el('span', { class: 'frame-label' });
  const curveScrub = el('input', { type: 'range', min: '0', max: String(Math.max(0, curveDates.length - 1)), value: String(Math.max(0, curveDates.length - 1)), 'aria-label': 'Curve date', style: { width: '200px' } });
  const curvePlay = el('button', { class: 'play-btn', type: 'button', onclick: () => {
    if (curveTimer) { clearInterval(curveTimer); curveTimer = null; curvePlay.textContent = '▶ Replay 2 years'; return; }
    if (curveAt == null || curveAt >= curveDates.length - 1) curveAt = 0;
    curvePlay.textContent = '❚❚ Pause';
    curveTimer = setInterval(() => { curveAt = Math.min(curveDates.length - 1, curveAt + 5); curveScrub.value = String(curveAt); drawCurve(curveBox); if (curveAt >= curveDates.length - 1) { clearInterval(curveTimer); curveTimer = null; curvePlay.textContent = '▶ Replay again'; } }, 120);
  } }, '▶ Replay 2 years');
  curveScrub.addEventListener('input', () => { curveAt = +curveScrub.value; drawCurve(curveBox); });
  ygrid.append(
    el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Treasury yield curve' }), el('span', { class: 'muted small', text: 'FRED' })), PW.liveRow('Live charts', ['DGS3MO', 'DGS2', 'DGS5', 'DGS10', 'DGS30']),
      el('div', { class: 'row', style: { marginBottom: '6px' } }, curvePlay, curveScrub, curveLabel), curveBox,
      el('div', { class: 'note', text: 'Yields by maturity today, a month ago and a year ago. When short yields sit above long ones (inverted), markets expect rate cuts, often because of slowing growth.' })),
    el('section', { class: 'card' }, el('h2', { text: 'Rates and credit' }), PW.liveRow('Live charts', ['DGS10', 'DGS2', 'T10Y2Y', 'DFF', 'BAMLH0A0HYM2']), spreadBox,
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

  // ---------- the economy ----------
  main.append(anchor('economy'));
  if (M.economy && M.economy.length) {
    const ecoGrid = el('div', { class: 'findings' });
    main.append(el('section', { class: 'section' }, el('div', { class: 'card-head' }, el('h2', { text: 'The economy' }),
      el('span', { class: 'muted small', text: 'Official data from FRED (BLS, BEA, Freddie Mac, University of Michigan). Monthly unless noted.' })), ecoGrid));
    M.economy.forEach((e) => {
      const pts = e.points.slice(-72);
      const last = pts[pts.length - 1], prev = pts[pts.length - 2];
      const yearAgo = e.points.filter((x) => x[0] <= PW.addDays(last[0], -360)).pop();
      const host = el('div');
      const unit = (x) => (e.unit === '%' ? fmt.num(x, 1) + '%' : e.unit === 'K' ? fmt.num(x, 0) + 'K' : fmt.num(x, 1));
      ecoGrid.append(el('article', { class: 'finding' }, el('div', { class: 'card-head' }, el('h3', { text: e.name }), PW.liveBtn(e.id, { name: e.name }), el('span', { class: 'muted small', text: fmt.date(last[0], { month: 'short', year: 'numeric' }) })),
        el('div', { class: 'kpi-row' }, el('div', null, el('div', { class: 'k', text: 'Latest' }), el('div', { class: 'v', text: unit(last[1]) })),
          prev ? el('div', null, el('div', { class: 'k', text: 'Before' }), el('div', { class: 'v', text: unit(prev[1]) })) : null,
          yearAgo ? el('div', null, el('div', { class: 'k', text: 'A year ago' }), el('div', { class: 'v', text: unit(yearAgo[1]) })) : null),
        el('p', { class: 'how', text: e.about }), host));
      PW.drawn(() => PW.lineChart(host, { x: pts.map((x) => x[0]), height: 150, ticks: 3, yWidth: 48, zero: e.id === 'PAYEMS',
        yFmt: (x) => (e.unit === '%' ? fmt.num(x, 1) + '%' : fmt.num(x, 0)), tipFmt: unit, series: [{ name: e.name, values: pts.map((x) => x[1]), color: PW.css('--series-1') }] }));
      notes.push(`${e.name}: ${unit(last[1])} (${last[0]}), before ${prev ? unit(prev[1]) : '–'}, a year ago ${yearAgo ? unit(yearAgo[1]) : '–'}.`);
    });
  }

  // ---------- earnings season ----------
  main.append(anchor('earnings-season'));
  if (cal && cal.results && cal.results.length) {
    let scope = 'sp';
    const box = el('div');
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings season scoreboard' }),
      el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Reports over the last 75 days with an analyst estimate' }),
        PW.seg([['sp', 'S&P 500'], ['big', 'Over $2B'], ['all', 'All']], scope, (x) => { scope = x; drawSeason(); }))), box));
    function drawSeason() {
      const rows = cal.results.map(([s, d, w, eps, est, surprise, move]) => ({ s, d, eps, est, surprise, move, r: S.by[s] }))
        .filter((x) => x.r && isNum(x.surprise) && Math.abs(x.surprise) < 500 && (scope === 'all' || (scope === 'sp' ? (x.r.idx || '').includes('S') : x.r.mcap >= 2e9)));
      const beat = rows.filter((x) => x.surprise > 0), miss = rows.filter((x) => x.surprise < 0);
      const med = (a) => { const b = a.filter(isNum).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
      const bySec = new Map();
      rows.forEach((x) => { const k = x.r.sec || 'Other'; const g = bySec.get(k) || []; g.push(x); bySec.set(k, g); });
      const secRows = [...bySec.entries()].map(([name, g]) => ({ name, n: g.length, beat: (g.filter((x) => x.surprise > 0).length / g.length) * 100,
        surprise: med(g.map((x) => x.surprise)), move: med(g.map((x) => x.move)), up: (g.filter((x) => x.move > 0).length / (g.filter((x) => isNum(x.move)).length || 1)) * 100 }));
      box.replaceChildren(
        el('div', { class: 'kpi-row', style: { marginBottom: '12px' } },
          el('div', null, el('div', { class: 'k', text: 'Reports' }), el('div', { class: 'v', text: fmt.int(rows.length) })),
          el('div', null, el('div', { class: 'k', text: 'Beat estimates' }), el('div', { class: 'v', text: fmt.pct((beat.length / (rows.length || 1)) * 100, 0) })),
          el('div', null, el('div', { class: 'k', text: 'Median surprise' }), el('div', { class: 'v', text: fmt.signedPct(med(rows.map((x) => x.surprise)), 1) })),
          el('div', null, el('div', { class: 'k', text: 'Median move on a beat' }), el('div', { class: 'v' }, signed(med(beat.map((x) => x.move)), fmt.signedPct, 1))),
          el('div', null, el('div', { class: 'k', text: 'Median move on a miss' }), el('div', { class: 'v' }, signed(med(miss.map((x) => x.move)), fmt.signedPct, 1)))),
        el('div', { class: 'grid cols-2' },
          el('div', null, el('h3', { style: { marginBottom: '6px' }, text: 'By sector' }), PW.table([
            { key: 'name', label: 'Sector' }, { key: 'n', label: 'Reports', num: true },
            { key: 'beat', label: 'Beat', num: true, fmt: (g) => fmt.pct(g.beat, 0) },
            { key: 'surprise', label: 'Median surprise', num: true, fmt: (g) => signed(g.surprise, fmt.signedPct, 1) },
            { key: 'move', label: 'Median move', num: true, fmt: (g) => signed(g.move, fmt.signedPct, 1) },
            { key: 'up', label: 'Rose after', num: true, fmt: (g) => fmt.pct(g.up, 0) },
          ], secRows, { sort: 'n' })),
          el('div', null, el('h3', { style: { marginBottom: '6px' }, text: 'Biggest reactions' }), PW.table([
            { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) }, { key: 's', label: 'Stock', fmt: (x) => PW.tickerLink(x.s) },
            { key: 'surprise', label: 'Surprise', num: true, fmt: (x) => signed(x.surprise, fmt.signedPct, 1) },
            { key: 'move', label: 'Move', num: true, sort: (x) => Math.abs(x.move || 0), fmt: (x) => signed(x.move, fmt.signedPct, 1) },
          ], rows.filter((x) => isNum(x.move)), { sort: 'move', limit: 15 }))));
      notes.push(`Earnings season (${scope}): ${rows.length} reports, ${fmt.pct((beat.length / (rows.length || 1)) * 100, 0)} beat; median move on a beat ${fmt.signedPct(med(beat.map((x) => x.move)), 1)}, on a miss ${fmt.signedPct(med(miss.map((x) => x.move)), 1)}.`);
    }
    drawSeason();
  }

  // ---------- sector valuations ----------
  main.append(anchor('valuations'));
  {
    const med = (a) => { const b = a.filter(isNum).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
    const pool = S.rows.filter((r) => r.type === 'stock' && r.mcap >= 1e9 && r.sec);
    const mk = (name, rows) => ({ name, n: rows.length, pe: med(rows.map((r) => (r.pe > 0 ? r.pe : null))), fpe: med(rows.map((r) => (r.fpe > 0 ? r.fpe : null))),
      ps: med(rows.map((r) => r.ps)), ev: med(rows.map((r) => (r.evebitda > 0 ? r.evebitda : null))), npm: med(rows.map((r) => r.npm)), revg: med(rows.map((r) => r.revg)),
      divy: med(rows.map((r) => r.divy || 0)), ytd: med(rows.map((r) => r.pytd)), rsi: med(rows.map((r) => r.rsi)) });
    const secs = [...new Set(pool.map((r) => r.sec))].map((sec) => mk(sec, pool.filter((r) => r.sec === sec)));
    const sp = mk('S&P 500 members', pool.filter((r) => (r.idx || '').includes('S')));
    const n1 = (x) => fmt.num(x, 1);
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Sector valuations' }),
      el('span', { class: 'muted small', text: 'Medians across stocks over $1B in each sector; P/E and EV/EBITDA count profitable companies only' })),
    PW.table([
      { key: 'name', label: 'Sector', fmt: (x) => (x.name === sp.name ? el('b', { text: x.name }) : el('a', { href: 'screener.html#f=' + encodeURIComponent('sec:' + x.name) + '&v=valuation', text: x.name })) },
      { key: 'n', label: 'Stocks', num: true }, { key: 'pe', label: 'P/E', num: true, fmt: (x) => n1(x.pe) }, { key: 'fpe', label: 'Fwd P/E', num: true, fmt: (x) => n1(x.fpe) },
      { key: 'ps', label: 'P/S', num: true, fmt: (x) => n1(x.ps) }, { key: 'ev', label: 'EV/EBITDA', num: true, fmt: (x) => n1(x.ev) },
      { key: 'npm', label: 'Net margin', num: true, fmt: (x) => fmt.pct(x.npm, 1) }, { key: 'revg', label: 'Sales growth', num: true, fmt: (x) => signed(x.revg, fmt.signedPct, 1) },
      { key: 'divy', label: 'Dividend', num: true, fmt: (x) => fmt.pct(x.divy, 2) }, { key: 'ytd', label: 'YTD', num: true, fmt: (x) => signed(x.ytd, fmt.signedPct, 1) },
      { key: 'rsi', label: 'RSI', num: true, fmt: (x) => fmt.num(x.rsi, 0) },
    ], secs.concat([sp]), { sort: 'fpe', asc: true })));
    notes.push('Sector median forward P/E: ' + secs.map((x) => `${x.name} ${n1(x.fpe)}`).join(', ') + `; S&P 500 members ${n1(sp.fpe)}.`);
  }

  main.append(anchor('industries'));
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

  // ---------- findings ----------
  function marketFindings() {
    const items = [];
    const secs = M.sectors.filter((x) => isNum(x.pm)).sort((a, b) => b.pm - a.pm);
    if (secs.length) {
      const top = secs[0], bot = secs[secs.length - 1], spyR = S.by.SPY ? S.by.SPY.pm : null;
      items.push({
        title: `${bot.name} is the weakest sector this month (${fmt.signedPct(bot.pm, 1)}); ${top.name} the strongest (${fmt.signedPct(top.pm, 1)})`,
        text: `Over the last 21 trading days the S&P 500 (SPY) moved ${fmt.signedPct(spyR, 1)}. ${secs.filter((x) => isNum(spyR) && x.pm > spyR).length} of ${secs.length} sectors beat it.`,
        how: 'One-month change of each Select Sector SPDR ETF (XLK, XLF, …), close to close.',
        draw: (host) => PW.columns(host, secs.map((x) => ({ label: x.etf, value: x.pm })), { fmt: (x) => fmt.num(x, 0) + '%', tipFmt: (x) => fmt.signedPct(x, 1), name: '1 month' }),
      });
    }
    const b = M.breadth.sp500, a50 = b.above50;
    if (a50 && a50.length) {
      const now = a50[a50.length - 1];
      let since = null;
      for (let i = a50.length - 2; i >= 0; i--) if (isNum(a50[i]) && a50[i] <= now) { since = M.breadth.dates[i]; break; }
      items.push({
        title: `${fmt.pct(now, 0)} of S&P 500 stocks are above their 50-day average` + (since ? `, the fewest since ${fmt.date(since, { month: 'short', day: 'numeric', year: 'numeric' })}` : ', the fewest in the past year'),
        text: `Above the 200-day average: ${fmt.pct(b.above200[b.above200.length - 1], 0)}. Readings under 20% have tended to come near short-term lows; over 80% shows a broad, strong market.`,
        how: 'For each S&P 500 member, today’s close against the average of its last 50 closes, counted each day for a year.',
        draw: (host) => PW.lineChart(host, { x: M.breadth.dates, height: 150, yMin: 0, yMax: 100, ticks: 2, legend: false, yFmt: (x) => fmt.num(x, 0) + '%', series: [{ name: 'Above 50-day', values: a50, color: PW.css('--series-1') }] }),
      });
    }
    if (fg && fg.history.length) {
      const zone = (x) => (x < 25 ? 'extreme fear' : x < 45 ? 'fear' : x <= 55 ? 'neutral' : x < 75 ? 'greed' : 'extreme greed');
      const fear = fg.score < 45;
      let n = 0;
      for (let i = fg.history.length - 1; i >= 0 && (fg.history[i][1] < 45) === fear; i--) n++;
      const last = fg.history.slice(-90);
      items.push({
        title: `Fear & Greed has been ${fear ? 'below 45 (fear)' : 'at 45 or above'} for ${n} reading${n === 1 ? '' : 's'}`,
        text: `It reads ${fmt.num(fg.score, 0)} (${zone(fg.score)}), against ${fmt.num(fg.previous['1_month'], 0)} a month ago and ${fmt.num(fg.previous['1_year'], 0)} a year ago. The weakest part is ${fg.parts.slice().sort((a, b2) => a.score - b2.score)[0].name.toLowerCase()}.`,
        how: 'CNN’s daily index readings, counted back from today while they stay on the same side of 45.',
        draw: (host) => PW.lineChart(host, { x: last.map((h) => h[0]), height: 150, yMin: 0, yMax: 100, ticks: 2, legend: false, yFmt: (x) => fmt.num(x, 0), series: [{ name: 'Fear & Greed', values: last.map((h) => h[1]), color: PW.css('--series-2') }] }),
      });
    }
    const spread = M.fred.T10Y2Y;
    if (spread && spread.length) {
      const now = spread[spread.length - 1];
      const yr = spread.filter((x) => x[0] <= PW.addDays(now[0], -365)).pop();
      const pts = spread.slice(-500);
      items.push({
        title: `The 10-year yields ${now[1] >= 0 ? fmt.num(now[1], 2) + ' points more' : fmt.num(-now[1], 2) + ' points less'} than the 2-year` + (now[1] < 0 ? ' (inverted)' : ''),
        text: `A year ago the gap was ${yr ? fmt.num(yr[1], 2) : '–'} points. A positive gap is normal; an inverted curve has preceded past recessions, and the return to positive often comes as the Fed cuts.`,
        how: 'FRED series T10Y2Y: 10-year minus 2-year Treasury yield, daily.',
        draw: (host) => PW.lineChart(host, { x: pts.map((x) => x[0]), height: 150, ticks: 3, zero: true, legend: false, yFmt: (x) => fmt.num(x, 1), tipFmt: (x) => fmt.num(x, 2) + ' pts', series: [{ name: '10y minus 2y', values: pts.map((x) => x[1]), color: PW.css('--series-3') }] }),
      });
    }
    notes.push('Findings: ' + items.map((x) => x.title).join('; ') + '.');
    return el('section', null, el('div', { class: 'card-head' }, el('h2', { text: 'What stands out' }), el('span', { class: 'muted small', text: 'Worked out in your browser from the data below' })), PW.findings(items));
  }

  // ---------- drawing helpers ----------
  function drawRotation(host, sectors) {
    const any = sectors.find((x) => x.rotation.length);
    if (any) { const p = any.rotation[Math.min(rotUpto, any.rotation.length) - 1]; if (p) rotLabel.textContent = 'Week of ' + fmt.date(p.date, { month: 'short', day: 'numeric', year: 'numeric' }); }
    host.replaceChildren();
    host.classList.add('chart');
    const W = Math.max(host.clientWidth, 300), H = 360, m = 30;
    const slice = (r) => r.slice(Math.max(0, rotUpto - 5), rotUpto);
    const pts = sectors.flatMap((s) => s.rotation);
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
      const r = slice(sec.rotation);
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
    const on = (k, day) => { const p = M.fred[k].filter((x) => x[0] <= day).pop(); return p ? p[1] : null; };
    let series;
    if (curveAt != null && curveDates[curveAt]) {
      const day = curveDates[curveAt];
      curveLabel.textContent = fmt.dateLong(day);
      series = [{ name: fmt.dateLong(day), color: PW.css('--mood-1'), width: 2.5, values: ids.map((k) => on(k, day)) },
        { name: 'Today', color: PW.css('--ink-3'), width: 1.5, values: ids.map((k) => at(k, 0)) }];
    } else {
      curveLabel.textContent = '';
      series = [[0, 'Today', PW.css('--series-1'), 2], [30, '1 month ago', PW.css('--series-2'), 1.5], [365, '1 year ago', PW.css('--ink-3'), 1.5]]
        .map(([back, name, color, width]) => ({ name, color, width, values: ids.map((k) => at(k, back)) }));
    }
    PW.lineChart(host, { x: labels, xFmt: (d) => d, tipHead: (d) => d + ' Treasury', height: 240, yMin: 3, yMax: 5.6, yFmt: (v) => fmt.num(v, 1) + '%', tipFmt: (v) => fmt.num(v, 2) + '%', series, label: 'Treasury yield curve' });
  }
});
