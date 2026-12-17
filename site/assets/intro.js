/* Home (index.html): a living engraving. A cloud of fine ivory particles drifts in a smooth curl-noise
   current, gathers into the word MARKET MANAGER, holds it, then dissolves back into the flow and forms
   again. Two colours only, ink #0B0F17 and ivory #EDE6D6, with depth from alpha and 'lighter'
   compositing. Everything is drawn by one draw(t): the simulation runs at a fixed step from a seeded
   start, so window.__seek(t) shows exactly the frame for time t (and pauses); window.__play() resumes. */
(async () => {
  'use strict';
  const { el, fmt, isNum } = PW;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body, root = document.getElementById('home');
  const [M, st] = await Promise.all([PW.optional('market.json'), PW.optional('status.json')]);
  await Promise.race([document.fonts.load('400 120px "Archivo Black"'), new Promise((r) => setTimeout(r, 1800))]);

  // ---------- the page around the canvas ----------
  const canvas = el('canvas', { class: 'h-canvas', 'aria-hidden': 'true' });
  const g = M ? Object.fromEntries((M.gauges || []).map((x) => [x.s, x])) : {};
  const spx = g['^GSPC'];
  const secs = M ? (M.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg) : [];
  const c0 = spx ? spx.chg : 0;
  const verb = c0 <= -1.5 ? 'Stocks tumbled' : c0 <= -0.6 ? 'Stocks slid' : c0 < -0.15 ? 'Stocks dipped' : c0 < 0.15 ? 'Stocks barely moved' : c0 < 0.6 ? 'Stocks edged up' : c0 < 1.5 ? 'Stocks rose' : 'Stocks rallied';
  const lead = secs.length ? (c0 < 0 ? secs[0] : secs[secs.length - 1]) : null;
  const asof = (st && st.asof) || (M && M.asof);
  const explore = el('div', { class: 'h-explore', hidden: true }, PW.EXPLORE.map(([grp, list]) => el('div', { class: 'ex-group' }, el('div', { class: 'ex-h', text: grp }),
    list.map(([h, label, about]) => el('a', { href: h }, el('strong', { text: label }), el('em', { text: about }))))));
  const toggleExplore = () => { explore.hidden = !explore.hidden; if (!explore.hidden) explore.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); };
  const item = (n, name, title, live, href, onclick) => el(href ? 'a' : 'button', { class: 'h-item', href: href || null, type: href ? null : 'button', onclick },
    el('span', { class: 'k' }, el('b', { text: n }), ' ', name), el('span', { class: 't', text: title }), el('span', { class: 'v', text: live }), el('span', { class: 'go', 'aria-hidden': 'true', text: '→' }));
  const A = PW.AUTHOR;
  root.append(canvas,
    el('header', { class: 'h-top' }, el('a', { class: 'h-brand', href: 'index.html', text: 'MARKET MANAGER' }),
      el('nav', { 'aria-label': 'Main' }, el('a', { href: 'brief.html', text: 'Brief' }), el('a', { href: 'desk.html', text: 'Desk' }),
        el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); PW.exploreMenu(e.currentTarget); }, text: 'Explore ▾' }))),
    el('h1', { class: 'sr-only', text: 'Market Manager' }),
    el('p', { class: 'h-tagline', text: 'a personal market terminal · the day as a story, a desk to dig in' }),
    el('div', { class: 'h-below' },
      el('nav', { class: 'h-index', 'aria-label': 'Start here' },
        item('01', 'Brief', 'The day, in two minutes', spx ? `${verb}${lead ? `; ${lead.name.toLowerCase()} led` : ''} · ${fmt.signedPct(spx.chg)}` : 'Eleven short chapters', 'brief.html'),
        item('02', 'Desk', 'A terminal for digging in', '24 panels · NVDA EARN · AAPL VS MSFT', 'desk.html'),
        item('03', 'Explore', 'Every chart and table', 'Market · Map · Screener · Calendar · Portfolio', null, toggleExplore)),
      explore,
      el('footer', { class: 'h-foot' }, asof ? `Data as of the ${fmt.date(asof)} ${st && st.intraday ? 'midday refresh' : 'close'} · ` : '', 'Built by ',
        el('a', { href: A.linkedin || A.github, target: '_blank', rel: 'noopener noreferrer', text: A.name }), ' · ', el('a', { href: A.github, target: '_blank', rel: 'noopener noreferrer', text: 'GitHub' }),
        ' · ', el('a', { href: 'about.html', text: 'How it works' }))));

  // ---------- seeded randomness and curl noise ----------
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const perm = new Uint8Array(512);
  { const r = mulberry(7), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => { const u = (h & 15) < 8 ? x : y, v = (h & 15) < 4 ? y : (h & 15) === 12 || (h & 15) === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  function noise(x, y, z) {  // improved Perlin noise, -1..1
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u), lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u), lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  }
  // the curl of a noise potential is divergence-free, so the current swirls without ever clumping
  const SCALE = 0.0019, EPS = 0.6, TSPEED = 0.04, FLOW = 30;  // FLOW: px per second per unit of noise slope
  function curl(x, y, t, out) {
    const z = t * TSPEED, sx = x * SCALE, sy = y * SCALE, e = EPS * SCALE;
    const dpdy = (noise(sx, sy + e, z) - noise(sx, sy - e, z)) / (2 * e), dpdx = (noise(sx + e, sy, z) - noise(sx - e, sy, z)) / (2 * e);
    out[0] = dpdy * FLOW; out[1] = -dpdx * FLOW;
  }

  // ---------- the word, rendered off-screen so the particles follow the real glyphs ----------
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, targets = new Float32Array(0), wordBox = { x0: 0, y0: 0, w: 0, h: 0 };
  function measureWord() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const two = W < 760, lines = two ? ['MARKET', 'MANAGER'] : ['MARKET MANAGER'];
    const off = document.createElement('canvas'), o = off.getContext('2d');
    const boxW = Math.min(W * (two ? 0.88 : 0.82), 1300);
    o.font = '400 100px "Archivo Black"';
    const wide = Math.max(...lines.map((l) => o.measureText(l).width));
    const fs = Math.min((100 * boxW) / wide, H * (two ? 0.15 : 0.22)), lh = fs * 1.02;
    off.width = Math.ceil(boxW + 8); off.height = Math.ceil(lh * lines.length + fs * 0.12);
    o.font = `400 ${fs}px "Archivo Black"`; o.textBaseline = 'top'; o.fillStyle = '#fff';
    lines.forEach((l, i) => o.fillText(l, (off.width - o.measureText(l).width) / 2, i * lh));
    const img = o.getImageData(0, 0, off.width, off.height).data, pts = [], step = Math.max(2, Math.round(fs / 42));
    for (let y = 0; y < off.height; y += step) for (let x = 0; x < off.width; x += step) if (img[(y * off.width + x) * 4 + 3] > 128) pts.push(x, y);
    wordBox = { x0: (W - off.width) / 2, y0: Math.max(80, H * (two ? 0.32 : 0.38) - off.height / 2), w: off.width, h: off.height };
    targets = new Float32Array(pts.length);
    for (let i = 0; i < pts.length; i += 2) { targets[i] = wordBox.x0 + pts[i]; targets[i + 1] = wordBox.y0 + pts[i + 1]; }
    document.documentElement.style.setProperty('--word-bottom', wordBox.y0 + wordBox.h + 'px');
  }

  // ---------- the particles ----------
  const TRAIL = 16, STEP = 1 / 60, LOOP = 15;  // seconds per cycle: flow, gather, hold, dissolve
  let N = 0, px, py, vxs, vys, tx, ty, alpha, delay, onWord, hist, head = 0, simStep = -1;
  function reset() {
    measureWord();
    const r = mulberry(20261216);
    N = Math.round(Math.max(2200, Math.min(7000, (W * H) / 190)));
    px = new Float32Array(N); py = new Float32Array(N); vxs = new Float32Array(N); vys = new Float32Array(N); tx = new Float32Array(N); ty = new Float32Array(N);
    alpha = new Float32Array(N); delay = new Float32Array(N); onWord = new Uint8Array(N); hist = new Float32Array(N * TRAIL * 2);
    const nT = targets.length / 2;
    for (let i = 0; i < N; i++) {
      px[i] = r() * W; py[i] = r() * H;
      onWord[i] = r() < 0.86 ? 1 : 0;  // most particles belong to the word; the rest stay in the current for depth
      const k = Math.floor(r() * nT) * 2;
      tx[i] = targets[k] + (r() - 0.5) * 1.4; ty[i] = targets[k + 1] + (r() - 0.5) * 1.4;
      alpha[i] = onWord[i] ? 0.3 + r() * 0.25 : 0.12 + r() * 0.12;  // depth: 0.12 to 0.55
      delay[i] = r() * 0.5 + ((tx[i] - wordBox.x0) / Math.max(1, wordBox.w)) * 0.7;  // the word forms in a soft sweep, left to right
      for (let h = 0; h < TRAIL; h++) { hist[(i * TRAIL + h) * 2] = px[i]; hist[(i * TRAIL + h) * 2 + 1] = py[i]; }
    }
    head = 0; simStep = 0;
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // how strongly a particle is held to its place in the word at cycle time c (seconds)
  const hold = (c, d) => smooth(2.4 + d, 5.8 + d, c) * (1 - smooth(11.2 + d * 0.5, 13.8 + d * 0.5, c));  // gather 2.4-7, held 7-11.2, dissolve 11.2-14.4, then flow
  const v = [0, 0];
  function step() {
    const t = simStep * STEP, c = (t + 2.4) % LOOP;  // start just before the gathering, so the word forms soon after the page opens
    head = (head + 1) % TRAIL;
    for (let i = 0; i < N; i++) {
      curl(px[i], py[i], t, v);
      let vx = v[0], vy = v[1], hw = 0;
      if (onWord[i]) {
        const w = hold(c, delay[i]);
        hw = w;
        if (w > 0) {
          const dx = tx[i] - px[i], dy = ty[i] - py[i], d = Math.hypot(dx, dy) || 1;
          const sp = Math.min(140, d * 2.2);   // brisk when far, slowing to a stop as they arrive
          const jit = 1 - 0.94 * w * w;         // the current keeps carrying them until they settle; held, it only trembles the engraving
          vx = vx * jit + (dx / d) * sp * w; vy = vy * jit + (dy / d) * sp * w;
        }
      }
      // momentum: each particle turns gradually toward where the field and the word want it, so paths curve instead of darting
      const k = onWord[i] ? 0.04 + 0.32 * hw * hw : 0.04;  // loose in the current, firm once held
      vxs[i] += (vx - vxs[i]) * k; vys[i] += (vy - vys[i]) * k;
      px[i] += vxs[i] * STEP; py[i] += vys[i] * STEP;
      let wrapped = false;
      if (px[i] < -20) { px[i] += W + 40; wrapped = true; } else if (px[i] > W + 20) { px[i] -= W + 40; wrapped = true; }
      if (py[i] < -20) { py[i] += H + 40; wrapped = true; } else if (py[i] > H + 20) { py[i] -= H + 40; wrapped = true; }
      const b = i * TRAIL * 2;
      if (wrapped) for (let h = 0; h < TRAIL; h++) { hist[b + h * 2] = px[i]; hist[b + h * 2 + 1] = py[i]; }
      hist[b + head * 2] = px[i]; hist[b + head * 2 + 1] = py[i];
    }
    simStep++;
  }

  // ---------- one function draws time t ----------
  const IVORY = '237, 230, 214', BANDS = 4;
  function draw(t) {
    const target = Math.floor(Math.max(0, t) / STEP);
    if (target < simStep || simStep < 0) reset();
    while (simStep < target) step();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0B0F17';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    // trails: one stroke per (depth band, age), fading toward the tail
    for (let band = 0; band < BANDS; band++) {
      const a0 = 0.12 + (band + 0.5) * (0.43 / BANDS);
      for (let age = 1; age < TRAIL; age++) {
        const h1 = (head - age + 1 + TRAIL) % TRAIL, h0 = (head - age + TRAIL) % TRAIL;
        ctx.strokeStyle = `rgba(${IVORY}, ${(a0 * (1 - age / TRAIL) * 0.9).toFixed(3)})`;
        ctx.beginPath();
        for (let i = band; i < N; i += BANDS) {
          const b = i * TRAIL * 2, x1 = hist[b + h1 * 2], y1 = hist[b + h1 * 2 + 1], x0 = hist[b + h0 * 2], y0 = hist[b + h0 * 2 + 1];
          if (Math.abs(x1 - x0) > 60 || Math.abs(y1 - y0) > 60) continue;
          ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        }
        ctx.stroke();
      }
    }
    // heads: fine dots, each at its own depth
    for (let i = 0; i < N; i++) {
      ctx.fillStyle = `rgba(${IVORY}, ${alpha[i].toFixed(2)})`;
      ctx.fillRect(px[i] - 0.6, py[i] - 0.6, 1.2, 1.2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- play, seek, resize ----------
  let playing = !reduce, t0 = performance.now(), last = 0;
  function loop(now) {
    if (!playing) return;
    let t = (now - t0) / 1000;
    if (t - last > 0.5) { t0 += (t - last - STEP) * 1000; t = last + STEP; }  // after a hidden tab, carry on instead of racing to catch up
    last = t;
    draw(t);
    requestAnimationFrame(loop);
  }
  window.__seek = (t) => { playing = false; last = t; draw(t); };
  window.__play = () => { if (playing) return; playing = true; t0 = performance.now() - last * 1000; requestAnimationFrame(loop); };
  let rt = null;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { simStep = -1; draw(last); }, 200); });
  if (reduce) draw(8.5); else requestAnimationFrame(loop);  // with reduced motion, show the word held still
  body.classList.add('go');
})();
