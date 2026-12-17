/* Market map: boxes grouped by sector (or industry once you zoom in), sized by market value, dollar
   volume or equally, and colored by the change over a period, or by how much it beat the S&P 500. */
PW.boot('map.html', async (main) => {
  const { el, fmt, isNum } = PW;
  const S = await PW.screener();
  const st = await PF.prime(S);
  const lt = st && st.lt;
  const idx = (await PW.optional('indexes.json')) || { sp500: {}, ndx: {} };
  main.replaceChildren();

  const params = new URLSearchParams(location.search);
  let universe = params.get('u') || 'sp500';
  let period = params.get('p') || 'chg';
  let colorBy = params.get('c') || 'abs';
  let sizeBy = params.get('z') || 'cap';
  let fund = params.get('f') || 'VOO';
  let zoom = params.get('s') || '';
  const PERIODS = [['chg', '1D'], ['pw', '1W'], ['pm', '1M'], ['pq', '3M'], ['ph', '6M'], ['pytd', 'YTD'], ['py', '1Y']];
  const LIMIT = { chg: 3, pw: 6, pm: 10, pq: 15, ph: 25, pytd: 30, py: 40 };
  const UNIVERSES = [['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['large', 'All over $10B'], ['mid', '$2B–$10B'], ['etf', 'ETFs'], ['fund', 'Inside a fund'], ['mine', 'What you own']];
  const funds = [...new Set(['VOO', 'SPY', 'IVV', 'QQQ', 'QQQM'].concat(st && st.v ? st.v.rows.filter((r) => r.type === 'etf').map((r) => r.s) : []))].filter((s) => S.by[s]);
  const spy = S.by.SPY || {};

  const legend = el('div', { class: 'map-legend' });
  const box = el('div', { class: 'map' });
  const sub = el('div', { class: 'sub' });
  const crumbs = el('div', { class: 'row', style: { marginBottom: '8px', minHeight: '28px' } });
  const fundSel = el('select', { 'aria-label': 'Fund' }, funds.map((s) => el('option', { value: s, selected: s === fund, text: `${s} · ${(S.by[s].n || '').slice(0, 28)}` })));
  fundSel.addEventListener('change', () => { fund = fundSel.value; zoom = ''; update(); });
  const fundWrap = el('span', { style: { display: universe === 'fund' ? '' : 'none' } }, fundSel);
  const movers = el('div', { class: 'grid cols-2 section' });
  // time-lapse: replay the last 60 sessions' daily moves on the same boxes
  const lapse = { data: null, i: null, timer: null, speed: 1 };
  let tiles = [];
  const playBtn = el('button', { class: 'play-btn', type: 'button', onclick: togglePlay }, '▶ Replay the last 60 days');
  const scrub = el('input', { type: 'range', min: '0', max: '59', value: '59', 'aria-label': 'Replay day', style: { width: '240px' }, disabled: true });
  const frameLabel = el('span', { class: 'frame-label' });
  const exitBtn = el('button', { class: 'btn small', type: 'button', style: { display: 'none' }, onclick: stopReplay }, 'Back to live');
  scrub.addEventListener('input', () => { pause(); showFrame(+scrub.value); });
  const lapseRow = el('div', { class: 'row', style: { gap: '10px', marginBottom: '10px' } }, playBtn, scrub, frameLabel,
    PW.seg([[1, '1×'], [2, '2×'], [4, '4×']], 1, (x) => { lapse.speed = x; if (lapse.timer) { pause(); play(); } }), exitBtn,
    el('span', { class: 'spacer' }),
    el('button', { class: 'btn small', type: 'button', title: 'Full screen', onclick: () => { const sec = box.closest('section'); if (document.fullscreenElement) document.exitFullscreen(); else if (sec && sec.requestFullscreen) sec.requestFullscreen(); } }, '⛶ Full screen'));
  async function togglePlay() {
    if (lapse.timer) { pause(); return; }
    if (!lapse.data) {
      playBtn.textContent = 'Loading…';
      lapse.data = await PW.optional('maphistory.json');
      if (!lapse.data) { playBtn.textContent = 'Replay unavailable'; return; }
      scrub.max = String(lapse.data.dates.length - 1);
    }
    if (lapse.i == null || lapse.i >= lapse.data.dates.length - 1) lapse.i = 0;
    scrub.disabled = false;
    exitBtn.style.display = '';
    play();
  }
  function play() {
    playBtn.textContent = '❚❚ Pause';
    showFrame(lapse.i);
    lapse.timer = setInterval(() => {
      if (lapse.i >= lapse.data.dates.length - 1) { pause(); return; }
      showFrame(lapse.i + 1);
    }, 520 / lapse.speed);
  }
  function pause() { clearInterval(lapse.timer); lapse.timer = null; playBtn.textContent = lapse.i != null && lapse.i < (lapse.data ? lapse.data.dates.length - 1 : 0) ? '▶ Resume' : '▶ Replay again'; }
  function showFrame(i) {
    if (!lapse.data) return;
    lapse.i = i;
    scrub.value = String(i);
    const d = lapse.data.dates[i];
    frameLabel.textContent = new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ` · day ${i + 1} of ${lapse.data.dates.length}`;
    let up = 0, n = 0;
    tiles.forEach(({ t, s }) => {
      const arr = lapse.data.chg[s];
      const v = arr ? arr[i] : null;
      t.style.background = PW.heat(v, 3);
      t.style.color = PW.inkOn(t.style.background);
      const pc = t.querySelector('.pc');
      if (pc) pc.textContent = fmt.signedPct(v);
      if (isNum(v)) { n++; if (v > 0) up++; }
    });
    sub.textContent = `Replaying ${fmt.dateLong(d)}: ${up} up, ${n - up} down (1-day change)`;
  }
  function stopReplay() {
    pause();
    lapse.i = null;
    scrub.disabled = true;
    exitBtn.style.display = 'none';
    frameLabel.textContent = '';
    playBtn.textContent = '▶ Replay the last 60 days';
    draw();
  }
  const groupsCard = el('section', { class: 'card section' });
  main.append(
    el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Market map' }), sub)),
    el('section', { class: 'card' },
      el('div', { class: 'row', style: { gap: '10px', marginBottom: '10px' } },
        PW.seg(UNIVERSES, universe, (u) => { universe = u; zoom = ''; fundWrap.style.display = u === 'fund' ? '' : 'none'; update(); }), fundWrap),
      el('div', { class: 'row', style: { gap: '10px', marginBottom: '10px' } },
        el('span', { class: 'muted small', text: 'Period' }), PW.seg(PERIODS, period, (p) => { period = p; update(); }),
        el('span', { class: 'muted small', text: 'Color' }), PW.seg([['abs', 'Change'], ['rel', 'vs S&P 500']], colorBy, (c) => { colorBy = c; update(); }),
        el('span', { class: 'muted small', text: 'Size' }), PW.seg([['cap', 'Market value'], ['dollar', 'Dollar volume'], ['equal', 'Equal']], sizeBy, (z) => { sizeBy = z; update(); })),
      lapseRow, crumbs, box,
      el('div', { class: 'row', style: { marginTop: '8px' } }, legend, el('span', { class: 'spacer' }),
        el('span', { class: 'muted small', text: 'Click a sector name to zoom in; click a box for the stock page. Hover for a 6-month chart.' }))),
    groupsCard, movers);

  function pick() {
    let items;
    if (universe === 'mine') {
      if (!lt) return [];
      items = lt.companies.filter((c) => S.by[c.s]).slice(0, 300).map((c) => ({ r: S.by[c.s], w: c.value, mine: c }));
    } else if (universe === 'fund') {
      const w = PF.SP500_FUNDS.includes(fund) ? idx.sp500 : PF.NDX_FUNDS.includes(fund) ? idx.ndx : null;
      if (w) items = Object.entries(w).filter(([s]) => S.by[s]).map(([s, x]) => ({ r: S.by[s], w: x }));
      else items = [];  // other funds: filled in below from their top holdings
    } else {
      let rows = S.rows;
      if (universe === 'sp500') rows = rows.filter((r) => (r.idx || '').includes('S'));
      else if (universe === 'ndx') rows = rows.filter((r) => (r.idx || '').includes('N'));
      else if (universe === 'large') rows = rows.filter((r) => r.type === 'stock' && r.mcap >= 10e9);
      else if (universe === 'mid') rows = rows.filter((r) => r.type === 'stock' && r.mcap >= 2e9 && r.mcap < 10e9);
      else if (universe === 'etf') rows = rows.filter((r) => r.type === 'etf' && r.mcap > 0).sort((a, b) => b.mcap - a.mcap).slice(0, 200);
      items = rows.filter((r) => r.mcap > 0).map((r) => ({ r, w: r.mcap }));
    }
    return items.map((it) => {
      const r = it.r;
      const size = universe === 'mine' || universe === 'fund' ? (sizeBy === 'equal' ? 1 : it.w)
        : sizeBy === 'equal' ? 1 : sizeBy === 'dollar' ? (r.price || 0) * (r.avgvol || 0) : it.w;
      const group = universe === 'etf' ? groupEtf(r.ind) : r.sec || 'Other';
      return { ...it, size, group: zoom ? r.ind || 'Other' : group, sector: group };
    }).filter((it) => it.size > 0 && (!zoom || it.sector === zoom));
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
  const valueOf = (r) => {
    const v = r[period];
    if (!isNum(v)) return null;
    return colorBy === 'rel' && isNum(spy[period]) ? v - spy[period] : v;
  };

  let items = [];
  async function draw() {
    items = pick();
    if (universe === 'fund' && !items.length) {  // a fund without full weights: use its top holdings
      const h = await PW.hist(fund);
      items = ((h && h.x && h.x.holdings) || []).filter(([s]) => S.by[s]).map(([s, w]) => ({ r: S.by[s], w, size: w, group: S.by[s].sec || 'Other', sector: S.by[s].sec || 'Other' }));
    }
    const W = box.clientWidth || 1000;
    const H = Math.max(480, Math.min(860, Math.round(W * 0.56)));
    box.style.height = H + 'px';
    const groups = new Map();
    items.forEach((it) => { const g = groups.get(it.group) || []; g.push(it); groups.set(it.group, g); });
    const glist = [...groups.entries()].map(([name, list]) => ({ name, list: list.sort((a, b) => b.size - a.size), total: list.reduce((a, b) => a + b.size, 0) }))
      .sort((a, b) => b.total - a.total);
    const grects = PW.squarify(glist.map((g) => g.total), 0, 0, W, H);
    tiles = [];
    const limit = colorBy === 'rel' ? LIMIT[period] * 0.7 : LIMIT[period];
    const nodes = [];
    glist.forEach((g, gi) => {
      const R = grects[gi];
      const head = R.w > 60 && R.h > 40 ? 17 : 0;
      const label = head ? el(zoom ? 'div' : 'button', {
        class: 'sector-label', type: zoom ? null : 'button', title: zoom ? g.name : `Zoom into ${g.name}`,
        style: zoom ? null : { cursor: 'zoom-in', border: '0', background: 'transparent', textAlign: 'left', font: 'inherit' },
        onclick: zoom ? null : () => { zoom = g.name; update(); },
      }, g.name + (zoom ? '' : ' ›')) : null;
      const sec = el('div', { class: 'sector', style: { left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' } }, label);
      const rects = PW.squarify(g.list.map((it) => it.size), 0, head, R.w, R.h - head);
      g.list.forEach((it, i) => {
        const b = rects[i];
        if (b.w < 1 || b.h < 1) return;
        const v = valueOf(it.r);
        const fs = Math.max(8, Math.min(30, Math.sqrt(b.w * b.h) / 5));
        const t = el('a', { class: 'tile-m', href: 'stock.html?t=' + encodeURIComponent(it.r.t), 'aria-label': `${it.r.t} ${fmt.signedPct(v)}`, style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: PW.heat(v, limit), color: PW.inkOn(PW.heat(v, limit)) } },
          b.w > 22 && b.h > 13 ? el('span', { class: 'tk', style: { fontSize: fs + 'px' }, text: it.r.t }) : null,
          b.w > 40 && b.h > 30 ? el('span', { class: 'pc', style: { fontSize: Math.max(9, fs * 0.55) + 'px' }, text: fmt.signedPct(v) }) : null);
        t.addEventListener('pointerenter', (e) => hover(e, it, v));
        t.addEventListener('pointermove', (e) => hover(e, it, v));
        t.addEventListener('pointerleave', PW.untip);
        sec.append(t);
        tiles.push({ t, s: it.r.t });
      });
      nodes.push(sec);
    });
    box.replaceChildren(...nodes);
    if (!items.length) box.append(el('div', { class: 'empty', text: universe === 'mine' ? 'Add your holdings on the Portfolio page to see this map.' : 'No data for this view.' }));
    const fmtL = (x) => (colorBy === 'rel' ? (x > 0 ? '+' : '') + fmt.num(x, 1) + ' pts' : fmt.signedPct(x, x === 0 ? 0 : 1));
    legend.replaceChildren(...[-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1].map((k) => el('span', { style: { background: PW.heat(k * limit, limit) }, text: fmtL(k * limit) })));
    const uLabel = UNIVERSES.find((u) => u[0] === universe)[1] + (universe === 'fund' ? ` (${fund})` : '');
    crumbs.replaceChildren(el('b', { text: uLabel }), ...(zoom ? [' › ', el('b', { text: zoom }), el('button', { class: 'btn small', type: 'button', style: { marginLeft: '8px' }, onclick: () => { zoom = ''; update(); } }, '← All sectors')] : []));
    drawSide(glist, uLabel);
    if (lapse.i != null) showFrame(lapse.i);
  }
  const sparkCache = {};
  function hover(e, it, v) {
    const r = it.r;
    const plabel = PERIODS.find((p) => p[0] === period)[1];
    const sp = el('div', { style: { marginTop: '6px' } });
    PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${r.n}` }),
      el('div', { class: 'muted small', style: { marginBottom: '4px' }, text: r.type === 'etf' ? r.ind : `${r.sec} · ${r.ind}` }),
      PW.tipRow(plabel + (colorBy === 'rel' ? ' vs S&P 500' : ''), colorBy === 'rel' ? (isNum(v) ? (v > 0 ? '+' : '') + fmt.num(v, 1) + ' pts' : '–') : fmt.signedPct(v)),
      colorBy === 'rel' ? PW.tipRow(plabel, fmt.signedPct(r[period])) : null,
      PW.tipRow('Price', fmt.price(r.price)),
      PW.tipRow(it.mine ? 'Your money in it' : universe === 'fund' ? 'Weight in ' + fund : r.type === 'etf' ? 'Assets' : 'Market cap',
        it.mine ? fmt.money(it.mine.value) : universe === 'fund' ? fmt.pct(it.w, 2) : fmt.big(r.mcap, true)),
      PW.tipRow('P/E', fmt.num(r.pe, 1)), PW.tipRow('RSI', fmt.num(r.rsi, 0)), sp);
    if (sparkCache[r.t]) sp.append(sparkCache[r.t].cloneNode(true));
    else PW.hist(r.t).then((h) => { if (h && h.c) { sparkCache[r.t] = PW.spark(h.c.slice(-126), 220, 46); sp.replaceChildren(sparkCache[r.t].cloneNode(true)); } });
  }
  function drawSide(glist, uLabel) {
    const plabel = PERIODS.find((p) => p[0] === period)[1];
    const withV = items.filter((it) => isNum(it.r[period]));
    const top = withV.slice().sort((a, b) => b.r[period] - a.r[period]);
    const up = withV.filter((it) => it.r[period] > 0).length;
    sub.textContent = `${uLabel}${zoom ? ' › ' + zoom : ''}, ${plabel}: ${fmt.int(up)} up, ${fmt.int(withV.length - up)} down · prices as of the ${fmt.dateLong(S.asof)} close`;
    // groups table: size-weighted change and breadth per sector or industry
    const gw = glist.map((g) => {
      const vals = g.list.filter((it) => isNum(it.r[period]));
      const w = vals.reduce((a, it) => a + it.size, 0) || 1;
      return { name: g.name, n: g.list.length, size: g.total, chg: vals.reduce((a, it) => a + it.size * it.r[period], 0) / w,
        up: vals.length ? (vals.filter((it) => it.r[period] > 0).length / vals.length) * 100 : null,
        best: vals.slice().sort((a, b) => b.r[period] - a.r[period])[0], worst: vals.slice().sort((a, b) => a.r[period] - b.r[period])[0] };
    });
    groupsCard.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: zoom ? `Industries in ${zoom}` : 'Sectors on this map' }),
      el('span', { class: 'muted small', text: `${plabel}, weighted by box size` })),
    PW.table([
      { key: 'name', label: zoom ? 'Industry' : 'Sector', fmt: (g) => (zoom ? g.name : el('a', { href: '#', onclick: (e) => { e.preventDefault(); zoom = g.name; update(); }, text: g.name })) },
      { key: 'n', label: 'Count', num: true },
      { key: 'chg', label: plabel, num: true, fmt: (g) => PW.signed(g.chg, fmt.signedPct, 2) },
      { key: 'up', label: 'Share up', num: true, fmt: (g) => fmt.pct(g.up, 0) },
      { key: 'best', label: 'Best', sort: (g) => g.best && g.best.r[period], fmt: (g) => (g.best ? el('span', null, PW.tickerLink(g.best.r.t), ' ', PW.signed(g.best.r[period], fmt.signedPct, 1)) : '–') },
      { key: 'worst', label: 'Worst', sort: (g) => g.worst && g.worst.r[period], fmt: (g) => (g.worst ? el('span', null, PW.tickerLink(g.worst.r.t), ' ', PW.signed(g.worst.r[period], fmt.signedPct, 1)) : '–') },
    ], gw, { sort: 'chg' }));
    const list = (title, arr) => el('section', { class: 'card' }, el('h2', { text: title }),
      PW.bars(arr.slice(0, 12).map((it) => ({ label: `${it.r.t} · ${it.r.n}`, value: it.r[period], href: 'stock.html?t=' + it.r.t }))));
    movers.replaceChildren(list('Biggest gains', top), list('Biggest losses', top.slice().reverse()));
    PW.claude.page = () => `I am on the Market map (${uLabel}${zoom ? ', zoomed into ' + zoom : ''}, ${plabel}, colored by ${colorBy === 'rel' ? 'change vs the S&P 500' : 'change'}, as of ${S.asof}). ${up} up, ${withV.length - up} down. ` +
      `By group: ${gw.map((g) => `${g.name} ${fmt.signedPct(g.chg)}`).join(', ')}. Biggest gains: ${top.slice(0, 8).map((it) => `${it.r.t} ${fmt.signedPct(it.r[period])}`).join(', ')}. ` +
      `Biggest losses: ${top.slice(-8).reverse().map((it) => `${it.r.t} ${fmt.signedPct(it.r[period])}`).join(', ')}.`;
  }
  function update() {
    const q = new URLSearchParams({ u: universe, p: period, c: colorBy, z: sizeBy });
    if (universe === 'fund') q.set('f', fund);
    if (zoom) q.set('s', zoom);
    history.replaceState(null, '', '?' + q.toString());
    draw();
  }
  PW.drawn(() => { draw(); });

  // ---------- the overview header ----------
  {
    const mem = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg) && r.mcap > 0), cap = mem.reduce((a, r) => a + r.mcap, 0);
    const secs = new Map(); mem.forEach((r) => { const k = r.sec || 'Other'; const q = secs.get(k) || { k, c: 0, m: 0 }; q.c += r.mcap; q.m += r.mcap * r.chg; secs.set(k, q); });
    const sl = [...secs.values()].map((q) => ({ k: q.k, chg: q.m / q.c })).sort((a, b) => b.chg - a.chg), best = sl[0], worst = sl[sl.length - 1];
    const sorted = mem.slice().sort((a, b) => b.chg - a.chg), wavg = mem.reduce((a, r) => a + r.mcap * r.chg, 0) / (cap || 1);
    const head = main.querySelector('.page-head');
    if (head && best) head.after(PW.pageOverview({ eyebrow: `THE S&P 500 · ${fmt.date(S.asof, { month: 'short', day: 'numeric' }).toUpperCase()} CLOSE`,
      title: `${worst.k} ${worst.chg < 0 ? 'fell' : 'rose'} most; ${best.k.toLowerCase()} ${best.chg >= 0 ? 'led' : 'held up best'}.`,
      deck: 'Every company sized by its value and colored by its move. Change the period, size or color below; click a sector to zoom in.',
      stats: [['Value-weighted', fmt.signedPct(wavg, 2), 'the whole index', PW.css(wavg >= 0 ? '--up' : '--down')], ['Rose / fell', `${mem.filter((r) => r.chg > 0).length} / ${mem.filter((r) => r.chg < 0).length}`],
        ['Best sector', fmt.signedPct(best.chg, 2), best.k, PW.css(best.chg >= 0 ? '--up' : '--down')], ['Worst sector', fmt.signedPct(worst.chg, 2), worst.k, PW.css(worst.chg >= 0 ? '--up' : '--down')],
        ['Top gainer', fmt.signedPct(sorted[0].chg, 1), sorted[0].t, PW.css('--up')], ['Top loser', fmt.signedPct(sorted[sorted.length - 1].chg, 1), sorted[sorted.length - 1].t, PW.css('--down')]] }));
  }
});
