/* The portfolio hub. Everything you own as one packed picture of bubbles (area = value), seen through five lenses:
     Today         colored by today's move, with pre-market and after-hours prices when there are any
     Since bought  colored by your gain on what you paid
     Look through  each fund bursts into the companies inside it; the same company merges across funds
     Through time  the bubbles grow and shrink with your holdings from the day you started
     What if       try buys and sales: new holdings appear as dashed ghosts, color shows weight gained or lost
   A rail beside it shows the latest value (with extended hours) and whichever bubble you pick; under it, what moved you today.
   Also here: the tabs that organise the page, the Plan tab's scenario lab and the Income card. */
window.HUB = (() => {
  const { el, svg, fmt, isNum } = PW;
  const css = (n) => PW.css(n);
  const DRAFT = 'pw.hub.draft', SAVED = 'pw.hub.scenarios', TAB = 'pw.hub.tab';
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const etTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) : '');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, x) => localStorage.setItem(k, JSON.stringify(x)) };
  const emit = () => document.dispatchEvent(new CustomEvent('hubdraft'));
  const put = (node, ...kids) => node.replaceChildren(...kids.flat(9).filter((k) => k != null && k !== false && k !== ''));  // native replaceChildren prints null

  // ---------- circle packing: largest first, each new circle tangent to placed ones, as close to the middle as fits ----------
  function pack(items, aspect = 1.7) {
    const P = [], out = new Map(), sorted = items.slice().sort((a, b) => b.r - a.r);
    const pad = (sorted[0] ? sorted[0].r : 1) * 0.035;
    const cost = (x, y) => (x / aspect) ** 2 + y * y;
    const free = (x, y, r) => { for (const q of P) if ((q.x - x) ** 2 + (q.y - y) ** 2 < (q.r + r + pad) ** 2 - 1e-6) return false; return true; };
    for (const it of sorted) {
      const r = it.r;
      let best = null, bc = Infinity;
      const tryAt = (x, y) => { const c = cost(x, y); if (c < bc && free(x, y, r)) { bc = c; best = { x, y }; } };
      if (!P.length) best = { x: 0, y: 0 };
      else {
        for (let i = 0; i < P.length; i++) {
          const A = P[i], dA = A.r + r + pad;
          for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; tryAt(A.x + dA * Math.cos(a), A.y + dA * Math.sin(a)); }
          for (let j = i + 1; j < P.length; j++) {
            const B = P[j], dB = B.r + r + pad, dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
            if (!d || d > dA + dB || d < Math.abs(dA - dB)) continue;
            const a = (dA * dA - dB * dB + d * d) / (2 * d), h = Math.sqrt(Math.max(0, dA * dA - a * a)), mx = A.x + (a * dx) / d, my = A.y + (a * dy) / d;
            tryAt(mx + (h * dy) / d, my - (h * dx) / d); tryAt(mx - (h * dy) / d, my + (h * dx) / d);
          }
        }
        if (!best) best = { x: 0, y: P.reduce((m, q) => Math.max(m, q.y + q.r), 0) + r + pad };
      }
      P.push({ ...best, r }); out.set(it.key, best);
    }
    return out;
  }
  // place packed circles (in value units) into a W x H box
  function fit(items, pos, W, H, m = 18) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    items.forEach((it) => { const p = pos.get(it.key); x0 = Math.min(x0, p.x - it.R); x1 = Math.max(x1, p.x + it.R); y0 = Math.min(y0, p.y - it.R); y1 = Math.max(y1, p.y + it.R); });
    const k = Math.min((W - 2 * m) / (x1 - x0 || 1), (H - 2 * m) / (y1 - y0 || 1)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { k, X: (x) => W / 2 + (x - cx) * k, Y: (y) => H / 2 + (y - cy) * k };
  }

  // ---------- the proposed portfolio from a what-if draft ----------
  function proposed(p, draft, S) {
    const q = JSON.parse(JSON.stringify(p)), fromCash = draft.fund === 'cash';
    q.cash = +q.cash || 0;
    (draft.changes || []).forEach(({ s, amt }) => {
      const row = S.by[s]; if (!row || !isNum(row.price) || !amt) return;
      if (amt > 0) {
        const pos = q.positions.find((x) => x.s === s);
        if (pos) { pos.sh += amt / row.price; if (isNum(pos.cost)) pos.cost += amt; } else q.positions.push({ s, sh: amt / row.price, cost: amt });
        if (fromCash) q.cash -= amt; else if (isNum(q.deposits)) q.deposits += amt;
      } else {
        let left = -amt / row.price, got = 0;
        q.positions.filter((x) => x.s === s).forEach((pos) => { const take = Math.min(pos.sh, left); if (isNum(pos.cost) && pos.sh) pos.cost *= 1 - take / pos.sh; pos.sh -= take; left -= take; got += take * row.price; });
        q.positions = q.positions.filter((x) => x.sh > 1e-9);
        q.cash += got;
      }
    });
    return q;
  }
  // the numbers a what-if moves
  function metrics(v, lt) {
    const T = v.total || 1, inv = v.rows.filter((r) => isNum(r.value) && r.row);
    const wsum = (f) => inv.reduce((a, r) => { const x = f(r.row); return isNum(x) ? a + r.value * x : a; }, 0) / T;
    const yieldPct = wsum((row) => (row.type === 'etf' ? (isNum(row.yld) ? row.yld : row.divy) : row.divy));
    const fees = inv.reduce((a, r) => a + (r.row.type === 'etf' && isNum(r.row.er) ? (r.value * r.row.er) / 100 : 0), 0);
    const comp = lt ? lt.companies : [], tech = lt ? (lt.sectors.find((s) => s.name === 'Technology') || {}).pct : null;
    return {
      total: v.total, holdings: inv.length, cash: (v.cash / T) * 100, biggest: v.rows[0] ? v.rows[0].weight : null, biggestS: v.rows[0] ? v.rows[0].s : '',
      beta: wsum((row) => row.beta), yieldPct, income: (T * (yieldPct || 0)) / 100, fees,
      top: comp[0] ? comp[0].pct : null, topS: comp[0] ? comp[0].s : '', top10: comp.slice(0, 10).reduce((a, c) => a + c.pct, 0), companies: comp.length, tech,
    };
  }

  // ---------- the hub ----------
  function build(ctx) {
    const { S, v, lt, today } = ctx;
    const p = PF.load();
    const session = S.session || (S.intraday ? 'open' : 'closed');
    const hasTx = typeof PRO !== 'undefined' && PRO.txOf(p).length > 0;
    let lens = store.get('pw.hub.lens', 'today'), sel = null, perf = null;
    if (!['today', 'gain', 'look', 'time', 'what'].includes(lens)) lens = 'today';
    let draft = store.get(DRAFT, { changes: [], fund: 'new' });
    if (!draft || !Array.isArray(draft.changes)) draft = { changes: [], fund: 'new' };

    // latest value, counting pre-market or after-hours trades when there are any
    const ext = (() => {
      let tot = v.cash, any = false;
      v.rows.forEach((r) => { const row = r.row, x = row && isNum(row.xp) && row.xs ? row.xp : null; if (x != null) any = true; tot += isNum(r.value) ? r.sh * (x != null ? x : r.price) : 0; });
      return any && session !== 'open' ? { total: tot, chg: tot - v.total, pct: ((tot - v.total) / (v.total || 1)) * 100 } : null;
    })();

    // ---- frame ----
    const W0 = 900, H0 = 560;
    const art = svg('svg', { class: 'hub-svg', viewBox: `0 0 ${W0} ${H0}`, role: 'img', 'aria-label': 'Your holdings as bubbles sized by value' });
    const layer = svg('g'), over = el('div', { class: 'hub-over' });
    art.append(layer);
    art.addEventListener('click', (e) => { if (e.target === art) select(null); });
    const caption = el('div', { class: 'hub-cap' }), timeBar = el('div', { class: 'hub-time', hidden: true });
    const stage = el('div', { class: 'hub-stage' }, art, over, caption, timeBar);
    const lensBar = PW.seg([['today', 'Today'], ['gain', 'Since bought'], ['look', 'Look through'], ['time', 'Through time'], ['what', 'What if']], lens, (k) => { lens = k; store.set('pw.hub.lens', k); sel = null; draw(); });
    lensBar.classList.add('hub-lens');
    const valBox = el('div', { class: 'hub-val' }), statBox = el('div', { class: 'hub-stats' }), pane = el('div', { class: 'hub-pane' });
    const rail = el('aside', { class: 'hub-rail' }, valBox, statBox, pane);
    const movers = el('div', { class: 'hub-movers' });
    const label = p.sample ? 'SAMPLE PORTFOLIO · MADE-UP HOLDINGS, LIVE PRICES' : 'YOUR PORTFOLIO';
    const node = el('section', { class: 'hub' },
      el('div', { class: 'hub-top' }, el('div', { class: 'hub-eye', text: label }), lensBar),
      el('div', { class: 'hub-main' }, stage, rail), movers);

    // ---- the value block ----
    function drawValue() {
      const t = etTime(S.built);
      const chip = { open: ['LIVE', `as of ${t} ET`], pre: ['PRE-MARKET', `as of ${t} ET`], post: ['AFTER HOURS', `as of ${t} ET`], closed: ['MARKET CLOSED', `${fmt.date(S.asof)} close`] }[session] || ['', ''];
      const big = ext ? ext.total : v.total;
      const line = (k, a, b, note) => el('div', { class: 'hub-line' }, el('span', { text: k }), el('b', { class: PW.cls(a), text: `${fmt.signedMoney(a)} (${fmt.signedPct(b)})` }), note ? el('em', { text: note }) : null);
      put(valBox, 
        el('div', { class: 'hub-chip ' + session }, el('i'), chip[0], el('span', { text: ' · ' + chip[1] })),
        el('div', { class: 'hub-big', text: fmt.money(big) }),
        line(session === 'pre' ? 'Last session' : 'Today', v.day, v.dayPct, session === 'open' ? 'so far' : null),
        ext ? line(session === 'pre' ? 'Pre-market' : 'After hours', ext.chg, ext.pct, `closing value ${fmt.money(v.total, 0)}`) : null);
      PW.countUp(valBox.querySelector('.hub-big'));
    }
    function drawStats() {
      const m = metrics(v, lt);
      const st = (k, val, sub, c) => el('div', null, el('span', { text: k }), el('b', { class: c || '', text: val }), sub ? el('em', { text: sub }) : null);
      put(statBox, 
        isNum(v.gain) ? st('Gain on cost', fmt.signedMoney(v.gain, 0), fmt.signedPct(v.gainPct, 1), PW.cls(v.gain)) : st('Gain on cost', '–', 'add costs in Edit holdings'),
        isNum(v.deposits) ? st('Vs deposits', fmt.signedMoney(v.depGain, 0), `${fmt.money(v.deposits, 0)} put in`, PW.cls(v.depGain)) : st('Cash', fmt.money(v.cash, 0), fmt.pct(m.cash, 1)),
        perf ? st(perf.label, fmt.signedPct(perf.ret, 1), `S&P 500 ${fmt.signedPct(perf.spy, 1)}`, PW.cls(perf.ret)) : st('Return', '…', 'working it out'),
        st('Income a year', fmt.money(m.income, 0), `${fmt.pct(m.yieldPct, 2)} yield`),
        st('Holdings', String(m.holdings), lt ? `a slice of ${fmt.int(m.companies)} companies` : null),
        st('Beta', fmt.num(m.beta, 2), 'swing vs the S&P 500'));
    }

    // ---- bubbles: one keyed node per bubble, tweened between lenses ----
    const nodes = new Map();
    let W = W0, H = H0, anim = null;
    function nodeFor(key) {
      let n = nodes.get(key);
      if (n) return n;
      const g = svg('g', { class: 'hb' }), c = svg('circle', { r: 0 }), ring = svg('circle', { class: 'hb-ring', r: 0 });
      const t1 = svg('text', { class: 'hb-t', 'text-anchor': 'middle' }), t2 = svg('text', { class: 'hb-s', 'text-anchor': 'middle' }), t3 = svg('text', { class: 'hb-s2', 'text-anchor': 'middle' });
      g.append(c, ring, t1, t2, t3);
      g.addEventListener('pointermove', (e) => { if (n.it) PW.tip(e, ...n.it.tip()); });
      g.addEventListener('pointerleave', PW.untip);
      g.addEventListener('click', (e) => { e.stopPropagation(); if (n.it && n.it.pick) select(sel === key ? null : key); });
      layer.append(g);
      n = { key, g, c, ring, t1, t2, t3, cur: null, it: null };
      nodes.set(key, n);
      return n;
    }
    function paint(n, s) {  // s: {x, y, r}
      const { g, c, ring, t1, t2, t3, it } = n;
      g.setAttribute('transform', `translate(${s.x.toFixed(1)},${s.y.toFixed(1)})`);
      c.setAttribute('r', Math.max(0, s.r).toFixed(1));
      ring.setAttribute('r', Math.max(0, s.r * 0.84).toFixed(1));
      const fs = Math.max(9, Math.min(36, s.r / 2.5));
      const show1 = s.r > 13, show2 = s.r > 36, show3 = s.r > 50;
      t1.setAttribute('font-size', fs.toFixed(1)); t1.setAttribute('y', (show2 ? -fs * 0.18 : fs * 0.34).toFixed(1)); t1.textContent = show1 ? it.label : '';
      t2.setAttribute('y', (fs * 0.62 + 4).toFixed(1)); t2.setAttribute('font-size', Math.max(9, fs * 0.36).toFixed(1)); t2.textContent = show2 ? it.sub : '';
      t3.setAttribute('y', (fs * 0.62 + 6 + Math.max(9, fs * 0.36) * 1.15).toFixed(1)); t3.setAttribute('font-size', Math.max(9, fs * 0.34).toFixed(1)); t3.textContent = show3 ? it.sub2 || '' : '';
    }
    function render(items, opts = {}) {  // items: {key, R (value units), fill, label, sub, sub2, tip, dashed, ghost, from, pick}
      const rect = stage.getBoundingClientRect();
      W = Math.max(320, Math.round(rect.width) || W0); H = Math.max(300, Math.min(600, Math.round(W * (W < 640 ? 0.95 : 0.6))));
      art.setAttribute('viewBox', `0 0 ${W} ${H}`); art.style.height = H + 'px';
      const pos = opts.pos || pack(items.map((it) => ({ key: it.key, r: it.R })), W / H);
      const f = opts.frame || fit(items.map((it) => ({ key: it.key, R: opts.Rmax ? opts.Rmax(it) : it.R })), pos, W, H);
      const want = new Map();
      items.forEach((it) => { const q = pos.get(it.key); want.set(it.key, { x: f.X(q.x), y: f.Y(q.y), r: it.R * f.k }); });
      const old = new Map([...nodes].map(([k, n]) => [k, n.cur]));
      items.forEach((it) => {
        const n = nodeFor(it.key);
        n.it = it;
        n.g.classList.toggle('etf', !!it.dashed); n.g.classList.toggle('ghost', !!it.ghost); n.g.classList.toggle('pick', !!it.pick); n.g.classList.toggle('on', sel === it.key);
        n.c.style.fill = it.fill;
        if (!n.cur) { const fr = [it.from, 't:' + it.key, 'c:' + it.key, it.key.replace(/^[tc]:/, '')].map((k) => k && old.get(k)).find(Boolean); const w = want.get(it.key); n.cur = fr ? { x: fr.x, y: fr.y, r: Math.min(fr.r, w.r) * 0.6 } : { x: w.x, y: w.y, r: 0 }; }
        n.from = { ...n.cur }; n.to = want.get(it.key); n.dead = false;
      });
      nodes.forEach((n, k) => { if (!want.has(k)) { n.from = { ...n.cur }; const tgt = n.it && n.it.into && want.get(n.it.into); n.to = tgt ? { x: tgt.x, y: tgt.y, r: 0 } : { ...n.cur, r: 0 }; n.dead = true; } });
      layer.classList.toggle('dim', !!sel);
      const ms = opts.instant || reduced ? 0 : opts.ms || 750, t0 = performance.now();
      cancelAnimationFrame(anim);
      const step = (now) => {
        const t = ms ? Math.min(1, (now - t0) / ms) : 1, e = ease(t);
        nodes.forEach((n) => { n.cur = { x: n.from.x + (n.to.x - n.from.x) * e, y: n.from.y + (n.to.y - n.from.y) * e, r: n.from.r + (n.to.r - n.from.r) * e }; paint(n, n.cur); });
        if (t < 1) anim = requestAnimationFrame(step);
        else nodes.forEach((n, k) => { if (n.dead) { n.g.remove(); nodes.delete(k); } });
      };
      anim = requestAnimationFrame(step);
    }

    // ---- items for each lens ----
    const tipHead = (a, b) => el('div', { class: 't-head', text: b ? `${a} · ${b}` : a });
    const cashItem = (T, label2) => (v.cash > T * 0.004 ? [{ key: 'CASH', R: Math.sqrt(v.cash), fill: 'rgba(237,230,214,.07)', label: 'CASH', sub: fmt.money(v.cash, 0), sub2: label2 || fmt.pct((v.cash / T) * 100, 1),
      tip: () => [tipHead('Cash'), PW.tipRow('Value', fmt.money(v.cash)), PW.tipRow('Weight', fmt.pct((v.cash / T) * 100, 1))] }] : []);
    function holdingItems(colorBy) {
      const limit = colorBy === 'gain' ? 30 : 3;
      return v.rows.filter((r) => r.value > 0).map((r) => {
        const val = colorBy === 'gain' ? r.gainPct : r.chg, x = r.row && isNum(r.row.xp) && r.row.xs && session !== 'open' ? r.row : null;
        return {
          key: r.s, R: Math.sqrt(r.value), fill: PW.heat(val, limit), label: r.s, dashed: r.type === 'etf', pick: true,
          sub: `${fmt.money(r.value, 0)} · ${fmt.pct(r.weight, 1)}`,
          sub2: colorBy === 'gain' ? (isNum(r.gainPct) ? `${fmt.signedPct(r.gainPct, 1)} since bought` : 'no cost') : `${fmt.signedPct(r.chg)}${x ? ` · ${x.xs === 'pre' ? 'pre' : 'after'} ${fmt.signedPct(x.xc)}` : ''}`,
          tip: () => [tipHead(r.s, r.name), PW.tipRow('Value', fmt.money(r.value)), PW.tipRow('Weight', fmt.pct(r.weight, 1)), PW.tipRow('Today', `${fmt.signedPct(r.chg)} (${fmt.signedMoney(r.day)})`),
            x ? PW.tipRow(x.xs === 'pre' ? 'Pre-market' : 'After hours', `${fmt.price(x.xp)} (${fmt.signedPct(x.xc)})`) : null, isNum(r.gain) ? PW.tipRow('Gain', `${fmt.signedMoney(r.gain)} (${fmt.signedPct(r.gainPct, 1)})`) : null].filter(Boolean),
        };
      });
    }
    function lookItems() {
      if (!lt) return holdingItems('chg');
      const direct = new Set(v.rows.filter((r) => r.type !== 'etf').map((r) => r.s));
      const shown = lt.companies.filter((c, i) => i < 42 || direct.has(c.s));
      const shownSet = new Set(shown.map((c) => c.s)), restBy = {};
      v.rows.filter((r) => r.type === 'etf' && r.value > 0).forEach((r) => { restBy[r.s] = r.value; });
      shown.forEach((c) => Object.entries(c.via).forEach(([f, x]) => { if (f !== 'direct' && restBy[f] != null) restBy[f] -= x; }));
      const T = v.total || 1;
      const items = shown.map((c) => {
        const row = S.by[c.s], via = Object.entries(c.via).sort((a, b) => b[1] - a[1]), from = via[0][0] === 'direct' ? c.s : via[0][0];
        return { key: 'c:' + c.s, R: Math.sqrt(c.value), fill: PW.heat(row && row.chg, 3), label: c.s, pick: true, from, into: from,
          sub: `${fmt.money(c.value, 0)} · ${fmt.pct(c.pct, 1)}`, sub2: via.length > 1 ? `in ${via.length} places` : via[0][0] === 'direct' ? 'held directly' : `via ${via[0][0]}`,
          tip: () => [tipHead(c.s, c.name), PW.tipRow('Your money in it', `${fmt.money(c.value)} (${fmt.pct(c.pct, 1)})`), ...via.map(([f, x]) => PW.tipRow(f === 'direct' ? 'Held directly' : 'Through ' + f, fmt.money(x))), row ? PW.tipRow('Today', fmt.signedPct(row.chg)) : null].filter(Boolean),
          data: c };
      });
      Object.entries(restBy).forEach(([f, x]) => {
        if (x < T * 0.002) return;
        const d = lt.etfDetail && lt.etfDetail[f], n = d ? Math.max(0, d.count - shown.filter((c) => c.via[f]).length) : null, whole = !d;
        items.push({ key: 'rest:' + f, R: Math.sqrt(x), fill: 'rgba(237,230,214,.06)', label: whole ? f : `${f} · rest`, from: f, into: f, dashed: true,
          sub: fmt.money(x, 0), sub2: whole ? 'no holdings list' : n ? `${fmt.int(n)} more companies` : 'the rest of the fund',
          tip: () => [tipHead(whole ? f : `The rest of ${f}`), PW.tipRow('Value', fmt.money(x)), PW.el('div', { class: 't-row muted', text: whole ? 'No list of what this fund holds (often a bond or international fund).' : `Holdings too small to show one by one${n ? `: about ${fmt.int(n)} companies` : ''}.` })] });
      });
      return items.concat(cashItem(T));
    }

    // ---- through time: today's bubbles, sized by what each was worth on each day ----
    let timeData = null, timeIdx = null, playing = null;
    async function loadTime() {
      if (timeData) return timeData;
      const tx = hasTx ? PRO.txOf(p) : [];
      const D = await PW.dates();
      const syms = [...new Set(v.rows.map((r) => r.s).concat(tx.filter((t) => t.s && (t.type === 'buy' || t.type === 'sell')).map((t) => t.s)))];
      const HX = await PW.hists(syms);
      const since = /^\d{4}-\d{2}$/.test(p.since || '') ? p.since + '-01' : null;
      const startD = tx.length ? tx[0].d : since || D[Math.max(0, D.length - 253)];
      let i0 = D.findIndex((d) => d >= startD); if (i0 < 0) i0 = D.length - 1;
      const sh = {}, last = {}, frames = [];
      let k = 0;
      if (!tx.length) v.rows.forEach((r) => { sh[r.s] = r.sh; });
      for (let i = i0; i < D.length; i++) {
        while (k < tx.length && tx[k].d <= D[i]) { const t = tx[k++]; if (t.type === 'buy') sh[t.s] = (sh[t.s] || 0) + t.sh; else if (t.type === 'sell') sh[t.s] = (sh[t.s] || 0) - t.sh; }
        const vals = {};
        syms.forEach((s) => { const c = HX[s] && HX[s].c && HX[s].c[i]; if (isNum(c)) last[s] = c; vals[s] = sh[s] > 1e-9 && isNum(last[s]) ? sh[s] * last[s] : 0; });
        frames.push({ d: D[i], vals, total: Object.values(vals).reduce((a, b) => a + b, 0) });
      }
      const max = {}; syms.forEach((s) => { max[s] = Math.max(...frames.map((fr) => fr.vals[s])); });
      const live = syms.filter((s) => max[s] > 0);
      timeData = { frames, syms: live, max, H: HX, i0, est: !tx.length, start: frames[0] && frames[0].d };
      timeData.pos = pack(live.map((s) => ({ key: 't:' + s, r: Math.sqrt(max[s]) })), W / H);
      return timeData;
    }
    function timeItems(fi) {
      const td = timeData, fr = td.frames[fi], c0 = {};
      const base = (s) => { for (const f of td.frames) if (f.vals[s] > 0) return f; return null; };
      return td.syms.map((s) => {
        const val = fr.vals[s], b = base(s), H = td.H[s] && td.H[s].c;
        const px0 = b && H ? H[td.i0 + td.frames.indexOf(b)] : null, px = H ? H[td.i0 + fi] : null;
        const ch = isNum(px0) && isNum(px) && px0 ? (px / px0 - 1) * 100 : null;
        c0[s] = ch;
        return { key: 't:' + s, R: Math.sqrt(Math.max(val, 0)), fill: PW.heat(ch, 25), label: s, from: s, into: s, dashed: (S.by[s] || {}).type === 'etf',
          sub: val > 0 ? fmt.money(val, 0) : 'not held yet', sub2: isNum(ch) && val > 0 ? `${fmt.signedPct(ch, 1)} since ${fmt.date(b.d)}` : '',
          tip: () => [tipHead(s, fmt.dateLong(fr.d)), PW.tipRow('Value then', fmt.money(val)), isNum(ch) ? PW.tipRow('Price change since first held', fmt.signedPct(ch, 1)) : null].filter(Boolean) };
      });
    }
    function drawTime(fi, instant) {
      const td = timeData; timeIdx = fi;
      const items = timeItems(fi);
      render(items, { pos: td.pos, Rmax: (it) => Math.sqrt(td.max[it.key.slice(2)]), instant, ms: instant ? 0 : 500 });
      const fr = td.frames[fi];
      put(over, el('div', { class: 'hub-when' }, el('span', { text: fmt.date(fr.d, { month: 'long', day: 'numeric', year: 'numeric' }) }), el('b', { text: fmt.money(fr.total, 0) }),
        el('em', { text: td.est ? 'today’s shares at past prices (add transactions for your real history)' : 'invested value from your transactions' })));
      const sl = timeBar.querySelector('input'); if (sl && +sl.value !== fi) sl.value = String(fi);
    }

    // ---- what if ----
    let wiState = null;
    async function whatState() {
      const q = proposed(p, draft, S), v2 = PF.value(q, S);
      let lt2 = null; try { lt2 = await PF.lookThrough(v2, S); } catch (e) { /* keep going */ }
      return { q, v2, lt2, m0: metrics(v, lt), m1: metrics(v2, lt2) };
    }
    function whatItems(st) {
      const w0 = Object.fromEntries(v.rows.map((r) => [r.s, r.weight])), added = new Set(draft.changes.map((c) => c.s));
      const items = st.v2.rows.filter((r) => r.value > 0).map((r) => {
        const a = w0[r.s] || 0, b = r.weight, isNew = !(r.s in w0);
        return { key: r.s, R: Math.sqrt(r.value), fill: PW.heat(b - a, 4), label: r.s, ghost: isNew, dashed: r.type === 'etf', pick: true,
          sub: `${fmt.pct(a, 1)} → ${fmt.pct(b, 1)}`, sub2: isNew ? 'new' : added.has(r.s) ? 'changed' : '',
          tip: () => [tipHead(r.s, r.name), PW.tipRow('Weight now', fmt.pct(a, 1)), PW.tipRow('Weight after', fmt.pct(b, 1)), PW.tipRow('Value after', fmt.money(r.value))] };
      });
      const T2 = st.v2.total || 1;
      if (st.v2.cash > T2 * 0.004) items.push({ key: 'CASH', R: Math.sqrt(Math.max(0, st.v2.cash)), fill: 'rgba(237,230,214,.07)', label: 'CASH', sub: `${fmt.pct((v.cash / (v.total || 1)) * 100, 1)} → ${fmt.pct((st.v2.cash / T2) * 100, 1)}`,
        tip: () => [tipHead('Cash'), PW.tipRow('After', fmt.money(st.v2.cash))] });
      return items;
    }

    // ---- the rail's lower pane ----
    function drawPane() {
      if (lens === 'what') return drawSandbox();
      if (lens === 'time') { put(pane, el('div', { class: 'hub-h', text: 'THROUGH TIME' }), el('p', { class: 'hub-p', text: 'Drag the slider or press play. Each bubble is what that holding was worth that day; color is its price change since you first held it.' }),
        timeData && timeData.frames.length > 1 ? el('div', { class: 'hub-kv' }, kv('Started', fmt.dateLong(timeData.start)), kv('Then', fmt.money(timeData.frames[0].total, 0)), kv('Now', fmt.money(timeData.frames[timeData.frames.length - 1].total, 0))) : null); return; }
      const key = sel;
      if (!key) {
        const best = v.rows.slice().filter((r) => isNum(r.day)).sort((a, b) => b.day - a.day);
        put(pane, el('div', { class: 'hub-h', text: lens === 'look' ? 'WHAT YOU REALLY OWN' : 'PICK A BUBBLE' }),
          el('p', { class: 'hub-p', text: lens === 'look' ? `Your funds opened up: ${lt ? fmt.int(lt.companies.length) : 'many'} companies. The same company held through several funds is one bubble. Pick one to see where it comes from.` : 'Size is what each holding is worth; dashed rings are funds. Pick one for its details.' }),
          lens !== 'look' && best.length ? el('div', { class: 'hub-kv' }, kv('Helped most today', `${best[0].s} ${fmt.signedMoney(best[0].day, 0)}`), kv('Hurt most today', `${best[best.length - 1].s} ${fmt.signedMoney(best[best.length - 1].day, 0)}`), kv('Largest', `${v.rows[0].s} ${fmt.pct(v.rows[0].weight, 1)}`)) : null,
          lens === 'look' && lt ? el('div', { class: 'hub-kv' }, ...lt.companies.slice(0, 5).map((c) => kv(c.s, `${fmt.money(c.value, 0)} · ${fmt.pct(c.pct, 1)}`))) : null);
        return;
      }
      if (key.startsWith('c:')) {  // a company in the look-through
        const c = lt.companies.find((x) => x.s === key.slice(2)), row = S.by[c.s];
        put(pane, el('div', { class: 'hub-h' }, PW.tickerLink(c.s), ' ', el('span', { class: 'muted', text: c.name })),
          el('div', { class: 'hub-kv' }, kv('Your money in it', `${fmt.money(c.value)} · ${fmt.pct(c.pct, 1)}`), ...Object.entries(c.via).sort((a, b) => b[1] - a[1]).map(([f, x]) => kv(f === 'direct' ? 'Held directly' : 'Through ' + f, fmt.money(x))),
            row ? kv('Today', fmt.signedPct(row.chg)) : null),
          el('div', { class: 'row', style: { gap: '6px', marginTop: '10px' } }, PW.liveBtn(c.s, { row, name: c.name, label: 'LIVE CHART' }), addBtn(c.s)));
        return;
      }
      const r = v.rows.find((x) => x.s === key);
      if (!r) { put(pane); return; }
      const row = r.row || {}, x = isNum(row.xp) && row.xs ? row : null, spark = el('div', { class: 'hub-spark' });
      put(pane, el('div', { class: 'hub-h' }, PW.tickerLink(r.s), ' ', el('span', { class: 'muted', text: r.name })),
        el('div', { class: 'hub-kv' }, kv('Shares', fmt.num(r.sh, r.sh % 1 ? 3 : 0)), kv('Price', `$${fmt.price(r.price)} (${fmt.signedPct(r.chg)})`),
          x && session !== 'open' ? kv(x.xs === 'pre' ? 'Pre-market' : 'After hours', `$${fmt.price(x.xp)} (${fmt.signedPct(x.xc)})`) : null,
          kv('Value', `${fmt.money(r.value)} · ${fmt.pct(r.weight, 1)}`), kv('Today', fmt.signedMoney(r.day)), isNum(r.gain) ? kv('Gain', `${fmt.signedMoney(r.gain)} (${fmt.signedPct(r.gainPct, 1)})`) : null,
          r.type === 'etf' && isNum(row.er) ? kv('Fee', `${fmt.pct(row.er, 2)} · ${fmt.money((r.value * row.er) / 100)} a year`) : null),
        spark, el('div', { class: 'row', style: { gap: '6px', marginTop: '10px' } }, PW.liveBtn(r.s, { row, name: r.name, label: 'LIVE CHART' }), el('a', { class: 'btn small', href: 'stock.html?t=' + r.s, text: 'Details' }), addBtn(r.s)));
      PW.hist(r.s).then((h) => { if (h && h.c) put(spark, PW.spark(h.c.slice(-126), 260, 44), el('span', { class: 'muted small', text: '6 months' })); });
      if (r.type === 'etf') PW.hist(r.s).then((h) => { const hx = h && h.x; if (hx && hx.holdings && hx.holdings.length) pane.append(el('div', { class: 'hub-h sm', text: 'TOP HOLDINGS' }), el('div', { class: 'hub-kv' }, hx.holdings.slice(0, 6).map(([u, w]) => kv(u, fmt.pct(w, 1))))); });
    }
    const kv = (k, val) => el('div', null, el('span', { text: k }), el('b', { text: val }));
    const addBtn = (s) => el('button', { class: 'btn small', type: 'button', title: 'Try buying more in What if', onclick: () => { addChange(s); lens = 'what'; store.set('pw.hub.lens', 'what'); setLens(); } }, '+ What if');
    function setLens() { const b = [...lensBar.querySelectorAll('button')]; const keys = ['today', 'gain', 'look', 'time', 'what']; b.forEach((x, i) => { x.classList.toggle('on', keys[i] === lens); x.setAttribute('aria-pressed', keys[i] === lens); }); sel = null; draw(); }
    function addChange(s) {
      if (!S.by[s]) return;
      const step = Math.max(100, Math.round((v.total * 0.05) / 100) * 100);
      const c = draft.changes.find((x) => x.s === s);
      if (c) c.amt += step; else draft.changes.push({ s, amt: step });
      store.set(DRAFT, draft); emit();
    }

    function drawSandbox() {
      const input = el('input', { type: 'text', placeholder: 'Add a stock or ETF: ticker or name', 'aria-label': 'Add a stock or ETF', autocomplete: 'off', class: 'hub-in' });
      const sug = el('div', { class: 'hub-sug' });
      input.addEventListener('input', () => {
        const q = input.value.trim().toUpperCase();
        if (!q) { put(sug); return; }
        const hits = S.rows.filter((r) => r.mcap > 0 && (r.t.startsWith(q) || (q.length > 2 && (r.n || '').toUpperCase().includes(q)))).sort((a, b) => (b.t === q) - (a.t === q) || b.mcap - a.mcap).slice(0, 6);
        put(sug, ...hits.map((r) => el('button', { type: 'button', onclick: () => { addChange(r.t); input.value = ''; put(sug); } }, el('b', { text: r.t }), el('span', { text: r.n }), el('em', { text: r.type === 'etf' ? 'ETF' : r.sec || '' }))));
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = sug.querySelector('button'); if (b) b.click(); } });
      const rows = draft.changes.map((c, i) => {
        const amt = el('input', { type: 'number', step: '50', value: String(Math.round(c.amt)), 'aria-label': `Dollars for ${c.s}`, class: 'hub-amt' });
        amt.addEventListener('change', () => { c.amt = +amt.value || 0; store.set(DRAFT, draft); emit(); });
        const row = S.by[c.s];
        return el('div', { class: 'hub-chg' }, el('b', { text: c.s }), el('span', { class: 'muted small', text: c.amt >= 0 ? 'buy $' : 'sell $' }), amt,
          el('span', { class: 'muted small', text: row && row.price ? `${fmt.num(Math.abs(c.amt) / row.price, 3)} sh` : '' }),
          el('button', { class: 'btn small ghost', type: 'button', title: 'Remove', onclick: () => { draft.changes.splice(i, 1); store.set(DRAFT, draft); emit(); } }, '✕'));
      });
      const fund = PW.seg([['new', 'New money'], ['cash', 'Use my cash']], draft.fund, (k) => { draft.fund = k; store.set(DRAFT, draft); emit(); });
      const sum = el('div', { class: 'hub-sum' }, draft.changes.length ? el('div', { class: 'muted small', text: 'Working it out…' }) : null);
      put(pane, el('div', { class: 'hub-h', text: 'WHAT IF' }),
        el('p', { class: 'hub-p', text: 'Add stocks or ETFs, or type a negative amount to sell. Bubbles show the portfolio after; green gains weight, coral loses it, dashed ghosts are new.' }),
        el('div', { class: 'hub-add' }, input, sug), ...rows, draft.changes.length ? el('div', { class: 'row', style: { gap: '8px', margin: '8px 0' } }, fund) : null, sum);
      if (wiState && draft.changes.length) drawSummary(sum, wiState);
    }
    function drawSummary(box, st) {
      const { m0, m1 } = st, cell = (a, b, f, good) => { const d = isNum(a) && isNum(b) ? b - a : null; return el('b', { class: d == null || Math.abs(d) < 1e-9 ? '' : good == null ? '' : (d > 0) === good ? 'up' : 'down', text: `${f(a)} → ${f(b)}` }); };
      const r = (k, a, b, f, good) => el('div', null, el('span', { text: k }), cell(a, b, f, good));
      const pct1 = (x) => fmt.pct(x, 1);
      const conf = el('div', { class: 'hub-apply' });
      const apply = () => {
        put(conf, el('span', { class: 'small', text: `Add ${draft.changes.map((c) => `${c.amt >= 0 ? 'buy' : 'sell'} ${fmt.money(Math.abs(c.amt), 0)} ${c.s}`).join(', ')} to your holdings at today’s prices?` }),
          el('button', { class: 'btn small primary', type: 'button', onclick: () => {
            const q = proposed(PF.load(), draft, S);
            if (hasTx) {
              const tx = PRO.txOf(q).slice();
              draft.changes.forEach((c) => { const px = S.by[c.s].price; if (c.amt > 0 && draft.fund !== 'cash') tx.push({ d: today, type: 'deposit', amt: c.amt }); tx.push({ d: today, type: c.amt > 0 ? 'buy' : 'sell', s: c.s, sh: Math.abs(c.amt) / px, px }); });
              q.tx = tx;
            }
            PF.save(q); store.set(DRAFT, { changes: [], fund: draft.fund }); location.reload();
          } }, 'Yes, apply'), el('button', { class: 'btn small ghost', type: 'button', onclick: () => put(conf, applyBtn) }, 'Cancel'));
      };
      const applyBtn = el('button', { class: 'btn small', type: 'button', onclick: apply }, 'Apply to my holdings');
      const name = el('input', { type: 'text', placeholder: 'Name this scenario', 'aria-label': 'Scenario name', class: 'hub-in sm' });
      conf.append(applyBtn);
      put(box, 
        el('div', { class: 'hub-kv cmp' },
          r('Value', m0.total, m1.total, (x) => fmt.money(x, 0)), r('Largest holding', m0.biggest, m1.biggest, pct1, false),
          r(`Largest company (${m1.topS})`, m0.top, m1.top, pct1, false), r('Top 10 companies', m0.top10, m1.top10, pct1, false),
          r('Technology', m0.tech, m1.tech, pct1), r('Companies owned', m0.companies, m1.companies, (x) => fmt.int(x), true),
          r('Beta', m0.beta, m1.beta, (x) => fmt.num(x, 2)), r('Yield', m0.yieldPct, m1.yieldPct, (x) => fmt.pct(x, 2), true),
          r('Income a year', m0.income, m1.income, (x) => fmt.money(x, 0), true), r('Fund fees a year', m0.fees, m1.fees, (x) => fmt.money(x, 2), false), r('Cash', m0.cash, m1.cash, pct1)),
        st.v2.cash < -0.5 ? el('div', { class: 'notice warn small', text: `That uses ${fmt.money(-st.v2.cash, 0)} more cash than you have. Switch to “New money”.` }) : null,
        el('div', { class: 'row', style: { gap: '6px', marginTop: '10px' } }, name, el('button', { class: 'btn small', type: 'button', onclick: () => {
          const all = store.get(SAVED, []); all.unshift({ name: name.value.trim() || `Scenario ${all.length + 1}`, at: today, draft: JSON.parse(JSON.stringify(draft)) }); store.set(SAVED, all.slice(0, 12)); emit(); PW.toast('Saved. Compare it in the Plan tab.');
        } }, 'Save'), el('button', { class: 'btn small ghost', type: 'button', onclick: () => { draft.changes = []; store.set(DRAFT, draft); emit(); } }, 'Clear')),
        conf, el('a', { class: 'small', href: '#', onclick: (e) => { e.preventDefault(); setTab('plan'); document.getElementById('scenario-lab')?.scrollIntoView({ behavior: 'smooth' }); }, text: 'Backtest it in the Plan tab →' }));
    }

    // ---- what moved you today ----
    function drawMovers() {
      const all = v.rows.filter((r) => isNum(r.day) && r.value > 0).sort((a, b) => b.day - a.day);
      if (!all.length) { put(movers); return; }
      const keep = new Set(all.slice().sort((a, b) => Math.abs(b.day) - Math.abs(a.day)).slice(0, 12).map((r) => r.s)), rows = all.filter((r) => keep.has(r.s));
      const up = all.filter((r) => r.day > 0.005), dn = all.filter((r) => r.day < -0.005).reverse();
      const words = (list, verb) => (list.length ? `${list.slice(0, 2).map((r) => `${r.s} ${verb} ${fmt.money(Math.abs(r.day), 0)}`).join(' and ')}` : '');
      const head = [words(up, 'added'), words(dn, 'took away')].filter(Boolean).join('; ');
      const max = Math.max(...rows.map((r) => Math.abs(r.day)), 1), Wm = 1000, rowH = 22, Hm = rows.length * rowH + 8, mid = Wm / 2;
      const chart = svg('svg', { viewBox: `0 0 ${Wm} ${Hm}`, class: 'hub-mv', role: 'img', 'aria-label': 'What each holding added or took away today' },
        svg('line', { x1: mid, x2: mid, y1: 0, y2: Hm, stroke: css('--line-2') }));
      rows.forEach((r, i) => {
        const w = (Math.abs(r.day) / max) * (mid - 150), y = 4 + i * rowH, pos = r.day >= 0;
        const g = svg('g', { class: 'mv-r' },
          svg('rect', { x: pos ? mid : mid - w, y: y + 3, width: Math.max(1, w), height: rowH - 8, rx: 2, fill: pos ? css('--up-fill') : css('--down-fill') }),
          svg('text', { x: pos ? mid - 8 : mid + 8, y: y + rowH / 2 + 3, 'text-anchor': pos ? 'end' : 'start', class: 'mv-t', text: r.s }),
          svg('text', { x: pos ? mid + w + 8 : mid - w - 8, y: y + rowH / 2 + 3, 'text-anchor': pos ? 'start' : 'end', class: 'mv-v', text: `${fmt.signedMoney(r.day, 0)}  ${fmt.signedPct(r.chg, 1)}` }));
        g.addEventListener('click', () => { if (['today', 'gain', 'what'].includes(lens)) select(r.s); });
        chart.append(g);
      });
      put(movers, el('div', { class: 'hub-mv-h' }, el('span', { class: 'hub-h', text: session === 'pre' ? 'WHAT MOVED YOU LAST SESSION' : 'WHAT MOVED YOU TODAY' }), el('span', { class: 'hub-mv-s', text: head ? head + '.' : 'A quiet day for your holdings.' })), chart);
    }

    // ---- lens switching ----
    function select(key) { sel = key; nodes.forEach((n, k) => n.g.classList.toggle('on', k === key)); layer.classList.toggle('dim', !!key); drawPane(); }
    const CAPS = {
      today: 'Size: value · color: today’s change · dashed ring: a fund',
      gain: 'Size: value · color: gain on what you paid (±30% is the deepest color)',
      look: 'Your funds opened up into the companies they hold · the same company through several funds is one bubble',
      time: 'Size: what each holding was worth that day · color: price change since you first held it',
      what: 'The portfolio after your changes · green gains weight, coral loses it · dashed ghosts are new',
    };
    async function draw() {
      caption.textContent = CAPS[lens];
      timeBar.hidden = lens !== 'time';
      if (lens !== 'time') { put(over); clearInterval(playing); playing = null; }
      if (lens === 'today') render(holdingItems('chg').concat(cashItem(v.total)));
      else if (lens === 'gain') render(holdingItems('gain').concat(cashItem(v.total)));
      else if (lens === 'look') render(lookItems(), { ms: 900 });
      else if (lens === 'time') {
        put(timeBar, el('span', { class: 'muted small', text: 'Loading your history…' }));
        const td = await loadTime();
        if (lens !== 'time') return;
        const n = td.frames.length, sl = el('input', { type: 'range', min: '0', max: String(n - 1), value: String(n - 1), 'aria-label': 'Day' });
        const play = el('button', { class: 'btn small', type: 'button' }, '▶ Play');
        const stop = () => { clearInterval(playing); playing = null; play.textContent = '▶ Play'; };
        play.onclick = () => {
          if (playing) return stop();
          let i = timeIdx != null && timeIdx < n - 1 ? timeIdx : 0;
          play.textContent = '❚❚ Pause';
          const every = Math.max(30, Math.min(120, 9000 / n));
          playing = setInterval(() => { if (lens !== 'time') return stop(); drawTime(i, true); i += 1; if (i >= n) stop(); }, every);
        };
        sl.addEventListener('input', () => { stop(); drawTime(+sl.value, true); });
        put(timeBar, play, sl, el('span', { class: 'muted small', text: `${fmt.date(td.start)} → today` }));
        drawTime(n - 1, false);
      } else {
        render(whatItems(wiState || (wiState = await whatState())));
      }
      drawPane();
    }
    document.addEventListener('hubdraft', async () => { draft = store.get(DRAFT, draft); wiState = await whatState(); if (lens === 'what') { render(whatItems(wiState)); drawPane(); } });
    whatState().then((st) => { wiState = st; });

    drawValue(); drawStats(); drawMovers();
    requestAnimationFrame(() => draw());
    let rw = null;
    window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { if (lens === 'time' && timeData) { timeData.pos = pack(timeData.syms.map((s) => ({ key: 't:' + s, r: Math.sqrt(timeData.max[s]) })), W / H); drawTime(timeIdx ?? timeData.frames.length - 1, true); } else draw(); }, 200); });

    return {
      node,
      setPerf(h, labelText) { perf = { ret: h.ret, spy: h.spyRet, label: labelText }; drawStats(); },
      text: () => `Portfolio hub: value ${fmt.money(ext ? ext.total : v.total)} (${session}); today ${fmt.signedMoney(v.day)} (${fmt.signedPct(v.dayPct)})` + (ext ? `; ${session === 'pre' ? 'pre-market' : 'after hours'} ${fmt.signedMoney(ext.chg)}` : '') +
        (draft.changes.length ? `. What-if draft: ${draft.changes.map((c) => `${c.amt >= 0 ? 'buy' : 'sell'} ${fmt.money(Math.abs(c.amt), 0)} ${c.s}`).join(', ')}` : '') + '.',
    };
  }

  // ---------- tabs: one group of cards at a time; hidden cards keep their width so charts draw correctly ----------
  let tabMain = null;
  function setTab(k, quiet) {
    if (!tabMain) return;
    const changed = tabMain.dataset.tab !== k;
    tabMain.dataset.tab = k; localStorage.setItem(TAB, k);
    tabMain.querySelectorAll(':scope > [data-tab]').forEach((n) => n.classList.toggle('tab-off', n.dataset.tab !== k));
    tabMain.querySelectorAll('.hub-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    if (changed && !quiet) window.dispatchEvent(new Event('resize'));  // charts drawn while hidden redraw at their real size
  }
  function tabs(main, list) {
    tabMain = main;
    const topOff = () => { const t = document.querySelector('.topbar'); return t ? t.offsetHeight : 0; };
    const bar = el('nav', { class: 'hub-tabs', 'aria-label': 'Portfolio sections' }, list.map(([k, label]) => el('button', { type: 'button', 'data-k': k, onclick: () => {
      setTab(k);
      const y = bar.getBoundingClientRect().top + scrollY - topOff();  // if the bar is stuck, bring the new section's start into view
      if (scrollY > y + 2) window.scrollTo({ top: y, behavior: 'smooth' });
    } }, label)));
    const place = () => { bar.style.top = topOff() + 'px'; };
    requestAnimationFrame(place); window.addEventListener('resize', place);
    let k = localStorage.getItem(TAB); if (!list.some(([x]) => x === k)) k = list[0][0];
    new MutationObserver(() => setTab(main.dataset.tab || k, true)).observe(main, { childList: true });
    requestAnimationFrame(() => setTab(k, true));
    return bar;
  }

  // ---------- Plan: the scenario lab ----------
  function labCard(ctx) {
    const { S, v } = ctx;
    const card = el('section', { class: 'card section', id: 'scenario-lab' });
    const draw = async () => {
      const p = PF.load(), draft = store.get(DRAFT, { changes: [], fund: 'new' }), saved = store.get(SAVED, []);
      const head = el('div', { class: 'card-head' }, el('h2', { text: 'Scenario lab' }), el('span', { class: 'muted small', text: 'Backtest a what-if against what you hold now' }));
      const list = saved.length ? el('div', { class: 'chips', style: { margin: '6px 0 12px' } }, saved.map((sc, i) => el('span', { class: 'chip' },
        el('button', { class: 'btn small ghost', type: 'button', title: sc.draft.changes.map((c) => `${c.amt >= 0 ? '+' : ''}${fmt.money(c.amt, 0)} ${c.s}`).join(', '), onclick: () => { store.set(DRAFT, sc.draft); emit(); PW.toast(`Loaded “${sc.name}”.`); } }, sc.name),
        el('button', { class: 'btn small ghost', type: 'button', title: 'Delete', onclick: () => { saved.splice(i, 1); store.set(SAVED, saved); draw(); } }, '✕')))) : null;
      if (!draft.changes.length) { put(card, head, list, el('p', { class: 'muted', text: 'Pick “What if” above the holdings picture and add a stock or ETF. Its one-year backtest, side by side with your current mix, shows up here.' })); return; }
      put(card, head, list, el('div', { class: 'muted small', text: 'Working out the last year…' }));
      const v2 = PF.value(proposed(p, draft, S), S);
      const [a, b] = await Promise.all([PF.history(v, { days: 252 }), PF.history(v2, { days: 252 })]);
      const norm = (h) => h.values.map((x) => (x / h.values[0]) * 100), chart = el('div');
      const t = (k, x, y, f) => el('div', { class: 'tile' }, el('div', { class: 'label', text: k }), el('div', { class: 'value', style: { fontSize: '19px' }, text: `${f(x)} → ${f(y)}` }));
      put(card, head, list,
        el('p', { class: 'muted small', text: `${draft.changes.map((c) => `${c.amt >= 0 ? 'Buy' : 'Sell'} ${fmt.money(Math.abs(c.amt), 0)} ${c.s}`).join(', ')}. Both mixes held unchanged for the past year from the same $100; past results, not a forecast.` }),
        chart, el('div', { class: 'tiles', style: { marginTop: '12px' } }, t('1-year return', a.ret, b.ret, (x) => fmt.signedPct(x, 1)), t('Volatility', a.vol, b.vol, (x) => fmt.pct(x, 1)),
          t('Worst drop', a.mdd, b.mdd, (x) => fmt.pct(x, 1)), t('Beta', a.beta, b.beta, (x) => fmt.num(x, 2))),
        PW.table([
          { key: 's', label: 'Holding', fmt: (r) => el('b', { text: r.s }) },
          { key: 'w0', label: 'Now', num: true, fmt: (r) => fmt.pct(r.w0, 1) }, { key: 'w1', label: 'After', num: true, fmt: (r) => fmt.pct(r.w1, 1) },
          { key: 'dw', label: 'Change', num: true, fmt: (r) => el('span', { class: PW.cls(r.dw), text: `${r.dw > 0 ? '+' : ''}${fmt.num(r.dw, 1)} pts` }) },
          { key: 'v1', label: 'Value after', num: true, fmt: (r) => fmt.money(r.v1, 0) },
        ], [...new Set(v.rows.map((r) => r.s).concat(v2.rows.map((r) => r.s)))].map((s) => { const x = v.rows.find((r) => r.s === s), y = v2.rows.find((r) => r.s === s); return { s, w0: x ? x.weight : 0, w1: y ? y.weight : 0, dw: (y ? y.weight : 0) - (x ? x.weight : 0), v1: y ? y.value : 0 }; }), { sort: 'w1' }));
      PW.drawn(() => PW.lineChart(chart, { x: a.dates, height: 230, yFmt: (x) => fmt.num(x, 0), tipFmt: (x) => fmt.num(x, 1),
        series: [{ name: 'Now', values: norm(a), color: PW.css('--ink-3'), width: 1.5 }, { name: 'With the what-if', values: norm(b), color: PW.css('--series-1') }] }));
    };
    document.addEventListener('hubdraft', draw);
    draw();
    return card;
  }

  // ---------- Income: dividends over the next twelve months ----------
  function incomeCard(ctx) {
    const { v, cal, today } = ctx;
    const card = el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Income' }), el('span', { class: 'muted small', text: 'Dividends at today’s shares, from each holding’s last twelve months' })), PW.skel(4));
    (async () => {
      const H = await PW.hists(v.rows.map((r) => r.s));
      const from = PW.addDays(today, -365), months = Array.from({ length: 12 }, (_, i) => { const d = new Date(today + 'T12:00:00'); d.setDate(1); d.setMonth(d.getMonth() + i); return d.toISOString().slice(0, 7); });
      const byMonth = Object.fromEntries(months.map((m) => [m, 0])), rows = [], missing = [], specials = [];
      let unknown = 0;
      v.rows.forEach((r) => {
        const all = ((H[r.s] && H[r.s].d) || []).filter(([ex]) => ex > from && ex <= today), row = r.row || {};
        // a company's one-off special dividend (several times its usual payment) is not expected again
        const amts = all.map((e) => e[1] || 0).sort((a, b) => a - b), med = amts.length ? amts[Math.floor((amts.length - 1) / 2)] : 0;
        const ev = all.filter((e) => !(r.type !== 'etf' && all.length >= 3 && med > 0 && e[1] > med * 4));  // funds' uneven payouts are normal
        all.filter((e) => !ev.includes(e)).forEach((e) => specials.push(`${r.s} paid a special $${fmt.num(e[1], 2)} a share on ${fmt.date(e[0])}`));
        if (ev.length) {
          const per = ev.reduce((a, e) => a + (e[1] || 0), 0);
          ev.forEach(([ex, amt, pay]) => { const m = (pay || ex).slice(5, 7), key = months.find((x) => x.slice(5, 7) === m); if (key) byMonth[key] += r.sh * (amt || 0); });
          rows.push({ s: r.s, per, inc: r.sh * per, y: r.price ? (per / r.price) * 100 : null, yoc: r.cost ? ((r.sh * per) / r.cost) * 100 : null, n: ev.length, next: nextEx(r.s, row), src: 'history' });
        } else {
          const y = row.type === 'etf' ? (isNum(row.yld) ? row.yld : row.divy) : row.divy;
          const inc = isNum(row.divrate) && row.type !== 'etf' ? r.sh * row.divrate : isNum(y) ? (r.value * y) / 100 : 0;
          if (inc > 0) { unknown += inc; missing.push(r.s); rows.push({ s: r.s, per: r.sh ? inc / r.sh : null, inc, y: r.value ? (inc / r.value) * 100 : null, yoc: r.cost ? (inc / r.cost) * 100 : null, n: null, next: nextEx(r.s, row), src: 'yield' }); }
        }
      });
      function nextEx(s, row) { const c = ((cal && cal.dividends) || []).find((x) => x[0] === s && x[1] >= today); return c ? c[1] : row.exdiv && row.exdiv >= today ? row.exdiv : null; }
      const total = rows.reduce((a, r) => a + r.inc, 0);
      const Wc = 1200, Hc = 160, vals = months.map((m) => byMonth[m]), max = Math.max(...vals, 1), bw = Wc / 12;
      const bars = svg('svg', { viewBox: `0 0 ${Wc} ${Hc + 22}`, class: 'pov-hist', role: 'img', 'aria-label': 'Expected dividends by month' });
      vals.forEach((x, i) => {
        const h = (x / max) * (Hc - 18);
        const b = svg('rect', { x: i * bw + 6, y: Hc - h, width: bw - 12, height: Math.max(h, 0.5), rx: 3, fill: PW.css('--series-1'), opacity: x ? '.85' : '.2' });
        b.addEventListener('pointermove', (e) => PW.tip(e, el('div', { class: 't-head', text: fmt.date(months[i] + '-01', { month: 'long', year: 'numeric' }) }), PW.tipRow('Expected', fmt.money(x))));
        b.addEventListener('pointerleave', PW.untip);
        bars.append(b, svg('text', { x: i * bw + bw / 2, y: Hc + 16, 'text-anchor': 'middle', class: 'pov-ax', text: fmt.date(months[i] + '-01', { month: 'short' }) }));
        if (x) bars.append(svg('text', { x: i * bw + bw / 2, y: Hc - h - 5, 'text-anchor': 'middle', class: 'pov-ax', text: fmt.money(x, 0) }));
      });
      const t = (k, x, sub) => el('div', { class: 'tile' }, el('div', { class: 'label', text: k }), el('div', { class: 'value', style: { fontSize: '20px' }, text: x }), sub ? el('div', { class: 'foot', text: sub }) : null);
      put(card, card.firstChild,
        el('div', { class: 'tiles' }, t('Next 12 months', fmt.money(total, 0), `about ${fmt.money(total / 12, 0)} a month`), t('Yield on value', fmt.pct((total / (v.total || 1)) * 100, 2)),
          isNum(v.cost) ? t('Yield on cost', fmt.pct((total / v.cost) * 100, 2), 'on what you paid') : null, t('Paying holdings', `${rows.length} of ${v.rows.length}`)),
        el('div', { style: { margin: '14px 0 4px' } }, bars),
        unknown ? el('div', { class: 'note', text: `${fmt.money(unknown, 0)} a year from ${missing.join(', ')} is estimated from the yield; the months are not known, so it is not in the bars.` }) : null,
        specials.length ? el('div', { class: 'note', text: `${specials.join('; ')}. One-off payments like that are left out of the next twelve months.` }) : null,
        PW.table([
          { key: 's', label: 'Holding', fmt: (r) => PW.tickerLink(r.s) }, { key: 'inc', label: 'Your income a year', num: true, fmt: (r) => fmt.money(r.inc, 2) },
          { key: 'per', label: 'Per share', num: true, fmt: (r) => (isNum(r.per) ? '$' + fmt.num(r.per, 3) : '–') }, { key: 'y', label: 'Yield', num: true, fmt: (r) => fmt.pct(r.y, 2) },
          { key: 'yoc', label: 'On cost', num: true, fmt: (r) => fmt.pct(r.yoc, 2) }, { key: 'n', label: 'Payments', num: true, fmt: (r) => (r.n ? String(r.n) : 'estimate') },
          { key: 'next', label: 'Next ex-date', fmt: (r) => (r.next ? fmt.date(r.next) : '–') },
        ], rows, { sort: 'inc' }));
    })();
    return card;
  }

  return { build, tabs, setTab, labCard, incomeCard, proposed, metrics, pack };
})();
