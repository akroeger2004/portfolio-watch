/* Pop-up views for the Desk: one security (with tabs), a list of stocks, a comparison and the command
   help. Only one is open at a time; Esc or a click outside closes it. */
window.DESK_VIEWS = function (DK) {
  'use strict';
  const { el, svg, fmt, isNum, S, D, ch, news, v, lt, isSample, today, css, pos, short, expo } = DK;  // eslint-disable-line no-unused-vars
  let node = null;
  const back = el('div', { class: 'sec-back', onclick: () => close() });
  function show(n) { close(); node = n; document.body.append(back, n); }
  function close() { if (node) { node.remove(); node = null; } back.remove(); PW.untip(); }
  const escBtn = () => el('button', { class: 'dk-btn', type: 'button', onclick: close, text: 'ESC ✕' });
  const kvs = (pairs) => el('div', { class: 'kv' }, pairs.map(([k, val]) => (val == null || val === '–' ? [] : [el('span', { text: k }), el('b', { text: val })])));
  const tk = (t) => el('a', { class: 'tk', href: 'stock.html?t=' + encodeURIComponent(t), onclick: (e) => { e.preventDefault(); openSecurity(t); }, text: t });
  const pad = (...kids) => el('div', { class: 'sv-pad' }, ...kids);
  const emptyTab = (t) => pad(el('p', { class: 'sv-say', text: t }));
  const money = (x) => (Math.abs(x) >= 1e9 ? fmt.big(x, true) : Math.abs(x) >= 1e6 ? '$' + fmt.num(x / 1e6, 1) + 'M' : fmt.money(x, 0));
  const byCap = (a, b) => (b.mcap || 0) - (a.mcap || 0);
  const when = (w) => (w === 'amc' ? ', after the close' : w === 'bmo' ? ', before the open' : '');

  // ---------- letter grades against sector peers (as on the stock page) ----------
  function grades(r) {
    if (r.type !== 'stock' || !r.sec) return null;
    const peers = S.rows.filter((x) => x.type === 'stock' && x.sec === r.sec && x.mcap >= 3e8);
    const pctile = (k, higher, ok) => {
      const val = r[k];
      const arr = peers.map((x) => x[k]).filter((x) => isNum(x) && (!ok || ok(x)));
      if (!isNum(val) || (ok && !ok(val)) || arr.length < 15) return null;
      const p = (arr.filter((x) => x < val).length / arr.length) * 100;
      return higher ? p : 100 - p;
    };
    const okPos = (x) => x > 0;
    const G = [
      ['Valuation', [['fpe', false, okPos, 'Forward P/E'], ['ps', false, okPos, 'Price/sales'], ['evebitda', false, okPos, 'EV/EBITDA'], ['pb', false, okPos, 'Price/book']]],
      ['Growth', [['revg', true, null, 'Sales growth'], ['epsg', true, null, 'EPS growth']]],
      ['Profitability', [['npm', true, null, 'Net margin'], ['om', true, null, 'Operating margin'], ['roe', true, null, 'Return on equity'], ['gm', true, null, 'Gross margin']]],
      ['Momentum', [['pq', true, null, '3-month return'], ['ph', true, null, '6-month return'], ['py', true, null, '1-year return'], ['s200', true, null, 'vs 200-day']]],
      ['Safety', [['vol1m', false, null, 'Volatility'], ['beta', false, null, 'Beta'], ['dd', true, null, 'Drop from high'], ['de', false, null, 'Debt/equity']]],
    ];
    const letter = (sc) => (sc >= 90 ? 'A+' : sc >= 80 ? 'A' : sc >= 70 ? 'A-' : sc >= 62 ? 'B+' : sc >= 54 ? 'B' : sc >= 46 ? 'B-' : sc >= 38 ? 'C+' : sc >= 30 ? 'C' : sc >= 20 ? 'C-' : sc >= 10 ? 'D' : 'F');
    const list = G.map(([name, metrics]) => {
      const parts = metrics.map(([k, hi, ok, label]) => [label, pctile(k, hi, ok)]).filter(([, x]) => isNum(x));
      if (!parts.length) return { name, l: '–', sc: null, parts };
      const sc = parts.reduce((a, [, x]) => a + x, 0) / parts.length;
      return { name, l: letter(sc), sc, parts };
    });
    return { list, n: peers.length };
  }
  const GRADE_COLOR = { A: '#3f9f74', B: '#5f9e86', C: '#b08a4e', D: '#c95b4a', F: '#9b3f33' };
  const gradeRow = (gr, sec) => el('div', { class: 'sv-grades' },
    el('div', { class: 'sv-sub', text: `Grades against ${gr.n} ${sec.toLowerCase()} companies` }),
    el('div', { class: 'gr-row' }, gr.list.map((x) => el('div', { class: 'gr', title: x.parts.map(([lab, p]) => `${lab}: better than ${Math.round(p)}% of peers`).join('\n') || 'Not enough data' },
      el('b', { style: { background: GRADE_COLOR[x.l[0]] || '#2C3341' }, text: x.l }), el('span', { text: x.name })))));

  function rangeBar(label, lo, hi, marks, note) {
    if (!(isNum(lo) && isNum(hi) && hi > lo)) return null;
    const f = (x) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100)) + '%';
    return el('div', { class: 'sv-range' }, el('div', { class: 'sv-range-h' }, el('span', { text: label }), note ? el('em', { text: note }) : null),
      el('div', { class: 'sv-track' }, marks.filter((m) => isNum(m.v)).map((m) => el('b', { class: 'mark ' + (m.cls || ''), title: m.label, 'data-left': f(m.v), style: { left: '0%' } }))),
      el('div', { class: 'sv-range-f' }, el('span', { text: '$' + fmt.price(lo) }), el('span', { text: '$' + fmt.price(hi) })));
  }
  const slideMarks = (root) => setTimeout(() => root.querySelectorAll('.mark').forEach((m) => { m.style.left = m.dataset.left; }), 80);

  // ---------- a few plain sentences about one security ----------
  function secStory(r, h, ex) {
    const out = [], nm = short(r.n) || r.t;
    let s1 = `${nm} ${r.chg > 0 ? 'rose' : r.chg < 0 ? 'fell' : 'was flat'}${r.chg ? ' ' + fmt.pct(Math.abs(r.chg), 1) : ''} today`;
    if (h && h.c && isNum(r.chg) && Math.abs(r.chg) >= 1) {  // how unusual is today's move?
      const c = h.c, off = D.length - c.length;
      let k = null;
      for (let i = c.length - 2; i > 0; i--) {
        if (!isNum(c[i]) || !isNum(c[i - 1])) continue;
        const ret = (c[i] / c[i - 1] - 1) * 100;
        if (Math.sign(ret) === Math.sign(r.chg) && Math.abs(ret) >= Math.abs(r.chg)) { k = i; break; }
      }
      const ago = k == null ? c.length : c.length - 1 - k, word = r.chg > 0 ? 'gain' : 'drop';
      if (ago >= 15) s1 += k == null ? `, its biggest one-day ${word} in two years` : `, its biggest one-day ${word} since ${fmt.dateLong(D[k + off])}`;
    }
    out.push(s1 + '.');
    const hd = news && news.by && news.by[r.t] && news.by[r.t][0];
    if (hd && Math.abs(r.chg || 0) >= 2) out.push(`The headline: “${hd.t}” (${hd.src}).`);
    if (r.type === 'etf') out.push(`It is an ETF in the ${(r.ind || 'fund').toLowerCase()} category with ${fmt.big(r.aum || r.mcap, true)} in assets` + (isNum(r.er) ? ` and a ${fmt.pct(r.er, 2)} yearly fee.` : '.'));
    if (isNum(r.h52) && isNum(r.l52)) {
      out.push(r.nh === 1 || r.h52 > -0.5 ? 'It closed at a 52-week high.' : r.nl === 1 || r.l52 < 0.5 ? `It closed at a 52-week low, ${fmt.pct(Math.abs(r.h52), 0)} below its high.`
        : `It trades ${fmt.pct(Math.abs(r.h52), 0)} below its 52-week high and ${fmt.pct(r.l52, r.l52 < 3 ? 1 : 0)} above its low.`);
    }
    if (isNum(r.streak) && Math.abs(r.streak) >= 3) out.push(`It has ${r.streak > 0 ? 'risen' : 'fallen'} ${Math.abs(r.streak)} days in a row.`);
    if (isNum(r.rsi) && (r.rsi < 30 || r.rsi > 70)) out.push(`Its RSI of ${Math.round(r.rsi)} reads ${r.rsi < 30 ? 'oversold' : 'overbought'}.`);
    if (r.type !== 'etf' && isNum(r.fpe) && r.fpe > 0 && r.sec) {
      const pes = S.rows.filter((x) => x.sec === r.sec && x.type !== 'etf' && x.mcap >= 2e9 && isNum(x.fpe) && x.fpe > 0).map((x) => x.fpe).sort((a, b) => a - b);
      if (pes.length > 8) out.push(`It costs ${fmt.num(r.fpe, 1)}× next year’s earnings, against ${fmt.num(pes[Math.floor(pes.length / 2)], 1)}× for the typical ${r.sec.toLowerCase()} company.`);
    }
    if (isNum(r.rec) && r.recn) {
      const word = r.rec <= 1.5 ? 'a strong buy' : r.rec <= 2.5 ? 'a buy' : r.rec <= 3.5 ? 'a hold' : r.rec <= 4.5 ? 'a sell' : 'a strong sell';
      out.push(`${r.recn} analysts rate it ${word} on average` + (isNum(r.target) ? `, with a mean target of $${fmt.price(r.target)} (${fmt.signedPct(r.upside, 0)}).` : '.'));
    }
    if (r.earn) out.push(`Next earnings: ${fmt.weekday(r.earn)}, ${fmt.date(r.earn)}${when(r.earnt)}.`);
    if (ex != null) out.push(v ? `${isSample ? 'The sample portfolio has' : 'You have'} ${fmt.money(ex, 0)} in it, counting ETFs.` : `It is ${fmt.pct(ex, 2)} of the S&P 500.`);
    return out;
  }

  // ---------- the security view ----------
  async function openSecurity(t, tab = 'overview') {
    const r = S.by[t];
    if (!r) { DK.message(`No data for ${t}. Try another ticker.`); return; }
    const isEtf = r.type === 'etf', ex = expo.get(t);
    const held = v ? v.rows.find((x) => x.s === t) : null;
    const lc = lt ? lt.companies.find((c) => c.s === t) : null;
    const TABS = [['overview', 'Overview']];
    if (!isEtf) TABS.push(['earnings', 'Earnings'], ['insiders', 'Insiders'], ['analysts', 'Analysts']);
    if (r.divrate > 0 || r.divy > 0 || r.yld > 0) TABS.push(['dividends', 'Dividends']);
    TABS.push(isEtf ? ['holdings', 'Holdings'] : ['peers', 'Peers'], ['news', 'News']);
    if (held || lc) TABS.push(['stake', isSample ? 'Sample stake' : 'Your stake']);
    if (!TABS.some(([k]) => k === tab)) tab = 'overview';
    const content = el('div', { class: 'sv-content' }, pad(el('p', { class: 'sv-say', text: 'Loading…' })));
    const tabBar = el('div', { class: 'sv-tabs', role: 'group', 'aria-label': 'Sections' });
    let hRef = null;
    const askText = () => `I am looking at ${t} (${r.n}) on my Market Manager Desk, with data from the ${S.asof} ${S.intraday ? 'intraday update' : 'close'}. ` +
      secStory(r, hRef, ex).join(' ') + ` Key numbers: price $${fmt.price(r.price)}, ${isEtf ? 'assets' : 'market value'} ${fmt.big(isEtf ? r.aum || r.mcap : r.mcap, true)}, P/E ${fmt.num(r.pe, 1)}, ` +
      `forward P/E ${fmt.num(r.fpe, 1)}, sales growth ${fmt.signedPct(r.revg, 1)}, net margin ${fmt.pct(r.npm, 1)}, YTD ${fmt.signedPct(r.pytd, 1)}, one year ${fmt.signedPct(r.py, 1)}, ` +
      `beta ${fmt.num(r.beta, 2)}, RSI ${fmt.num(r.rsi, 0)}, dividend yield ${fmt.pct(isEtf ? r.yld : r.divy, 2)}.`;
    const view = el('section', { class: 'sec-view', role: 'dialog', 'aria-label': `${t} view`, 'data-t': t },
      el('div', { class: 'sv-h' }, el('div', null, el('div', { class: 'sv-t' }, t, ' ', PW.star(t)), el('div', { class: 'sv-n', text: `${r.n} · ${isEtf ? (r.ind || 'ETF') : (r.sec || '') + ' · ' + (r.ind || '')}` })),
        el('div', { class: 'sv-px', text: '$' + fmt.price(r.price) }), el('div', { class: 'sv-chg ' + pos(r.chg), text: fmt.signedPct(r.chg) + ' today' }), PW.liveBtn(t, { row: r, name: `${t} · ${r.n}`, label: 'LIVE CHART' }),
        el('button', { class: 'dk-btn claude', type: 'button', title: `Ask Claude about ${t}`, onclick: () => DK.askWith(askText()) }, '✦ ASK'), escBtn()),
      tabBar, content);
    show(view);
    const select = (k, h) => {
      [...tabBar.children].forEach((b) => b.classList.toggle('on', b.dataset.k === k));
      let body;
      try { body = TAB_FN[k]({ r, h, t, isEtf, ex, held, lc }); } catch (e) { console.error(e); body = emptyTab('This tab could not load.'); }
      content.replaceChildren(body);
      content.classList.remove('fade');
      void content.offsetWidth;
      content.classList.add('fade');
    };
    const h = await PW.hist(t);
    hRef = h;
    if (node !== view) return;
    tabBar.replaceChildren(...TABS.map(([k, label]) => el('button', { type: 'button', 'data-k': k, onclick: () => select(k, h), text: label.toUpperCase() })));
    select(tab, h);
  }

  function tOverview({ r, h, t, isEtf, ex }) {
    const chartBox = el('div', { class: 'sv-chart' });
    const periods = el('div', { class: 'sv-periods', role: 'group', 'aria-label': 'Chart period' });
    const hi52 = isNum(r.h52) ? r.price / (1 + r.h52 / 100) : null, lo52 = isNum(r.l52) ? r.price / (1 + r.l52 / 100) : null;
    const gr = grades(r);
    const story = secStory(r, h, ex);
    const wrap = el('div', { class: 'sv-b' },
      el('div', { class: 'sv-main' }, el('p', { class: 'sv-say' }, ...story.flatMap((x, i) => (i ? [' ', x] : [el('b', { text: x })]))), periods, chartBox),
      el('div', { class: 'sv-side' },
        kvs([[isEtf ? 'Assets' : 'Market cap', fmt.big(isEtf ? r.aum || r.mcap : r.mcap, true)], ['P/E', fmt.num(r.pe, 1)], ['Forward P/E', fmt.num(r.fpe, 1)], ['Sales growth', fmt.signedPct(r.revg, 1)],
          ['Net margin', fmt.pct(r.npm, 1)], ['Dividend yield', fmt.pct(isEtf ? r.yld : r.divy, 2)], ['Expense ratio', isEtf ? fmt.pct(r.er, 2) : null], ['YTD', fmt.signedPct(r.pytd, 1)],
          ['1 year', fmt.signedPct(r.py, 1)], ['Beta (1Y)', fmt.num(r.beta, 2)], ['RSI (14)', fmt.num(r.rsi, 0)], ['Next earnings', r.earn ? fmt.date(r.earn) : null],
          ex != null ? [v ? (isSample ? 'Sample money in it' : 'Your money in it') : 'S&P 500 weight', v ? fmt.money(ex) : fmt.pct(ex, 2)] : [null, null]]),
        gr ? gradeRow(gr, r.sec) : null,
        rangeBar('52-week range', lo52, hi52, [{ v: r.price, label: 'Price' }], isNum(r.h52) ? (r.h52 > -0.5 ? 'at the high' : `${fmt.pct(Math.abs(r.h52), 0)} below the high`) : null),
        isEtf ? null : rangeBar('Analyst targets', r.tlo, r.thi, [{ v: r.target, cls: 'tgt', label: 'Average target' }, { v: r.price, label: 'Price today' }], isNum(r.upside) ? `average ${fmt.signedPct(r.upside, 0)}` : null),
        el('div', { class: 'ch-actions' }, el('a', { class: 'ch-cta', href: 'stock.html?t=' + encodeURIComponent(t), text: 'FULL PAGE  →' }),
          el('a', { class: 'ch-cta ghost', href: '#', onclick: (e) => { e.preventDefault(); openCompare([t, isEtf ? 'QQQ' : 'SPY']); }, text: 'VS ' + (isEtf ? 'QQQ' : 'SPY') }))));
    if (h && h.c) {
      const draw = (n) => {
        [...periods.children].forEach((x) => x.classList.toggle('on', +x.dataset.n === n));
        PW.lineChart(chartBox, { x: D.slice(-n), height: Math.max(220, Math.min(380, innerHeight - 470)), series: [{ name: t, values: h.c.slice(-n), color: css('--mood-2') }],
          yFmt: (x) => '$' + fmt.num(x, x < 10 ? 2 : 0), tipFmt: (x) => '$' + fmt.price(x), area: true });
      };
      periods.append(...[['1M', 21], ['3M', 63], ['6M', 126], ['1Y', 252], ['2Y', Math.min(h.c.length, D.length)]]
        .map(([k, n]) => el('button', { type: 'button', 'data-n': String(n), onclick: () => draw(n), text: k })));
      draw(252);
    }
    slideMarks(wrap);
    return wrap;
  }

  function barsSvg(items, opts) {  // [{label, value, tip:[...rows]}] as columns with labels; opts: {fmt, signed}
    const Wb = 720, Hb = opts.h || 190, n = items.length;
    const s = svg('svg', { viewBox: `0 0 ${Wb} ${Hb}`, class: 'er-chart' });
    if (!n) return s;
    const lim = Math.max(...items.map((x) => Math.abs(x.value)).filter(isNum), 0.0001) * 1.15;
    const step = (Wb - 40) / n, bw = Math.min(44, step - 10);
    const y0 = opts.signed ? (Hb - 22) / 2 + 6 : Hb - 26, room = opts.signed ? (Hb - 22) / 2 - 18 : Hb - 52;
    s.append(svg('line', { x1: 14, x2: Wb - 8, y1: y0, y2: y0, stroke: 'rgba(255,255,255,.18)' }));
    items.forEach((x, i) => {
      if (!isNum(x.value)) return;
      const cx = 24 + i * step + step / 2, hgt = (Math.abs(x.value) / lim) * room, up = x.value >= 0;
      const rect = svg('rect', { x: cx - bw / 2, y: up ? y0 - hgt : y0, width: bw, height: Math.max(1, hgt), rx: 3, fill: opts.color ? opts.color(x) : up ? '#6fcf9f' : '#ee8a76', opacity: '.9' });
      if (x.tip) {
        rect.addEventListener('pointermove', (e) => PW.tip(e, ...x.tip));
        rect.addEventListener('pointerleave', PW.untip);
      }
      s.append(rect, svg('text', { x: cx, y: up ? y0 - hgt - 6 : y0 + hgt + 14, 'text-anchor': 'middle', class: 'er-v', text: opts.fmt(x.value) }),
        svg('text', { x: cx, y: Hb - 4, 'text-anchor': 'middle', class: 'er-d', text: x.label }));
      if (x.mark) s.append(svg('text', { x: cx, y: 13, 'text-anchor': 'middle', class: 'er-s ' + x.mark, text: x.mark === 'b' ? '✓' : '✗' }));
    });
    return s;
  }

  function tEarnings({ r, h }) {
    const mv = PF.earningsMoves(h, D, today);
    if (!mv.length) return emptyTab(`No earnings history for ${r.t} yet.` + (r.earn ? ` Next report: ${fmt.date(r.earn)}${when(r.earnt)}.` : ''));
    const last = mv.slice(-12), withSur = last.filter((x) => isNum(x.surprise));
    const beats = withSur.filter((x) => x.surprise > 0).length, up = last.filter((x) => x.r > 0).length;
    const typical = PF.typicalMove(mv);
    const said = [`${withSur.length ? `Beat estimates in ${beats} of the last ${withSur.length} reports.` : ''}`, `On report days the stock moved ±${fmt.num(typical, 1)}% on average (up ${up} times, down ${last.length - up}).`];
    if (r.earn) said.push(`Next report: ${fmt.weekday(r.earn)}, ${fmt.date(r.earn)}${when(r.earnt)}` + (expo.has(r.t) && v && isNum(typical) ? `; a typical move would be about ±${fmt.money((expo.get(r.t) * typical) / 100, 2)} on ${isSample ? 'the sample' : 'your'} ${fmt.money(expo.get(r.t), 0)}.` : '.'));
    const items = last.map((x) => ({ label: fmt.date(x.d, { month: 'short', year: '2-digit' }), value: x.r, mark: isNum(x.surprise) ? (x.surprise >= 0 ? 'b' : 'm') : null,
      tip: [el('div', { class: 't-head', text: fmt.dateLong(x.d) }), PW.tipRow('Move', fmt.signedPct(x.r, 1)), PW.tipRow('EPS', `${fmt.num(x.eps, 2)} vs ${fmt.num(x.est, 2)} expected`), PW.tipRow('Surprise', fmt.signedPct(x.surprise, 1))] }));
    return pad(el('p', { class: 'sv-say' }, said.filter(Boolean).join(' ')),
      el('div', { class: 'sv-sub', text: 'Price move on each report day · ✓ beat, ✗ missed' }), barsSvg(items, { signed: true, fmt: (x) => fmt.signedPct(x, 1) }),
      el('table', { class: 'lv' }, el('thead', null, el('tr', null, ['Report', 'Time', 'EPS', 'Expected', 'Surprise', 'Move'].map((x) => el('th', { text: x })))),
        el('tbody', null, last.slice().reverse().slice(0, 8).map((x) => el('tr', null, el('td', { text: fmt.dateLong(x.d) }), el('td', { text: x.time === 'amc' ? 'after close' : x.time === 'bmo' ? 'before open' : '–' }),
          el('td', { text: fmt.num(x.eps, 2) }), el('td', { text: fmt.num(x.est, 2) }), el('td', { class: pos(x.surprise), text: fmt.signedPct(x.surprise, 1) }), el('td', { class: pos(x.r), text: fmt.signedPct(x.r, 1) }))))));
  }

  function tInsiders({ r, h, t }) {
    const list = ((h && h.i) || []).slice().sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    const sec = el('a', { class: 'ch-cta ghost', href: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(t)}&type=4&owner=include&count=40`, target: '_blank', rel: 'noopener noreferrer', text: 'SEC FILINGS →' });
    if (!list.length) return pad(el('p', { class: 'sv-say', text: `No insider trades on file for ${short(r.n)}.` }), sec);
    const d90 = PW.addDays(today, -90), recent = list.filter((x) => x.d >= d90);
    const sum = (k) => recent.filter((x) => x.kind === k).reduce((a, x) => a + (x.value || 0), 0);
    const nOf = (k) => recent.filter((x) => x.kind === k).length;
    const top = recent.filter((x) => x.kind === 'Sale' || x.kind === 'Buy').sort((a, b) => (b.value || 0) - (a.value || 0))[0];
    const said = recent.length ? `In the last 90 days insiders sold ${money(sum('Sale'))} in ${nOf('Sale')} sales and bought ${money(sum('Buy'))} in ${nOf('Buy')} buys.` +
      (top ? ` The largest: ${top.who} (${top.rel}) ${top.kind === 'Buy' ? 'bought' : 'sold'} ${money(top.value)} on ${fmt.date(top.d)}.` : '') : 'No insider buys or sales in the last 90 days.';
    return pad(el('p', { class: 'sv-say', text: said + (nOf('Buy') ? '' : ' Sales are common (pay, taxes, planned programs); buys with their own money are the rarer signal.') }),
      el('table', { class: 'lv' }, el('thead', null, el('tr', null, ['Date', 'Who', 'Role', 'Trade', 'Shares', 'Value', 'Price'].map((x) => el('th', { text: x })))),
        el('tbody', null, list.slice(0, 15).map((x) => el('tr', null, el('td', { text: fmt.date(x.d, { month: 'short', day: 'numeric', year: '2-digit' }) }), el('td', { text: x.who }), el('td', { text: x.rel }),
          el('td', { class: x.kind === 'Buy' ? 'pos' : x.kind === 'Sale' ? 'neg' : 'zer', text: x.kind }), el('td', { text: fmt.int(x.shares) }), el('td', { text: money(x.value || 0) }), el('td', { text: '$' + fmt.price(x.price) }))))), sec);
  }

  function tAnalysts({ r, t }) {
    if (!isNum(r.rec) || !r.recn) return emptyTab(`No analyst coverage on file for ${short(r.n)}.`);
    const word = r.rec <= 1.5 ? 'Strong buy' : r.rec <= 2.5 ? 'Buy' : r.rec <= 3.5 ? 'Hold' : r.rec <= 4.5 ? 'Sell' : 'Strong sell';
    const changes = ((ch && ch.analysts) || []).filter((e) => e.s === t).sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    const scale = el('div', { class: 'rec-scale' }, el('div', { class: 'rec-track' }, el('b', { class: 'mark', 'data-left': ((r.rec - 1) / 4) * 100 + '%', style: { left: '0%' } })),
      el('div', { class: 'rec-lab' }, ['Strong buy', 'Buy', 'Hold', 'Sell', 'Strong sell'].map((x) => el('span', { text: x }))));
    const wrap = pad(el('p', { class: 'sv-say' }, el('b', { text: `${r.recn} analysts rate ${short(r.n)} a ${word.toLowerCase()} on average (${fmt.num(r.rec, 2)} on a 1–5 scale).` }),
      isNum(r.target) ? ` Their mean price target is $${fmt.price(r.target)}, ${fmt.signedPct(r.upside, 0)} from today, with a range of $${fmt.price(r.tlo)} to $${fmt.price(r.thi)}.` : ''),
      scale, rangeBar('Price targets', r.tlo, r.thi, [{ v: r.target, cls: 'tgt', label: 'Average target' }, { v: r.price, label: 'Price today' }], isNum(r.upside) ? `average ${fmt.signedPct(r.upside, 0)}` : null),
      el('div', { class: 'sv-sub', text: 'Recorded changes' }),
      changes.length ? el('table', { class: 'lv' }, el('thead', null, el('tr', null, ['Date', 'Rating', 'Target'].map((x) => el('th', { text: x })))),
        el('tbody', null, changes.slice(0, 12).map((e) => el('tr', null, el('td', { text: fmt.dateLong(e.d) }),
          el('td', { text: isNum(e.rec0) && isNum(e.rec1) ? `${fmt.num(e.rec0, 2)} → ${fmt.num(e.rec1, 2)}` : '–' }),
          el('td', { text: isNum(e.tgt0) && isNum(e.tgt1) ? `$${fmt.price(e.tgt0)} → $${fmt.price(e.tgt1)}` : '–' })))))
        : el('p', { class: 'pnl-note', text: 'No rating or target changes recorded yet; they appear after the numbers are refreshed twice.' }));
    slideMarks(wrap);
    return wrap;
  }

  function tDividends({ r, h, isEtf, held }) {
    const list = ((h && h.d) || []).slice(-12);
    const yld = isEtf ? r.yld : r.divy;
    const said = [`${short(r.n)} pays ${isNum(r.divrate) && r.divrate > 0 ? fmt.money(r.divrate, 2) + ' a share a year' : 'a dividend'}` + (isNum(yld) ? ` (a ${fmt.pct(yld, 2)} yield)` : '') + (isNum(r.payout) && !isEtf ? `, ${fmt.pct(r.payout, 0)} of its earnings.` : '.')];
    if (r.exdiv) said.push(`Next ex-dividend date: ${fmt.dateLong(r.exdiv)} (own it the day before to get the payment).`);
    if (held && DK.yearlyIncome(held) > 0) said.push(`On ${isSample ? 'the sample’s' : 'your'} ${fmt.num(held.sh, 3)} shares that is about ${fmt.money(DK.yearlyIncome(held), 2)} a year.`);
    return pad(el('p', { class: 'sv-say', text: said.join(' ') }), list.length ? [el('div', { class: 'sv-sub', text: 'Payments per share' }),
      barsSvg(list.map(([ex, amt, pay]) => ({ label: fmt.date(ex, { month: 'short', year: '2-digit' }), value: amt, tip: [el('div', { class: 't-head', text: 'Ex-date ' + fmt.dateLong(ex) }), PW.tipRow('Amount', fmt.money(amt, 4)), PW.tipRow('Paid', pay ? fmt.dateLong(pay) : '–')] })),
        { fmt: (x) => fmt.money(x, x < 1 ? 3 : 2), color: () => '#EDE6D6', h: 170 })] : el('p', { class: 'pnl-note', text: 'No payment history on file.' }));
  }

  function tPeers({ r, t }) {
    let peers = S.rows.filter((x) => x.type === 'stock' && x.ind && x.ind === r.ind);
    if (peers.length < 4) peers = S.rows.filter((x) => x.type === 'stock' && x.sec && x.sec === r.sec);
    peers = peers.sort(byCap).slice(0, 10);
    if (!peers.includes(r)) peers.push(r);
    const med = (k) => { const a = peers.map((x) => x[k]).filter((x) => isNum(x) && (k !== 'fpe' || x > 0)).sort((a2, b) => a2 - b); return a.length ? a[Math.floor(a.length / 2)] : null; };
    const rank = peers.slice().sort(byCap).indexOf(r) + 1;
    const said = [`Among the ${peers.length} largest ${(r.ind || r.sec || 'peer').toLowerCase()} companies, ${t} ranks ${rank}${rank === 1 ? 'st' : rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th'} by market value.`];
    const mf = med('fpe'), mg = med('revg'), mm = med('npm');
    if (isNum(r.fpe) && r.fpe > 0 && isNum(mf)) said.push(`It is ${r.fpe < mf ? 'cheaper' : 'pricier'} than the middle of the group on next year’s earnings (${fmt.num(r.fpe, 1)}× vs ${fmt.num(mf, 1)}×)`);
    if (isNum(r.revg) && isNum(mg)) said.push(`${said.length > 1 ? 'and' : 'It'} grew sales ${r.revg > mg ? 'faster' : 'slower'} (${fmt.signedPct(r.revg, 0)} vs ${fmt.signedPct(mg, 0)})`);
    if (isNum(r.npm) && isNum(mm)) said.push(`with ${r.npm > mm ? 'fatter' : 'thinner'} margins (${fmt.pct(r.npm, 0)} vs ${fmt.pct(mm, 0)}).`);
    const cols = [['Ticker', (x) => el('b', { text: x.t })], ['Company', (x) => short(x.n)], ['Value', (x) => fmt.big(x.mcap, true)], ['Today', (x) => fmt.signedPct(x.chg)],
      ['YTD', (x) => fmt.signedPct(x.pytd, 1)], ['1 year', (x) => fmt.signedPct(x.py, 1)], ['Fwd P/E', (x) => fmt.num(x.fpe, 1)], ['Sales growth', (x) => fmt.signedPct(x.revg, 0)], ['Net margin', (x) => fmt.pct(x.npm, 0)]];
    return pad(el('p', { class: 'sv-say', text: said.join(' ').replace(/\) and/, ') and').replace(/\)$/, ').') }),
      el('table', { class: 'lv' }, el('thead', null, el('tr', null, cols.map(([c]) => el('th', { text: c })))),
        el('tbody', null, peers.sort(byCap).map((x) => el('tr', { class: x === r ? 'me' : null, onclick: () => (x === r ? null : openSecurity(x.t)) },
          cols.map(([c, f], i) => { const val = f(x); return el('td', { class: [3, 4, 5].includes(i) ? pos(parseFloat(String(val).replace(/[^\d.-]/g, ''))) : null }, val); }))))));
  }

  const SECTOR_NAMES = { realestate: 'Real estate', consumer_cyclical: 'Consumer cyclical', basic_materials: 'Materials', consumer_defensive: 'Consumer staples', technology: 'Technology',
    communication_services: 'Communication', financial_services: 'Financials', utilities: 'Utilities', industrials: 'Industrials', energy: 'Energy', healthcare: 'Healthcare' };
  function tHoldings({ r, h }) {
    const x = h && h.x;
    if (!x || !x.holdings || !x.holdings.length) return emptyTab(`No holdings data for ${r.t}.`);
    const sum = x.holdings.reduce((a, [, w]) => a + w, 0);
    const secs = Object.entries(x.sectors || {}).sort((a, b) => b[1] - a[1]);
    const hb = (label, pct, max, color, onclick) => el('div', { class: 'hold-row' + (onclick ? ' click' : ''), onclick }, el('span', { class: 'n', text: label }),
      el('div', { class: 'hbar' }, el('i', { style: { width: (pct / max) * 100 + '%', background: color } })), el('span', { class: 'p', text: fmt.pct(pct, 1) }));
    const maxH = Math.max(...x.holdings.map(([, w]) => w)), maxS = secs.length ? secs[0][1] : 1;
    return pad(el('p', { class: 'sv-say', text: `Its top ${x.holdings.length} holdings make up ${fmt.pct(sum, 0)} of the fund` + (secs.length ? `, and ${SECTOR_NAMES[secs[0][0]] || secs[0][0]} is the largest sector at ${fmt.pct(secs[0][1], 0)}.` : '.') +
      (isNum(x.bondPct) && x.bondPct > 1 ? ` About ${fmt.pct(x.bondPct, 0)} is in bonds.` : '') }),
    el('div', { class: 'two-col' },
      el('div', null, el('div', { class: 'sv-sub', text: 'Top holdings' }), x.holdings.map(([s, w]) => hb(s, w, maxH, 'var(--amber)', S.by[s] ? () => openSecurity(s) : null))),
      secs.length ? el('div', null, el('div', { class: 'sv-sub', text: 'Sectors' }), secs.map(([k, w]) => hb(SECTOR_NAMES[k] || k, w, maxS, 'linear-gradient(90deg, var(--mood-1), var(--mood-2))'))) : null));
  }

  function tNews({ r, t }) {
    const list = (news && news.by && news.by[t]) || [];
    const search = el('a', { class: 'ch-cta ghost', href: `https://news.google.com/search?q=${encodeURIComponent(t + ' stock')}`, target: '_blank', rel: 'noopener noreferrer', text: 'SEARCH GOOGLE NEWS →' });
    if (!list.length) return pad(el('p', { class: 'sv-say', text: `No headlines were collected for ${t} tonight. They are gathered after each close for the day’s biggest movers and the 30 largest companies.` }), search);
    return pad(el('p', { class: 'sv-say', text: `${list.length} recent headline${list.length === 1 ? '' : 's'} about ${short(r.n)}. They open on the publisher’s site.` }),
      list.map((x) => el('div', { class: 'nw big' }, el('a', { class: 'hl', href: x.link, target: '_blank', rel: 'noopener noreferrer', text: x.t }), el('span', { class: 'src', text: `${x.src} · ${DK.ago(x.ts)}` }))), search);
  }

  function tStake({ r, held, lc, t }) {
    const who = isSample ? 'The sample portfolio' : 'You';
    const parts = [];
    if (held) {
      parts.push(el('p', { class: 'sv-say' }, el('b', { text: `${who} own${isSample ? 's' : ''} ${fmt.num(held.sh, 3)} shares worth ${fmt.money(held.value)}.` }),
        isNum(held.gain) ? ` That is ${fmt.signedMoney(held.gain)} (${fmt.signedPct(held.gainPct, 1)}) against what ${isSample ? 'it' : 'you'} paid.` : '',
        isNum(held.day) ? ` Today it moved ${fmt.signedMoney(held.day)}.` : ''));
      parts.push(kvs([['Shares', fmt.num(held.sh, 3)], ['Average cost', isNum(held.cost) && held.sh ? '$' + fmt.price(held.cost / held.sh) : null], ['Cost', isNum(held.cost) ? fmt.money(held.cost) : null],
        ['Value', fmt.money(held.value)], ['Gain', isNum(held.gain) ? `${fmt.signedMoney(held.gain)} (${fmt.signedPct(held.gainPct, 1)})` : null], ['Share of the portfolio', fmt.pct(held.weight, 1)],
        ['Dividends a year', DK.yearlyIncome(held) > 0 ? fmt.money(DK.yearlyIncome(held), 2) : null]]));
    }
    if (lc) {
      const via = Object.entries(lc.via || {}).sort((a, b) => b[1] - a[1]);
      parts.push(el('p', { class: 'sv-say', text: `Counting what ${isSample ? 'its' : 'your'} ETFs hold, ${isSample ? 'the sample has' : 'you have'} ${fmt.money(lc.value)} in ${t}, ${fmt.pct(lc.pct, 1)} of the money.` }),
        el('div', { class: 'sv-sub', text: 'Where it comes from' }),
        via.map(([k, val]) => el('div', { class: 'hold-row' }, el('span', { class: 'n', text: k === 'direct' ? 'Owned directly' : 'Through ' + k }),
          el('div', { class: 'hbar' }, el('i', { style: { width: (val / lc.value) * 100 + '%', background: k === 'direct' ? 'var(--amber)' : 'linear-gradient(90deg, var(--mood-1), var(--mood-2))' } })),
          el('span', { class: 'p', text: fmt.money(val, 2) }))));
    }
    return pad(...parts);
  }
  const TAB_FN = { overview: tOverview, earnings: tEarnings, insiders: tInsiders, analysts: tAnalysts, dividends: tDividends, peers: tPeers, holdings: tHoldings, news: tNews, stake: tStake };

  // ---------- a list of stocks ----------
  function openList(title, rows, opts = {}) {
    const n = rows.length, top = rows.slice(0, 60), col = opts.col;
    const table = el('table', { class: 'lv' }, el('thead', null, el('tr', null, ['#', 'Ticker', 'Company', 'Price', 'Today', col ? col[0] : 'YTD', 'Value'].map((x) => el('th', { text: x })))),
      el('tbody', null, top.map((r, i) => el('tr', { class: 'click', onclick: () => openSecurity(r.t) }, el('td', { class: 'zer', text: String(i + 1) }), el('td', null, el('b', { text: r.t })),
        el('td', { text: short(r.n) }), el('td', { text: '$' + fmt.price(r.price) }), el('td', { class: pos(r.chg), text: fmt.signedPct(r.chg) }),
        el('td', { text: col ? col[1](r) : fmt.signedPct(r.pytd, 1) }), el('td', { text: fmt.big(r.type === 'etf' ? r.aum || r.mcap : r.mcap, true) })))));
    show(el('section', { class: 'sec-view', role: 'dialog', 'aria-label': title },
      el('div', { class: 'sv-h' }, el('div', null, el('div', { class: 'sv-t sm', text: title }),
        el('div', { class: 'sv-n', text: `${fmt.int(n)} match${n === 1 ? '' : 'es'}` + (n > 60 ? ', showing the first 60' : '') + (opts.note ? ' · ' + opts.note : '') })),
      el('span', { class: 'sp' }), opts.href ? el('a', { class: 'dk-btn', href: opts.href, text: 'OPEN IN SCREENER →' }) : null, escBtn()),
      el('div', { class: 'sv-content fade' }, n ? table : emptyTab('Nothing matches today.'))));
  }

  // ---------- a comparison ----------
  async function openCompare(list) {
    const ts = [...new Set(list)].filter((t) => S.by[t]).slice(0, 6);
    if (ts.length < 2) { DK.message('Give two to six tickers, like AAPL VS MSFT.'); return; }
    const rows = ts.map((t) => S.by[t]), color = (i) => css(`--c${i + 1}`) || ['#EDE6D6', '#22d3ee', '#a78bfa', '#34d399', '#f472b6', '#60a5fa'][i];
    const chartBox = el('div', { class: 'sv-chart' }), periods = el('div', { class: 'sv-periods' }), verdict = el('p', { class: 'sv-say' }, 'Loading prices…');
    const M = [['Price', (r) => '$' + fmt.price(r.price)], ['Today', (r) => fmt.signedPct(r.chg)], ['YTD', (r) => fmt.signedPct(r.pytd, 1)], ['1 year', (r) => fmt.signedPct(r.py, 1)],
      ['Market value', (r) => fmt.big(r.type === 'etf' ? r.aum || r.mcap : r.mcap, true)], ['Forward P/E', (r) => fmt.num(r.fpe, 1)], ['Sales growth', (r) => fmt.signedPct(r.revg, 0)],
      ['Net margin', (r) => fmt.pct(r.npm, 1)], ['Beta (1Y)', (r) => fmt.num(r.beta, 2)], ['Volatility', (r) => fmt.pct(r.vol1m, 0)], ['RSI (14)', (r) => fmt.num(r.rsi, 0)],
      ['Dividend yield', (r) => fmt.pct(r.type === 'etf' ? r.yld : r.divy, 2)], ['Analysts (1 = buy)', (r) => (isNum(r.rec) ? fmt.num(r.rec, 1) : '–')]];
    const table = el('table', { class: 'lv cmp' }, el('thead', null, el('tr', null, el('th'), rows.map((r, i) => el('th', null, el('i', { class: 'key', style: { background: color(i) } }), r.t)))),
      el('tbody', null, M.map(([label, f]) => el('tr', null, el('td', { class: 'zer', text: label }), rows.map((r) => el('td', { text: f(r) }))))));
    const view = el('section', { class: 'sec-view', role: 'dialog', 'aria-label': 'Comparison' },
      el('div', { class: 'sv-h' }, el('div', null, el('div', { class: 'sv-t sm', text: ts.join(' vs ') }), el('div', { class: 'sv-n', text: 'Growth of $100, and the key numbers side by side' })), el('span', { class: 'sp' }),
        el('a', { class: 'dk-btn', href: 'compare.html?t=' + ts.join(','), text: 'FULL COMPARE →' }), escBtn()),
      el('div', { class: 'sv-b' }, el('div', { class: 'sv-main' }, verdict, periods, chartBox), el('div', { class: 'sv-side sv-scroll' }, table)));
    show(view);
    const H = await PW.hists(ts);
    if (node !== view) return;
    const ret = (t, n) => { const c = (H[t] && H[t].c) || [], z = c.slice(-n), a = z.find(isNum), b = [...z].reverse().find(isNum); return isNum(a) && isNum(b) ? (b / a - 1) * 100 : null; };
    const draw = (n) => {
      [...periods.children].forEach((x) => x.classList.toggle('on', +x.dataset.n === n));
      PW.lineChart(chartBox, { x: D.slice(-n), height: Math.max(220, Math.min(380, innerHeight - 430)), legend: true,
        series: ts.map((t, i) => { const c = ((H[t] && H[t].c) || []).slice(-n), b = c.find(isNum); return { name: t, values: c.map((x) => (isNum(x) && b ? (x / b) * 100 : null)), color: color(i) }; }),
        yFmt: (x) => '$' + fmt.num(x, 0), tipFmt: (x) => `$${fmt.num(x, 2)} (${fmt.signedPct(x - 100, 1)})` });
      const rs = ts.map((t) => [t, ret(t, n)]).filter(([, x]) => isNum(x)).sort((a, b) => b[1] - a[1]);
      const label = { 63: 'three months', 126: 'six months', 252: 'year', 504: 'two years' }[n] || 'period';
      const cheap = rows.filter((r) => r.fpe > 0).sort((a, b) => a.fpe - b.fpe);
      verdict.replaceChildren(rs.length > 1 ? el('b', { text: `Over the past ${label}, ${rs[0][0]} did best (${fmt.signedPct(rs[0][1], 1)}) and ${rs[rs.length - 1][0]} did worst (${fmt.signedPct(rs[rs.length - 1][1], 1)}).` }) : '',
        cheap.length > 1 ? ` On next year’s earnings ${cheap[0].t} is the cheapest (${fmt.num(cheap[0].fpe, 1)}×) and ${cheap[cheap.length - 1].t} the priciest (${fmt.num(cheap[cheap.length - 1].fpe, 1)}×).` : '');
    };
    periods.append(...[['3M', 63], ['6M', 126], ['1Y', 252], ['2Y', D.length]].map(([k, n]) => el('button', { type: 'button', 'data-n': String(n), onclick: () => draw(n), text: k })));
    draw(252);
  }

  // ---------- help ----------
  function openHelp(groups) {
    show(el('section', { class: 'sec-view', role: 'dialog', 'aria-label': 'Commands' },
      el('div', { class: 'sv-h' }, el('div', null, el('div', { class: 'sv-t sm', text: 'Commands' }), el('div', { class: 'sv-n', text: 'Type one and press Enter. Any ticker opens that security.' })), el('span', { class: 'sp' }), escBtn()),
      el('div', { class: 'sv-content sv-pad' }, groups.map(([head, list]) => [el('div', { class: 'sv-sub', text: head }), el('div', { class: 'help-grid' }, list.map(([c, d]) => el('div', null, el('b', { text: c }), el('span', { text: d }))))]),
        el('p', { class: 'pnl-note', text: 'Keys: / types a command · B story · T terminal · ← → step through the story · Esc closes · Ctrl+K searches everything.' }))));
  }

  return { openSecurity, openList, openCompare, openHelp, close, isOpen: () => !!node, grades };
};
