/* Calendar: economic releases, earnings (coming and just reported), dividends and IPOs, as a list or a
   month grid, with how your holdings have moved on days like these. Your watchlist counts as yours. */
PW.boot('calendar.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, cal, D] = await Promise.all([PW.screener(), PW.json('calendar.json'), PW.dates()]);
  const today = cal.today;
  const st = await PF.prime(S);
  const v = st && st.v, lt = st && st.lt;
  const rows = v ? v.rows.filter((r) => isNum(r.value)) : [];
  const watch = PW.watch.list().filter((t) => S.by[t]);
  const exposure = new Map(lt ? lt.companies.map((c) => [c.s, c]) : []);
  const yours = (s) => exposure.has(s) || watch.includes(s);
  const H = await PW.hists(rows.map((r) => r.s).concat(['SPY']));
  const notes = [];
  let view = 'list';
  main.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Calendar' }),
    el('div', { class: 'sub', text: 'Economic releases, earnings, dividends and IPOs. Your holdings and watchlist count as yours.' })),
  PW.seg([['list', 'List'], ['month', 'Month']], view, (x) => { view = x; listBox.style.display = x === 'list' ? '' : 'none'; monthBox.style.display = x === 'month' ? '' : 'none'; if (x === 'month') drawMonth(); })));
  const listBox = el('div'), monthBox = el('div', { style: { display: 'none' } });
  main.append(monthBox, listBox);
  const types = cal.types;

  // ---------- economic releases ----------
  const stats = {};
  for (const type of Object.keys(types)) {
    const past = cal.econ.filter((e) => e.type === type && e.date < today).map((e) => e.date);
    stats[type] = { mine: rows.length ? PF.eventMoves(rows, H, D, past) : null, spy: PF.eventMoves([{ s: 'SPY', value: 100 }], H, D, past) };
  }
  const upcoming = cal.econ.filter((e) => e.date >= today && PW.daysBetween(today, e.date) <= 75);
  listBox.append(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Economic releases' }),
    el('span', { class: 'muted small', text: 'Next 10 weeks. Typical swing = average size of the move on past release days (two years of data).' })),
  upcoming.length ? el('div', null, upcoming.map((e) => {
    const t = types[e.type], s = stats[e.type], m = s.mine;
    const days = PW.daysBetween(today, e.date);
    return el('div', { class: 'event' }, dateBox(e.date),
      el('div', null, el('div', { class: 'title' }, t.name, ' ', el('span', { class: 'pill', text: t.time }), ' ',
        el('span', { class: 'pill blue', text: days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days` })),
        el('div', { class: 'muted small', text: t.about }),
        el('div', { class: 'small', style: { marginTop: '4px' } },
          `S&P 500 on the last ${s.spy.n}: moved ${fmt.pct(s.spy.per[0].evAbs, 2)} on average vs ${fmt.pct(s.spy.per[0].normalAbs, 2)} on other days.`,
          m && m.n ? ` Your holdings: up on ${m.up} of ${m.n} days, best ${fmt.signedMoney(m.best, 0)}, worst ${fmt.signedMoney(m.worst, 0)}.` : '')),
      el('div', { class: 'impact' }, m && m.n ? [el('b', { text: '±' + fmt.money(m.avgAbs, 0) }), el('div', { class: 'muted small', text: `your typical swing (${fmt.num(m.ratio, 1)}× a normal day)` })] : null));
  })) : el('div', { class: 'empty', text: 'No releases scheduled in the next ten weeks.' })));
  notes.push('Upcoming economic releases: ' + upcoming.slice(0, 8).map((e) => `${types[e.type].short} ${e.date}` +
    (stats[e.type].mine && stats[e.type].mine.n ? ` (my typical swing ±${fmt.money(stats[e.type].mine.avgAbs, 0)})` : '')).join('; ') + '.');

  if (rows.length) {
    const trows = rows.map((r) => {
      const o = { s: r.s, value: r.value };
      for (const type of Object.keys(types)) {
        const p = stats[type].mine.per.find((x) => x.s === r.s);
        o[type] = p && p.evAbs; o[type + 'x'] = p && p.ratio; o.normal = p && p.normalAbs;
      }
      return o;
    });
    listBox.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'How much each holding moves on release days' }),
      el('span', { class: 'muted small', text: '2.0× means it moves twice as much as on an ordinary day' })),
    PW.table([{ key: 's', label: 'Holding', fmt: (r) => PW.tickerLink(r.s) }, { key: 'value', label: 'Value', num: true, fmt: (r) => fmt.money(r.value, 0) }]
      .concat(Object.keys(types).map((type) => ({ key: type, label: types[type].short + ' day', num: true,
        fmt: (r) => (isNum(r[type]) ? el('span', null, fmt.pct(r[type], 2), el('span', { class: 'muted small', text: ` ${fmt.num(r[type + 'x'], 1)}×` })) : '–') })))
      .concat([{ key: 'normal', label: 'Normal day', num: true, fmt: (r) => fmt.pct(r.normal, 2) }]), trows, { sort: 'value' })));
  }

  let earnSoon = [];
  // ---------- earnings coming up that touch your money ----------
  const reportBy = {};
  cal.earnings.forEach(([s, d, w, est, n, q]) => { if (d >= today && !reportBy[s]) reportBy[s] = { s, d, w, est, n, q }; });
  {
    const list = Object.values(reportBy).filter((x) => yours(x.s)).map((x) => ({ ...x, c: exposure.get(x.s) || { value: 0, via: { watchlist: 0 } } }))
      .sort((a, b) => a.d.localeCompare(b.d) || b.c.value - a.c.value).slice(0, 150);
    const H2 = await PW.hists(list.map((x) => x.s));
    list.forEach((x) => {
      const moves = PF.earningsMoves(H2[x.s], D, today);
      x.typ = PF.typicalMove(moves);
      x.impact = isNum(x.typ) ? (x.c.value * x.typ) / 100 : null;
      x.last = moves.slice(-4);
    });
    let minExp = 10;
    const box = el('div');
    listBox.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings coming up that touch your money' }),
      el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Next six weeks: companies you own directly, through your ETFs, or watch' }),
        PW.seg([[10, '$10+ of yours'], [0, 'All']], minExp, (x) => { minExp = x; draw(); }))), box));
    earnSoon = list;
    const draw = () => box.replaceChildren(PW.table([
      { key: 'd', label: 'Date', fmt: (x) => `${fmt.date(x.d)} ${fmt.weekday(x.d)}` },
      { key: 'w', label: 'When', fmt: (x) => (x.w === 'amc' ? 'After close' : x.w === 'bmo' ? 'Before open' : '–') },
      { key: 's', label: 'Company', fmt: (x) => el('span', null, PW.tickerLink(x.s), ' ', el('span', { class: 'muted', text: (S.by[x.s] ? S.by[x.s].n : '').slice(0, 28) })) },
      { key: 'value', label: 'Your money in it', num: true, sort: (x) => x.c.value, fmt: (x) => (x.c.value ? fmt.money(x.c.value) : el('span', { class: 'pill', text: 'watching' })) },
      { key: 'via', label: 'Through', nosort: true, fmt: (x) => Object.keys(x.c.via).join(', ') },
      { key: 'last', label: 'Last 4 reactions', nosort: true, fmt: (x) => el('span', null, x.last.map((m) => el('span', { class: PW.cls(m.r), style: { marginRight: '6px' }, text: fmt.signedPct(m.r, 0) }))) },
      { key: 'typ', label: 'Typical move', num: true, fmt: (x) => (isNum(x.typ) ? '±' + fmt.pct(x.typ, 1) : '–') },
      { key: 'impact', label: 'For you', num: true, fmt: (x) => (isNum(x.impact) && x.impact ? '±' + fmt.money(x.impact) : '–') },
      { key: 'est', label: 'EPS estimate', num: true, fmt: (x) => fmt.num(x.est) },
    ], list.filter((x) => x.c.value >= minExp || x.c.via.direct || watch.includes(x.s)), { sort: 'd', asc: true, empty: 'None of your companies report in the next six weeks.' }));
    draw();
    notes.push('Earnings touching my money: ' + list.slice(0, 12).map((x) => `${x.s} ${x.d} (${fmt.money(x.c.value, 0)}, typical move ±${fmt.pct(x.typ, 1)})`).join('; ') + '.');
  }

  // ---------- earnings just reported ----------
  {
    let scope = yoursCount() ? 'mine' : 'sp';
    const box = el('div');
    listBox.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings results' }),
      el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Last 75 days: EPS against the estimate, and how the stock moved' }),
        PW.seg([['mine', 'Yours'], ['sp', 'S&P 500'], ['big', 'Over $2B']], scope, (x) => { scope = x; draw(); }))), box));
    function draw() {
      const list = cal.results.map(([s, d, w, eps, est, surprise, move]) => ({ s, d, w, eps, est, surprise, move, r: S.by[s] }))
        .filter((x) => x.r && (scope === 'mine' ? yours(x.s) : scope === 'sp' ? (x.r.idx || '').includes('S') : x.r.mcap >= 2e9));
      box.replaceChildren(PW.table([
        { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) },
        { key: 's', label: 'Company', fmt: (x) => el('span', null, PW.tickerLink(x.s), ' ', el('span', { class: 'muted small', text: (x.r.n || '').slice(0, 28) })) },
        { key: 'res', label: 'Result', sort: (x) => x.surprise, fmt: (x) => (isNum(x.surprise) ? el('span', { class: 'pill ' + (x.surprise >= 0 ? 'up' : 'down'), text: x.surprise >= 0 ? 'Beat' : 'Missed' }) : '–') },
        { key: 'eps', label: 'EPS', num: true, fmt: (x) => fmt.num(x.eps) }, { key: 'est', label: 'Estimate', num: true, fmt: (x) => fmt.num(x.est) },
        { key: 'surprise', label: 'Surprise', num: true, fmt: (x) => signed(x.surprise, fmt.signedPct, 1) },
        { key: 'move', label: 'Stock move', num: true, fmt: (x) => signed(x.move, fmt.signedPct, 1) },
      ], list, { sort: 'd', limit: 120, maxHeight: '520px', empty: scope === 'mine' ? 'None of your companies reported in the last 75 days.' : 'No reports.' }));
    }
    draw();
  }
  function yoursCount() { return cal.results.filter(([s]) => yours(s)).length; }

  // ---------- dividends ----------
  {
    const box = el('section', { class: 'card section' });
    listBox.append(box);
    const mineDiv = [...new Set(rows.map((r) => r.s).concat(watch))].map((s) => S.by[s]).filter(Boolean);
    const Hd = await PW.hists(mineDiv.map((r) => r.t));
    const shares = Object.fromEntries(rows.map((r) => [r.s, r.sh]));
    const yearAgo = PW.addDays(today, -365);
    const drows = mineDiv.map((r) => {
      const hist = ((Hd[r.t] && Hd[r.t].d) || []).filter(([ex]) => ex <= today);
      const last = hist[hist.length - 1];
      const ttm = hist.filter(([ex]) => ex > yearAgo).reduce((a, [, amt]) => a + (amt || 0), 0);
      const next = (cal.dividends || []).find(([s, ex]) => s === r.t && ex >= today);
      const yearly = ttm > 0 ? ttm : isNum(r.divrate) ? r.divrate : (r.divy || r.yld || 0) * r.price / 100;
      const sh = shares[r.t] || 0;
      return { s: r.t, r, sh, last, next, yearly, yearlyYou: sh * yearly, payNext: next && sh ? next[2] * sh : null, yieldPct: r.price ? (yearly / r.price) * 100 : null, counted: ttm > 0 };
    }).filter((x) => x.yearly > 0 || x.next);
    const total = drows.reduce((a, x) => a + (x.yearlyYou || 0), 0);
    box.append(el('div', { class: 'card-head' }, el('h2', { text: 'Your dividends' }),
      el('span', { class: 'muted small', text: total ? `About ${fmt.money(total)} a year from what you hold now` : 'Dividends for your holdings and watchlist' })),
    drows.length ? PW.table([
      { key: 's', label: 'Symbol', fmt: (x) => PW.tickerLink(x.s) },
      { key: 'sh', label: 'Your shares', num: true, fmt: (x) => (x.sh ? fmt.num(x.sh, 3) : el('span', { class: 'pill', text: 'watching' })) },
      { key: 'yieldPct', label: 'Yield', num: true, fmt: (x) => fmt.pct(x.yieldPct, 2) },
      { key: 'last', label: 'Last ex-date', sort: (x) => x.last && x.last[0], fmt: (x) => (x.last ? `${fmt.date(x.last[0])} · $${fmt.num(x.last[1], 4)}` : '–') },
      { key: 'next', label: 'Next ex-date', sort: (x) => x.next && x.next[1], fmt: (x) => (x.next ? el('b', { text: `${fmt.date(x.next[1])} · $${fmt.num(x.next[2], 4)}` }) : el('span', { class: 'faint', text: 'not announced' })) },
      { key: 'payNext', label: 'Your next payment', num: true, fmt: (x) => (isNum(x.payNext) ? fmt.money(x.payNext) : '–') },
      { key: 'yearly', label: 'Per share a year', num: true, fmt: (x) => '$' + fmt.num(x.yearly, 2) + (x.counted ? '' : '*') },
      { key: 'yearlyYou', label: 'You, a year', num: true, fmt: (x) => (x.sh ? fmt.money(x.yearlyYou) : '–') },
    ], drows, { sort: 'yearlyYou' }) : el('div', { class: 'empty', text: 'None of your holdings or watchlist pay a dividend in the data.' }),
    el('div', { class: 'note', text: 'Per share a year adds up the dividends that went ex in the last 12 months; * means it is estimated from the yield instead. To get a dividend you must own the shares before the ex-dividend date.' }));
    if (total) notes.push(`My dividends: about ${fmt.money(total)} a year; ` + drows.map((x) => `${x.s} ${fmt.money(x.yearlyYou)}${x.next ? ', next ex-date ' + x.next[1] : ''}`).join('; ') + '.');
  }

  // ---------- IPOs ----------
  {
    const ipos = cal.ipos || [];
    listBox.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'IPOs' }),
      el('span', { class: 'muted small', text: 'Priced, expected and filed, from Nasdaq’s IPO calendar (last month to next month)' })),
    PW.table([
      { key: 'date', label: 'Date', fmt: (x) => (x.date ? fmt.date(x.date) : '–') },
      { key: 'status', label: 'Status', fmt: (x) => el('span', { class: 'pill ' + (x.status === 'priced' ? 'up' : x.status === 'upcoming' ? 'blue' : ''), text: x.status }) },
      { key: 's', label: 'Symbol', fmt: (x) => (S.by[x.s] ? PW.tickerLink(x.s) : x.s || '–') },
      { key: 'name', label: 'Company', cls: 'name' }, { key: 'exch', label: 'Exchange', cls: 'muted' },
      { key: 'price', label: 'Price', num: true }, { key: 'shares', label: 'Shares', num: true, fmt: (x) => fmt.big(x.shares) },
      { key: 'value', label: 'Raising', num: true, fmt: (x) => fmt.big(x.value, true) },
      { key: 'now', label: 'Trading at', num: true, sort: (x) => S.by[x.s] && S.by[x.s].price, fmt: (x) => (S.by[x.s] ? fmt.price(S.by[x.s].price) : '–') },
    ], ipos, { sort: 'date', empty: 'No IPOs in this window.' })));
  }

  // ---------- all earnings, next two weeks ----------
  {
    let scope = 'sp';
    const allBox = el('div');
    listBox.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'All earnings, next two weeks' }),
      PW.seg([['sp', 'S&P 500'], ['big', 'Over $2B'], ['all', 'All']], scope, (x) => { scope = x; drawAll(); })), allBox));
    function drawAll() {
      const end = PW.addDays(today, 14);
      const list = cal.earnings.filter(([s, d]) => d >= today && d <= end && S.by[s] && (scope === 'all' || (scope === 'sp' ? (S.by[s].idx || '').includes('S') : S.by[s].mcap >= 2e9)));
      const byDay = new Map();
      list.forEach((x) => { const a = byDay.get(x[1]) || []; a.push(x); byDay.set(x[1], a); });
      allBox.replaceChildren(byDay.size ? el('div', null, [...byDay.entries()].map(([d, arr]) => el('div', { class: 'event' }, dateBox(d),
        el('div', { class: 'chips' }, arr.sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).map(([s, , w]) => el('a', {
          class: 'chip' + (yours(s) ? ' on' : ''), href: 'stock.html?t=' + s, title: `${S.by[s].n} · ${fmt.big(S.by[s].mcap, true)}${w ? ' · ' + (w === 'amc' ? 'after close' : 'before open') : ''}`,
        }, s, w ? el('span', { class: 'faint', text: w === 'amc' ? ' ☾' : ' ☀' }) : null))),
        el('div', { class: 'impact muted small', text: `${arr.length} report${arr.length === 1 ? '' : 's'}` })))) : el('div', { class: 'empty', text: 'No reports in this group.' }));
    }
    drawAll();
  }

  // ---------- past release days ----------
  {
    const recent = cal.econ.filter((e) => e.date < today).slice(-16).reverse();
    const ix = new Map(D.map((d, i) => [d, i]));
    const move = (sym, d) => { const c = H[sym] && H[sym].c, i = ix.get(d); return c && i > 0 && isNum(c[i]) && isNum(c[i - 1]) ? (c[i] / c[i - 1] - 1) * 100 : null; };
    const mineMove = (d) => { let m = 0, any = false; rows.forEach((r) => { const x = move(r.s, d); if (isNum(x)) { m += (r.value * x) / 100; any = true; } }); return any ? m : null; };
    listBox.append(el('section', { class: 'card section' }, el('h2', { text: 'Recent release days' }), PW.table([
      { key: 'date', label: 'Date', fmt: (e) => fmt.dateLong(e.date) }, { key: 'type', label: 'Release', fmt: (e) => types[e.type].name },
      { key: 'spy', label: 'S&P 500 (SPY)', num: true, sort: (e) => move('SPY', e.date), fmt: (e) => signed(move('SPY', e.date)) },
    ].concat(rows.length ? [{ key: 'mine', label: 'Your holdings', num: true, sort: (e) => mineMove(e.date), fmt: (e) => signed(mineMove(e.date), fmt.signedMoney) }] : []), recent)));
  }

  // ---------- month grid ----------
  let monthStart = today.slice(0, 7) + '-01';
  function drawMonth() {
    const first = new Date(monthStart + 'T12:00:00');
    const label = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const start = new Date(first); start.setDate(1 - first.getDay());
    const events = {};
    const add = (d, node) => { (events[d] = events[d] || []).push(node); };
    cal.econ.forEach((e) => add(e.date, { kind: 'econ', text: types[e.type].short, title: types[e.type].name + ' ' + types[e.type].time }));
    const big = (s) => S.by[s] && ((S.by[s].idx || '').includes('S') && S.by[s].mcap >= 1e11);
    cal.earnings.forEach(([s, d, w]) => { if (yours(s) || big(s)) add(d, { kind: 'earn', text: s + (w === 'amc' ? ' ☾' : w === 'bmo' ? ' ☀' : ''), title: `${S.by[s] ? S.by[s].n : s} earnings`, s, mine: yours(s) }); });
    cal.results.forEach(([s, d, w, eps, est, surprise]) => { if (yours(s) || big(s)) add(d, { kind: 'earn', text: s + (isNum(surprise) ? (surprise >= 0 ? ' ✓' : ' ✗') : ''), title: `${s} reported${isNum(surprise) ? ': ' + (surprise >= 0 ? 'beat by ' : 'missed by ') + fmt.pct(Math.abs(surprise), 1) : ''}`, s, mine: yours(s) }); });
    (cal.dividends || []).forEach(([s, ex, amt]) => { if (yours(s)) add(ex, { kind: 'div', text: s + ' ex-div', title: `${s} ex-dividend $${fmt.num(amt, 4)}`, s }); });
    (cal.ipos || []).forEach((x) => { if (x.date) add(x.date, { kind: 'ipo', text: 'IPO ' + (x.s || x.name.slice(0, 10)), title: `${x.name} (${x.status})` }); });
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const evs = (events[iso] || []).sort((a, b) => (a.kind !== 'econ') - (b.kind !== 'econ') || (b.mine === true) - (a.mine === true));
      const shown = evs.slice(0, 5);
      cells.push(el('div', { class: 'day' + (iso.slice(0, 7) !== monthStart.slice(0, 7) ? ' other' : '') + (iso === today ? ' today' : '') },
        el('div', { class: 'dn', text: String(d.getDate()) }),
        shown.map((x) => (x.s ? el('a', { class: 'ev ' + x.kind, href: 'stock.html?t=' + x.s, title: x.title, style: x.mine ? { fontWeight: '700' } : null, text: x.text }) : el('span', { class: 'ev ' + x.kind, title: x.title, text: x.text }))),
        evs.length > 5 ? el('span', { class: 'faint small', text: `+${evs.length - 5} more` }) : null));
    }
    const shift = (k) => { const d = new Date(monthStart + 'T12:00:00'); d.setMonth(d.getMonth() + k); monthStart = d.toISOString().slice(0, 7) + '-01'; drawMonth(); };
    monthBox.replaceChildren(el('section', { class: 'card' }, el('div', { class: 'card-head' },
      el('div', { class: 'row' }, el('button', { class: 'btn small', type: 'button', onclick: () => shift(-1) }, '‹'), el('h2', { text: label }), el('button', { class: 'btn small', type: 'button', onclick: () => shift(1) }, '›'),
        el('button', { class: 'btn small ghost', type: 'button', onclick: () => { monthStart = today.slice(0, 7) + '-01'; drawMonth(); } }, 'Today')),
      el('span', { class: 'small' }, el('span', { class: 'ev econ', style: { display: 'inline', padding: '1px 5px', borderRadius: '4px' }, text: 'Economy' }), ' ',
        el('span', { class: 'ev earn', style: { display: 'inline', padding: '1px 5px', borderRadius: '4px', background: 'var(--accent-soft)', color: 'var(--accent)' }, text: 'Earnings (bold = yours; others are $100B+ S&P 500)' }), ' ',
        el('span', { style: { display: 'inline', padding: '1px 5px', borderRadius: '4px', background: 'var(--good-soft)', color: 'var(--up)' }, text: 'Your ex-dividend dates' }), ' ☀ before open · ☾ after close · ✓ beat · ✗ missed')),
    el('div', { class: 'month' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => el('div', { class: 'dow', text: x })), cells)));
  }

  // ---------- countdowns to what is next, sized by your typical swing ----------
  {
    const etInstant = (iso, hh, mm) => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' }).formatToParts(new Date(iso + 'T12:00:00Z'));
      const off = parseInt(((parts.find((x) => x.type === 'timeZoneName') || {}).value || 'GMT-5').replace('GMT', ''), 10) || -5;
      return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), hh - off, mm));
    };
    const cards = [];
    const seenType = new Set();
    upcoming.forEach((e) => {
      if (seenType.has(e.type) || cards.length >= 3) return;
      seenType.add(e.type);
      const [hh, mm] = e.type === 'fomc' ? [14, 0] : [8, 30];
      const m = stats[e.type].mine;
      cards.push({ what: types[e.type].name, when: etInstant(e.date, hh, mm), swing: m && m.n ? m.avgAbs : null, sub: types[e.type].time });
    });
    earnSoon.filter((x) => isNum(x.impact) && x.impact > 0).sort((a, b) => b.impact - a.impact).slice(0, 3)
      .forEach((x) => cards.push({ what: `${x.s} earnings`, when: etInstant(x.d, x.w === 'amc' ? 16 : x.w === 'bmo' ? 8 : 9, x.w === 'amc' ? 5 : x.w === 'bmo' ? 0 : 30), swing: x.impact, sub: x.w === 'amc' ? 'after the close' : x.w === 'bmo' ? 'before the open' : 'time not confirmed', href: 'stock.html?t=' + x.s }));
    cards.sort((a, b) => a.when - b.when);
    const maxSwing = Math.max(1, ...cards.map((c) => c.swing || 0));
    const nodes = cards.map((c) => {
      const clock = el('div', { class: 'clock' });
      const node = el(c.href ? 'a' : 'div', { class: 'countdown', href: c.href || null, style: c.href ? { textDecoration: 'none' } : null },
        el('div', { class: 'what', text: c.what }),
        el('div', { class: 'when', text: c.when.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · ' + c.sub }),
        clock,
        el('div', { class: 'swing', text: isNum(c.swing) ? `Typical swing for you: ±${fmt.money(c.swing, 0)}` : 'Add holdings to see your typical swing' }),
        el('div', { class: 'bar' }, el('i', { style: { width: (isNum(c.swing) ? Math.max(6, (c.swing / maxSwing) * 100) : 4) + '%' } })));
      node._tick = () => {
        let ms = c.when - Date.now();
        if (ms < 0) { clock.textContent = 'Now'; return; }
        const d = Math.floor(ms / 864e5); ms -= d * 864e5;
        const h = Math.floor(ms / 36e5); ms -= h * 36e5;
        const mi = Math.floor(ms / 6e4); ms -= mi * 6e4;
        const se = Math.floor(ms / 1e3);
        clock.replaceChildren(String(d), el('small', { text: 'd' }), String(h).padStart(2, '0'), el('small', { text: 'h' }), String(mi).padStart(2, '0'), el('small', { text: 'm' }), String(se).padStart(2, '0'), el('small', { text: 's' }));
      };
      node._tick();
      return node;
    });
    if (nodes.length) {
      listBox.prepend(el('section', { class: 'section', style: { marginTop: '0', marginBottom: '16px' } },
        el('div', { class: 'card-head' }, el('h2', { text: 'Counting down' }), el('span', { class: 'muted small', text: 'The next big moments for your money, in your local time. Bars compare how much each usually moves you.' })),
        el('div', { class: 'countdowns' }, nodes)));
      setInterval(() => nodes.forEach((n) => n._tick()), 1000);
    }
  }

  PW.claude.page = () => 'I am on the Calendar page.\n' + notes.join('\n');

  function dateBox(iso) {
    return el('div', { class: 'date' }, el('div', { class: 'm', text: fmt.date(iso, { month: 'short' }) }),
      el('div', { class: 'd', text: fmt.date(iso, { day: 'numeric' }) }), el('div', { class: 'w', text: fmt.weekday(iso) }));
  }

  // ---------- the overview header ----------
  {
    const held = new Set(((PF.load() || {}).positions || []).map((p) => p.s));
    const econ = cal.econ.filter((e) => e.date >= cal.today && types[e.type]), next = econ[0];
    const wk = PW.addDays(cal.today, 7), mo = PW.addDays(cal.today, 30);
    const spEarn = cal.earnings.filter(([s, d]) => d >= cal.today && d <= wk && S.by[s] && (S.by[s].idx || '').includes('S')).length;
    const myEarn = cal.earnings.filter(([s, d]) => d >= cal.today && d <= mo && held.has(s));
    const myDiv = (cal.dividends || []).filter(([s, ex]) => ex >= cal.today && ex <= mo && held.has(s));
    const head = main.querySelector('.page-head');
    if (head && next) head.after(PW.pageOverview({ eyebrow: 'WHAT IS COMING UP',
      title: `Next: ${types[next.type].name}, ${PW.daysBetween(cal.today, next.date) === 0 ? 'today' : `in ${PW.daysBetween(cal.today, next.date)} days`}.`,
      deck: `${fmt.weekday(next.date)} ${fmt.dateLong(next.date)}. Economic releases, earnings, dividends and IPOs, with your holdings marked as yours.`,
      stats: [['Releases', String(econ.filter((e) => e.date <= mo).length), 'next 30 days'], ['S&P 500 reports', String(spEarn), 'next 7 days'],
        held.size ? ['Your earnings', String(myEarn.length), myEarn.length ? myEarn.slice(0, 3).map((x) => x[0]).join(', ') : 'next 30 days'] : null,
        held.size ? ['Your ex-dividends', String(myDiv.length), myDiv.length ? myDiv.slice(0, 3).map((x) => x[0]).join(', ') : 'next 30 days'] : null,
        ['IPOs', String((cal.ipos || []).filter((x) => (x.date || x[1] || '') >= cal.today).length), 'on the calendar']] }));
  }
});
