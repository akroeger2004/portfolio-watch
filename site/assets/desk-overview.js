/* The Desk's overviews: a full-width centrepiece above each layout's panels.
   MORNING: the market at a glance. PORTFOLIO: your money at a glance. MACRO: rates and the economy.
   Ink and ivory like the home page; gains and losses in the quiet green and coral. */
window.DESK_OVERVIEW = function (DK) {
  'use strict';
  const { el, svg, fmt, isNum, M, S, g, fg, cal, v, hist, lt, isSample, today, members, pos } = DK;
  const F = M.fred || {};
  const lastF = (id) => { const a = F[id]; return a && a.length ? a[a.length - 1][1] : null; };
  const atF = (id, date) => { let x = null; for (const [d, y] of F[id] || []) { if (d > date) break; x = y; } return x; };
  const cls = (x) => (isNum(x) ? (x > 0 ? 'pos' : x < 0 ? 'neg' : 'zer') : 'zer');

  // ---------- pieces ----------
  const stat = (label, value, sub, subCls, title) => el('div', { class: 'ov-stat', title: title || null },
    el('span', { class: 'ov-l', text: label }), el('b', { class: 'ov-v', text: value }), sub != null ? el('span', { class: 'ov-s ' + (subCls || ''), text: sub }) : null);
  const quote = (label, s, dp) => {
    const x = g[s];
    if (!x) return null;
    const n = stat(label, s === '^TNX' ? fmt.num(x.price, 2) + '%' : fmt.num(x.price, dp == null ? 2 : dp), fmt.signedPct(x.chg), cls(s === '^VIX' ? -x.chg : x.chg));
    n.classList.add('ov-live'); n.title = `Open ${label} as a live chart`; n.addEventListener('click', () => PW.live(s, { name: label }));
    return n;
  };
  const head = (eyebrow, title, deck) => el('div', { class: 'ov-head' }, el('div', { class: 'ov-eye', text: eyebrow }), el('h2', { class: 'ov-title', text: title }), deck ? el('p', { class: 'ov-deck' }, deck) : null);

  // a full-width line chart: ivory lines on hairlines, with a hover readout
  function chart(series, dates, opts = {}) {
    const Wv = 1000, Hv = opts.h || 220, pad = 10;
    const all = series.flatMap((s) => s.v.filter(isNum));
    const box = el('div', { class: 'ov-chart' });
    if (all.length < 2) return box;
    let lo = Math.min(...all), hi = Math.max(...all);
    const sp = (hi - lo) * 0.08 || 1; lo -= sp; hi += sp;
    const n = Math.max(...series.map((s) => s.v.length));
    const X = (i) => (i / (n - 1)) * Wv, Y = (y) => pad + (1 - (y - lo) / (hi - lo)) * (Hv - 2 * pad);
    const node = svg('svg', { viewBox: `0 0 ${Wv} ${Hv}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': opts.label || 'Chart' });
    [0.25, 0.5, 0.75].forEach((f) => node.append(svg('line', { x1: 0, x2: Wv, y1: pad + f * (Hv - 2 * pad), y2: pad + f * (Hv - 2 * pad), class: 'ov-grid' })));
    if (isNum(opts.zero) && opts.zero > lo && opts.zero < hi) node.append(svg('line', { x1: 0, x2: Wv, y1: Y(opts.zero), y2: Y(opts.zero), class: 'ov-zero' }));
    series.forEach((s) => {
      const pts = s.v.map((y, i) => (isNum(y) ? `${X(i).toFixed(1)} ${Y(y).toFixed(1)}` : null)).filter(Boolean);
      if (pts.length < 2) return;
      const d = 'M' + pts.join('L');
      if (s.area) node.append(svg('path', { d: `${d}L${Wv} ${Hv}L0 ${Hv}Z`, class: 'ov-area' }));
      node.append(svg('path', { d, class: 'ov-line' + (s.cls ? ' ' + s.cls : ''), 'vector-effect': 'non-scaling-stroke' }));
    });
    const yl = el('div', { class: 'ov-yl' }, el('span', { text: opts.yFmt ? opts.yFmt(hi - sp) : fmt.num(hi - sp, 0) }), el('span', { text: opts.yFmt ? opts.yFmt(lo + sp) : fmt.num(lo + sp, 0) }));
    const pick = [0, Math.floor((dates.length - 1) / 2), dates.length - 1].map((i) => dates[i]).filter(Boolean);
    const xl = el('div', { class: 'ov-xl' }, pick.map((d) => el('span', { text: fmt.date(d, { month: 'short', day: 'numeric', year: '2-digit' }) })));
    const cross = el('div', { class: 'ov-cross', hidden: true }), tip = el('div', { class: 'ov-tip', hidden: true });
    const legend = series.some((s) => s.name) ? el('div', { class: 'ov-legend' }, series.filter((s) => s.name).map((s) => el('span', { class: 'lg ' + (s.cls || '') }, el('i'), s.name))) : null;
    const plot = el('div', { class: 'ov-plot', style: { height: Hv + 'px' } }, node, cross, tip, yl);
    plot.addEventListener('pointermove', (e) => {
      const r = node.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), i = Math.round(f * (n - 1));
      cross.hidden = tip.hidden = false;
      cross.style.left = (i / (n - 1)) * r.width + 'px';
      tip.replaceChildren(el('b', { text: dates[i] ? fmt.date(dates[i]) : '' }), ...series.map((s) => (isNum(s.v[i]) ? el('span', { class: s.cls || '', text: `${s.name ? s.name + ' ' : ''}${opts.tipFmt ? opts.tipFmt(s.v[i]) : fmt.num(s.v[i], 2)}` }) : null)));
      tip.style.left = Math.min(r.width - 170, Math.max(0, f * r.width + 12)) + 'px';
    });
    plot.addEventListener('pointerleave', () => { cross.hidden = tip.hidden = true; });
    box.append(...[legend, plot, xl].filter(Boolean));
    return box;
  }

  // a proportional strip: segments sized by share, labelled when there's room
  function strip(title, parts, note) {
    const total = parts.reduce((a, p) => a + Math.max(0, p.w), 0) || 1;
    return el('div', { class: 'ov-strip' }, el('div', { class: 'ov-sh' }, el('span', { text: title }), note ? el('em', { text: note }) : null),
      el('div', { class: 'ov-bar' }, parts.map((p, i) => {
        const pct = (Math.max(0, p.w) / total) * 100;
        const o = Math.max(0.26, 0.9 - i * 0.075);  // each segment a step darker, like engraved shading
        const node = el(p.href ? 'a' : 'div', { class: 'ov-seg ' + (p.cls || '') + (o < 0.5 ? ' lt' : ''), href: p.href || null, style: { flexBasis: pct + '%' }, title: `${p.label}: ${p.tip || fmt.pct(pct, 1)}` },
          pct > 7 ? el('span', { class: 'sl', text: p.label }) : null, pct > 7 ? el('span', { class: 'sv', text: p.sub || fmt.pct(pct, 0) }) : null);
        node.style.setProperty('--o', (o * 100).toFixed(0) + '%');
        return node;
      })));
  }

  // ---------- MORNING: the market ----------
  function market() {
    const spx = g['^GSPC'], c = spx ? spx.chg : 0;
    const secs = (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => b.chg - a.chg);
    const best = secs[0], worst = secs[secs.length - 1];
    const verb = c <= -1.5 ? 'Stocks tumbled' : c <= -0.6 ? 'Stocks slid' : c < -0.15 ? 'Stocks dipped' : c < 0.15 ? 'Stocks barely moved' : c < 0.6 ? 'Stocks edged up' : c < 1.5 ? 'Stocks rose' : 'Stocks rallied';
    const lead = c < 0 ? worst : best;
    const title = `${verb}${lead ? `; ${lead.name.toLowerCase()} ${c < 0 ? 'led the retreat' : 'led the way'}` : ''}.`;
    const up = members.filter((r) => r.chg > 0).length, down = members.filter((r) => r.chg < 0).length, flat = members.length - up - down;
    const deck = el('span', null, `The S&P 500 ${c < 0 ? 'fell' : 'rose'} `, el('b', { class: cls(c), text: fmt.signedPct(c) }), ` to ${spx ? fmt.num(spx.price, 2) : '–'}. `,
      `${up} of its ${members.length} stocks rose. `, fg ? `Fear & Greed reads ${Math.round(fg.score)}, ${fg.rating}.` : '');
    const dates = (M.spy && M.spy.dates) || [], cs = (M.spy && M.spy.c) || [], k0 = Math.max(0, cs.length - 127);
    const sectorCells = el('div', { class: 'ov-cells' }, spx ? el('div', { class: 'ov-cell ref ' + cls(c), title: 'The index, for reference' }, el('span', { text: 'S&P 500' }), el('b', { text: fmt.signedPct(c) })) : null, secs.map((x) => el('a', { class: 'ov-cell ' + cls(x.chg), href: '#', onclick: (e) => { e.preventDefault(); DK.setLink && DK.setLink(x.name); }, title: `${x.name}: ${fmt.signedPct(x.chg)} today` },
      el('span', { text: (DK.SHORT && DK.SHORT[x.name]) || x.name }), el('b', { text: fmt.signedPct(x.chg) }), el('i', { style: { width: Math.min(100, Math.abs(x.chg) * 40) + '%' } }))));
    return el('div', { class: 'ov-grid ov-market' },
      el('div', { class: 'ov-a' }, head(`${fmt.date(S.asof, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()} · ${S.intraday ? 'INTRADAY' : 'CLOSE'}`, title, deck),
        el('div', { class: 'ov-stats' }, quote('S&P 500', '^GSPC'), quote('Nasdaq', '^IXIC'), quote('Dow', '^DJI', 0), quote('Russell 2000', '^RUT'), quote('VIX', '^VIX'), quote('10Y yield', '^TNX'),
          fg ? stat('Fear & Greed', String(Math.round(fg.score)), fg.rating, fg.score < 45 ? 'neg' : fg.score > 55 ? 'pos' : 'zer') : null)),
      el('div', { class: 'ov-b' }, el('div', { class: 'ov-sh' }, el('span', { text: 'S&P 500 · SIX MONTHS' }), el('em', { text: cs.length > k0 && isNum(cs[k0]) ? `${fmt.signedPct((cs[cs.length - 1] / cs[k0] - 1) * 100, 1)} over the stretch` : '' })),
        chart([{ v: cs.slice(k0), area: true }], dates.slice(k0), { h: 210, label: 'S&P 500 over six months', yFmt: (x) => fmt.num(x, 0), tipFmt: (x) => fmt.num(x, 2) })),
      el('div', { class: 'ov-c' },
        strip('BREADTH · S&P 500', [{ label: 'Up', w: up, sub: String(up), cls: 'up' }, { label: 'Flat', w: flat, sub: String(flat), cls: 'flat' }, { label: 'Down', w: down, sub: String(down), cls: 'down' }], `${fmt.pct((up / (members.length || 1)) * 100, 0)} rose`),
        el('div', { class: 'ov-sh' }, el('span', { text: 'SECTORS · TODAY' }), el('em', { text: 'click one to link the panels' })), sectorCells));
  }

  // ---------- PORTFOLIO: your money ----------
  function portfolio() {
    if (!v) {
      return el('div', { class: 'ov-grid ov-empty' }, head('YOUR PORTFOLIO', 'No portfolio in this browser yet.',
        el('span', null, 'Import your holdings or try the made-up sample portfolio; everything stays in this browser. ', el('a', { href: 'portfolio.html#sample-desk', text: 'Load the sample →' }), ' ', el('a', { href: 'portfolio.html', text: 'Add your own →' }))));
    }
    const mover = v.rows.filter((r) => isNum(r.day)).sort((a, b) => Math.abs(b.day) - Math.abs(a.day))[0];
    const deck = el('span', null, `${v.day < 0 ? 'Down' : 'Up'} `, el('b', { class: cls(v.day), text: `${fmt.money(Math.abs(v.day), 0)} (${fmt.signedPct(v.dayPct)})` }), ' today',
      mover ? `; ${mover.s} moved it most (${fmt.signedMoney(mover.day, 0)}).` : '.',
      hist && isNum(hist.ret) ? [' ', `${hist.from ? 'Since ' + fmt.date(hist.from, { month: 'long', year: 'numeric' }) : 'Over the past year'} you are `, el('b', { class: cls(hist.ret), text: fmt.signedPct(hist.ret, 1) }), ' against ', el('b', { class: cls(hist.spyRet), text: fmt.signedPct(hist.spyRet, 1) }), ' for the S&P 500.'] : null);
    const stats = el('div', { class: 'ov-stats' },
      stat('Today', fmt.signedMoney(v.day, 0), fmt.signedPct(v.dayPct), cls(v.day)),
      isNum(v.gain) ? stat('Gain on cost', fmt.signedMoney(v.gain, 0), fmt.signedPct(v.gainPct, 1), cls(v.gain), `Cost ${fmt.money(v.cost, 0)}`) : null,
      isNum(v.depGain) ? stat('vs deposited', fmt.signedMoney(v.depGain, 0), `${fmt.signedPct(v.depGainPct, 1)} on ${fmt.money(v.deposits, 0)}`, cls(v.depGain)) : null,
      hist && isNum(hist.ret) ? stat(hist.from ? 'Since start' : 'Past year', fmt.signedPct(hist.ret, 1), `S&P 500 ${fmt.signedPct(hist.spyRet, 1)}`, cls(hist.ret - hist.spyRet)) : null,
      hist && isNum(hist.vol) ? stat('Volatility', fmt.pct(hist.vol, 1), `S&P 500 ${fmt.pct(hist.spyVol, 1)}`, 'zer', 'Yearly volatility of daily returns') : null,
      hist && isNum(hist.mdd) ? stat('Worst drop', fmt.pct(hist.mdd, 1), `S&P 500 ${fmt.pct(hist.spyMdd, 1)}`, 'zer', 'Largest fall from a high') : null,
      hist && isNum(hist.beta) ? stat('Beta', fmt.num(hist.beta, 2), hist.beta > 1.1 ? 'swings more than the market' : hist.beta < 0.9 ? 'steadier than the market' : 'moves with the market', 'zer') : null,
      stat('Cash · positions', `${fmt.money(v.cash, 0)} · ${v.rows.length}`, `${fmt.pct((v.cash / v.total) * 100, 1)} cash${lt ? `, ${lt.companies.length} companies inside` : ''}`, 'zer'));
    stats.classList.add('ov-stats-4');
    const holdings = v.rows.filter((r) => r.value > 0).map((r) => ({ label: r.s, w: r.value, sub: fmt.pct(r.weight, 0), href: 'stock.html?t=' + encodeURIComponent(r.s), tip: `${fmt.money(r.value, 0)} · ${fmt.pct(r.weight, 1)}` }));
    if (v.cash > 0) holdings.push({ label: 'Cash', w: v.cash, sub: fmt.pct((v.cash / v.total) * 100, 0), cls: 'cash' });
    const sectors = lt && lt.sectors ? lt.sectors.slice(0, 9).map((x) => ({ label: (DK.SHORT && DK.SHORT[x.name]) || x.name, w: x.value, sub: fmt.pct(x.pct, 0), tip: `${fmt.pct(x.pct, 1)}${isNum(x.sp500) ? ` · S&P 500 ${fmt.pct(x.sp500, 1)}` : ''}` })) : null;
    return el('div', { class: 'ov-grid ov-port' },
      el('div', { class: 'ov-a' },
        el('div', { class: 'ov-eye', text: isSample ? 'SAMPLE PORTFOLIO · MADE-UP HOLDINGS, LIVE PRICES' : `YOUR PORTFOLIO · ${fmt.date(S.asof, { month: 'short', day: 'numeric' }).toUpperCase()} ${S.intraday ? 'INTRADAY' : 'CLOSE'}` }),
        el('div', { class: 'ov-total' }, el('b', { text: fmt.money(v.total, 2) }), el('span', { class: cls(v.day), text: `${fmt.signedMoney(v.day, 0)} · ${fmt.signedPct(v.dayPct)}` })),
        el('p', { class: 'ov-deck' }, deck), stats),
      el('div', { class: 'ov-b' }, el('div', { class: 'ov-sh' }, el('span', { text: hist && hist.from ? 'YOUR VALUE vs THE S&P 500 · SINCE YOU STARTED' : 'YOUR VALUE vs THE S&P 500 · PAST YEAR' }), el('em', { text: 'S&P 500 scaled to the same start' })),
        hist ? chart([{ name: isSample ? 'Sample' : 'You', v: hist.values, area: true }, { name: 'S&P 500', v: hist.spy, cls: 'alt' }], hist.dates, { h: 210, label: 'Portfolio against the S&P 500', yFmt: (x) => fmt.money(x, 0), tipFmt: (x) => fmt.money(x, 0) }) : el('p', { class: 'ov-deck', text: 'History is not available for these holdings.' })),
      el('div', { class: 'ov-c' }, strip('HOLDINGS', holdings, `${v.rows.length} positions`), sectors ? strip('SECTORS · YOUR ETFS LOOKED THROUGH', sectors) : null,
        lt ? el('div', { class: 'ov-top' }, el('div', { class: 'ov-sh' }, el('span', { text: 'YOUR BIGGEST COMPANIES, COUNTING ETFS' })),
          lt.companies.slice(0, 6).map((x) => el('a', { class: 'ov-tr', href: 'stock.html?t=' + encodeURIComponent(x.s) }, el('b', { text: x.s }), el('i', { style: { width: Math.min(100, x.pct * 4) + '%' } }), el('span', { text: fmt.pct(x.pct, 1) })))) : null));
  }

  // ---------- MACRO: rates and the economy ----------
  function macro() {
    const ten = lastF('DGS10'), two = lastF('DGS2'), spread = isNum(ten) && isNum(two) ? Math.round((ten - two) * 100) : null;
    const ago = PW.addDays(today, -30), tenAgo = atF('DGS10', ago), bp = isNum(ten) && isNum(tenAgo) ? Math.round((ten - tenAgo) * 100) : null;
    const title = isNum(ten) ? `The 10-year yields ${fmt.num(ten, 2)}%; ${spread == null ? '' : spread < 0 ? `the curve is inverted by ${-spread} bp` : `${spread} bp above the 2‑year`}.` : 'Rates and the economy.';
    const deck = el('span', null, bp != null ? `Up ${bp} bp in a month. `.replace('Up -', 'Down ') : '', isNum(lastF('DFF')) ? `Fed funds sit at ${fmt.num(lastF('DFF'), 2)}%. ` : '',
      isNum(lastF('BAMLH0A0HYM2')) ? `Junk bonds pay ${fmt.num(lastF('BAMLH0A0HYM2'), 2)} points over Treasuries.` : '');
    const ids = M.curveIds || [], LAB = { DGS1MO: '1M', DGS3MO: '3M', DGS6MO: '6M', DGS1: '1Y', DGS2: '2Y', DGS5: '5Y', DGS10: '10Y', DGS30: '30Y' };
    const now = DK.curveAt ? DK.curveAt(today) : [], then = DK.curveAt ? DK.curveAt(ago) : [];
    const tenSeries = (F.DGS10 || []).slice(-260);
    const ev = cal ? cal.econ.filter((e) => e.date >= today && cal.types[e.type]).slice(0, 4) : [];
    const days = (d) => Math.round((new Date(d + 'T12:00:00Z') - new Date(today + 'T12:00:00Z')) / 864e5);
    const eco = (M.economy || []).filter((e) => e.points && e.points.length).slice(0, 6);
    const ecoFmt = (e, x) => (e.id === 'PAYEMS' ? (x >= 0 ? '+' : '') + fmt.num(x, 0) + 'K' : e.id === 'ICSA' ? fmt.num(x, 0) + 'K' : e.id === 'UMCSENT' ? fmt.num(x, 1) : fmt.num(x, 2) + '%');
    return el('div', { class: 'ov-grid ov-macro' },
      el('div', { class: 'ov-a' }, head('RATES, THE DOLLAR AND THE ECONOMY', title, deck),
        el('div', { class: 'ov-stats' },
          isNum(ten) ? stat('10-year', fmt.num(ten, 2) + '%', bp == null ? null : `${bp > 0 ? '+' : ''}${bp} bp in a month`, bp > 0 ? 'neg' : bp < 0 ? 'pos' : 'zer') : null,
          isNum(two) ? stat('2-year', fmt.num(two, 2) + '%') : null,
          spread != null ? stat('10Y − 2Y', `${spread > 0 ? '+' : ''}${spread} bp`, spread < 0 ? 'inverted' : 'normal', spread < 0 ? 'neg' : 'zer') : null,
          isNum(lastF('DFF')) ? stat('Fed funds', fmt.num(lastF('DFF'), 2) + '%') : null,
          quote('Dollar index', 'DX-Y.NYB'), quote('Oil', 'CL=F'), quote('Gold', 'GC=F', 0), quote('VIX', '^VIX'))),
      el('div', { class: 'ov-b ov-two' },
        el('div', null, el('div', { class: 'ov-sh' }, el('span', { text: 'THE YIELD CURVE' }), el('em', { text: 'today, and a month ago (dashed)' })),
          chart([{ v: then, cls: 'alt' }, { v: now, area: false }], ids.map(() => null), { h: 180, label: 'Treasury yield curve', yFmt: (x) => fmt.num(x, 2) + '%', tipFmt: (x) => fmt.num(x, 2) + '%' }),
          el('div', { class: 'ov-xl ov-xl-even' }, ids.map((id) => el('span', { text: LAB[id] || id })))),
        el('div', null, el('div', { class: 'ov-sh' }, el('span', { text: '10-YEAR YIELD · ONE YEAR' })),
          chart([{ v: tenSeries.map((x) => x[1]), area: true }], tenSeries.map((x) => x[0]), { h: 180, label: '10-year yield over a year', yFmt: (x) => fmt.num(x, 1) + '%', tipFmt: (x) => fmt.num(x, 2) + '%' }))),
      el('div', { class: 'ov-c' },
        el('div', { class: 'ov-sh' }, el('span', { text: 'NEXT RELEASES' })),
        el('div', { class: 'ov-next' }, ev.map((e) => el('div', { class: 'ov-ev' }, el('b', { text: days(e.date) <= 0 ? 'today' : `${days(e.date)}d` }), el('span', { text: cal.types[e.type].name }), el('em', { text: fmt.date(e.date, { month: 'short', day: 'numeric' }) })))),
        el('div', { class: 'ov-sh' }, el('span', { text: 'LATEST READINGS' })),
        el('div', { class: 'ov-eco' }, eco.map((e) => { const p = e.points[e.points.length - 1]; return el('div', null, el('span', { text: e.name }), el('b', { text: ecoFmt(e, p[1]) }), el('em', { text: fmt.date(p[0], { month: 'short', year: 'numeric' }) })); }))));
  }

  function build(name) {
    let node;
    try { node = name === 'PORTFOLIO' ? portfolio() : name === 'MACRO' ? macro() : market(); } catch (e) { console.error(e); node = el('div', { class: 'ov-grid' }, head('OVERVIEW', 'This overview could not load.', null)); }
    const sec = el('section', { class: 'ov', 'aria-label': 'Overview' }, node);
    requestAnimationFrame(() => sec.querySelectorAll('.ov-v, .ov-total b').forEach((n) => PW.countUp(n)));
    return sec;
  }
  return { build };
};
