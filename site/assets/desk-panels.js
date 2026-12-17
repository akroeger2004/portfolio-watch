/* Terminal panels for the Desk. Each panel is {t: title, w: width out of 12, h: rows, link: follows the
   linked sector, about: one line for the Add menu, make() -> {say, body, after?}}. Also defines the
   screener signals, the plain-English screen parser and the "desk says" readings, shared with desk.js. */
window.DESK_PANELS = function (DK) {
  'use strict';
  const { el, svg, fmt, isNum, S, M, fg, cal, ch, news, v, lt, isSample, hist, today, g, css, pos, short, heat, members, expo, SHORT, ago, link } = DK;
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

  // ---------- panels ----------
  const GROUPS = [['Indices', ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX']], ['Rates and the dollar', ['^TNX', 'DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GBPUSD=X']],
    ['Commodities', ['CL=F', 'NG=F', 'GC=F', 'SI=F', 'HG=F']], ['Crypto', ['BTC-USD', 'ETH-USD']], ['Futures', ['ES=F', 'NQ=F', 'YM=F', 'RTY=F']]];
  function pMarket() {
    const spx = g['^GSPC'] || {}, vix = g['^VIX'];
    const rowOf = (x) => el('div', { class: 'q-row' }, el('span', { class: 'n', text: x.name.replace('Treasury yield', 'yield') }),
      el('span', { class: 'p', text: x.s === '^TNX' ? fmt.num(x.price, 2) + '%' : fmt.price(x.price) }), chg(x.chg), PW.spark(x.spark || [], 74, 20));
    return {
      say: el('span', null, `S&P 500 ${spx.chg >= 0 ? 'up' : 'down'} `, el('em', { text: fmt.pct(Math.abs(spx.chg), 2) }), vix ? `; the VIX ${vix.chg >= 0 ? 'rose' : 'fell'} to ${fmt.num(vix.price, 1)}.` : '.'),
      body: el('div', null, GROUPS.map(([name, syms]) => { const rows = syms.filter((s) => g[s]).map((s) => rowOf(g[s])); return rows.length ? [sub(name), rows] : null; })),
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
    return {
      say: el('span', null, 'The index reads ', el('em', { text: `${Math.round(fg.score)}, ${fg.rating}` }), `: ${fg.score < fg.previous.close ? 'more fearful' : 'less fearful'} than yesterday (${Math.round(fg.previous.close)}).`),
      body: el('div', { class: 'fg-wrap-d' }, PW.gauge(fg.score, 220), el('div', { class: 'fg-parts' },
        fg.parts.map((p) => [el('span', { text: p.name }), el('b', { class: p.score < 45 ? 'neg' : p.score > 55 ? 'pos' : 'zer', text: String(Math.round(p.score)) })]))),
    };
  }

  function pHeat() {
    const list = members.filter((r) => inSec(r) && r.mcap > 0);
    const box = el('div', { class: 'mini-map', title: 'Click a company to open it' });
    const after = () => {
      const Wb = box.clientWidth || 500, Hb = box.clientHeight || 260;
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
          const t = el('div', { role: 'link', tabindex: '-1', 'aria-label': `${r.t} ${fmt.signedPct(r.chg)}`, style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: heat(r.chg), color: PW.inkOn(heat(r.chg)) } },
            b.w > 30 && b.h > 14 ? r.t : '', b.w > 54 && b.h > 34 ? el('small', { text: fmt.signedPct(r.chg, 1) }) : null);
          t.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow('Today', fmt.signedPct(r.chg)), PW.tipRow('Market value', fmt.big(r.mcap, true))));
          t.addEventListener('pointerleave', PW.untip);
          t.addEventListener('click', () => { PW.untip(); go(r.t); });
          box.append(t);
        });
      });
    };
    const up = list.filter((r) => r.chg > 0).length, down = list.filter((r) => r.chg < 0).length;
    const heavy = list.slice().sort((a, b) => Math.abs(b.mcap * b.chg) - Math.abs(a.mcap * a.chg))[0];
    const secs = (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg);
    const tone = g['^GSPC'] && g['^GSPC'].chg < 0 ? secs[0] : secs[secs.length - 1];
    return {
      say: link.sec ? el('span', null, `${link.sec}: ${up} up, ${down} down; `, el('em', { text: heavy ? heavy.t : '' }), heavy ? ` mattered most (${fmt.signedPct(heavy.chg, 1)}).` : '.')
        : el('span', null, `${up} up, ${down} down. `, el('em', { text: tone ? tone.name : '' }), ' set the tone. Click a company to open it.'),
      body: box, after,
    };
  }

  function pMovers() {
    const list = members.filter(inSec);
    const top = list.slice(-5).reverse(), bottom = list.slice(0, 5);
    const row = (r) => {
      const h = headline(r.t);
      return el('div', { class: 'mv-item' }, el('div', { class: 'mv-row' }, tk(r.t),
        bar(Math.abs(r.chg) * 10, r.chg >= 0 ? 'var(--pos)' : 'var(--neg)'), el('span', { class: 'c ' + pos(r.chg), style: { textAlign: 'right' }, text: fmt.signedPct(r.chg, 2) })),
      h ? el('div', { class: 'mv-why' }, newsLink(h)) : null);
    };
    if (!list.length) return { say: 'No companies to show.', body: el('div') };
    return {
      say: el('span', null, el('em', { text: top[0].t }), ` led (${fmt.signedPct(top[0].chg, 1)}); `, el('em', { text: bottom[0].t }), ` lagged (${fmt.signedPct(bottom[0].chg, 1)})` + (link.sec ? ` in ${link.sec.toLowerCase()}.` : '.')),
      body: el('div', null, top.map(row), el('div', { style: { height: '8px' } }), bottom.map(row)),
    };
  }

  function pSectors() {
    const secs = (M.sectors || []).filter((x) => isNum(x.chg)).map((x) => ({ k: x.name, avg: x.chg, etf: x.etf })).sort((a, b) => b.avg - a.avg);
    if (!secs.length) return { say: 'Sector data is unavailable.', body: el('div') };
    return {
      say: el('span', null, el('em', { text: secs[0].k }), ' held up best; ', el('em', { text: secs[secs.length - 1].k }), ' fell most. Click one to link the panels.'),
      body: el('div', null, secs.map((s) => el('button', { type: 'button', class: 'mv-row sec-row' + (link.sec === s.k ? ' on' : ''), title: `Link the panels to ${s.k}`, onclick: () => DK.setLink(link.sec === s.k ? null : s.k) },
        el('span', { class: 'sn', text: secName(s.k) }), bar(Math.abs(s.avg) * 30, s.avg >= 0 ? 'var(--pos)' : 'var(--neg)'),
        el('span', { class: 'c ' + pos(s.avg), style: { textAlign: 'right' }, text: fmt.signedPct(s.avg, 2) })))),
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
    const rows = upcoming().slice(0, 10);
    const first = rows[0];
    return {
      say: first ? el('span', null, 'Next: ', el('em', { text: first.t }), ` on ${fmt.date(first.d)}, in ${Math.max(0, PW.daysBetween(today, first.d))} days.`) : 'A quiet calendar.',
      body: el('div', null, rows.map((e) => el('div', { class: 'ev-row ev-' + e.k }, el('span', { class: 't', text: fmt.weekday(e.d) + ' ' + fmt.date(e.d) }),
        e.k === 'econ' ? el('span', { text: e.what }) : el('span', null, tk(e.t), ' ' + e.what.replace(e.t + ' ', '')), el('span', { class: 'w', text: PW.daysBetween(today, e.d) + 'd' })))),
    };
  }

  function pWatch() {
    const list = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    if (!list.length) return { say: 'Star any stock to follow it here.', body: el('p', { class: 'pnl-note', text: 'Type a ticker below and press Enter, then press ☆ in the view that opens.' }) };
    const best = list.slice().sort((a, b) => b.chg - a.chg)[0];
    return {
      say: el('span', null, el('em', { text: best.t }), ` is your watchlist’s best today (${fmt.signedPct(best.chg, 1)}).`),
      body: el('div', null, list.map((r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 64px 64px' } }, tk(r.t),
        el('span', { class: 'p', text: fmt.price(r.price) }), chg(r.chg), el('span', { class: 'c ' + pos(r.pytd), title: 'Year to date', text: fmt.signedPct(r.pytd, 0) })))),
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
    const rows = [['3-month bill', 'DGS3MO'], ['2-year', 'DGS2'], ['10-year', 'DGS10'], ['30-year', 'DGS30'], ['Fed funds', 'DFF'], ['Junk-bond spread', 'BAMLH0A0HYM2']]
      .filter(([, id]) => isNum(last(id))).map(([n, id]) => el('div', { class: 'q-row', style: { gridTemplateColumns: '1fr 64px 70px' } },
        el('span', { class: 'n', text: n }), el('span', { class: 'p', text: fmt.num(last(id), 2) + '%' }),
        el('span', { class: 'c ' + (bp(id) > 0 ? 'neg' : bp(id) < 0 ? 'pos' : 'zer'), title: 'Change in a month, in basis points', text: bp(id) == null ? '–' : (bp(id) > 0 ? '+' : '') + bp(id) + ' bp' })));
    return {
      say: el('span', null, 'The 10-year yields ', el('em', { text: fmt.num(ten, 2) + '%' }), bp('DGS10') != null ? `, ${bp('DGS10') >= 0 ? 'up' : 'down'} ${Math.abs(bp('DGS10'))} bp in a month; ` : '; ',
        spread == null ? '' : spread < 0 ? `the curve is inverted by ${-spread} bp.` : `the 10-year is ${spread} bp above the 2-year.`),
      body: el('div', null, curveSvg(curveAt(today), curveAt(ago30), (M.curveIds || []).map((id) => LAB[id] || id)),
        el('div', { class: 'legend' }, el('span', { class: 'lg-now', text: 'today' }), el('span', { class: 'lg-then', text: 'a month ago' })), rows),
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
      body: el('div', null, list.map((e) => {
        const p = e.points, z = p[p.length - 1], a = p.length > 1 ? p[p.length - 2] : null;
        const d = a ? z[1] - a[1] : null;
        return el('div', { class: 'eco-row', title: e.about || '' }, el('span', { class: 'n', text: e.name }), PW.spark(p.slice(-24).map((x) => x[1]), 64, 18),
          el('span', { class: 'p', text: ECO_FMT(e, z[1]) }), el('span', { class: 'd', text: d == null ? '' : (d > 0 ? '▲' : d < 0 ? '▼' : '•') }),
          el('span', { class: 'w', text: fmt.date(z[0], { month: 'short', year: '2-digit' }) }));
      })),
    };
  }

  function pEarn() {
    if (!cal) return { say: 'The earnings calendar is unavailable.', body: el('div') };
    const recent = cal.results.filter(([s, d]) => d >= PW.addDays(today, -7) && S.by[s] && (S.by[s].mcap || 0) >= 5e9 && inSec(S.by[s]))
      .sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).slice(0, 8);
    const next = cal.earnings.filter(([s, d]) => d >= today && d <= PW.addDays(today, 7) && S.by[s] && (S.by[s].mcap || 0) >= 5e9 && inSec(S.by[s]))
      .sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).slice(0, 8);
    const beats = recent.filter((x) => x[5] > 0).length, withEst = recent.filter((x) => isNum(x[5])).length;
    const biggest = recent.filter((x) => isNum(x[6])).sort((a, b) => Math.abs(b[6]) - Math.abs(a[6]))[0];
    return {
      say: recent.length ? el('span', null, `${beats} of ${withEst} big reports this week beat estimates` + (biggest ? '; ' : '.'), biggest ? el('em', { text: `${biggest[0]} ${fmt.signedPct(biggest[6], 1)}` }) : null, biggest ? ' was the biggest reaction.' : '')
        : 'No big companies reported in the last week.',
      body: el('div', null,
        recent.length ? [sub('Reported this week'), recent.map(([s, d, w, eps, est, sur, mv]) => el('div', { class: 'er-row' }, tk(s), el('span', { class: 'w', text: fmt.date(d) }),
          el('span', { class: isNum(sur) ? (sur >= 0 ? 'pos' : 'neg') : 'zer', text: isNum(sur) ? (sur >= 0 ? 'beat ' : 'missed ') + fmt.pct(Math.abs(sur), 0) : 'no estimate' }), chg(mv, 1)))] : null,
        next.length ? [sub('Coming up'), next.map(([s, d, w]) => el('div', { class: 'er-row' }, tk(s), el('span', { class: 'w', text: fmt.weekday(d) + ' ' + fmt.date(d) }),
          el('span', { class: 'zer', text: w === 'amc' ? 'after close' : w === 'bmo' ? 'before open' : '' }),
          expo.has(s) && v ? el('span', { class: 'mine', text: (isSample ? 'sample ' : 'you ') + fmt.money(expo.get(s), 0) }) : el('span')))] : empty('No big reports in the next week.')),
    };
  }

  let insData = null;
  function pInsiders() {
    const body = el('div', null, empty('Loading insider trades…'));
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
    const ups = list.filter((e) => word(e) === 'UPGRADE').length, downs = list.filter((e) => word(e) === 'DOWNGRADE').length;
    return {
      say: el('span', null, `${list.length} recent changes: `, el('em', { text: `${ups} upgrades, ${downs} downgrades` }), '; the rest moved price targets.'),
      body: el('div', null, list.map((e) => el('div', { class: 'an-row' }, tk(e.s), el('span', { class: 'w', text: fmt.date(e.d) }),
        el('span', { class: word(e) === 'UPGRADE' ? 'pos' : word(e) === 'DOWNGRADE' ? 'neg' : 'zer', text: word(e) }),
        el('span', { class: 'c ' + pos(tgt(e)), text: tgt(e) == null ? '' : 'target ' + fmt.signedPct(tgt(e), 0) })))),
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

  function pDiv() {
    const divs = (cal && cal.dividends) || [];
    const held = v ? new Map(v.rows.map((r) => [r.s, r])) : new Map();
    const mine = divs.filter(([s, ex]) => held.has(s) && ex >= today);
    const soon = divs.filter(([s, ex]) => ex >= today && ex <= PW.addDays(today, 10) && S.by[s] && (S.by[s].mcap || 0) >= 1e10 && inSec(S.by[s]))
      .sort((a, b) => (S.by[b[0]].divy || 0) - (S.by[a[0]].divy || 0)).slice(0, 10);
    const annual = v ? v.rows.reduce((t, r) => t + DK.yearlyIncome(r), 0) : 0;
    return {
      say: mine.length ? el('span', null, `${isSample ? 'The sample’s' : 'Your'} next dividend: `, el('em', { text: `${mine[0][0]} on ${fmt.date(mine[0][1])}` }), `, about ${fmt.money(mine[0][2] * held.get(mine[0][0]).sh, 2)}.`)
        : v ? el('span', null, `${isSample ? 'The sample earns' : 'You earn'} about `, el('em', { text: fmt.money(annual, 0) + ' a year' }), ' in dividends at current rates.') : 'Upcoming ex-dividend dates for big companies.',
      body: el('div', null,
        v ? [sub(`${isSample ? 'Sample' : 'Your'} dividends · about ${fmt.money(annual, 0)} a year`), mine.length ? mine.map(([s, ex, amt, pay]) => el('div', { class: 'dv-row mine' }, tk(s),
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
    const list = lt.sectors.filter((x) => x.pct >= 0.5);
    const max = Math.max(...list.map((x) => Math.max(x.pct, x.sp500 || 0)), 1);
    const over = list.filter((x) => isNum(x.sp500)).sort((a, b) => (b.pct - b.sp500) - (a.pct - a.sp500))[0];
    return {
      say: over ? el('span', null, 'Most overweight against the S&P 500: ', el('em', { text: over.name }), ` (${fmt.pct(over.pct, 1)} vs ${fmt.pct(over.sp500, 1)}).`) : 'Sector mix, counting what your ETFs hold.',
      body: el('div', null, el('div', { class: 'legend' }, el('span', { class: 'lg-mine', text: isSample ? 'sample' : 'yours' }), el('span', { class: 'lg-sp', text: 'S&P 500' })),
        list.map((x) => el('div', { class: 'mix-row' }, el('span', { class: 'n', text: SHORT[x.name] || x.name }),
          el('div', { class: 'mix-bars' }, el('i', { class: 'mine', style: { width: (x.pct / max) * 100 + '%' } }), isNum(x.sp500) ? el('i', { class: 'sp', style: { width: (x.sp500 / max) * 100 + '%' } }) : null),
          el('span', { class: 'p', text: fmt.pct(x.pct, 1) }), el('span', { class: 'w', text: isNum(x.sp500) ? fmt.pct(x.sp500, 1) : '–' })))),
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
  const dep = { amt: 500, mode: 'mix', t: '' };
  function pDeposit() {
    if (!v) return { say: 'Load a portfolio to plan a deposit.', body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) };
    const sayEl = el('span'), out = el('div');
    const amt = el('input', { type: 'number', min: '1', step: '50', value: String(dep.amt), 'aria-label': 'Deposit amount in dollars', class: 'dep-in' });
    const mode = el('select', { 'aria-label': 'How to invest it', class: 'dep-in' }, el('option', { value: 'mix', text: 'Keep my mix' }), el('option', { value: 'one', text: 'All into one stock or ETF' }));
    mode.value = dep.mode;
    const tick = el('input', { type: 'text', placeholder: 'Ticker, e.g. VOO', value: dep.t, 'aria-label': 'Ticker to buy', class: 'dep-in', style: { textTransform: 'uppercase', width: '110px' } });
    const draw = () => {
      dep.amt = Math.max(0, +amt.value || 0); dep.mode = mode.value; dep.t = tick.value.trim().toUpperCase();
      tick.style.display = dep.mode === 'one' ? '' : 'none';
      const rows = v.rows.filter((r) => isNum(r.value) && isNum(r.price) && r.price > 0).map((r) => ({ s: r.s, price: r.price, value: r.value, buy: 0 }));
      const invested = rows.reduce((a, r) => a + r.value, 0);
      if (dep.mode === 'mix') rows.forEach((r) => { r.buy = invested ? (dep.amt * r.value) / invested : 0; });
      else if (S.by[dep.t]) {
        let r = rows.find((x) => x.s === dep.t);
        if (!r) { r = { s: dep.t, price: S.by[dep.t].price, value: 0, buy: 0, fresh: true }; rows.push(r); }
        r.buy = dep.amt;
      }
      const total = v.total + (dep.mode === 'one' && !S.by[dep.t] ? 0 : dep.amt);
      sayEl.replaceChildren(dep.mode === 'one' && !S.by[dep.t] ? 'Type a ticker to see the new mix.' : el('span', null, `Investing ${fmt.money(dep.amt, 0)} takes ${isSample ? 'the sample' : 'you'} to `, el('em', { text: fmt.money(total, 0) }), '.'));
      out.replaceChildren(el('div', { class: 'dep-row h' }, ['Holding', 'Buy', 'Shares', 'Weight now', 'After'].map((x) => el('span', { text: x }))),
        ...rows.map((r) => el('div', { class: 'dep-row' + (r.buy ? ' on' : '') }, tk(r.s), el('span', { text: r.buy ? fmt.money(r.buy, 0) : '–' }),
          el('span', { text: r.buy ? fmt.num(r.buy / r.price, 3) : '–' }), el('span', { text: r.fresh ? 'new' : fmt.pct((r.value / v.total) * 100, 1) }),
          el('span', { class: r.buy ? 'pos' : '', text: fmt.pct(((r.value + r.buy) / total) * 100, 1) }))));
    };
    [amt, mode, tick].forEach((x) => x.addEventListener('input', draw));
    draw();
    return { say: sayEl, body: el('div', null, el('div', { class: 'dep-ctl' }, el('span', { text: '$' }), amt, mode, tick), out,
      el('p', { class: 'pnl-note', text: 'Fractional shares at the last price; check your broker’s minimums and fees. The portfolio page has the full calculator.' })) };
  }

  Object.assign(DK, { SIGNALS, COLS, signalRows, openSignal, parseScreen, insights });
  return {
    MKT: { t: 'Market monitor', w: 4, h: 3, about: 'Indices, rates, the dollar, commodities, crypto and futures', make: pMarket },
    NEWS: { t: 'Headlines', w: 5, h: 3, link: true, about: 'Why the movers moved, and the market wrap', make: pNews },
    FG: { t: 'Fear & Greed', w: 3, h: 3, about: 'CNN’s index and its seven parts', make: pFear },
    HEAT: { t: 'S&P 500 heat', w: 5, h: 3, link: true, about: 'Every member sized by value, colored by the day', make: pHeat },
    MOVE: { t: 'Movers', w: 4, h: 3, link: true, about: 'Biggest gainers and losers, with the headline behind each', make: pMovers },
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
    DEP: { t: 'Deposit planner', w: 4, h: 3, about: 'How much of each holding a new deposit buys, and the new mix', make: pDeposit },
  };
};
