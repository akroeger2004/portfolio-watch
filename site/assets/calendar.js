/* Calendar: economic releases and earnings, with how your holdings have moved on such days. */
PW.boot('calendar.html', async (main) => {
  const { el, fmt, isNum, signed } = PW;
  const [S, cal, D] = await Promise.all([PW.screener(), PW.json('calendar.json'), PW.dates()]);
  const today = cal.today;
  const st = await PF.prime(S);
  const v = st && st.v, lt = st && st.lt;
  const rows = v ? v.rows.filter((r) => isNum(r.value)) : [];
  const H = await PW.hists(rows.map((r) => r.s).concat(['SPY']));
  main.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Calendar' }),
    el('div', { class: 'sub', text: v ? 'Economic releases and earnings, with how your current holdings moved on past days like them.' : 'Economic releases and earnings. Add your holdings on the Portfolio page to see what they mean for you.' }))));
  const notes = [];

  // ---------- economic releases ----------
  const types = cal.types;
  const pastOf = (type) => cal.econ.filter((e) => e.type === type && e.date < today).map((e) => e.date);
  const stats = {};
  for (const type of Object.keys(types)) {
    const past = pastOf(type);
    stats[type] = {
      mine: rows.length ? PF.eventMoves(rows, H, D, past) : null,
      spy: PF.eventMoves([{ s: 'SPY', value: 100 }], H, D, past),
    };
  }
  const upcoming = cal.econ.filter((e) => e.date >= today && PW.daysBetween(today, e.date) <= 75);
  const econCard = el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Economic releases' }),
    el('span', { class: 'muted small', text: 'Next 10 weeks. Typical swing = average size of the move on past release days (two years of data).' })));
  econCard.append(upcoming.length ? el('div', null, upcoming.map((e) => {
    const t = types[e.type], s = stats[e.type];
    const days = PW.daysBetween(today, e.date);
    const m = s.mine;
    return el('div', { class: 'event' }, dateBox(e.date),
      el('div', null, el('div', { class: 'title' }, t.name, ' ', el('span', { class: 'pill', text: t.time }), ' ',
        el('span', { class: 'pill blue', text: days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days` })),
        el('div', { class: 'muted small', text: t.about }),
        el('div', { class: 'small', style: { marginTop: '4px' } },
          `S&P 500 on the last ${s.spy.n}: moved ${fmt.pct(s.spy.per[0].evAbs, 2)} on average vs ${fmt.pct(s.spy.per[0].normalAbs, 2)} on other days.`,
          m && m.n ? ` Your holdings: up on ${m.up} of ${m.n} days, best ${fmt.signedMoney(m.best, 0)}, worst ${fmt.signedMoney(m.worst, 0)}.` : '')),
      el('div', { class: 'impact' }, m && m.n ? [el('b', { text: '±' + fmt.money(m.avgAbs, 0) }), el('div', { class: 'muted small', text: `your typical swing (${fmt.num(m.ratio, 1)}× a normal day)` })] : null));
  })) : el('div', { class: 'empty', text: 'No releases scheduled in the next ten weeks.' }));
  main.append(econCard);
  notes.push('Upcoming economic releases: ' + upcoming.slice(0, 8).map((e) => `${types[e.type].short} ${e.date}` +
    (stats[e.type].mine && stats[e.type].mine.n ? ` (my holdings' typical swing ±${fmt.money(stats[e.type].mine.avgAbs, 0)})` : '')).join('; ') + '.');

  // which holdings react most to each release
  if (rows.length) {
    const tcols = [{ key: 's', label: 'Holding', fmt: (r) => PW.tickerLink(r.s) }, { key: 'value', label: 'Value', num: true, fmt: (r) => fmt.money(r.value, 0) }]
      .concat(Object.keys(types).map((type) => ({ key: type, label: types[type].short + ' day', num: true, sort: (r) => r[type],
        title: 'Average move on release days, and how that compares with a normal day',
        fmt: (r) => (isNum(r[type]) ? el('span', null, fmt.pct(r[type], 2), el('span', { class: 'muted small', text: ` ${fmt.num(r[type + 'x'], 1)}×` })) : '–') })))
      .concat([{ key: 'normal', label: 'Normal day', num: true, fmt: (r) => fmt.pct(r.normal, 2) }]);
    const trows = rows.map((r) => {
      const o = { s: r.s, value: r.value };
      for (const type of Object.keys(types)) {
        const p = stats[type].mine.per.find((x) => x.s === r.s);
        o[type] = p && p.evAbs; o[type + 'x'] = p && p.ratio; o.normal = p && p.normalAbs;
      }
      return o;
    });
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'How much each holding moves on release days' }),
      el('span', { class: 'muted small', text: '2.0× means it moves twice as much as on an ordinary day' })), PW.table(tcols, trows, { sort: 'value' })));
  }

  // ---------- earnings that touch your money ----------
  const reports = cal.earnings.filter(([, d]) => d >= today);
  const reportBy = {};
  reports.forEach(([s, d, w, est, n, q]) => { if (!reportBy[s]) reportBy[s] = { s, d, w, est, n, q }; });
  if (lt) {
    const exposure = new Map(lt.companies.map((c) => [c.s, c]));
    const allMine = Object.values(reportBy).filter((x) => exposure.has(x.s) && exposure.get(x.s).value >= 1)
      .map((x) => ({ ...x, c: exposure.get(x.s) })).sort((a, b) => a.d.localeCompare(b.d) || b.c.value - a.c.value).slice(0, 120);
    const mineList = allMine;
    const H2 = await PW.hists(mineList.map((x) => x.s));
    mineList.forEach((x) => {
      const moves = PF.earningsMoves(H2[x.s], D, today);
      x.typ = PF.typicalMove(moves);
      x.impact = isNum(x.typ) ? (x.c.value * x.typ) / 100 : null;
      x.nMoves = Math.min(8, moves.length);
    });
    let minExp = 10;
    const earnBox = el('div');
    main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'Earnings that touch your money' }),
      el('div', { class: 'row' }, el('span', { class: 'muted small', text: 'Companies you own directly or through your ETFs, next six weeks' }),
        PW.seg([[10, '$10+ of yours'], [1, 'All']], minExp, (x) => { minExp = x; drawEarn(); }))), earnBox));
    const drawEarn = () => earnBox.replaceChildren(PW.table([
      { key: 'd', label: 'Date', fmt: (x) => `${fmt.date(x.d)} ${fmt.weekday(x.d)}` },
      { key: 'w', label: 'When', fmt: (x) => (x.w === 'amc' ? 'After close' : x.w === 'bmo' ? 'Before open' : '–') },
      { key: 's', label: 'Company', fmt: (x) => el('span', null, PW.tickerLink(x.s), ' ', el('span', { class: 'muted', text: S.by[x.s] ? S.by[x.s].n : '' })) },
      { key: 'value', label: 'Your money in it', num: true, sort: (x) => x.c.value, fmt: (x) => fmt.money(x.c.value) },
      { key: 'via', label: 'Through', nosort: true, fmt: (x) => Object.keys(x.c.via).join(', ') },
      { key: 'typ', label: 'Typical move', num: true, title: 'Average size of the stock’s move after its last 8 reports', fmt: (x) => (isNum(x.typ) ? '±' + fmt.pct(x.typ, 1) : '–') },
      { key: 'impact', label: 'For you', num: true, fmt: (x) => (isNum(x.impact) ? '±' + fmt.money(x.impact) : '–') },
      { key: 'est', label: 'EPS estimate', num: true, fmt: (x) => fmt.num(x.est) },
    ], mineList.filter((x) => x.c.value >= minExp || x.c.via.direct), { sort: 'd', asc: true, empty: 'None of your companies report in the next six weeks.' }));
    drawEarn();
    notes.push('Earnings touching my money: ' + mineList.slice(0, 12).map((x) => `${x.s} ${x.d} (${fmt.money(x.c.value, 0)} exposure, typical move ±${fmt.pct(x.typ, 1)})`).join('; ') + '.');
  }

  // ---------- all earnings ----------
  let scope = 'sp';
  const allBox = el('div');
  main.append(el('section', { class: 'card section' }, el('div', { class: 'card-head' }, el('h2', { text: 'All earnings, next two weeks' }),
    PW.seg([['sp', 'S&P 500'], ['big', 'Over $2B'], ['all', 'All']], scope, (x) => { scope = x; drawAll(); })), allBox));
  function drawAll() {
    const end = PW.addDays(today, 14);
    const list = reports.filter(([s, d]) => d <= end && S.by[s] && (scope === 'all' || (scope === 'sp' ? (S.by[s].idx || '').includes('S') : S.by[s].mcap >= 2e9)));
    const byDay = new Map();
    list.forEach((x) => { const a = byDay.get(x[1]) || []; a.push(x); byDay.set(x[1], a); });
    allBox.replaceChildren(byDay.size ? el('div', null, [...byDay.entries()].map(([d, arr]) => el('div', { class: 'event' }, dateBox(d),
      el('div', { class: 'chips' }, arr.sort((a, b) => (S.by[b[0]].mcap || 0) - (S.by[a[0]].mcap || 0)).map(([s, , w]) => el('a', {
        class: 'chip', href: 'stock.html?t=' + s, title: `${S.by[s].n} · ${fmt.big(S.by[s].mcap, true)}${w ? ' · ' + (w === 'amc' ? 'after close' : 'before open') : ''}`,
      }, s, w ? el('span', { class: 'faint', text: w === 'amc' ? ' ☾' : ' ☀' }) : null))),
      el('div', { class: 'impact muted small', text: `${arr.length} report${arr.length === 1 ? '' : 's'}` })))) : el('div', { class: 'empty', text: 'No reports in this group.' }));
  }
  drawAll();

  // ---------- past releases ----------
  const pastCard = el('section', { class: 'card section' }, el('h2', { text: 'Recent release days' }));
  const recent = cal.econ.filter((e) => e.date < today).slice(-16).reverse();
  const ix = new Map(D.map((d, i) => [d, i]));
  const move = (sym, d) => { const c = H[sym] && H[sym].c, i = ix.get(d); return c && i > 0 && isNum(c[i]) && isNum(c[i - 1]) ? (c[i] / c[i - 1] - 1) * 100 : null; };
  pastCard.append(PW.table([
    { key: 'date', label: 'Date', fmt: (e) => fmt.dateLong(e.date) }, { key: 'type', label: 'Release', fmt: (e) => types[e.type].name },
    { key: 'spy', label: 'S&P 500 (SPY)', num: true, sort: (e) => move('SPY', e.date), fmt: (e) => signed(move('SPY', e.date)) },
  ].concat(rows.length ? [{ key: 'mine', label: 'Your holdings', num: true, sort: (e) => mineMove(e.date), fmt: (e) => signed(mineMove(e.date), fmt.signedMoney) }] : []), recent));
  main.append(pastCard);
  function mineMove(d) {
    let m = 0, any = false;
    rows.forEach((r) => { const x = move(r.s, d); if (isNum(x)) { m += (r.value * x) / 100; any = true; } });
    return any ? m : null;
  }

  PW.claude.page = () => 'I am on the Calendar page.\n' + notes.join('\n');

  function dateBox(iso) {
    return el('div', { class: 'date' }, el('div', { class: 'm', text: fmt.date(iso, { month: 'short' }) }),
      el('div', { class: 'd', text: fmt.date(iso, { day: 'numeric' }) }), el('div', { class: 'w', text: fmt.weekday(iso) }));
  }
});
