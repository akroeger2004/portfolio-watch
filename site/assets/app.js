/* Market Manager core: DOM helper, formatting, data loading, settings, page frame, tooltip,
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
        PW_ASOF.v = String(d.built || d.asof || '').replace(/[^0-9A-Za-z]/g, '');
        return { asof: d.asof, built: d.built, intraday: !!d.intraday, session: d.session || null, cols: d.cols, rows, by };
      });
    }
    return screenerP;
  }
  function dates() { return json('hist/_dates.json'); }
  const histCache = new Map();
  const PW_ASOF = { v: '' };  // set once the screener loads: the day's build, used to cache histories for that day
  function hist(sym) {
    if (!histCache.has(sym)) {
      const v = PW_ASOF.v;
      histCache.set(sym, fetch('data/hist/' + encodeURIComponent(sym) + '.json' + (v ? '?v=' + v : ''), { cache: v ? 'force-cache' : 'no-cache' })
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
    try { return Object.assign({ theme: 'dark', cvd: false }, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (e) { return { theme: 'dark', cvd: false }; }
  }
  function saveSettings(s) { localStorage.setItem(SKEY, JSON.stringify(s)); applySettings(); }
  function applySettings() {
    const s = settings();
    document.documentElement.dataset.theme = 'dark';  // one identity: the home page's ink and ivory everywhere
    document.documentElement.dataset.cvd = s.cvd ? '1' : '0';
  }
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  applySettings();
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applySettings(); redraw(); });

  // ---------- frame ----------
  const PAGES = [
    ['index.html', 'Home'], ['brief.html', 'Brief'], ['portfolio.html', 'Portfolio'], ['desk.html', 'Desk'], ['market.html', 'Market'], ['map.html', 'Map'],
    ['screener.html', 'Screener'], ['compare.html', 'Compare'], ['calendar.html', 'Calendar'], ['insiders.html', 'Insiders'], ['about.html', 'About'],
  ];
  // the path through the site: Home, then three tabs (the Brief tells the day, the Desk digs in, the Portfolio hub is your money), then every market tool under Explore
  const MAIN = [['index.html', 'Home'], ['brief.html', 'Brief'], ['desk.html', 'Desk'], ['portfolio.html', 'Portfolio']];
  const EXPLORE = [
    ['Markets', [['market.html', 'Market', 'Fear & Greed, breadth, rates, the economy'], ['map.html', 'Map', 'Heatmaps and the 60-day replay']]],
    ['Research', [['screener.html', 'Screener', '8,800 stocks and ETFs, 60+ filters'], ['compare.html', 'Compare', 'Up to eight side by side']]],
    ['Events', [['calendar.html', 'Calendar', 'Earnings, economy, dividends, IPOs'], ['insiders.html', 'Insiders', 'Executives’ buys and sales']]],
    ['Project', [['about.html', 'About', 'How it is built, and who built it']]],
  ];
  let exploreNode = null;
  function exploreMenu(anchor) {
    if (exploreNode) { exploreNode.remove(); exploreNode = null; return; }
    const here = location.pathname.split('/').pop() || 'index.html';
    exploreNode = el('div', { class: 'explore-menu', role: 'menu' }, EXPLORE.map(([g, list]) => el('div', { class: 'ex-group' }, el('div', { class: 'ex-h', text: g }),
      list.map(([h, label, about]) => el('a', { href: h, role: 'menuitem', class: h === here ? 'on' : null }, el('strong', { text: label }), el('em', { text: about }))))));
    const r = anchor.getBoundingClientRect();
    exploreNode.style.top = r.bottom + 8 + 'px';
    exploreNode.style.left = Math.max(8, Math.min(innerWidth - 560, r.left - 40)) + 'px';
    document.body.append(exploreNode);
    setTimeout(() => document.addEventListener('click', (e) => { if (exploreNode && !exploreNode.contains(e.target)) { exploreNode.remove(); exploreNode = null; } }, { once: true }), 0);
  }
  // ---------- icons (simple line icons, 24px grid) ----------
  const ICONS = {
    logo: 'M4 17l5-6 4 3 7-9',
    desk: 'M3 4h18v12H3zM8 20h8M12 16v4M7 8l3 2-3 2M12 12h4',
    portfolio: 'M12 3v9l7.8 4.5A9 9 0 1 1 12 3zM14 3.2A9 9 0 0 1 20.8 13H14z',
    today: 'M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
    screener: 'M3 5h18M6 12h12M10 19h4',
    map: 'M3 3h8v10H3zM13 3h8v6h-8zM13 11h8v10h-8zM3 15h8v6H3z',
    market: 'M3 12h4l3-8 4 16 3-8h4',
    calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
    insiders: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17 11l2 2 4-4',
    compare: 'M8 3v18M16 3v18M3 8l5-5 5 5M11 16l5 5 5-5',
    about: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-5M12 8h.01',
    claude: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    menu: 'M4 6h16M4 12h16M4 18h16',
    bolt: 'M13 2 3 14h9l-1 8 10-12h-9z',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    cloud: 'M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 0 1 0 9z',
    code: 'M16 18l6-6-6-6M8 6l-6 6 6 6',
    db: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    calc: 'M5 2h14v20H5zM8 6h8M8 11h2M14 11h2M8 15h2M14 15h2M8 19h2M14 19h2',
  };
  function icon(name, size = 18, stroke = 'currentColor', width = 2) {
    return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
      svg('path', { d: ICONS[name] || ICONS.about }));
  }
  const logo = () => el('span', { class: 'brand-mark' }, icon('logo', 18, '#fff', 2.6));

  // the top bar every page shares: the brand, the main tabs, then search, Ask Claude and settings
  function topbar(active, opts = {}) {
    // search: type a ticker or company, pick from the list, or press Enter
    const quick = el('input', { class: 'quick', type: 'search', placeholder: 'Search stocks and ETFs', 'aria-label': 'Search for a stock or ETF', spellcheck: 'false', autocomplete: 'off' });
    const sug = el('div', { class: 'suggest', role: 'listbox' });
    let items = [], act = -1;
    const go = (t) => { location.href = 'stock.html?t=' + encodeURIComponent(t); };
    const closeSug = () => { sug.style.display = 'none'; act = -1; };
    quick.addEventListener('input', async () => {
      const q = quick.value.trim().toUpperCase();
      if (!q) { closeSug(); return; }
      const S = await screener().catch(() => null);
      if (!S) return;
      const starts = S.rows.filter((r) => r.t.startsWith(q)).sort((a, b) => (a.t === q ? -1 : b.t === q ? 1 : (b.mcap || 0) - (a.mcap || 0)));
      const named = S.rows.filter((r) => !r.t.startsWith(q) && (r.n || '').toUpperCase().includes(q)).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
      items = starts.concat(named).slice(0, 9);
      act = items.length ? 0 : -1;
      sug.replaceChildren(...items.map((r, i) => el('div', { class: 'suggest-item' + (i === act ? ' on' : ''), role: 'option', onmousedown: (e) => { e.preventDefault(); go(r.t); } },
        el('b', { text: r.t }), ' ', el('span', { class: 'muted', text: (r.n || '').slice(0, 38) }), ' ',
        el('span', { class: r.chg >= 0 ? 'up small' : 'down small', text: fmt.signedPct(r.chg) }))));
      sug.style.display = items.length ? 'block' : 'none';
    });
    quick.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        act = (act + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        [...sug.children].forEach((c, i) => c.classList.toggle('on', i === act));
      } else if (e.key === 'Enter') {
        if (act >= 0 && items[act]) go(items[act].t);
        else if (quick.value.trim()) go(quick.value.trim().toUpperCase());
      } else if (e.key === 'Escape') { closeSug(); quick.blur(); }
    });
    quick.addEventListener('blur', () => setTimeout(closeSug, 150));
    if (opts.slash !== false) document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); quick.focus(); }
    });
    const mobile = el('nav', { class: 'mobile-nav', 'aria-label': 'Pages' }, PAGES.map(([href, label]) => el('a', { href, class: href === active ? 'on' : null, text: label })));
    const header = el('header', { class: 'topbar' },
      el('div', { class: 'topbar-in' },
        el('a', { class: 'brand', href: 'index.html', 'aria-label': 'Market Manager home' }, logo(),
          el('span', null, el('span', { class: 'brand-name', text: 'Market Manager' }), el('span', { class: 'brand-tag', text: 'Market intelligence, rebuilt every close' }))),
        el('nav', { class: 'nav', 'aria-label': 'Main' }, MAIN.map(([href, label]) =>
          el('a', { href, class: href === active ? 'on' : null, 'aria-current': href === active ? 'page' : null, text: label })),
          el('button', { type: 'button', class: 'nav-x' + (EXPLORE.some(([, l]) => l.some(([h]) => h === active)) || !active ? ' on' : ''), 'aria-haspopup': 'true',
            onclick: (e) => { e.stopPropagation(); exploreMenu(e.currentTarget); } },
            'Explore', (() => { const cur = EXPLORE.flatMap(([, l]) => l).find(([h]) => h === active); return cur ? el('span', { class: 'nav-cur', text: ' · ' + cur[1] }) : null; })(), ' ▾')),
        opts.extra || null,
        el('div', { class: 'top-actions' },
          el('div', { class: 'search' }, quick, el('span', { class: 'kbd', text: '/' }), sug),
          el('button', { class: 'claude-btn', type: 'button', title: 'Copy your portfolio and this page, then open Claude', onclick: askClaude }, icon('claude', 16, '#fff'), el('span', { text: 'Ask Claude' })),
          el('button', { class: 'icon-btn menu-btn', type: 'button', title: 'Menu', 'aria-label': 'Menu', onclick: () => mobile.classList.toggle('open') }, icon('menu', 18)),
          el('button', { class: 'icon-btn', type: 'button', title: 'Settings', 'aria-label': 'Settings', onclick: openSettings }, icon('gear', 17)))),
      mobile, opts.tape === false ? null : tape());
    return header;
  }
  function frame(active) {
    document.body.prepend(topbar(active));
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    document.body.append(footer());
  }

  /* The ticker tape under the header: indices, futures, rates, commodities and crypto from the latest run. */
  function tape() {
    const box = el('div', { class: 'tape', 'aria-label': 'Market ticker' });
    optional('market.json').then((M) => {
      if (!M || !M.gauges) return;
      const one = () => M.gauges.filter((g) => isNum(g.price)).map((g) => el('a', { href: 'market.html#markets', title: g.name },
        el('span', { class: 'nm', text: g.name.replace(' futures', ' fut.').replace('Nasdaq Composite', 'Nasdaq').replace('10-year Treasury yield', '10Y yield') }),
        el('b', { text: g.s === '^TNX' ? n(g.price, 2) + '%' : fmt.price(g.price) }),
        el('span', { class: g.chg >= 0 ? 'u' : 'd', text: (g.chg >= 0 ? '▲ ' : '▼ ') + n(Math.abs(g.chg), 2) + '%' })));
      box.append(el('div', { class: 'tape-track' }, one(), one()));
    });
    return box;
  }

  // who built the site; add the LinkedIn address here and it appears in the footer, the About page and the Desk
  const AUTHOR = { name: 'Andrew Kroeger', github: 'https://github.com/akroeger2004', linkedin: 'https://www.linkedin.com/in/andrew-kroeger-850742383/' };
  function footer() {
    const foot = el('footer', { class: 'footer' });
    const pages = el('div', null, el('h4', { text: 'Pages' }), PAGES.map(([href, label]) => el('a', { href, text: label })));
    const status = el('div', null, el('h4', { text: 'Data' }), el('p', { text: 'Loading status…' }));
    foot.append(el('div', { class: 'footer-in' },
      el('div', null, el('a', { class: 'brand', href: 'index.html' }, logo(), el('span', { class: 'brand-name', text: 'Market Manager' })),
        el('p', { text: 'A personal market terminal: a Python pipeline on GitHub Actions rebuilds the data after every US market close and publishes this site with GitHub Pages. Your holdings stay in your browser.' })),
      pages,
      el('div', null, el('h4', { text: 'Project' }),
        el('a', { href: 'about.html', text: 'How it works' }),
        el('a', { href: 'https://github.com/akroeger2004/portfolio-watch', target: '_blank', rel: 'noopener noreferrer', text: 'Source code on GitHub ↗' }),
        el('a', { href: 'https://github.com/akroeger2004/portfolio-watch/issues', target: '_blank', rel: 'noopener noreferrer', text: 'Daily market reports ↗' }),
        el('a', { href: 'about.html#sources', text: 'Data status' }),
        el('a', { href: AUTHOR.github, target: '_blank', rel: 'noopener noreferrer', text: 'Built by ' + AUTHOR.name + ' ↗' }),
        AUTHOR.linkedin ? el('a', { href: AUTHOR.linkedin, target: '_blank', rel: 'noopener noreferrer', text: 'LinkedIn ↗' }) : null),
      status),
    el('div', { class: 'fine' }, el('span', { text: 'Data: Nasdaq, Yahoo Finance, CNN, FRED, BLS, the Federal Reserve, State Street. Charts on stock pages by TradingView.' }),
      el('span', { text: 'For information only. Not investment advice.' })));
    optional('status.json').then((st) => {
      if (!st) { status.lastChild.textContent = 'Status unavailable.'; return; }
      watchForNewData(st.built);
      const built = new Date(st.built);
      const stale = (Date.now() - built.getTime()) / 36e5 > 30;
      const ok = (st.sources || []).filter((x) => x.ok).length;
      status.replaceChildren(el('h4', { text: 'Data' }),
        el('p', null, st.intraday ? `Prices from the intraday update on ${fmt.dateLong(st.asof)}, ${built.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} New York time. They refresh about every hour while the market is open; closing prices arrive after 4 p.m.`
          : `Prices as of the ${fmt.dateLong(st.asof)} close. Updated ${built.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`),
        el('p', null, `${fmt.int(st.items)} symbols · ${ok} of ${(st.sources || []).length} sources working` + (st.days_with_success ? ` · ${st.days_with_success} day${st.days_with_success === 1 ? '' : 's'} of history` : '')),
        ...(stale ? [el('p', null, el('span', { class: 'pill warn', text: 'Data is more than a day old' }))] : []));
    });
    return foot;
  }

  /* The data is rebuilt after each weekday's close and about hourly while the market is open. A tab left open checks every 10 minutes,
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
            s.intraday ? 'Newer prices are ready.' : `New data from the ${fmt.dateLong(s.asof)} close is ready.`,
            el('button', { class: 'btn small primary', type: 'button', onclick: () => location.reload() }, 'Refresh')));
        }
      } catch (e) { /* offline: try again later */ }
    };
    setInterval(check, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }

  function openSettings() {
    const s = settings();
    const cvd = el('input', { type: 'checkbox', checked: s.cvd });
    const dlg = el('dialog', null,
      el('div', { class: 'dlg-head' }, el('h2', { text: 'Settings' }), el('button', { class: 'btn ghost', onclick: () => dlg.close() }, 'Close')),
      el('div', { class: 'dlg-body' },
        el('p', null, el('label', { class: 'check' }, cvd, 'Colorblind-safe colors (blue for gains, orange for losses)')),
        el('p', { class: 'muted small', text: 'Your holdings and settings are stored only in this browser. Use Backup on the Portfolio page to move them to another device.' })),
      el('div', { class: 'dlg-foot' }, el('button', { class: 'btn primary', onclick: () => { saveSettings({ ...s, theme: 'dark', cvd: cvd.checked }); dlg.close(); redraw(); } }, 'Save')));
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
      'I keep a personal investing dashboard called Market Manager. Below is my portfolio and what I am looking at. ' +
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
    const needle = svg('g', { class: 'needle', style: `transform-origin:${cx}px ${cy}px;--ang:${(180 * Math.max(0, Math.min(100, score))) / 100}deg` },
      svg('line', { x1: cx, y1: cy, x2: cx - (R - 6), y2: cy, stroke: css('--ink'), 'stroke-width': 3, 'stroke-linecap': 'round' }));
    s.append(needle, svg('circle', { cx, cy, r: 7, fill: css('--ink') }));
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
  // dark or white text, whichever reads better on a tile colour ('rgb(r, g, b)')
  function inkOn(color) {
    const m = String(color).match(/(\d+)\D+(\d+)\D+(\d+)/);
    if (!m) return '#fff';
    const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]);
    return L > 0.2 ? '#0B0F17' : '#EDE6D6';
  }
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

  // numbers that count up into place the first time they appear (text like $30,403.66, -1.5%, 6,893)
  function countUp(node, ms = 650) {
    if (!node || node.dataset.counted || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const final = node.textContent, m = final.match(/-?[\d,]*\.?\d+/);
    if (!m) return;
    const target = parseFloat(m[0].replace(/,/g, '')), dec = (m[0].split('.')[1] || '').length, comma = m[0].includes(',');
    if (!isFinite(target) || Math.abs(target) < 1e-9) return;
    node.dataset.counted = '1';
    const t0 = performance.now(), from = target * 0.82;
    const fmtN = (x) => { const s = Math.abs(x).toFixed(dec); const [i, f] = s.split('.'); const ii = comma ? i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : i; return (x < 0 ? '-' : '') + ii + (f ? '.' + f : ''); };
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      node.textContent = k < 1 ? final.replace(m[0], fmtN(from + (target - from) * e)) : final;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // an overview header for a page, in the Desk's style: eyebrow, headline, sentence, key numbers, one chart
  function pageOverview({ eyebrow, title, deck, stats = [], chart = null }) {
    const node = el('section', { class: 'pov' + (chart ? ' has-c' : '') }, el('div', { class: 'pov-a' }, el('div', { class: 'pov-eye', text: eyebrow }), el('h2', { class: 'pov-t', text: title }), deck ? el('p', { class: 'pov-d' }, deck) : null,
      stats.length ? el('div', { class: 'pov-stats' }, stats.filter(Boolean).map(([l, v, sub, tint]) => el('div', null, el('span', { text: l }), el('b', { style: tint ? { color: tint } : null, text: v }), sub ? el('em', { text: sub }) : null))) : null),
      chart ? el('div', { class: 'pov-c' }, chart) : null);
    requestAnimationFrame(() => node.querySelectorAll('.pov-stats b').forEach((n) => countUp(n)));
    return node;
  }
  // a small histogram: values grouped into bins, colored by side of zero
  function histogram(values, { lo = -10, hi = 10, bins = 40, label = '' } = {}) {
    const W = 360, H = 120, counts = new Array(bins).fill(0), w = (hi - lo) / bins;
    values.forEach((v) => { if (!isNum(v)) return; const i = Math.max(0, Math.min(bins - 1, Math.floor((v - lo) / w))); counts[i]++; });
    const max = Math.max(...counts, 1), bw = W / bins;
    const node = svg('svg', { viewBox: `0 0 ${W} ${H + 18}`, class: 'pov-hist', role: 'img', 'aria-label': label });
    counts.forEach((c, i) => { const mid = lo + (i + 0.5) * w, h = (c / max) * (H - 4); node.append(svg('rect', { x: (i * bw + 0.6).toFixed(1), y: (H - h).toFixed(1), width: (bw - 1.2).toFixed(1), height: h.toFixed(1), fill: mid < -0.05 ? css('--down-fill') : mid > 0.05 ? css('--up-fill') : css('--ink-3'), opacity: '.9' })); });
    [lo, (lo + hi) / 2, hi].forEach((t, k) => node.append(svg('text', { x: k === 0 ? 0 : k === 2 ? W : W / 2, y: H + 14, 'text-anchor': k === 0 ? 'start' : k === 2 ? 'end' : 'middle', class: 'pov-ax', text: (t > 0 ? '+' : '') + t + '%' })));
    return node;
  }
  // signed bars over time (e.g. weekly net insider buying)
  function signedBars(values, { label = '', fmtV = (v) => v } = {}) {
    const W = 360, H = 120, max = Math.max(...values.map((v) => Math.abs(v || 0)), 1), bw = W / values.length, mid = H / 2;
    const node = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pov-hist', role: 'img', 'aria-label': label }, svg('line', { x1: 0, x2: W, y1: mid, y2: mid, stroke: css('--line-2') }));
    values.forEach((v, i) => { const h = (Math.abs(v || 0) / max) * (mid - 4); node.append(svg('rect', { x: (i * bw + 1).toFixed(1), y: (v >= 0 ? mid - h : mid).toFixed(1), width: (bw - 2).toFixed(1), height: Math.max(0.5, h).toFixed(1), fill: v >= 0 ? css('--up-fill') : css('--down-fill') })); });
    return node;
  }
  // a placeholder outline while data arrives
  const skel = (rows = 3, tall = false) => el('div', { class: 'skel', 'aria-hidden': 'true' }, tall ? el('i', { class: 'tall' }) : null, Array.from({ length: rows }, () => el('i')));

  function tickerLink(sym, label) {
    return el('a', { class: 'tick', href: 'stock.html?t=' + encodeURIComponent(sym), text: label || sym });
  }

  const frameHooks = [], renderHooks = [];
  async function boot(active, render) {
    frame(active);
    frameHooks.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    const main = document.querySelector('main');
    main.replaceChildren(el('div', { class: 'loading', 'aria-label': 'Loading' }, el('div', { class: 'skeleton', style: { width: '40%', height: '28px' } }),
      el('div', { class: 'skeleton', style: { width: '65%' } }), el('div', { class: 'grid cols-3' }, [1, 2, 3].map(() => el('div', { class: 'skeleton block' })))));
    try {
      await render(main);
      renderHooks.forEach((fn) => { try { fn(main); } catch (e) { console.error(e); } });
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
    watch, star, picker, findings, columns, ask: askClaude, icon, logo, PAGES, EXPLORE, exploreMenu, topbar, openSettings, AUTHOR,
    onFrame: (fn) => frameHooks.push(fn), onRender: (fn) => renderHooks.push(fn),
    el, svg, append, fmt, cls, signed, isNum, todayISO, addDays, daysBetween, countUp, skel, pageOverview, histogram, signedBars,
    json, optional, screener, dates, hist, hists, settings, saveSettings, isDark, css,
    boot, toast, copy, claude, tip, untip, tipRow, drawn, redraw,
    lineChart, spark, bars, gauge, squarify, heat, inkOn, table, seg, tickerLink, niceTicks,
  };
})();
