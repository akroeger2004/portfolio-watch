/* Terminal panels for the Desk. Each panel is {t: title, w: width out of 12, h: rows, link: follows the
   linked sector, about: one line for the Add menu, make() -> {say, body, after?}}. Also defines the
   screener signals, the plain-English screen parser and the "desk says" readings, shared with desk.js. */
window.DESK_PANELS = function (DK) {
  'use strict';
  const { el, svg, fmt, isNum, S, M, fg, cal, ch, idx, news, v, lt, isSample, hist, today, g, css, pos, short, heat, members, expo, SHORT, ago, link } = DK;
  const go = (t, tab) => DK.openSecurity(t, tab);
  const inSec = (r) => !link.sec || (r && r.sec === link.sec);
  const tk = (t) => el('a', { class: 'tk', href: 'stock.html?t=' + encodeURIComponent(t), onclick: (e) => { e.preventDefault(); go(t); }, text: t });
  const chg = (x, d = 2) => el('span', { class: 'c ' + pos(x), text: fmt.signedPct(x, d) });
  const bar = (pct, color) => el('div', { class: 'hbar' }, el('i', { style: { width: Math.max(1.5, Math.min(100, pct)) + '%', background: color } }));
  const sub = (t) => el('div', { class: 'pnl-sub', text: t });
  const empty = (t) => el('div', { class: 'pnl-empty', text: t });
  const byCap = (a, b) => (b.mcap || 0) - (a.mcap || 0);
  const secName = (s) => SHORT[s] || s;
  const money = (x) => (Math.abs(x) >= 1e9 ? fmt.big(x, true) : Math.abs(x) >= 1e6 ? '$' + fmt.num(x / 1e6, 1) + 'M' : fmt.money(x, 0));
  const headline = (t) => (news && news.by && news.by[t] ? news.by[t][0] : null);
  const newsLink = (x) => el('a', { class: 'hl', href: x.link, target: '_blank', rel: 'noopener noreferrer', text: x.t });

  // yearly dividend income on one holding: the dividend rate, or for funds the yield
  DK.yearlyIncome = (h) => {
    const r = h.row;
    if (!r || !isNum(h.value)) return 0;
    if (isNum(r.divrate) && r.divrate > 0) return r.divrate * h.sh;
    const y = r.type === 'etf' ? r.yld : r.divy;
    return isNum(y) ? (h.value * y) / 100 : 0;
  };

  // ---------- screener signals and plain-English screens (also used by the command line) ----------
  const big = (r) => (r.mcap || 0) >= 3e8;
  const COLS = {
    chg: ['Today', (r) => fmt.signedPct(r.chg)], vol: ['Volume', (r) => fmt.big(r.vol)], relvol: ['Vs normal', (r) => fmt.num(r.relvol, 1) + '×'],
    h52: ['From high', (r) => fmt.signedPct(r.h52, 1)], l52: ['Above low', (r) => fmt.pct(r.l52, 1)], rsi: ['RSI', (r) => fmt.num(r.rsi, 0)],
    gc: ['Crossed', (r) => r.gc + 'd ago'], dc: ['Crossed', (r) => r.dc + 'd ago'], gap: ['Gap', (r) => fmt.signedPct(r.gap, 1)],
    earn: ['Reports', (r) => fmt.date(r.earn)], pe: ['P/E', (r) => fmt.num(r.pe, 1)], revg: ['Sales growth', (r) => fmt.signedPct(r.revg, 0)],
    divy: ['Yield', (r) => fmt.pct(r.divy, 2)], pytd: ['YTD', (r) => fmt.signedPct(r.pytd, 1)],
  };
  const SIGNALS = {
    gainers: { label: 'Top gainers', test: (r) => big(r) && r.price >= 5 && r.chg > 0, sort: (a, b) => b.chg - a.chg, col: 'chg', top: 50, count: (r) => big(r) && r.price >= 5 && r.chg >= 5, countLabel: 'Up 5% or more' },
    losers: { label: 'Top losers', test: (r) => big(r) && r.price >= 5 && r.chg < 0, sort: (a, b) => a.chg - b.chg, col: 'chg', top: 50, count: (r) => big(r) && r.price >= 5 && r.chg <= -5, countLabel: 'Down 5% or more' },
    active: { label: 'Most active', test: (r) => isNum(r.vol), sort: (a, b) => b.vol - a.vol, col: 'vol', top: 50, hide: true },
    unusual: { label: 'Unusual volume', test: (r) => r.relvol >= 2 && r.avgvol >= 1e5, sort: (a, b) => b.relvol - a.relvol, col: 'relvol' },
    highs: { label: 'New 52-week highs', test: (r) => r.nh === 1, sort: byCap, col: 'h52' },
    lows: { label: 'New 52-week lows', test: (r) => r.nl === 1, sort: byCap, col: 'l52' },
    oversold: { label: 'Oversold (RSI under 30)', test: (r) => big(r) && isNum(r.rsi) && r.rsi < 30, sort: (a, b) => a.rsi - b.rsi, col: 'rsi' },
    overbought: { label: 'Overbought (RSI over 70)', test: (r) => big(r) && r.rsi > 70, sort: (a, b) => b.rsi - a.rsi, col: 'rsi' },
    golden: { label: 'Golden cross (20 days)', test: (r) => r.gc != null, sort: byCap, col: 'gc' },
    death: { label: 'Death cross (20 days)', test: (r) => r.dc != null, sort: byCap, col: 'dc' },
    gapup: { label: 'Gap up', test: (r) => big(r) && r.gap >= 2, sort: (a, b) => b.gap - a.gap, col: 'gap' },
    gapdown: { label: 'Gap down', test: (r) => big(r) && isNum(r.gap) && r.gap <= -2, sort: (a, b) => a.gap - b.gap, col: 'gap' },
    earnings: { label: 'Earnings this week', test: (r) => !!r.earn && r.earn >= today && r.earn <= PW.addDays(today, 7), sort: byCap, col: 'earn' },
    value: { label: 'Cheap and profitable', test: (r) => r.pe > 0 && r.pe < 15 && r.roe > 15 && r.mcap >= 2e9 && isNum(r.de) && r.de < 1, sort: (a, b) => a.pe - b.pe, col: 'pe' },
    growth: { label: 'Fast growers', test: (r) => r.revg > 20 && r.epsg > 20 && r.mcap >= 2e9, sort: (a, b) => b.revg - a.revg, col: 'revg' },
    dividend: { label: 'Dividend payers', test: (r) => r.divy > 3 && r.mcap >= 1e10 && isNum(r.payout) && r.payout < 50, sort: (a, b) => b.divy - a.divy, col: 'divy' },
  };
  const signalRows = (id) => { const s = SIGNALS[id]; return S.rows.filter((r) => s.test(r) && inSec(r)).sort(s.sort); };
  function openSignal(id) {
    const s = SIGNALS[id];
    const rows = signalRows(id);
    DK.openList((s.top ? `Top ${Math.min(s.top, rows.length)} ` + s.label.replace(/^Top /, '').replace(/^Most /, 'most ') : s.label) + (link.sec ? ` · ${link.sec}` : ''),
      s.top ? rows.slice(0, s.top) : rows, { col: COLS[s.col], href: 'screener.html#sig=' + id });
  }

  function parseScreen(text) {  // the screener's plain-English search, as row tests
    const q = ' ' + (text || '').toLowerCase().replace(/[,;]/g, ' ').replace(/\.(?!\d)/g, ' ') + ' ';
    const tests = [], said = [];
    let sort = byCap, col = null;
    const has = (re) => re.test(q);
    const add = (label, fn) => { said.push(label); tests.push(fn); };
    const SEC = [[/\b(tech|technology|software|semis?|semiconductors?|chips?)\b/, 'Technology'], [/\b(health ?care|biotech|pharma|medical)\b/, 'Healthcare'],
      [/\b(banks?|financials?|insurance|finance)\b/, 'Financial Services'], [/\b(energy|oil|gas)\b/, 'Energy'], [/\b(utilit(y|ies))\b/, 'Utilities'],
      [/\b(real estate|reits?)\b/, 'Real Estate'], [/\b(industrials?|defense|aerospace|machinery)\b/, 'Industrials'], [/\b(materials?|mining|chemicals?)\b/, 'Basic Materials'],
      [/\b(staples|consumer defensive|food|beverages?)\b/, 'Consumer Defensive'], [/\b(retail|consumer discretionary|consumer cyclical|autos?|restaurants?)\b/, 'Consumer Cyclical'],
      [/\b(media|telecom|communication|internet)\b/, 'Communication Services']];
    const secHit = SEC.find(([re]) => has(re));
    if (secHit) add('sector ' + secHit[1], (r) => r.sec === secHit[1]);
    if (has(/\betfs?\b|\bfunds?\b/)) add('ETFs', (r) => r.type === 'etf');
    else tests.push((r) => r.type === 'stock');
    if (has(/\bs&p ?500\b|\bs&p\b/)) add('in the S&P 500', (r) => (r.idx || '').includes('S'));
    else if (has(/\bnasdaq ?100\b/)) add('in the Nasdaq-100', (r) => (r.idx || '').includes('N'));
    if (has(/\bmega ?caps?\b/)) add('over $200B', (r) => r.mcap >= 2e11);
    else if (has(/\blarge ?caps?\b|\bbig compan/)) add('over $10B', (r) => r.mcap >= 1e10);
    else if (has(/\bmid ?caps?\b/)) add('$2B–$10B', (r) => r.mcap >= 2e9 && r.mcap < 1e10);
    else if (has(/\bsmall ?caps?\b/)) add('$300M–$2B', (r) => r.mcap >= 3e8 && r.mcap < 2e9);
    else if (has(/\bmicro ?caps?\b|\bpenny\b/)) add('under $300M', (r) => r.mcap < 3e8);
    const amt = (m) => parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] || '').toLowerCase()] || 1);
    let m = q.match(/(?:under|below|less than|smaller than)\s+\$?(\d+(?:\.\d+)?)\s*([kmbt])\b/);
    if (m) { const x = amt(m); add('market cap under ' + fmt.big(x, true), (r) => r.mcap < x); }
    m = q.match(/(?:over|above|more than|bigger than|at least)\s+\$?(\d+(?:\.\d+)?)\s*([kmbt])\b/);
    if (m) { const x = amt(m); add('market cap over ' + fmt.big(x, true), (r) => r.mcap >= x); }
    m = q.match(/(?:price |priced |shares )?(?:under|below)\s+\$(\d+(?:\.\d+)?)(?!\s*[kmbt])\b/);
    if (m) { const x = +m[1]; add('price under $' + m[1], (r) => r.price < x); }
    if (has(/\bcheap\b|\bvalue\b|\bundervalued\b|\blow p\/?e\b/)) { add('P/E under 15', (r) => r.pe > 0 && r.pe < 15); sort = (a, b) => a.pe - b.pe; col = 'pe'; }
    else if (has(/\bexpensive\b|\bhigh p\/?e\b/)) add('P/E over 50', (r) => r.pe > 50);
    else if (has(/\bprofitable\b|\bmaking money\b|\bearnings positive\b/)) add('profitable', (r) => r.pe > 0);
    if (has(/\bhigh dividends?\b|\bhigh yield\b|\bincome\b/)) { add('dividend over 3%', (r) => r.divy > 3); sort = (a, b) => b.divy - a.divy; col = 'divy'; }
    else if (has(/\bdividends?\b|\bpays? (a )?dividend/)) { add('pays a dividend', (r) => r.divy > 0); col = col || 'divy'; }
    if (has(/\bfast[- ]growing\b|\bhigh growth\b|\bgrowth\b|\bgrowing\b/)) { add('sales growth over 20%', (r) => r.revg > 20); col = col || 'revg'; }
    if (has(/\bhigh margins?\b|\bvery profitable\b/)) add('net margin over 20%', (r) => r.npm > 20);
    if (has(/\blow debt\b|\bno debt\b/)) add('debt/equity under 0.5', (r) => isNum(r.de) && r.de < 0.5);
    if (has(/\boversold\b/)) { add('RSI under 30', (r) => isNum(r.rsi) && r.rsi < 30); sort = (a, b) => a.rsi - b.rsi; col = 'rsi'; }
    if (has(/\boverbought\b/)) { add('RSI over 70', (r) => r.rsi > 70); sort = (a, b) => b.rsi - a.rsi; col = 'rsi'; }
    if (has(/\bnew highs?\b|\b52[- ]week highs?\b|\ball[- ]time highs?\b/)) add('new 52-week high', (r) => r.nh === 1);
    else if (has(/\bnear (their |its )?highs?\b/)) { add('within 5% of the high', (r) => r.h52 >= -5); col = col || 'h52'; }
    else if (has(/\bnew lows?\b|\b52[- ]week lows?\b/)) add('new 52-week low', (r) => r.nl === 1);
    else if (has(/\bbeaten[- ]down\b|\bcrushed\b|\bfallen\b|\bdown big\b/)) { add('30%+ below the high', (r) => r.h52 <= -30); col = col || 'h52'; }
    if (has(/\buptrend\b|\bmomentum\b|\btrending up\b|\bstrong trend\b/)) add('above the 200-day, 50-day over 200-day', (r) => r.s200 > 0 && isNum(r.s50) && r.s50 < r.s200);
    if (has(/\bdowntrend\b|\btrending down\b/)) add('below the 200-day', (r) => isNum(r.s200) && r.s200 < 0);
    if (has(/\bgolden cross\b/)) { add('golden cross', (r) => r.gc != null); col = 'gc'; }
    if (has(/\blow volatility\b|\bsafe\b|\bstable\b|\bdefensive\b/)) add('volatility under 20%', (r) => isNum(r.vol1m) && r.vol1m < 20);
    if (has(/\bvolatile\b|\bhigh volatility\b/)) add('volatility over 60%', (r) => r.vol1m > 60);
    if (has(/\bshort squeeze\b|\bhighly shorted\b|\bhigh short\b/)) add('short float over 20%', (r) => r.shortf > 20);
    if (has(/\banalysts? (like|love|buy)\b|\bstrong buy\b|\bbuy rated\b/)) add('analysts rate it a buy', (r) => isNum(r.rec) && r.rec <= 2.2);
    if (has(/\bupside\b|\bundervalued by analysts\b/)) add('target upside over 20%', (r) => r.upside > 20);
    if (has(/\bunusual volume\b|\bheavy volume\b/)) { add('volume 2× normal', (r) => r.relvol >= 2); col = 'relvol'; }
    if (has(/\bearnings (this|next) week\b|\breporting soon\b/)) { add('earnings in the next 7 days', SIGNALS.earnings.test); col = 'earn'; }
    if (has(/\bipos?\b|\bnew listings?\b/)) { const y = +today.slice(0, 4) - 1; add('IPO in the last year', (r) => r.ipo >= y); }
    if (has(/\bgainers?\b|\bup today\b/)) { add('up today', (r) => r.chg > 0); sort = (a, b) => b.chg - a.chg; col = 'chg'; }
    if (has(/\blosers?\b|\bdown today\b/)) { add('down today', (r) => r.chg < 0); sort = (a, b) => a.chg - b.chg; col = 'chg'; }
    if (!said.length) return null;
    return { tests, said, sort, col: COLS[col || 'pytd'] };
  }

  // ---------- plain-English readings of the day ----------
  function insights() {
    const out = [];
    const b = M.breadth && M.breadth.sp500;
    if (b && b.above50 && b.above50.length) {
      const now = b.above50[b.above50.length - 1];
      let since = null;
      for (let i = b.above50.length - 2; i >= 0; i--) if (isNum(b.above50[i]) && b.above50[i] <= now) { since = M.breadth.dates[i]; break; }
      out.push(`${now < 50 ? 'Only ' : ''}${Math.round(now)}% of S&P 500 stocks are above their 50-day average${since ? `, the ${now < 50 ? 'fewest' : 'most'} since ${fmt.date(since)}` : ', the fewest in a year'}.`);
    }
    const highs = S.rows.filter((r) => r.nh === 1 && r.mcap >= 2e9).length, lows = S.rows.filter((r) => r.nl === 1 && r.mcap >= 2e9).length;
    out.push(`${lows} stocks over $2B hit 52-week lows today; ${highs} hit highs.`);
    if (fg && fg.history) {
      let n = 0;
      const fear = fg.score < 45;
      for (let i = fg.history.length - 1; i >= 0 && (fg.history[i][1] < 45) === fear; i--) n++;
      out.push(`Fear & Greed has been ${fear ? 'in fear' : 'out of fear'} for ${n} straight readings.`);
    }
    const tnx = M.fred && M.fred.DGS10;
    if (tnx && tnx.length > 22) { const a = tnx[tnx.length - 22][1], z = tnx[tnx.length - 1][1]; out.push(`The 10-year Treasury yields ${fmt.num(z, 2)}%, ${z >= a ? 'up' : 'down'} ${Math.round(Math.abs(z - a) * 100)} basis points in a month.`); }
    if (cal && cal.results) {
      const r = cal.results.filter(([s, , , , , surprise]) => S.by[s] && (S.by[s].idx || '').includes('S') && isNum(surprise));
      if (r.length > 20) out.push(`${Math.round((r.filter((x) => x[5] > 0).length / r.length) * 100)}% of S&P 500 companies that reported since ${fmt.date(r.reduce((a, x) => (x[1] < a ? x[1] : a), today))} beat estimates.`);
    }
    const unusual = S.rows.filter((r) => r.relvol >= 3 && r.mcap >= 1e9).length;
    if (unusual) out.push(`${unusual} stocks over $1B traded at three times their normal volume.`);
    if (ch && ch.analysts) { const n = ch.analysts.filter((e) => e.d >= PW.addDays(today, -7)).length; if (n) out.push(`${n} analyst rating or target changes in the last week.`); }
    if (lt && lt.companies[0]) out.push(`${isSample ? 'The sample portfolio’s' : 'Your'} largest exposure is ${lt.companies[0].s}: ${fmt.pct(lt.companies[0].pct, 1)} of the money, counting ETFs.`);
    return out;
  }

  // ---------- shared pieces for the richer panels ----------
  const PERIODS = [['1D', 'chg'], ['1W', 'pw'], ['1M', 'pm'], ['YTD', 'pytd']];
  const perWord = { chg: 'today', pw: 'this week', pm: 'this month', pytd: 'this year' };
  function sparkOf(t, n, w, h) {  // a sparkline that fills in once the price history arrives
    const box = el('span', { class: 'sp-box', style: { width: w + 'px', height: h + 'px' } });
    PW.hist(t).then((x) => { if (x && x.c) box.replaceChildren(PW.spark(x.c.slice(-n), w, h)); }).catch(() => {});
    return box;
  }
  function rangeBar(vals, now, label) {  // where the last price sits between the period's low and high
    const ok = (vals || []).filter(isNum);
    if (ok.length < 2 || !isNum(now)) return el('span', { class: 'rng' });
    const lo = Math.min(...ok, now), hi = Math.max(...ok, now), f = (now - lo) / (hi - lo || 1);
    return el('span', { class: 'rng', title: `${label || 'Range'}: ${fmt.num(lo, 2)} to ${fmt.num(hi, 2)}` }, el('i', { style: { left: (f * 100).toFixed(1) + '%' } }));
  }
  function dial(score, size) {  // a small half-circle dial, 0 to 100
    const r = size / 2 - 4, cx = size / 2, cy = size / 2 + 2, a = Math.PI * (1 - Math.max(0, Math.min(100, score)) / 100);
    const ex = cx + r * Math.cos(a), ey = cy - r * Math.sin(a);
    const col = score < 25 ? 'var(--neg)' : score < 45 ? '#e3a27a' : score <= 55 ? '#EDE6D6' : score <= 75 ? '#a7dcc0' : 'var(--pos)';
    return svg('svg', { viewBox: `0 0 ${size} ${size / 2 + 6}`, width: size, height: size / 2 + 6, class: 'dial', 'aria-hidden': 'true' },
      svg('path', { d: `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}`, class: 'dial-bg' }),
      svg('path', { d: `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`, style: `stroke:${col}`, class: 'dial-v' }),
      svg('circle', { cx: ex.toFixed(1), cy: ey.toFixed(1), r: 2.6, fill: '#EDE6D6' }));
  }
  const tipOn = (node, rows) => {
    node.addEventListener('pointermove', (e) => PW.tip(e, ...rows()));
    node.addEventListener('pointerleave', PW.untip);
  };
  const addMonth = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; y += Math.floor((m - 1) / 12); m = (((m - 1) % 12) + 12) % 12 + 1; return y + '-' + String(m).padStart(2, '0'); };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- panels ----------
  const GROUPS = [['Indices', ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX']], ['Rates and the dollar', ['^TNX', 'DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GBPUSD=X']],
    ['Commodities', ['CL=F', 'NG=F', 'GC=F', 'SI=F', 'HG=F']], ['Crypto', ['BTC-USD', 'ETH-USD']], ['Futures', ['ES=F', 'NQ=F', 'YM=F', 'RTY=F']]];
  function pMarket(per = 'chg') {
    const spx = g['^GSPC'] || {}, vix = g['^VIX'];
    const rowOf = (x) => el('div', { class: 'q-row mk-row' }, el('button', { type: 'button', class: 'n mk-live', title: `Open ${x.name} as a live chart`, onclick: () => PW.live(x.s, { name: x.name }), text: x.name.replace('Treasury yield', 'yield') }),
      el('span', { class: 'p', text: x.s === '^TNX' ? fmt.num(x.price, 2) + '%' : fmt.price(x.price) }), chg(x[per]), rangeBar(x.spark, x.price, 'Six-month range'));
    return {
      say: el('span', null, `S&P 500 ${spx[per] >= 0 ? 'up' : 'down'} `, el('em', { text: fmt.pct(Math.abs(spx[per]), 2) }), ` ${perWord[per]}` + (vix ? `; the VIX at ${fmt.num(vix.price, 1)}.` : '.')),
      body: el('div', null, el('div', { class: 'q-row mk-row mk-h' }, el('span'), el('span', { text: 'LAST' }), el('span', { text: perWord[per].toUpperCase() }), el('span', { text: '6-MONTH RANGE' })),
        GROUPS.map(([name, syms]) => { const rows = syms.filter((s) => g[s]).map((s) => rowOf(g[s])); return rows.length ? [sub(name), rows] : null; })),
    };
  }

  function pPort() {
    if (!v) {
      return { say: 'No portfolio in this browser yet.', body: el('div', null, el('p', { class: 'pnl-note', text: 'Import your holdings or load the sample portfolio on the home page; everything stays in this browser.' }), el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' })) };
    }
    const mover = v.rows.filter((r) => isNum(r.day)).sort((a, b) => Math.abs(b.day) - Math.abs(a.day))[0];
    const since = hist && isNum(hist.ret) ? el('div', { class: 'port-since' },
      el('span', null, (hist.from ? `Since ${fmt.date(hist.from, { month: 'short', year: 'numeric' })}: ` : 'Past year: '), el('b', { class: pos(hist.ret), text: fmt.signedPct(hist.ret, 1) })),
      el('span', null, 'S&P 500: ', el('b', { class: pos(hist.spyRet), text: fmt.signedPct(hist.spyRet, 1) })),
      isNum(v.depGain) ? el('span', null, `vs ${fmt.money(v.deposits, 0)} deposited: `, el('b', { class: pos(v.depGain), text: fmt.signedMoney(v.depGain, 0) })) : null) : null;
    return {
      say: el('span', null, isSample ? el('em', { text: 'Sample portfolio · ' }) : null, `${v.day < 0 ? 'Down' : 'Up'} `, el('em', { text: fmt.money(Math.abs(v.day), 0) }),
        ' today' + (mover ? `; ${mover.s} did the most (${fmt.signedMoney(mover.day, 0)}).` : '.')),
      body: el('div', null,
        el('div', { class: 'port-top' }, el('span', { class: 'big-num', text: fmt.money(v.total, 0) }), el('span', { class: pos(v.day), text: `${fmt.signedMoney(v.day)} (${fmt.signedPct(v.dayPct)})` })),
        since,
        v.rows.slice(0, 7).map((r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 64px 74px' } }, tk(r.s),
          bar(r.weight, 'linear-gradient(90deg, var(--mood-1), var(--mood-2))'), chg(r.chg), el('span', { class: 'p', text: fmt.money(r.value, 0) }))),
        lt ? [sub('Your top companies, counting your ETFs'), lt.companies.slice(0, 5).map((c) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 74px' } },
          tk(c.s), bar(c.pct * 2.5, 'var(--amber)'), el('span', { class: 'p', text: fmt.money(c.value, 0) })))] : null),
    };
  }

  function pFear() {
    if (!fg) return { say: 'Fear & Greed is unavailable today.', body: el('div') };
    const histv = (fg.history || []).slice(-252).map((x) => x[1]);
    return {
      say: el('span', null, 'The index reads ', el('em', { text: `${Math.round(fg.score)}, ${fg.rating}` }), `: ${fg.score < fg.previous.close ? 'more fearful' : 'less fearful'} than yesterday (${Math.round(fg.previous.close)}).`),
      body: el('div', null,
        el('div', { class: 'fg-top' }, el('div', { class: 'fg-big' }, dial(fg.score, 96), el('b', { text: String(Math.round(fg.score)) }), el('span', { text: fg.rating.toUpperCase() })),
          el('div', { class: 'fg-line' }, el('span', { class: 'fg-cap', text: 'PAST YEAR · 50 = NEUTRAL' }), miniLine(histv, { lo: 0, hi: 100, ref: 50, h: 70 }))),
        el('div', { class: 'fg-parts2' }, fg.parts.map((p) => el('div', { class: 'fg-p', title: p.about || p.name }, dial(p.score, 52), el('b', { text: String(Math.round(p.score)) }), el('span', { text: p.name }))))),
    };
  }

  let mhP = null;
  function pHeat() {
    const list = members.filter((r) => inSec(r) && r.mcap > 0);
    const box = el('div', { class: 'mini-map', title: 'Click a company to open it' });
    const tiles = [];
    const dayLabel = el('span', { class: 'hr-d', text: fmt.date(S.asof).toUpperCase() });
    const range = el('input', { type: 'range', min: '0', max: '0', value: '0', step: '1', 'aria-label': 'Day to show', disabled: true });
    const play = el('button', { type: 'button', class: 'hr-play', title: 'Replay the last 60 trading days', disabled: true, text: '▶ REPLAY' });
    const paintTile = (t, x) => {
      const bg = isNum(x) ? heat(x) : '#1a2030';
      t.node.style.background = bg; t.node.style.color = PW.inkOn(bg);
      if (t.small) t.small.textContent = isNum(x) ? fmt.signedPct(x, 1) : '';
    };
    let mh = null, timer = null;
    const show = (i) => { tiles.forEach((t) => paintTile(t, mh.chg[t.r.t] ? mh.chg[t.r.t][i] : null)); dayLabel.textContent = fmt.date(mh.dates[i]).toUpperCase(); range.value = String(i); };
    const stop = () => { clearInterval(timer); timer = null; play.textContent = '▶ REPLAY'; };
    play.addEventListener('click', () => {
      if (!mh) return;
      if (timer) { stop(); return; }
      let i = +range.value >= mh.dates.length - 1 ? 0 : +range.value;
      play.textContent = '❚❚ PAUSE';
      timer = setInterval(() => { if (!box.isConnected) { stop(); return; } show(i); i += 1; if (i >= mh.dates.length) stop(); }, 160);
    });
    range.addEventListener('input', () => { if (mh) { stop(); show(+range.value); } });
    const after = () => {
      const Wb = box.clientWidth || 500, Hb = box.clientHeight || 220;
      const groups = [];
      if (link.sec) groups.push({ k: link.sec, list: list.slice().sort(byCap) });
      else {
        const m = new Map();
        list.forEach((r) => { const k = r.sec || 'Other'; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
        m.forEach((l, k) => groups.push({ k, list: l.sort(byCap) }));
      }
      groups.forEach((x) => { x.total = x.list.reduce((a, r) => a + r.mcap, 0); });
      groups.sort((a, b) => b.total - a.total);
      const gr = PW.squarify(groups.map((x) => x.total), 0, 0, Wb, Hb);
      groups.forEach((x, i) => {
        const R = gr[i];
        PW.squarify(x.list.map((r) => r.mcap), R.x, R.y, R.w, R.h).forEach((b, j) => {
          const r = x.list[j];
          if (b.w < 1 || b.h < 1) return;
          const small = b.w > 54 && b.h > 34 ? el('small', { text: fmt.signedPct(r.chg, 1) }) : null;
          const t = el('div', { role: 'link', tabindex: '-1', 'aria-label': `${r.t} ${fmt.signedPct(r.chg)}`, style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: heat(r.chg), color: PW.inkOn(heat(r.chg)) } },
            b.w > 30 && b.h > 14 ? r.t : '', small);
          t.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow(mh && +range.value < mh.dates.length - 1 ? fmt.date(mh.dates[+range.value]) : 'Today', fmt.signedPct(mh && mh.chg[r.t] ? mh.chg[r.t][+range.value] : r.chg)), PW.tipRow('Market value', fmt.big(r.mcap, true))));
          t.addEventListener('pointerleave', PW.untip);
          t.addEventListener('click', () => { PW.untip(); go(r.t); });
          box.append(t);
          tiles.push({ r, node: t, small });
        });
      });
      if (!mhP) mhP = PW.optional('maphistory.json');
      mhP.then((d) => {
        if (!d || !d.dates || !d.dates.length) return;
        mh = d;
        range.max = String(d.dates.length - 1); range.value = range.max; range.disabled = false; play.disabled = false;
      });
    };
    const up = list.filter((r) => r.chg > 0).length, down = list.filter((r) => r.chg < 0).length;
    const heavy = list.slice().sort((a, b) => Math.abs(b.mcap * b.chg) - Math.abs(a.mcap * a.chg))[0];
    const secs = (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg);
    const tone = g['^GSPC'] && g['^GSPC'].chg < 0 ? secs[0] : secs[secs.length - 1];
    return {
      say: link.sec ? el('span', null, `${link.sec}: ${up} up, ${down} down; `, el('em', { text: heavy ? heavy.t : '' }), heavy ? ` mattered most (${fmt.signedPct(heavy.chg, 1)}).` : '.')
        : el('span', null, `${up} up, ${down} down. `, el('em', { text: tone ? tone.name : '' }), ' set the tone. Replay the last 60 days below.'),
      body: el('div', { class: 'heat-wrap' }, box, el('div', { class: 'hr-ctl' }, play, range, dayLabel)), after,
    };
  }

  function pMovers(per = 'chg') {
    const list = members.filter((r) => inSec(r) && isNum(r[per])).sort((a, b) => a[per] - b[per]);
    if (!list.length) return { say: 'No companies to show.', body: el('div') };
    const top = list.slice(-4).reverse(), bottom = list.slice(0, 4);
    const n = per === 'pytd' ? 250 : per === 'pm' ? 23 : 21;
    const card = (r) => {
      const h = headline(r.t);
      return el('div', { class: 'mv-card' },
        el('div', { class: 'mc-top' }, el('span', { class: 'tk-live' }, tk(r.t), PW.liveBtn(r.t, { row: r, name: `${r.t} · ${short(r.n)}`, label: '' })), el('b', { class: pos(r[per]), text: fmt.signedPct(r[per], 1) })),
        el('div', { class: 'mc-mid' }, sparkOf(r.t, n, 92, 22), per === 'chg' && isNum(r.relvol) ? el('span', { class: 'mc-vol', title: 'Volume against its normal level', text: fmt.num(r.relvol, 1) + '× VOL' }) : el('span', { class: 'mc-vol', text: fmt.big(r.mcap, true) })),
        el('div', { class: 'mc-why' }, h ? newsLink(h) : el('span', { text: short(r.n) })));
    };
    return {
      say: el('span', null, el('em', { text: top[0].t }), ` led (${fmt.signedPct(top[0][per], 1)}); `, el('em', { text: bottom[0].t }), ` lagged (${fmt.signedPct(bottom[0][per], 1)}) ${perWord[per]}` + (link.sec ? ` in ${link.sec.toLowerCase()}.` : '.')),
      body: el('div', { class: 'mv-cols' }, el('div', null, sub('Leaders'), top.map(card)), el('div', null, sub('Laggards'), bottom.map(card))),
    };
  }

  function pSectors() {
    const secs = (M.sectors || []).filter((x) => isNum(x.chg));
    if (!secs.length) return { say: 'Sector data is unavailable.', body: el('div') };
    const sorted = secs.slice().sort((a, b) => b.chg - a.chg);
    const rot = secs.filter((x) => x.rotation && x.rotation.length).map((x) => ({ x, trail: x.rotation.slice(-5) }));
    const quad = (p) => (p.x >= 0 ? (p.y >= 0 ? 'Leading' : 'Weakening') : (p.y >= 0 ? 'Improving' : 'Lagging'));
    const Wc = 340, Hc = 190;
    const all = rot.flatMap((s) => s.trail.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
    const lim = Math.max(4, ...all) * 1.08;
    const X = (x) => Wc / 2 + (x / lim) * (Wc / 2 - 16), Y = (y) => Hc / 2 - (y / lim) * (Hc / 2 - 12);
    const map = svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, class: 'rot', role: 'img', 'aria-label': 'Sector rotation: strength against momentum, last four weeks' },
      svg('line', { x1: 0, x2: Wc, y1: Hc / 2, y2: Hc / 2, class: 'rot-ax' }), svg('line', { x1: Wc / 2, x2: Wc / 2, y1: 0, y2: Hc, class: 'rot-ax' }),
      svg('text', { x: Wc - 4, y: 11, 'text-anchor': 'end', class: 'rot-q', text: 'LEADING' }), svg('text', { x: Wc - 4, y: Hc - 4, 'text-anchor': 'end', class: 'rot-q', text: 'WEAKENING' }),
      svg('text', { x: 4, y: Hc - 4, class: 'rot-q', text: 'LAGGING' }), svg('text', { x: 4, y: 11, class: 'rot-q', text: 'IMPROVING' }));
    const placed = rot.map(({ trail }) => { const l = trail[trail.length - 1]; return { x: X(l.x) - 4, y: Y(l.y) - 4, w: 8, h: 8 }; });
    const hits = (b) => placed.some((q) => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
    const labelAt = (cx, cy, txt) => {
      const w = txt.length * 5.8 + 2, h = 9;
      for (const [dx, dy, anchor] of [[6, 3.5, 'start'], [-6, 3.5, 'end'], [0, -7, 'middle'], [0, 13, 'middle']]) {
        const bx = anchor === 'start' ? cx + dx : anchor === 'end' ? cx + dx - w : cx - w / 2, by = cy + dy - 8;
        const box = { x: bx, y: by, w, h };
        if (!hits(box)) { placed.push(box); return { x: cx + dx, y: cy + dy, anchor }; }
      }
      return { x: cx + 6, y: cy + 3.5, anchor: 'start' };
    };
    rot.forEach(({ x, trail }) => {
      const last = trail[trail.length - 1], on = link.sec === x.name;
      map.append(svg('path', { d: 'M' + trail.map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('L'), class: 'rot-trail' + (on ? ' on' : '') }));
      trail.slice(0, -1).forEach((p) => map.append(svg('circle', { cx: X(p.x).toFixed(1), cy: Y(p.y).toFixed(1), r: 1.4, class: 'rot-pt' })));
      const head = svg('g', { class: 'rot-head' + (on ? ' on' : ''), tabindex: '0', role: 'button', 'aria-label': `${x.name}: ${quad(last)}` },
        svg('circle', { cx: X(last.x).toFixed(1), cy: Y(last.y).toFixed(1), r: 4 }), (() => { const L = labelAt(X(last.x), Y(last.y), x.etf); return svg('text', { x: L.x.toFixed(1), y: L.y.toFixed(1), 'text-anchor': L.anchor, text: x.etf }); })());
      head.addEventListener('click', () => DK.setLink(link.sec === x.name ? null : x.name));
      tipOn(head, () => [el('div', { class: 't-head', text: `${x.name} (${x.etf})` }), PW.tipRow('Quadrant', quad(last)), PW.tipRow('Today', fmt.signedPct(x.chg)), PW.tipRow('This month', fmt.signedPct(x.pm))]);
      map.append(head);
    });
    const lead = rot.filter(({ trail }) => quad(trail[trail.length - 1]) === 'Leading').map(({ x }) => secName(x.name));
    return {
      say: el('span', null, lead.length ? ['Leading: ', el('em', { text: lead.slice(0, 3).join(', ') }), '. '] : 'No sector is leading. ', 'Today ', el('em', { text: sorted[0].name }), ' held up best. Click one to link the panels.'),
      body: el('div', null, map, el('div', { class: 'sec-chips' }, sorted.map((s) => el('button', { type: 'button', class: 'sec-chip' + (link.sec === s.name ? ' on' : ''), title: `Link the panels to ${s.name}`, onclick: () => DK.setLink(link.sec === s.name ? null : s.name) },
        el('span', { text: secName(s.name) }), el('b', { class: pos(s.chg), text: fmt.signedPct(s.chg, 2) }))))),
    };
  }

  function pInsights() {
    return { say: 'Plain-English readings of the data, worked out in your browser.', body: el('div', null, insights().map((x) => el('div', { class: 'ins' }, el('i'), el('span', { text: x })))) };
  }

  function upcoming() {
    if (!cal) return [];
    const out = cal.econ.filter((e) => e.date >= today && cal.types[e.type]).slice(0, 6).map((e) => ({ d: e.date, t: cal.types[e.type].short, what: cal.types[e.type].name, k: 'econ', type: e.type }));
    const mine = new Set(expo.size ? [...expo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s]) => s) : []);
    cal.earnings.filter(([s, d]) => d >= today && mine.has(s)).slice(0, 8).forEach(([s, d, w]) => out.push({ d, t: s, what: `${s} earnings${w === 'amc' ? ', after the close' : w === 'bmo' ? ', before the open' : ''}`, k: 'earn' }));
    if (v) {
      const held = new Map(v.rows.map((r) => [r.s, r]));
      (cal.dividends || []).filter(([s, ex]) => held.has(s) && ex >= today).forEach(([s, ex, amt]) => out.push({ d: ex, t: s, what: `${s} goes ex-dividend (${fmt.money(amt, 2)} a share, about ${fmt.money(amt * held.get(s).sh, 2)} for ${isSample ? 'the sample' : 'you'})`, k: 'div' }));
    }
    return out.sort((a, b) => a.d.localeCompare(b.d)).slice(0, 12);
  }
  DK.upcoming = upcoming;
  function pCal() {
    const rows = upcoming();
    const first = rows[0];
    const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7, start = PW.addDays(today, -dow);
    const strip = el('div', { class: 'tl' }, ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((x) => el('span', { class: 'tl-w', text: x })), Array.from({ length: 35 }, (_, k) => {
      const d = PW.addDays(start, k), evs = rows.filter((e) => e.d === d), first = d.slice(8) === '01';
      const col = el('div', { class: 'tl-d' + (k % 7 >= 5 ? ' we' : '') + (d === today ? ' now' : '') + (d < today ? ' past' : '') + (evs.length ? ' has' : '') },
        el('b', { text: first ? MONTHS[+d.slice(5, 7) - 1].toUpperCase() : String(+d.slice(8)) }), el('div', { class: 'tl-ms' }, evs.slice(0, 3).map((e) => el('i', { class: 'tl-m tl-' + e.k }))));
      if (evs.length) tipOn(col, () => [el('div', { class: 't-head', text: `${fmt.weekday(d)} ${fmt.date(d)}` }), ...evs.map((e) => el('div', { text: e.what }))]);
      return col;
    }));
    return {
      say: first ? el('span', null, 'Next: ', el('em', { text: first.t }), ` on ${fmt.date(first.d)}, ${((n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`))(PW.daysBetween(today, first.d))}.`) : 'A quiet calendar.',
      body: el('div', null, strip, el('div', { class: 'tl-key' }, el('span', { class: 'k-econ', text: 'economy' }), el('span', { class: 'k-earn', text: 'earnings' }), el('span', { class: 'k-div', text: 'dividends' })),
        rows.slice(0, 8).map((e) => el('div', { class: 'ev-row ev-' + e.k }, el('span', { class: 't', text: fmt.weekday(e.d) + ' ' + fmt.date(e.d) }),
          e.k === 'econ' ? el('span', { text: e.what }) : el('span', null, tk(e.t), ' ' + e.what.replace(e.t + ' ', '')), el('span', { class: 'w', text: PW.daysBetween(today, e.d) + 'd' })))),
    };
  }

  function pWatch() {
    const list = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    if (!list.length) return { say: 'Star any stock to follow it here.', body: el('p', { class: 'pnl-note', text: 'Type a ticker below and press Enter, then press ☆ in the view that opens.' }) };
    const best = list.slice().sort((a, b) => b.chg - a.chg)[0];
    return {
      say: el('span', null, el('em', { text: best.t }), ` is your watchlist’s best today (${fmt.signedPct(best.chg, 1)}).`),
      body: el('div', { class: 'w-cards' }, list.map((r) => el('div', { class: 'w-card' },
        el('div', { class: 'mc-top' }, tk(r.t), el('b', { class: pos(r.chg), text: fmt.signedPct(r.chg, 1) })),
        el('div', { class: 'wc-px', text: fmt.price(r.price) }), sparkOf(r.t, 63, 132, 26),
        el('div', { class: 'wc-meta' }, el('span', { title: 'Year to date', text: 'YTD ' + fmt.signedPct(r.pytd, 0) }), el('span', { title: 'Distance from the 52-week high', text: isNum(r.h52) ? fmt.signedPct(r.h52, 0) + ' from high' : '' }))))),
    };
  }

  function pNews() {
    const by = (news && news.by) || {};
    const rows = Object.keys(by).map((t) => S.by[t]).filter((r) => r && inSec(r)).sort((a, b) => Math.abs(b.chg || 0) - Math.abs(a.chg || 0));
    const market = !link.sec && news && news.market ? news.market.slice(0, 3) : [];
    if (!rows.length && !market.length) return { say: 'No headlines tonight.', body: empty('Headlines are collected after each close for the day’s biggest movers and the largest companies.') };
    const first = rows.find((r) => (r.idx || '').includes('S') && Math.abs(r.chg) >= 2) || rows.find((r) => Math.abs(r.chg) >= 2) || rows[0];
    return {
      say: first ? el('span', null, `Why `, el('em', { text: first.t }), ` ${first.chg >= 0 ? 'rose' : 'fell'} ${fmt.pct(Math.abs(first.chg), 1)}: “${by[first.t][0].t}”`) : 'The market wrap.',
      body: el('div', null,
        market.length ? [sub('Market wrap'), market.map((x) => el('div', { class: 'nw' }, newsLink(x), el('span', { class: 'src', text: `${x.src} · ${ago(x.ts)}` })))] : null,
        rows.length ? [sub(link.sec ? link.sec + ' headlines' : 'Why they moved'), rows.slice(0, 14).map((r) => el('div', { class: 'nw' },
          el('div', { class: 'nw-h' }, tk(r.t), chg(r.chg, 1)), newsLink(by[r.t][0]), el('span', { class: 'src', text: `${by[r.t][0].src} · ${ago(by[r.t][0].ts)}` })))] : null),
    };
  }

  function sinceLow(arr, dates, now, lower) {
    for (let i = arr.length - 2; i >= 0; i--) if (isNum(arr[i]) && (lower ? arr[i] <= now : arr[i] >= now)) return dates[i];
    return null;
  }
  function miniLine(values, opts = {}) {  // a small SVG line for panels
    const Wl = 300, Hl = opts.h || 70, vals = values.filter(isNum);
    const s = svg('svg', { viewBox: `0 0 ${Wl} ${Hl}`, class: 'mini-line', preserveAspectRatio: 'none' });
    if (vals.length < 2) return s;
    const lo = opts.lo != null ? opts.lo : Math.min(...vals), hi = opts.hi != null ? opts.hi : Math.max(...vals);
    const X = (i) => (i / (values.length - 1)) * Wl, Y = (x) => Hl - 4 - ((x - lo) / (hi - lo || 1)) * (Hl - 8);
    if (opts.ref != null) s.append(svg('line', { x1: 0, x2: Wl, y1: Y(opts.ref), y2: Y(opts.ref), stroke: 'rgba(255,255,255,.18)', 'stroke-dasharray': '3 4' }));
    let d = '';
    values.forEach((x, i) => { if (isNum(x)) d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1); });
    s.append(svg('path', { d, fill: 'none', stroke: opts.color || css('--mood-2'), 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke' }));
    return s;
  }
  DK.miniLine = miniLine;

  function pBreadth() {
    const b = M.breadth && M.breadth.sp500;
    if (!b) return { say: 'Breadth data is unavailable.', body: el('div') };
    const last = (k) => b[k][b[k].length - 1];
    const a50 = last('above50'), a200 = last('above200'), adv = last('adv'), dec = last('dec');
    const since = sinceLow(b.above50, M.breadth.dates, a50, a50 < 50);
    const stat = (label, val, cls) => el('div', { class: 'stat' }, el('b', { class: cls || '', text: val }), el('span', { text: label }));
    return {
      say: el('span', null, `${a50 < 50 ? 'Only ' : ''}`, el('em', { text: Math.round(a50) + '%' }), ` of S&P 500 stocks are above their 50-day average` + (since ? `, the ${a50 < 50 ? 'fewest' : 'most'} since ${fmt.date(since)}.` : '.')),
      body: el('div', null,
        el('div', { class: 'stats' }, stat('above 50-day', Math.round(a50) + '%', a50 < 50 ? 'neg' : 'pos'), stat('above 200-day', Math.round(a200) + '%', a200 < 50 ? 'neg' : 'pos'),
          stat('rose / fell', `${adv} / ${dec}`), stat('new highs / lows', `${last('highs')} / ${last('lows')}`)),
        el('div', { class: 'adv' }, el('i', { class: 'up', style: { flex: String(adv || 0.01) } }), el('i', { class: 'down', style: { flex: String(dec || 0.01) } })),
        sub('% above the 50-day average · past year'), miniLine(b.above50, { lo: 0, hi: 100, ref: 50, h: 80 })),
    };
  }

  function curveAt(date) {
    const F = M.fred || {};
    return (M.curveIds || []).map((id) => { let x = null; for (const [d, y] of F[id] || []) { if (d > date) break; x = y; } return x; });
  }
  DK.curveAt = curveAt;
  function curveSvg(now, then, labels) {
    const Wc = 300, Hc = 110, all = now.concat(then).filter(isNum);
    const s = svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, class: 'mini-curve' });
    if (all.length < 2) return s;
    const lo = Math.min(...all) - 0.15, hi = Math.max(...all) + 0.15;
    const X = (i) => 14 + (i / (now.length - 1)) * (Wc - 28), Y = (y) => Hc - 22 - ((y - lo) / (hi - lo)) * (Hc - 34);
    const path = (vals) => vals.map((y, i) => (isNum(y) ? `${X(i).toFixed(1)} ${Y(y).toFixed(1)}` : null)).filter(Boolean).join('L');
    s.append(svg('path', { d: 'M' + path(then), fill: 'none', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }),
      svg('path', { d: 'M' + path(now), fill: 'none', stroke: '#EDE6D6', 'stroke-width': 2.2 }));
    now.forEach((y, i) => { if (isNum(y)) s.append(svg('circle', { cx: X(i), cy: Y(y), r: 2.6, fill: '#EDE6D6' })); });
    labels.forEach((l, i) => s.append(svg('text', { x: X(i), y: Hc - 6, 'text-anchor': 'middle', class: 'mc-l', text: l })));
    return s;
  }
  function pRates() {
    const F = M.fred || {};
    const last = (id) => { const a = F[id]; return a && a.length ? a[a.length - 1][1] : null; };
    const ago30 = PW.addDays(today, -30);
    const at = (id) => { let x = null; for (const [d, y] of F[id] || []) { if (d > ago30) break; x = y; } return x; };
    const bp = (id) => (isNum(last(id)) && isNum(at(id)) ? Math.round((last(id) - at(id)) * 100) : null);
    const ten = last('DGS10'), two = last('DGS2'), spread = isNum(ten) && isNum(two) ? Math.round((ten - two) * 100) : null;
    const LAB = { DGS1MO: '1M', DGS3MO: '3M', DGS6MO: '6M', DGS1: '1Y', DGS2: '2Y', DGS5: '5Y', DGS10: '10Y', DGS30: '30Y' };
    // the curve, month by month over the past year, with a slider and a replay
    const dates = Array.from({ length: 13 }, (_, k) => PW.addDays(today, -30 * (12 - k)));
    const frames = dates.map((d) => curveAt(d)), ids = M.curveIds || [];
    const allY = frames.flat().filter(isNum);
    const Wc = 320, Hc = 118, lo = Math.min(...allY) - 0.15, hi = Math.max(...allY) + 0.15;
    const X = (i) => 16 + (i / Math.max(1, ids.length - 1)) * (Wc - 32), Y = (y) => Hc - 24 - ((y - lo) / (hi - lo || 1)) * (Hc - 36);
    const pathOf = (vals) => 'M' + vals.map((y, i) => (isNum(y) ? `${X(i).toFixed(1)} ${Y(y).toFixed(1)}` : null)).filter(Boolean).join('L');
    const ghost = svg('path', { d: pathOf(frames[0]), class: 'cv-ghost' }), live = svg('path', { d: pathOf(frames[12]), class: 'cv-live' });
    const dots = ids.map((_, i) => svg('circle', { r: 2.6, class: 'cv-dot' }));
    const chart = svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, class: 'mini-curve', role: 'img', 'aria-label': 'Treasury yield curve over the past year' },
      [0.25, 0.5, 0.75].map((f) => svg('line', { x1: 16, x2: Wc - 16, y1: 12 + f * (Hc - 36), y2: 12 + f * (Hc - 36), class: 'cv-grid' })), ghost, live, ...dots,
      ids.map((id, i) => svg('text', { x: X(i), y: Hc - 6, 'text-anchor': 'middle', class: 'mc-l', text: LAB[id] || id })),
      svg('text', { x: Wc - 16, y: 10, 'text-anchor': 'end', class: 'mc-l', text: `${fmt.num(hi - 0.15, 2)}%` }), svg('text', { x: Wc - 16, y: Hc - 26, 'text-anchor': 'end', class: 'mc-l', text: `${fmt.num(lo + 0.15, 2)}%` }));
    const lab = el('span', { class: 'hr-d' });
    const range = el('input', { type: 'range', min: '0', max: '12', step: '1', value: '12', 'aria-label': 'Month to show' });
    const play = el('button', { type: 'button', class: 'hr-play', text: '▶ A YEAR' });
    let timer = null;
    const show = (k) => {
      live.setAttribute('d', pathOf(frames[k]));
      frames[k].forEach((y, i) => { if (isNum(y)) { dots[i].setAttribute('cx', X(i).toFixed(1)); dots[i].setAttribute('cy', Y(y).toFixed(1)); } });
      lab.textContent = k === 12 ? 'TODAY' : fmt.date(dates[k], { month: 'short', year: 'numeric' }).toUpperCase();
      range.value = String(k);
    };
    const stop = () => { clearInterval(timer); timer = null; play.textContent = '▶ A YEAR'; };
    play.addEventListener('click', () => { if (timer) { stop(); return; } let k = 0; play.textContent = '❚❚ PAUSE'; timer = setInterval(() => { if (!chart.isConnected) { stop(); return; } show(k); k += 1; if (k > 12) stop(); }, 420); });
    range.addEventListener('input', () => { stop(); show(+range.value); });
    show(12);
    const rows = [['3-month bill', 'DGS3MO'], ['2-year', 'DGS2'], ['10-year', 'DGS10'], ['30-year', 'DGS30'], ['Fed funds', 'DFF'], ['Junk-bond spread', 'BAMLH0A0HYM2']]
      .filter(([, id]) => isNum(last(id))).map(([n, id]) => el('div', { class: 'q-row', style: { gridTemplateColumns: '1fr 64px 70px' } },
        el('span', { class: 'n', text: n }), el('span', { class: 'p', text: fmt.num(last(id), 2) + '%' }),
        el('span', { class: 'c ' + (bp(id) > 0 ? 'neg' : bp(id) < 0 ? 'pos' : 'zer'), title: 'Change in a month, in basis points', text: bp(id) == null ? '–' : (bp(id) > 0 ? '+' : '') + bp(id) + ' bp' })));
    return {
      say: el('span', null, 'The 10-year yields ', el('em', { text: fmt.num(ten, 2) + '%' }), bp('DGS10') != null ? `, ${bp('DGS10') >= 0 ? 'up' : 'down'} ${Math.abs(bp('DGS10'))} bp in a month; ` : '; ',
        spread == null ? '' : spread < 0 ? `the curve is inverted by ${-spread} bp.` : `the 10-year is ${spread} bp above the 2-year.`),
      body: el('div', null, chart, el('div', { class: 'hr-ctl' }, play, range, lab), el('div', { class: 'legend' }, el('span', { class: 'lg-now', text: 'shown' }), el('span', { class: 'lg-then', text: 'a year ago' })), rows),
    };
  }

  const ECO_FMT = (e, x) => (e.id === 'PAYEMS' ? (x >= 0 ? '+' : '') + fmt.num(x, 0) + 'K' : e.id === 'ICSA' ? fmt.num(x, 0) + 'K' : e.id === 'UMCSENT' ? fmt.num(x, 1) : fmt.num(x, 2) + '%');
  function pEcon() {
    const list = (M.economy || []).filter((e) => e.points && e.points.length);
    if (!list.length) return { say: 'Economic data is unavailable.', body: el('div') };
    const find = (id) => list.find((e) => e.id === id);
    const cpi = find('CPIAUCSL'), un = find('UNRATE');
    const lastPt = (e) => e.points[e.points.length - 1];
    return {
      say: el('span', null, cpi ? ['Inflation ', el('em', { text: ECO_FMT(cpi, lastPt(cpi)[1]) }), ` (${fmt.date(lastPt(cpi)[0], { month: 'short' })})`] : null,
        un ? [', unemployment ', el('em', { text: ECO_FMT(un, lastPt(un)[1]) }), '.'] : '.'),
      body: el('div', { class: 'eco-grid' }, list.map((e) => {
        const p = e.points, z = p[p.length - 1], a = p.length > 1 ? p[p.length - 2] : null, d = a ? z[1] - a[1] : null;
        return el('div', { class: 'eco-card', title: e.about || e.name }, el('span', { class: 'ec-n', text: e.name }),
          el('div', { class: 'ec-v' }, el('b', { text: ECO_FMT(e, z[1]) }), el('span', { class: 'ec-d', text: d == null ? '' : d > 0 ? '▲' : d < 0 ? '▼' : '•' }), el('em', { text: fmt.date(z[0], { month: 'short', year: '2-digit' }) })),
          miniLine(p.slice(-24).map((x) => x[1]), { h: 30 }));
      })),
    };
  }

  function pEarn() {
    if (!cal) return { say: 'The earnings calendar is unavailable.', body: el('div') };
    const pts = cal.results.filter(([s, d, , , , sur, mv]) => d >= PW.addDays(today, -30) && S.by[s] && (S.by[s].mcap || 0) >= 2e9 && isNum(sur) && isNum(mv) && inSec(S.by[s]));
    const next = cal.earnings.filter(([s, d]) => d >= today && d <= PW.addDays(today, 7) && S.by[s] && (S.by[s].mcap || 0) >= 5e9 && inSec(S.by[s]))
      .sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).slice(0, 10);
    const Wc = 340, Hc = 170, XL = 40, YL = 12;
    const X = (x) => Wc / 2 + (Math.max(-XL, Math.min(XL, x)) / XL) * (Wc / 2 - 12), Y = (y) => Hc / 2 - (Math.max(-YL, Math.min(YL, y)) / YL) * (Hc / 2 - 12);
    const sc = svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, class: 'scat', role: 'img', 'aria-label': 'Earnings surprise against the next-day move, last 30 days' },
      svg('line', { x1: 0, x2: Wc, y1: Hc / 2, y2: Hc / 2, class: 'rot-ax' }), svg('line', { x1: Wc / 2, x2: Wc / 2, y1: 0, y2: Hc, class: 'rot-ax' }),
      svg('text', { x: Wc - 4, y: 11, 'text-anchor': 'end', class: 'rot-q', text: 'BEAT · ROSE' }), svg('text', { x: Wc - 4, y: Hc - 4, 'text-anchor': 'end', class: 'rot-q', text: 'BEAT · FELL' }),
      svg('text', { x: 4, y: 11, class: 'rot-q', text: 'MISSED · ROSE' }), svg('text', { x: 4, y: Hc - 4, class: 'rot-q', text: 'MISSED · FELL' }));
    pts.forEach(([s, d, , , , sur, mv]) => {
      const r = S.by[s], c = svg('circle', { cx: X(sur).toFixed(1), cy: Y(mv).toFixed(1), r: (2.2 + Math.min(4, Math.sqrt((r.mcap || 0) / 5e10) * 1.6)).toFixed(1), class: 'sc-dot ' + (mv >= 0 ? 'up' : 'down') });
      tipOn(c, () => [el('div', { class: 't-head', text: `${s} · ${short(r.n)}` }), PW.tipRow('Reported', fmt.date(d)), PW.tipRow('Surprise', fmt.signedPct(sur, 1)), PW.tipRow('Next day', fmt.signedPct(mv, 1))]);
      c.addEventListener('click', () => { PW.untip(); go(s, 'earnings'); });
      sc.append(c);
    });
    const beats = pts.filter((x) => x[5] > 0), misses = pts.filter((x) => x[5] < 0);
    const avg = (a) => (a.length ? a.reduce((t, x) => t + x[6], 0) / a.length : null);
    return {
      say: pts.length ? el('span', null, el('em', { text: `${Math.round((beats.length / pts.length) * 100)}% of ${pts.length}` }), ' reports in 30 days beat. ',
        isNum(avg(beats)) ? `Beats moved ${fmt.signedPct(avg(beats), 1)} on average the next day; misses ${fmt.signedPct(avg(misses), 1)}.` : '') : 'No reports with estimates in the last 30 days.',
      body: el('div', null, sc, el('div', { class: 'sc-axes' }, el('span', { text: '← MISSED   SURPRISE   BEAT →' }), el('span', { text: 'NEXT-DAY MOVE ↕' })),
        sub('Reporting in the next 7 days'), next.length ? el('div', { class: 'er-chips' }, next.map(([s, d, w]) => el('span', { class: 'er-chip' + (expo.has(s) && v ? ' mine' : '') }, tk(s), el('em', { text: `${fmt.weekday(d).slice(0, 3)}${w === 'amc' ? ' pm' : w === 'bmo' ? ' am' : ''}` })))) : empty('No big reports in the next week.')),
    };
  }

  let insData = null;
  function pInsiders() {
    const body = el('div', null, PW.skel(5));
    const sayEl = el('span', null, 'Open-market insider buys and sales, past week.');
    const fill = (d) => {
      const rows = ((d && d.rows) || []).filter(([s, dd, , , kind]) => dd >= PW.addDays(today, -7) && (kind === 'Buy' || kind === 'Sale') && inSec(S.by[s]));
      const buys = rows.filter((x) => x[4] === 'Buy'), sales = rows.filter((x) => x[4] === 'Sale');
      const sum = (a) => a.reduce((t, x) => t + (x[6] || 0), 0);
      const topBuy = buys.slice().sort((a, b) => b[6] - a[6])[0];
      sayEl.replaceChildren(`Insiders sold ${money(sum(sales))} and bought ${money(sum(buys))} in the past week` + (topBuy ? '; the biggest buy: ' : '.'),
        topBuy ? el('em', { text: `${topBuy[0]} ${money(topBuy[6])}` }) : '', topBuy ? '.' : '');
      const list = rows.slice().sort((a, b) => b[6] - a[6]).slice(0, 14);
      body.replaceChildren(...(list.length ? list.map(([s, dd, who, rel, kind, sh, val]) => el('div', { class: 'in-row ' + (kind === 'Buy' ? 'buy' : 'sale') },
        tk(s), el('span', { class: 'who', title: `${who} · ${rel}`, text: `${who.split(' ').slice(0, 2).join(' ')} · ${rel}` }),
        el('span', { class: kind === 'Buy' ? 'pos' : 'neg', text: kind === 'Buy' ? 'BUY' : 'SALE' }), el('span', { class: 'p', text: money(val) }))) : [empty('No insider buys or sales in the past week.')]));
    };
    if (insData) fill(insData); else PW.optional('insiders.json').then((d) => { insData = d; fill(d); });
    return { say: sayEl, body };
  }

  function pAnalysts() {
    const list = ((ch && ch.analysts) || []).filter((e) => inSec(S.by[e.s])).slice().sort((a, b) => (b.d || '').localeCompare(a.d || '')).slice(0, 14);
    if (!list.length) return { say: 'No analyst changes recorded yet.', body: empty('A change appears once a company’s analyst numbers have been refreshed twice, so this fills in over a few nights.') };
    const word = (e) => (isNum(e.rec0) && isNum(e.rec1) && Math.abs(e.rec1 - e.rec0) >= 0.05 ? (e.rec1 < e.rec0 ? 'UPGRADE' : 'DOWNGRADE') : 'TARGET');
    const tgt = (e) => (isNum(e.tgt0) && isNum(e.tgt1) && e.tgt0 ? (e.tgt1 / e.tgt0 - 1) * 100 : null);
    const ups = list.filter((e) => word(e) === 'UPGRADE').length, downs = list.filter((e) => word(e) === 'DOWNGRADE').length, tg = list.length - ups - downs;
    const maxT = Math.max(5, ...list.map((e) => Math.abs(tgt(e) || 0)));
    return {
      say: el('span', null, `${list.length} recent changes: `, el('em', { text: `${ups} upgrades, ${downs} downgrades` }), '; the rest moved price targets.'),
      body: el('div', null, el('div', { class: 'an-strip' }, el('i', { class: 'up', style: { flex: String(ups || 0.01) } }), el('i', { class: 'tg', style: { flex: String(tg || 0.01) } }), el('i', { class: 'down', style: { flex: String(downs || 0.01) } })),
        el('div', { class: 'an-key' }, el('span', { class: 'k-up', text: `${ups} up` }), el('span', { class: 'k-tg', text: `${tg} target only` }), el('span', { class: 'k-down', text: `${downs} down` })),
        list.map((e) => { const t = tgt(e), wd = word(e); return el('div', { class: 'an-row2' }, tk(e.s), el('span', { class: 'an-w ' + (wd === 'UPGRADE' ? 'pos' : wd === 'DOWNGRADE' ? 'neg' : 'zer'), text: wd === 'UPGRADE' ? '▲ UP' : wd === 'DOWNGRADE' ? '▼ DOWN' : '◆ TARGET' }),
          el('div', { class: 'dv-track', title: t == null ? '' : `Target ${fmt.signedPct(t, 1)}` }, el('i', { class: 'mid' }), isNum(t) ? el('span', { class: t >= 0 ? 'up' : 'down', style: { [t >= 0 ? 'left' : 'right']: '50%', width: (Math.abs(t) / maxT) * 50 + '%' } }) : null),
          el('span', { class: 'c ' + pos(t), text: t == null ? '' : fmt.signedPct(t, 0) }), el('span', { class: 'w', text: fmt.date(e.d) })); })),
    };
  }

  function pUvol() {
    const list = S.rows.filter((r) => r.relvol >= 2 && r.mcap >= 1e9 && inSec(r)).sort((a, b) => b.relvol - a.relvol);
    if (!list.length) return { say: 'No unusual volume today.', body: el('div') };
    return {
      say: el('span', null, `${list.length} stocks over $1B traded at twice their normal volume; `, el('em', { text: list[0].t }), ` the heaviest (${fmt.num(list[0].relvol, 1)}×).`),
      body: el('div', null, list.slice(0, 14).map((r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 52px 64px' } }, tk(r.t),
        el('span', { class: 'n', text: short(r.n) }), el('span', { class: 'p', text: fmt.num(r.relvol, 1) + '×' }), chg(r.chg)))),
    };
  }

  function pHilo() {
    const list = S.rows.filter((r) => r.type === 'stock' && r.mcap >= 2e9 && inSec(r));
    const highs = list.filter((r) => r.nh === 1).sort(byCap), lows = list.filter((r) => r.nl === 1).sort(byCap);
    const row = (r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 64px' } }, tk(r.t), el('span', { class: 'n', text: short(r.n) }), chg(r.chg));
    return {
      say: el('span', null, el('em', { text: `${highs.length} new highs, ${lows.length} new lows` }), ' among stocks over $2B' + (link.sec ? ` in ${link.sec.toLowerCase()}.` : '.')),
      body: el('div', null, sub(`New 52-week highs (${highs.length})`), highs.length ? highs.slice(0, 6).map(row) : empty('None today.'),
        sub(`New 52-week lows (${lows.length})`), lows.length ? lows.slice(0, 6).map(row) : empty('None today.')),
    };
  }

  function incomeByMonth() {  // estimated: each holding's yearly dividend, paid on its usual rhythm from its last ex-date
    if (!v) return null;
    const info = new Map();
    ((cal && cal.dividends) || []).forEach(([s, ex, amt, , ann]) => {
      if (info.has(s) || !(amt > 0) || !(ann > 0)) return;
      const k = ann / amt;
      info.set(s, { ex, freq: [1, 2, 4, 12].reduce((a, f) => (Math.abs(f - k) < Math.abs(a - k) ? f : a), 4) });
    });
    const m0 = today.slice(0, 7), months = Array.from({ length: 12 }, (_, k) => addMonth(m0, k));
    const out = months.map((ym) => ({ ym, total: 0, by: [] }));
    v.rows.forEach((r) => {
      const yearly = DK.yearlyIncome(r);
      if (!(yearly > 0)) return;
      const inf = info.get(r.s), anchor = ((inf && inf.ex) || (r.row && r.row.exdiv) || today).slice(0, 7), freq = inf ? inf.freq : 4, step = 12 / freq;
      for (let k = -24; k <= 24; k++) {
        const j = months.indexOf(addMonth(anchor, Math.round(k * step)));
        if (j >= 0) { out[j].total += yearly / freq; out[j].by.push([r.s, yearly / freq]); }
      }
    });
    return out;
  }
  function pDiv() {
    const divs = (cal && cal.dividends) || [];
    const held = v ? new Map(v.rows.map((r) => [r.s, r])) : new Map();
    const mine = divs.filter(([s, ex]) => held.has(s) && ex >= today);
    const soon = divs.filter(([s, ex]) => ex >= today && ex <= PW.addDays(today, 10) && S.by[s] && (S.by[s].mcap || 0) >= 1e10 && inSec(S.by[s]))
      .sort((a, b) => (S.by[b[0]].divy || 0) - (S.by[a[0]].divy || 0)).slice(0, 5);
    const annual = v ? v.rows.reduce((t, r) => t + DK.yearlyIncome(r), 0) : 0;
    const months = incomeByMonth();
    const max = months ? Math.max(...months.map((m) => m.total), 1) : 1;
    const bars = months ? el('div', { class: 'inc' }, months.map((m) => {
      const b = el('div', { class: 'inc-m' + (m.total ? '' : ' none') }, el('em', { text: m.total >= 1 ? fmt.money(m.total, 0) : '' }), el('i', { style: { height: Math.max(2, (m.total / max) * 100) + '%' } }), el('span', { text: MONTHS[+m.ym.slice(5) - 1].slice(0, 1) }));
      tipOn(b, () => [el('div', { class: 't-head', text: `${MONTHS[+m.ym.slice(5) - 1]} ${m.ym.slice(0, 4)} · about ${fmt.money(m.total, 2)}` }), ...m.by.sort((x, y) => y[1] - x[1]).map(([s, x]) => PW.tipRow(s, fmt.money(x, 2)))]);
      return b;
    })) : null;
    return {
      say: v ? el('span', null, `${isSample ? 'The sample earns' : 'You earn'} about `, el('em', { text: fmt.money(annual, 0) + ' a year' }), ` in dividends, ${fmt.pct((annual / v.total) * 100, 2)} of the value.`) : 'Upcoming ex-dividend dates for big companies.',
      body: el('div', null,
        v ? [sub('Estimated income, next 12 months'), bars] : null,
        v ? [sub('Your next ex-dates'), mine.length ? mine.slice(0, 4).map(([s, ex, amt]) => el('div', { class: 'dv-row mine' }, tk(s),
          el('span', { class: 'w', text: 'ex ' + fmt.date(ex) }), el('span', { class: 'p', text: fmt.money(amt, 3) + '/sh' }), el('span', { class: 'p', text: '≈ ' + fmt.money(amt * held.get(s).sh, 2) }))) : empty('No ex-dates for your holdings in the calendar yet.')] : null,
        sub('Big payers going ex-dividend soon'), soon.length ? soon.map(([s, ex, amt]) => el('div', { class: 'dv-row' }, tk(s), el('span', { class: 'w', text: 'ex ' + fmt.date(ex) }),
          el('span', { class: 'p', text: fmt.money(amt, 3) + '/sh' }), el('span', { class: 'p', text: fmt.pct(S.by[s].divy, 2) }))) : empty('None in the next ten days.')),
    };
  }

  function pSignals() {
    const counts = Object.entries(SIGNALS).filter(([, s]) => !s.hide).map(([id, s]) => ({ id, s, n: S.rows.filter((r) => (s.count || s.test)(r) && inSec(r)).length }));
    const os = counts.find((x) => x.id === 'oversold'), gc = counts.find((x) => x.id === 'golden');
    return {
      say: el('span', null, el('em', { text: `${os.n} oversold` }), `, ${gc.n} golden crosses` + (link.sec ? ` in ${link.sec.toLowerCase()}.` : ' today.') + ' Click one for the list.'),
      body: el('div', { class: 'sig-grid' }, counts.map((x) => el('button', { type: 'button', class: 'sig', onclick: () => openSignal(x.id) }, el('b', { text: fmt.int(x.n) }), el('span', { text: x.s.countLabel || x.s.label })))),
    };
  }

  // ---------- the portfolio page's tools, as panels ----------
  let checksCache = null;
  DK.checks = () => {  // the rule-based checks from the portfolio page (concentration, overlap, losses, trends…)
    if (!v || !lt) return [];
    if (!checksCache) { try { checksCache = PF.flags({ v, lt, S, fg, upcoming: [], today }); } catch (e) { console.warn(e); checksCache = []; } }
    return checksCache;
  };
  function pChecks() {
    if (!v) return { say: 'Load a portfolio to see the checks.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const list = DK.checks();
    const ic = { alert: '!', watch: '•', info: 'i' };
    return {
      say: list.length ? el('span', null, el('em', { text: `${list.filter((f) => f.level !== 'info').length} to watch` }), `, ${list.filter((f) => f.level === 'info').length} for information. ${isSample ? 'Sample portfolio.' : ''}`) : 'Nothing stands out today.',
      body: el('div', null, list.map((f) => el('div', { class: 'chk chk-' + f.level }, el('i', { text: ic[f.level] || 'i' }),
        el('div', null, f.href ? el('a', { class: 'hl', href: f.href, text: f.title }) : el('b', { text: f.title }), el('span', { text: f.detail || '' }))))),
    };
  }
  function pMix() {
    if (!v || !lt) return { say: 'Load a portfolio to compare its sectors with the S&P 500.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const list = lt.sectors.filter((x) => x.pct >= 0.5 || (x.sp500 || 0) >= 0.5).sort((a, b) => Math.max(b.pct, b.sp500 || 0) - Math.max(a.pct, a.sp500 || 0));
    const max = Math.max(...list.map((x) => Math.max(x.pct, x.sp500 || 0)), 1);
    const over = list.filter((x) => isNum(x.sp500)).sort((a, b) => (b.pct - b.sp500) - (a.pct - a.sp500))[0];
    return {
      say: over ? el('span', null, 'Most overweight against the S&P 500: ', el('em', { text: over.name }), ` (${fmt.pct(over.pct, 1)} vs ${fmt.pct(over.sp500, 1)}).`) : 'Sector mix, counting what your ETFs hold.',
      body: el('div', { class: 'bf' }, el('div', { class: 'bf-row bf-h' }, el('span', { text: isSample ? 'SAMPLE' : 'YOURS' }), el('span'), el('span', { text: 'S&P 500' })),
        list.map((x) => {
          const d = isNum(x.sp500) ? x.pct - x.sp500 : null;
          return el('div', { class: 'bf-row', title: d == null ? x.name : `${x.name}: ${d >= 0 ? 'over' : 'under'}weight by ${fmt.num(Math.abs(d), 1)} points` },
            el('div', { class: 'bf-l' }, el('span', { text: fmt.pct(x.pct, 1) }), el('i', { style: { width: (x.pct / max) * 100 + '%' } })),
            el('span', { class: 'bf-n' + (d == null ? '' : d > 2 ? ' over' : d < -2 ? ' under' : '') }, SHORT[x.name] || x.name),
            el('div', { class: 'bf-r' }, el('i', { style: { width: ((x.sp500 || 0) / max) * 100 + '%' } }), el('span', { text: isNum(x.sp500) ? fmt.pct(x.sp500, 1) : '–' })));
        })),
    };
  }
  let sensP = null;
  function sensitivities() {  // each holding's measured response to the market, the 10-year yield and oil over the past year
    if (!sensP) {
      sensP = PW.hists(['^TNX', 'CL=F', 'SPY']).then((HX) => {
        const H = { ...((hist && hist.H) || {}), ...HX }, D = DK.D, n = D.length, start = Math.max(1, n - 252);
        const series = (c, diff) => { const o = []; for (let i = start; i < n; i++) o.push(c && isNum(c[i]) && isNum(c[i - 1]) ? (diff ? c[i] - c[i - 1] : c[i] / c[i - 1] - 1) : null); return o; };
        const slope = (yv, xv) => {
          const pairs = yv.map((y, i) => [xv[i], y]).filter(([x, y]) => isNum(x) && isNum(y));
          if (pairs.length < 60) return 0;
          const mx = pairs.reduce((a, q) => a + q[0], 0) / pairs.length, my = pairs.reduce((a, q) => a + q[1], 0) / pairs.length;
          let c = 0, vv = 0;
          pairs.forEach(([x, y]) => { c += (x - mx) * (y - my); vv += (x - mx) ** 2; });
          return vv ? c / vv : 0;
        };
        const mkt = series(H.SPY && H.SPY.c), rate = series(H['^TNX'] && H['^TNX'].c, true), oil = series(H['CL=F'] && H['CL=F'].c);
        return Promise.all(v.rows.filter((r) => isNum(r.value) && r.value > 0).map(async (r) => {
          const h = H[r.s] || await PW.hist(r.s), rr = series(h && h.c);
          return { s: r.s, value: r.value, beta: slope(rr, mkt), rate: slope(rr, rate), oil: slope(rr, oil) };
        }));
      });
    }
    return sensP;
  }
  const whatIf = { mkt: 0, rate: 0, oil: 0 };
  function pWhatIf() {
    if (!v) return { say: 'Load a portfolio to try market moves on it.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const sayEl = el('span', null, 'Measuring how each holding has moved with the market, rates and oil…');
    const out = el('div', { class: 'wi-out' });
    const slider = (label, key, min, max, step, show) => {
      const val = el('b', { text: show(whatIf[key]) });
      const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(whatIf[key]), 'aria-label': label });
      input.addEventListener('input', () => { whatIf[key] = +input.value; val.textContent = show(whatIf[key]); draw(); });
      return el('label', { class: 'wi-row' }, el('span', { text: label }), input, val);
    };
    let sens = null;
    const draw = () => {
      if (!sens) return;
      const rows = sens.map((x) => ({ s: x.s, d: x.value * (x.beta * whatIf.mkt / 100 + x.rate * whatIf.rate + x.oil * whatIf.oil / 100) }));
      const total = rows.reduce((a, x) => a + x.d, 0), max = Math.max(...rows.map((x) => Math.abs(x.d)), 1);
      sayEl.replaceChildren('Estimated change: ', el('em', { text: `${fmt.signedMoney(total, 0)} (${fmt.signedPct((total / v.total) * 100, 1)})` }), whatIf.mkt || whatIf.rate || whatIf.oil ? '.' : '. Move a slider.');
      out.replaceChildren(...rows.sort((a, b) => a.d - b.d).map((x) => el('div', { class: 'mv-row', style: { gridTemplateColumns: '56px 1fr 74px' } }, tk(x.s),
        bar((Math.abs(x.d) / max) * 100, x.d >= 0 ? 'var(--pos)' : 'var(--neg)'), el('span', { class: 'c ' + pos(x.d), style: { textAlign: 'right' }, text: fmt.signedMoney(x.d, 0) }))));
    };
    sensitivities().then((x) => { sens = x; draw(); }).catch(() => sayEl.replaceChildren('Could not load the price histories.'));
    return {
      say: sayEl,
      body: el('div', null, slider('S&P 500 moves', 'mkt', -25, 25, 1, (x) => fmt.signedPct(x, 0)), slider('10-year yield changes', 'rate', -1, 1, 0.05, (x) => (x > 0 ? '+' : '') + fmt.num(x, 2) + ' pts'),
        slider('Oil moves', 'oil', -40, 40, 2, (x) => fmt.signedPct(x, 0)), out,
        el('p', { class: 'pnl-note', text: 'Each holding responds by its past year’s sensitivity to each factor; effects are added, so treat combinations as a rough guide.' })),
    };
  }
  // ---------- deposit planner: what a deposit does to your weights ----------
  const dep = { amt: 500, mode: 'mix', t: '', custom: 'VOO 60, QQQM 40' };
  const SPLIT = { mix: 'Keep my mix', target: 'Toward my targets', balance: 'Top up smallest', one: 'All into one ticker', custom: 'My own split' };
  const myTargets = () => { const q = PF.load(); return q && q.targets && Object.keys(q.targets).length ? q.targets : null; };
  const parseSplit = (txt) => [...String(txt || '').toUpperCase().matchAll(/([A-Z][A-Z.\-]{0,6})\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%?/g)].map((m) => [m[1], +m[2]]).filter(([, w]) => w > 0);
  function splitDeposit(amount) {  // how one deposit is divided, and every holding's weight before and after
    const rows = v.rows.filter((r) => isNum(r.value) && isNum(r.price) && r.price > 0).map((r) => ({ s: r.s, price: r.price, value: r.value, buy: 0, row: r.row }));
    const add = (s, x) => { let r = rows.find((q) => q.s === s); if (!r) { if (!S.by[s]) return false; r = { s, price: S.by[s].price, value: 0, buy: 0, fresh: true, row: S.by[s] }; rows.push(r); } r.buy += x; return true; };
    const invested = rows.reduce((a, r) => a + r.value, 0);
    let ok = true;
    if (dep.mode === 'mix') rows.forEach((r) => { r.buy = invested ? (amount * r.value) / invested : 0; });
    else if (dep.mode === 'target') {  // fill the holdings furthest below your targets (set on the Portfolio page)
      const tg = myTargets();
      if (!tg) ok = false;
      else PRO.rebalance(v, tg, { add: amount, sell: false, S }).rows.forEach((x) => { if (x.trade > 0.005 && !add(x.s, x.trade)) ok = false; });
    } else if (dep.mode === 'balance') {  // raise the smallest positions toward an even level, smallest first
      const buys = PRO.fillEven(rows.map((r) => r.value), amount);
      rows.forEach((r, i) => { r.buy = buys[i]; });
    } else if (dep.mode === 'one') ok = add(dep.t, amount);
    else { const parts = parseSplit(dep.custom), tot = parts.reduce((a, q) => a + q[1], 0); if (!parts.length) ok = false; else parts.forEach(([s, w]) => { if (!add(s, (amount * w) / tot)) ok = false; }); }
    const before = v.total, after = v.total + (ok ? amount : 0);
    rows.forEach((r) => { r.w0 = (r.value / before) * 100; r.w1 = ((r.value + (ok ? r.buy : 0)) / after) * 100; r.dw = r.w1 - r.w0; });
    return { rows, ok, before, after, cash0: (v.cash / before) * 100, cash1: (v.cash / after) * 100 };
  }
  function depControls(onChange) {
    const amt = el('input', { type: 'number', min: '1', step: '50', value: String(dep.amt), 'aria-label': 'Deposit amount in dollars', class: 'dep-in' });
    const mode = el('select', { class: 'dep-in', 'aria-label': 'How to split it' }, Object.entries(SPLIT).map(([k, lab]) => el('option', { value: k, text: lab })));
    const tick = el('input', { type: 'text', placeholder: 'Ticker, e.g. VOO', value: dep.t, 'aria-label': 'Ticker to buy', class: 'dep-in' });
    const custom = el('input', { type: 'text', value: dep.custom, 'aria-label': 'Your split, e.g. VOO 60, QQQM 40', class: 'dep-in' });
    const xl = el('label', { class: 'dep-x' }, el('span'), tick, custom);
    mode.value = dep.mode;
    const sync = () => {
      dep.amt = Math.max(0, +amt.value || 0); dep.mode = mode.value; dep.t = tick.value.trim().toUpperCase(); dep.custom = custom.value;
      tick.style.display = dep.mode === 'one' ? '' : 'none'; custom.style.display = dep.mode === 'custom' ? '' : 'none';
      xl.style.display = dep.mode === 'one' || dep.mode === 'custom' ? '' : 'none'; xl.firstChild.textContent = dep.mode === 'one' ? 'TICKER' : 'SPLIT BY %';
      onChange();
    };
    [amt, mode, tick, custom].forEach((x) => x.addEventListener('input', sync));
    requestAnimationFrame(sync);
    return el('div', { class: 'dep-ctl2' }, el('label', null, el('span', { text: 'DEPOSIT' }), el('div', { class: 'dep-amt' }, el('i', { text: '$' }), amt)), el('label', null, el('span', { text: 'SPLIT' }), mode), xl);
  }
  function weightRow(r, max, label) {  // weight now (faint) against after (bright), with the change
    return el('div', { class: 'dw-row' + (label ? ' dw-lab' : '') }, label ? el('span', { class: 'dw-n', title: r.s, text: r.s }) : tk(r.s), el('div', { class: 'dw-bars', title: `${fmt.pct(r.w0, 1)} now, ${fmt.pct(r.w1, 1)} after` },
      el('i', { class: 'now', style: { width: (r.w0 / max) * 100 + '%' } }), el('i', { class: 'aft', style: { width: (r.w1 / max) * 100 + '%' } })),
      el('span', { class: 'dw-w', text: `${r.fresh ? 'new' : fmt.pct(r.w0, 1)} → ${fmt.pct(r.w1, 1)}` }),
      el('span', { class: 'dw-d ' + (Math.abs(r.dw) < 0.05 ? 'zer' : r.dw > 0 ? 'pos' : 'neg'), text: `${r.dw >= 0 ? '+' : '−'}${fmt.num(Math.abs(r.dw), 1)}` }),
      el('span', { class: 'dw-b', text: r.buy > 0 ? fmt.money(r.buy, 0) : '' }));
  }
  function pDeposit() {
    if (!v) return { say: 'Load a portfolio to see what a deposit does to it.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const sayEl = el('span'), list = el('div');
    const draw = () => {
      const x = splitDeposit(dep.amt);
      if (!x.ok) { sayEl.replaceChildren(dep.mode === 'one' ? 'Type a ticker to see the new weights.' : dep.mode === 'target' ? el('span', null, 'Set target weights on the ', el('a', { href: 'portfolio.html#rebalance', text: 'Portfolio page' }), ' first.') : 'Type tickers and percentages, e.g. VOO 60, QQQM 40.'); list.replaceChildren(); return; }
      const big = x.rows.slice().sort((a, b) => Math.abs(b.dw) - Math.abs(a.dw))[0];
      sayEl.replaceChildren(`${fmt.money(dep.amt, 0)} takes ${isSample ? 'the sample' : 'you'} to `, el('em', { text: fmt.money(x.after, 0) }), big && Math.abs(big.dw) >= 0.05 ? `; ${big.s} moves most (${fmt.pct(big.w0, 1)} → ${fmt.pct(big.w1, 1)}).` : '; your weights barely change.');
      const rows = x.rows.filter((r) => r.value > 0 || r.buy > 0).sort((a, b) => b.w1 - a.w1), max = Math.max(...rows.map((r) => Math.max(r.w0, r.w1)), 1);
      list.replaceChildren(el('div', { class: 'dw-row dw-h' }, el('span', { text: 'HOLDING' }), el('span', { text: 'WEIGHT NOW → AFTER' }), el('span'), el('span', { text: 'PTS' }), el('span', { text: 'BUYS' })), ...rows.map((r) => weightRow(r, max)));
    };
    return { say: sayEl, body: el('div', null, depControls(draw), list, el('p', { class: 'pnl-note', text: 'Weights are shares of the whole portfolio, cash included, at the last close. Expand for the full breakdown.' })) };
  }

  // ---------- what moved the index: a waterfall of the biggest contributors, in index points ----------
  function pContrib(per, n = 5, full = false) {
    const spx = g['^GSPC'], w = (idx && idx.sp500) || {};
    if (!spx || !Object.keys(w).length) return { say: 'Index weights are unavailable.', body: el('div') };
    const prev = spx.price / (1 + spx.chg / 100), total = spx.price - prev;
    const list = Object.entries(w).map(([s, wt]) => ({ s, wt, r: S.by[s] })).filter((x) => x.r && isNum(x.r.chg) && inSec(x.r)).map((x) => ({ ...x, pts: (x.wt / 100) * (x.r.chg / 100) * prev }));
    const ups = list.filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, n), downs = list.filter((x) => x.pts < 0).sort((a, b) => a.pts - b.pts).slice(0, n);
    const shown = ups.concat(downs), restPts = (link.sec ? list.reduce((a, x) => a + x.pts, 0) : total) - shown.reduce((a, x) => a + x.pts, 0);
    const steps = [...shown.map((x) => ({ label: x.s, sub: fmt.signedPct(x.r.chg, 1), pts: x.pts, t: x.s })), { label: link.sec ? 'Rest' : 'Others', sub: '', pts: restPts, rest: true }];
    let run = 0;
    const rows = steps.map((x) => { const a = run; run += x.pts; return { ...x, a, b: run }; });
    const lo = Math.min(0, ...rows.map((x) => Math.min(x.a, x.b))), hi = Math.max(0, ...rows.map((x) => Math.max(x.a, x.b))), span = hi - lo || 1;
    const P = (x) => ((x - lo) / span) * 100;
    const bar = (x, cls) => el('div', { class: 'wf-track' }, el('i', { class: 'wf-zero', style: { left: P(0) + '%' } }),
      el('span', { class: 'wf-bar ' + cls, style: { left: P(Math.min(x.a, x.b)) + '%', width: Math.max(0.6, (Math.abs(x.b - x.a) / span) * 100) + '%' } }));
    const top = ups[0], bot = downs[0];
    return {
      say: el('span', null, `The S&P 500 ${total >= 0 ? 'gained' : 'lost'} `, el('em', { text: `${fmt.num(Math.abs(total), 1)} points` }), top && bot ? `; ${top.s} added ${fmt.num(top.pts, 1)}, ${bot.s} took ${fmt.num(Math.abs(bot.pts), 1)}.` : '.'),
      body: el('div', { class: 'wf' }, rows.map((x) => el('div', { class: 'wf-row' + (x.rest ? ' rest' : '') }, x.t ? tk(x.t) : el('span', { class: 'n', text: x.label }), bar(x, x.pts >= 0 ? 'up' : 'down'),
        el('span', { class: 'c ' + pos(x.pts), text: (x.pts >= 0 ? '+' : '−') + fmt.num(Math.abs(x.pts), 1) }))),
        el('div', { class: 'wf-row total' }, el('span', { class: 'n', text: link.sec ? secName(link.sec) : 'S&P 500' }), bar({ a: 0, b: run }, run >= 0 ? 'up' : 'down'), el('span', { class: 'c ' + pos(run), text: (run >= 0 ? '+' : '−') + fmt.num(Math.abs(run), 1) })),
        full ? (() => {  // the full view: points by sector, and every company
          const bySec = new Map(); list.forEach((x) => { const k = x.r.sec || 'Other'; bySec.set(k, (bySec.get(k) || 0) + x.pts); });
          const secRows = [...bySec.entries()].map(([k, pts]) => ({ label: secName(k), value: pts })).sort((a, b) => b.value - a.value);
          return [el('div', { class: 'fx-h', text: 'POINTS BY SECTOR' }), PW.bars(secRows, { fmt: (x) => (x >= 0 ? '+' : '−') + fmt.num(Math.abs(x), 1) + ' pts' }),
            el('div', { class: 'fx-h', text: 'EVERY COMPANY' }), PW.table([{ key: 's', label: 'Ticker', fmt: (x) => tk(x.s) }, { key: 'n', label: 'Company', fmt: (x) => short(x.r.n) }, { key: 'wt', label: 'Weight', num: true, fmt: (x) => fmt.pct(x.wt, 2) },
              { key: 'chg', label: 'Move', num: true, sort: (x) => x.r.chg, fmt: (x) => chg(x.r.chg, 2) }, { key: 'pts', label: 'Index points', num: true, fmt: (x) => el('span', { class: pos(x.pts), text: (x.pts >= 0 ? '+' : '−') + fmt.num(Math.abs(x.pts), 2) }) }], list, { sort: 'pts', maxHeight: '420px' })];
        })() : null),
    };
  }

  // ---------- how your holdings move together: correlations of daily returns over the past year ----------
  let corrP = null;
  function pCorr(per, n = 10, full = false) {
    const syms = v ? v.rows.filter((r) => isNum(r.value) && r.value > 0).slice(0, n).map((r) => r.s) : members.slice().sort(byCap).slice(0, Math.min(n, 12)).map((r) => r.t);
    const box = el('div', { class: 'corr' }, PW.skel(5, true));
    const sayEl = el('span', null, v ? `How ${isSample ? 'the sample’s' : 'your'} holdings move together.` : 'How the largest S&P 500 companies move together.');
    const key = syms.join(',');
    if (!corrP || corrP.key !== key) {
      corrP = { key, p: Promise.all(syms.map((s) => PW.hist(s).catch(() => null))).then((hs) => {
        const D = DK.D, n = D.length, start = Math.max(1, n - 252);
        const ret = hs.map((h) => { const c = h && h.c, o = []; for (let i = start; i < n; i++) o.push(c && isNum(c[i]) && isNum(c[i - 1]) && c[i - 1] ? c[i] / c[i - 1] - 1 : null); return o; });
        const corr = (a, b) => PRO.corr(a, b);
        return syms.map((_, i) => syms.map((__, j) => (i === j ? 1 : corr(ret[i], ret[j]))));
      }) };
    }
    corrP.p.then((m) => {
      const pairs = [];
      syms.forEach((a, i) => syms.forEach((b, j) => { if (j > i && isNum(m[i][j])) pairs.push([a, b, m[i][j]]); }));
      pairs.sort((x, y) => y[2] - x[2]);
      const avg = pairs.length ? pairs.reduce((t, x) => t + x[2], 0) / pairs.length : null;
      if (pairs.length) sayEl.replaceChildren(el('em', { text: `${pairs[0][0]} and ${pairs[0][1]}` }), ` move most alike (${fmt.num(pairs[0][2], 2)}); the average pair is ${fmt.num(avg, 2)}.`);
      const cell = (x, i, j) => {
        const c = el('span', { class: 'cc' + (i === j ? ' self' : ''), style: { background: isNum(x) ? `rgba(237, 230, 214, ${(Math.max(0, x) * 0.85).toFixed(2)})` : 'transparent', color: isNum(x) && x > 0.55 ? '#0B0F17' : 'var(--dim)' }, text: i === j ? '' : !isNum(x) ? '' : Math.abs(x) < 0.05 ? '0' : x >= 0.95 ? '1' : (x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace(/^0/, '') });
        if (i !== j) tipOn(c, () => [el('div', { class: 't-head', text: `${syms[i]} and ${syms[j]}` }), PW.tipRow('Correlation', isNum(x) ? fmt.num(x, 2) : '–'), el('div', { class: 't-note', text: '1 = always move together, 0 = unrelated' })]);
        return c;
      };
      box.style.setProperty('--n', String(syms.length));
      box.replaceChildren(el('span'), ...syms.map((s) => el('span', { class: 'ch', text: s })), ...syms.flatMap((s, i) => [el('span', { class: 'rh', text: s }), ...syms.map((_, j) => cell(m[i][j], i, j))]));
      if (full && pairs.length) {
        const pt = (rows) => PW.table([{ key: 'a', label: 'Pair', nosort: true, fmt: (x) => el('span', null, tk(x[0]), ' & ', tk(x[1])) }, { key: 'c', label: 'Correlation', num: true, nosort: true, fmt: (x) => fmt.num(x[2], 2) }], rows, { maxHeight: 'none' });
        extra.replaceChildren(el('div', { class: 'fx-grid' }, el('section', { class: 'fx-b' }, el('div', { class: 'fx-h', text: 'MOVE MOST ALIKE' }), pt(pairs.slice(0, 8))),
          el('section', { class: 'fx-b' }, el('div', { class: 'fx-h', text: 'MOVE MOST DIFFERENTLY · BETTER FOR SPREADING RISK' }), pt(pairs.slice(-8).reverse()))));
      }
    }).catch(() => box.replaceChildren(empty('Could not load the price histories.')));
    const extra = el('div');
    return { say: sayEl, body: el('div', null, box, extra, el('p', { class: 'pnl-note', text: 'Correlation of daily returns over the past year. Pairs near 1 rise and fall together, so they spread risk less than they seem to.' })) };
  }

  // ---------- insider cluster buys: several insiders buying the same stock within a month ----------
  function pCluster(per, full = false) {
    const body = el('div', null, PW.skel(5));
    const sayEl = el('span', null, 'Insider buys clustered in the past month.');
    const fill = (d) => {
      const from = PW.addDays(today, -30);
      const buys = ((d && d.rows) || []).filter(([s, dd, , , kind]) => dd >= from && kind === 'Buy' && S.by[s] && inSec(S.by[s]));
      const by = new Map();
      buys.forEach(([s, dd, who, rel, , sh, val]) => { if (!by.has(s)) by.set(s, { s, who: new Set(), val: 0, days: [], rels: new Set(), trades: [] }); const x = by.get(s); x.who.add(who); x.val += val || 0; x.days.push(dd); x.rels.add(rel); x.trades.push([dd, who, rel, sh, val]); });
      const list = [...by.values()].filter((x) => x.who.size >= 2).sort((a, b) => b.who.size - a.who.size || b.val - a.val).slice(0, full ? 30 : 8);
      if (!list.length) { body.replaceChildren(empty('No stock had two or more insiders buying in the past month.')); sayEl.replaceChildren('No insider clusters this month.'); return; }
      sayEl.replaceChildren(el('em', { text: `${list.length} cluster${list.length > 1 ? 's' : ''}` }), ` this month; ${list[0].s} had ${list[0].who.size} insiders buy ${money(list[0].val)}.`);
      const X = (dd) => (Math.max(0, PW.daysBetween(from, dd)) / 30) * 100;
      body.replaceChildren(...list.map((x) => {
        const r = S.by[x.s];
        return el('div', { class: 'cl-row' }, el('div', { class: 'cl-top' }, tk(x.s), el('span', { class: 'n', text: short(r.n) }), el('b', { text: `${x.who.size} insiders · ${money(x.val)}` })),
          el('div', { class: 'cl-tl', title: 'Buys over the past 30 days' }, x.days.map((dd) => el('i', { style: { left: X(dd) + '%' }, title: fmt.date(dd) }))),
          full ? el('div', { class: 'cl-trades' }, x.trades.sort((a, b) => b[0].localeCompare(a[0])).map(([dd, who, rel, sh, val]) => el('div', null, el('span', { text: fmt.date(dd) }), el('span', { text: who }), el('span', { text: rel }), el('b', { text: money(val) })))) : null,
          el('div', { class: 'cl-sub' }, el('span', { text: [...new Set([...x.rels].flatMap((q) => [/director/i.test(q) ? 'Director' : null, /officer|chief|president|cfo|ceo/i.test(q) ? 'Officer' : null, /10%|beneficial/i.test(q) ? '10% owner' : null]).filter(Boolean))].join(' · ') || 'Insiders' }), el('span', null, 'month ', chg(r.pm, 1))));
      }));
    };
    if (insData) fill(insData); else PW.optional('insiders.json').then((d) => { insData = d; fill(d); });
    return { say: sayEl, body };
  }


  // ---------- returns, rebalancing and risk (pro.js), as Desk panels ----------
  let perfP = null, riskP = null;
  function pReturns() {
    if (!v) return { say: 'Load a portfolio to see your returns.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const sayEl = el('span', null, 'Replaying your transactions…'), body = el('div', null, PW.skel(4, true));
    if (!PRO.txOf(PF.load()).length) {
      return { say: 'Add transactions to see your real returns.', body: el('div', null, el('p', { class: 'pnl-note', text: 'Your deposits, buys and sells give the time-weighted return (the investments’ record) and the money-weighted return on your own deposits.' }),
        el('button', { type: 'button', class: 'bk-back', onclick: async () => { PRO.setTx(await PRO.fromHoldings(PF.load())); location.reload(); }, text: 'START FROM MY HOLDINGS' }), ' ', el('a', { class: 'ch-cta', href: 'portfolio.html#performance', text: 'ADD TRANSACTIONS' })) };
    }
    if (!perfP) perfP = PRO.performance(PF.load());
    perfP.then((r) => {
      if (!r) return;
      sayEl.replaceChildren(el('span', null, 'Time-weighted ', el('em', { text: fmt.signedPct(r.twrTotal, 1) }), ` against ${fmt.signedPct(r.spyTotal, 1)} for the S&P 500; `, isNum(r.mwr) ? ['your deposits earned ', el('em', { text: fmt.signedPct(r.years >= 1 ? r.mwr : r.mwrTotal, 1) }), r.years >= 1 ? ' a year.' : '.'] : ''));
      const Wc = 300, Hc = 84, all = r.twr.concat(r.spy).filter(isNum), lo = Math.min(...all, 0), hi = Math.max(...all, 0), X = (i) => (i / (r.twr.length - 1)) * Wc, Y = (y) => Hc - 4 - ((y - lo) / (hi - lo || 1)) * (Hc - 8);
      const path = (a) => 'M' + a.map((y, i) => (isNum(y) ? `${X(i).toFixed(1)} ${Y(y).toFixed(1)}` : null)).filter(Boolean).join('L');
      body.replaceChildren(el('div', null, el('div', { class: 'stats' }, [['time-weighted', fmt.signedPct(r.twrTotal, 1), r.twrTotal], ['S&P 500', fmt.signedPct(r.spyTotal, 1), r.spyTotal], ['money-weighted', isNum(r.mwr) ? fmt.signedPct(r.years >= 1 ? r.mwr : r.mwrTotal, 1) : '–', r.mwr], ['gain', fmt.signedMoney(r.gain, 0), r.gain]]
          .map(([l, val, x]) => el('div', { class: 'stat' }, el('b', { class: pos(x), text: val }), el('span', { text: l })))),
        svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, preserveAspectRatio: 'none', class: 'mini-line', style: 'width:100%;height:84px' }, svg('line', { x1: 0, x2: Wc, y1: Y(0), y2: Y(0), stroke: 'rgba(237,230,214,.18)', 'stroke-dasharray': '3 4' }),
          svg('path', { d: path(r.spy), fill: 'none', stroke: 'rgba(237,230,214,.45)', 'stroke-width': 1.3, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }), svg('path', { d: path(r.twr), fill: 'none', stroke: '#EDE6D6', 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke' })),
        el('div', { class: 'legend' }, el('span', { class: 'lg-now', text: isSample ? 'sample' : 'you' }), el('span', { class: 'lg-then', text: 'S&P 500' })),
        sub('Gain by holding'), r.rows.slice(0, 5).map((x) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 74px' } }, tk(x.s), el('span', { class: 'n', text: `${fmt.num(x.contrib, 2)} pts of return` }), el('span', { class: 'c ' + pos(x.gain), text: fmt.signedMoney(x.gain, 0) })))));
    }).catch((e) => { console.error(e); sayEl.replaceChildren('Could not replay the transactions.'); });
    return { say: sayEl, body };
  }
  function pRebal() {
    if (!v) return { say: 'Load a portfolio to rebalance it.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const tg = myTargets();
    if (!tg) return { say: 'Set target weights to see your drift.', body: el('div', null, el('p', { class: 'pnl-note', text: 'Give each holding a target weight on the Portfolio page; this panel then shows how far each has drifted and where new money should go.' }), el('a', { class: 'ch-cta', href: 'portfolio.html#rebalance', text: 'SET TARGETS' })) };
    const r = PRO.rebalance(v, tg, { add: dep.amt || 500, sell: false, S });
    const rows = r.rows.slice().sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift)), max = Math.max(3, ...rows.map((x) => Math.abs(x.drift)));
    const out = rows[0], buys = r.rows.filter((x) => x.trade > 0.5).sort((a, b) => b.trade - a.trade);
    return {
      say: el('span', null, 'Largest drift: ', el('em', { text: `${out.s} ${out.drift >= 0 ? '+' : '−'}${fmt.num(Math.abs(out.drift), 1)} pts` }), `. ${fmt.money(dep.amt || 500, 0)} of new money would go to ${buys.slice(0, 3).map((x) => x.s).join(', ') || 'nothing'}.`),
      body: el('div', null, sub('Drift from target · points'), rows.map((x) => el('div', { class: 'an-row2', style: { gridTemplateColumns: '54px 1fr 52px 64px' } }, tk(x.s),
        el('div', { class: 'dv-track' }, el('i', { class: 'mid' }), el('span', { class: x.drift >= 0 ? 'up' : 'down', style: { [x.drift >= 0 ? 'left' : 'right']: '50%', width: (Math.min(max, Math.abs(x.drift)) / max) * 50 + '%' } })),
        el('span', { class: 'c ' + (Math.abs(x.drift) > 3 ? (x.drift > 0 ? 'pos' : 'neg') : 'zer'), text: `${x.drift >= 0 ? '+' : '−'}${fmt.num(Math.abs(x.drift), 1)}` }), el('span', { class: 'w', text: x.trade > 0.5 ? 'buy ' + fmt.money(x.trade, 0) : '' })))),
    };
  }
  function pRisk() {
    if (!v) return { say: 'Load a portfolio to see its risk.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const sayEl = el('span', null, 'Measuring two years of daily moves…'), body = el('div', null, PW.skel(5));
    if (!riskP) riskP = PRO.risk(v);
    riskP.then((R) => {
      const y = R.you, s = R.spy, worst = R.scenarios.find((x) => /2008/.test(x.name));
      if (!y) { sayEl.replaceChildren('Not enough history to measure risk.'); return; }
      sayEl.replaceChildren('Sharpe ', el('em', { text: fmt.num(y.sharpe, 2) }), ` (S&P 500 ${fmt.num(s && s.sharpe, 2)}); a 2008-style fall would cost about `, el('em', { text: fmt.money(Math.abs(worst.d), 0) }), '.');
      const max = Math.max(...R.scenarios.map((x) => Math.abs(x.pct)), 1);
      body.replaceChildren(el('div', null, el('div', { class: 'stats' }, [['volatility', fmt.pct(y.vol, 1)], ['bad day (95%)', fmt.money((y.var95 / 100) * v.total, 0)], ['worst month', fmt.pct(y.worst21, 1)], ['max drop', fmt.pct(y.mdd, 1)]]
        .map(([l, val]) => el('div', { class: 'stat' }, el('b', { text: val }), el('span', { text: l })))),
        sub('Stress tests'), R.scenarios.map((x) => el('div', { class: 'an-row2', style: { gridTemplateColumns: '1fr 90px 70px' }, title: x.about }, el('span', { class: 'n', text: x.name }),
          el('div', { class: 'dv-track' }, el('span', { class: x.d >= 0 ? 'up' : 'down', style: { left: 0, width: (Math.abs(x.pct) / max) * 100 + '%' } })), el('span', { class: 'c ' + pos(x.d), text: fmt.signedMoney(x.d, 0) })))));
    }).catch((e) => { console.error(e); sayEl.replaceChildren('Could not load the price histories.'); });
    return { say: sayEl, body };
  }

  function pAlerts() {
    const list = PRO.alerts({ v, lt, S, cal, today, targets: (PF.load() || {}).targets });
    if (!list.length) return { say: 'Nothing needs a look today.', body: el('p', { class: 'pnl-note', text: 'Alerts cover earnings and ex-dividend dates for what you own (and the biggest companies inside your funds), drift from your targets, big moves and your watchlist.' }) };
    return {
      say: el('span', null, el('em', { text: `${list.length} thing${list.length > 1 ? 's' : ''}` }), ' to look at after the last close.'),
      body: el('div', null, list.map((a) => el('div', { class: 'chk chk-' + (a.level === 'watch' ? 'watch' : 'info') }, el('i', { text: a.level === 'watch' ? '•' : 'i' }),
        el('div', null, a.href ? el('a', { class: 'hl', href: a.href, text: a.title }) : el('b', { text: a.title }), el('span', { text: a.detail }))))),
    };
  }

  // ---------- the back of each panel: what it shows, how it is worked out, and one fact from history ----------
  const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
  const BACK = {
    MKT: { what: 'Where the main indices, rates, the dollar, commodities, crypto and futures closed, and how far each moved over the period you pick.', how: 'Closing prices from Yahoo Finance (or the hourly intraday update). The bar shows where the price sits between its lowest and highest close of the past six months.',
      fact: () => { const c = M.spy.c.slice(-127), d = M.spy.dates.slice(-127); let lo = 0, hi = 0, li = 0, hiI = 0; for (let i = 1; i < c.length; i++) { const r = (c[i] / c[i - 1] - 1) * 100; if (r < lo) { lo = r; li = i; } if (r > hi) { hi = r; hiI = i; } } return `In the past six months the S&P 500’s worst day was ${fmt.signedPct(lo, 1)} on ${fmt.date(d[li])} and its best ${fmt.signedPct(hi, 1)} on ${fmt.date(d[hiI])}.`; } },
    NEWS: { what: 'The headlines behind the day’s biggest moves, and a short market wrap.', how: 'Google News and Yahoo Finance feeds for the movers and the largest companies, filtered to stories that name the company and ranked toward ones that explain a move.' },
    FG: { what: 'CNN’s Fear & Greed Index, from 0 (extreme fear) to 100 (extreme greed), and the seven readings it averages.', how: 'Taken from CNN’s published data each evening. Each dial is one component: momentum, price strength, breadth, options, volatility, junk-bond demand and safe-haven demand.',
      fact: () => { const ix = new Map(M.spy.dates.map((d, i) => [d, i])), c = M.spy.c; const f = (fg.history || []).filter(([d, s]) => Math.abs(s - fg.score) <= 5 && ix.has(d) && ix.get(d) + 21 < c.length).map(([d]) => (c[ix.get(d) + 21] / c[ix.get(d)] - 1) * 100).filter(isNum); if (f.length < 5) return null; return `On ${f.length} days in the past two years the index read within five points of today. A month later the S&P 500 was higher after ${f.filter((x) => x > 0).length} of them, by ${fmt.signedPct(f.reduce((a, x) => a + x, 0) / f.length, 1)} on average. History, not a forecast.`; } },
    HEAT: { what: 'Every S&P 500 company, sized by market value and colored by its move. The slider replays the last 60 trading days.', how: 'Daily changes from the closing prices; tiles are grouped by sector and laid out largest first.',
      fact: () => { const tot = members.reduce((a, r) => a + (r.mcap || 0), 0), top = members.slice().sort(byCap).slice(0, 10).reduce((a, r) => a + (r.mcap || 0), 0); return `The ten largest companies are ${fmt.pct((top / tot) * 100, 0)} of the index’s total value, so a few names can steer the whole map.`; } },
    MOVE: { what: 'The four biggest gainers and losers in the S&P 500 over the period you pick, each with a sparkline, volume against normal and the headline behind the move.', how: 'Changes from closing prices; sparklines from each stock’s daily closes; volume compared with its average.',
      fact: () => `Today ${members.filter((r) => r.chg >= 5).length} S&P 500 stocks rose 5% or more and ${members.filter((r) => r.chg <= -5).length} fell 5% or more.` },
    SECT: { what: 'Where each sector sits in its cycle: strength against the S&P 500 (across) and whether that strength is building (up), with a four-week trail.', how: 'The eleven Select Sector SPDR funds, measured weekly against the S&P 500. Leading and improving sectors have been gaining ground.',
      fact: () => { const s = (M.sectors || []).filter((x) => isNum(x.pytd)).sort((a, b) => b.pytd - a.pytd); return s.length ? `This year ${s[0].name} leads (${fmt.signedPct(s[0].pytd, 1)}) and ${s[s.length - 1].name} trails (${fmt.signedPct(s[s.length - 1].pytd, 1)}).` : null; } },
    CAL: { what: 'The next two weeks at a glance: economic releases, earnings from the companies you own (counting ETFs) and your ex-dividend dates.', how: 'Release dates from the Bureau of Labor Statistics and the Fed; earnings and dividends from Nasdaq’s calendars.',
      fact: () => { const n = cal ? cal.econ.filter((e) => e.date >= today && e.date <= PW.addDays(today, 30)).length : 0; return n ? `${n} scheduled economic releases fall in the next 30 days.` : null; } },
    WATCH: { what: 'The stocks you starred, with today’s move, a three-month sparkline, the year so far and the distance from the 52-week high.', how: 'Your watchlist lives only in this browser.' },
    INS: { what: 'Plain-English readings of the day, worked out from the data.', how: 'Simple rules over breadth, highs and lows, Fear & Greed, rates, earnings and volume.' },
    EARN: { what: 'Every big company that reported in the last 30 days: how much it beat or missed estimates (across) against how the stock moved the next day (up and down).', how: 'Results and estimates from Nasdaq’s earnings calendar; the move is the next session’s close against the one before the report. Larger dots are larger companies.',
      fact: () => { const r = cal.results.filter(([s, , , , , sur, mv]) => S.by[s] && (S.by[s].idx || '').includes('S') && isNum(sur) && isNum(mv)); if (r.length < 20) return null; const up = r.filter((x) => x[5] > 0 && x[6] < 0).length, b = r.filter((x) => x[5] > 0).length; return `Of ${b} S&P 500 beats on file, ${up} still fell the next day: beating estimates is often already in the price.`; } },
    UVOL: { what: 'Stocks over $1 billion trading at twice their normal volume or more.', how: 'Today’s volume against the stock’s average daily volume.' },
    BRDT: { what: 'How many S&P 500 stocks are rising, above their 50- and 200-day averages, and at new highs or lows.', how: 'Counted each night from the members’ closing prices.' },
    RATE: { what: 'Treasury yields across maturities. The slider and replay show the yield curve month by month over the past year.', how: 'Daily Treasury yields from the Federal Reserve’s FRED database.',
      fact: () => { const a = M.fred.DGS10 || [], b = new Map((M.fred.DGS2 || []).map(([d, y]) => [d, y])); let lastInv = null; a.forEach(([d, y]) => { if (b.has(d) && y < b.get(d)) lastInv = d; }); return lastInv ? `The curve was last inverted (2-year above 10-year) on ${fmt.date(lastInv)} in the data on file.` : 'The 10-year has yielded more than the 2-year on every day in the data on file.'; } },
    ECO: { what: 'The latest reading of each economic series, its direction and the past two years.', how: 'From the Federal Reserve’s FRED database; inflation is the change over a year.' },
    INSD: { what: 'Open-market buys and sales by company insiders in the past week.', how: 'SEC Form 4 filings; each company is rechecked about once a week.' },
    ANR: { what: 'Recent analyst rating and price-target changes.', how: 'Compared night to night from each company’s analyst figures.' },
    HILO: { what: 'Stocks over $2 billion at new 52-week highs and lows.', how: 'Today’s close against the past year’s range.' },
    DVD: { what: 'Your estimated dividend income month by month for the next year, your next ex-dates and big payers going ex soon.', how: 'Each holding’s yearly dividend, paid on its usual rhythm (monthly, quarterly…) starting from its last ex-date. An estimate: companies can change their dividends.',
      fact: () => (v ? `At current rates ${isSample ? 'the sample' : 'your portfolio'} yields ${fmt.pct((v.rows.reduce((t, r) => t + DK.yearlyIncome(r), 0) / v.total) * 100, 2)} a year in dividends.` : null) },
    SIG: { what: 'Counts for the screener’s one-click signals.', how: 'Simple rules over price, volume and fundamentals; click one for the list.' },
    CHK: { what: 'Rule-based checks on your holdings: concentration, overlap, losses and trends.', how: 'Worked out in your browser from your holdings and what your ETFs hold. Facts, not advice.' },
    MIX: { what: 'Your sectors, counting what your ETFs hold, mirrored against the S&P 500’s.', how: 'Each holding’s value split by sector, with ETFs looked through to their holdings. Bold names are over- or underweight by more than two points.',
      fact: () => (lt ? `${lt.sectors.filter((x) => isNum(x.sp500) && x.pct > x.sp500).length} of your ${lt.sectors.length} sectors are heavier than in the S&P 500.` : null) },
    WHAT: { what: 'How your holdings might respond if the market, rates or oil moved.', how: 'Each holding’s measured sensitivity over the past year, added together. A rough guide, not a forecast.' },
    DEP: { what: 'What a deposit does to your portfolio: each holding’s weight now and after, and what it buys.', how: 'Split by your choice: in proportion to what you hold, topping up the smallest positions first, all into one ticker, or your own percentages. Fractional shares at the last close; weights include cash.' },
    PORT: { what: 'Your value, today’s change, since you started and your biggest companies.', how: 'Your holdings, priced at the close; everything stays in this browser.' },
    IDX: { what: 'Which companies added or subtracted the most points from the S&P 500 today, as a waterfall that sums to the index’s move.', how: 'Each company’s index weight (from State Street’s SPY holdings) times its move, in index points. “Other” is everyone else combined.',
      fact: () => { const w = idx.sp500, top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 10); return `The ten heaviest companies (${top.slice(0, 3).map((x) => x[0]).join(', ')}…) carry ${fmt.pct(top.reduce((a, x) => a + x[1], 0), 0)} of the index’s weight.`; } },
    CORR: { what: 'How closely each pair of holdings has moved together, day by day, over the past year.', how: 'The correlation of daily returns: 1 means they always moved together, 0 unrelated, below 0 opposite. Worked out in your browser from daily closes.' },
    ALRT: { what: 'What needs a look on this visit: earnings and ex-dividend dates for what you own, drift outside your band, big moves and your watchlist.', how: 'Worked out after each close from your holdings, your targets, the calendars and the day’s prices. Dismiss them on the Portfolio page.' },
    RET: { what: 'Your real returns from your transactions: time-weighted (the investments’ own record, comparable with the S&P 500), money-weighted (the yearly rate your deposits earned) and gain by holding.', how: 'Every deposit, buy, sell and dividend replayed day by day at closing prices. Expand for the full report.' },
    REB: { what: 'How far each holding has drifted from the target weight you set, and where new money would go to close the gap.', how: 'Targets come from the Portfolio page; new money fills the largest shortfalls first, so nothing is sold. Expand to edit targets or trade back to target.' },
    RISK: { what: 'Risk measured on your current holdings: volatility, a bad day (95% value at risk), worst month, largest drop, and stress tests.', how: 'Two years of daily returns. Stress tests apply past crises’ S&P 500 falls and rate moves through each holding’s measured beta and rate sensitivity. Estimates, not forecasts.' },
    INSC: { what: 'Stocks where two or more different insiders bought shares on the open market in the past month.', how: 'SEC Form 4 open-market purchases, grouped by company. Each tick on the line is one purchase. Clusters are rarer than single buys.' },
  };
  DK.backOf = (c) => {
    const b = BACK[c];
    if (!b) return null;
    const fact = b.fact ? safe(b.fact) : null;
    return el('div', { class: 'bk' }, el('div', { class: 'bk-h', text: 'WHAT IT SHOWS' }), el('p', { text: b.what }), el('div', { class: 'bk-h', text: 'HOW IT IS WORKED OUT' }), el('p', { text: b.how }),
      fact ? [el('div', { class: 'bk-h', text: 'FROM HISTORY' }), el('p', { class: 'bk-fact', text: fact })] : null,
      el('button', { type: 'button', class: 'bk-back', onclick: (e) => e.currentTarget.closest('.pnl').classList.remove('flipped'), text: '← BACK TO THE DATA' }));
  };

  Object.assign(DK, { SIGNALS, COLS, signalRows, openSignal, parseScreen, insights });
  const loadIns = () => (insData ? Promise.resolve(insData) : PW.optional('insiders.json').then((d) => (insData = d)));
  DK.H = { tk, chg, bar, sub, empty, byCap, secName, money, headline, newsLink, sparkOf, rangeBar, dial, tipOn, addMonth, MONTHS, PERIODS, perWord, miniLine, curveAt, upcoming, inSec, GROUPS,
    incomeByMonth, ECO_FMT, sensitivities, whatIf, dep, SPLIT, splitDeposit, depControls, weightRow, loadIns, pHeat, pRates, pEarn, pSectors, pMix, pChecks, pWhatIf, pCorr, pContrib, pCluster, pAnalysts, pInsights };
  return {
    MKT: { t: 'Market monitor', w: 4, h: 3, periods: PERIODS, about: 'Indices, rates, the dollar, commodities, crypto and futures', make: pMarket },
    NEWS: { t: 'Headlines', w: 5, h: 3, link: true, about: 'Why the movers moved, and the market wrap', make: pNews },
    FG: { t: 'Fear & Greed', w: 3, h: 3, about: 'CNN’s index and its seven parts', make: pFear },
    HEAT: { t: 'S&P 500 heat', w: 5, h: 3, link: true, about: 'Every member sized by value, colored by the day', make: pHeat },
    MOVE: { t: 'Movers', w: 4, h: 3, link: true, periods: PERIODS, about: 'Biggest gainers and losers, with the headline behind each', make: pMovers },
    SECT: { t: 'Sectors', w: 3, h: 3, about: 'Click a sector to link the other panels to it', make: pSectors },
    PORT: { t: 'Portfolio', w: 5, h: 3, about: 'Your value, today’s change, since you started, top companies', make: pPort },
    CAL: { t: 'Coming up', w: 4, h: 3, about: 'Economic releases, your earnings and your dividends', make: pCal },
    WATCH: { t: 'Watchlist', w: 3, h: 3, about: 'The stocks you starred', make: pWatch },
    INS: { t: 'The desk says', w: 5, h: 3, about: 'Plain-English readings of the day', make: pInsights },
    EARN: { t: 'Earnings', w: 4, h: 3, link: true, about: 'Who reported, beats and misses, who reports next', make: pEarn },
    UVOL: { t: 'Unusual volume', w: 3, h: 3, link: true, about: 'Stocks trading at twice their normal volume', make: pUvol },
    BRDT: { t: 'Breadth', w: 4, h: 3, about: 'How many stocks are rising, above their averages, at highs', make: pBreadth },
    RATE: { t: 'Rates & curve', w: 5, h: 3, about: 'Treasury yields, the curve, credit spreads', make: pRates },
    ECO: { t: 'Economy', w: 5, h: 3, about: 'Inflation, jobs, growth, sentiment, mortgages', make: pEcon },
    INSD: { t: 'Insider trades', w: 4, h: 3, link: true, about: 'Open-market buys and sales by executives', make: pInsiders },
    ANR: { t: 'Analyst changes', w: 4, h: 3, link: true, about: 'Rating and price-target changes', make: pAnalysts },
    HILO: { t: '52-week highs & lows', w: 3, h: 3, link: true, about: 'Stocks over $2B at new highs and lows', make: pHilo },
    DVD: { t: 'Dividends', w: 4, h: 3, link: true, about: 'Your next dividends and big payers going ex soon', make: pDiv },
    SIG: { t: 'Signals', w: 4, h: 3, link: true, about: 'The screener’s 16 one-click signals with today’s counts', make: pSignals },
    CHK: { t: 'Checks', w: 4, h: 3, about: 'Concentration, overlap, losses and trends in your holdings', make: pChecks },
    MIX: { t: 'Sector mix', w: 4, h: 3, about: 'Your sectors, counting ETFs, against the S&P 500', make: pMix },
    WHAT: { t: 'What if', w: 4, h: 3, about: 'Move the market, rates or oil and see your dollars change', make: pWhatIf },
    DEP: { t: 'Deposit planner', w: 4, h: 3, about: 'What a deposit does to your weights', make: pDeposit },
    IDX: { t: 'What moved the index', w: 4, h: 3, link: true, about: 'The companies that added or took the most S&P 500 points today', make: pContrib },
    CORR: { t: 'Moving together', w: 4, h: 3, about: 'How closely your holdings have moved together over the past year', make: pCorr },
    ALRT: { t: 'Alerts', w: 4, h: 3, about: 'Earnings, ex-dates, drift, big moves and your watchlist', make: pAlerts },
    RET: { t: 'Your returns', w: 4, h: 3, about: 'Time- and money-weighted returns from your transactions', make: pReturns },
    REB: { t: 'Rebalance', w: 4, h: 3, about: 'Drift from your target weights and where new money goes', make: pRebal },
    RISK: { t: 'Risk & stress tests', w: 4, h: 3, about: 'Sharpe, value at risk, worst month and crisis scenarios for your holdings', make: pRisk },
    INSC: { t: 'Insider clusters', w: 4, h: 3, link: true, about: 'Stocks where several insiders bought in the past month', make: pCluster },
  };
};
