/* Home (index.html): the name arrives with the market. The S&P 500's last six months draw across the
   screen and reveal "Market Manager", which then sets in bold; below it, today's numbers and the three
   ways in: the Brief, the Desk, and the detailed pages. The full opening plays on the first visit; later
   visits get a short one, and any key or click skips it. */
(async () => {
  'use strict';
  const { el, svg, fmt, isNum } = PW;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const quick = reduce || localStorage.getItem('pw.home.seen') === '1';
  localStorage.setItem('pw.home.seen', '1');
  const body = document.body, root = document.getElementById('home');

  // the data, with a short limit so a slow connection never holds the opening back
  const timeout = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
  const [M, fg, st] = await Promise.race([
    Promise.all([PW.optional('market.json'), PW.optional('feargreed.json'), PW.optional('status.json')]),
    timeout(2500).then(() => [null, null, null]),
  ]);
  const g = M ? Object.fromEntries((M.gauges || []).map((x) => [x.s, x])) : {};

  // the line: six months of the S&P 500, or a gentle curve when the data is late
  const closes = M && M.spy ? M.spy.c.filter(isNum).slice(-127) : [];
  const pts = closes.length > 2 ? closes : Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 6) * 4 + i * 0.25);
  const lo = Math.min(...pts), hi = Math.max(...pts);
  const P = pts.map((v, i) => [(i / (pts.length - 1)) * 1000, 210 - ((v - lo) / (hi - lo || 1)) * 180]);
  const d = 'M' + P.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  const last = P[P.length - 1];
  const line = svg('svg', { class: 'h-line', viewBox: '0 0 1000 240', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('path', { class: 'glow', d, pathLength: 1 }), svg('path', { class: 'ink', d, pathLength: 1 }));
  const dot = el('i', { class: 'h-dot', style: { left: (last[0] / 10) + '%', top: (last[1] / 240) * 100 + '%' } });

  const word = el('h1', { class: 'h-word' }, el('span', { class: 'a', text: 'MARKET' }), el('span', { class: 'b', text: 'MANAGER' }));

  // today, in one line
  const spx = g['^GSPC'], nas = g['^IXIC'], ten = g['^TNX'];
  const asof = (st && st.asof) || (M && M.asof);
  const when = st && st.intraday ? 'midday prices, ' + fmt.date(asof) : asof ? `the ${fmt.date(asof)} close` : 'the latest close';
  const item = (label, val, chg) => el('span', null, label + ' ', el('b', { text: val }), isNum(chg) ? [' ', el('em', { class: chg >= 0 ? 'pos' : 'neg', text: fmt.signedPct(chg) })] : '');
  const readout = el('div', { class: 'h-read' },
    spx ? item('S&P 500', fmt.num(spx.price, 2), spx.chg) : null, nas ? item('NASDAQ', fmt.num(nas.price, 2), nas.chg) : null,
    ten ? item('10Y', fmt.num(ten.price, 2) + '%', null) : null, fg ? item('FEAR & GREED', String(Math.round(fg.score)), null) : null,
    el('span', { class: 'when', text: 'as of ' + when }));

  // a one-line preview of the Brief
  const secs = M ? (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg) : [];
  const c = spx ? spx.chg : 0;
  const verb = c <= -1.5 ? 'Stocks tumbled' : c <= -0.6 ? 'Stocks slid' : c < -0.15 ? 'Stocks dipped' : c < 0.15 ? 'Stocks barely moved' : c < 0.6 ? 'Stocks edged up' : c < 1.5 ? 'Stocks rose' : 'Stocks rallied';
  const lead = secs.length ? (c < 0 ? secs[0] : secs[secs.length - 1]) : null;
  const preview = spx ? `${verb}${lead ? `; ${lead.name.toLowerCase()} led` : ''}.` : 'The day, in seven short chapters.';

  // the three ways in
  const explore = el('div', { class: 'h-explore', hidden: true }, PW.EXPLORE.map(([grp, list]) => el('div', { class: 'ex-group' }, el('div', { class: 'ex-h', text: grp }),
    list.map(([h, label, about]) => el('a', { href: h }, el('strong', { text: label }), el('em', { text: about }))))));
  const door = (n, title, about, liveText, href, onclick) => el(href ? 'a' : 'button', { class: 'h-door', href: href || null, type: href ? null : 'button', onclick: onclick || null },
    el('span', { class: 'n', text: n }), el('b', { text: title }), el('span', { class: 'about', text: about }), el('span', { class: 'live', text: liveText }), el('span', { class: 'arr', 'aria-hidden': 'true', text: '→' }));
  const toggleExplore = () => { explore.hidden = !explore.hidden; if (!explore.hidden) explore.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); };
  const doors = el('nav', { class: 'h-doors', 'aria-label': 'Start here' },
    door('01', 'Brief', 'The day, told in two minutes', preview, 'brief.html'),
    door('02', 'Desk', 'A terminal: 24 panels and a command line', 'Try NVDA, GAINERS or HELP', 'desk.html'),
    door('03', 'Explore', 'Every chart and table in detail', 'Market · Map · Screener · Calendar · Portfolio', null, toggleExplore));

  const A = PW.AUTHOR;
  const mine = (PF.load() || {}).positions;
  root.append(el('div', { class: 'h-grid', 'aria-hidden': 'true' }), el('div', { class: 'h-glow', 'aria-hidden': 'true' }),
    el('div', { class: 'h-center' },
      el('div', { class: 'h-kicker', text: 'A PERSONAL MARKET TERMINAL' }),
      el('div', { class: 'h-mark' }, line, dot, word),
      el('p', { class: 'h-tag', text: 'Read the day in two minutes, dig in at the Desk, then go as deep as you like.' }),
      readout, doors, explore),
    el('footer', { class: 'h-foot' }, 'Built by ', el('a', { href: A.linkedin || A.github, target: '_blank', rel: 'noopener noreferrer', text: A.name }),
      ' · ', el('a', { href: A.github, target: '_blank', rel: 'noopener noreferrer', text: 'GitHub' }), ' · ', el('a', { href: 'about.html', text: 'How it works' }),
      mine && mine.length ? [' · ', el('a', { href: 'portfolio.html', text: 'Your portfolio' })] : null),
    el('button', { class: 'h-skip', type: 'button', onclick: () => skip(), text: 'SKIP ›' }));

  // play
  body.classList.add(quick ? 'quick' : 'full');
  requestAnimationFrame(() => body.classList.add('go'));
  const skip = () => body.classList.add('skip');
  const done = setTimeout(() => body.classList.add('done'), quick ? 1200 : 3400);
  ['pointerdown', 'wheel'].forEach((ev) => addEventListener(ev, () => { if (!body.classList.contains('done')) skip(); }, { once: true, passive: true }));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    if (!body.classList.contains('done')) { skip(); clearTimeout(done); body.classList.add('done'); }
    if (e.key === '1' || (e.key === 'Enter' && document.activeElement === document.body)) location.href = 'brief.html';
    else if (e.key === '2') location.href = 'desk.html';
    else if (e.key === '3') toggleExplore();
  });
})();
