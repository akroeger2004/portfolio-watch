/* Portfolio analytics of the kind a wealth platform reports, worked out in the browser (nothing is uploaded):
   - performance from your transactions: time-weighted return (the investments' own record), money-weighted
     return (IRR on your actual deposits), gain by holding, contribution, and realized gains (FIFO, short/long);
   - rebalancing to target weights, with or without selling;
   - a risk report (Sharpe, Sortino, value at risk, worst month) and stress tests from each holding's
     measured sensitivity to the market and to interest rates. */
const PRO = (() => {
  'use strict';
  const { isNum } = PW;
  const TYPES = { deposit: 'Deposit', withdraw: 'Withdrawal', buy: 'Buy', sell: 'Sell', div: 'Dividend', fee: 'Fee' };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
  const days = (a, b) => (new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5;

  // ---------- transactions ----------
  const txOf = (p) => (p && Array.isArray(p.tx) ? p.tx.filter((t) => t && t.d && TYPES[t.type]).slice().sort((a, b) => a.d.localeCompare(b.d) || order(a) - order(b)) : []);
  const order = (t) => ({ deposit: 0, withdraw: 1, sell: 2, div: 3, buy: 4, fee: 5 }[t.type]);
  function setTx(tx) { const p = PF.load(); p.tx = tx; PF.save(p); }

  // a starting point when there is no history: one buy per holding at its cost, on the start date
  async function fromHoldings(p) {
    const D = await PW.dates();
    const start = p.since ? p.since + '-01' : D[Math.max(0, D.length - 253)];
    const d0 = D.find((d) => d >= start) || D[0];
    const tx = [];
    const buys = p.positions.filter((x) => x.sh > 0 && x.s).map((x) => ({ d: d0, type: 'buy', s: x.s, sh: x.sh, px: x.cost ? +(x.cost / x.sh).toFixed(4) : null, est: true }));
    const cost = buys.reduce((a, b) => a + (b.px ? b.px * b.sh : 0), 0);
    if (isNum(p.deposits) && p.deposits > 0) tx.push({ d: d0, type: 'deposit', amt: +p.deposits.toFixed(2), est: true });
    else if (cost) tx.push({ d: d0, type: 'deposit', amt: +(cost + (p.cash || 0)).toFixed(2), est: true });
    return tx.concat(buys);
  }

  // made-up but internally consistent history for the sample portfolio: four quarterly buys of each holding
  function sampleTx(picks, H, D, i0, cash) {
    const tx = [], q = [0, 63, 126, 189].map((k) => Math.min(D.length - 1, i0 + k));
    q.forEach((i, n) => {
      let spend = 0;
      picks.forEach(([t, sh]) => {
        const c = H[t] && H[t].c;
        let px = c ? c[i] : null;
        for (let j = i; !isNum(px) && c && j < c.length; j++) px = c[j];
        if (!isNum(px)) return;
        const part = +(sh / 4).toFixed(4);
        tx.push({ d: D[i], type: 'buy', s: t, sh: part, px: +px.toFixed(2) });
        spend += part * px;
      });
      tx.unshift({ d: D[i], type: 'deposit', amt: +(spend + (n === 0 ? cash : 0)).toFixed(2) });
    });
    return tx.sort((a, b) => a.d.localeCompare(b.d) || order(a) - order(b));
  }

  // CSV: a simple format (date, type, symbol, shares, price, amount) or Fidelity's activity export
  function parseTxCSV(text, opts = {}) {
    const rows = PF.parseCSV(text).filter((r) => r.some((c) => String(c).trim()));
    if (!rows.length) return { tx: [], skipped: 0 };
    const hi = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /action|type|transaction/i.test(c)));
    const head = (hi >= 0 ? rows[hi] : rows[0]).map((c) => String(c).trim().toLowerCase());
    const col = (re) => head.findIndex((h) => re.test(h));
    const ci = { d: col(/date/), a: col(/^action|^type|transaction|activity/), s: col(/symbol|ticker/), sh: col(/quantity|^shares$|^shares /), px: col(/price/), amt: col(/^amount|net amount|^amount \(|^net$/) };
    if (ci.amt < 0) ci.amt = col(/amount/);
    if (ci.sh < 0) ci.sh = col(/shares/);
    const iso = (x) => { const s = String(x).trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return null; };
    const num = (x) => { const v = parseFloat(String(x).replace(/[$,\s]/g, '')); return isNum(v) ? v : null; };
    const kind = (a, amt) => {  // Fidelity, Schwab and Vanguard action names
      const s = String(a).toUpperCase();
      if (/REINVEST/.test(s) && /DIVIDEND|INTEREST|CAP/.test(s)) return 'div';      // Schwab: the cash dividend that was reinvested
      if (/REINVEST/.test(s)) return 'buy';                                         // the shares it bought
      if (/BOUGHT|^BUY|PURCHASE/.test(s)) return 'buy';
      if (/SOLD|^SELL|REDEMPTION/.test(s)) return 'sell';
      if (/DIVIDEND|INTEREST|DISTRIBUTION|CAP(ITAL)? GAIN/.test(s)) return 'div';
      if (/FEE|COMMISSION|ADR MGMT/.test(s)) return 'fee';
      if (/WITHDRAW|DISBURSE|DEBIT|TRANSFER(RED)? OUT/.test(s)) return 'withdraw';
      if (/DEPOSIT|CONTRIBUTION|TRANSFER|EFT|RECEIVED|ELECTRONIC FUNDS|MONEYLINK|FUNDS|ACH|WIRE/.test(s)) return amt != null && amt < 0 ? 'withdraw' : 'deposit';
      return null;
    };
    const CASHSYM = /^(SPAXX|FDRXX|FZFXX|FCASH|SPRXX|FZDXX|CORE|VMFXX|SWVXX|SNVXX|SWGXX|CASH)/;
    const tx = []; let skipped = 0;
    rows.slice(hi >= 0 ? hi + 1 : 1).forEach((r) => {
      const amt0 = ci.amt >= 0 ? num(r[ci.amt]) : null;
      const d = iso(r[ci.d]), t = kind(r[ci.a], amt0), s = ci.s >= 0 ? String(r[ci.s] || '').trim().toUpperCase() : '', sh = ci.sh >= 0 ? num(r[ci.sh]) : null, px = ci.px >= 0 ? num(r[ci.px]) : null, amt = ci.amt >= 0 ? num(r[ci.amt]) : null;
      if (!d || !t) { skipped++; return; }
      if ((t === 'buy' || t === 'sell') && CASHSYM.test(s)) { skipped++; return; }  // sweeps into the cash fund are not trades
      const acct = opts.acct || undefined;
      if (t === 'buy' || t === 'sell') { if (!s || !sh) { skipped++; return; } tx.push({ d, type: t, s, sh: Math.abs(sh), px: px ? Math.abs(px) : amt && sh ? Math.abs(amt / sh) : null, acct }); }
      else if (amt == null) skipped++;
      else tx.push({ d, type: t, s: t === 'div' && s ? s : undefined, amt: Math.abs(amt), acct });
    });
    return { tx, skipped };
  }

  // dividends paid while you held each stock or fund: shares held on each ex-date x the amount per share.
  // Sources: each symbol's dividend history (hist/<s>.json "d", about 400 days) and the upcoming calendar.
  // Returns { add: [...new dividend transactions], missing: [symbols with no dividend data] }
  async function dividendTx(p, cal, today, H = null) {
    const tx = txOf(p), have = new Set(tx.filter((t) => t.type === 'div').map((t) => `${t.s}|${t.d}`));
    const syms = [...new Set(tx.filter((t) => t.type === 'buy').map((t) => t.s))], out = [];
    if (!tx.length || !syms.length) return { add: out, missing: [] };
    H = H || (await PW.hists(syms));
    const sharesOn = (s, d) => tx.filter((t) => t.s === s && t.d < d).reduce((a, t) => a + (t.type === 'buy' ? t.sh : t.type === 'sell' ? -t.sh : 0), 0);
    const events = {};
    syms.forEach((s) => { ((H[s] && H[s].d) || []).forEach(([ex, amt, pay]) => { (events[s] = events[s] || new Map()).set(ex, [ex, amt, pay]); }); });
    ((cal && cal.dividends) || []).forEach(([s, ex, amt, pay]) => { if (syms.includes(s)) (events[s] = events[s] || new Map()).set(ex, [ex, amt, pay]); });
    syms.forEach((s) => (events[s] ? [...events[s].values()] : []).forEach(([ex, amt, pay]) => {
      if (!(amt > 0) || ex > today || ex < tx[0].d) return;
      const sh = sharesOn(s, ex), d = pay && pay <= today ? pay : ex;
      if (sh > 1e-6 && !have.has(`${s}|${d}`)) out.push({ d, type: 'div', s, amt: +(sh * amt).toFixed(2), auto: true });
    }));
    return { add: out.sort((a, b) => a.d.localeCompare(b.d)), missing: syms.filter((s) => !events[s]) };
  }

  // ---------- replay: value every trading day from the transactions ----------
  const accounts = (p) => [...new Set([...(p.positions || []).map((x) => x.acct), ...txOf(p).map((t) => t.acct)].filter(Boolean))];
  async function performance(p, opts = {}) {
    const tx = txOf(p).filter((t) => !opts.acct || t.acct === opts.acct);
    if (!tx.length) return null;
    const D = await PW.dates();
    const syms = [...new Set(tx.filter((t) => t.s && (t.type === 'buy' || t.type === 'sell')).map((t) => t.s))];
    const H = await PW.hists(syms.concat(['SPY']));
    let i0 = D.findIndex((d) => d >= tx[0].d);
    if (i0 < 0) i0 = D.length - 1;
    const sh = {}, lastPx = {}, lots = {}, per = {};
    const P = (s) => (per[s] = per[s] || { s, cost: 0, proceeds: 0, div: 0, contrib: 0 });
    let cash = 0, k = 0, implied = 0, implied$ = 0;
    const realized = { st: 0, lt: 0, rows: [] };
    const out = { dates: [], value: [], net: [], twr: [], spy: [] };
    let idx = 1, prevV = null, net = 0, spy0 = null;
    const flows = [];
    syms.forEach((s) => { const c = H[s] && H[s].c; if (c) for (let j = i0; j >= 0; j--) if (isNum(c[j])) { lastPx[s] = c[j]; break; } });
    const apply = (t, date) => {
      let f = 0;
      if (t.type === 'deposit') { cash += t.amt; f = t.amt; }
      else if (t.type === 'withdraw') { cash -= t.amt; f = -t.amt; }
      else if (t.type === 'fee') cash -= t.amt;
      else if (t.type === 'div') { cash += t.amt; if (t.s) P(t.s).div += t.amt; }
      else if (t.type === 'buy') {
        const px = isNum(t.px) ? t.px : lastPx[t.s], cost = t.sh * (px || 0);
        if (cash < cost - 0.005) { const need = cost - cash; cash += need; f += need; implied++; implied$ += need; }  // a buy with no deposit recorded: assume new money paid for it
        cash -= cost; sh[t.s] = (sh[t.s] || 0) + t.sh; P(t.s).cost += cost;
        (lots[t.s] = lots[t.s] || []).push({ sh: t.sh, px: px || 0, d: t.d });
      } else if (t.type === 'sell') {
        const px = isNum(t.px) ? t.px : lastPx[t.s], proceeds = t.sh * (px || 0);
        cash += proceeds; sh[t.s] = (sh[t.s] || 0) - t.sh; P(t.s).proceeds += proceeds;
        let left = t.sh; const L = lots[t.s] || [];
        while (left > 1e-9 && L.length) {
          const lot = L[0], take = Math.min(left, lot.sh), g = take * ((px || 0) - lot.px), long = days(lot.d, t.d) > 365;
          if (long) realized.lt += g; else realized.st += g;
          realized.rows.push({ d: t.d, s: t.s, sh: take, buy: lot.px, sell: px, gain: g, long, bought: lot.d });
          lot.sh -= take; left -= take; if (lot.sh <= 1e-9) L.shift();
        }
      }
      if (f) flows.push({ d: date, f });
      return f;
    };
    for (let i = i0; i < D.length; i++) {
      const date = D[i];
      const before = {}; syms.forEach((s) => { before[s] = lastPx[s]; });
      syms.forEach((s) => { const c = H[s] && H[s].c && H[s].c[i]; if (isNum(c)) lastPx[s] = c; });
      // contribution: what each holding added on this day, against yesterday's total
      if (prevV) syms.forEach((s) => { if (sh[s] && isNum(before[s]) && isNum(lastPx[s])) P(s).contrib += (sh[s] * (lastPx[s] - before[s])) / prevV; });
      let flow = 0;
      while (k < tx.length && tx[k].d <= date) { flow += apply(tx[k], date); k++; }
      net += flow;
      const V = cash + syms.reduce((a, s) => a + (sh[s] > 1e-9 && isNum(lastPx[s]) ? sh[s] * lastPx[s] : 0), 0);
      if (prevV && prevV > 0) idx *= (V - flow) / prevV;
      prevV = V;
      const sp = H.SPY && H.SPY.c ? H.SPY.c[i] : null;
      if (spy0 == null && isNum(sp)) spy0 = sp;
      out.dates.push(date); out.value.push(V); out.net.push(net); out.twr.push((idx - 1) * 100); out.spy.push(isNum(sp) && spy0 ? (sp / spy0 - 1) * 100 : null);
    }
    while (k < tx.length) apply(tx[k++], tx[tx.length - 1].d);  // anything dated after the last close
    const n = out.dates.length, V = out.value[n - 1], yrs = Math.max(1 / 365, days(out.dates[0], out.dates[n - 1]) / 365);
    // money-weighted: the yearly rate at which your deposits grow into today's value (XIRR)
    const cf = flows.map((x) => ({ t: days(out.dates[0], x.d) / 365, v: -x.f })).concat([{ t: yrs, v: V }]);
    const npv = (r) => cf.reduce((a, c) => a + c.v / Math.pow(1 + r, c.t), 0);
    let lo = -0.99, hi = 10, irr = null;
    if (npv(lo) * npv(hi) < 0) { for (let j = 0; j < 200; j++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; } irr = (lo + hi) / 2; }
    const twr = out.twr[n - 1], spyRet = out.spy[n - 1];
    const ann = (pct) => (yrs >= 1 ? (Math.pow(1 + pct / 100, 1 / yrs) - 1) * 100 : null);
    const holdNow = Object.entries(sh).filter(([, x]) => x > 1e-6);
    const rows = Object.values(per).map((x) => {
      const value = (sh[x.s] > 1e-9 ? sh[x.s] : 0) * (lastPx[x.s] || 0);
      return { ...x, sh: sh[x.s] > 1e-9 ? sh[x.s] : 0, value, gain: value + x.proceeds + x.div - x.cost, contrib: x.contrib * 100 };
    }).sort((a, b) => b.gain - a.gain);
    // do the transactions add up to the holdings you entered?
    const mismatch = (p.positions || []).filter((x) => !opts.acct || x.acct === opts.acct).map((x) => ({ s: x.s, have: x.sh, tx: sh[x.s] || 0 })).filter((x) => Math.abs(x.have - x.tx) > Math.max(0.001, x.have * 0.01))
      .concat(holdNow.filter(([s]) => !(p.positions || []).some((x) => x.s === s && (!opts.acct || x.acct === opts.acct))).map(([s, x]) => ({ s, have: 0, tx: x })));
    return {
      ...out, start: out.dates[0], years: yrs, valueNow: V, netDeposits: net, gain: V - net, cash,
      twrTotal: twr, twrAnn: ann(twr), spyTotal: spyRet, spyAnn: ann(spyRet), mwr: irr == null ? null : irr * 100, mwrTotal: irr == null ? null : (Math.pow(1 + irr, yrs) - 1) * 100,
      rows, realized, implied, implied$, mismatch, tx, hasEst: tx.some((t) => t.est),
    };
  }

  // ---------- rebalancing ----------
  // targets: {SYMBOL: percent of the whole portfolio}; CASH can be a target too
  function rebalance(v, targets, opts = {}) {
    const extra = Math.max(0, +opts.add || 0), sell = !!opts.sell, total = v.total + extra;
    const byS = new Map(v.rows.map((r) => [r.s, r]));
    const syms = [...new Set([...v.rows.map((r) => r.s), ...Object.keys(targets).filter((s) => s !== 'CASH')])];
    const rows = syms.map((s) => {
      const r = byS.get(s), row = opts.S && opts.S.by[s], price = r ? r.price : row ? row.price : null;
      const value = r && isNum(r.value) ? r.value : 0, tgt = +targets[s] || 0;
      return { s, price, value, w: (value / v.total) * 100, tgt, want: (tgt / 100) * total, cost: r && isNum(r.cost) ? r.cost : null, sh: r ? r.sh : 0 };
    });
    const cashT = +targets.CASH || 0, cashWant = (cashT / 100) * total;
    let pool = extra + (sell ? 0 : 0);
    if (sell) {
      rows.forEach((x) => { x.trade = x.want - x.value; });
    } else {  // new money only: fill the biggest shortfalls first, in proportion to the gap
      const gaps = rows.map((x) => Math.max(0, x.want - x.value)), G = gaps.reduce((a, b) => a + b, 0);
      pool = extra + Math.max(0, v.cash - cashWant) * (opts.useCash ? 1 : 0);
      rows.forEach((x, i) => { x.trade = G > 0 ? Math.min(gaps[i], (pool * gaps[i]) / G) : 0; });
      const used = rows.reduce((a, x) => a + x.trade, 0), left = pool - used;
      if (left > 0.01) { const tw = rows.reduce((a, x) => a + x.tgt, 0); if (tw) rows.forEach((x) => { x.trade += (left * x.tgt) / tw; }); }
    }
    rows.forEach((x) => {
      x.after = x.value + x.trade; x.wAfter = (x.after / total) * 100; x.drift = x.w - x.tgt; x.driftAfter = x.wAfter - x.tgt;
      x.shares = x.price ? x.trade / x.price : null;
      x.gainOnSale = x.trade < 0 && isNum(x.cost) && x.sh ? (-x.trade) * (1 - (x.cost / x.sh) / x.price) : 0;  // average-cost estimate
    });
    const sumT = Object.values(targets).reduce((a, b) => a + (+b || 0), 0);
    const cashAfter = sell ? total - rows.reduce((a, x) => a + x.after, 0) : v.cash + extra - rows.reduce((a, x) => a + x.trade, 0) + (opts.useCash ? 0 : 0);
    return { rows, total, sumT, cashT, cashNow: (v.cash / v.total) * 100, cashAfter: (cashAfter / total) * 100, buys: rows.filter((x) => x.trade > 0.5).reduce((a, x) => a + x.trade, 0),
      sells: -rows.filter((x) => x.trade < -0.5).reduce((a, x) => a + x.trade, 0), realizes: rows.reduce((a, x) => a + x.gainOnSale, 0), maxDrift: Math.max(0, ...rows.map((x) => Math.abs(x.drift))) };
  }

  // ---------- small pure helpers (tested in tests/finance_browser.py) ----------
  // Pearson correlation of two return series, over the days both have a value; null if under `min` days
  function corr(a, b, min = 40) {
    const q = a.map((x, i) => [x, b[i]]).filter(([x, y]) => isNum(x) && isNum(y)); if (q.length < min) return null;
    const mx = mean(q.map((z) => z[0])), my = mean(q.map((z) => z[1])); let c = 0, vx = 0, vy = 0;
    q.forEach(([x, y]) => { c += (x - mx) * (y - my); vx += (x - mx) ** 2; vy += (y - my) ** 2; });
    return vx && vy ? c / Math.sqrt(vx * vy) : null;
  }
  // raise the smallest values toward one even level with `amount` (water-filling); returns what each gets
  function fillEven(values, amount) {
    const vals = values.slice().sort((x, y) => x - y);
    let level = vals[0] || 0, left = amount;
    for (let i = 0; i < vals.length && left > 0; i++) {
      const next = i + 1 < vals.length ? vals[i + 1] : Infinity, need = (next - level) * (i + 1);
      if (need >= left) { level += left / (i + 1); left = 0; } else { left -= need; level = next; }
    }
    return values.map((x) => Math.max(0, level - x));
  }

  // ---------- asset classes ----------
  const CLASSES = ['US stocks', 'International stocks', 'Bonds', 'Real estate', 'Cash'];
  function classOf(row) {
    if (!row) return 'US stocks';
    const n = String(row.n || '').toLowerCase();
    if (row.type === 'etf') {
      if (/bond|treasur|aggregate|fixed income|muni|tips|corporate|income fund|duration/.test(n)) return 'Bonds';
      if (/real estate|reit/.test(n)) return 'Real estate';
      if (/international|ex-us|ex us|ex-u\.s|world ex|emerging|developed|europe|pacific|foreign|eafe|japan|china|global ex/.test(n)) return 'International stocks';
      return 'US stocks';
    }
    if (row.ctry && row.ctry !== 'United States') return 'International stocks';
    if (row.sec === 'Real Estate') return 'Real estate';
    return 'US stocks';
  }
  function rebalanceClasses(v, targets, opts = {}) {
    const extra = Math.max(0, +opts.add || 0), sell = !!opts.sell, total = v.total + extra;
    const cls = CLASSES.map((c) => ({ c, value: c === 'Cash' ? v.cash : 0, tgt: +targets[c] || 0, rows: [] }));
    const by = Object.fromEntries(cls.map((x) => [x.c, x]));
    v.rows.forEach((r) => { if (isNum(r.value) && r.value > 0) { const k = classOf(r.row); by[k].value += r.value; by[k].rows.push(r); } });
    cls.forEach((x) => { x.w = (x.value / v.total) * 100; x.want = (x.tgt / 100) * total; });
    if (sell) cls.forEach((x) => { x.trade = x.c === 'Cash' ? 0 : x.want - x.value; });
    else {
      const gaps = cls.map((x) => (x.c === 'Cash' ? 0 : Math.max(0, x.want - x.value))), G = gaps.reduce((a, b) => a + b, 0);
      cls.forEach((x, i) => { x.trade = G > 0 ? Math.min(gaps[i], (extra * gaps[i]) / G) : 0; });
      const left = extra - cls.reduce((a, x) => a + x.trade, 0), tw = cls.filter((x) => x.c !== 'Cash').reduce((a, x) => a + x.tgt, 0);
      if (left > 0.01 && tw) cls.forEach((x) => { if (x.c !== 'Cash') x.trade += (left * x.tgt) / tw; });
    }
    // inside each class, trades go to the holdings in proportion to their size
    cls.forEach((x) => {
      const sum = x.rows.reduce((a, r) => a + r.value, 0);
      x.orders = x.rows.map((r) => ({ s: r.s, trade: sum ? (x.trade * r.value) / sum : 0, price: r.price })).filter((o) => Math.abs(o.trade) >= 0.5);
      x.after = x.value + x.trade; x.wAfter = (x.after / total) * 100; x.drift = x.w - x.tgt; x.driftAfter = x.wAfter - x.tgt;
      x.empty = x.c !== 'Cash' && !x.rows.length && x.trade > 0.5;
    });
    return { cls, total, sumT: cls.reduce((a, x) => a + x.tgt, 0) };
  }

  // ---------- risk ----------
  async function risk(v) {
    const h = await PF.history(v, { days: 504 });
    const M = await PW.json('market.json').catch(() => null);
    const tb = M && M.fred && M.fred.DGS3MO ? M.fred.DGS3MO.slice(-252).map((x) => x[1]) : [];
    const rf = tb.length ? mean(tb) : 4;
    const series = (vals) => { const r = []; for (let i = 1; i < vals.length; i++) if (isNum(vals[i]) && isNum(vals[i - 1]) && vals[i - 1]) r.push(vals[i] / vals[i - 1] - 1); return r; };
    const stat = (vals) => {
      const r = series(vals), n = r.length;
      if (n < 40) return null;
      const growth = vals[vals.length - 1] / vals[0], annRet = (Math.pow(growth, 252 / n) - 1) * 100, vol = sd(r) * Math.sqrt(252) * 100;
      const down = r.filter((x) => x < 0), dd = Math.sqrt(down.reduce((a, x) => a + x * x, 0) / (n || 1)) * Math.sqrt(252) * 100;
      const sorted = r.slice().sort((a, b) => a - b), q = Math.max(0, Math.floor(n * 0.05) - 1), var95 = -sorted[q] * 100, cvar = -mean(sorted.slice(0, q + 1)) * 100;
      let peak = -Infinity, mdd = 0, worst21 = 0;
      vals.forEach((x, i) => { peak = Math.max(peak, x); mdd = Math.min(mdd, x / peak - 1); if (i >= 21) worst21 = Math.min(worst21, x / vals[i - 21] - 1); });
      return { annRet, vol, sharpe: (annRet - rf) / vol, sortino: dd ? (annRet - rf) / dd : null, var95, cvar, mdd: mdd * 100, worst21: worst21 * 100, best: sorted[n - 1] * 100, worst: sorted[0] * 100, upDays: (r.filter((x) => x > 0).length / n) * 100 };
    };
    const you = stat(h.values), spy = stat(h.spy);
    // each holding's measured sensitivity to the market and to the 10-year yield, from two years of daily moves
    const D = h.D, nD = D.length, start = Math.max(1, nD - 504), HX = { ...(h.H || {}), ...(await PW.hists(['^TNX', 'SPY'])) };
    const daily = (c, diff) => { const o = []; for (let i = start; i < nD; i++) o.push(c && isNum(c[i]) && isNum(c[i - 1]) ? (diff ? c[i] - c[i - 1] : c[i] / c[i - 1] - 1) : null); return o; };
    const slope = (y, x) => { const pr = y.map((a, i) => [x[i], a]).filter(([a, b]) => isNum(a) && isNum(b)); if (pr.length < 60) return 0; const mx = mean(pr.map((q) => q[0])), my = mean(pr.map((q) => q[1])); let c = 0, vv = 0; pr.forEach(([a, b]) => { c += (a - mx) * (b - my); vv += (a - mx) ** 2; }); return vv ? c / vv : 0; };
    const mkt = daily(HX.SPY && HX.SPY.c), rate = daily(HX['^TNX'] && HX['^TNX'].c, true);
    const sens = v.rows.filter((r) => isNum(r.value) && r.value > 0).map((r) => { const y = daily(HX[r.s] && HX[r.s].c); return { s: r.s, value: r.value, beta: slope(y, mkt), rate: slope(y, rate) }; });
    const SCEN = [
      ['A 10% correction', 'A typical pullback', -10, 0], ['Late-2018 selloff', 'Oct–Dec 2018: Fed tightening fears', -19.8, -0.5], ['2022 rate shock', 'Jan–Oct 2022: inflation and fast rate hikes', -25.4, 2.6],
      ['COVID crash', 'Feb–Mar 2020: the fastest bear market on record', -33.9, -1.3], ['Dot-com bust', '2000–2002: technology bubble bursts', -49.1, -1.9], ['2008 financial crisis', 'Oct 2007–Mar 2009', -56.8, -1.5],
      ['Rates up 1 point', 'The 10-year yield rises a full point, stocks unchanged', 0, 1],
    ];
    const scenarios = SCEN.map(([name, about, m, dy]) => {
      const by = sens.map((x) => ({ s: x.s, d: x.value * (x.beta * m / 100 + x.rate * dy) }));
      const d = by.reduce((a, x) => a + x.d, 0);
      return { name, about, m, dy, d, pct: (d / v.total) * 100, by };
    });
    return { you, spy, rf, h, sens, scenarios, start: h.dates[0] };
  }

  // ---------- alerts: what needs a look on this visit ----------
  const DKEY = 'pw.alerts.dismissed';
  const dismissed = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || {}; } catch (e) { return {}; } };
  function dismiss(id, asof) { const d = dismissed(); d[id] = asof; localStorage.setItem(DKEY, JSON.stringify(d)); }
  function alerts({ v, lt, S, cal, today, targets, band = 3 }) {
    const out = [], add = (id, level, title, detail, href) => out.push({ id, level, title, detail, href });
    const days = (d) => PW.daysBetween(today, d);
    if (v) {
      const held = new Map(v.rows.map((r) => [r.s, r]));
      // earnings soon: what you hold, and the biggest companies inside your funds
      const watchCo = new Map(v.rows.filter((r) => r.row && r.row.type === 'stock').map((r) => [r.s, `you hold ${PW.fmt.money(r.value, 0)}`]));
      if (lt) lt.companies.slice(0, 8).forEach((c) => { if (!watchCo.has(c.s)) watchCo.set(c.s, `${PW.fmt.pct(c.pct, 1)} of your money, through your funds`); });
      watchCo.forEach((why, s) => { const r = S.by[s]; if (r && r.earn && r.earn >= today && days(r.earn) <= 3) add('earn:' + s + r.earn, 'watch', `${s} reports ${days(r.earn) === 0 ? 'today' : days(r.earn) === 1 ? 'tomorrow' : `in ${days(r.earn)} days`}`, `${r.n}: ${why}.`, 'stock.html?t=' + s); });
      ((cal && cal.dividends) || []).forEach(([s, ex, amt]) => { const r = held.get(s); if (r && ex >= today && days(ex) <= 5) add('div:' + s + ex, 'info', `${s} goes ex-dividend ${days(ex) === 0 ? 'today' : `in ${days(ex)} days`}`, `${PW.fmt.money(amt, 3)} a share, about ${PW.fmt.money(amt * r.sh, 2)} for your ${PW.fmt.num(r.sh, 3)} shares.`, 'calendar.html'); });
      v.rows.forEach((r) => {
        const row = r.row; if (!row) return;
        if (isNum(row.chg) && Math.abs(row.chg) >= 4) add('mv:' + r.s, 'watch', `${r.s} ${row.chg > 0 ? 'rose' : 'fell'} ${PW.fmt.pct(Math.abs(row.chg), 1)} today`, `About ${PW.fmt.signedMoney(r.day, 0)} on your position.`, 'stock.html?t=' + r.s);
        if (isNum(row.h52) && row.h52 <= -15) add('dd:' + r.s, 'info', `${r.s} is ${PW.fmt.pct(-row.h52, 0)} below its 52-week high`, `${PW.fmt.pct(r.weight, 1)} of your portfolio.`, 'stock.html?t=' + r.s);
      });
      if (targets && Object.keys(targets).length) {
        const rb = rebalance(v, targets, { S });
        const off = rb.rows.filter((x) => Math.abs(x.drift) > band).sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift));
        if (off.length) add('drift:' + off.map((x) => x.s).join(','), 'watch', `${off.length} holding${off.length > 1 ? 's are' : ' is'} outside your ±${band} pt band`, off.slice(0, 4).map((x) => `${x.s} ${x.drift > 0 ? '+' : '−'}${PW.fmt.num(Math.abs(x.drift), 1)} pts`).join(', ') + '.', 'portfolio.html#rebalance');
      }
      const cashW = (v.cash / v.total) * 100;
      if (cashW >= 5) add('cash', 'info', `${PW.fmt.pct(cashW, 1)} of the portfolio is cash`, `${PW.fmt.money(v.cash, 0)} not invested.`, 'portfolio.html#rebalance');
    }
    PW.watch.list().forEach((t) => {
      const r = S.by[t]; if (!r) return;
      if (isNum(r.chg) && Math.abs(r.chg) >= 5) add('w:' + t, 'watch', `${t} on your watchlist ${r.chg > 0 ? 'jumped' : 'dropped'} ${PW.fmt.pct(Math.abs(r.chg), 1)}`, r.n, 'stock.html?t=' + t);
      else if (r.nh === 1 || r.nl === 1) add('wh:' + t, 'info', `${t} on your watchlist hit a 52-week ${r.nh === 1 ? 'high' : 'low'}`, r.n, 'stock.html?t=' + t);
    });
    const d = dismissed(), asof = S.asof;
    return out.filter((a) => d[a.id] !== asof).sort((a, b) => (a.level === b.level ? 0 : a.level === 'watch' ? -1 : 1));
  }

  return { TYPES, txOf, setTx, fromHoldings, sampleTx, parseTxCSV, performance, rebalance, risk, alerts, dismiss, dividendTx, accounts, CLASSES, classOf, rebalanceClasses, corr, fillEven };
})();
