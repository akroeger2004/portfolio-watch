/* Home (index.html): a living engraving. Fine particles ride an invisible curl-noise current and flow in to
   engrave MARKET MANAGER; the tagline rises beneath it. Every particle belongs to the word: there is no
   background field.
   Timeline (seconds): the particles start just outside the frame and stream in from every side along the current
   (mostly from the left), already entering at 0; the word assembles left to right by about 3; at 3.2 the tagline
   rises 12px and fades in; by about 4.5 the lockup holds, and the letters keep breathing.
   Rules: two tones (ink #0B0F17, ivory #EDE6D6), depth from alpha with 'lighter' compositing; every visual is
   computed from t by window.seek(t). The particles are integrated once, at a fixed 1/60 s step from a warm-up
   at t = -1 s, in a worker; seek reads and interpolates the stored positions. Past the timeline the worker keeps
   integrating a few seconds ahead of playback into a ring buffer, so the letters stay alive. Randomness comes
   only from a seeded PRNG. With ?render the requestAnimationFrame loop does not start, so frames can be
   rendered one by one.
   Interaction (live playback only): the pointer or a finger drags the particles near it and parts the letters,
   which settle back. It bends positions at draw time and never feeds the simulation, so seek(t) stays exact. */
(async () => {
  'use strict';
  const { el, fmt, isNum } = PW;
  const RENDER = new URLSearchParams(location.search).has('render');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.getElementById('home');
  const WORD = 'MARKET MANAGER';
  const TAGLINE = 'A personal market terminal — the day as a story, your portfolio at the center';
  const INK = '#0B0F17', IVORY = '237, 230, 214';
  const [M0, st] = await Promise.all([PW.optional('market.json'), PW.optional('status.json')]);
  await Promise.all([document.fonts.load('400 120px "Archivo Black"'), document.fonts.load('400 20px "IBM Plex Mono"')]).catch(() => null);

  // ---------- the page around the stage ----------
  const canvas = el('canvas', { class: 'h-canvas', 'aria-hidden': 'true' });
  const g = M0 ? Object.fromEntries((M0.gauges || []).map((x) => [x.s, x])) : {};
  const spx = g['^GSPC'];
  const secs = M0 ? (M0.sectors || []).filter((x) => isNum(x.chg)).sort((a, b) => a.chg - b.chg) : [];
  const c0 = spx ? spx.chg : 0;
  const verb = c0 <= -1.5 ? 'Stocks tumbled' : c0 <= -0.6 ? 'Stocks slid' : c0 < -0.15 ? 'Stocks dipped' : c0 < 0.15 ? 'Stocks barely moved' : c0 < 0.6 ? 'Stocks edged up' : c0 < 1.5 ? 'Stocks rose' : 'Stocks rallied';
  const lead = secs.length ? (c0 < 0 ? secs[0] : secs[secs.length - 1]) : null;
  const asof = (st && st.asof) || (M0 && M0.asof);
  const explore = el('div', { class: 'h-explore', hidden: true }, PW.EXPLORE.map(([grp, list]) => el('div', { class: 'ex-group' }, el('div', { class: 'ex-h', text: grp }),
    list.map(([h, label, about]) => el('a', { href: h }, el('strong', { text: label }), el('em', { text: about }))))));
  const item = (n, name, title, live, href, onclick) => el(href ? 'a' : 'button', { class: 'h-item', href: href || null, type: href ? null : 'button', onclick },
    el('span', { class: 'k' }, el('b', { text: n }), ' ', name), el('span', { class: 't', text: title }), el('span', { class: 'v', text: live }), el('span', { class: 'go', 'aria-hidden': 'true', text: '→' }));
  const A = PW.AUTHOR;
  const below = el('div', { class: 'h-below' },
    el('nav', { class: 'h-index', 'aria-label': 'Start here' },
      item('01', 'Brief', 'The day, in two minutes', spx ? `${verb}${lead ? `; ${lead.name.toLowerCase()} led` : ''} · ${fmt.signedPct(spx.chg)}` : 'Eleven short chapters', 'brief.html'),
      item('02', 'Desk', 'A terminal for digging in', 'Panels · a command line · NVDA EARN', 'desk.html'),
      item('03', 'Portfolio', 'Your holdings, live', (() => { const pf = PF.load(); return pf && pf.positions && pf.positions.length ? `${pf.positions.length} holdings · look-through · what if` : 'Try the sample, or add yours'; })(), 'portfolio.html'),
      item('04', 'Explore', 'Every chart and table', 'Market · Map · Screener · Calendar', null, () => { explore.hidden = !explore.hidden; })),
    explore,
    el('footer', { class: 'h-foot' }, asof ? `Data as of the ${fmt.date(asof)} ${st && st.intraday ? 'intraday update' : 'close'} · ` : '', 'Built by ',
      el('a', { href: A.linkedin || A.github, target: '_blank', rel: 'noopener noreferrer', text: A.name }), ' · ', el('a', { href: A.github, target: '_blank', rel: 'noopener noreferrer', text: 'GitHub' }),
      ' · ', el('a', { href: 'about.html', text: 'How it works' })));
  root.append(canvas,
    el('header', { class: 'h-top' }, el('a', { class: 'h-brand', href: 'index.html', text: 'MARKET MANAGER' }),
      el('nav', { 'aria-label': 'Main' }, el('a', { href: 'brief.html', text: 'Brief' }), el('a', { href: 'desk.html', text: 'Desk' }), el('a', { href: 'portfolio.html', text: 'Portfolio' }),
        el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); PW.exploreMenu(e.currentTarget); }, text: 'Explore ▾' }))),
    el('h1', { class: 'sr-only', text: 'Market Manager' }), el('p', { class: 'sr-only', text: TAGLINE }), below);

  // ---------- stage geometry and the glyph targets ----------
  const ctx = canvas.getContext('2d');
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const narrow = W < 760;
  const N = narrow ? 3200 : 6000;
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rnd = mulberry(1216);
  // the word spans 62% of the frame (two lines on a phone), rendered off-screen in Archivo Black
  const lines = narrow ? ['MARKET', 'MANAGER'] : [WORD];
  const off = document.createElement('canvas'), o = off.getContext('2d');
  o.font = '400 100px "Archivo Black"';
  const spanW = W * (narrow ? 0.84 : 0.62);
  const fs = (100 * spanW) / Math.max(...lines.map((l) => o.measureText(l).width)), lh = fs * 1.0;
  off.width = Math.ceil(spanW + 8); off.height = Math.ceil(lh * lines.length + fs * 0.08);
  o.font = `400 ${fs}px "Archivo Black"`; o.textBaseline = 'top'; o.fillStyle = '#fff';
  lines.forEach((l, i) => o.fillText(l, (off.width - o.measureText(l).width) / 2, i * lh));
  const img = o.getImageData(0, 0, off.width, off.height).data, mask = [];
  for (let y = 0; y < off.height; y++) for (let x = 0; x < off.width; x++) if (img[(y * off.width + x) * 4 + 3] > 128) mask.push(x, y);
  const cx = W / 2, cy = narrow ? H * 0.38 : H * 0.4;  // above the middle, leaving room for the tagline and the index
  const tg = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const k = Math.floor(rnd() * (mask.length / 2)) * 2;
    tg[i * 2] = cx + mask[k] - off.width / 2 + (rnd() - 0.5) * 4;              // ±2px jitter: feathered edges
    tg[i * 2 + 1] = cy + mask[k + 1] - off.height / 2 + (rnd() - 0.5) * 4;
  }
  const wordBottom = cy + off.height / 2;

  // ---------- the simulation, integrated once in a worker ----------
  const WARM = 1.0, T_END = 5.5, STEPS = Math.round((WARM + T_END) * 60) + 1;
  const pos = new Float32Array(STEPS * N * 2);
  let ready = -1;  // last step received
  const workerSrc = `
    const mulberry = ${mulberry.toString()};
    let go = null;
    onmessage = (e) => { if (e.data.upto) { if (go) go(e.data.upto); return; }
      const { N, W, H, tg, STEPS, WARM, AHEAD } = e.data;
      const r = mulberry(20261216);
      // seeded 3D simplex noise (after Gustavson)
      const perm = new Uint8Array(512); { const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
      const G = [1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1];
      const F3 = 1 / 3, G3 = 1 / 6;
      function simplex(x, y, z) {
        const s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) * G3;
        const x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t);
        let i1, j1, k1, i2, j2, k2;
        if (x0 >= y0) { if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } }
        else { if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } }
        const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3, x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3, x3 = x0 - 0.5, y3 = y0 - 0.5, z3 = z0 - 0.5;
        const ii = i & 255, jj = j & 255, kk = k & 255;
        const c = (gi, a, b, d) => { gi = (gi % 12) * 3; return G[gi] * a + G[gi + 1] * b + G[gi + 2] * d; };
        let n = 0, q;
        q = 0.6 - x0 * x0 - y0 * y0 - z0 * z0; if (q > 0) { q *= q; n += q * q * c(perm[ii + perm[jj + perm[kk]]], x0, y0, z0); }
        q = 0.6 - x1 * x1 - y1 * y1 - z1 * z1; if (q > 0) { q *= q; n += q * q * c(perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]], x1, y1, z1); }
        q = 0.6 - x2 * x2 - y2 * y2 - z2 * z2; if (q > 0) { q *= q; n += q * q * c(perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]], x2, y2, z2); }
        q = 0.6 - x3 * x3 - y3 * y3 - z3 * z3; if (q > 0) { q *= q; n += q * q * c(perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]], x3, y3, z3); }
        return 32 * n;
      }
      // the potential: scale 0.0016/px, a slow time axis, a second octave at 2.1x frequency and 0.35 weight; its
      // curl, by finite differences with eps = 1px, is divergence-free, so the flow never clumps. The curl is
      // scaled (not normalised, which would break that) so its median magnitude is 1.
      const SC = 0.0016, TS = 0.05;
      const psi = (x, y, t) => simplex(x * SC, y * SC, t * TS) + 0.35 * simplex(x * SC * 2.1 + 31.7, y * SC * 2.1 - 17.3, t * TS * 2.1);
      const cv = [0, 0];
      const curlAt = (x, y, t) => { cv[0] = (psi(x, y + 1, t) - psi(x, y - 1, t)) * 0.5; cv[1] = -(psi(x + 1, y, t) - psi(x - 1, y, t)) * 0.5; };
      const mags = [];
      for (let gx = 0; gx < 48; gx++) for (let gy = 0; gy < 27; gy++) { curlAt((gx + 0.5) * W / 48, (gy + 0.5) * H / 27, 0); mags.push(Math.hypot(cv[0], cv[1])); }
      mags.sort((a, b) => a - b);
      const K = 1 / (mags[mags.length >> 1] || 1);
      const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
      const px = new Float32Array(N), py = new Float32Array(N), sp = new Float32Array(N), hold = new Float32Array(N), rr = new Float32Array(N), tA = new Int32Array(N);
      // 1.4-2px per step; 15% curl kept once settled so the letters breathe
      // they start just outside the frame, most on the left where the current comes from
      for (let i = 0; i < N; i++) {
        const side = r(), u = r(), d = 6 + r() * 140;
        if (side < 0.34) { px[i] = -d; py[i] = u * H; } else if (side < 0.52) { px[i] = W + d; py[i] = u * H; }
        else if (side < 0.76) { px[i] = u * W; py[i] = -d; } else { px[i] = u * W; py[i] = H + d; }
        sp[i] = 1.4 + r() * 0.6; hold[i] = 0.85;
      }
      // a particle that leaves the frame before it is called comes back in where the current flows inward
      function enter(i, t) {
        for (let k = 0; k < 10; k++) {
          const side = Math.floor(r() * 4), u = r();
          const x = side === 0 ? -20 : side === 1 ? W + 20 : u * W, y = side === 2 ? -20 : side === 3 ? H + 20 : u * H;
          const nx = side === 0 ? 1 : side === 1 ? -1 : 0, ny = side === 2 ? 1 : side === 3 ? -1 : 0;
          curlAt(x, y, t);
          if ((cv[0] * K + 0.4) * nx + cv[1] * K * ny > 0.3 || k === 9) { px[i] = x; py[i] = y; return; }
        }
      }
      // targets sorted by x, paired with particles sorted by x, so the paths don't scissor
      const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => tg[a * 2] - tg[b * 2]);
      const T0 = -0.9, STAG = 0.7, RISE = 2.6;
      let paired = false;
      const CHUNK = 30;
      const buf = new Float32Array(CHUNK * N * 2);
      let from = 0, s = 0;
      go = (upto) => { for (; s <= upto; s++) {
        const t = s / 60 - WARM;
        if (!paired && t >= T0) { paired = true; Array.from({ length: N }, (_, i) => i).sort((a, b) => px[a] - px[b]).forEach((pi, k) => { tA[pi] = order[k]; rr[pi] = k / N; }); }
        for (let i = 0; i < N; i++) {
          if (s > 0) {
            const x = px[i], y = py[i], v = sp[i];
            curlAt(x, y, t);
            let vx = (cv[0] * K + 0.4) * v, vy = cv[1] * K * v;            // the current leans left to right
            const m = Math.hypot(vx, vy), mx = 6 * v;
            if (m > mx) { vx *= mx / m; vy *= mx / m; }
            let w = 0, gx = 0, gy = 0;
            if (paired) {
              const rise = ease(clamp((t - (T0 + STAG * rr[i])) / RISE)), tx = tg[tA[i] * 2], ty = tg[tA[i] * 2 + 1];
              w = hold[i] * rise;
              const kp = 0.06 + 0.15 * Math.pow(rise, 4), cap = 10;      // a firmer hold once landed: letters breathe by 1-2px
              gx = (tx - x) * kp; gy = (ty - y) * kp;
              const gm = Math.hypot(gx, gy);
              if (gm > cap) { gx *= cap / gm; gy *= cap / gm; }
              // curved approach: the part of the current across the path bends it, fading as the particle lands
              if (gm > 0) {
                const gl = Math.hypot(gx, gy), ux = gx / gl, uy = gy / gl, cm = Math.hypot(cv[0], cv[1]) || 1, d0 = (cv[0] * ux + cv[1] * uy) / cm;
                const bk = gl * 0.9 * Math.min(1, Math.hypot(tx - x, ty - y) / 260);
                gx += (cv[0] / cm - d0 * ux) * bk; gy += (cv[1] / cm - d0 * uy) * bk;
              }
            }
            // step = mix(curl x speed, (target - p) x pull, w)
            px[i] = x + vx * (1 - w) + gx * w;
            py[i] = y + vy * (1 - w) + gy * w;
            if (!paired && (px[i] < -300 || px[i] > W + 300 || py[i] < -300 || py[i] > H + 300)) enter(i, t);
          }
          const b = ((s - from) * N + i) * 2; buf[b] = px[i]; buf[b + 1] = py[i];
        }
        if (s - from === CHUNK - 1 || s === STEPS - 1 || s === upto) {
          const n = s - from + 1, out = buf.slice(0, n * N * 2);
          postMessage({ from, n, out }, [out.buffer]);
          from = s + 1;
        }
      } };
      go(STEPS - 1 + AHEAD);
    };`;
  // past the timeline, positions go into a ring buffer a few seconds deep; the worker stays ahead of playback
  const RING = 600, AHEAD = 240, ring = new Float32Array(RING * N * 2);
  let asked = STEPS - 1 + AHEAD;
  const worker = new Worker(URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' })));
  worker.onmessage = (e) => {
    const { from, n, out } = e.data;
    if (from < STEPS) pos.set(out, from * N * 2);
    else for (let k = 0; k < n; k++) ring.set(out.subarray(k * N * 2, (k + 1) * N * 2), ((from + k - STEPS) % RING) * N * 2);
    ready = from + n - 1;
  };
  worker.postMessage({ N, W, H, tg, STEPS, WARM, AHEAD });
  const want = (step) => { if (step + AHEAD > asked) { asked = step + 2 * AHEAD; worker.postMessage({ upto: asked }); } };

  // ---------- depth: alpha 0.22-0.55 in four bands, drawn as a few batched paths ----------
  const alpha = new Float32Array(N);
  for (let i = 0; i < N; i++) alpha[i] = 0.22 + rnd() * 0.33;
  const BANDS = 4, groups = [[], [], [], []];
  for (let i = 0; i < N; i++) groups[Math.min(3, Math.floor(((alpha[i] - 0.22) / 0.33) * 4))].push(i);
  const bands = groups.map((b) => Int32Array.from(b));

  // a particle's position, read from the integration (the timeline, then the ring) and interpolated; the 16
  // trail samples of a frame share their steps, so where each sample reads from is worked out once per frame
  const P = [0, 0];
  const KS = 16, fA = new Array(KS), fO = new Int32Array(KS), gA = new Array(KS), gO = new Int32Array(KS), fR = new Float32Array(KS);
  const place = (f, k, Ar, O) => { if (f < STEPS) { Ar[k] = pos; O[k] = f * N * 2; } else { Ar[k] = ring; O[k] = ((f - STEPS) % RING) * N * 2; } };
  function frameAt(t) {
    for (let k = 0; k < KS; k++) {
      const s = Math.max(0, Math.min(ready, (t - k / 60 + WARM) * 60)), f = Math.floor(s);
      fR[k] = f < ready ? s - f : 0;
      place(f, k, fA, fO); place(f < ready ? f + 1 : f, k, gA, gO);
    }
  }
  function at(i, k) {
    const j = i * 2, Ar = fA[k], a = fO[k] + j;
    let x = Ar[a], y = Ar[a + 1];
    const r = fR[k];
    if (r > 0) { const B = gA[k], b = gO[k] + j; x += (B[b] - x) * r; y += (B[b + 1] - y) * r; }
    P[0] = x; P[1] = y;
    return P;
  }

  // ---------- the pointer: it drags the particles near it and parts the letters ----------
  const IA = { x: -1e4, y: -1e4, lt: 0, rvx: 0, rvy: 0, vx: 0, vy: 0, inf: 0 };
  let live = false;                 // only live playback bends the frame; seek(t) alone is exact
  const SIG2 = 2 * 110 * 110, R3 = 300;
  function bend(k) {                // k: the sample's age in steps, so trails curve toward the motion
    const dx = P[0] - IA.x, dy = P[1] - IA.y;
    if (dx < -R3 || dx > R3 || dy < -R3 || dy > R3) return;
    const f = Math.exp(-(dx * dx + dy * dy) / SIG2) * IA.inf * (1 - k / 20), d = Math.sqrt(dx * dx + dy * dy) + 1;
    P[0] += f * (IA.vx * 0.07 + (dx / d) * 12);
    P[1] += f * (IA.vy * 0.07 + (dy / d) * 12);
  }
  const clampV = (v) => Math.max(-900, Math.min(900, v));
  if (!RENDER && !reduce) {
    addEventListener('pointermove', (e) => {
      const n = performance.now();
      if (IA.lt && n - IA.lt < 120) { const dt = Math.max(8, n - IA.lt) / 1000; IA.rvx = clampV((e.clientX - IA.x) / dt); IA.rvy = clampV((e.clientY - IA.y) / dt); }
      IA.x = e.clientX; IA.y = e.clientY; IA.lt = n;
    }, { passive: true });
    const leave = () => { IA.lt = 0; };
    document.documentElement.addEventListener('pointerleave', leave);
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
    addEventListener('blur', leave);
  }
  function feel(now, dt) {          // ease the pointer's influence in and out
    const active = IA.lt && now - IA.lt < 1500;
    IA.rvx *= Math.exp(-dt * 7); IA.rvy *= Math.exp(-dt * 7);
    const k = 1 - Math.exp(-dt * 3);
    IA.vx += (IA.rvx - IA.vx) * k; IA.vy += (IA.rvy - IA.vy) * k;
    IA.inf += ((active ? 1 : 0) - IA.inf) * (1 - Math.exp(-dt * 1.4));
  }

  const easeOut = (x) => 1 - Math.pow(1 - x, 3), clamp01 = (x) => Math.max(0, Math.min(1, x));
  const FADE = [[0, 4, 1], [4, 8, 0.62], [8, 12, 0.34], [12, 15, 0.14]];  // the trail's 16 positions in four fade steps
  const T_TAG = 3.2, T_INDEX = 3.6;

  // ---------- one function computes every visual from t ----------
  function seek(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    const bendOn = live && IA.inf > 0.01;
    if (ready >= 0) {
      frameAt(t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      for (let band = 0; band < BANDS; band++) {
        const a0 = 0.22 + (band + 0.5) * (0.33 / BANDS), ids = bands[band];
        for (const [from, to, f] of FADE) {
          ctx.strokeStyle = `rgba(${IVORY}, ${(a0 * f * 0.75).toFixed(3)})`;  // trails a touch lighter than heads, so streams don't blow out
          ctx.beginPath();
          for (const i of ids) {
            at(i, from); if (bendOn) bend(from);
            let x = P[0], y = P[1];
            ctx.moveTo(x, y);
            for (let k = from + 1; k <= to; k++) {
              at(i, k); if (bendOn) bend(k);
              if (Math.abs(P[0] - x) > 40 || Math.abs(P[1] - y) > 40) break;  // a re-entry at the edge: no line across the frame
              ctx.lineTo(P[0], P[1]); x = P[0]; y = P[1];
            }
          }
          ctx.stroke();
        }
        // the heads: a fine point, so particles at rest in the letters still read as engraving
        const sz = band >= 2 ? 1.3 : 1.05, hs = sz / 2;
        ctx.fillStyle = `rgba(${IVORY}, ${a0.toFixed(3)})`;
        ctx.beginPath();
        for (const i of ids) { at(i, 0); if (bendOn) bend(0); ctx.rect(P[0] - hs, P[1] - hs, sz, sz); }
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the tagline rises 12px and fades in beneath the word (700 ms, ease-out cubic), 60% opacity
    const k = easeOut(clamp01((t - T_TAG) / 0.7));
    if (k > 0) {
      const size = narrow ? Math.max(11, Math.min(15, W / 30)) : 20;
      ctx.font = `400 ${size}px "IBM Plex Mono"`;
      ctx.letterSpacing = '0.12em';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = `rgba(${IVORY}, ${(0.6 * k).toFixed(3)})`;
      const ty = wordBottom + (narrow ? 26 : 36) + 12 * (1 - k);
      if (narrow) { ctx.fillText('A personal market terminal', W / 2, ty); ctx.fillText('the day as a story, your portfolio at the center', W / 2, ty + size * 1.7); }
      else ctx.fillText(TAGLINE, W / 2, ty);
      ctx.letterSpacing = '0px';
    }
    // the index below appears with the lockup
    const u = easeOut(clamp01((t - T_INDEX) / 0.8));
    below.style.opacity = String(u);
    below.style.transform = `translate(-50%, ${(1 - u) * 10}px)`;
    below.style.pointerEvents = u > 0.5 ? 'auto' : 'none';
  }

  // ---------- playback: requestAnimationFrame drives seek (not with ?render) ----------
  let playing = false, t0 = 0, clock = 0, lastNow = 0;
  function loop(now) {
    if (!playing) return;
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    lastNow = now;
    clock = (now - t0) / 1000;
    // the clock never outruns the simulation (a slow device, or a tab coming back): it waits for the worker
    if ((clock + WARM) * 60 > ready - 1) { clock = Math.max(0, (ready - 1) / 60 - WARM); t0 = now - clock * 1000; }
    want(Math.floor((clock + WARM) * 60));
    feel(now, dt);
    live = true; seek(clock); live = false;
    requestAnimationFrame(loop);
  }
  const quiet = () => { IA.lt = 0; IA.inf = 0; IA.vx = IA.vy = IA.rvx = IA.rvy = 0; };
  window.seek = (t) => { clock = t; seek(t); };
  window.__seek = (t) => { playing = false; quiet(); clock = t; seek(t); };
  window.__play = () => { if (!playing) { playing = true; lastNow = 0; t0 = performance.now() - clock * 1000; requestAnimationFrame(loop); } };
  window.__ready = () => ready >= STEPS - 1;
  const skip = () => { if (playing && clock < T_INDEX) t0 = performance.now() - T_INDEX * 1000; };  // a key or a tap jumps to the lockup
  addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey) skip(); });
  canvas.addEventListener('click', skip);
  seek(0);
  if (reduce && !RENDER) {  // reduced motion: the finished lockup, still
    const wait = () => (ready >= STEPS - 1 ? seek(4.8) : requestAnimationFrame(wait));
    requestAnimationFrame(wait);
  } else if (!RENDER) {
    const wait = (now) => { if (ready >= WARM * 60 + 10) { playing = true; t0 = now; lastNow = 0; requestAnimationFrame(loop); } else requestAnimationFrame(wait); };
    requestAnimationFrame(wait);
  }
})();
