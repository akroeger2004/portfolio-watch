/* The Desk's expanded panels: press ⤢ on any panel and it becomes its own detailed view, with a full-size
   chart, a complete sortable table or a full calculator. Each entry takes the panel's period (if it has one)
   and returns {say, body, after?} like a normal panel. Helpers come from desk-panels.js (DK.H). */
window.DESK_FULL = function (DK) {
  'use strict';
  const { el, svg, fmt, isNum, S, M, fg, cal, ch, idx, news, v, lt, isSample, hist, today, g, pos, short, members, expo, link } = DK;
  const H = DK.H;
  const { tk, chg, empty, secName, headline, newsLink, sparkOf, rangeBar, dial, tipOn, perWord, miniLine, curveAt, inSec } = H;
  const IV = '#EDE6D6', DIM = 'rgba(237,230,214,.42)', POS = '#6fcf9f', NEG = '#ee8a76';
  const ago = DK.ago;
  const T = (cols, rows, opt = {}) => PW.table(cols.filter(Boolean), rows, { maxHeight: '460px', ...opt });
  const C = (key, label, f, o = {}) => ({ key, label, fmt: f, ...o });
  const pctC = (key, label, d = 1) => C(key, label, (r) => (isNum(r[key]) ? el('span', { class: pos(r[key]), text: fmt.signedPct(r[key], d) }) : '–'), { num: true });
  const tkC = (key = 't') => C(key, 'Ticker', (r) => tk(r[key]));
  const chartBox = (opt, h = 260) => { const host = el('div', { class: 'fx-chart' }); PW.lineChart(host, { height: h, legend: opt.series.length > 1, ...opt }); return host; };
  const grid = (...kids) => el('div', { class: 'fx-grid' }, ...kids);
  const block = (title, ...kids) => el('section', { class: 'fx-b' }, el('div', { class: 'fx-h', text: title }), ...kids);
  const stats = (pairs) => el('div', { class: 'fx-stats' }, pairs.filter(Boolean).map(([l, val, cls]) => el('div', null, el('span', { text: l }), el('b', { class: cls || '', text: val }))));
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const needV = (what) => ({ say: `Load a portfolio to see ${what}.`, body: el('a', { class: 'ch-cta', href: 'portfolio.html', text: 'LOAD A PORTFOLIO' }) });
  const scatter = (pts, o) => {  // a large scatter: pts [{x, y, r, cls, tip, click}]
    const Wc = 900, Hc = o.h || 360, xl = o.xLim, yl = o.yLim;
    const X = (x) => 40 + ((Math.max(xl[0], Math.min(xl[1], x)) - xl[0]) / (xl[1] - xl[0])) * (Wc - 60), Y = (y) => 14 + (1 - (Math.max(yl[0], Math.min(yl[1], y)) - yl[0]) / (yl[1] - yl[0])) * (Hc - 40);
    const s = svg('svg', { viewBox: `0 0 ${Wc} ${Hc}`, class: 'fx-scat', role: 'img', 'aria-label': o.label },
      (o.xTicks || []).map((t) => [svg('line', { x1: X(t), x2: X(t), y1: 14, y2: Hc - 26, class: t === 0 || t === o.xRef ? 'rot-ax' : 'cv-grid' }), svg('text', { x: X(t), y: Hc - 10, 'text-anchor': 'middle', class: 'mc-l', text: o.xFmt(t) })]),
      (o.yTicks || []).map((t) => [svg('line', { x1: 40, x2: Wc - 20, y1: Y(t), y2: Y(t), class: t === 0 ? 'rot-ax' : 'cv-grid' }), svg('text', { x: 34, y: Y(t) + 3, 'text-anchor': 'end', class: 'mc-l', text: o.yFmt(t) })]),
      (o.corners || []).map(([txt, cx, cy, a]) => svg('text', { x: cx === 'r' ? Wc - 24 : 46, y: cy === 't' ? 26 : Hc - 32, 'text-anchor': a, class: 'rot-q', text: txt })));
    pts.forEach((p) => {
      const c = svg('circle', { cx: X(p.x).toFixed(1), cy: Y(p.y).toFixed(1), r: p.r || 4, class: 'sc-dot ' + (p.cls || '') });
      if (p.tip) tipOn(c, p.tip);
      if (p.click) c.addEventListener('click', () => { PW.untip(); p.click(); });
      s.append(c);
      if (p.label) s.append(svg('text', { x: (X(p.x) + (p.r || 4) + 3).toFixed(1), y: (Y(p.y) + 3).toFixed(1), class: 'fx-sl', text: p.label }));
    });
    return s;
  };

  // ---------- market monitor ----------
  function fMarket(per = 'chg') {
    let sel = '^GSPC';
    const chartHost = el('div', { class: 'fx-b' });
    const drawChart = () => {
      const x = g[sel], vals = x.spark || [], dates = M.spy.dates.slice(-vals.length);
      chartHost.replaceChildren(el('div', { class: 'fx-h', text: `${x.name.toUpperCase()} · SIX MONTHS` }), chartBox({ x: dates, series: [{ name: x.name, values: vals, color: IV }], area: true, yFmt: (y) => fmt.num(y, y > 100 ? 0 : 2), tipFmt: (y) => fmt.num(y, 2) }, 250));
    };
    drawChart();
    const rows = M.gauges.map((x) => ({ ...x }));
    return {
      say: el('span', null, 'Every market the Desk follows over five periods; ', el('em', { text: 'click a name to chart it' }), '.'),
      body: el('div', null, chartHost, block('ALL MARKETS', T([C('name', 'Name', (r) => el('button', { type: 'button', class: 'fx-link', onclick: () => { sel = r.s; drawChart(); }, text: r.name })),
        C('price', 'Last', (r) => (r.s === '^TNX' ? fmt.num(r.price, 2) + '%' : fmt.price(r.price)), { num: true }), pctC('chg', '1D', 2), pctC('pw', '1W'), pctC('pm', '1M'), pctC('pytd', 'YTD'), pctC('py', '1Y'),
        C('rng', '6-month range', (r) => rangeBar(r.spark, r.price, 'Six-month range'), { nosort: true, cls: 'fx-rng' }), C('sp', 'Six months', (r) => PW.spark(r.spark || [], 120, 24), { nosort: true })], rows, { maxHeight: 'none' }))),
    };
  }

  // ---------- headlines ----------
  function fNews() {
    const by = (news && news.by) || {};
    const rows = Object.keys(by).map((t) => S.by[t]).filter((r) => r && inSec(r)).sort((a, b) => Math.abs(b.chg || 0) - Math.abs(a.chg || 0));
    let filt = 'all';
    const list = el('div', { class: 'fx-news' });
    const draw = () => {
      const R = rows.filter((r) => filt === 'all' || (filt === 'up' ? r.chg > 0 : filt === 'down' ? r.chg < 0 : expo.has(r.t)));
      list.replaceChildren(...(R.length ? R.slice(0, 40).map((r) => el('div', { class: 'fx-nw' }, el('div', { class: 'nw-h' }, tk(r.t), el('span', { class: 'n', text: short(r.n) }), chg(r.chg, 1)),
        by[r.t].slice(0, 3).map((x) => el('div', { class: 'fx-hl' }, newsLink(x), el('span', { class: 'src', text: `${x.src} · ${ago(x.ts)}` }))))) : [empty('No headlines for this filter.')]));
    };
    draw();
    const wrap = (news && news.market) || [];
    return {
      say: `${rows.length} companies with headlines tonight, biggest moves first.`,
      body: grid(el('div', null, PW.seg([['all', 'All'], ['up', 'Gainers'], ['down', 'Losers'], ['mine', v ? (isSample ? 'Sample holdings' : 'My holdings') : 'Biggest weights']], filt, (k) => { filt = k; draw(); }), list),
        block('MARKET WRAP', wrap.length ? wrap.map((x) => el('div', { class: 'fx-hl' }, newsLink(x), el('span', { class: 'src', text: `${x.src} · ${ago(x.ts)}` }))) : empty('No market wrap tonight.'))),
    };
  }

  // ---------- fear & greed ----------
  function fFear() {
    if (!fg) return { say: 'Fear & Greed is unavailable.', body: el('div') };
    const h2 = fg.history || [], ix = new Map(M.spy.dates.map((d, i) => [d, i])), c = M.spy.c, prev = fg.previous || {};
    const buckets = [[0, 25, 'Extreme fear'], [25, 45, 'Fear'], [45, 55, 'Neutral'], [55, 75, 'Greed'], [75, 101, 'Extreme greed']].map(([a, b, name]) => {
      const days = h2.filter(([, s]) => s >= a && s < b), fw = days.filter(([d]) => ix.has(d) && ix.get(d) + 21 < c.length).map(([d]) => (c[ix.get(d) + 21] / c[ix.get(d)] - 1) * 100);
      return { name, n: days.length, avg: fw.length ? fw.reduce((x, y) => x + y, 0) / fw.length : null, up: fw.length ? (fw.filter((x) => x > 0).length / fw.length) * 100 : null, now: fg.score >= a && fg.score < b };
    });
    return {
      say: el('span', null, 'The index reads ', el('em', { text: `${Math.round(fg.score)}, ${fg.rating}` }), '. Its seven parts, two years of history, and what followed each mood.'),
      body: el('div', null,
        grid(el('div', { class: 'fx-fg' }, dial(fg.score, 220), el('b', { text: String(Math.round(fg.score)) }), el('span', { text: fg.rating.toUpperCase() }),
          stats([['Yesterday', fmt.num(prev.close, 0)], ['A week ago', fmt.num(prev['1_week'], 0)], ['A month ago', fmt.num(prev['1_month'], 0)], ['A year ago', fmt.num(prev['1_year'], 0)]])),
        block('TWO YEARS · 0 = EXTREME FEAR, 100 = EXTREME GREED', chartBox({ x: h2.map((x) => x[0]), series: [{ name: 'Fear & Greed', values: h2.map((x) => x[1]), color: IV }], yMin: 0, yMax: 100, yFmt: (y) => fmt.num(y, 0), tipFmt: (y) => fmt.num(y, 0) }, 250))),
        block('THE SEVEN PARTS', el('div', { class: 'fx-parts' }, fg.parts.map((p) => el('div', { class: 'fx-part' },
          el('div', { class: 'fx-part-h' }, dial(p.score, 70), el('div', null, el('b', { text: `${Math.round(p.score)} · ${p.rating || ''}` }), el('span', { text: p.name }), el('em', { text: p.about || '' }))),
          miniLine((p.data || []).slice(-252).map((x) => x[1]), { h: 48 }))))),
        block('WHAT THE S&P 500 DID A MONTH LATER, BY MOOD', T([C('name', 'Reading', (r) => (r.now ? el('b', { text: r.name + ' · today' }) : r.name), { nosort: true }), C('n', 'Days', (r) => fmt.int(r.n), { num: true }),
          C('avg', 'Average month after', (r) => (isNum(r.avg) ? el('span', { class: pos(r.avg), text: fmt.signedPct(r.avg, 1) }) : '–'), { num: true }), C('up', 'Higher a month later', (r) => (isNum(r.up) ? fmt.pct(r.up, 0) : '–'), { num: true })], buckets, { maxHeight: 'none' }),
          el('p', { class: 'pnl-note', text: 'Two years of daily readings, matched to the S&P 500 21 trading days later. History, not a forecast.' }))),
    };
  }

  // ---------- heat map ----------
  function fHeat() {
    const base = H.pHeat(), secs = new Map();
    members.filter(inSec).forEach((r) => { const k = r.sec || 'Other'; if (!secs.has(k)) secs.set(k, []); secs.get(k).push(r); });
    const rows = [...secs.entries()].map(([k, l]) => {
      const cp = l.reduce((a, r) => a + (r.mcap || 0), 0), s = l.slice().sort((a, b) => b.chg - a.chg);
      return { k, n: l.length, up: l.filter((r) => r.chg > 0).length, down: l.filter((r) => r.chg < 0).length, avg: l.reduce((a, r) => a + (r.mcap || 0) * (r.chg || 0), 0) / (cp || 1), best: s[0], worst: s[s.length - 1], cap: cp };
    }).sort((a, b) => b.cap - a.cap);
    return {
      say: base.say, after: base.after,
      body: el('div', null, el('div', { class: 'fx-heat' }, base.body), block('BY SECTOR', T([C('k', 'Sector', (r) => r.k), C('n', 'Companies', (r) => String(r.n), { num: true }),
        C('up', 'Up / down', (r) => `${r.up} / ${r.down}`, { num: true, sort: (r) => r.up / (r.n || 1) }), C('avg', 'Weighted move', (r) => el('span', { class: pos(r.avg), text: fmt.signedPct(r.avg, 2) }), { num: true }),
        C('best', 'Best', (r) => el('span', null, tk(r.best.t), ' ', chg(r.best.chg, 1)), { sort: (r) => r.best.chg }), C('worst', 'Worst', (r) => el('span', null, tk(r.worst.t), ' ', chg(r.worst.chg, 1)), { sort: (r) => r.worst.chg }),
        C('cap', 'Market value', (r) => fmt.big(r.cap, true), { num: true })], rows, { maxHeight: 'none' }))),
    };
  }

  // ---------- movers ----------
  function fMovers(per = 'chg') {
    const list = members.filter((r) => inSec(r) && isNum(r[per])).sort((a, b) => b[per] - a[per]);
    const cols = [tkC(), C('n', 'Company', (r) => short(r.n)), C('sec', 'Sector', (r) => secName(r.sec || '')), pctC(per, cap1(perWord[per])), per !== 'chg' ? pctC('chg', 'Today') : null,
      C('relvol', 'Volume vs normal', (r) => (isNum(r.relvol) ? fmt.num(r.relvol, 1) + '×' : '–'), { num: true }), C('mcap', 'Value', (r) => fmt.big(r.mcap, true), { num: true }),
      C('sp', 'Trend', (r) => sparkOf(r.t, per === 'pytd' ? 250 : per === 'pm' ? 23 : 21, 96, 22), { nosort: true }), C('why', 'Why', (r) => { const h = headline(r.t); return h ? newsLink(h) : ''; }, { nosort: true, cls: 'fx-why' })];
    return {
      say: el('span', null, `S&P 500 members ranked by their move ${perWord[per]}; switch the period above.`),
      body: el('div', null, block('LEADERS · TOP 25', T(cols, list.slice(0, 25), { maxHeight: 'none' })), block('LAGGARDS · BOTTOM 25', T(cols, list.slice(-25).reverse(), { maxHeight: 'none' }))),
    };
  }

  // ---------- sectors ----------
  function fSectors() {
    const small = H.pSectors();
    const quad = (p) => (p ? (p.x >= 0 ? (p.y >= 0 ? 'Leading' : 'Weakening') : (p.y >= 0 ? 'Improving' : 'Lagging')) : '–');
    const rows = (M.sectors || []).filter((x) => isNum(x.chg)).map((x) => ({ ...x, q: quad(x.rotation && x.rotation[x.rotation.length - 1]) }));
    return {
      say: small.say,
      body: el('div', null, el('div', { class: 'fx-rot' }, small.body), block('EVERY PERIOD', T([C('name', 'Sector', (r) => el('button', { type: 'button', class: 'fx-link', onclick: () => DK.setLink(link.sec === r.name ? null : r.name), text: r.name })),
        C('etf', 'Fund', (r) => tk(r.etf)), pctC('chg', '1D', 2), pctC('pw', '1W'), pctC('pm', '1M'), pctC('pq', '3M'), pctC('ph', '6M'), pctC('pytd', 'YTD'), pctC('py', '1Y'), C('q', 'Cycle', (r) => r.q)], rows, { sort: 'chg', maxHeight: 'none' }))),
    };
  }

  // ---------- calendar ----------
  function fCal() {
    if (!cal) return { say: 'The calendar is unavailable.', body: el('div') };
    const end = PW.addDays(today, 70), evs = [];
    cal.econ.filter((e) => e.date >= today && e.date <= end && cal.types[e.type]).forEach((e) => evs.push({ d: e.date, k: 'econ', t: cal.types[e.type].short, what: cal.types[e.type].name }));
    cal.earnings.filter(([s, d]) => d >= today && d <= end && S.by[s] && ((S.by[s].mcap || 0) >= 1e11 || expo.has(s))).forEach(([s, d, w]) => evs.push({ d, k: 'earn', t: s, what: `${short(S.by[s].n)} earnings${w === 'amc' ? ', after the close' : w === 'bmo' ? ', before the open' : ''}`, mine: expo.has(s) && !!v }));
    if (v) { const held = new Map(v.rows.map((r) => [r.s, r])); (cal.dividends || []).filter(([s, ex]) => held.has(s) && ex >= today).forEach(([s, ex, amt]) => evs.push({ d: ex, k: 'div', t: s, what: `${s} goes ex-dividend, ${fmt.money(amt, 3)} a share (about ${fmt.money(amt * held.get(s).sh, 2)})`, mine: true })); }
    evs.sort((a, b) => a.d.localeCompare(b.d));
    let filt = 'all';
    const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7, start = PW.addDays(today, -dow);
    const gridEl = el('div', { class: 'fx-cal' }), tbl = el('div');
    const draw = () => {
      const E = evs.filter((e) => filt === 'all' || e.k === filt);
      gridEl.replaceChildren(...['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((x) => el('span', { class: 'fx-cw', text: x })), ...Array.from({ length: 70 }, (_, k) => {
        const d = PW.addDays(start, k), list = E.filter((e) => e.d === d);
        return el('div', { class: 'fx-cd' + (k % 7 >= 5 ? ' we' : '') + (d === today ? ' now' : '') + (d < today ? ' past' : '') },
          el('b', { text: d.slice(8) === '01' || k === 0 ? `${H.MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8)}` : String(+d.slice(8)) }),
          list.slice(0, 4).map((e) => el('span', { class: 'fx-ev fx-' + e.k + (e.mine ? ' mine' : ''), title: e.what, text: e.t })), list.length > 4 ? el('em', { text: `+${list.length - 4} more` }) : null);
      }));
      tbl.replaceChildren(T([C('d', 'Date', (r) => `${fmt.weekday(r.d)} ${fmt.date(r.d)}`), C('k', 'Type', (r) => ({ econ: 'Economy', earn: 'Earnings', div: 'Dividend' }[r.k])), C('what', 'What', (r) => (r.k === 'econ' ? r.what : el('span', null, tk(r.t), ' ', r.what))),
        C('mine', '', (r) => (r.mine ? el('span', { class: 'fx-tag', text: isSample ? 'SAMPLE' : 'YOURS' }) : ''), { nosort: true }), C('in', 'In', (r) => `${PW.daysBetween(today, r.d)}d`, { num: true, sort: (r) => r.d })], E, { maxHeight: '420px' }));
    };
    draw();
    return {
      say: el('span', null, `${evs.length} events in the next ten weeks: economic releases, earnings from the largest companies${v ? ' and yours' : ''}${v ? ', and your dividends' : ''}.`),
      body: el('div', null, PW.seg([['all', 'All'], ['econ', 'Economy'], ['earn', 'Earnings'], ['div', 'Dividends']], filt, (k) => { filt = k; draw(); }), gridEl, block('THE LIST', tbl)),
    };
  }

  // ---------- watchlist ----------
  function fWatch() {
    const list = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    if (!list.length) return { say: 'Star any stock to follow it here.', body: el('p', { class: 'pnl-note', text: 'Type a ticker in the command line and press ☆ in the view that opens.' }) };
    return {
      say: `${list.length} stocks you follow, with a year of prices each.`,
      body: el('div', null, el('div', { class: 'fx-wcards' }, list.map((r) => el('div', { class: 'w-card' }, el('div', { class: 'mc-top' }, tk(r.t), el('b', { class: pos(r.chg), text: fmt.signedPct(r.chg, 1) })),
        el('div', { class: 'wc-px', text: `${fmt.price(r.price)} · ${short(r.n)}` }), sparkOf(r.t, 252, 260, 60),
        el('div', { class: 'wc-meta' }, el('span', { text: '1Y ' + fmt.signedPct(r.py, 0) }), el('span', { text: isNum(r.h52) ? fmt.signedPct(r.h52, 0) + ' from high' : '' }), el('span', { text: r.earn ? 'earns ' + fmt.date(r.earn) : '' }))))),
        block('THE NUMBERS', T([tkC(), C('price', 'Price', (r) => fmt.price(r.price), { num: true }), pctC('chg', '1D', 2), pctC('pw', '1W'), pctC('pm', '1M'), pctC('pytd', 'YTD'), pctC('py', '1Y'), pctC('h52', 'From high'),
          C('rsi', 'RSI', (r) => fmt.num(r.rsi, 0), { num: true }), C('pe', 'P/E', (r) => (r.pe > 0 ? fmt.num(r.pe, 1) : '–'), { num: true }), C('earn', 'Next earnings', (r) => (r.earn ? fmt.date(r.earn) : '–'))], list, { maxHeight: 'none' }))),
    };
  }

  // ---------- earnings ----------
  function fEarn() {
    if (!cal) return { say: 'The earnings calendar is unavailable.', body: el('div') };
    const small = H.pEarn();
    const res = cal.results.filter(([s, d]) => d >= PW.addDays(today, -30) && S.by[s] && (S.by[s].mcap || 0) >= 2e9 && inSec(S.by[s])).map(([s, d, w, eps, est, sur, mv]) => ({ s, d, w, eps, est, sur, mv, mcap: S.by[s].mcap, n: S.by[s].n }));
    const next = cal.earnings.filter(([s, d]) => d >= today && d <= PW.addDays(today, 14) && S.by[s] && (S.by[s].mcap || 0) >= 2e9 && inSec(S.by[s])).map(([s, d, w]) => ({ s, d, w, mcap: S.by[s].mcap, n: S.by[s].n, mine: expo.get(s) }));
    return {
      say: small.say,
      body: el('div', null, grid(el('div', { class: 'fx-scat-wrap' }, small.body), block('NEXT TWO WEEKS', T([C('s', 'Ticker', (r) => tk(r.s)), C('n', 'Company', (r) => short(r.n)), C('d', 'Date', (r) => `${fmt.weekday(r.d)} ${fmt.date(r.d)}`),
        C('w', 'When', (r) => (r.w === 'amc' ? 'after close' : r.w === 'bmo' ? 'before open' : '–')), C('mcap', 'Value', (r) => fmt.big(r.mcap, true), { num: true }), v ? C('mine', isSample ? 'Sample' : 'You hold', (r) => (r.mine ? fmt.money(r.mine, 0) : ''), { num: true }) : null], next, { sort: 'mcap', maxHeight: '360px' }))),
        block('REPORTED IN THE LAST 30 DAYS', T([C('s', 'Ticker', (r) => tk(r.s)), C('n', 'Company', (r) => short(r.n)), C('d', 'Reported', (r) => fmt.date(r.d)), C('eps', 'EPS', (r) => (isNum(r.eps) ? fmt.num(r.eps, 2) : '–'), { num: true }),
          C('est', 'Estimate', (r) => (isNum(r.est) ? fmt.num(r.est, 2) : '–'), { num: true }), pctC('sur', 'Surprise'), pctC('mv', 'Next day'), C('mcap', 'Value', (r) => fmt.big(r.mcap, true), { num: true })], res, { sort: 'mcap', maxHeight: '420px' }))),
    };
  }

  // ---------- unusual volume ----------
  function fUvol() {
    const list = S.rows.filter((r) => r.relvol >= 2 && r.mcap >= 1e9 && inSec(r) && isNum(r.chg)).sort((a, b) => b.relvol - a.relvol);
    const pts = list.slice(0, 200).map((r) => ({ x: Math.log2(Math.min(64, r.relvol)), y: r.chg, r: 2.5 + Math.min(6, Math.sqrt(r.mcap / 2e10) * 2), cls: r.chg >= 0 ? 'up' : 'down', label: r.relvol >= 8 ? r.t : null,
      tip: () => [el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow('Volume', fmt.num(r.relvol, 1) + '× normal'), PW.tipRow('Today', fmt.signedPct(r.chg))], click: () => DK.openSecurity(r.t) }));
    return {
      say: el('span', null, el('em', { text: `${list.length} stocks over $1B` }), ' traded at twice their normal volume or more. Across: how heavy; up and down: how far they moved.'),
      body: el('div', null, block('VOLUME AGAINST THE MOVE', scatter(pts, { label: 'Unusual volume against the day’s move', xLim: [1, 6], yLim: [-20, 20], xTicks: [1, 2, 3, 4, 5, 6], xFmt: (t) => 2 ** t + '×', yTicks: [-20, -10, 0, 10, 20], yFmt: (t) => t + '%', h: 340 })),
        block('THE LIST', T([tkC(), C('n', 'Company', (r) => short(r.n)), C('sec', 'Sector', (r) => secName(r.sec || '')), C('relvol', 'Vs normal', (r) => fmt.num(r.relvol, 1) + '×', { num: true }),
          C('vol', 'Volume', (r) => fmt.big(r.vol), { num: true }), C('avgvol', 'Normal', (r) => fmt.big(r.avgvol), { num: true }), pctC('chg', 'Today', 2), C('mcap', 'Value', (r) => fmt.big(r.mcap, true), { num: true }),
          C('why', 'Why', (r) => { const h = headline(r.t); return h ? newsLink(h) : ''; }, { nosort: true, cls: 'fx-why' })], list, { maxHeight: '460px' }))),
    };
  }

  // ---------- breadth ----------
  function fBreadth() {
    const b = M.breadth && M.breadth.sp500, D = M.breadth && M.breadth.dates;
    if (!b) return { say: 'Breadth data is unavailable.', body: el('div') };
    let run = 0;
    const ad = b.adv.map((a, i) => (isNum(a) && isNum(b.dec[i]) ? (run += a - b.dec[i]) : null));
    const last = (k) => b[k][b[k].length - 1];
    return {
      say: el('span', null, el('em', { text: `${Math.round(last('above50'))}%` }), ' of S&P 500 stocks are above their 50-day average and ', el('em', { text: `${Math.round(last('above200'))}%` }), ' above their 200-day.'),
      body: el('div', null, stats([['Above 50-day', fmt.pct(last('above50'), 0)], ['Above 200-day', fmt.pct(last('above200'), 0)], ['Rose / fell today', `${last('adv')} / ${last('dec')}`], ['New highs / lows', `${last('highs')} / ${last('lows')}`]]),
        grid(block('SHARE ABOVE THEIR AVERAGES · PAST YEAR', chartBox({ x: D, series: [{ name: 'Above 50-day', values: b.above50, color: IV }, { name: 'Above 200-day', values: b.above200, color: DIM }], yMin: 0, yMax: 100, yFmt: (y) => fmt.num(y, 0) + '%', tipFmt: (y) => fmt.num(y, 0) + '%' }, 240)),
          block('ADVANCE / DECLINE LINE · RUNNING TOTAL', chartBox({ x: D, series: [{ name: 'Rose minus fell, added up', values: ad, color: IV }], yFmt: (y) => fmt.int(y), tipFmt: (y) => fmt.int(y) }, 240))),
        block('NEW 52-WEEK HIGHS AND LOWS · PAST YEAR', chartBox({ x: D, series: [{ name: 'New highs', values: b.highs, color: POS }, { name: 'New lows', values: b.lows, color: NEG }], yFmt: (y) => fmt.int(y), tipFmt: (y) => fmt.int(y) }, 220))),
    };
  }

  // ---------- rates ----------
  function fRates() {
    const F = M.fred || {}, small = H.pRates();
    const ser = (id) => F[id] || [];
    const D = ser('DGS10').slice(-504).map((x) => x[0]), at = (id) => { const m = new Map(ser(id)); return D.map((d) => (m.has(d) ? m.get(d) : null)); };
    const lastAt = (id, date) => { let x = null; for (const [d, y] of ser(id)) { if (d > date) break; x = y; } return x; };
    const LAB = { DGS1MO: '1 month', DGS3MO: '3 months', DGS6MO: '6 months', DGS1: '1 year', DGS2: '2 years', DGS5: '5 years', DGS10: '10 years', DGS30: '30 years', DFF: 'Fed funds', BAMLH0A0HYM2: 'Junk-bond spread' };
    const rows = Object.keys(LAB).filter((id) => ser(id).length).map((id) => {
      const now = lastAt(id, today), m1 = lastAt(id, PW.addDays(today, -30)), m3 = lastAt(id, PW.addDays(today, -91)), y1 = lastAt(id, PW.addDays(today, -365));
      return { id, name: LAB[id], now, m1, m3, y1, d1: isNum(now) && isNum(m1) ? (now - m1) * 100 : null, dy: isNum(now) && isNum(y1) ? (now - y1) * 100 : null };
    });
    const bp = (x) => (isNum(x) ? `${x > 0 ? '+' : ''}${Math.round(x)} bp` : '–');
    return {
      say: small.say,
      body: el('div', null, grid(el('div', { class: 'fx-curve' }, small.body),
        block('TREASURY YIELDS · TWO YEARS', chartBox({ x: D, series: [{ name: '3-month', values: at('DGS3MO'), color: DIM }, { name: '2-year', values: at('DGS2'), color: '#B4AEA2' }, { name: '10-year', values: at('DGS10'), color: IV }, { name: '30-year', values: at('DGS30'), color: '#8A857A', dash: '4 4' }], yFmt: (y) => fmt.num(y, 1) + '%', tipFmt: (y) => fmt.num(y, 2) + '%' }, 260))),
        grid(block('10-YEAR MINUS 2-YEAR · BELOW ZERO IS INVERTED', chartBox({ x: D, series: [{ name: 'Spread', values: at('T10Y2Y'), color: IV }], zero: true, yFmt: (y) => fmt.num(y, 2), tipFmt: (y) => fmt.num(y, 2) + ' pts' }, 200)),
          block('JUNK-BOND SPREAD · EXTRA YIELD OVER TREASURIES', chartBox({ x: D, series: [{ name: 'Spread', values: at('BAMLH0A0HYM2'), color: IV }], yFmt: (y) => fmt.num(y, 1), tipFmt: (y) => fmt.num(y, 2) + ' pts' }, 200))),
        block('EVERY MATURITY', T([C('name', 'Rate', (r) => r.name, { nosort: true }), C('now', 'Now', (r) => fmt.num(r.now, 2) + '%', { num: true }), C('m1', 'A month ago', (r) => fmt.num(r.m1, 2) + '%', { num: true }), C('m3', '3 months ago', (r) => fmt.num(r.m3, 2) + '%', { num: true }),
          C('y1', 'A year ago', (r) => fmt.num(r.y1, 2) + '%', { num: true }), C('d1', 'Month change', (r) => el('span', { class: r.d1 > 0 ? 'neg' : r.d1 < 0 ? 'pos' : 'zer', text: bp(r.d1) }), { num: true }), C('dy', 'Year change', (r) => el('span', { class: r.dy > 0 ? 'neg' : r.dy < 0 ? 'pos' : 'zer', text: bp(r.dy) }), { num: true })], rows, { maxHeight: 'none' }))),
    };
  }

  // ---------- economy ----------
  function fEcon() {
    const list = (M.economy || []).filter((e) => e.points && e.points.length);
    if (!list.length) return { say: 'Economic data is unavailable.', body: el('div') };
    return {
      say: `${list.length} economic series, each with its full history on file.`,
      body: el('div', { class: 'fx-eco' }, list.map((e) => {
        const p = e.points, z = p[p.length - 1], a = p.length > 1 ? p[p.length - 2] : null, y = p.length > 12 ? p[p.length - 13] : null;
        return el('section', { class: 'fx-b' }, el('div', { class: 'fx-h', text: e.name.toUpperCase() }),
          el('div', { class: 'fx-ecov' }, el('b', { text: H.ECO_FMT(e, z[1]) }), el('span', { text: fmt.date(z[0], { month: 'short', year: 'numeric' }) }),
            a ? el('em', { text: `before: ${H.ECO_FMT(e, a[1])}` }) : null, y ? el('em', { text: `a year ago: ${H.ECO_FMT(e, y[1])}` }) : null),
          el('p', { class: 'pnl-note', text: e.about || '' }),
          chartBox({ x: p.map((q) => q[0]), series: [{ name: e.name, values: p.map((q) => q[1]), color: IV }], yFmt: (q) => H.ECO_FMT(e, q), tipFmt: (q) => H.ECO_FMT(e, q) }, 170));
      })),
    };
  }

  // ---------- insider trades ----------
  function fInsiders() {
    const body = el('div', null, empty('Loading insider trades…')), sayEl = el('span', null, 'Insider buys and sales, past 30 days.');
    let filt = 'all';
    H.loadIns().then((d) => {
      const rows = ((d && d.rows) || []).filter(([s, dd, , , kind]) => dd >= PW.addDays(today, -30) && (kind === 'Buy' || kind === 'Sale') && inSec(S.by[s]))
        .map(([s, dd, who, rel, kind, sh, val, px]) => ({ s, dd, who, rel, kind, sh, val, px }));
      const sum = (k) => rows.filter((r) => r.kind === k).reduce((a, r) => a + (r.val || 0), 0);
      sayEl.replaceChildren(`Past 30 days: insiders bought `, el('em', { text: H.money(sum('Buy')) }), ` and sold `, el('em', { text: H.money(sum('Sale')) }), '.');
      const tbl = el('div');
      const draw = () => tbl.replaceChildren(T([C('s', 'Ticker', (r) => tk(r.s)), C('dd', 'Date', (r) => fmt.date(r.dd)), C('who', 'Insider', (r) => r.who), C('rel', 'Role', (r) => r.rel),
        C('kind', 'Type', (r) => el('span', { class: r.kind === 'Buy' ? 'pos' : 'neg', text: r.kind.toUpperCase() })), C('sh', 'Shares', (r) => fmt.int(r.sh), { num: true }), C('px', 'Price', (r) => (isNum(r.px) ? fmt.price(r.px) : '–'), { num: true }),
        C('val', 'Value', (r) => H.money(r.val), { num: true })], rows.filter((r) => filt === 'all' || r.kind === filt), { sort: 'val', maxHeight: '560px' }));
      draw();
      body.replaceChildren(stats([['Buys', String(rows.filter((r) => r.kind === 'Buy').length)], ['Sales', String(rows.filter((r) => r.kind === 'Sale').length)], ['Bought', H.money(sum('Buy')), 'pos'], ['Sold', H.money(sum('Sale')), 'neg']]),
        PW.seg([['all', 'All'], ['Buy', 'Buys'], ['Sale', 'Sales']], filt, (k) => { filt = k; draw(); }), tbl);
    });
    return { say: sayEl, body };
  }

  // ---------- analyst changes ----------
  function fAnalysts() {
    const list = ((ch && ch.analysts) || []).filter((e) => inSec(S.by[e.s]));
    if (!list.length) return H.pAnalysts();
    const recW = (x) => (!isNum(x) ? '–' : x <= 1.5 ? 'Strong buy' : x <= 2.5 ? 'Buy' : x <= 3.5 ? 'Hold' : x <= 4.5 ? 'Sell' : 'Strong sell');
    const rows = list.map((e) => ({ ...e, tg: isNum(e.tgt0) && isNum(e.tgt1) && e.tgt0 ? (e.tgt1 / e.tgt0 - 1) * 100 : null }));
    return {
      say: `${rows.length} analyst rating and price-target changes on file.`,
      body: T([C('s', 'Ticker', (r) => tk(r.s)), C('d', 'Date', (r) => fmt.date(r.d)), C('rec0', 'Rating before', (r) => `${recW(r.rec0)} (${fmt.num(r.rec0, 2)})`, { num: true }), C('rec1', 'Rating now', (r) => `${recW(r.rec1)} (${fmt.num(r.rec1, 2)})`, { num: true }),
        C('tgt0', 'Target before', (r) => (isNum(r.tgt0) ? fmt.price(r.tgt0) : '–'), { num: true }), C('tgt1', 'Target now', (r) => (isNum(r.tgt1) ? fmt.price(r.tgt1) : '–'), { num: true }), pctC('tg', 'Target change')], rows, { sort: 'd', maxHeight: 'none' }),
    };
  }

  // ---------- highs and lows ----------
  function fHilo() {
    const list = S.rows.filter((r) => r.type === 'stock' && r.mcap >= 2e9 && inSec(r));
    const highs = list.filter((r) => r.nh === 1), lows = list.filter((r) => r.nl === 1), secs = new Map();
    highs.forEach((r) => { const k = r.sec || 'Other'; secs.set(k, { h: ((secs.get(k) || {}).h || 0) + 1, l: (secs.get(k) || {}).l || 0 }); });
    lows.forEach((r) => { const k = r.sec || 'Other'; secs.set(k, { h: (secs.get(k) || {}).h || 0, l: ((secs.get(k) || {}).l || 0) + 1 }); });
    const max = Math.max(1, ...[...secs.values()].map((x) => Math.max(x.h, x.l)));
    const cols = [tkC(), C('n', 'Company', (r) => short(r.n)), C('sec', 'Sector', (r) => secName(r.sec || '')), pctC('chg', 'Today', 2), pctC('pytd', 'YTD'), C('mcap', 'Value', (r) => fmt.big(r.mcap, true), { num: true })];
    return {
      say: el('span', null, el('em', { text: `${highs.length} new highs, ${lows.length} new lows` }), ' among stocks over $2 billion.'),
      body: el('div', null, block('BY SECTOR · HIGHS (LEFT) AND LOWS (RIGHT)', el('div', { class: 'bf' }, [...secs.entries()].sort((a, b) => (b[1].h + b[1].l) - (a[1].h + a[1].l)).map(([k, x]) => el('div', { class: 'bf-row' },
        el('div', { class: 'bf-l' }, el('span', { text: String(x.h) }), el('i', { style: { width: (x.h / max) * 100 + '%', background: POS } })), el('span', { class: 'bf-n', text: secName(k) }),
        el('div', { class: 'bf-r' }, el('i', { style: { width: (x.l / max) * 100 + '%', background: NEG } }), el('span', { text: String(x.l) })))))),
        grid(block(`NEW 52-WEEK HIGHS (${highs.length})`, T(cols, highs, { sort: 'mcap', maxHeight: '420px' })), block(`NEW 52-WEEK LOWS (${lows.length})`, T(cols, lows, { sort: 'mcap', maxHeight: '420px' })))),
    };
  }

  // ---------- dividends ----------
  function fDiv() {
    const small = DK.PANELS_REF.DVD.make();
    if (!v) return small;
    const info = new Map();
    ((cal && cal.dividends) || []).forEach(([s, ex, amt, , ann]) => { if (!info.has(s) && amt > 0) info.set(s, { ex, amt, freq: ann > 0 ? [1, 2, 4, 12].reduce((a, f) => (Math.abs(f - ann / amt) < Math.abs(a - ann / amt) ? f : a), 4) : null }); });
    const rows = v.rows.map((r) => { const y = DK.yearlyIncome(r), inf = info.get(r.s); return { s: r.s, sh: r.sh, value: r.value, y, yld: r.value ? (y / r.value) * 100 : null, freq: inf && inf.freq, ex: inf ? inf.ex : r.row && r.row.exdiv, per: inf && inf.amt ? inf.amt * r.sh : inf && inf.freq ? y / inf.freq : null }; }).filter((r) => r.y > 0);
    const FQ = { 1: 'Yearly', 2: 'Twice a year', 4: 'Quarterly', 12: 'Monthly' };
    return {
      say: small.say,
      body: el('div', null, el('div', { class: 'fx-dvd' }, small.body),
        block('INCOME BY HOLDING', T([C('s', 'Holding', (r) => tk(r.s)), C('value', 'Value', (r) => fmt.money(r.value, 0), { num: true }), C('y', 'Yearly income', (r) => fmt.money(r.y, 2), { num: true }), C('yld', 'Yield', (r) => fmt.pct(r.yld, 2), { num: true }),
          C('freq', 'Pays', (r) => FQ[r.freq] || 'Quarterly (assumed)'), C('per', 'Each payment', (r) => (isNum(r.per) ? fmt.money(r.per, 2) : '–'), { num: true }), C('ex', 'Ex-date on file', (r) => (r.ex ? fmt.date(r.ex) : '–'))], rows, { sort: 'y', maxHeight: 'none' }))),
    };
  }

  // ---------- signals ----------
  function fSignals() {
    return {
      say: 'Every one-click signal with today’s count and its top names. Open a list for the full set.',
      body: el('div', { class: 'fx-sigs' }, Object.entries(DK.SIGNALS).filter(([, s]) => !s.hide).map(([id, s]) => {
        const rows = DK.signalRows(id);
        return el('section', { class: 'fx-b fx-sig' }, el('div', { class: 'fx-h' }, s.label.toUpperCase()), el('b', { class: 'fx-sn', text: fmt.int(rows.length) }),
          el('div', { class: 'fx-st' }, rows.slice(0, 6).map((r) => el('span', null, tk(r.t), ' ', s.col && DK.COLS[s.col] ? el('em', { text: DK.COLS[s.col][1](r) }) : null))),
          el('button', { type: 'button', class: 'bk-back', onclick: () => DK.openSignal(id), text: 'OPEN THE LIST →' }));
      })),
    };
  }

  // ---------- sector mix ----------
  function fMix() {
    if (!v || !lt) return needV('your sector mix');
    const small = H.pMix(), total = lt.sectors.reduce((a, x) => a + x.value, 0);
    const rows = lt.sectors.map((x) => ({ ...x, d: isNum(x.sp500) ? x.pct - x.sp500 : null, top: lt.companies.filter((c) => S.by[c.s] && S.by[c.s].sec === x.name).slice(0, 4) }));
    return {
      say: small.say,
      body: grid(el('div', { class: 'fx-mix' }, small.body), block('BY SECTOR', T([C('name', 'Sector', (r) => r.name), C('pct', isSample ? 'Sample' : 'Yours', (r) => fmt.pct(r.pct, 1), { num: true }), C('value', 'Dollars', (r) => fmt.money(r.value, 0), { num: true }),
        C('sp500', 'S&P 500', (r) => (isNum(r.sp500) ? fmt.pct(r.sp500, 1) : '–'), { num: true }), C('d', 'Difference', (r) => (isNum(r.d) ? el('span', { class: Math.abs(r.d) > 2 ? 'fx-strong' : 'zer', text: `${r.d > 0 ? '+' : ''}${fmt.num(r.d, 1)} pts` }) : '–'), { num: true }),
        C('top', 'Biggest companies', (r) => el('span', null, r.top.map((c) => [tk(c.s), ' '])), { nosort: true })], rows, { sort: 'pct', maxHeight: 'none' }), el('p', { class: 'pnl-note', text: `Counts what your ETFs hold; ${fmt.money(total, 0)} placed in sectors.` }))),
    };
  }

  // ---------- what if ----------
  function fWhatIf() {
    if (!v) return needV('scenarios');
    const small = H.pWhatIf(), host = el('div'), tbl = el('div');
    H.sensitivities().then((sens) => {
      const W = H.whatIf, xs = Array.from({ length: 61 }, (_, i) => i - 30);
      const at = (m) => sens.reduce((a, x) => a + x.value * (x.beta * m / 100 + x.rate * W.rate + x.oil * W.oil / 100), 0);
      host.replaceChildren(block('YOUR DOLLARS IF THE S&P 500 MOVED (WITH THE RATE AND OIL SLIDERS AS SET)', chartBox({ x: xs, xFmt: (x) => (x > 0 ? '+' : '') + x + '%', series: [{ name: 'Estimated change', values: xs.map(at), color: IV }], zero: true, yFmt: (y) => fmt.signedMoney(y, 0), tipFmt: (y) => fmt.signedMoney(y, 0), tipHead: (x) => `If the S&P 500 moved ${x > 0 ? '+' : ''}${x}%` }, 240)));
      tbl.replaceChildren(block('EACH HOLDING’S MEASURED SENSITIVITY · PAST YEAR', T([C('s', 'Holding', (r) => tk(r.s)), C('value', 'Value', (r) => fmt.money(r.value, 0), { num: true }), C('beta', 'Market beta', (r) => fmt.num(r.beta, 2), { num: true, title: 'Moves this much for each 1% the S&P 500 moves' }),
        C('m10', 'If S&P −10%', (r) => el('span', { class: 'neg', text: fmt.signedMoney(-r.value * r.beta * 0.1, 0) }), { num: true, sort: (r) => r.value * r.beta }), C('rate', 'Per 1 pt on the 10-year', (r) => fmt.signedMoney(r.value * r.rate, 0), { num: true, sort: (r) => r.value * r.rate }),
        C('oil', 'If oil +10%', (r) => fmt.signedMoney(r.value * r.oil * 0.1, 0), { num: true, sort: (r) => r.value * r.oil })], sens, { sort: 'value', maxHeight: 'none' })));
    }).catch(() => host.replaceChildren(empty('Could not load the price histories.')));
    return { say: small.say, body: el('div', null, grid(el('div', { class: 'fx-wi' }, small.body), host), tbl) };
  }

  // ---------- deposit planner: everything a deposit changes ----------
  function fDeposit() {
    if (!v) return needV('what a deposit does');
    const sayEl = el('span'), out = el('div');
    const yieldOf = (row) => (row ? (row.type === 'etf' ? row.yld : row.divy) : null);
    const draw = () => {
      const dp = H.dep, x = H.splitDeposit(dp.amt);
      if (!x.ok) { sayEl.replaceChildren(dp.mode === 'one' ? 'Type a ticker to see the new weights.' : 'Type tickers and percentages, e.g. VOO 60, QQQM 40.'); out.replaceChildren(); return; }
      const rows = x.rows.filter((r) => r.value > 0 || r.buy > 0);
      const inc0 = v.rows.reduce((a, r) => a + DK.yearlyIncome(r), 0), inc1 = inc0 + rows.reduce((a, r) => a + (r.buy * (yieldOf(r.row) || 0)) / 100, 0);
      const beta = (key) => rows.reduce((a, r) => a + (isNum(r.row && r.row.beta) ? r.row.beta : 1) * (key === 0 ? r.value : r.value + r.buy), 0) / (key === 0 ? x.before : x.after);
      const top0 = rows.slice().sort((a, b) => b.w0 - a.w0)[0], top1 = rows.slice().sort((a, b) => b.w1 - a.w1)[0];
      const moved = rows.slice().sort((a, b) => Math.abs(b.dw) - Math.abs(a.dw))[0];
      sayEl.replaceChildren(`Depositing ${fmt.money(dp.amt, 0)} (${H.SPLIT[dp.mode].toLowerCase()}) takes ${isSample ? 'the sample' : 'you'} from ${fmt.money(x.before, 0)} to `, el('em', { text: fmt.money(x.after, 0) }),
        moved && Math.abs(moved.dw) >= 0.05 ? `. ${moved.s} changes most: ${fmt.pct(moved.w0, 1)} → ${fmt.pct(moved.w1, 1)}.` : '. Your weights barely change.');
      const arrow = (a, b, f) => `${f(a)} → ${f(b)}`;
      const secs = new Map();
      rows.forEach((r) => { const k = r.row && r.row.type === 'etf' ? 'Funds (ETFs)' : (r.row && r.row.sec) || 'Other'; const q = secs.get(k) || { k, a: 0, b: 0 }; q.a += r.value; q.b += r.value + r.buy; secs.set(k, q); });
      if (v.cash > 0) secs.set('Cash', { k: 'Cash', a: v.cash, b: v.cash });
      const secRows = [...secs.values()].map((q) => ({ s: q.k, w0: (q.a / x.before) * 100, w1: (q.b / x.after) * 100 })).map((q) => ({ ...q, dw: q.w1 - q.w0 })).sort((a, b) => b.w1 - a.w1);
      const max = Math.max(...rows.map((r) => Math.max(r.w0, r.w1)), 1), smax = Math.max(...secRows.map((r) => Math.max(r.w0, r.w1)), 1);
      const sh = new Map(v.rows.map((r) => [r.s, r.sh]));
      out.replaceChildren(
        stats([['Total', arrow(x.before, x.after, (q) => fmt.money(q, 0))], ['Largest holding', `${top0.s} ${fmt.pct(top0.w0, 1)} → ${top1.s} ${fmt.pct(top1.w1, 1)}`], ['Cash share', arrow(x.cash0, x.cash1, (q) => fmt.pct(q, 1))],
          ['Dividend yield', arrow((inc0 / x.before) * 100, (inc1 / x.after) * 100, (q) => fmt.pct(q, 2))], ['Yearly dividends', arrow(inc0, inc1, (q) => fmt.money(q, 0))], ['Beta', arrow(beta(0), beta(1), (q) => fmt.num(q, 2)), null]]),
        grid(block('WEIGHTS · NOW (FAINT) AND AFTER (BRIGHT)', el('div', { class: 'dw-list' }, el('div', { class: 'dw-row dw-h' }, el('span', { text: 'HOLDING' }), el('span', { text: 'WEIGHT' }), el('span'), el('span', { text: 'PTS' }), el('span', { text: 'BUYS' })), rows.slice().sort((a, b) => b.w1 - a.w1).map((r) => H.weightRow(r, max)))),
          block('BY SECTOR · FUNDS COUNTED AS FUNDS', el('div', { class: 'dw-list' }, secRows.map((r) => H.weightRow({ ...r, buy: 0 }, smax, true))), el('p', { class: 'pnl-note', text: 'Grouped by each holding’s own sector; the Sector mix panel looks inside your ETFs.' }))),
        block('THE ORDER', T([C('s', 'Holding', (r) => tk(r.s)), C('price', 'Price', (r) => fmt.price(r.price), { num: true }), C('sh', 'Shares now', (r) => (sh.has(r.s) ? fmt.num(sh.get(r.s), 3) : '–'), { num: true, sort: (r) => sh.get(r.s) || 0 }),
          C('buy', 'Buy', (r) => (r.buy > 0 ? fmt.money(r.buy, 2) : '–'), { num: true }), C('nsh', 'Shares to buy', (r) => (r.buy > 0 ? fmt.num(r.buy / r.price, 4) : '–'), { num: true, sort: (r) => r.buy / r.price }),
          C('value', 'Value now', (r) => fmt.money(r.value, 0), { num: true }), C('va', 'Value after', (r) => fmt.money(r.value + r.buy, 0), { num: true, sort: (r) => r.value + r.buy }),
          C('w0', 'Weight now', (r) => (r.fresh ? 'new' : fmt.pct(r.w0, 2)), { num: true }), C('w1', 'Weight after', (r) => fmt.pct(r.w1, 2), { num: true }),
          C('dw', 'Change', (r) => el('span', { class: Math.abs(r.dw) < 0.005 ? 'zer' : r.dw > 0 ? 'pos' : 'neg', text: `${r.dw >= 0 ? '+' : '−'}${fmt.num(Math.abs(r.dw), 2)} pts` }), { num: true })], rows, { sort: 'buy', maxHeight: 'none' })),
        el('p', { class: 'pnl-note', text: 'Fractional shares at the last close; check your broker’s minimums and fees. Weights are shares of the whole portfolio, cash included. Dividend yield uses each holding’s current yield; beta uses each holding’s five-year beta (1 where unknown).' }));
    };
    return { say: sayEl, body: el('div', null, H.depControls(draw), out) };
  }

  // ---------- what moved the index, correlations, insider clusters ----------
  const fContrib = () => H.pContrib(null, 12, true);
  const fCorr = () => (v ? H.pCorr(null, 16, true) : H.pCorr(null, 12, true));
  const fCluster = () => H.pCluster(null, true);

  return {
    MKT: fMarket, NEWS: fNews, FG: fFear, HEAT: fHeat, MOVE: fMovers, SECT: fSectors, CAL: fCal, WATCH: fWatch, EARN: fEarn, UVOL: fUvol, BRDT: fBreadth, RATE: fRates, ECO: fEcon,
    INSD: fInsiders, ANR: fAnalysts, HILO: fHilo, DVD: fDiv, SIG: fSignals, MIX: fMix, WHAT: fWhatIf, DEP: fDeposit, IDX: fContrib, CORR: fCorr, INSC: fCluster,
    CHK: () => H.pChecks(), INS: () => H.pInsights(),
    RET: () => (v ? { say: 'Your returns, from your transactions.', body: PRO_UI.perfCard({ today, cal }) } : needV('your returns')),
    REB: () => (v ? { say: 'Rebalance to your targets.', body: PRO_UI.rebalCard({ v, S }) } : needV('rebalancing')),
    RISK: () => (v ? { say: 'The full risk report.', body: PRO_UI.riskCard({ v }) } : needV('the risk report')),
  };
};
