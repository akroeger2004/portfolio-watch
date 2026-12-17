/* Compare: up to eight stocks or ETFs side by side. Performance from a common start, the key numbers
   in one table, risk over the period, and how closely they move together. compare.html?t=NVDA,AMD */
PW.boot('compare.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, D] = await Promise.all([PW.screener(), PW.dates()]);
  const ps = await PF.prime(S);
  const COLORS = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'];
  const fromUrl = (new URLSearchParams(location.search).get('t') || '').split(',').map((x) => x.trim().toUpperCase()).filter((x) => S.by[x]);
  let syms = fromUrl.length ? fromUrl.slice(0, 8) : (ps && ps.v ? ps.v.rows.map((r) => r.s).filter((s) => S.by[s]).concat(['SPY']) : ['SPY', 'QQQ']).filter((x, i, a) => a.indexOf(x) === i).slice(0, 8);
  let period = '1y';
  let customStart = null;
  const PERIODS = [['1m', '1M', 21], ['3m', '3M', 63], ['6m', '6M', 126], ['ytd', 'YTD', null], ['1y', '1Y', 252], ['2y', '2Y', 520]];

  main.replaceChildren();
  const chips = el('div', { class: 'chips' });
  main.append(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Compare' }),
    el('div', { class: 'sub', text: 'Up to eight stocks or ETFs side by side. Add with the lists or by typing; remove with ✕.' }))),
  el('section', { class: 'card' }, el('div', { class: 'row', style: { gap: '12px' } }, el('b', { text: 'Add' }),
    PW.picker(S, (t) => { if (!syms.includes(t)) { if (syms.length >= 8) { PW.toast('Eight at most. Remove one first.'); return; } syms.push(t); update(); } }, { exclude: () => syms }),
    el('span', { class: 'spacer' }), PW.seg(PERIODS.map((p) => [p[0], p[1]]), period, (p) => { period = p; customStart = null; update(); })),
  el('div', { style: { marginTop: '10px' } }, chips)));
  const chartCard = el('section', { class: 'card section' });
  const tableCard = el('section', { class: 'card section' });
  const grid = el('div', { class: 'grid cols-2 section' });
  const riskCard = el('section', { class: 'card' }), corrCard = el('section', { class: 'card' });
  grid.append(riskCard, corrCard);
  main.append(chartCard, grid, tableCard);
  let notes = '';

  async function update() {
    history.replaceState(null, '', '?t=' + syms.join(','));
    chips.replaceChildren(...syms.map((s, i) => el('span', { class: 'chip', style: { borderColor: PW.css(COLORS[i]) } },
      el('i', { class: 'legend-dot', style: { background: PW.css(COLORS[i]) } }), PW.tickerLink(s), ' ',
      el('button', { class: 'btn small ghost', type: 'button', 'aria-label': 'Remove ' + s, onclick: () => { syms = syms.filter((x) => x !== s); update(); } }, '✕'))));
    if (!syms.length) { chartCard.replaceChildren(el('div', { class: 'empty', text: 'Add a stock or ETF to start.' })); tableCard.replaceChildren(); riskCard.replaceChildren(); corrCard.replaceChildren(); return; }
    const H = await PW.hists(syms);
    const p = PERIODS.find((x) => x[0] === period);
    let start = p[2] ? Math.max(0, D.length - p[2] - 1) : Math.max(0, D.findIndex((d) => d >= D[D.length - 1].slice(0, 4) + '-01-01') - 1);
    if (customStart != null) start = customStart;
    const dates = D.slice(start);
    const series = syms.map((s, i) => {
      const c = (H[s] && H[s].c) || [];
      const slice = c.slice(start);
      const base = slice.find(isNum);
      return { name: s, color: PW.css(COLORS[i]), values: slice.map((x) => (isNum(x) && base ? (x / base - 1) * 100 : null)), raw: slice };
    });
    const host = el('div');
    const startSlider = el('input', { type: 'range', min: '0', max: String(D.length - 15), value: String(start), 'aria-label': 'Start date', style: { width: '260px' } });
    const startLabel = el('span', { class: 'frame-label', text: 'From ' + fmt.dateLong(dates[0]) });
    startSlider.addEventListener('input', () => { startLabel.textContent = 'From ' + fmt.dateLong(D[+startSlider.value]); });
    startSlider.addEventListener('change', () => { customStart = +startSlider.value; update(); });
    const raceBox = el('div', { style: { position: 'relative', marginTop: '14px' } });
    const raceBtn = el('button', { class: 'play-btn', type: 'button', onclick: () => race(series, dates, raceBox, raceBtn) }, '▶ Race them');
    chartCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: 'Performance' }),
      el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Drag to pick any start date:' }), startSlider, startLabel, raceBtn)), host, raceBox);
    PW.drawn(() => PW.lineChart(host, { x: dates, height: 320, zero: true, yFmt: (x) => fmt.num(x, 0) + '%', tipFmt: (x) => fmt.signedPct(x, 1), series }));

    // risk over the period
    const stats = series.map((s) => {
      const c = s.raw.filter(isNum);
      const rets = [];
      for (let i = 1; i < s.raw.length; i++) if (isNum(s.raw[i]) && isNum(s.raw[i - 1])) rets.push(s.raw[i] / s.raw[i - 1] - 1);
      const m = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
      const vol = Math.sqrt(rets.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, rets.length - 1) * 252) * 100;
      let peak = -Infinity, mdd = 0;
      c.forEach((x) => { peak = Math.max(peak, x); mdd = Math.min(mdd, x / peak - 1); });
      const ret = c.length > 1 ? (c[c.length - 1] / c[0] - 1) * 100 : null;
      const best = rets.length ? Math.max(...rets) * 100 : null, worst = rets.length ? Math.min(...rets) * 100 : null;
      return { s: s.name, color: s.color, ret, vol, mdd: mdd * 100, best, worst, ratio: vol ? ret / vol : null, up: rets.length ? (rets.filter((x) => x > 0).length / rets.length) * 100 : null };
    });
    riskCard.replaceChildren(el('h2', { text: 'Return and risk over the period' }), PW.table([
      { key: 's', label: '', fmt: (x) => el('span', null, el('i', { class: 'legend-dot', style: { background: x.color } }), PW.tickerLink(x.s)) },
      { key: 'ret', label: 'Return', num: true, fmt: (x) => signed(x.ret, fmt.signedPct, 1) },
      { key: 'vol', label: 'Volatility', num: true, title: 'Yearly rate', fmt: (x) => fmt.pct(x.vol, 1) },
      { key: 'ratio', label: 'Return / volatility', num: true, title: 'Higher means more return for each unit of swing', fmt: (x) => fmt.num(x.ratio, 2) },
      { key: 'mdd', label: 'Worst drop', num: true, fmt: (x) => fmt.pct(x.mdd, 1) },
      { key: 'best', label: 'Best day', num: true, fmt: (x) => signed(x.best, fmt.signedPct, 1) },
      { key: 'worst', label: 'Worst day', num: true, fmt: (x) => signed(x.worst, fmt.signedPct, 1) },
      { key: 'up', label: 'Up days', num: true, fmt: (x) => fmt.pct(x.up, 0) },
    ], stats, { sort: 'ret' }));

    // correlation of daily returns
    const rets = series.map((s) => s.raw.map((x, i) => (i && isNum(x) && isNum(s.raw[i - 1]) ? x / s.raw[i - 1] - 1 : null)));
    const corr = (a, b) => {
      const pairs = [];
      for (let i = 0; i < a.length; i++) if (isNum(a[i]) && isNum(b[i])) pairs.push([a[i], b[i]]);
      if (pairs.length < 10) return null;
      const ma = pairs.reduce((x, p) => x + p[0], 0) / pairs.length, mb = pairs.reduce((x, p) => x + p[1], 0) / pairs.length;
      let c = 0, va = 0, vb = 0;
      pairs.forEach(([x, y]) => { c += (x - ma) * (y - mb); va += (x - ma) ** 2; vb += (y - mb) ** 2; });
      return va && vb ? c / Math.sqrt(va * vb) : null;
    };
    const tbl = el('table', { class: 'data' }, el('thead', null, el('tr', null, el('th'), syms.map((s) => el('th', { class: 'th-num', text: s })))),
      el('tbody', null, syms.map((a, i) => el('tr', null, el('th', { text: a }), syms.map((b2, j) => {
        const c = i === j ? 1 : corr(rets[i], rets[j]);
        return el('td', { class: 'num', style: { background: isNum(c) ? `rgba(${PW.css('--map-pos')}, ${Math.max(0, c) * 0.45})` : null }, text: isNum(c) ? fmt.num(c, 2) : '–' });
      })))));
    corrCard.replaceChildren(el('h2', { text: 'How closely they move together' }), el('div', { class: 'table-wrap' }, tbl),
      el('div', { class: 'note', text: 'Correlation of daily returns over the period: 1 moves in lockstep, 0 unrelated. Owning things that move together adds little diversification.' }));

    // the key numbers
    const R = syms.map((s) => S.by[s]);
    const row = (label, f, cls) => el('tr', null, el('th', { text: label }), R.map((r) => {
      const v = f(r);
      return el('td', { class: 'num' + (cls ? ' ' + cls(r) : '') }, v instanceof Node ? v : v == null ? '–' : String(v));
    }));
    const P = (k, d = 1) => (r) => fmt.pct(r[k], d), SP = (k) => (r) => signed(r[k], fmt.signedPct, 1), N = (k, d = 2) => (r) => fmt.num(r[k], d);
    const groups = [
      ['Overview', [['Name', (r) => el('span', { class: 'small', text: (r.n || '').slice(0, 26) })], ['Sector', (r) => (r.type === 'etf' ? 'ETF' : r.sec)], ['Industry', (r) => el('span', { class: 'small', text: (r.ind || '').slice(0, 26) })],
        ['Price', (r) => fmt.price(r.price)], ['Today', SP('chg')], ['Market cap / assets', (r) => fmt.big(r.mcap, true)], ['Analyst rating (1-5)', N('rec', 1)], ['Target upside', SP('upside')]]],
      ['Valuation', [['P/E', N('pe', 1)], ['Forward P/E', N('fpe', 1)], ['PEG', N('peg')], ['Price/sales', N('ps')], ['Price/book', N('pb')], ['EV/EBITDA', N('evebitda', 1)], ['Dividend yield', P('divy', 2)], ['Expense ratio (ETF)', (r) => (isNum(r.er) ? fmt.num(r.er, 2) + '%' : '–')]]],
      ['Growth and profit', [['Sales growth', SP('revg')], ['EPS growth', SP('epsg')], ['Gross margin', P('gm')], ['Operating margin', P('om')], ['Net margin', P('npm')], ['Return on equity', P('roe')], ['Debt/equity', N('de')]]],
      ['Performance', [['1 week', SP('pw')], ['1 month', SP('pm')], ['3 months', SP('pq')], ['6 months', SP('ph')], ['Year to date', SP('pytd')], ['1 year', SP('py')], ['2 years', SP('p2y')]]],
      ['Technical', [['RSI (14)', N('rsi', 1)], ['vs 50-day average', SP('s50')], ['vs 200-day average', SP('s200')], ['From 52-week high', SP('h52')], ['Volatility (1 month)', P('vol1m')], ['Beta (1 year)', N('beta')], ['Short float', P('shortf')], ['Next earnings', (r) => (r.earn ? fmt.date(r.earn) : '–')]]],
    ];
    const t = el('table', { class: 'data' }, el('thead', null, el('tr', null, el('th'), R.map((r, i) => el('th', { class: 'th-num' }, el('i', { class: 'legend-dot', style: { background: PW.css(COLORS[i]) } }), PW.tickerLink(r.t))))),
      el('tbody', null, groups.map(([g, rows]) => [el('tr', null, el('th', { colspan: String(R.length + 1), style: { background: 'var(--surface)', color: 'var(--accent)' }, text: g })), rows.map(([l, f]) => row(l, f))])));
    tableCard.replaceChildren(el('h2', { text: 'Side by side' }), el('div', { class: 'table-wrap' }, t));
    notes = `Comparing ${syms.join(', ')} over ${p[1]} (from ${dates[0]}): ` + stats.map((x) => `${x.s} return ${fmt.signedPct(x.ret, 1)}, volatility ${fmt.pct(x.vol, 1)}, worst drop ${fmt.pct(x.mdd, 1)}`).join('; ') +
      '. Key numbers: ' + R.map((r) => `${r.t}: P/E ${fmt.num(r.pe, 1)}, fwd P/E ${fmt.num(r.fpe, 1)}, sales growth ${fmt.signedPct(r.revg, 1)}, net margin ${fmt.pct(r.npm, 1)}, 1Y ${fmt.signedPct(r.py, 1)}, RSI ${fmt.num(r.rsi, 0)}`).join('; ') + '.';
  }
  // a bar-chart race of the return from the start date, day by day
  let raceTimer = null;
  function race(series, dates, box, btn) {
    if (raceTimer) { clearInterval(raceTimer); raceTimer = null; btn.textContent = '▶ Race them'; return; }
    const vals = series.map((s) => s.values.map((v, i) => (isNum(v) ? v : s.values.slice(0, i).reverse().find(isNum) ?? 0)));
    const all = vals.flat();
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
    const rowH = 32;
    box.style.height = (series.length * rowH + 30) + 'px';
    const label = el('div', { class: 'frame-label', style: { position: 'absolute', right: '0', bottom: '0', fontSize: '22px', opacity: '.6' } });
    const zero = el('div', { style: { position: 'absolute', top: '0', bottom: '30px', width: '1px', background: PW.css('--axis'), left: `calc(80px + (100% - 160px) * ${(0 - lo) / span})` } });
    const rows = series.map((s) => {
      const bar = el('div', { class: 'rb', style: { position: 'absolute', height: '20px', top: '6px', background: s.color } });
      const val = el('b', { style: { position: 'absolute', right: '0', top: '6px', fontSize: '13px' } });
      const row = el('div', { style: { position: 'absolute', left: '0', right: '0', height: rowH + 'px', transition: 'transform .35s ease' } },
        el('span', { style: { position: 'absolute', left: '0', top: '7px', fontWeight: '700' }, text: s.name }), bar, val);
      return { row, bar, val };
    });
    box.replaceChildren(zero, ...rows.map((r) => r.row), label);
    let i = 1;
    const inc = Math.max(1, Math.round(dates.length / 160));
    btn.textContent = '❚❚ Stop';
    const render = (k) => {
      const now = vals.map((v) => v[Math.min(k, v.length - 1)]);
      const order = now.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).map(([, j]) => j);
      order.forEach((j, rank) => {
        const v = now[j], r = rows[j];
        r.row.style.transform = `translateY(${rank * rowH}px)`;
        const x0 = (Math.min(v, 0) - lo) / span, w = Math.abs(v) / span;
        r.bar.style.left = `calc(80px + (100% - 160px) * ${x0})`;
        r.bar.style.width = `calc((100% - 160px) * ${w})`;
        r.val.textContent = fmt.signedPct(v, 1);
        r.val.className = PW.cls(v);
      });
      label.textContent = fmt.dateLong(dates[Math.min(k, dates.length - 1)]);
    };
    const step = () => {
      render(i);
      if (i >= dates.length - 1) { clearInterval(raceTimer); raceTimer = null; btn.textContent = '▶ Race again'; return; }
      i = Math.min(dates.length - 1, i + inc);
    };
    step();
    raceTimer = setInterval(step, 70);
  }

  PW.claude.page = () => 'I am on the Compare page. ' + notes;
  update();

  // ---------- the overview header ----------
  {
    const rows = syms.map((t) => S.by[t]).filter(Boolean);
    const head = main.querySelector('.page-head');
    if (head && rows.length > 1) {
      const by = (k) => rows.filter((r) => isNum(r[k])).sort((a, b) => b[k] - a[k]);
      const ytd = by('pytd'), yr = by('py'), vol = rows.filter((r) => isNum(r.vol1m)).sort((a, b) => a.vol1m - b.vol1m);
      head.after(PW.pageOverview({ eyebrow: `COMPARING ${rows.length}`,
        title: ytd.length ? `${ytd[0].t} leads this year (${fmt.signedPct(ytd[0].pytd, 1)}); ${ytd[ytd.length - 1].t} trails (${fmt.signedPct(ytd[ytd.length - 1].pytd, 1)}).` : 'Side by side.',
        deck: 'Performance from a common start, return against risk, how closely they move together, and the key numbers side by side.',
        stats: [yr.length ? ['Best, 1 year', fmt.signedPct(yr[0].py, 1), yr[0].t, PW.css(yr[0].py >= 0 ? '--up' : '--down')] : null, yr.length ? ['Worst, 1 year', fmt.signedPct(yr[yr.length - 1].py, 1), yr[yr.length - 1].t, PW.css(yr[yr.length - 1].py >= 0 ? '--up' : '--down')] : null,
          vol.length ? ['Steadiest', fmt.pct(vol[0].vol1m, 1), `${vol[0].t}, monthly volatility`] : null, vol.length ? ['Most volatile', fmt.pct(vol[vol.length - 1].vol1m, 1), vol[vol.length - 1].t] : null] }));
    }
  }
});
