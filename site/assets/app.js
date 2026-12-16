/* Portfolio Watch core: DOM helper, formatting, data loading, settings, page frame, tooltip,
   charts and the "Ask Claude" button. Every page loads this first. */
const PW = (() => {
  'use strict';

  // ---------- DOM ----------
  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'value') node.value = v;
        else if (k === 'checked' || k === 'selected' || k === 'disabled') node[k] = !!v;
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    append(node, kids);
    return node;
  }
  function append(node, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      node.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return node;
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null) continue;
      if (k === 'text') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const k of kids.flat(Infinity)) if (k) node.append(k);
    return node;
  }

  // ---------- formatting ----------
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const nf = {};
  function n(v, d = 2) {
    if (!isNum(v)) return '–';
    const key = d;
    nf[key] = nf[key] || new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return nf[key].format(v);
  }
  const fmt = {
    num: n,
    int: (v) => (isNum(v) ? Math.round(v).toLocaleString('en-US') : '–'),
    money: (v, d = 2) => (isNum(v) ? (v < 0 ? '-$' : '$') + n(Math.abs(v), d) : '–'),
    signedMoney: (v, d = 2) => (isNum(v) ? (v > 0 ? '+$' : v < 0 ? '-$' : '$') + n(Math.abs(v), d) : '–'),
    pct: (v, d = 2) => (isNum(v) ? n(v, d) + '%' : '–'),
    signedPct: (v, d = 2) => (isNum(v) ? (v > 0 ? '+' : '') + n(v, d) + '%' : '–'),
    big(v, money = false) {
      if (!isNum(v)) return '–';
      const a = Math.abs(v), s = v < 0 ? '-' : '', p = money ? '$' : '';
      if (a >= 1e12) return s + p + n(a / 1e12, 2) + 'T';
      if (a >= 1e9) return s + p + n(a / 1e9, 2) + 'B';
      if (a >= 1e6) return s + p + n(a / 1e6, 1) + 'M';
      if (a >= 1e3) return s + p + n(a / 1e3, 1) + 'K';
      return s + p + n(a, 0);
    },
    price: (v) => (isNum(v) ? (Math.abs(v) >= 1 ? n(v, 2) : n(v, 4)) : '–'),
    date(iso, opts) {
      if (!iso) return '–';
      const d = new Date(iso + 'T12:00:00');
      return d.toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric' });
    },
    dateLong: (iso) => fmt.date(iso, { month: 'short', day: 'numeric', year: 'numeric' }),
    weekday: (iso) => fmt.date(iso, { weekday: 'short' }),
  };
  const cls = (v) => (!isNum(v) ? 'flat' : v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  const signed = (v, f = fmt.signedPct, d) => el('span', { class: cls(v), text: f(v, d) });

  function todayISO() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function addDays(iso, k) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + k);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  }

  // ---------- data ----------
  const cache = new Map();
  function json(name) {
    if (!cache.has(name)) {
      cache.set(name, fetch('data/' + name, { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error(name + ': HTTP ' + r.status);
        if (r.headers.get('X-Served-From') === 'cache') offlineNotice();
        return r.json();
      }));
    }
    return cache.get(name);
  }
  let screenerP = null;
  function screener() {
    if (!screenerP) {
      screenerP = json('screener.json').then((d) => {
        const rows = d.rows.map((r) => {
          const o = {};
          d.cols.forEach((c, i) => { o[c] = r[i]; });
          return o;
        });
        const by = {};
        rows.forEach((o) => { by[o.t] = o; });
        return { asof: d.asof, built: d.built, cols: d.cols, rows, by };
      });
    }
    return screenerP;
  }
  function dates() { return json('hist/_dates.json'); }
  const histCache = new Map();
  function hist(sym) {
    if (!histCache.has(sym)) {
      histCache.set(sym, fetch('data/hist/' + encodeURIComponent(sym) + '.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null));
    }
    return histCache.get(sym);
  }
  async function hists(symbols) {
    const out = {};
    await Promise.all(symbols.map(async (s) => { out[s] = await hist(s); }));
    return out;
  }
  function optional(name) { return json(name).catch(() => null); }

  // ---------- settings ----------
  const SKEY = 'pw.settings';
  function settings() {
    try { return Object.assign({ theme: 'system', cvd: false }, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (e) { return { theme: 'system', cvd: false }; }
  }
  function saveSettings(s) { localStorage.setItem(SKEY, JSON.stringify(s)); applySettings(); }
  function applySettings() {
    const s = settings();
    const dark = s.theme === 'dark' || (s.theme === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.cvd = s.cvd ? '1' : '0';
  }
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  applySettings();
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applySettings(); redraw(); });

  // ---------- frame ----------
  const PAGES = [
    ['index.html', 'Portfolio'], ['today.html', 'Today'], ['screener.html', 'Screener'], ['map.html', 'Map'],
    ['market.html', 'Market'], ['calendar.html', 'Calendar'], ['insiders.html', 'Insiders'], ['compare.html', 'Compare'],
  ];
  function frame(active) {
    const quick = el('input', { class: 'quick', type: 'search', placeholder: 'Ticker…', 'aria-label': 'Go to a ticker', spellcheck: 'false' });
    quick.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && quick.value.trim()) location.href = 'stock.html?t=' + encodeURIComponent(quick.value.trim().toUpperCase());
    });
    const header = el('header', { class: 'topbar' }, el('div', { class: 'topbar-in' },
      el('a', { class: 'brand', href: 'index.html' }, el('span', { class: 'brand-mark', text: 'P' }), 'Portfolio Watch'),
      el('nav', { class: 'nav', 'aria-label': 'Pages' }, PAGES.map(([href, label]) =>
        el('a', { href, class: href === active ? 'on' : null, 'aria-current': href === active ? 'page' : null, text: label }))),
      el('div', { class: 'top-actions' }, quick,
        el('button', { class: 'btn claude-btn', type: 'button', title: 'Copy your portfolio and this page, then open Claude', onclick: askClaude }, 'Ask Claude'),
        el('button', { class: 'icon-btn', type: 'button', title: 'Settings', 'aria-label': 'Settings', onclick: openSettings }, '⚙'))));
    document.body.prepend(header);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    const foot = el('footer', { class: 'footer' });
    document.body.append(foot);
    optional('status.json').then((st) => {
      if (!st) return;
      watchForNewData(st.built);
      const built = new Date(st.built);
      const stale = (Date.now() - built.getTime()) / 36e5 > 30;
      foot.append(el('div', null,
        'Prices as of the ' + fmt.dateLong(st.asof) + ' close · updated ' + built.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
        stale ? el('span', { class: 'pill warn', style: { marginLeft: '8px' }, text: 'Data is more than a day old' }) : null,
        el('br'),
        'Data: Nasdaq, Yahoo Finance, CNN, FRED, BLS, the Federal Reserve, State Street. Charts on stock pages by TradingView. For information only, not investment advice.'));
    });
  }

  /* The data is rebuilt once each weekday after the close. A tab left open checks every 10 minutes,
     and whenever you come back to it, and offers to reload once a newer build is published. */
  function watchForNewData(loadedBuilt) {
    const check = async () => {
      if (document.querySelector('.update-bar')) return;
      try {
        const r = await fetch('data/status.json', { cache: 'no-store' });
        if (!r.ok) return;
        const s = await r.json();
        if (s.built && s.built > loadedBuilt) {
          document.body.append(el('div', { class: 'update-bar', role: 'status' },
            `New data from the ${fmt.dateLong(s.asof)} close is ready.`,
            el('button', { class: 'btn small primary', type: 'button', onclick: () => location.reload() }, 'Refresh')));
        }
      } catch (e) { /* offline: try again later */ }
    };
    setInterval(check, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }

  function openSettings() {
    const s = settings();
    const theme = el('select', null, ['system', 'light', 'dark'].map((t) => el('option', { value: t, selected: s.theme === t, text: t[0].toUpperCase() + t.slice(1) })));
    const cvd = el('input', { type: 'checkbox', checked: s.cvd });
    const dlg = el('dialog', null,
      el('div', { class: 'dlg-head' }, el('h2', { text: 'Settings' }), el('button', { class: 'btn ghost', onclick: () => dlg.close() }, 'Close')),
      el('div', { class: 'dlg-body' },
        el('p', null, el('label', null, 'Theme ', theme)),
        el('p', null, el('label', { class: 'check' }, cvd, 'Colorblind-safe colors (blue for gains, orange for losses)')),
        el('p', { class: 'muted small', text: 'Your holdings and settings are stored only in this browser. Use Backup on the Portfolio page to move them to another device.' })),
      el('div', { class: 'dlg-foot' }, el('button', { class: 'btn primary', onclick: () => { saveSettings({ ...s, theme: theme.value, cvd: cvd.checked }); dlg.close(); redraw(); } }, 'Save')));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  function toast(msg, ms = 4200) {
    const t = el('div', { class: 'toast', role: 'status', text: msg });
    document.body.append(t);
    setTimeout(() => t.remove(), ms);
  }

  // ---------- Ask Claude ----------
  // Pages register a function that returns text about what is on screen. The portfolio summary
  // comes from PF (pf.js) when it is loaded. Text is built synchronously so that copying and
  // opening the new tab both happen inside the click.
  const claude = { page: null };
  function askClaude() {
    const parts = [
      'I keep a personal investing dashboard called Portfolio Watch. Below is my portfolio and what I am looking at. ' +
      'Please explain things plainly and show your reasoning; I make my own decisions.',
    ];
    try { if (window.PF && PF.summaryText) parts.push(PF.summaryText()); } catch (e) { /* no holdings yet */ }
    try { if (claude.page) parts.push(claude.page()); } catch (e) { /* page still loading */ }
    parts.push('My question: ');
    const text = parts.filter(Boolean).join('\n\n');
    copy(text).then(() => toast('Copied. Paste it into Claude (Ctrl+V), then type your question.'),
      () => toast('Could not copy automatically. Your browser blocked the clipboard.'));
    window.open('https://claude.ai/new', '_blank', 'noopener');
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const ta = el('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  // ---------- tooltip ----------
  let tipNode = null;
  function tip(e, ...kids) {
    if (!tipNode) { tipNode = el('div', { class: 'tip', role: 'tooltip' }); document.body.append(tipNode); }
    tipNode.replaceChildren();
    append(tipNode, kids);
    tipNode.style.display = 'block';
    const r = tipNode.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
    tipNode.style.left = Math.max(4, x) + 'px';
    tipNode.style.top = Math.max(4, y) + 'px';
  }
  function untip() { if (tipNode) tipNode.style.display = 'none'; }
  const tipRow = (label, value, color) => el('div', { class: 't-row' },
    el('span', null, color ? el('i', { class: 't-key', style: { background: color } }) : null, label), el('b', null, value));

  // ---------- redraw on resize / theme ----------
  const drawers = new Set();
  function drawn(fn) { drawers.add(fn); fn(); return fn; }
  function redraw() { drawers.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }
  let rt = null;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(redraw, 150); });

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // ---------- charts ----------
  function niceTicks(lo, hi, count = 5) {
    if (!(hi > lo)) { hi = lo + 1; lo = lo - 1; }
    const span = hi - lo, step0 = span / count, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const err = step0 / mag;
    const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }

  /* Line chart with a crosshair tooltip.
     opt: {x: [iso dates], series: [{name, values, color, width}], height, yFmt, zero: bool,
           markers: [{i, label, color}], legend: bool, area: bool} */
  function lineChart(host, opt, tries = 0) {
    host.classList.add('chart');
    if ((!host.isConnected || !host.clientWidth) && tries < 30) {  // not on the page yet: draw on a later frame
      requestAnimationFrame(() => lineChart(host, opt, tries + 1));
      return;
    }
    host.replaceChildren();
    const series = opt.series.filter((s) => s.values && s.values.some(isNum));
    if (!series.length) { host.append(el('div', { class: 'empty', text: 'No data' })); return; }
    if (opt.legend !== false && series.length > 1) {
      host.append(el('div', { class: 'legend' }, series.map((s) => el('span', null, el('i', { class: 'key', style: { background: s.color } }), s.name))));
    }
    const W = Math.max(host.clientWidth || 300, opt.minWidth || 120), H = opt.height || 220;
    const m = { l: 6, r: opt.yWidth || 54, t: 8, b: 22 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const nPts = opt.x.length;
    let lo = Infinity, hi = -Infinity;
    series.forEach((s) => s.values.forEach((v) => { if (isNum(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (isNum(opt.yMin)) lo = Math.min(lo, opt.yMin);
    if (isNum(opt.yMax)) hi = Math.max(hi, opt.yMax);
    const pad = (hi - lo) * 0.06 || 1;
    const ticks = niceTicks(lo - pad, hi + pad, opt.ticks || 4);
    const y0 = Math.min(ticks[0], lo), y1 = Math.max(ticks[ticks.length - 1], hi);
    const X = (i) => m.l + (nPts <= 1 ? iw / 2 : (i / (nPts - 1)) * iw);
    const Y = (v) => m.t + ih - ((v - y0) / (y1 - y0)) * ih;
    const yFmt = opt.yFmt || ((v) => n(v, 0));
    const root = svg('svg', { width: W, height: H, role: 'img', 'aria-label': opt.label || 'Line chart' });
    const grid = svg('g', { class: 'grid' });
    ticks.forEach((t) => {
      grid.append(svg('line', { x1: m.l, x2: m.l + iw, y1: Y(t), y2: Y(t) }));
      root.append(svg('text', { x: m.l + iw + 6, y: Y(t) + 4, text: yFmt(t) }));
    });
    root.prepend(grid);
    if (opt.zero && y0 < 0 && y1 > 0) root.append(svg('line', { x1: m.l, x2: m.l + iw, y1: Y(0), y2: Y(0), stroke: css('--axis'), 'stroke-width': 1 }));
    // x labels: about one every 90px. Daily data over more than two months is labelled at the first
    // trading day of each month (thinned to fit), so a month never appears twice.
    const want = Math.max(2, Math.floor(iw / 90));
    const isDate = !opt.xFmt && /^\d{4}-\d{2}-\d{2}$/.test(opt.x[0] || '');
    let xt = [];
    if (isDate && nPts > 45) {
      for (let i = 1; i < nPts; i++) if (opt.x[i].slice(0, 7) !== opt.x[i - 1].slice(0, 7)) xt.push(i);
      const k = Math.ceil(xt.length / want) || 1;
      xt = xt.filter((_, j) => j % k === 0);
    } else {
      const step = Math.max(1, Math.round(nPts / want));
      for (let i = 0; i < nPts; i += step) xt.push(i);
    }
    const years = isDate ? new Set(opt.x.map((d) => d.slice(0, 4))).size : 1;
    xt.forEach((i) => {
      const d = opt.x[i];
      if (!d) return;
      let label;
      if (opt.xFmt) label = opt.xFmt(d);
      else if (isDate && nPts > 45) label = fmt.date(d, { month: 'short' }) + (years > 1 && (d.slice(5, 7) === '01' || xt.length <= 4 || nPts > 300) ? " '" + d.slice(2, 4) : '');
      else label = fmt.date(d);
      const x = X(i);
      root.append(svg('text', { x, y: H - 6, 'text-anchor': x < m.l + 20 ? 'start' : x > m.l + iw - 20 ? 'end' : 'middle', text: label }));
    });
    series.forEach((s) => {
      let d = '', pen = false;
      s.values.forEach((v, i) => {
        if (!isNum(v)) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
        pen = true;
      });
      if (opt.area && series.length === 1) {
        const first = s.values.findIndex(isNum), last = s.values.length - 1 - [...s.values].reverse().findIndex(isNum);
        root.append(svg('path', { d: d + `L${X(last)} ${Y(Math.max(y0, 0))}L${X(first)} ${Y(Math.max(y0, 0))}Z`, fill: s.color, opacity: 0.08 }));
      }
      root.append(svg('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash || null }));
    });
    (opt.markers || []).forEach((mk) => {
      const s = series[0], v = s.values[mk.i];
      if (!isNum(v)) return;
      const c = svg('circle', { cx: X(mk.i), cy: Y(v), r: 4, fill: mk.color || css('--ink'), stroke: css('--surface'), 'stroke-width': 2 });
      root.append(c);
    });
    const hair = svg('line', { class: 'hair', y1: m.t, y2: m.t + ih, x1: 0, x2: 0, visibility: 'hidden' });
    const dots = series.map((s) => svg('circle', { r: 4, fill: s.color, stroke: css('--surface'), 'stroke-width': 2, cx: 0, cy: 0, visibility: 'hidden' }));
    root.append(hair, ...dots);
    const hit = svg('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', tabindex: 0 });
    const move = (e) => {
      const r = root.getBoundingClientRect();
      const i = Math.max(0, Math.min(nPts - 1, Math.round(((e.clientX - r.left - m.l) / iw) * (nPts - 1))));
      hair.setAttribute('x1', X(i)); hair.setAttribute('x2', X(i)); hair.setAttribute('visibility', 'visible');
      const rows = [];
      series.forEach((s, k) => {
        const v = s.values[i];
        if (isNum(v)) { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); dots[k].setAttribute('visibility', 'visible'); } else dots[k].setAttribute('visibility', 'hidden');
        rows.push(tipRow(s.name, isNum(v) ? (opt.tipFmt || yFmt)(v) : '–', s.color));
      });
      const mk = (opt.markers || []).find((x) => x.i === i);
      tip(e, el('div', { class: 't-head', text: opt.tipHead ? opt.tipHead(opt.x[i]) : fmt.dateLong(opt.x[i]) }), rows, mk ? el('div', { class: 'small', text: mk.label }) : null);
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerleave', () => { untip(); hair.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); });
    root.append(hit);
    host.append(root);
  }

  function spark(values, w = 90, h = 24) {
    const vals = values.filter(isNum);
    const s = svg('svg', { class: 'spark', width: w, height: h, 'aria-hidden': 'true' });
    if (vals.length < 2) return s;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const X = (i) => (i / (values.length - 1)) * (w - 2) + 1;
    const Y = (v) => h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4);
    let d = '', pen = false;
    values.forEach((v, i) => { if (!isNum(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; });
    const up = vals[vals.length - 1] >= vals[0];
    s.append(svg('path', { d, fill: 'none', stroke: up ? css('--up') : css('--down'), 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    return s;
  }

  /* Horizontal signed bars: rows [{label, value, href, title}] */
  function bars(rows, opt = {}) {
    const box = el('div');
    const vals = rows.map((r) => r.value).filter(isNum);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const span = hi - lo || 1;
    const f = opt.fmt || fmt.signedPct;
    rows.forEach((r) => {
      const v = r.value;
      const zero = ((0 - lo) / span) * 100;
      const left = isNum(v) ? ((Math.min(v, 0) - lo) / span) * 100 : zero;
      const width = isNum(v) ? (Math.abs(v) / span) * 100 : 0;
      const color = opt.color || (v >= 0 ? css('--up-fill') : css('--down-fill'));
      const track = el('div', { class: 'bar-track' },
        el('div', { class: 'bar', style: { left: left + '%', width: Math.max(width, isNum(v) ? 0.6 : 0) + '%', background: color } }),
        lo < 0 ? el('div', { class: 'bar-zero', style: { left: zero + '%' } }) : null);
      box.append(el('div', { class: 'bar-row', title: r.title || null },
        r.href ? el('a', { class: 'lbl', href: r.href, text: r.label }) : el('span', { class: 'lbl', text: r.label }),
        track, el('span', { class: 'num ' + (opt.color ? '' : cls(v)), text: f(v) })));
    });
    return box;
  }

  /* Fear & Greed gauge: a half circle in five bands with a needle. */
  function gauge(score, size = 280) {
    const W = size, H = size * 0.6, cx = W / 2, cy = H - 6, R = W / 2 - 34, r0 = R - 26;
    const s = svg('svg', { width: W, height: H, role: 'img', 'aria-label': 'Fear and Greed gauge at ' + score });
    const bands = [[0, 25, '--down-fill', 1], [25, 45, '--down-fill', 0.45], [45, 55, '--axis', 1], [55, 75, '--up-fill', 0.45], [75, 100, '--up-fill', 1]];
    const pt = (v, r) => { const a = Math.PI * (1 - v / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
    bands.forEach(([a, b, c, op]) => {
      const [x1, y1] = pt(a + 0.6, R), [x2, y2] = pt(b - 0.6, R), [x3, y3] = pt(b - 0.6, r0), [x4, y4] = pt(a + 0.6, r0);
      s.append(svg('path', { d: `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r0} ${r0} 0 0 0 ${x4} ${y4}Z`, fill: css(c), opacity: op }));
    });
    [0, 25, 45, 55, 75, 100].forEach((v) => {  // band edges, outside the arc so the needle never covers them
      const [x, y] = pt(v, R + 11);
      s.append(svg('text', { x, y: y + 4, 'text-anchor': v < 45 ? 'end' : v > 55 ? 'start' : 'middle', 'font-size': 10, fill: css('--ink-3'), text: String(v) }));
    });
    const [nx, ny] = pt(score, R - 6);
    s.append(svg('line', { x1: cx, y1: cy, x2: nx, y2: ny, stroke: css('--ink'), 'stroke-width': 3, 'stroke-linecap': 'round' }));
    s.append(svg('circle', { cx, cy, r: 7, fill: css('--ink') }));
    return s;
  }

  /* Squarified treemap layout: values sorted large to small -> rectangles in the same order. */
  function squarify(values, x, y, w, h) {
    const total = values.reduce((a, b) => a + b, 0);
    const out = [];
    if (!total || w <= 0 || h <= 0) return values.map(() => ({ x, y, w: 0, h: 0 }));
    const areas = values.map((v) => (v / total) * w * h);
    const worst = (row, side) => {
      const s = row.reduce((a, b) => a + b, 0), mx = Math.max(...row), mn = Math.min(...row);
      return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
    };
    let i = 0;
    while (i < areas.length) {
      const side = Math.min(w, h);
      let row = [areas[i]], j = i + 1, best = worst(row, side);
      while (j < areas.length) {
        const next = row.concat(areas[j]), wv = worst(next, side);
        if (wv > best) break;
        row = next; best = wv; j++;
      }
      const sum = row.reduce((a, b) => a + b, 0);
      if (w >= h) {
        const rw = sum / h; let yy = y;
        row.forEach((a) => { const rh = a / rw; out.push({ x, y: yy, w: rw, h: rh }); yy += rh; });
        x += rw; w -= rw;
      } else {
        const rh = sum / w; let xx = x;
        row.forEach((a) => { const rw = a / rh; out.push({ x: xx, y, w: rw, h: rh }); xx += rw; });
        y += rh; h -= rh;
      }
      i = j;
    }
    return out;
  }

  /* Color for a percent change on the map: gray at 0, full red/green at +-limit. */
  function heat(v, limit) {
    const neg = css('--map-neg').split(',').map(Number), mid = css('--map-mid').split(',').map(Number), pos = css('--map-pos').split(',').map(Number);
    if (!isNum(v)) return `rgb(${mid.join(',')})`;
    const t = Math.max(-1, Math.min(1, v / limit));
    const to = t < 0 ? neg : pos, a = Math.abs(t);
    const mix = mid.map((c, k) => Math.round(c + (to[k] - c) * a));
    return `rgb(${mix.join(',')})`;
  }

  /* Table with sortable columns. cols: [{key, label, num, fmt(row) -> node|string, sort(row) -> value}] */
  function table(cols, rows, opt = {}) {
    let sortKey = opt.sort || null, asc = !!opt.asc;
    const wrap = el('div', { class: 'table-wrap', style: opt.maxHeight ? { maxHeight: opt.maxHeight, overflowY: 'auto' } : null });
    function draw() {
      const sorted = rows.slice();
      if (sortKey) {
        const c = cols.find((x) => x.key === sortKey);
        const get = c.sort || ((r) => r[c.key]);
        sorted.sort((a, b) => {
          const va = get(a), vb = get(b);
          if (va == null && vb == null) return 0;
          if (va == null) return 1;
          if (vb == null) return -1;
          return (va < vb ? -1 : va > vb ? 1 : 0) * (asc ? 1 : -1);
        });
      }
      const shown = opt.limit ? sorted.slice(0, opt.limit) : sorted;
      const t = el('table', { class: 'data' },
        el('thead', null, el('tr', null, cols.map((c) => el('th', {
          class: [c.num ? 'th-num' : '', c.nosort ? '' : 'sortable', sortKey === c.key ? 'sorted' + (asc ? ' asc' : '') : ''].join(' '),
          title: c.title || null, scope: 'col',
          onclick: c.nosort ? null : () => { if (sortKey === c.key) asc = !asc; else { sortKey = c.key; asc = !!c.asc; } draw(); },
        }, c.label)))),
        el('tbody', null, shown.map((r) => el('tr', { class: opt.rowClass ? opt.rowClass(r) : null }, cols.map((c) => {
          const v = c.fmt ? c.fmt(r) : r[c.key];
          return el('td', { class: (c.num ? 'num ' : '') + (c.cls || '') }, v instanceof Node ? v : v == null ? '–' : String(v));
        })))));
      wrap.replaceChildren(t);
      if (!rows.length && opt.empty) wrap.append(el('div', { class: 'empty', text: opt.empty }));
    }
    draw();
    return wrap;
  }

  function seg(options, value, onChange) {
    const box = el('div', { class: 'seg', role: 'group' });
    const draw = () => {
      box.replaceChildren(...options.map(([v, label]) => el('button', {
        type: 'button', class: v === value ? 'on' : null, 'aria-pressed': v === value ? 'true' : 'false',
        onclick: () => { value = v; draw(); onChange(v); },
      }, label)));
    };
    draw();
    return box;
  }

  function tickerLink(sym, label) {
    return el('a', { class: 'tick', href: 'stock.html?t=' + encodeURIComponent(sym), text: label || sym });
  }

  async function boot(active, render) {
    frame(active);
    const main = document.querySelector('main');
    main.replaceChildren(el('div', { class: 'loading', text: 'Loading market data…' }));
    try {
      await render(main);
    } catch (e) {
      console.error(e);
      main.replaceChildren(el('div', { class: 'notice warn' }, 'Something went wrong loading this page: ' + e.message +
        '. If the site was just set up, the first nightly data run may not have finished yet.'));
    }
  }

  // ---------- offline ----------
  let offlineShown = false;
  function offlineNotice() {
    if (offlineShown) return;
    offlineShown = true;
    const show = () => document.body.prepend(el('div', { class: 'offline-bar', role: 'status' },
      'You are offline. This is the last data saved on this device; it refreshes when you are back online.'));
    if (document.body) show(); else addEventListener('DOMContentLoaded', show);
  }

  // ---------- watchlist (stars), kept in this browser ----------
  const WKEY = 'pw.watch';
  const watch = {
    list() { try { return JSON.parse(localStorage.getItem(WKEY)) || []; } catch (e) { return []; } },
    has(t) { return watch.list().includes(t); },
    toggle(t) {
      const l = watch.list();
      const i = l.indexOf(t);
      if (i >= 0) l.splice(i, 1); else l.push(t);
      localStorage.setItem(WKEY, JSON.stringify(l));
      document.dispatchEvent(new CustomEvent('watchchange', { detail: { t, on: i < 0 } }));
      return i < 0;
    },
  };
  function star(t, opts = {}) {
    const b = el('button', { class: 'star' + (opts.big ? ' big' : ''), type: 'button' });
    const draw = () => {
      const on = watch.has(t);
      b.textContent = on ? '★' : '☆';
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? `Remove ${t} from your watchlist` : `Add ${t} to your watchlist`;
      b.setAttribute('aria-label', b.title);
    };
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const on = watch.toggle(t); draw(); toast(on ? `${t} added to your watchlist.` : `${t} removed from your watchlist.`, 2200); });
    document.addEventListener('watchchange', (e) => { if (e.detail.t === t) draw(); });
    draw();
    return b;
  }

  /* Pick a stock or ETF three ways: a sector list, then a list of that sector's stocks (largest
     first), or by typing a ticker or name. onPick(symbol) runs when one is chosen. */
  function picker(S, onPick, opts = {}) {
    const secs = [...new Set(S.rows.map((r) => r.sec).filter(Boolean))].sort((a, b) => (a === 'ETF') - (b === 'ETF') || a.localeCompare(b));
    const secSel = el('select', { 'aria-label': 'Sector' }, el('option', { value: '', text: 'All sectors' }), secs.map((x) => el('option', { value: x, text: x === 'ETF' ? 'ETFs' : x })));
    const stockSel = el('select', { 'aria-label': 'Stock', style: { maxWidth: '260px' } });
    const fill = () => {
      const list = S.rows.filter((r) => (!secSel.value || r.sec === secSel.value) && r.mcap > 0 && !(opts.exclude && opts.exclude().includes(r.t)))
        .sort((a, b) => b.mcap - a.mcap).slice(0, 400);
      stockSel.replaceChildren(el('option', { value: '', text: (secSel.value ? (secSel.value === 'ETF' ? 'ETFs' : secSel.value) : 'Largest') + ': pick one…' }),
        ...list.map((r) => el('option', { value: r.t, text: `${r.t} · ${(r.n || '').slice(0, 34)}` })));
    };
    secSel.addEventListener('change', fill);
    stockSel.addEventListener('change', () => { if (stockSel.value) { onPick(stockSel.value); stockSel.value = ''; fill(); } });
    stockSel.addEventListener('focus', fill, { once: true });
    fill();
    // type-ahead
    const input = el('input', { type: 'search', class: 'upper', placeholder: opts.placeholder || 'or type a ticker or name', 'aria-label': 'Search for a stock', autocomplete: 'off', style: { width: '190px' } });
    const list = el('div', { class: 'suggest', role: 'listbox' });
    const box = el('span', { class: 'suggest-wrap' }, input, list);
    let items = [], active = -1;
    const close = () => { list.replaceChildren(); list.style.display = 'none'; active = -1; };
    const choose = (t) => { input.value = ''; close(); onPick(t); };
    input.addEventListener('input', () => {
      const q = input.value.trim().toUpperCase();
      if (!q) { close(); return; }
      const exact = S.rows.filter((r) => r.t === q);
      const starts = S.rows.filter((r) => r.t !== q && r.t.startsWith(q)).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
      const named = S.rows.filter((r) => !r.t.startsWith(q) && (r.n || '').toUpperCase().includes(q)).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
      items = exact.concat(starts, named).slice(0, 10);
      active = items.length ? 0 : -1;
      list.replaceChildren(...items.map((r, i) => el('div', {
        class: 'suggest-item' + (i === active ? ' on' : ''), role: 'option', onmousedown: (e) => { e.preventDefault(); choose(r.t); },
      }, el('b', { text: r.t }), ' ', el('span', { class: 'muted', text: (r.n || '').slice(0, 40) }), el('span', { class: 'faint small', text: ' ' + (r.type === 'etf' ? 'ETF' : r.sec || '') }))));
      list.style.display = items.length ? 'block' : 'none';
    });
    input.addEventListener('keydown', (e) => {
      if (!items.length) { if (e.key === 'Enter' && S.by[input.value.trim().toUpperCase()]) choose(input.value.trim().toUpperCase()); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        [...list.children].forEach((c, i) => c.classList.toggle('on', i === active));
      } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(items[active].t); } else if (e.key === 'Escape') close();
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
    return el('span', { class: 'row picker', style: { gap: '6px' } }, secSel, stockSel, box);
  }

  /* Findings: each one a heading that states the finding, a paragraph with the numbers and how
     they were worked out, and a chart. items: [{title, text, how, draw(host)}] */
  function findings(items) {
    return el('div', { class: 'findings' }, items.filter(Boolean).map((f) => {
      const host = el('div', { class: 'finding-chart' });
      const card = el('article', { class: 'finding' }, el('h3', { text: f.title }), el('p', { text: f.text }),
        f.how ? el('p', { class: 'how', text: 'How: ' + f.how }) : null, host);
      if (f.draw) drawn(() => f.draw(host));
      return card;
    }));
  }

  /* Vertical bars for a few labelled values (contributions, counts). rows: [{label, value}] */
  function columns(host, rows, opt = {}, tries = 0) {
    host.classList.add('chart');
    if ((!host.isConnected || !host.clientWidth) && tries < 30) {  // not on the page yet: draw on a later frame
      requestAnimationFrame(() => columns(host, rows, opt, tries + 1));
      return;
    }
    host.replaceChildren();
    const W = Math.max(host.clientWidth || 300, 200), H = opt.height || 180, m = { l: 6, r: 46, t: 18, b: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const vals = rows.map((r) => r.value).filter(isNum);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const ticks = niceTicks(lo, hi, 3);
    const y0 = Math.min(ticks[0], lo), y1 = Math.max(ticks[ticks.length - 1], hi);
    const Y = (v) => m.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
    const root = svg('svg', { width: W, height: H, role: 'img', 'aria-label': opt.label || 'Bar chart' });
    ticks.forEach((t) => {
      root.append(svg('line', { x1: m.l, x2: m.l + iw, y1: Y(t), y2: Y(t), stroke: css('--grid') }));
      root.append(svg('text', { x: m.l + iw + 6, y: Y(t) + 4, text: (opt.fmt || ((x) => n(x, 0)))(t) }));
    });
    const bw = iw / Math.max(rows.length, 1);
    rows.forEach((r, i) => {
      const v = isNum(r.value) ? r.value : 0;
      const x = m.l + i * bw + 2, w = Math.max(2, bw - 4);
      const yTop = Y(Math.max(v, 0)), yBot = Y(Math.min(v, 0));
      const color = opt.color || (v >= 0 ? css('--up-fill') : css('--down-fill'));
      const bar = svg('rect', { x, y: yTop, width: w, height: Math.max(1, yBot - yTop), rx: 3, fill: color });
      bar.addEventListener('pointermove', (e) => tip(e, el('div', { class: 't-head', text: r.label }), tipRow(opt.name || 'Value', (opt.tipFmt || opt.fmt || ((x) => n(x, 2)))(r.value))));
      bar.addEventListener('pointerleave', untip);
      root.append(bar);
      if (bw >= 26) root.append(svg('text', { x: x + w / 2, y: H - 18, 'text-anchor': 'middle', text: r.label.length > 8 ? r.label.slice(0, 7) + '…' : r.label }));
    });
    host.append(root);
  }

  return {
    watch, star, picker, findings, columns, ask: askClaude,
    el, svg, append, fmt, cls, signed, isNum, todayISO, addDays, daysBetween,
    json, optional, screener, dates, hist, hists, settings, saveSettings, isDark, css,
    boot, toast, copy, claude, tip, untip, tipRow, drawn, redraw,
    lineChart, spark, bars, gauge, squarify, heat, table, seg, tickerLink, niceTicks,
  };
})();
