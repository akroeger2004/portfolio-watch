/* The Desk (desk.html): one full-screen place to read the market. Story mode tells the day in seven
   chapters while one chart morphs beside the text; terminal mode is a workspace of panels driven by
   a command line. A moving background reacts to volatility and the market's mood. */
(async () => {
  'use strict';
  const { el, svg, fmt, isNum } = PW;
  document.documentElement.dataset.theme = 'dark';
  document.body.classList.add('desk');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- boot sequence while the data loads ----------
  const boot = el('div', { class: 'desk-boot', style: { position: 'fixed', inset: '0', zIndex: '80', background: '#04070d', display: 'grid', placeItems: 'center', fontFamily: 'var(--font-mono)', color: '#7b8ca5', fontSize: '13px', transition: 'opacity .5s' } });
  const bootLines = el('div', { style: { minWidth: '320px' } });
  boot.append(el('div', null, el('div', { style: { color: '#ffb020', fontWeight: '700', letterSpacing: '.14em', marginBottom: '14px' }, text: 'PORTFOLIO WATCH · DESK' }), bootLines));
  document.body.append(boot);
  const say = (t) => bootLines.append(el('div', { text: '› ' + t }));
  say('connecting to the latest close…');
  const t0 = Date.now();
  const [S, M, fg, cal, ch, D, idx] = await Promise.all([PW.screener(), PW.json('market.json'), PW.optional('feargreed.json'), PW.optional('calendar.json'),
    PW.optional('changes.json'), PW.dates(), PW.optional('indexes.json')]);
  say(`${fmt.int(S.rows.length)} symbols loaded`);
  const pst = await PF.prime(S).catch(() => null);
  const v = pst && pst.v, lt = pst && pst.lt;
  const isSample = !!(v && (PF.load() || {}).sample);  // the made-up sample portfolio is always labelled
  say(v ? `portfolio: ${v.rows.length} holdings, ${fmt.money(v.total, 0)}` : 'no portfolio in this browser: showing the market');
  say('ready.');
  const today = (cal && cal.today) || PW.todayISO();
  const g = Object.fromEntries(M.gauges.map((x) => [x.s, x]));
  const sp = S.rows.filter((r) => (r.idx || '').includes('S') && isNum(r.chg)).sort((a, b) => a.chg - b.chg);
  const css = PW.css;
  const pos = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : 'zer');
  const short = (n) => (n || '').replace(/,? (Inc\.?|Corporation|Corp\.?|Co\.?|Company|Ltd\.?|plc|Holdings|Group)( .*)?$/i, '').replace(/ \(The\)$/, '');

  // ---------- the living background ----------
  const canvas = el('canvas', { id: 'flow', 'aria-hidden': 'true' });
  document.body.prepend(canvas);
  flowField(canvas);

  // ---------- status strip ----------
  const modeBtns = { brief: el('button', { type: 'button', onclick: () => setMode('brief'), text: 'BRIEF' }), term: el('button', { type: 'button', onclick: () => setMode('term'), text: 'TERMINAL' }) };
  const pillBg = el('span', { class: 'pill-bg' });
  const clock = el('span', { class: 'dk-clock' });
  const fgName = fg ? `${fg.rating} · ${Math.round(fg.score)}` : 'mood n/a';
  document.body.append(el('header', { class: 'desk-top' },
    el('a', { class: 'dk-brand', href: 'index.html', title: 'Portfolio Watch home' }, PW.logo(), el('span', { text: 'PORTFOLIO WATCH' })),
    clock,
    el('div', { class: 'dk-mode', role: 'tablist' }, pillBg, modeBtns.brief, modeBtns.term),
    el('div', { class: 'dk-right' },
      el('a', { class: 'dk-mood dk-hide-sm', href: 'market.html#fear-greed', title: 'CNN Fear & Greed Index' }, el('i'), el('span', { text: fgName.toUpperCase() })),
      el('a', { class: 'dk-btn dk-hide-sm', href: 'index.html', text: 'CLASSIC VIEW' }),
      el('button', { class: 'dk-btn claude', type: 'button', onclick: () => PW.ask(), title: 'Copy this view and open Claude' }, PW.icon('claude', 13, '#fff'), el('span', { class: 'dk-hide-sm', text: 'ASK CLAUDE' })))));
  const tick = () => {
    const now = new Date();
    const et = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short' }).formatToParts(now);
    const get = (t) => (et.find((x) => x.type === t) || {}).value;
    const h = +get('hour') % 24, m = +get('minute'), wd = get('weekday');
    const open = !['Sat', 'Sun'].includes(wd) && (h * 60 + m) >= 570 && (h * 60 + m) < 960;
    clock.replaceChildren(el('b', { text: `${get('hour')}:${get('minute')}:${get('second')} ET` }), ` · ${wd.toUpperCase()} · `,
      el('span', { style: { color: open ? 'var(--pos)' : 'var(--dim)' }, text: open ? '● MARKET OPEN' : '● MARKET CLOSED' }), el('span', { class: 'dk-asof', text: ` · DATA AS OF ${S.asof} CLOSE` }));
  };
  tick();
  setInterval(tick, 1000);

  // ---------- story mode ----------
  const story = el('section', { class: 'desk-story', 'aria-label': 'The day as a story' });
  const text = el('div', { class: 'st-text' });
  const stage = el('div', { class: 'st-stage' });
  story.append(text, stage);
  document.body.append(story);
  const W = 900, H = 640;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'S&P 500 companies as dots' });
  stage.append(root);
  const layer = (name) => { const gEl = svg('g', { class: 'layer', opacity: '0', 'data-layer': name }); root.append(gEl); return gEl; };
  const L = { line: layer('line'), axis: layer('axis'), sectors: layer('sectors'), movers: layer('movers'), gauge: layer('gauge'), yours: layer('yours'), next: layer('next') };
  const dotsG = svg('g');
  root.insertBefore(dotsG, L.sectors);
  const dots = sp.map((r, i) => {
    const c = svg('circle', { class: 'dot', r: 4, cx: 0, cy: 0 });
    c.style.transitionDelay = reduce ? '0ms' : `${(i % 40) * 9}ms`;
    c._r = r;
    c.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow('Today', fmt.signedPct(r.chg)), PW.tipRow('Sector', r.sec || '–'),
      expo.has(r.t) ? PW.tipRow(v ? 'Your money in it' : 'Index weight', v ? fmt.money(expo.get(r.t)) : fmt.pct(expo.get(r.t), 2)) : null));
    c.addEventListener('pointerleave', PW.untip);
    c.addEventListener('click', () => openSecurity(r.t));
    dotsG.append(c);
    return c;
  });
  const place = (c, x, y, s = 1, fill, op = 1) => {
    c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(2)})`;
    if (fill) c.style.fill = fill;
    c.style.opacity = String(op);
  };
  const heat = (x) => {  // vivid red / slate / green that reads on the dark background
    const t = Math.max(-1, Math.min(1, (isNum(x) ? x : 0) / 3)), mid = [70, 84, 108], to = t < 0 ? [255, 77, 90] : [24, 214, 132], a = Math.abs(t);
    return `rgb(${mid.map((c, k) => Math.round(c + (to[k] - c) * a)).join(',')})`;
  };

  // exposure: your dollars per company, or the S&P 500 weight when there is no portfolio
  const expo = new Map();
  if (lt) lt.companies.forEach((c) => expo.set(c.s, c.value));
  else Object.entries((idx && idx.sp500) || {}).forEach(([s, w]) => expo.set(s, w));

  // geometry for each state
  const X = (c) => 70 + ((Math.max(-6, Math.min(6, c)) + 6) / 12) * (W - 140);
  const spy = (M.spy && M.spy.c ? M.spy.c.filter(isNum) : []).slice(-127);
  const lineY = (() => {
    if (spy.length < 2) return () => H / 2;
    const lo = Math.min(...spy), hi = Math.max(...spy);
    return (t) => { const f = t * (spy.length - 1), i = Math.floor(f), k = f - i; const val = spy[i] + (spy[Math.min(i + 1, spy.length - 1)] - spy[i]) * k; return 520 - ((val - lo) / (hi - lo || 1)) * 380; };
  })();
  // the line layer: the S&P 500's last six months
  if (spy.length > 2) {
    const pts = spy.map((_, i) => [70 + (i / (spy.length - 1)) * (W - 140), lineY(i / (spy.length - 1))]);
    const d = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');
    L.line.append(svg('path', { d: d + `L${W - 70} 560L70 560Z`, fill: css('--mood-1'), opacity: '.08' }),
      svg('path', { d, fill: 'none', stroke: css('--mood-2'), 'stroke-width': 2.5, 'stroke-linejoin': 'round', opacity: '.9' }),
      svg('text', { x: 70, y: 600, text: 'S&P 500 · LAST 6 MONTHS' }),
      svg('circle', { cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 6, fill: '#fff' }),
      svg('text', { class: 'big', x: pts[pts.length - 1][0] - 14, y: pts[pts.length - 1][1] > pts[Math.max(0, pts.length - 8)][1] ? pts[pts.length - 1][1] + 44 : pts[pts.length - 1][1] - 22,
        'text-anchor': 'end', 'font-size': 30, text: fmt.num(g['^GSPC'] ? g['^GSPC'].price : spy[spy.length - 1], 0) }));
  }
  // the axis for the swarm
  [-6, -4, -2, 0, 2, 4, 6].forEach((t) => L.axis.append(svg('line', { class: 'axis', x1: X(t), x2: X(t), y1: 80, y2: 580, opacity: t === 0 ? '1' : '.4' }),
    svg('text', { x: X(t), y: 604, 'text-anchor': 'middle', text: (t > 0 ? '+' : '') + t + '%' })));
  L.axis.append(svg('text', { x: X(-6), y: 66, text: '◀ FELL' }), svg('text', { x: X(6), y: 66, 'text-anchor': 'end', text: 'ROSE ▶' }));

  const STATES = {};
  STATES.line = () => dots.forEach((c, i) => { const t = i / (dots.length - 1); place(c, 70 + t * (W - 140), lineY(t), 0.55, css('--mood-2'), 0.9); });
  STATES.swarm = () => {
    const bins = new Map();
    dots.forEach((c) => {
      const x = X(c._r.chg), b = Math.round(x / 9);
      const k = bins.get(b) || 0;
      bins.set(b, k + 1);
      const off = Math.ceil(k / 2) * 9 * (k % 2 ? -1 : 1);
      place(c, b * 9, 330 + Math.max(-250, Math.min(250, off)), 1, heat(c._r.chg), 1);
    });
  };
  const secOrder = (() => {  // the SPDR sector funds, as on the Today page; the dots are the companies inside each sector
    const etf = (M.sectors || []).filter((x) => isNum(x.chg)).map((x) => ({ k: x.name, avg: x.chg, etf: x.etf }));
    if (etf.length) return etf.sort((a, b) => b.avg - a.avg);
    const m = new Map();
    sp.forEach((r) => { const k = r.sec || 'Other'; const a = m.get(k) || []; a.push(r.chg); m.set(k, a); });
    return [...m.entries()].map(([k, a]) => ({ k, avg: a.reduce((x, y) => x + y, 0) / a.length })).sort((a, b) => b.avg - a.avg);
  })();
  const SHORT = { 'Technology': 'Tech', 'Healthcare': 'Health', 'Financial Services': 'Financials', 'Consumer Cyclical': 'Cons. cyc.', 'Communication Services': 'Comm.',
    'Industrials': 'Industrials', 'Consumer Defensive': 'Staples', 'Energy': 'Energy', 'Utilities': 'Utilities', 'Real Estate': 'Real est.', 'Basic Materials': 'Materials' };
  const colX = (i) => 70 + ((i + 0.5) / secOrder.length) * (W - 140);
  const Yc = (c) => 330 - (Math.max(-6, Math.min(6, c)) / 6) * 230;
  secOrder.forEach((s, i) => {  // names alternate between two rows so they never collide
    L.sectors.append(...[svg('text', { class: 'lab', x: colX(i), y: i % 2 ? 630 : 610, 'text-anchor': 'middle', 'font-size': 11.5, text: SHORT[s.k] || s.k }),
      svg('text', { x: colX(i), y: 74, 'text-anchor': 'middle', 'font-size': 11.5, style: `fill:${s.avg >= 0 ? '#22d88a' : '#ff5f62'};font-weight:600`, text: fmt.signedPct(s.avg, 1) }),
      s.etf ? svg('text', { x: colX(i), y: 56, 'text-anchor': 'middle', 'font-size': 10, text: s.etf }) : null].filter(Boolean));
  });
  L.sectors.append(svg('line', { class: 'axis', x1: 70, x2: W - 70, y1: Yc(0), y2: Yc(0) }));
  STATES.sectors = (hl) => {
    const bins = new Map();
    dots.forEach((c) => {
      const i = secOrder.findIndex((s) => s.k === (c._r.sec || 'Other'));
      if (i < 0) { place(c, W / 2, 330, 0.2, null, 0); return; }
      const y = Yc(c._r.chg), b = `${i}:${Math.round(y / 8)}`;
      const k = bins.get(b) || 0;
      bins.set(b, k + 1);
      const off = Math.ceil(k / 2) * 8 * (k % 2 ? -1 : 1);
      const big = hl && hl.has(c._r.t);
      place(c, colX(i) + Math.max(-30, Math.min(30, off)), y, big ? 2.6 : 1, heat(c._r.chg), hl ? (big ? 1 : 0.18) : 1);
    });
  };
  const top = sp.slice(-5).reverse(), bottom = sp.slice(0, 5);
  const movers = new Set(top.concat(bottom).map((r) => r.t));
  const dotOf = Object.fromEntries(dots.map((c) => [c._r.t, c]));
  const mx = (i) => 150 + i * ((W - 300) / 4);
  L.movers.append(svg('text', { x: W / 2, y: 84, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:#22d88a;letter-spacing:.16em;font-weight:600', text: 'BIGGEST GAINERS' }),
    svg('text', { x: W / 2, y: 448, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:#ff5f62;letter-spacing:.16em;font-weight:600', text: 'BIGGEST DECLINERS' }));
  [[top, 136], [bottom, 500]].forEach(([list, y]) => list.forEach((r, i) => {
    L.movers.append(svg('text', { class: 'lab', x: mx(i), y: y + 44, 'text-anchor': 'middle', 'font-size': 15, text: r.t }),
      svg('text', { x: mx(i), y: y + 62, 'text-anchor': 'middle', 'font-size': 12, style: `fill:${r.chg >= 0 ? '#22d88a' : '#ff5f62'};font-weight:600`, text: fmt.signedPct(r.chg, 1) }));
  }));
  STATES.movers = () => {
    const bins = new Map();
    dots.forEach((c) => {
      const r = c._r;
      if (movers.has(r.t)) return;
      const b = Math.round(X(r.chg) / 7), k = bins.get(b) || 0;
      bins.set(b, k + 1);
      place(c, b * 7, 330 + Math.max(-70, Math.min(70, Math.ceil(k / 2) * 5 * (k % 2 ? -1 : 1))), 0.7, heat(r.chg), 0.28);
    });
    top.forEach((r, i) => place(dotOf[r.t], mx(i), 136, 3.2, heat(r.chg), 1));
    bottom.forEach((r, i) => place(dotOf[r.t], mx(i), 500, 3.2, heat(r.chg), 1));
  };
  STATES.mood = () => dots.forEach((c) => { const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(c.style.transform) || [0, 450, 330]; place(c, +m[1], +m[2], 0.6, c.style.fill, 0.06); });
  // the gauge layer
  if (fg) {
    const cx = W / 2, cy = 420, R = 230;
    const pt = (s, r) => { const a = Math.PI * (1 - s / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
    [[0, 25, '#ff5f62'], [25, 45, '#ff9a5c'], [45, 55, '#7b8ca5'], [55, 75, '#7ee0a8'], [75, 100, '#22d88a']].forEach(([a, b, col]) => {
      const [x1, y1] = pt(a + 0.5, R), [x2, y2] = pt(b - 0.5, R), [x3, y3] = pt(b - 0.5, R - 34), [x4, y4] = pt(a + 0.5, R - 34);
      L.gauge.append(svg('path', { d: `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${R - 34} ${R - 34} 0 0 0 ${x4} ${y4}Z`, fill: col, opacity: '.85' }));
    });
    const needle = svg('g', { style: `transform-origin:${cx}px ${cy}px; transform: rotate(0deg); transition: transform 1.6s cubic-bezier(.2,.9,.2,1)` },
      svg('line', { x1: cx, y1: cy, x2: cx - R + 20, y2: cy, stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round' }));
    L.gauge.append(needle, svg('circle', { cx, cy, r: 9, fill: '#fff' }),
      svg('text', { class: 'big', x: cx, y: cy + 70, 'text-anchor': 'middle', 'font-size': 64, text: String(Math.round(fg.score)) }),
      svg('text', { x: cx, y: cy + 100, 'text-anchor': 'middle', 'font-size': 14, style: 'fill:#ffcc66;letter-spacing:.12em', text: fg.rating.toUpperCase() }));
    L.gauge._needle = needle;
    L.gauge._ang = (180 * fg.score) / 100;
  }
  // the 'yours' layer: dots sized by your money (or index weight), packed biggest-first from the middle out
  let packed = null;
  function pack() {
    const items = dots.map((c) => ({ c, e: expo.get(c._r.t) || 0 })).sort((a, b) => b.e - a.e);
    const sum = items.reduce((a, it) => a + it.e, 0) || 1;
    items.forEach((it) => { it.r = Math.max(2.6, Math.sqrt((it.e / sum) * 40000)); });
    packCircles(items);
    const R = items.reduce((m, it) => Math.max(m, Math.hypot(it.x, it.y) + it.r), 1), k = 285 / R;
    items.forEach((it) => { it.x = W / 2 + it.x * k; it.y = 330 + it.y * k; it.r *= k; });
    items.slice(0, 12).forEach((it) => {
      if (it.r < 14) return;
      L.yours.append(svg('text', { class: 'lab', x: it.x, y: it.y + 5, 'text-anchor': 'middle', 'font-size': Math.min(18, 8 + it.r / 3.2), text: it.c._r.t }));
    });
    return items;
  }
  // Front-chain circle packing (Wang et al. 2006, as in d3-hierarchy's packSiblings): each circle is placed
  // tangent to two on the current outer chain, as close to the middle as it will fit.
  function packCircles(cs) {
    const n = cs.length;
    if (!n) return;
    const placeC = (b, a, c) => {
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (!d2) { c.x = a.x + c.r; c.y = a.y; return; }
      let a2 = a.r + c.r, b2 = b.r + c.r;
      a2 *= a2; b2 *= b2;
      if (a2 > b2) { const x = (d2 + b2 - a2) / (2 * d2), y = Math.sqrt(Math.max(0, b2 / d2 - x * x)); c.x = b.x - x * dx - y * dy; c.y = b.y - x * dy + y * dx; }
      else { const x = (d2 + a2 - b2) / (2 * d2), y = Math.sqrt(Math.max(0, a2 / d2 - x * x)); c.x = a.x + x * dx - y * dy; c.y = a.y + x * dy + y * dx; }
    };
    const hits = (a, b) => { const dr = a.r + b.r - 1e-6, dx = b.x - a.x, dy = b.y - a.y; return dr > 0 && dr * dr > dx * dx + dy * dy; };
    const score = (node) => { const a = node._, b = node.next._, ab = a.r + b.r, dx = (a.x * b.r + b.x * a.r) / ab, dy = (a.y * b.r + b.y * a.r) / ab; return dx * dx + dy * dy; };
    const Node = (c) => ({ _: c, next: null, previous: null });
    cs[0].x = 0; cs[0].y = 0;
    if (n === 1) return;
    cs[0].x = -cs[1].r; cs[1].x = cs[0].r; cs[1].y = 0;
    if (n === 2) return;
    placeC(cs[1], cs[0], cs[2]);
    let a = Node(cs[0]), b = Node(cs[1]), c = Node(cs[2]);
    a.next = c.previous = b; b.next = a.previous = c; c.next = b.previous = a;
    pack: for (let i = 3; i < n; ++i) {
      placeC(a._, b._, cs[i]);
      c = Node(cs[i]);
      let j = b.next, k = a.previous, sj = b._.r, sk = a._.r;
      do {
        if (sj <= sk) {
          if (hits(j._, c._)) { b = j; a.next = b; b.previous = a; --i; continue pack; }
          sj += j._.r; j = j.next;
        } else {
          if (hits(k._, c._)) { a = k; a.next = b; b.previous = a; --i; continue pack; }
          sk += k._.r; k = k.previous;
        }
      } while (j !== k.next);
      c.previous = a; c.next = b; a.next = b.previous = b = c;
      let aa = score(a), ca;
      while ((c = c.next) !== b) if ((ca = score(c)) < aa) { a = c; aa = ca; }
      b = a.next;
    }
  }
  STATES.yours = () => { packed = packed || pack(); packed.forEach((it) => place(it.c, it.x, it.y, it.r / 4, heat(it.c._r.chg), 1)); };
  // the 'next' layer: a timeline of the coming weeks
  const nextEvents = (() => {
    if (!cal) return [];
    const out = cal.econ.filter((e) => e.date >= today).slice(0, 6).map((e) => ({ d: e.date, t: cal.types[e.type].short, k: 'econ' }));
    const mine = new Set(expo.size ? [...expo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s]) => s) : []);
    cal.earnings.filter(([s, d]) => d >= today && mine.has(s)).slice(0, 8).forEach(([s, d]) => out.push({ d, t: s, k: 'earn' }));
    return out.sort((a, b) => a.d.localeCompare(b.d)).slice(0, 12);
  })();
  if (nextEvents.length) {
    const d0 = new Date(today + 'T12:00:00').getTime(), d1 = new Date(nextEvents[nextEvents.length - 1].d + 'T12:00:00').getTime() + 864e5 * 3;
    const tx = (d) => 90 + ((new Date(d + 'T12:00:00').getTime() - d0) / (d1 - d0)) * (W - 180);
    L.next.append(svg('line', { x1: 90, x2: W - 90, y1: 330, y2: 330, stroke: css('--mood-2'), 'stroke-width': 2 }),
      svg('text', { x: 90, y: 360, text: 'TODAY' }));
    const slots = {};  // "side:row" -> right edge of the last label placed there
    nextEvents.forEach((e) => {
      const x = tx(e.d), half = 34;
      let side = -1, level = 0;
      search: for (level = 0; level < 6; level++) {
        for (side of [-1, 1]) { const key = side + ':' + level; if ((slots[key] ?? -1e9) < x - half - 6) { slots[key] = x + half; break search; } }
      }
      const y = 330 + side * (56 + Math.min(level, 5) * 46), col = e.k === 'econ' ? '#ffb020' : css('--mood-1');
      L.next.append(svg('line', { x1: x, x2: x, y1: 330, y2: y + (side < 0 ? 4 : -4), stroke: col, 'stroke-width': 1.5, opacity: '.7' }),
        svg('circle', { cx: x, cy: 330, r: 5, fill: col }),
        svg('text', { class: 'lab', x, y: side < 0 ? y - 16 : y + 14, 'text-anchor': 'middle', 'font-size': 13, text: e.t }),
        svg('text', { x, y: side < 0 ? y - 2 : y + 30, 'text-anchor': 'middle', 'font-size': 11, text: fmt.date(e.d) }));
    });
  }
  STATES.next = STATES.mood;
  const SHOW = { line: ['line'], swarm: ['axis'], sectors: ['sectors'], movers: ['movers'], mood: ['gauge'], yours: ['yours'], next: ['next'] };
  let current = null;
  function setState(name) {
    if (name === current) return;
    current = name;
    STATES[name]();
    Object.entries(L).forEach(([k, gEl]) => { gEl.setAttribute('opacity', SHOW[name].includes(k) ? '1' : '0'); });
    if (L.gauge._needle) L.gauge._needle.style.transform = `rotate(${name === 'mood' ? L.gauge._ang : 0}deg)`;
  }

  // the chapters
  const spx = g['^GSPC'] || { chg: 0, price: 0 };
  const up = sp.filter((r) => r.chg > 0).length, down = sp.length - up;
  const median = sp.length ? sp[Math.floor(sp.length / 2)].chg : 0;
  const verb = spx.chg <= -1.5 ? 'Stocks tumbled' : spx.chg <= -0.6 ? 'Stocks slid' : spx.chg < -0.15 ? 'Stocks dipped' : spx.chg < 0.15 ? 'Stocks barely moved' : spx.chg < 0.6 ? 'Stocks edged up' : spx.chg < 1.5 ? 'Stocks rose' : 'Stocks rallied';
  const lead = spx.chg < 0 ? secOrder[secOrder.length - 1] : secOrder[0];
  const best = sp[sp.length - 1], worst = sp[0];
  const chap = (num, title, state, h, ...body) => el('article', { class: 'chapter', 'data-state': state },
    el('div', { class: 'ch-num' }, `${String(num).padStart(2, '0')} `, el('b', { text: '/ ' + title })), h, ...body);
  const hl = (s) => el('em', { text: s });
  const span = (cls, s) => el('span', { class: cls, text: s });
  const MOODS = { 'extreme fear': ['Investors are in ', 'extreme fear.'], fear: ['Investors are ', 'fearful.'], neutral: ['Investors are ', 'on the fence.'],
    greed: ['Investors are ', 'greedy.'], 'extreme greed': ['Investors are in ', 'extreme greed.'] };
  const moodHead = () => { const m = fg && MOODS[fg.rating]; return m ? [m[0], hl(m[1])] : ['The mood is ', hl('hard to read.')]; };
  const chapters = [
    chap(1, 'The day', 'line', el('h2', null, `${verb}. `, hl(`${lead ? lead.k : 'The market'} led the ${spx.chg < 0 ? 'retreat' : 'advance'}.`)),
      el('p', null, 'The S&P 500 closed ', span(pos(spx.chg), fmt.signedPct(spx.chg)), ` at ${fmt.num(spx.price, 2)} on ${fmt.dateLong(S.asof)}` +
        (g['^IXIC'] ? `, and the Nasdaq ${g['^IXIC'].chg >= 0 ? 'gained' : 'lost'} ${fmt.pct(Math.abs(g['^IXIC'].chg), 2)}.` : '.')),
      el('p', null, 'This line is the last six months. Scroll, and it breaks apart into the 503 companies inside it.'),
      el('div', { class: 'scroll-hint', text: '↓  SCROLL TO READ THE DAY' })),
    chap(2, 'The crowd', 'swarm', el('h2', null, `${down} of ${sp.length} companies `, hl(spx.chg < 0 ? 'fell.' : 'moved.')),
      el('p', null, 'Every dot is one S&P 500 company, placed by how far it moved today: losers to the left, winners to the right. ',
        el('b', { text: `${up} rose, ${down} fell` }), `, and the middle stock ${median >= 0 ? 'rose' : 'fell'} ${fmt.pct(Math.abs(median), 2)}.`),
      el('p', null, 'Hover any dot to see which company it is. Click it to open that stock.')),
    chap(3, 'The sectors', 'sectors', el('h2', null, `${lead ? lead.k : 'One sector'} `, hl(spx.chg < 0 ? 'took the hardest hit.' : 'carried the day.')),
      el('p', null, `Sorted into eleven sectors, ${secOrder[0].k.toLowerCase()} held up best (`, span(pos(secOrder[0].avg), fmt.signedPct(secOrder[0].avg, 2)),
        `) and ${secOrder[secOrder.length - 1].k.toLowerCase()} did worst (`, span(pos(secOrder[secOrder.length - 1].avg), fmt.signedPct(secOrder[secOrder.length - 1].avg, 2)), ').'),
      el('p', null, `The numbers on top are the sector funds (SPDR ETFs such as ${secOrder[0].etf || 'XLK'}); each column of dots is the companies inside that sector.`)),
    chap(4, 'The standouts', 'movers', el('h2', null, `${short(best.n)} `, hl(`${fmt.signedPct(best.chg, 1)}.`)),
      el('p', null, `The biggest gain belonged to ${short(best.n)} (${best.t}); the biggest drop to ${short(worst.n)} (${worst.t}, `, span('neg', fmt.signedPct(worst.chg, 1)), ').'),
      el('p', null, `The other big movers: ${top.slice(1).map((r) => `${r.t} ${fmt.signedPct(r.chg, 1)}`).join(', ')} up; ${bottom.slice(1).map((r) => `${r.t} ${fmt.signedPct(r.chg, 1)}`).join(', ')} down.`)),
    chap(5, 'The mood', 'mood', el('h2', null, ...moodHead()),
      fg ? el('p', null, `CNN’s Fear & Greed Index reads `, el('b', { text: String(Math.round(fg.score)) }), `, against ${Math.round(fg.previous.close)} yesterday, ${Math.round(fg.previous['1_month'])} a month ago and ${Math.round(fg.previous['1_year'])} a year ago. Its weakest part is ${fg.parts.slice().sort((a, b) => a.score - b.score)[0].name.toLowerCase()}.`) : null,
      g['^VIX'] ? el('p', null, `The VIX, Wall Street’s fear gauge, is at ${fmt.num(g['^VIX'].price, 1)}. The background of this page moves faster when it is high.`) : null),
    v ? chap(6, 'Your money', 'yours', el('h2', null, isSample ? 'The sample portfolio ' : 'Your holdings ', hl(`${fmt.signedMoney(v.day, 0)} today.`)),
      el('p', null, `That is `, span(pos(v.day), fmt.signedPct(v.dayPct)), ` on ${fmt.money(v.total, 0)}. Now the dots are sized by how much of your money sits in each company, counting what is inside your ETFs.`),
      el('p', null, 'Your biggest: ', el('b', { text: lt.companies.slice(0, 4).map((c) => `${c.s} ${fmt.money(c.value, 0)}`).join(', ') }), '.'))
      : chap(6, 'Your money', 'yours', el('h2', null, 'Where the index ', hl('puts its money.')),
        el('p', null, 'Each dot is now sized by its weight in the S&P 500. With your holdings loaded, they are sized by your own dollars instead, counting what is inside your ETFs.'),
        el('div', { class: 'ch-actions' }, el('a', { class: 'ch-cta', href: 'index.html', text: 'LOAD A PORTFOLIO' }))),
    chap(7, 'What’s next', 'next', el('h2', null, 'Coming up: ', hl(nextEvents[0] ? `${nextEvents[0].t} on ${fmt.date(nextEvents[0].d)}.` : 'a quiet calendar.')),
      el('p', null, nextEvents.length ? `On the calendar: ${nextEvents.slice(0, 6).map((e) => `${e.t} (${fmt.date(e.d)})`).join(', ')}.` : 'No scheduled events in the next few weeks.'),
      el('div', { class: 'ch-actions' }, el('button', { class: 'ch-cta', type: 'button', onclick: () => setMode('term'), text: 'OPEN THE TERMINAL  →' }),
        el('a', { class: 'ch-cta ghost', href: 'calendar.html', text: 'CALENDAR' }), el('a', { class: 'ch-cta ghost', href: 'map.html', text: 'MARKET MAP' }))),
  ];
  const rail = el('nav', { class: 'st-rail', 'aria-label': 'Chapters' }, chapters.map((c, i) => el('i', { title: c.querySelector('.ch-num').textContent, onclick: () => c.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }) })));
  text.append(rail, ...chapters);
  const io = new IntersectionObserver((ents) => ents.forEach((e) => {
    if (!e.isIntersecting) return;
    chapters.forEach((c, i) => { const on = c === e.target; c.classList.toggle('on', on); rail.children[i].classList.toggle('on', on); });
    setState(e.target.dataset.state);
  }), { rootMargin: matchMedia('(max-width: 900px)').matches ? '-68% 0px -22% 0px' : '-45% 0px -45% 0px' });  // phones: the text sits below the chart
  chapters.forEach((c) => io.observe(c));
  setState('line');
  chapters[0].classList.add('on');
  rail.children[0].classList.add('on');

  // ---------- terminal mode ----------
  const term = el('section', { class: 'desk-term off', 'aria-label': 'Terminal' });
  document.body.append(term);
  const PANELS = {
    MKT: { t: 'Market monitor', w: 4, h: 3, make: pMarket }, PORT: { t: 'Portfolio', w: 5, h: 3, make: pPort }, FG: { t: 'Fear & Greed', w: 3, h: 3, make: pFear },
    HEAT: { t: 'S&P 500 heat', w: 5, h: 3, make: pHeat }, MOVE: { t: 'Movers', w: 4, h: 3, make: pMovers }, SECT: { t: 'Sectors', w: 3, h: 3, make: pSectors },
    INS: { t: 'The desk says', w: 5, h: 3, make: pInsights }, CAL: { t: 'Coming up', w: 4, h: 3, make: pCal }, WATCH: { t: 'Watchlist', w: 3, h: 3, make: pWatch },
  };
  const DEFAULT = Object.keys(PANELS);
  let order = JSON.parse(localStorage.getItem('pw.desk.order') || 'null') || DEFAULT.slice();
  order = order.filter((k) => PANELS[k]).concat(DEFAULT.filter((k) => !order.includes(k)));
  let closed = new Set(JSON.parse(localStorage.getItem('pw.desk.closed') || '[]'));
  let maxed = null, dragging = null;
  const saveLayout = () => { localStorage.setItem('pw.desk.order', JSON.stringify(order)); localStorage.setItem('pw.desk.closed', JSON.stringify([...closed])); };
  const vt = (fn) => (document.startViewTransition && !reduce ? document.startViewTransition(fn) : fn());
  function renderTerm() {
    term.replaceChildren(...order.filter((k) => !closed.has(k)).map((k, i) => {
      const P = PANELS[k];
      const made = P.make();
      const node = el('section', { class: 'pnl' + (maxed === k ? ' max' : ''), style: { '--w': String(P.w), '--h': String(P.h), viewTransitionName: 'pnl-' + k, animationDelay: `${i * 45}ms` }, 'data-k': k },
        el('div', { class: 'pnl-h', draggable: 'true', title: 'Drag to move' }, el('span', { class: 'code', text: k }), el('span', { class: 'ttl', text: P.t }),
          el('button', { type: 'button', title: maxed === k ? 'Restore' : 'Expand', onclick: () => vt(() => { maxed = maxed === k ? null : k; renderTerm(); }) }, maxed === k ? '⤡' : '⤢'),
          el('button', { type: 'button', title: 'Close (type RESET to bring it back)', onclick: () => vt(() => { closed.add(k); if (maxed === k) maxed = null; saveLayout(); renderTerm(); }) }, '✕')),
        made.say ? el('div', { class: 'pnl-say' }, made.say) : null, el('div', { class: 'pnl-b' }, made.body));
      node.style.setProperty('--w', String(P.w));
      node.style.setProperty('--h', String(P.h));
      const h = node.firstChild;
      h.addEventListener('dragstart', (e) => { dragging = k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', k); });
      node.addEventListener('dragover', (e) => { if (dragging && dragging !== k) { e.preventDefault(); node.classList.add('drag-over'); } });
      node.addEventListener('dragleave', () => node.classList.remove('drag-over'));
      node.addEventListener('drop', (e) => {
        e.preventDefault(); node.classList.remove('drag-over');
        if (!dragging || dragging === k) return;
        const from = order.indexOf(dragging), to = order.indexOf(k);
        vt(() => { order.splice(from, 1); order.splice(to, 0, dragging); dragging = null; saveLayout(); renderTerm(); });
      });
      return node;
    }));
  }

  function pMarket() {
    const rows = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX', '^TNX', 'DX-Y.NYB', 'CL=F', 'GC=F', 'BTC-USD'].filter((s) => g[s]).map((s) => g[s]);
    const vix = g['^VIX'];
    return {
      say: el('span', null, `S&P 500 ${spx.chg >= 0 ? 'up' : 'down'} `, el('em', { text: fmt.pct(Math.abs(spx.chg), 2) }), vix ? `; the VIX ${vix.chg >= 0 ? 'rose' : 'fell'} to ${fmt.num(vix.price, 1)}.` : '.'),
      body: el('div', null, rows.map((x) => el('div', { class: 'q-row' }, el('span', { class: 'n', text: x.name.replace('Treasury yield', 'yield') }),
        el('span', { class: 'p', text: x.s === '^TNX' ? fmt.num(x.price, 2) + '%' : fmt.price(x.price) }), el('span', { class: 'c ' + pos(x.chg), text: fmt.signedPct(x.chg) }),
        PW.spark(x.spark || [], 74, 20)))),
    };
  }
  function pPort() {
    if (!v) return { say: 'No portfolio in this browser yet.', body: el('div', null, el('p', { style: { color: 'var(--dim)' }, text: 'Import your holdings or load the sample portfolio on the home page; everything stays in this browser.' }), el('a', { class: 'ch-cta', href: 'index.html', text: 'LOAD A PORTFOLIO' })) };
    const mover = v.rows.filter((r) => isNum(r.day)).sort((a, b) => Math.abs(b.day) - Math.abs(a.day))[0];
    return {
      say: el('span', null, isSample ? el('em', { text: 'Sample portfolio · ' }) : null, `${v.day < 0 ? 'Down' : 'Up'} `, el('em', { text: fmt.money(Math.abs(v.day), 0) }), ` today` + (mover ? `; ${mover.s} did the most (${fmt.signedMoney(mover.day, 0)}).` : '.')),
      body: el('div', null,
        el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '12px', marginBottom: '8px' } }, el('span', { class: 'big-num', text: fmt.money(v.total, 0) }),
          el('span', { class: pos(v.day), text: `${fmt.signedMoney(v.day)} (${fmt.signedPct(v.dayPct)})` })),
        v.rows.slice(0, 7).map((r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 64px 74px' } },
          el('a', { href: 'stock.html?t=' + r.s, style: { color: '#fff', fontWeight: '600', textDecoration: 'none' }, text: r.s }),
          el('div', { class: 'hbar' }, el('i', { style: { width: Math.max(2, r.weight) + '%', background: 'linear-gradient(90deg, var(--mood-1), var(--mood-2))' } })),
          el('span', { class: 'c ' + pos(r.chg), text: fmt.signedPct(r.chg) }), el('span', { class: 'p', text: fmt.money(r.value, 0) }))),
        lt ? [el('div', { class: 'pnl-sub', text: 'Your top companies, counting your ETFs' }), lt.companies.slice(0, 5).map((c) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 74px' } },
          el('a', { href: 'stock.html?t=' + c.s, style: { color: '#fff', fontWeight: '600', textDecoration: 'none' }, text: c.s }),
          el('div', { class: 'hbar' }, el('i', { style: { width: Math.min(100, c.pct * 2.5) + '%', background: 'var(--amber)' } })),
          el('span', { class: 'p', text: fmt.money(c.value, 0) })))] : null),
    };
  }
  function pFear() {
    if (!fg) return { say: 'Fear & Greed is unavailable today.', body: el('div') };
    const gg = PW.gauge(fg.score, 220);
    return {
      say: el('span', null, 'The index reads ', el('em', { text: `${Math.round(fg.score)}, ${fg.rating}` }), `: ${fg.score < fg.previous.close ? 'more fearful' : 'less fearful'} than yesterday (${Math.round(fg.previous.close)}).`),
      body: el('div', { class: 'fg-wrap-d' }, gg, el('div', { style: { display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 10px', width: '100%', marginTop: '6px', fontSize: '11.5px' } },
        fg.parts.map((p) => [el('span', { style: { color: 'var(--dim)' }, text: p.name }), el('span', { class: p.score < 45 ? 'neg' : p.score > 55 ? 'pos' : 'zer', text: String(Math.round(p.score)) })]))),
    };
  }
  function pHeat() {
    const box = el('div', { class: 'mini-map', title: 'Open the full market map', onclick: () => go('map.html') });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const Wb = box.clientWidth || 500, Hb = box.clientHeight || 260;
      const groups = secOrder.map((s) => ({ k: s.k, list: sp.filter((r) => (r.sec || 'Other') === s.k && r.mcap > 0).sort((a, b) => b.mcap - a.mcap) })).filter((x) => x.list.length);
      groups.forEach((x) => { x.total = x.list.reduce((a, r) => a + r.mcap, 0); });
      groups.sort((a, b) => b.total - a.total);
      const gr = PW.squarify(groups.map((x) => x.total), 0, 0, Wb, Hb);
      groups.forEach((x, i) => {
        const R = gr[i];
        PW.squarify(x.list.map((r) => r.mcap), R.x, R.y, R.w, R.h).forEach((b, j) => {
          const r = x.list[j];
          if (b.w < 1 || b.h < 1) return;
          const t = el('div', { style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: heat(r.chg) }, text: b.w > 30 && b.h > 14 ? r.t : '' });
          t.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: `${r.t} · ${short(r.n)}` }), PW.tipRow('Today', fmt.signedPct(r.chg))));
          t.addEventListener('pointerleave', PW.untip);
          box.append(t);
        });
      });
    }));
    return { say: el('span', null, `${up} up, ${down} down. `, el('em', { text: lead ? lead.k : '' }), ' set the tone. Click for the full map.'), body: box };
  }
  function pMovers() {
    const row = (r) => el('div', { class: 'mv-row' }, el('a', { href: 'stock.html?t=' + r.t, text: r.t }),
      el('div', { class: 'hbar' }, el('i', { style: { width: Math.min(100, Math.abs(r.chg) * 10) + '%', background: r.chg >= 0 ? 'var(--pos)' : 'var(--neg)' } })),
      el('span', { class: 'c ' + pos(r.chg), style: { textAlign: 'right' }, text: fmt.signedPct(r.chg, 2) }));
    return { say: el('span', null, el('em', { text: best.t }), ` led (${fmt.signedPct(best.chg, 1)}); `, el('em', { text: worst.t }), ` lagged (${fmt.signedPct(worst.chg, 1)}).`),
      body: el('div', null, top.map(row), el('div', { style: { height: '8px' } }), bottom.map(row)) };
  }
  function pSectors() {
    return {
      say: el('span', null, el('em', { text: secOrder[0].k }), ' held up best; ', el('em', { text: secOrder[secOrder.length - 1].k }), ' fell most.'),
      body: el('div', null, secOrder.map((s) => el('div', { class: 'mv-row', style: { gridTemplateColumns: '92px 1fr 56px' } }, el('span', { style: { color: 'var(--dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, text: SHORT[s.k] || s.k }),
        el('div', { class: 'hbar' }, el('i', { style: { width: Math.min(100, Math.abs(s.avg) * 30) + '%', background: s.avg >= 0 ? 'var(--pos)' : 'var(--neg)' } })),
        el('span', { class: 'c ' + pos(s.avg), style: { textAlign: 'right' }, text: fmt.signedPct(s.avg, 2) })))),
    };
  }
  function insights() {
    const out = [];
    const b = M.breadth && M.breadth.sp500;
    if (b && b.above50.length) {
      const now = b.above50[b.above50.length - 1];
      let since = null;
      for (let i = b.above50.length - 2; i >= 0; i--) if (isNum(b.above50[i]) && b.above50[i] <= now) { since = M.breadth.dates[i]; break; }
      out.push(`Only ${Math.round(now)}% of S&P 500 stocks are above their 50-day average${since ? `, the fewest since ${fmt.date(since)}` : ''}.`);
    }
    const highs = S.rows.filter((r) => r.nh === 1 && r.mcap >= 2e9).length, lows = S.rows.filter((r) => r.nl === 1 && r.mcap >= 2e9).length;
    out.push(`${lows} stocks over $2B hit 52-week lows today; ${highs} hit highs.`);
    if (fg) { let n = 0; const fear = fg.score < 45; for (let i = fg.history.length - 1; i >= 0 && (fg.history[i][1] < 45) === fear; i--) n++; out.push(`Fear & Greed has been ${fear ? 'in fear' : 'out of fear'} for ${n} straight readings.`); }
    const tnx = M.fred && M.fred.DGS10;
    if (tnx && tnx.length > 22) { const a = tnx[tnx.length - 22][1], z = tnx[tnx.length - 1][1]; out.push(`The 10-year Treasury yields ${fmt.num(z, 2)}%, ${z >= a ? 'up' : 'down'} ${Math.round(Math.abs(z - a) * 100)} basis points in a month.`); }
    if (cal && cal.results) {
      const r = cal.results.filter(([s, , , , , surprise]) => S.by[s] && (S.by[s].idx || '').includes('S') && isNum(surprise));
      if (r.length > 20) out.push(`${Math.round((r.filter((x) => x[5] > 0).length / r.length) * 100)}% of S&P 500 companies that reported recently beat estimates.`);
    }
    if (ch && ch.analysts) { const n = ch.analysts.filter((e) => e.d >= PW.addDays(today, -7)).length; if (n) out.push(`${n} analyst rating or target changes in the last week.`); }
    if (lt && lt.companies[0]) out.push(`Your largest exposure is ${lt.companies[0].s}: ${fmt.pct(lt.companies[0].pct, 1)} of your money, counting your ETFs.`);
    return out;
  }
  function pInsights() {
    const list = insights();
    return { say: el('span', null, 'Plain-English readings of today’s data, worked out in your browser.'), body: el('div', null, list.map((x) => el('div', { class: 'ins' }, el('i'), el('span', { text: x })))) };
  }
  function pCal() {
    const rows = nextEvents.slice(0, 9);
    const first = rows[0];
    return {
      say: first ? el('span', null, 'Next: ', el('em', { text: first.t }), ` on ${fmt.date(first.d)}, in ${Math.max(0, PW.daysBetween(today, first.d))} days.`) : 'A quiet calendar.',
      body: el('div', null, rows.map((e) => el('div', { class: 'ev-row' }, el('span', { class: 't', text: fmt.date(e.d) }), el('span', { text: e.k === 'econ' ? e.t + ' release' : e.t + ' earnings' }),
        el('span', { class: 'w', text: PW.daysBetween(today, e.d) + 'd' })))),
    };
  }
  function pWatch() {
    const list = PW.watch.list().map((t) => S.by[t]).filter(Boolean);
    if (!list.length) return { say: 'Star any stock to follow it here.', body: el('p', { style: { color: 'var(--dim)' }, text: 'Type a ticker below and press Enter, then press ☆ in the view that opens.' }) };
    const b2 = list.slice().sort((a, b) => b.chg - a.chg)[0];
    return {
      say: el('span', null, el('em', { text: b2.t }), ` is your watchlist’s best today (${fmt.signedPct(b2.chg, 1)}).`),
      body: el('div', null, list.map((r) => el('div', { class: 'q-row', style: { gridTemplateColumns: '60px 1fr 64px' } }, el('a', { href: 'stock.html?t=' + r.t, style: { color: '#fff', fontWeight: '600', textDecoration: 'none' }, text: r.t }),
        el('span', { class: 'p', text: fmt.price(r.price) }), el('span', { class: 'c ' + pos(r.chg), text: fmt.signedPct(r.chg) })))),
    };
  }

  // ---------- the security view (type a ticker) ----------
  let secNode = null;
  const back = el('div', { class: 'sec-back', onclick: () => closeSecurity() });
  async function openSecurity(t) {
    const r = S.by[t];
    if (!r) return;
    closeSecurity();
    const isEtf = r.type === 'etf', ex = expo.get(t);
    const chartBox = el('div', { class: 'sv-chart' });
    const say = el('p', { class: 'sv-say' }, el('b', { text: `${short(r.n) || t}…` }));
    const periods = el('div', { class: 'sv-periods', role: 'group', 'aria-label': 'Chart period' });
    const kv = (k, val) => (val === '–' ? [] : [el('span', { text: k }), el('b', { text: val })]);
    const hi52 = isNum(r.h52) ? r.price / (1 + r.h52 / 100) : null, lo52 = isNum(r.l52) ? r.price / (1 + r.l52 / 100) : null;
    const rangeBar = (label, lo, hi, marks, note) => {
      if (!(isNum(lo) && isNum(hi) && hi > lo)) return null;
      const f = (x) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100)) + '%';
      return el('div', { class: 'sv-range' }, el('div', { class: 'sv-range-h' }, el('span', { text: label }), note ? el('em', { text: note }) : null),
        el('div', { class: 'sv-track' }, marks.filter((m) => isNum(m.v)).map((m) => el('b', { class: 'mark ' + (m.cls || ''), title: m.label, 'data-left': f(m.v), style: { left: '0%' } }))),
        el('div', { class: 'sv-range-f' }, el('span', { text: '$' + fmt.price(lo) }), el('span', { text: '$' + fmt.price(hi) })));
    };
    secNode = el('section', { class: 'sec-view', role: 'dialog', 'aria-label': `${t} view`, 'data-t': t },
      el('div', { class: 'sv-h' }, el('div', null, el('div', { class: 'sv-t' }, t, ' ', PW.star(t)), el('div', { class: 'sv-n', text: `${r.n} · ${isEtf ? (r.ind || 'ETF') : (r.sec || '') + ' · ' + (r.ind || '')}` })),
        el('div', { class: 'sv-px', text: '$' + fmt.price(r.price) }), el('div', { class: pos(r.chg), style: { fontFamily: 'var(--font-mono)', fontWeight: '600', fontSize: '15px' }, text: fmt.signedPct(r.chg) + ' today' }),
        el('button', { class: 'dk-btn', type: 'button', onclick: closeSecurity, text: 'ESC ✕' })),
      el('div', { class: 'sv-b' },
        el('div', { class: 'sv-main' }, say, periods, chartBox),
        el('div', { class: 'sv-side' },
          el('div', { class: 'kv' },
            kv(isEtf ? 'Assets' : 'Market cap', fmt.big(isEtf ? r.aum || r.mcap : r.mcap, true)), kv('P/E', fmt.num(r.pe, 1)), kv('Forward P/E', fmt.num(r.fpe, 1)), kv('Sales growth', fmt.signedPct(r.revg, 1)),
            kv('Net margin', fmt.pct(r.npm, 1)), kv('Dividend yield', fmt.pct(isEtf ? r.yld : r.divy, 2)), kv('Expense ratio', isEtf ? fmt.pct(r.er, 2) : '–'), kv('YTD', fmt.signedPct(r.pytd, 1)),
            kv('1 year', fmt.signedPct(r.py, 1)), kv('Beta (1Y)', fmt.num(r.beta, 2)), kv('RSI (14)', fmt.num(r.rsi, 0)), kv('Next earnings', r.earn ? fmt.date(r.earn) : '–'),
            ex != null ? kv(v ? 'Your money in it' : 'S&P 500 weight', v ? fmt.money(ex) : fmt.pct(ex, 2)) : []),
          rangeBar('52-week range', lo52, hi52, [{ v: r.price, label: 'Price' }], isNum(r.h52) ? (r.h52 > -0.5 ? 'at the high' : `${fmt.pct(Math.abs(r.h52), 0)} below the high`) : null),
          isEtf ? null : rangeBar('Analyst targets', r.tlo, r.thi, [{ v: r.target, cls: 'tgt', label: 'Average target' }, { v: r.price, label: 'Price today' }],
            isNum(r.upside) ? `average ${fmt.signedPct(r.upside, 0)}` : null),
          el('div', { class: 'ch-actions', style: { marginTop: '18px' } }, el('a', { class: 'ch-cta', href: 'stock.html?t=' + t, text: 'FULL PAGE  →' }),
            el('a', { class: 'ch-cta ghost', href: `compare.html?t=${t},SPY`, text: 'COMPARE' })))));
    document.body.append(back, secNode);
    setTimeout(() => secNode && secNode.querySelectorAll('.mark').forEach((m) => { m.style.left = m.dataset.left; }), 80);
    const h = await PW.hist(t);
    if (!secNode || secNode.dataset.t !== t) return;
    say.replaceChildren(...secStory(r, h, ex).flatMap((x, i) => (i ? [' ', x] : [el('b', { text: x })])));
    if (!(h && h.c)) return;
    const draw = (n) => {
      [...periods.children].forEach((x) => x.classList.toggle('on', +x.dataset.n === n));
      PW.lineChart(chartBox, { x: D.slice(-n), height: Math.max(240, Math.min(400, innerHeight - 450)), series: [{ name: t, values: h.c.slice(-n), color: css('--mood-2') }],
        yFmt: (x) => '$' + fmt.num(x, x < 10 ? 2 : 0), tipFmt: (x) => '$' + fmt.price(x), area: true });
    };
    periods.replaceChildren(...[['1M', 21], ['3M', 63], ['6M', 126], ['1Y', 252], ['2Y', Math.min(h.c.length, D.length)]]
      .map(([k, n]) => el('button', { type: 'button', 'data-n': String(n), onclick: () => draw(n), text: k })));
    draw(252);
  }
  // A few plain sentences about one security, from the screener row and its price history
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
    if (r.earn) out.push(`Next earnings: ${fmt.weekday(r.earn)}, ${fmt.date(r.earn)}${r.earnt === 'amc' ? ', after the close' : r.earnt === 'bmo' ? ', before the open' : ''}.`);
    if (ex != null) out.push(v ? `You have ${fmt.money(ex, 0)} in it, counting what your ETFs hold.` : `It is ${fmt.pct(ex, 2)} of the S&P 500.`);
    return out;
  }
  function closeSecurity() { if (secNode) { secNode.remove(); secNode = null; } back.remove(); }

  // ---------- command line ----------
  const cmdInput = el('input', { type: 'text', placeholder: 'Type a ticker, or a command: HELP, PORT, MAP ENERGY, COMPARE AAPL MSFT, BRIEF…', 'aria-label': 'Command line', autocomplete: 'off', spellcheck: 'false' });
  const sug = el('div', { class: 'cmd-sug', role: 'listbox' });
  const cmdBar = el('div', { class: 'cmdline off' }, el('span', { class: 'pr', text: '>' }), cmdInput, el('button', { class: 'go', type: 'button', onclick: () => run(cmdInput.value), text: 'GO' }));
  document.body.append(cmdBar, sug);
  const go = (url) => { location.href = url; };
  const COMMANDS = [
    ['HELP', 'Every command'], ['BRIEF', 'The day as a story'], ['TERM', 'This terminal'], ...Object.entries(PANELS).map(([k, P]) => [k, 'Expand the ' + P.t.toLowerCase() + ' panel']),
    ['MAP', 'Market map; add a sector: MAP ENERGY'], ['SCRN', 'The screener'], ['TODAY', 'The Today page'], ['CALENDAR', 'The calendar page'], ['INSIDERS', 'Insider trades'],
    ['COMPARE', 'COMPARE AAPL MSFT NVDA'], ['PORTFOLIO', 'The full portfolio page'], ['RESET', 'Restore every panel'], ['CLAUDE', 'Ask Claude about this view'], ['CLASSIC', 'The classic site'],
  ];
  const SECT = { ENERGY: 'Energy', TECH: 'Technology', TECHNOLOGY: 'Technology', HEALTH: 'Healthcare', HEALTHCARE: 'Healthcare', FINANCIALS: 'Financial Services', BANKS: 'Financial Services',
    UTILITIES: 'Utilities', MATERIALS: 'Basic Materials', INDUSTRIALS: 'Industrials', STAPLES: 'Consumer Defensive', RETAIL: 'Consumer Cyclical', CONSUMER: 'Consumer Cyclical', REALESTATE: 'Real Estate', MEDIA: 'Communication Services', COMM: 'Communication Services' };
  const cmdHist = JSON.parse(sessionStorage.getItem('pw.desk.hist') || '[]');
  let hi = cmdHist.length, sugItems = [], sugAt = -1;
  function message(t) { const m = el('div', { class: 'cmd-msg', role: 'status', text: t }); document.body.append(m); setTimeout(() => m.remove(), 2600); }
  function run(raw) {
    const q = (raw || '').trim().toUpperCase().replace(/\s*<GO>\s*$/, '');
    if (!q) return;
    cmdHist.push(q); sessionStorage.setItem('pw.desk.hist', JSON.stringify(cmdHist.slice(-50))); hi = cmdHist.length;
    cmdInput.value = ''; hideSug();
    const [cmd, ...args] = q.split(/\s+/);
    if (cmd === 'HELP' || cmd === '?') return help();
    if (cmd === 'BRIEF' || cmd === 'STORY') return setMode('brief');
    if (cmd === 'TERM' || cmd === 'TERMINAL') return setMode('term');
    if (PANELS[cmd]) { setMode('term'); return vt(() => { closed.delete(cmd); maxed = maxed === cmd ? null : cmd; saveLayout(); renderTerm(); }); }
    if (cmd === 'RESET') return vt(() => { order = DEFAULT.slice(); closed = new Set(); maxed = null; saveLayout(); renderTerm(); });
    if (cmd === 'MAP') { const s = SECT[args.join('')]; return go('map.html' + (s ? '?u=sp500&s=' + encodeURIComponent(s) : '')); }
    if (cmd === 'SCRN' || cmd === 'SCREENER') return go('screener.html');
    if (cmd === 'TODAY') return go('today.html');
    if (cmd === 'CALENDAR') return go('calendar.html');
    if (cmd === 'INSIDERS') return go('insiders.html');
    if (cmd === 'PORTFOLIO') return go('index.html');
    if (cmd === 'CLASSIC') return go('index.html');
    if (cmd === 'CLAUDE') return PW.ask();
    if (cmd === 'COMPARE' || cmd === 'VS') { const ts = args.filter((t) => S.by[t]).slice(0, 8); return ts.length ? go('compare.html?t=' + ts.join(',')) : message('Add tickers: COMPARE AAPL MSFT'); }
    const t = cmd.replace('.', '-');
    if (S.by[t]) return openSecurity(t);
    message(`Unknown: ${q}. Type HELP for the list.`);
  }
  function help() {
    closeSecurity();
    secNode = el('section', { class: 'sec-view', role: 'dialog', 'aria-label': 'Commands' },
      el('div', { class: 'sv-h' }, el('div', { class: 'sv-t', text: 'Commands' }), el('div', { class: 'sv-n', text: 'Type one and press Enter. Any ticker opens that security.' }), el('span', { style: { marginLeft: 'auto' } }),
        el('button', { class: 'dk-btn', type: 'button', onclick: closeSecurity, text: 'ESC ✕' })),
      el('div', { style: { padding: '18px 20px', overflow: 'auto' } }, el('div', { class: 'help-grid' }, COMMANDS.map(([c, d]) => el('div', null, el('b', { text: c }), el('span', { style: { color: 'var(--dim)' }, text: d })))),
        el('p', { style: { color: 'var(--dim)', fontFamily: 'var(--font-mono)', fontSize: '12.5px', marginTop: '16px' }, text: 'Keys: / focuses the command line · B story · T terminal · Esc closes · Ctrl+K searches everything.' })));
    document.body.append(back, secNode);
  }
  function showSug() {
    const q = cmdInput.value.trim().toUpperCase();
    if (!q) { hideSug(); return; }
    const cmds = COMMANDS.filter(([c]) => c.startsWith(q.split(' ')[0])).slice(0, 5).map(([c, d]) => ({ k: c, d, run: c }));
    const ticks = S.rows.filter((r) => r.t.startsWith(q)).sort((a, b) => (a.t === q ? -1 : b.t === q ? 1 : (b.mcap || 0) - (a.mcap || 0))).slice(0, 6)
      .map((r) => ({ k: r.t, d: `${short(r.n)} · ${fmt.signedPct(r.chg)}`, run: r.t }));
    sugItems = cmds.concat(ticks).slice(0, 9);
    sugAt = sugItems.length ? 0 : -1;
    sug.replaceChildren(...sugItems.map((x, i) => el('div', { class: i === sugAt ? 'on' : null, onmousedown: (e) => { e.preventDefault(); run(x.run); } }, el('b', { text: x.k }), el('span', { text: x.d }))));
    sug.style.display = sugItems.length ? 'block' : 'none';
  }
  function hideSug() { sug.style.display = 'none'; sugItems = []; sugAt = -1; }
  cmdInput.addEventListener('input', showSug);
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); run(sugAt >= 0 && sugItems[sugAt] && cmdInput.value.trim().toUpperCase() !== sugItems[sugAt].run ? sugItems[sugAt].run : cmdInput.value); }
    else if (e.key === 'ArrowDown' && sugItems.length) { e.preventDefault(); sugAt = (sugAt + 1) % sugItems.length; [...sug.children].forEach((c, i) => c.classList.toggle('on', i === sugAt)); }
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (sugItems.length) { sugAt = (sugAt - 1 + sugItems.length) % sugItems.length; [...sug.children].forEach((c, i) => c.classList.toggle('on', i === sugAt)); }
      else if (hi > 0) { hi--; cmdInput.value = cmdHist[hi] || ''; }
    } else if (e.key === 'Escape') { hideSug(); cmdInput.blur(); }
  });
  cmdInput.addEventListener('blur', () => setTimeout(hideSug, 150));
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === 'Escape') { closeSecurity(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); setMode('term', true); cmdInput.focus(); }  // instant, so no keystroke is lost
    else if (e.key === 'b' || e.key === 'B') setMode('brief');
    else if (e.key === 't' || e.key === 'T') setMode('term');
  });

  // ---------- modes ----------
  let mode = null;
  function setMode(m, instant) {  // resolves once the new mode is on the page; instant skips the fade
    if (m === mode) return Promise.resolve();
    const apply = () => {
      mode = m;
      story.classList.toggle('off', m !== 'brief');
      term.classList.toggle('off', m !== 'term');
      cmdBar.classList.toggle('off', m !== 'term');
      document.body.classList.toggle('term-on', m === 'term');
      modeBtns.brief.classList.toggle('on', m === 'brief');
      modeBtns.term.classList.toggle('on', m === 'term');
      const b = modeBtns[m];
      pillBg.style.left = b.offsetLeft + 'px';
      pillBg.style.width = b.offsetWidth + 'px';
      if (m === 'term' && !term.children.length) { term.classList.add('intro'); renderTerm(); setTimeout(() => term.classList.remove('intro'), 1400); }
      if (m === 'brief') closeSecurity();
      window.history.replaceState(null, '', '#' + m);
      localStorage.setItem('pw.desk.mode', m);
    };
    if (mode && !instant && document.startViewTransition && !reduce) return document.startViewTransition(apply).updateCallbackDone;
    apply();
    return Promise.resolve();
  }
  const start = (location.hash || '').slice(1) || localStorage.getItem('pw.desk.mode') || 'brief';
  setMode(start === 'term' ? 'term' : 'brief');
  addEventListener('hashchange', () => setMode(location.hash === '#term' ? 'term' : 'brief'));
  requestAnimationFrame(() => { const b = modeBtns[mode]; pillBg.style.left = b.offsetLeft + 'px'; pillBg.style.width = b.offsetWidth + 'px'; });

  PW.claude.page = () => `I am on the Desk (${mode === 'term' ? 'terminal' : 'story'} view) for the ${S.asof} close. ` +
    `S&P 500 ${fmt.signedPct(spx.chg)}; ${up} of ${sp.length} members rose. Leading sector: ${secOrder[0].k} ${fmt.signedPct(secOrder[0].avg, 2)}; weakest: ${secOrder[secOrder.length - 1].k} ${fmt.signedPct(secOrder[secOrder.length - 1].avg, 2)}. ` +
    (fg ? `Fear & Greed ${Math.round(fg.score)} (${fg.rating}). ` : '') + 'Readings: ' + insights().join(' ');

  setTimeout(() => { boot.style.opacity = '0'; setTimeout(() => boot.remove(), 500); }, Math.max(0, 700 - (Date.now() - t0)));

  // ---------- the moving background: drift follows the market, speed follows the VIX ----------
  function flowField(cv) {
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0, h = 0;
    const resize = () => { w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr; ctx.fillStyle = '#04070d'; ctx.fillRect(0, 0, w, h); };
    resize();
    addEventListener('resize', resize);
    if (reduce) return;
    const vix = g['^VIX'] ? g['^VIX'].price : 20;
    const speed = (0.35 + Math.min(2.2, vix / 16)) * dpr;
    const drift = (g['^GSPC'] && g['^GSPC'].chg < 0 ? 0.25 : -0.25) * dpr;
    const cols = [css('--mood-1') || '#3b82f6', css('--mood-2') || '#06b6d4', '#ffb020'];
    const N = innerWidth < 800 ? 90 : 230;
    const parts = Array.from({ length: N }, () => ({ x: Math.random() * w, y: Math.random() * h, life: 100 + Math.random() * 300, c: Math.random() < 0.08 ? 2 : Math.random() < 0.5 ? 0 : 1 }));
    let last = 0;
    const frame = (time) => {
      requestAnimationFrame(frame);
      if (document.hidden || time - last < 30) return;
      last = time;
      ctx.fillStyle = 'rgba(4, 7, 13, 0.07)';
      ctx.fillRect(0, 0, w, h);
      for (const p of parts) {
        const a = Math.sin(p.x * 0.0011 + time * 0.00004) * 2.2 + Math.cos(p.y * 0.0015 - time * 0.00003) * 2.2;
        const nx = p.x + Math.cos(a) * speed, ny = p.y + Math.sin(a) * speed + drift;
        ctx.strokeStyle = cols[p.c];
        ctx.globalAlpha = p.c === 2 ? 0.35 : 0.22;
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny); ctx.stroke();
        p.x = nx; p.y = ny; p.life--;
        if (p.life < 0 || p.x < 0 || p.x > w || p.y < 0 || p.y > h) { p.x = Math.random() * w; p.y = Math.random() * h; p.life = 100 + Math.random() * 300; }
      }
      ctx.globalAlpha = 1;
    };
    requestAnimationFrame(frame);
  }
})();
