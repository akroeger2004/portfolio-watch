/* Market Manager signature layer: the market-mood colors, flip-board numbers, hover previews on
   every ticker link, and the Ctrl+K command bar. Loaded on every page after app.js and pf.js. */
(() => {
  'use strict';
  const { el, fmt, isNum } = PW;

  // ---------- market mood: colors follow CNN's Fear & Greed reading ----------
  const moodOf = (s) => (s < 25 ? 'xfear' : s < 45 ? 'fear' : s <= 55 ? 'neutral' : s < 75 ? 'greed' : 'xgreed');
  const MOOD_NAMES = { xfear: 'Extreme fear', fear: 'Fear', neutral: 'Neutral', greed: 'Greed', xgreed: 'Extreme greed' };
  let fgData = null;
  const fgP = PW.optional('feargreed.json').then((fg) => {
    fgData = fg;
    if (fg && isNum(fg.score)) {
      const m = moodOf(fg.score);
      document.documentElement.dataset.mood = m;
      try { localStorage.setItem('pw.mood', m); } catch (e) { /* private mode */ }
    }
    return fg;
  });

  PW.onFrame(() => {
    // the mood label at the start of the ticker tape
    const tape = document.querySelector('.tape');
    if (tape) {
      const label = el('a', { class: 'tape-mood', href: 'market.html#fear-greed', title: 'CNN Fear & Greed Index' }, el('i'), el('span', { text: 'Market mood' }));
      tape.prepend(label);
      fgP.then((fg) => { if (fg) label.lastChild.textContent = `${MOOD_NAMES[moodOf(fg.score)]} · ${Math.round(fg.score)}`; });
    }
    // a visible way into the command bar
    const actions = document.querySelector('.top-actions');
    if (actions) actions.insertBefore(el('button', { class: 'cmd-btn', type: 'button', title: 'Command bar: jump to any page, stock or action', onclick: openPalette }, 'Ctrl K'), actions.children[1] || null);
  });

  // ---------- flip-board numbers ----------
  const FLIP = '.tile .value, .kpi-row .v, .hero-stats b, .quote-head .px, .fg-score, .whatif-total';
  let flipCount = 0;
  function flipify(node) {
    if (node.dataset.flipped || node.children.length) return;
    const text = node.textContent;
    if (!text || text.length > 20) return;
    node.dataset.flipped = '1';
    node.setAttribute('aria-label', text);
    const base = flipCount++ * 2;
    node.replaceChildren(el('span', { class: 'flip', 'aria-hidden': 'true' }, [...text].map((ch, i) => el('span', { class: 'flap', style: `--i:${base + i}`, text: ch }))));
  }
  PW.onRender((main) => { flipCount = 0; document.querySelectorAll(FLIP).forEach(flipify); });
  PW.flipify = flipify;

  // ---------- hover previews on ticker links ----------
  let card = null, showT = null, hideT = null, current = null;
  const sparks = {};
  function hideCard() { clearTimeout(showT); hideT = setTimeout(() => { if (card) { card.remove(); card = null; current = null; } }, 180); }
  async function showCard(a) {
    const t = new URL(a.href, location.href).searchParams.get('t');
    if (!t || t === current) return;
    const S = await PW.screener().catch(() => null);
    const r = S && S.by[t.toUpperCase()];
    if (!r) return;
    current = t;
    if (card) card.remove();
    const spark = el('div', { style: { height: '54px', marginTop: '8px' } });
    const cell = (label, v) => el('div', null, el('span', { text: label }), el('b', { text: v }));
    card = el('div', { class: 'hovercard', role: 'dialog', 'aria-label': `${r.t} preview` },
      el('div', { class: 'hc-top' }, el('div', null, el('div', { class: 'hc-t' }, r.t, ' ', PW.star(r.t)), el('div', { class: 'hc-n', text: r.n })),
        el('div', null, el('div', { class: 'hc-px', text: '$' + fmt.price(r.price) }), el('div', { class: 'small ' + PW.cls(r.chg), style: { textAlign: 'right', fontWeight: 650 }, text: fmt.signedPct(r.chg) + ' today' }))),
      spark,
      el('div', { class: 'hc-grid' },
        cell(r.type === 'etf' ? 'Assets' : 'Market cap', fmt.big(r.mcap, true)), cell('P/E', fmt.num(r.pe, 1)), cell('YTD', fmt.signedPct(r.pytd, 1)),
        cell('1 year', fmt.signedPct(r.py, 1)), cell('RSI', fmt.num(r.rsi, 0)), cell('From high', fmt.signedPct(r.h52, 0))),
      el('div', { class: 'hc-foot' }, el('span', { text: r.type === 'etf' ? (r.ind || 'ETF') : `${r.sec || ''} · ${(r.ind || '').slice(0, 26)}` }), el('a', { href: 'stock.html?t=' + r.t, text: 'Open →' })));
    card.addEventListener('mouseenter', () => clearTimeout(hideT));
    card.addEventListener('mouseleave', hideCard);
    document.body.append(card);
    const b = a.getBoundingClientRect(), w = 320, h = card.offsetHeight;
    let x = Math.min(innerWidth - w - 10, Math.max(10, b.left));
    let y = b.bottom + 8;
    if (y + h > innerHeight - 10) y = b.top - h - 8;
    card.style.left = x + 'px';
    card.style.top = Math.max(10, y) + 'px';
    const draw = (c) => spark.replaceChildren(PW.spark(c.slice(-126), 290, 52));
    if (sparks[r.t]) draw(sparks[r.t]);
    else PW.hist(r.t).then((h2) => { if (h2 && h2.c) { sparks[r.t] = h2.c; if (current === t) draw(h2.c); } });
  }
  if (matchMedia('(hover: hover)').matches) {
    document.addEventListener('mouseover', (e) => {
      const a = e.target.closest && e.target.closest('a[href*="stock.html?t="]');
      if (!a || a.closest('.map, .hovercard, .palette, .nav, .tape')) return;
      clearTimeout(hideT);
      clearTimeout(showT);
      showT = setTimeout(() => showCard(a), 380);
      a.addEventListener('mouseleave', hideCard, { once: true });
    });
    addEventListener('scroll', () => { if (card) { card.remove(); card = null; current = null; } }, { passive: true });
  }

  // ---------- command bar ----------
  const SIGNALS = [['gainers', 'Top gainers'], ['losers', 'Top losers'], ['active', 'Most active'], ['unusual', 'Unusual volume'], ['highs', 'New 52-week highs'],
    ['lows', 'New 52-week lows'], ['oversold', 'Oversold'], ['overbought', 'Overbought'], ['golden', 'Golden cross'], ['death', 'Death cross'],
    ['value', 'Cheap and profitable'], ['growth', 'Fast growers'], ['dividend', 'Dividend payers'], ['earnings', 'Earnings this week']];
  const SECTORS = ['Technology', 'Healthcare', 'Financial Services', 'Consumer Cyclical', 'Communication Services', 'Industrials', 'Consumer Defensive', 'Energy', 'Utilities', 'Real Estate', 'Basic Materials'];
  const DESC = {
    'index.html': 'The home page', 'brief.html': 'The day as a story', 'desk.html': 'The market desk: panels and a command line', 'portfolio.html': 'Your portfolio hub: holdings, live value, look-through, what if', 'today.html': 'The day in one page', 'screener.html': '8,800 stocks and ETFs, 60+ filters',
    'map.html': 'Heatmaps and the 60-day time-lapse', 'market.html': 'Fear & Greed, breadth, rates, economy', 'calendar.html': 'Earnings, economy, dividends, IPOs',
    'insiders.html': 'Insider buys and sales', 'compare.html': 'Up to eight side by side', 'about.html': 'How it is built',
  };
  let pal = null;
  function openPalette() {
    if (pal) return;
    const input = el('input', { type: 'text', placeholder: 'Jump to a page, stock or action… try “nvda”, “map energy”, “compare aapl msft”', 'aria-label': 'Command', autocomplete: 'off', spellcheck: 'false' });
    const list = el('div', { class: 'p-list', role: 'listbox' });
    const box = el('div', { class: 'palette', role: 'dialog', 'aria-label': 'Command bar' }, input, list,
      el('div', { class: 'p-foot' }, el('span', null, el('kbd', { text: '↑↓' }), ' move'), el('span', null, el('kbd', { text: 'Enter' }), ' open'), el('span', null, el('kbd', { text: 'Esc' }), ' close')));
    pal = el('div', { class: 'palette-back', onclick: (e) => { if (e.target === pal) closePalette(); } }, box);
    document.body.append(pal);
    let items = [], act = 0;
    const run = (it) => { closePalette(); it.go(); };
    async function update() {
      const q = input.value.trim().toLowerCase();
      const out = [];
      const nav = (url) => () => { location.href = url; };
      const cm = q.match(/^(compare|vs)\s+(.+)$/);
      const S = await PW.screener().catch(() => null);
      if (cm && S) {
        const ts = cm[2].toUpperCase().split(/[\s,]+/).filter((x) => S.by[x]).slice(0, 8);
        if (ts.length) out.push({ g: 'Compare', ic: 'compare', title: 'Compare ' + ts.join(', '), sub: 'Performance, risk and key numbers side by side', go: nav('compare.html?t=' + ts.join(',')) });
      }
      const words = q.split(/\s+/).filter(Boolean);
      const match = (text) => words.every((w) => text.toLowerCase().includes(w));
      PW.PAGES.forEach(([href, label]) => { if (!q || match(label + ' ' + (DESC[href] || ''))) out.push({ g: 'Pages', ic: href === 'index.html' ? 'desk' : href.replace('.html', ''), title: label, sub: DESC[href], go: nav(href) }); });
      if (q) {
        SECTORS.forEach((s) => { if (match('map ' + s) || (words[0] === 'map' && s.toLowerCase().startsWith((words[1] || '~')))) out.push({ g: 'Map', ic: 'map', title: 'Map: ' + s, sub: 'S&P 500 ' + s + ', zoomed in', go: nav('map.html?u=sp500&s=' + encodeURIComponent(s)) }); });
        SIGNALS.forEach(([id, label]) => { if (match('screen ' + label) || match(label)) out.push({ g: 'Screener', ic: 'screener', title: 'Screener: ' + label, sub: 'One-click signal', go: nav('screener.html#sig=' + id) }); });
        if (S && !cm) {
          const Q = q.toUpperCase();
          const starts = S.rows.filter((r) => r.t.startsWith(Q)).sort((a, b) => (a.t === Q ? -1 : b.t === Q ? 1 : (b.mcap || 0) - (a.mcap || 0)));
          const named = S.rows.filter((r) => !r.t.startsWith(Q) && (r.n || '').toUpperCase().includes(Q)).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
          starts.concat(named).slice(0, 7).forEach((r) => out.push({ g: 'Stocks and ETFs', ic: 'market', title: `${r.t} · ${r.n}`, sub: `$${fmt.price(r.price)} · ${fmt.signedPct(r.chg)} today · ${r.type === 'etf' ? 'ETF' : r.sec || ''}`, go: nav('stock.html?t=' + r.t) }));
        }
      }
      const actions = [
        { title: 'Ask Claude about this page', sub: 'Copies your portfolio and this page, opens Claude', ic: 'claude', go: () => PW.ask() },
        { title: document.documentElement.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', sub: 'Theme', ic: 'gear', go: () => { const s = PW.settings(); PW.saveSettings({ ...s, theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' }); PW.redraw(); } },
        { title: 'Settings', sub: 'Theme and colorblind-safe colors', ic: 'gear', go: () => PW.openSettings() },
        { title: 'Back up my holdings', sub: 'Download holdings, watchlist and screens as a file', ic: 'shield', go: () => PF.backup() },
        { title: 'Source code on GitHub', sub: 'github.com/akroeger2004/portfolio-watch', ic: 'code', go: () => window.open('https://github.com/akroeger2004/portfolio-watch', '_blank', 'noopener') },
      ];
      actions.forEach((a) => { if (!q || match(a.title + ' ' + a.sub)) out.push({ g: 'Actions', ...a }); });
      items = out.slice(0, 40);
      act = 0;
      let lastG = '';
      list.replaceChildren(...items.flatMap((it, i) => {
        const nodes = [];
        if (it.g !== lastG) { nodes.push(el('div', { class: 'p-group', text: it.g })); lastG = it.g; }
        nodes.push(el('div', { class: 'p-item' + (i === act ? ' on' : ''), role: 'option', 'data-i': String(i), onmousedown: (e) => { e.preventDefault(); run(it); }, onmousemove: () => setAct(i) },
          el('span', { class: 'p-ic' }, PW.icon(it.ic, 16)), el('span', { class: 'p-main' }, el('div', { class: 'p-title', text: it.title }), it.sub ? el('div', { class: 'p-sub', text: it.sub }) : null)));
        return nodes;
      }));
      if (!items.length) list.append(el('div', { class: 'empty', text: 'Nothing matches. Try a ticker, a page name, “map energy” or “compare aapl msft”.' }));
    }
    function setAct(i) {
      act = i;
      list.querySelectorAll('.p-item').forEach((n) => n.classList.toggle('on', +n.dataset.i === act));
      const on = list.querySelector('.p-item.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', update);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (items.length) setAct((act + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length); }
      else if (e.key === 'Enter' && items[act]) { e.preventDefault(); run(items[act]); }
      else if (e.key === 'Escape') closePalette();
    });
    update();
    input.focus();
  }
  function closePalette() { if (pal) { pal.remove(); pal = null; } }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (pal) closePalette(); else openPalette(); }
  });
  PW.openPalette = openPalette;
})();
