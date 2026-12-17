/* Home (index.html): the name is made of the market. About 1,100 companies, each a dot colored by
   today's move, start as the Brief's crowd chart (losers left, winners right) and flow up into the
   letters of "Market Manager", keeping that order, so the name itself shows the day. Hover a dot to see
   which company it is, click it to open that stock; the cursor gently parts the dots. Choosing the Brief
   sends the dots back into the crowd before the page changes, so the two pages flow into each other. */
(async () => {
  'use strict';
  const { el, fmt, isNum } = PW;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const quick = localStorage.getItem('pw.home.seen') === '1';
  localStorage.setItem('pw.home.seen', '1');
  const body = document.body, root = document.getElementById('home');

  const [MH, M, fg, st] = await Promise.all([PW.optional('maphistory.json'), PW.optional('market.json'), PW.optional('feargreed.json'), PW.optional('status.json')]);
  await Promise.race([Promise.all([document.fonts.load('800 120px "Unbounded"'), document.fonts.load('700 120px "Space Grotesk"')]), new Promise((r) => setTimeout(r, 1800))]);

  // the companies: today's move for each, sorted from the biggest loser to the biggest winner
  let cos = MH && MH.chg ? Object.entries(MH.chg).map(([t, a]) => ({ t, c: a[a.length - 1] })).filter((x) => isNum(x.c)) : [];
  if (cos.length < 200) cos = Array.from({ length: 900 }, (_, i) => ({ t: '', c: Math.sin(i) * 2 }));
  cos.sort((a, b) => a.c - b.c);
  const g = M ? Object.fromEntries((M.gauges || []).map((x) => [x.s, x])) : {};
  const spx = g['^GSPC'];
  const asof = (st && st.asof) || (M && M.asof);
  const when = st && st.intraday ? `midday, ${fmt.date(asof)}` : asof ? `the ${fmt.date(asof)} close` : 'the latest close';
  const up = cos.filter((x) => x.c > 0).length;

  // ---------- page ----------
  const canvas = el('canvas', { class: 'h-canvas', 'aria-hidden': 'true' });
  const tip = el('div', { class: 'h-tip', role: 'status' });
  const secs = M ? (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg) : [];
  const c0 = spx ? spx.chg : 0;
  const verb = c0 <= -1.5 ? 'Stocks tumbled' : c0 <= -0.6 ? 'Stocks slid' : c0 < -0.15 ? 'Stocks dipped' : c0 < 0.15 ? 'Stocks barely moved' : c0 < 0.6 ? 'Stocks edged up' : c0 < 1.5 ? 'Stocks rose' : 'Stocks rallied';
  const lead = secs.length ? (c0 < 0 ? secs[0] : secs[secs.length - 1]) : null;
  const explore = el('div', { class: 'h-explore', hidden: true }, PW.EXPLORE.map(([grp, list]) => el('div', { class: 'ex-group' }, el('div', { class: 'ex-h', text: grp }),
    list.map(([h, label, about]) => el('a', { href: h }, el('strong', { text: label }), el('em', { text: about }))))));
  const item = (n, name, title, live, href, onclick) => el(href ? 'a' : 'button', { class: 'h-item', href: href || null, type: href ? null : 'button', onclick },
    el('span', { class: 'k' }, el('b', { text: n }), ' ', name), el('span', { class: 't', text: title }), el('span', { class: 'v', text: live }),
    el('span', { class: 'go', 'aria-hidden': 'true', text: '→' }));
  const go = (href) => (e) => { e.preventDefault(); leave(href); };
  const toggleExplore = () => { explore.hidden = !explore.hidden; if (!explore.hidden) explore.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); };
  const A = PW.AUTHOR;
  const caption = el('p', { class: 'h-cap' },
    el('span', null, el('b', { text: fmt.int(cos.length) }), ' companies, one dot each, ordered from today’s biggest loser to its biggest winner'),
    spx ? el('span', null, 'S&P 500 ', el('b', { class: spx.chg >= 0 ? 'pos' : 'neg', text: fmt.signedPct(spx.chg) }), ` · ${up} up, ${cos.length - up} down`) : null,
    el('span', { class: 'when', text: 'as of ' + when }));
  root.append(canvas, tip,
    el('header', { class: 'h-top' }, el('a', { class: 'h-brand', href: 'index.html' }, PW.logo(), el('span', { text: 'MARKET MANAGER' })),
      el('nav', { 'aria-label': 'Main' }, el('a', { href: 'brief.html', onclick: go('brief.html'), text: 'Brief' }), el('a', { href: 'desk.html', onclick: go('desk.html'), text: 'Desk' }),
        el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); PW.exploreMenu(e.currentTarget); }, text: 'Explore ▾' }))),
    el('h1', { class: 'sr-only', text: 'Market Manager' }),
    el('div', { class: 'h-below' }, caption,
      el('nav', { class: 'h-index', 'aria-label': 'Start here' },
        item('01', 'Brief', 'The day, in two minutes', spx ? `${verb}${lead ? `; ${lead.name.toLowerCase()} led` : ''}.` : 'Eleven short chapters', 'brief.html', go('brief.html')),
        item('02', 'Desk', 'A terminal for digging in', '24 panels · NVDA EARN · AAPL VS MSFT', 'desk.html', go('desk.html')),
        item('03', 'Explore', 'Every chart and table', 'Market · Map · Screener · Calendar · Portfolio', null, toggleExplore)),
      explore,
      el('footer', { class: 'h-foot' }, 'Built by ', el('a', { href: A.linkedin || A.github, target: '_blank', rel: 'noopener noreferrer', text: A.name }),
        ' · ', el('a', { href: A.github, target: '_blank', rel: 'noopener noreferrer', text: 'GitHub' }), ' · ', el('a', { href: 'about.html', text: 'How it works' }))));

  // ---------- the dots ----------
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0, dot = 2.4, nameBox = null;
  const heat = (x) => {
    const t = Math.max(-1, Math.min(1, x / 3)), mid = [92, 106, 130], to = t < 0 ? [255, 84, 96] : [34, 214, 138], a = Math.pow(Math.abs(t), 0.8);
    return `rgb(${mid.map((v, k) => Math.round(v + (to[k] - v) * a)).join(',')})`;
  };
  const P = cos.map((co) => ({ t: co.t, c: co.c, col: heat(co.c), x: 0, y: 0, sx: 0, sy: 0, tx: 0, ty: 0, cx: 0, cy: 0, ox: 0, oy: 0, ph: Math.random() * 6.28, delay: 0, extra: false }));

  function layout() {
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const two = W < 760, lines = two ? ['MARKET', 'MANAGER'] : ['MARKET MANAGER'];
    const off = document.createElement('canvas'), o = off.getContext('2d');
    const boxW = Math.min(W * (two ? 0.88 : 0.84), 1240);
    o.font = '800 100px "Unbounded"';
    const wide = Math.max(...lines.map((l) => o.measureText(l).width));
    const fs = Math.min((100 * boxW) / wide, H * (two ? 0.16 : 0.2));
    const lh = fs * 0.98;
    off.width = Math.ceil(boxW + 4);
    off.height = Math.ceil(lh * lines.length + fs * 0.1);
    o.font = `800 ${fs}px "Unbounded"`;
    o.textBaseline = 'top';
    o.fillStyle = '#fff';
    lines.forEach((l, i) => o.fillText(l, (off.width - o.measureText(l).width) / 2, i * lh));
    const img = o.getImageData(0, 0, off.width, off.height).data;
    const sample = (s) => {
      const pts = [];
      for (let y = s / 2, row = 0; y < off.height; y += s * 0.87, row++) {
        for (let x = (row % 2 ? s : s / 2); x < off.width; x += s) if (img[(Math.floor(y) * off.width + Math.floor(x)) * 4 + 3] > 140) pts.push([x, y]);
      }
      return pts;
    };
    let s = Math.max(4, fs / 14), pts = sample(s);
    for (let it = 0; it < 14 && Math.abs(pts.length - P.length) > P.length * 0.06; it++) { s *= Math.sqrt(pts.length / P.length); pts = sample(s); }
    const x0 = (W - off.width) / 2, y0 = Math.max(70, H * (two ? 0.3 : 0.36) - off.height / 2);
    nameBox = { x0, y0, w: off.width, h: off.height };
    dot = Math.max(1.4, s * 0.4);
    // the targets keep the crowd's order: left to right in the name is loser to winner
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const n = Math.min(pts.length, P.length);
    const pick = Array.from({ length: n }, (_, i) => pts[Math.floor((i * pts.length) / n)]);
    const idx = Array.from({ length: n }, (_, i) => Math.floor((i * P.length) / n));
    const used = new Set(idx);
    idx.forEach((pi, k) => { const p = P[pi]; p.tx = x0 + pick[k][0]; p.ty = y0 + pick[k][1]; p.extra = false; });
    P.forEach((p, i) => { if (!used.has(i)) { p.extra = true; p.tx = Math.random() * W; p.ty = y0 + off.height + 40 + Math.random() * (H - y0 - off.height - 40); } });
    // the crowd: the Brief's chart of the day, dots stacked by their move
    const lim = 6, bins = new Map(), cy = Math.min(H * 0.62, y0 + off.height + 150);
    P.forEach((p) => {
      const x = W * 0.08 + ((Math.max(-lim, Math.min(lim, p.c)) + lim) / (2 * lim)) * W * 0.84, b = Math.round(x / (dot * 2.6)), k = bins.get(b) || 0;
      bins.set(b, k + 1);
      p.cx = b * dot * 2.6; p.cy = cy + Math.ceil(k / 2) * dot * 2.6 * (k % 2 ? -1 : 1);
    });
    document.documentElement.style.setProperty('--name-bottom', y0 + off.height + 'px');
  }

  // ---------- motion ----------
  // The dots travel in ribbons: each belongs to one of a few streams that sweep out in wide, crossing
  // arcs before landing, with a little overshoot, and leave short trails while they move. Once the
  // name is formed, a slow pulse rolls through it, and the cursor parts the dots like water.
  let phase = 'gather', t0 = performance.now(), leaving = null, mouse = { x: -999, y: -999 }, hover = null;
  const DUR = reduce ? 1 : quick ? 1300 : 2600, SPREAD = reduce ? 0 : quick ? 500 : 1300, HOLD = reduce || quick ? 150 : 650;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const settle = (x) => { const c = 1.35; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };  // ease-out with a soft overshoot
  const bez = (a, c, b, e) => (1 - e) * (1 - e) * a + 2 * (1 - e) * e * c + e * e * b;
  function plan(from) {  // a curved path from where each dot is now to its place in the name
    const STREAMS = 7;
    P.forEach((p, i) => {
      p.sx = from === 'now' ? p.x : p.cx; p.sy = from === 'now' ? p.y : p.cy;
      const s = Math.min(STREAMS - 1, Math.floor(((p.tx - nameBox.x0) / Math.max(1, nameBox.w)) * STREAMS));
      const side = s % 2 ? 1 : -1, mx = (p.sx + p.tx) / 2, my = (p.sy + p.ty) / 2;
      p.kx = mx + side * (W * 0.18 + Math.sin(i * 1.7) * 60) * (0.6 + 0.4 * Math.cos(s));
      p.ky = my - (H * 0.28 + s * 14) * (0.7 + 0.3 * Math.sin(i * 0.37)) * (side > 0 ? 1 : 0.55);
      p.delay = HOLD + (s / STREAMS) * SPREAD * 0.75 + ((i * 7919) % 97) / 97 * SPREAD * 0.25;
    });
  }
  function start() {
    layout();
    P.forEach((p) => { p.x = p.cx; p.y = p.cy; });
    plan('crowd');
    phase = 'gather';
    t0 = performance.now();
    body.classList.add('go');
    setTimeout(() => body.classList.add('done'), DUR + SPREAD + HOLD + 150);
  }
  function leave(href) {
    if (reduce || leaving) { location.href = href; return; }
    leaving = href;
    const toCrowd = href === 'brief.html';
    P.forEach((p, i) => {
      p.sx = p.x; p.sy = p.y;
      p.ex = toCrowd ? p.cx : W / 2 + (p.x - W / 2) * 2.2; p.ey = toCrowd ? p.cy : H / 2 + (p.y - H / 2) * 2.2;
      p.kx = (p.sx + p.ex) / 2 + Math.sin(i) * 120; p.ky = Math.min(p.sy, p.ey) - 80 - (i % 9) * 10;
      p.delay = ((i * 7919) % 101) / 101 * 220;
    });
    phase = 'leave';
    t0 = performance.now();
    body.classList.add('leaving');
    setTimeout(() => { location.href = href; }, toCrowd ? 1050 : 700);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const t = now - t0, moving = phase !== 'rest';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (moving && !reduce) { ctx.fillStyle = 'rgba(4, 7, 13, 0.24)'; ctx.fillRect(0, 0, W, H); }  // short trails while the dots travel
    else ctx.clearRect(0, 0, W, H);
    if (phase === 'gather' && t > DUR + SPREAD + HOLD + 80) phase = 'rest';
    const wave = ((now / 5200) % 1.35 - 0.15) * W;  // the pulse that rolls through the name
    let near = null, best = 12 * 12;
    for (const p of P) {
      let x, y, lift = 0, glow = 0;
      if (phase === 'gather') {
        if (t < HOLD) { x = p.sx + Math.sin(now * 0.004 + p.ph) * 1.2; y = p.sy + Math.cos(now * 0.003 + p.ph) * 1.2; }
        else {
          const k = Math.max(0, Math.min(1, (t - p.delay) / DUR)), e = settle(easeOut(k) * 0.999 + 0.001 * k);
          const pe = Math.min(1, easeOut(k));
          x = bez(p.sx, p.kx, p.tx, pe) + (p.tx - bez(p.sx, p.kx, p.tx, 1)) * 0 + (e - pe) * (p.tx - p.sx) * 0.08;
          y = bez(p.sy, p.ky, p.ty, pe) + (e - pe) * (p.ty - p.sy) * 0.08;
        }
      } else if (phase === 'leave') {
        const k = Math.max(0, Math.min(1, (t - p.delay) / 780)), e = k * k * (3 - 2 * k);
        x = bez(p.sx, p.kx, p.ex, e); y = bez(p.sy, p.ky, p.ey, e);
      } else {
        const dw = (p.tx - wave) / 70;
        lift = Math.exp(-dw * dw);
        glow = lift;
        x = p.tx + Math.sin(now * 0.0011 + p.ph) * 0.45;
        y = p.ty + Math.cos(now * 0.0009 + p.ph) * 0.45 - lift * 3;
      }
      if (phase !== 'leave') {  // the cursor parts the dots, and they flow back
        const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy, R = 90;
        let px = 0, py = 0;
        if (d2 < R * R && !reduce) { const d = Math.sqrt(d2) || 1, f = ((R - d) / R) ** 2 * 30; px = (dx / d) * f; py = (dy / d) * f; }
        p.ox += (px - p.ox) * 0.14; p.oy += (py - p.oy) * 0.14;
        x += p.ox; y += p.oy;
        if (!p.extra && d2 < best && p.t) { best = d2; near = p; }
      }
      p.x = x; p.y = y;
      ctx.globalAlpha = p.extra ? 0.14 : Math.min(1, 0.82 + glow * 0.3);
      ctx.fillStyle = glow > 0.35 ? '#fff6e0' : p.col;
      ctx.beginPath();
      ctx.arc(x, y, (p === hover ? dot * 1.9 : p.extra ? dot * 0.7 : dot) * (1 + glow * 0.35), 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (near !== hover) {
      hover = near;
      canvas.style.cursor = hover ? 'pointer' : 'default';
      if (hover) { tip.replaceChildren(el('b', { text: hover.t }), ' ', el('span', { class: hover.c >= 0 ? 'pos' : 'neg', text: fmt.signedPct(hover.c) })); tip.style.opacity = '1'; }
      else tip.style.opacity = '0';
    }
    if (hover) { tip.style.left = hover.x + 12 + 'px'; tip.style.top = hover.y - 30 + 'px'; }
  }
  addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
  addEventListener('pointerleave', () => { mouse = { x: -999, y: -999 }; });
  canvas.addEventListener('click', () => {
    if (phase === 'gather') { t0 = -1e9; phase = 'rest'; return; }
    if (hover && hover.t) location.href = 'stock.html?t=' + encodeURIComponent(hover.t);
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    if (phase === 'gather') { t0 = -1e9; phase = 'rest'; }
    if (e.key === '1') leave('brief.html');
    else if (e.key === '2') leave('desk.html');
    else if (e.key === '3') toggleExplore();
  });
  let rt = null;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); P.forEach((p) => { p.x = p.tx; p.y = p.ty; }); phase = 'rest'; }, 150); });
  start();
  requestAnimationFrame(frame);
})();
