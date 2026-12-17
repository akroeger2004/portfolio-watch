/* Home (index.html): a living engraving. Fine particles ride an invisible curl-noise current, gather into
   MARKET MANAGER, hold it, let go, and gather again as a smaller lockup with the tagline.
   Timeline (seconds; the brief's 10 s cut stretched 1.6x for a slower, softer pace): 0-1.9 field only, drifting
   left to right; 1.9-6.4 the word assembles left to right; 6.4-9.6 hold, letters breathing; 9.6-12.2 dissolve,
   the current carrying particles up and out to the right; 12.2-14.4 re-form at 70% size, 40px above the first
   word; at 13.8 the tagline rises 12px and fades in; 14.4-16 hold the lockup. After that the same simulation carries on: the letters breathe and the field flows.
   Rules: two tones (ink #0B0F17, ivory #EDE6D6), depth from alpha 0.12-0.55 with 'lighter' compositing; every
   visual is computed from t by window.seek(t). The particles are integrated once, at a fixed 1/60 s step from a
   warm-up at t = -2 s, in a worker into a Float32Array; seek reads and interpolates it. Past the timeline the
   worker keeps integrating a few seconds ahead of playback into a ring buffer. Randomness comes only from a seeded PRNG. With ?render the requestAnimationFrame loop
   does not start, so frames can be rendered one by one.
   Interaction (live playback only): the pointer or a finger drags the current near it and parts the particles,
   and sustained motion steers the background drift. It bends positions at draw time and never feeds the
   simulation, so seek(t) stays exact. */
(async () => {
  'use strict';
  const { el, fmt, isNum } = PW;
  const RENDER = new URLSearchParams(location.search).has('render');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.getElementById('home');
  const WORD = 'MARKET MANAGER';
  const TAGLINE = 'A personal market terminal — the day as a story, a desk to dig in';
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
      item('02', 'Desk', 'A terminal for digging in', '24 panels · NVDA EARN · AAPL VS MSFT', 'desk.html'),
      item('03', 'Explore', 'Every chart and table', 'Market · Map · Screener · Calendar · Portfolio', null, () => { explore.hidden = !explore.hidden; })),
    explore,
    el('footer', { class: 'h-foot' }, asof ? `Data as of the ${fmt.date(asof)} ${st && st.intraday ? 'midday refresh' : 'close'} · ` : '', 'Built by ',
      el('a', { href: A.linkedin || A.github, target: '_blank', rel: 'noopener noreferrer', text: A.name }), ' · ', el('a', { href: A.github, target: '_blank', rel: 'noopener noreferrer', text: 'GitHub' }),
      ' · ', el('a', { href: 'about.html', text: 'How it works' })));
  root.append(canvas,
    el('header', { class: 'h-top' }, el('a', { class: 'h-brand', href: 'index.html', text: 'MARKET MANAGER' }),
      el('nav', { 'aria-label': 'Main' }, el('a', { href: 'brief.html', text: 'Brief' }), el('a', { href: 'desk.html', text: 'Desk' }),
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
  const cx = W / 2, cy = narrow ? H * 0.42 : H * 0.44;  // the first word sits a little above the middle, leaving room for the index
  // a quarter of the particles never join the word: they keep the current alive behind it
  const bg = new Uint8Array(N);
  let M = 0;
  for (let i = 0; i < N; i++) { bg[i] = rnd() < 0.25 ? 1 : 0; M += 1 - bg[i]; }
  const t1 = new Float32Array(M * 2), t2 = new Float32Array(M * 2);
  const lockY = cy - 40, S2 = 0.7;
  for (let j = 0; j < M; j++) {
    const k = Math.floor(rnd() * (mask.length / 2)) * 2;
    const lx = mask[k] - off.width / 2, ly = mask[k + 1] - off.height / 2;
    t1[j * 2] = cx + lx + (rnd() - 0.5) * 4; t1[j * 2 + 1] = cy + ly + (rnd() - 0.5) * 4;  // ±2px jitter: feathered edges
    t2[j * 2] = cx + lx * S2 + (rnd() - 0.5) * 4; t2[j * 2 + 1] = lockY + ly * S2 + (rnd() - 0.5) * 4;
  }
  const lockBottom = lockY + (off.height / 2) * S2;

  // ---------- the simulation, integrated once in a worker ----------
  const WARM = 2, T_END = 16.5, STEPS = Math.round((WARM + T_END) * 60) + 1;
  const pos = new Int16Array(STEPS * N * 2);  // quarter-pixel fixed point
  let ready = -1;  // last step received
  const workerSrc = `
    const mulberry = ${mulberry.toString()};
    let go = null;
    onmessage = (e) => { if (e.data.upto) { if (go) go(e.data.upto); return; }
      const { N, M, W, H, bg, t1, t2, STEPS, WARM, AHEAD } = e.data;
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
      // the potential: scale 0.0016/px, time axis 0.06/s, a second octave at 2.1x frequency and 0.35 weight; its
      // curl, by finite differences with eps = 1px, is divergence-free, so the flow never clumps. The curl is
      // scaled (not normalised, which would break that) so its median magnitude is 1.
      const SC = 0.0016, TS = 0.04;
      const psi = (x, y, t) => simplex(x * SC, y * SC, t * TS) + 0.35 * simplex(x * SC * 2.1 + 31.7, y * SC * 2.1 - 17.3, t * TS * 2.1);
      const cv = [0, 0];
      const curlAt = (x, y, t) => { cv[0] = (psi(x, y + 1, t) - psi(x, y - 1, t)) * 0.5; cv[1] = -(psi(x + 1, y, t) - psi(x - 1, y, t)) * 0.5; };
      const mags = [];
      for (let gx = 0; gx < 48; gx++) for (let gy = 0; gy < 27; gy++) { curlAt((gx + 0.5) * W / 48, (gy + 0.5) * H / 27, 0); mags.push(Math.hypot(cv[0], cv[1])); }
      mags.sort((a, b) => a - b);
      const K = 1 / (mags[mags.length >> 1] || 1);
      const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
      const px = new Float32Array(N), py = new Float32Array(N), sp = new Float32Array(N), hold = new Float32Array(N), ang = new Float32Array(N), gust = new Float32Array(N);
      const r1 = new Float32Array(N), r2 = new Float32Array(N), tA = new Int32Array(N), tB = new Int32Array(N);
      // speed 1.8-2.6px per step; 15% curl kept during the hold, and a few strays (35% hold) wander the edges
      for (let i = 0; i < N; i++) { px[i] = r() * W; py[i] = r() * H; sp[i] = 1.15 + r() * 0.5; hold[i] = r() < 0.05 ? 0.35 : 0.85; ang[i] = r() * 6.2832; gust[i] = 0.8 + r() * 0.5; }
      // a particle that leaves the frame comes back in at a seeded point on the border where the current flows
      // inward (wrapping to the opposite edge can trap particles where both edges flow outward, and they knot)
      function enter(i, t, lx, ly) {
        for (let k = 0; k < 10; k++) {
          const side = Math.floor(r() * 4), u = r();
          const x = side === 0 ? -20 : side === 1 ? W + 20 : u * W, y = side === 2 ? -20 : side === 3 ? H + 20 : u * H;
          const nx = side === 0 ? 1 : side === 1 ? -1 : 0, ny = side === 2 ? 1 : side === 3 ? -1 : 0;
          curlAt(x, y, t);
          if ((cv[0] * K + lx) * nx + (cv[1] * K + ly) * ny > 0.3 || k === 9) { px[i] = x; py[i] = y; return; }
        }
      }
      const word = [];
      for (let i = 0; i < N; i++) if (!bg[i]) word.push(i);
      // targets sorted by x, paired with particles sorted by x, so the paths don't scissor
      const order = (arr) => Array.from({ length: M }, (_, i) => i).sort((a, b) => arr[a * 2] - arr[b * 2]);
      const o1 = order(t1), o2 = order(t2);
      let paired1 = false, paired2 = false;
      const CHUNK = 30;
      const buf = new Float32Array(CHUNK * N * 2);
      let from = 0, s = 0;
      // integrate up to step 'upto', posting chunks; past the timeline the same current simply carries on
      go = (upto) => { for (; s <= upto; s++) {
        const t = s / 60 - WARM;
        if (!paired1 && t >= 1.9) { paired1 = true; word.slice().sort((a, b) => px[a] - px[b]).forEach((pi, k) => { tA[pi] = o1[k]; r1[pi] = k / M; }); }
        if (!paired2 && t >= 12.2) { paired2 = true; word.slice().sort((a, b) => px[a] - px[b]).forEach((pi, k) => { tB[pi] = o2[k]; r2[pi] = k / M; }); }
        // the current leans left to right, and up and to the right while the word dissolves
        const dis = t >= 9.6 && t < 12.6, lx = dis ? 0.75 : 0.4, ly = dis ? -0.65 : 0;
        for (let i = 0; i < N; i++) {
          if (s > 0) {
            const x = px[i], y = py[i], v = sp[i];
            curlAt(x, y, t);
            let vx = (cv[0] * K + lx) * v, vy = (cv[1] * K + ly) * v;
            let w = 0, tx = 0, ty = 0, kp = 0.05, cap = 6.5;
            if (!bg[i]) {
              if (paired1 && t < 12.2) {
                const rise = ease(clamp((t - (1.9 + 1.1 * r1[i])) / 3.8));
                const fall = ease(clamp((t - (9.6 + 0.7 * r1[i])) / 1.85));
                w = hold[i] * rise * (1 - fall); tx = t1[tA[i] * 2]; ty = t1[tA[i] * 2 + 1];
                kp = 0.05 + 0.15 * Math.pow(rise * (1 - fall), 4);       // settled letters breathe by 1-2px
                if (fall > 0 && fall < 1) { const sc = 3.4 * fall * (1 - fall) * v, gk = 1 + (gust[i] - 1) * 4 * fall * (1 - fall); vx = vx * gk + Math.cos(ang[i]) * sc; vy = vy * gk + Math.sin(ang[i]) * sc; }  // let go as a fan at mixed speeds, not a clump
              } else if (paired2) {
                const rise = ease(clamp((t - (12.2 + 0.55 * (1 - r2[i]))) / 1.45));  // the far right, carried furthest, starts first
                w = hold[i] * rise; tx = t2[tB[i] * 2]; ty = t2[tB[i] * 2 + 1];
                kp = 0.06 + 0.15 * Math.pow(rise, 4); cap = 11;
              }
            }
            const m = Math.hypot(vx, vy), mx = 6 * v;                   // a loose guard only: a tight cap would make the flow pile up
            if (m > mx) { vx *= mx / m; vy *= mx / m; }
            // step = mix(curl x speed, (target - p) x pull, w), the pull capped so approaches stay curved
            let gx = (tx - x) * kp, gy = (ty - y) * kp;
            const gm = Math.hypot(gx, gy);
            if (gm > cap) { gx *= cap / gm; gy *= cap / gm; }
            // curved approach: far from its place a particle is also carried along the current, straightening as it lands
            if (w > 0 && gm > 0) {  // only the part of the current across the path, so it bends without holding the particle back
              const ux = gx / Math.hypot(gx, gy), uy = gy / Math.hypot(gx, gy), cm = Math.hypot(cv[0], cv[1]) || 1, d0 = (cv[0] * ux + cv[1] * uy) / cm;
              const bk = Math.hypot(gx, gy) * 0.9 * Math.min(1, Math.hypot(tx - x, ty - y) / 260);
              gx += (cv[0] / cm - d0 * ux) * bk; gy += (cv[1] / cm - d0 * uy) * bk;
            }
            px[i] = x + vx * (1 - w) + gx * w;
            py[i] = y + vy * (1 - w) + gy * w;
            if (w < 0.02 && (px[i] < -30 || px[i] > W + 30 || py[i] < -30 || py[i] > H + 30)) enter(i, t, lx, ly);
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
    if (from < STEPS) { const o0 = from * N * 2; for (let j = 0; j < out.length; j++) { const q = Math.round(out[j] * 4); pos[o0 + j] = q > 32767 ? 32767 : q < -32767 ? -32767 : q; } }
    else for (let k = 0; k < n; k++) ring.set(out.subarray(k * N * 2, (k + 1) * N * 2), ((from + k - STEPS) % RING) * N * 2);
    ready = from + n - 1;
  };
  worker.postMessage({ N, M, W, H, bg, t1, t2, STEPS, WARM, AHEAD });
  const want = (step) => { if (step + AHEAD > asked) { asked = step + 2 * AHEAD; worker.postMessage({ upto: asked }); } };

  // ---------- per-particle constants for drawing and the end card ----------
  const alpha = new Float32Array(N);
  for (let i = 0; i < N; i++) alpha[i] = bg[i] ? 0.12 + rnd() * 0.16 : 0.22 + rnd() * 0.33;  // the field recedes; the word carries the light
  const BANDS = 4, groups = [[], [], [], []];
  for (let i = 0; i < N; i++) groups[Math.min(3, Math.floor(((alpha[i] - 0.12) / 0.43) * 4))].push(i);
  const bands = groups.map((b) => Int32Array.from(b));

  // a particle's position at time t, read from the integration (the timeline, then the ring) and interpolated
  const WW = W + 60, HH = H + 60;
  const wrap = (v, span) => ((((v + 30) % span) + span) % span) - 30;
  const P = [0, 0];
  // the 16 trail samples of a frame share their steps, so where each sample reads from is worked out once per frame
  const KS = 16, fA = new Array(KS), fO = new Int32Array(KS), fS = new Float32Array(KS), gA = new Array(KS), gO = new Int32Array(KS), gS = new Float32Array(KS), fR = new Float32Array(KS);
  const place = (f, k, A, O, S) => { if (f < STEPS) { A[k] = pos; O[k] = f * N * 2; S[k] = 0.25; } else { A[k] = ring; O[k] = ((f - STEPS) % RING) * N * 2; S[k] = 1; } };
  function frameAt(t) {
    for (let k = 0; k < KS; k++) {
      const s = Math.max(0, Math.min(ready, (t - k / 60 + WARM) * 60)), f = Math.floor(s);
      fR[k] = f < ready ? s - f : 0;
      place(f, k, fA, fO, fS); place(f < ready ? f + 1 : f, k, gA, gO, gS);
    }
  }
  function at(i, k) {
    const j = i * 2, A = fA[k], a = fO[k] + j, sa = fS[k];
    let x = A[a] * sa, y = A[a + 1] * sa;
    const r = fR[k];
    if (r > 0) { const B = gA[k], b = gO[k] + j, sb = gS[k]; x += (B[b] * sb - x) * r; y += (B[b + 1] * sb - y) * r; }
    P[0] = x; P[1] = y;
    return P;
  }

  // ---------- the pointer: it drags the current near it and steers the field ----------
  const IA = { x: -1e4, y: -1e4, lt: 0, rvx: 0, rvy: 0, vx: 0, vy: 0, inf: 0, wx: 0, wy: 0, wvx: 0, wvy: 0 };
  let live = false;                 // only live playback bends the frame; seek(t) alone is exact
  const SIG2 = 2 * 120 * 120, R3 = 330;
  function bend(i, k) {             // k: the sample's age in steps, so trails curve toward the motion
    if (bg[i] && (IA.wx || IA.wy)) { P[0] = wrap(P[0] + IA.wx - IA.wvx * k / 60, WW); P[1] = wrap(P[1] + IA.wy - IA.wvy * k / 60, HH); }
    if (IA.inf < 0.01) return;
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
  function feel(now, dt) {          // ease the pointer's influence in and out, and let the steering settle
    const active = IA.lt && now - IA.lt < 1500;
    IA.rvx *= Math.exp(-dt * 7); IA.rvy *= Math.exp(-dt * 7);
    const k = 1 - Math.exp(-dt * 3);
    IA.vx += (IA.rvx - IA.vx) * k; IA.vy += (IA.rvy - IA.vy) * k;
    IA.inf += ((active ? 1 : 0) - IA.inf) * (1 - Math.exp(-dt * 1.4));
    const kw = 1 - Math.exp(-dt * 0.7);
    IA.wvx += (Math.max(-40, Math.min(40, IA.vx * 0.06)) - IA.wvx) * kw; IA.wvy += (Math.max(-40, Math.min(40, IA.vy * 0.06)) - IA.wvy) * kw;
    IA.wx += IA.wvx * dt; IA.wy += IA.wvy * dt;
  }

  const easeOut = (x) => 1 - Math.pow(1 - x, 3), clamp01 = (x) => Math.max(0, Math.min(1, x));
  const FADE = [[0, 4, 1], [4, 8, 0.62], [8, 12, 0.34], [12, 15, 0.14]];  // the trail's 16 positions in four fade steps

  // ---------- one function computes every visual from t ----------
  function seek(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    const bendOn = live && (IA.inf > 0.01 || IA.wx || IA.wy);
    if (ready >= 0) {
      frameAt(t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      for (let band = 0; band < BANDS; band++) {
        const a0 = 0.12 + (band + 0.5) * (0.43 / BANDS), ids = bands[band];
        for (const [from, to, f] of FADE) {
          ctx.strokeStyle = `rgba(${IVORY}, ${(a0 * f).toFixed(3)})`;
          ctx.beginPath();
          for (const i of ids) {
            at(i, from); if (bendOn) bend(i, from);
            let x = P[0], y = P[1];
            ctx.moveTo(x, y);
            for (let k = from + 1; k <= to; k++) {
              at(i, k); if (bendOn) bend(i, k);
              if (Math.abs(P[0] - x) > 40 || Math.abs(P[1] - y) > 40) break;  // a wrap at the edge: no line across the frame
              ctx.lineTo(P[0], P[1]); x = P[0]; y = P[1];
            }
          }
          ctx.stroke();
        }
        // the heads: a fine point, so particles at rest in the letters still read as engraving
        const sz = band >= 2 ? 1.3 : 1.05, hs = sz / 2;
        ctx.fillStyle = `rgba(${IVORY}, ${a0.toFixed(3)})`;
        ctx.beginPath();
        for (const i of ids) { at(i, 0); if (bendOn) bend(i, 0); ctx.rect(P[0] - hs, P[1] - hs, sz, sz); }
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the tagline rises 12px and fades in beneath the lockup at 13.8 s (900 ms, ease-out cubic), 60% opacity
    const k = easeOut(clamp01((t - 13.8) / 0.9));
    if (k > 0) {
      const size = narrow ? Math.max(11, Math.min(15, W / 30)) : 20;
      ctx.font = `400 ${size}px "IBM Plex Mono"`;
      ctx.letterSpacing = '0.12em';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = `rgba(${IVORY}, ${(0.6 * k).toFixed(3)})`;
      const ty = lockBottom + (narrow ? 24 : 32) + 12 * (1 - k);
      if (narrow) { ctx.fillText('A personal market terminal', W / 2, ty); ctx.fillText('the day as a story, a desk to dig in', W / 2, ty + size * 1.7); }
      else ctx.fillText(TAGLINE, W / 2, ty);
      ctx.letterSpacing = '0px';
    }
    // the index below appears with the lockup
    const u = easeOut(clamp01((t - 14.4) / 1.0));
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
  const quiet = () => { IA.lt = 0; IA.inf = 0; IA.wx = IA.wy = IA.wvx = IA.wvy = IA.vx = IA.vy = IA.rvx = IA.rvy = 0; };
  window.seek = (t) => { clock = t; seek(t); };
  window.__seek = (t) => { playing = false; quiet(); clock = t; seek(t); };
  window.__play = () => { if (!playing) { playing = true; lastNow = 0; t0 = performance.now() - clock * 1000; requestAnimationFrame(loop); } };
  window.__ready = () => ready >= STEPS - 1;
  if (RENDER) window.__dbg = { pos, N, STEPS, bg };
  const skip = () => { if (playing && clock < 14.4) t0 = performance.now() - 14400; };  // a key or a tap jumps to the lockup
  addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey) skip(); });
  canvas.addEventListener('click', skip);
  seek(0);
  if (reduce && !RENDER) {  // reduced motion: the end card, still
    const wait = () => (ready >= STEPS - 1 ? seek(16) : requestAnimationFrame(wait));
    requestAnimationFrame(wait);
  } else if (!RENDER) {
    const wait = (now) => { if (ready >= WARM * 60 + 10) { playing = true; t0 = now; lastNow = 0; requestAnimationFrame(loop); } else requestAnimationFrame(wait); };
    requestAnimationFrame(wait);
  }
})();
