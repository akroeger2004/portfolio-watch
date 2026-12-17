/* Portfolio engine: your holdings (kept only in this browser), their value, what the ETFs hold,
   the portfolio's history, how it moves on event days, and the checks on the Portfolio page. */
const PF = (() => {
  'use strict';
  const { fmt, isNum } = PW;
  const KEY = 'pw.portfolio';
  const SP500_FUNDS = ['SPY', 'VOO', 'IVV', 'SPLG', 'SPYM'];
  const NDX_FUNDS = ['QQQ', 'QQQM'];
  const SECTOR_KEYS = {
    realestate: 'Real Estate', consumer_cyclical: 'Consumer Cyclical', basic_materials: 'Basic Materials',
    consumer_defensive: 'Consumer Defensive', technology: 'Technology', communication_services: 'Communication Services',
    financial_services: 'Financial Services', utilities: 'Utilities', industrials: 'Industrials', energy: 'Energy', healthcare: 'Healthcare',
  };
  const CASH_SYMBOLS = /^(SPAXX|FDRXX|FZFXX|FCASH|SPRXX|FZDXX|CORE|VMFXX|SWVXX|CASH)/;
  const state = { v: null, lt: null, market: null };

  // ---------- storage ----------
  function load() {
    try {
      const p = JSON.parse(localStorage.getItem(KEY));
      if (p && Array.isArray(p.positions)) return p;
    } catch (e) { /* fall through */ }
    return null;
  }
  function save(p) {
    p.updated = PW.todayISO();
    localStorage.setItem(KEY, JSON.stringify(p));
  }
  function clear() { localStorage.removeItem(KEY); }
  const blank = () => ({ positions: [], cash: 0, deposits: null, taxable: true });

  // ---------- CSV import (Fidelity, Schwab, Vanguard exports, or any CSV with symbol and quantity) ----------
  function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.map((r) => r.map((c) => c.trim()));
  }
  const money = (s) => {
    if (s == null) return null;
    const t = String(s).replace(/[$,\s+]/g, '').replace(/^\((.*)\)$/, '-$1');
    if (t === '' || t === '--' || t === 'n/a') return null;
    const v = parseFloat(t);
    return isFinite(v) ? v : null;
  };
  function importCSV(text) {
    const rows = parseCSV(text);
    const hi = rows.findIndex((r) => r.some((c) => /^symbol$/i.test(c)) && r.some((c) => /^(quantity|shares|qty)$/i.test(c)));
    if (hi < 0) throw new Error('Could not find a header row with Symbol and Quantity columns.');
    const head = rows[hi].map((c) => c.toLowerCase());
    const col = (...names) => head.findIndex((h) => names.includes(h));
    const c = {
      s: col('symbol'), q: col('quantity', 'shares', 'qty'), cost: col('cost basis total', 'cost basis', 'total cost', 'cost', 'cost basis ($)'),
      avg: col('average cost basis', 'avg cost', 'average cost', 'cost/share', 'cost per share'), val: col('current value', 'value', 'market value'),
      acct: col('account name', 'account'), desc: col('description', 'name', 'security name'),
    };
    const out = { positions: [], cash: 0, skipped: [] };
    for (const r of rows.slice(hi + 1)) {
      const sym = (r[c.s] || '').replace(/\*/g, '').trim().toUpperCase();
      if (!sym || sym.length > 12 || /PENDING/i.test(sym)) continue;
      const desc = c.desc >= 0 ? r[c.desc] || '' : '';
      const value = c.val >= 0 ? money(r[c.val]) : null;
      if (CASH_SYMBOLS.test(sym) || /money market|cash/i.test(desc) && !/etf/i.test(desc)) { out.cash += value || 0; continue; }
      const q = money(r[c.q]);
      if (!isNum(q) || q <= 0) { out.skipped.push(sym); continue; }
      let cost = c.cost >= 0 ? money(r[c.cost]) : null;
      if (!isNum(cost) && c.avg >= 0 && isNum(money(r[c.avg]))) cost = money(r[c.avg]) * q;
      out.positions.push({ s: sym.replace('.', '-').replace('/', '-'), sh: q, cost: isNum(cost) ? cost : null, acct: c.acct >= 0 ? r[c.acct] || '' : '' });
    }
    out.cash = Math.round(out.cash * 100) / 100;
    return out;
  }

  // ---------- valuation ----------
  function value(p, S) {
    const merged = new Map();
    for (const pos of p.positions) {
      const m = merged.get(pos.s) || { s: pos.s, sh: 0, cost: 0, costKnown: true, accts: new Set() };
      m.sh += pos.sh;
      if (isNum(pos.cost)) m.cost += pos.cost; else m.costKnown = false;
      if (pos.acct) m.accts.add(pos.acct);
      merged.set(pos.s, m);
    }
    const rows = [];
    for (const m of merged.values()) {
      const row = S.by[m.s] || null;
      const price = row ? row.price : null;
      const val = isNum(price) ? m.sh * price : null;
      const chg = row ? row.chg : null;
      const day = isNum(val) && isNum(chg) ? val - val / (1 + chg / 100) : null;
      const cost = m.costKnown ? m.cost : null;
      rows.push({
        s: m.s, sh: m.sh, row, name: row ? row.n : m.s, type: row ? row.type : 'stock', price, value: val, chg, day,
        cost, gain: isNum(val) && isNum(cost) ? val - cost : null, gainPct: isNum(val) && cost ? (val / cost - 1) * 100 : null,
        accts: [...m.accts],
      });
    }
    const cash = +p.cash || 0;
    const invested = rows.reduce((a, r) => a + (r.value || 0), 0);
    const total = invested + cash;
    rows.forEach((r) => { r.weight = total ? ((r.value || 0) / total) * 100 : null; });
    rows.sort((a, b) => (b.value || 0) - (a.value || 0));
    const cost = rows.every((r) => isNum(r.cost)) ? rows.reduce((a, r) => a + r.cost, 0) : null;
    const day = rows.reduce((a, r) => a + (r.day || 0), 0);
    const deposits = isNum(p.deposits) ? p.deposits : null;
    return {
      rows, cash, invested, total, cost, day, dayPct: total - day ? (day / (total - day)) * 100 : null,
      gain: isNum(cost) ? invested - cost : null, gainPct: cost ? (invested / cost - 1) * 100 : null,
      deposits, depGain: isNum(deposits) ? total - deposits : null, depGainPct: deposits ? (total / deposits - 1) * 100 : null,
      taxable: p.taxable !== false, missing: rows.filter((r) => !r.row).map((r) => r.s),
    };
  }

  // ---------- look-through: what the ETFs hold ----------
  async function lookThrough(v, S) {
    const idx = (await PW.optional('indexes.json')) || { sp500: {}, ndx: {} };
    const comp = new Map();
    const sectors = new Map();
    const add = (s, val, via) => {
      const c = comp.get(s) || { s, value: 0, via: {} };
      c.value += val;
      c.via[via] = (c.via[via] || 0) + val;
      comp.set(s, c);
    };
    const addSec = (name, val) => sectors.set(name, (sectors.get(name) || 0) + val);
    const etfDetail = {};
    for (const r of v.rows) {
      if (!isNum(r.value)) continue;
      if (r.type !== 'etf') { add(r.s, r.value, 'direct'); addSec((r.row && r.row.sec) || 'Other', r.value); continue; }
      const weights = SP500_FUNDS.includes(r.s) ? idx.sp500 : NDX_FUNDS.includes(r.s) ? idx.ndx : null;
      if (weights && Object.keys(weights).length) {
        const tot = Object.values(weights).reduce((a, b) => a + b, 0);
        for (const [u, w] of Object.entries(weights)) {
          const val = (r.value * w) / tot;
          add(u, val, r.s);
          addSec((S.by[u] && S.by[u].sec) || 'Other', val);
        }
        etfDetail[r.s] = { kind: SP500_FUNDS.includes(r.s) ? 'S&P 500' : 'Nasdaq-100', count: Object.keys(weights).length };
        continue;
      }
      const h = await PW.hist(r.s);
      const x = h && h.x;
      if (x && x.holdings && x.holdings.length) {
        let covered = 0;
        for (const [u, w] of x.holdings) { add(u, (r.value * w) / 100, r.s); covered += w; }
        if (covered < 100) add('__rest_' + r.s, (r.value * (100 - covered)) / 100, r.s);
        etfDetail[r.s] = { kind: 'top holdings', count: x.holdings.length, covered };
      } else {
        add('__rest_' + r.s, r.value, r.s);
      }
      if (x && x.sectors && Object.keys(x.sectors).length) {
        const tot = Object.values(x.sectors).reduce((a, b) => a + b, 0);
        const stock = isNum(x.stockPct) ? x.stockPct / 100 : 1;
        const bond = isNum(x.bondPct) ? x.bondPct / 100 : 0;
        for (const [k, w] of Object.entries(x.sectors)) addSec(SECTOR_KEYS[k] || k, (r.value * stock * w) / tot);
        if (bond > 0) addSec('Bonds', r.value * bond);
        if (stock + bond < 0.99) addSec('Other', r.value * (1 - stock - bond));
      } else {
        addSec((r.row && r.row.ind) || 'Other', r.value);
      }
    }
    if (v.cash > 0) addSec('Cash', v.cash);
    const total = v.total || 1;
    const companies = [...comp.values()].filter((c) => !c.s.startsWith('__rest_'))
      .map((c) => ({ ...c, pct: (c.value / total) * 100, name: S.by[c.s] ? S.by[c.s].n : c.s }))
      .sort((a, b) => b.value - a.value);
    const rest = [...comp.values()].filter((c) => c.s.startsWith('__rest_')).reduce((a, c) => a + c.value, 0);
    const secList = [...sectors.entries()].map(([name, val]) => ({ name, value: val, pct: (val / total) * 100 })).sort((a, b) => b.value - a.value);
    // S&P 500 sector weights, for comparison
    const spSec = new Map();
    let spTot = 0;
    for (const [u, w] of Object.entries(idx.sp500 || {})) {
      const name = (S.by[u] && S.by[u].sec) || 'Other';
      spSec.set(name, (spSec.get(name) || 0) + w);
      spTot += w;
    }
    secList.forEach((x) => { x.sp500 = spTot ? ((spSec.get(x.name) || 0) / spTot) * 100 : null; });
    return { companies, sectors: secList, unlisted: rest, etfDetail, idx };
  }

  // ETF overlap: share of one fund's money in holdings the other also has (sum of the smaller weights)
  function overlap(a, b, idx) {
    const w = (s) => (SP500_FUNDS.includes(s) ? idx.sp500 : NDX_FUNDS.includes(s) ? idx.ndx : null);
    const wa = w(a), wb = w(b);
    if (!wa || !wb) return null;
    const ta = Object.values(wa).reduce((x, y) => x + y, 0), tb = Object.values(wb).reduce((x, y) => x + y, 0);
    let o = 0;
    for (const [s, x] of Object.entries(wa)) if (wb[s]) o += Math.min(x / ta, wb[s] / tb);
    return o * 100;
  }

  // ---------- history with today's shares ----------
  /* opts: {days: n} for the last n trading days, or {from: 'YYYY-MM-DD'} to start at the close
     before that date (so the first day's move counts). */
  async function history(v, opts = {}) {
    const D = await PW.dates();
    const syms = v.rows.map((r) => r.s);
    const H = await PW.hists(syms.concat(syms.includes('SPY') ? [] : ['SPY']));
    let start;
    if (opts.from) {
      const i = D.findIndex((d) => d >= opts.from);
      start = i < 0 ? D.length - 2 : Math.max(0, i - 1);
    } else start = Math.max(0, D.length - (opts.days || 252) - 1);
    const vals = [], spy = [];
    const last = {};
    syms.forEach((s) => { const c = H[s] && H[s].c; last[s] = c ? c.slice(start).find(isNum) : null; });
    for (let i = start; i < D.length; i++) {
      let total = v.cash;
      for (const r of v.rows) {
        const c = H[r.s] && H[r.s].c && H[r.s].c[i];
        if (isNum(c)) last[r.s] = c;
        if (isNum(last[r.s])) total += r.sh * last[r.s];
      }
      vals.push(total);
      spy.push(H.SPY && H.SPY.c ? H.SPY.c[i] : null);
    }
    const s0 = spy.find(isNum);
    const spyScaled = spy.map((x) => (isNum(x) && s0 ? (x / s0) * vals[0] : null));
    const rets = [], srets = [];
    for (let i = 1; i < vals.length; i++) {
      rets.push(vals[i] / vals[i - 1] - 1);
      srets.push(isNum(spy[i]) && isNum(spy[i - 1]) ? spy[i] / spy[i - 1] - 1 : 0);
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
    let peak = -Infinity, mdd = 0;
    vals.forEach((x) => { peak = Math.max(peak, x); mdd = Math.min(mdd, x / peak - 1); });
    const mr = mean(rets), ms = mean(srets);
    let cov = 0, varS = 0;
    rets.forEach((r, i) => { cov += (r - mr) * (srets[i] - ms); varS += (srets[i] - ms) ** 2; });
    let speak = -Infinity, smdd = 0;
    spy.forEach((x) => { if (isNum(x)) { speak = Math.max(speak, x); smdd = Math.min(smdd, x / speak - 1); } });
    return {
      dates: D.slice(start), values: vals, spy: spyScaled,
      ret: (vals[vals.length - 1] / vals[0] - 1) * 100,
      spyRet: s0 ? (spy[spy.length - 1] / s0 - 1) * 100 : null,
      vol: sd(rets) * Math.sqrt(252) * 100, spyVol: sd(srets) * Math.sqrt(252) * 100,
      mdd: mdd * 100, spyMdd: smdd * 100, beta: varS ? cov / varS : null, H, D,
    };
  }

  // ---------- event days ----------
  const ret = (c, i) => (c && isNum(c[i]) && isNum(c[i - 1]) ? c[i] / c[i - 1] - 1 : null);

  /* How the portfolio (with today's holdings) moved on past event days, against an ordinary day. */
  function eventMoves(rows, H, D, eventDates) {
    const ix = new Map(D.map((d, i) => [d, i]));
    const start = 1;
    const dayMove = (i) => {
      let m = 0, any = false;
      for (const r of rows) { const x = ret(H[r.s] && H[r.s].c, i); if (isNum(x) && isNum(r.value)) { m += r.value * x; any = true; } }
      return any ? m : null;
    };
    const normal = [];
    for (let i = start; i < D.length; i++) { const m = dayMove(i); if (isNum(m)) normal.push(Math.abs(m)); }
    const ev = [];
    for (const d of eventDates) {
      const i = ix.get(d);
      if (i == null || i < 1) continue;
      const m = dayMove(i);
      if (isNum(m)) ev.push({ d, m });
    }
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const per = rows.map((r) => {
      const c = H[r.s] && H[r.s].c;
      const evs = ev.map((e) => ret(c, ix.get(e.d))).filter(isNum).map(Math.abs);
      const all = [];
      for (let i = 1; i < D.length; i++) { const x = ret(c, i); if (isNum(x)) all.push(Math.abs(x)); }
      const a = avg(evs), b = avg(all);
      return { s: r.s, value: r.value, evAbs: a == null ? null : a * 100, normalAbs: b == null ? null : b * 100, ratio: a && b ? a / b : null, n: evs.length };
    });
    const absEv = avg(ev.map((e) => Math.abs(e.m)));
    const absNormal = avg(normal);
    return {
      n: ev.length, avgAbs: absEv, normalAbs: absNormal, ratio: absEv && absNormal ? absEv / absNormal : null,
      up: ev.filter((e) => e.m > 0).length, worst: ev.length ? Math.min(...ev.map((e) => e.m)) : null,
      best: ev.length ? Math.max(...ev.map((e) => e.m)) : null, events: ev, per,
    };
  }

  /* A stock's moves on its past earnings: after-close reports move the next day, before-open the same day. */
  function earningsMoves(h, D, today) {
    if (!h || !h.e) return [];
    const ix = new Map(D.map((d, i) => [d, i]));
    const out = [];
    for (const [d, time, eps, est] of h.e) {
      if (d >= today) continue;
      let i = ix.get(d);
      if (i == null) { i = D.findIndex((x) => x > d); if (i < 0) continue; }
      const r0 = ret(h.c, i), r1 = i + 1 < D.length ? ret(h.c, i + 1) : null;
      let r = time === 'amc' ? r1 : time === 'bmo' ? r0 : (Math.abs(r0 || 0) >= Math.abs(r1 || 0) ? r0 : r1);
      if (!isNum(r)) continue;
      out.push({ d, time, r: r * 100, eps, est, surprise: isNum(eps) && isNum(est) && est !== 0 ? ((eps - est) / Math.abs(est)) * 100 : null });
    }
    return out;
  }
  const typicalMove = (moves, k = 8) => {
    const last = moves.slice(-k);
    return last.length ? last.reduce((a, m) => a + Math.abs(m.r), 0) / last.length : null;
  };

  // ---------- checks ----------
  function flags(ctx) {
    const { v, lt, S, fg, upcoming, today } = ctx;
    const out = [];
    const total = v.total || 1;
    const top = lt.companies[0];
    if (top && top.pct >= 10) {
      const viaEtf = Object.entries(top.via).filter(([k]) => k !== 'direct');
      out.push({
        level: top.pct >= 20 ? 'alert' : 'watch', title: `${top.s} is ${fmt.pct(top.pct, 1)} of your money`,
        detail: (top.via.direct ? `${fmt.money(top.via.direct)} directly` : 'No shares held directly') +
          (viaEtf.length ? ', plus ' + viaEtf.map(([k, val]) => `${fmt.money(val)} through ${k}`).join(' and ') : '') +
          `. A 20% drop in ${top.s} would cost about ${fmt.money(top.value * 0.2)}.`,
        href: 'stock.html?t=' + top.s,
      });
    }
    const sec = lt.sectors.filter((s) => !['Cash', 'Bonds', 'Other'].includes(s.name))[0];
    if (sec && sec.pct >= 35) {
      out.push({
        level: 'watch', title: `${fmt.pct(sec.pct, 0)} of your money is in ${sec.name}`,
        detail: `The S&P 500 has ${fmt.pct(sec.sp500, 0)} in ${sec.name}. When that sector falls, your portfolio falls more than the market.`,
      });
    }
    const etfs = v.rows.filter((r) => r.type === 'etf').map((r) => r.s);
    for (let i = 0; i < etfs.length; i++) {
      for (let j = i + 1; j < etfs.length; j++) {
        const o = overlap(etfs[i], etfs[j], lt.idx);
        if (o != null && o >= 30) {
          out.push({
            level: 'info', title: `${etfs[i]} and ${etfs[j]} overlap ${fmt.pct(o, 0)}`,
            detail: `Most of what ${NDX_FUNDS.includes(etfs[j]) ? etfs[j] : etfs[i]} holds is also inside ${SP500_FUNDS.includes(etfs[i]) ? etfs[i] : etfs[j]}, so owning both adds more of the same large companies rather than new ones.`,
          });
        }
      }
    }
    if (v.taxable) {
      const losers = v.rows.filter((r) => isNum(r.gain) && r.gain <= -25);
      if (losers.length) {
        const sum = losers.reduce((a, r) => a + r.gain, 0);
        out.push({
          level: 'info', title: `Unrealized losses: ${fmt.signedMoney(sum)} in ${losers.map((r) => r.s).join(', ')}`,
          detail: 'In a taxable account, selling a position at a loss can offset capital gains and up to $3,000 of other income a year. ' +
            'Buying the same or a substantially identical security within 30 days before or after the sale (a wash sale) cancels the deduction. Worth checking with a tax professional.',
        });
      }
    }
    for (const r of v.rows) {
      const x = r.row;
      if (!x) continue;
      if (isNum(x.s200) && x.s200 < 0 && isNum(x.s50) && x.s50 < 0 && isNum(x.h52) && x.h52 <= -25) {
        out.push({
          level: 'watch', title: `${r.s} is in a downtrend`,
          detail: `${fmt.pct(Math.abs(x.h52), 0)} below its 52-week high and below both its 50-day and 200-day averages. RSI ${fmt.num(x.rsi, 0)}${x.rsi < 30 ? ' (oversold)' : ''}.`,
          href: 'stock.html?t=' + r.s,
        });
      } else if (isNum(x.rsi) && x.rsi >= 70) {
        out.push({ level: 'info', title: `${r.s} looks overbought (RSI ${fmt.num(x.rsi, 0)})`, detail: 'An RSI above 70 means it rose fast; such runs often pause.', href: 'stock.html?t=' + r.s });
      }
      if (x.type === 'stock' && isNum(x.upside) && x.recn >= 5) {
        out.push({
          level: 'info', title: `Analysts' average target for ${r.s}: ${fmt.money(x.target)} (${fmt.signedPct(x.upside, 0)})`,
          detail: `${x.recn} analysts, average rating ${fmt.num(x.rec, 1)} on a 1 (strong buy) to 5 (sell) scale. Targets are opinions and are often wrong.`,
          href: 'stock.html?t=' + r.s,
        });
      }
    }
    (upcoming || []).filter((u) => u.days <= 14).slice(0, 4).forEach((u) => {
      out.push({ level: 'watch', title: u.title, detail: u.detail, href: 'calendar.html' });
    });
    if (fg && isNum(fg.score) && (fg.score <= 25 || fg.score >= 75)) {
      out.push({
        level: 'info', title: `Market mood: ${fg.rating} (Fear & Greed ${fmt.num(fg.score, 0)})`,
        detail: fg.score <= 25 ? 'Investors are very fearful. Fear readings often come near short-term lows, but they can stay low for weeks.'
          : 'Investors are very greedy. Greed readings often come near short-term highs.',
        href: 'market.html',
      });
    }
    const bondsCash = lt.sectors.filter((s) => ['Bonds', 'Cash'].includes(s.name)).reduce((a, s) => a + s.pct, 0);
    if (bondsCash < 5 && v.rows.length) {
      out.push({ level: 'info', title: 'Nearly 100% stocks', detail: `Bonds and cash are ${fmt.pct(bondsCash, 1)} of your money, so the whole portfolio rises and falls with the stock market.` });
    }
    if (v.cash / total > 0.2) out.push({ level: 'info', title: `${fmt.pct((v.cash / total) * 100, 0)} in cash`, detail: 'Cash is safe but earns only the money market rate.' });
    const order = { alert: 0, watch: 1, info: 2, good: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // ---------- text for Claude ----------
  function summaryText() {
    const v = state.v;
    if (!v || !v.rows.length) return '';
    const lines = [`My holdings (prices as of ${state.asof || 'the latest close'}):`];
    for (const r of v.rows) {
      lines.push(`- ${r.s} (${r.name}): ${fmt.num(r.sh, 4)} shares at ${fmt.money(r.price)} = ${fmt.money(r.value)}, ${fmt.pct(r.weight, 1)} of my portfolio; ` +
        (isNum(r.cost) ? `cost ${fmt.money(r.cost)}, gain ${fmt.signedMoney(r.gain)} (${fmt.signedPct(r.gainPct, 1)})` : 'cost unknown') +
        (isNum(r.chg) ? `; today ${fmt.signedPct(r.chg)}` : ''));
    }
    lines.push(`Cash: ${fmt.money(v.cash)}. Total value: ${fmt.money(v.total)}.` +
      (isNum(v.cost) ? ` Total cost: ${fmt.money(v.cost)}.` : '') +
      (isNum(v.deposits) ? ` Money deposited: ${fmt.money(v.deposits)} (${fmt.signedMoney(v.depGain)}, ${fmt.signedPct(v.depGainPct, 1)}).` : '') +
      ` Account type: ${v.taxable ? 'taxable brokerage' : 'tax-advantaged'}.`);
    const lt = state.lt;
    if (lt) {
      lines.push('What I own once the ETFs are opened up (top 10): ' + lt.companies.slice(0, 10).map((c) => `${c.s} ${fmt.pct(c.pct, 1)}`).join(', ') + '.');
      lines.push('Sector mix (including what the ETFs hold): ' + lt.sectors.slice(0, 8).map((s) => `${s.name} ${fmt.pct(s.pct, 0)}`).join(', ') + '.');
    }
    if (state.market) lines.push(state.market);
    return lines.join('\n');
  }

  /* Load the holdings and compute what the Ask Claude button needs. Pages call this once. */
  async function prime(S) {
    const p = load();
    state.asof = S.asof;
    state.S = S;
    if (!p || !p.positions.length) return null;
    state.v = value(p, S);
    try { state.lt = await lookThrough(state.v, S); } catch (e) { console.warn(e); }
    return state;
  }
  function setMarket(text) { state.market = text; }

  function backup() {
    const blob = new Blob([JSON.stringify({ portfolio: load(), settings: PW.settings(), screens: JSON.parse(localStorage.getItem('pw.screens') || '[]') }, null, 2)], { type: 'application/json' });
    const a = PW.el('a', { href: URL.createObjectURL(blob), download: 'portfolio-watch-backup-' + PW.todayISO() + '.json' });
    document.body.append(a);
    a.click();
    a.remove();
  }
  function restore(text) {
    const j = JSON.parse(text);
    if (j.portfolio) save(j.portfolio);
    if (j.settings) PW.saveSettings(j.settings);
    if (j.screens) localStorage.setItem('pw.screens', JSON.stringify(j.screens));
  }

  return {
    load, save, clear, blank, importCSV, parseCSV, value, lookThrough, overlap, history, eventMoves, earningsMoves, typicalMove,
    flags, summaryText, prime, setMarket, state, backup, restore, SP500_FUNDS, NDX_FUNDS, SECTOR_KEYS,
  };
})();
