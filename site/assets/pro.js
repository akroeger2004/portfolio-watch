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
  function parseTxCSV(text) {
    const rows = PF.parseCSV(text).filter((r) => r.some((c) => String(c).trim()));
    if (!rows.length) return { tx: [], skipped: 0 };
    const hi = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /action|type|transaction/i.test(c)));
    const head = (hi >= 0 ? rows[hi] : rows[0]).map((c) => String(c).trim().toLowerCase());
    const col = (re) => head.findIndex((h) => re.test(h));
    const ci = { d: col(/date/), a: col(/^action|^type|transaction|activity/), s: col(/symbol|ticker/), sh: col(/quantity|shares/), px: col(/^price/), amt: col(/amount|net/) };
    const iso = (x) => { const s = String(x).trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return null; };
    const num = (x) => { const v = parseFloat(String(x).replace(/[$,\s]/g, '')); return isNum(v) ? v : null; };
    const kind = (a) => {
      const s = String(a).toUpperCase();
      if (/REINVEST/.test(s)) return 'buy';
      if (/BOUGHT|^BUY/.test(s)) return 'buy';
      if (/SOLD|^SELL/.test(s)) return 'sell';
      if (/DIVIDEND|INTEREST|DISTRIBUTION/.test(s)) return 'div';
      if (/FEE|COMMISSION/.test(s)) return 'fee';
      if (/WITHDRAW|DISBURSE|TRANSFER(RED)? OUT|DEBIT/.test(s)) return 'withdraw';
      if (/DEPOSIT|CONTRIBUTION|TRANSFER|EFT|RECEIVED|ELECTRONIC FUNDS/.test(s)) return 'deposit';
      return null;
    };
    const tx = []; let skipped = 0;
    rows.slice(hi >= 0 ? hi + 1 : 1).forEach((r) => {
      const d = iso(r[ci.d]), t = kind(r[ci.a]), s = ci.s >= 0 ? String(r[ci.s] || '').trim().toUpperCase() : '', sh = ci.sh >= 0 ? num(r[ci.sh]) : null, px = ci.px >= 0 ? num(r[ci.px]) : null, amt = ci.amt >= 0 ? num(r[ci.amt]) : null;
      if (!d || !t) { skipped++; return; }
      if (t === 'buy' || t === 'sell') { if (!s || !sh) { skipped++; return; } tx.push({ d, type: t, s, sh: Math.abs(sh), px: px ? Math.abs(px) : amt && sh ? Math.abs(amt / sh) : null }); }
      else if (amt == null) skipped++;
      else tx.push({ d, type: t, s: t === 'div' && s ? s : undefined, amt: Math.abs(amt) });
    });
    return { tx, skipped };
  }

  // ---------- replay: value every trading day from the transactions ----------
  async function performance(p) {
    const tx = txOf(p);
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
    const mismatch = (p.positions || []).map((x) => ({ s: x.s, have: x.sh, tx: sh[x.s] || 0 })).filter((x) => Math.abs(x.have - x.tx) > Math.max(0.001, x.have * 0.01))
      .concat(holdNow.filter(([s]) => !(p.positions || []).some((x) => x.s === s)).map(([s, x]) => ({ s, have: 0, tx: x })));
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

  return { TYPES, txOf, setTx, fromHoldings, sampleTx, parseTxCSV, performance, rebalance, risk };
})();
