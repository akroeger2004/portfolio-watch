/* The Portfolio page's three professional cards: performance from your transactions, rebalancing to
   target weights, and the risk report with stress tests. Built on PRO (pro.js); also used by the Desk. */
const PRO_UI = (() => {
  'use strict';
  const { el, fmt, isNum } = PW;
  const color = (x) => (isNum(x) ? (x > 0 ? 'var(--up)' : x < 0 ? 'var(--down)' : 'var(--ink-2)') : 'var(--ink-2)');
  const tile = (label, value, foot, tint) => { const v = el('div', { class: 'value', style: { fontSize: '21px', color: tint || 'var(--ink)' }, text: value }); requestAnimationFrame(() => PW.countUp(v)); return el('div', { class: 'tile' }, el('div', { class: 'label', text: label }), v, foot ? el('div', { class: 'foot', text: foot }) : null); };
  const signedPts = (x, d = 1) => `${x >= 0 ? '+' : '−'}${fmt.num(Math.abs(x), d)} pts`;
  const tk = (s) => el('a', { href: 'stock.html?t=' + encodeURIComponent(s), text: s, style: { fontWeight: '650' } });
  const card = (title, right, ...kids) => el('section', { class: 'card section pro-card' }, el('div', { class: 'card-head' }, el('h2', { text: title }), right || null), ...kids);
  const chart = (opt, h) => { const host = el('div', { class: 'pro-chart' }); PW.drawn ? PW.drawn(() => PW.lineChart(host, { height: h || 230, ...opt })) : PW.lineChart(host, { height: h || 230, ...opt }); return host; };
  const note = (t) => el('p', { class: 'muted small', style: { margin: '10px 0 0' }, text: t });

  // ---------- 1. performance from transactions ----------
  function perfCard(ctx) {
    const body = el('div');
    const right = el('div', { class: 'row' });
    const node = card('Performance from your transactions', right, body);
    node.id = 'performance';
    let acct = '';
    const draw = async () => {
      const p = PF.load();
      const tx = PRO.txOf(p), accts = PRO.accounts(p).filter((a) => tx.some((t) => t.acct === a));
      if (acct && !accts.includes(acct)) acct = '';
      right.replaceChildren(
        accts.length > 1 ? PW.seg([['', 'All accounts'], ...accts.map((a) => [a, a])], acct, (k) => { acct = k; draw(); }) : null,
        el('button', { class: 'btn small', type: 'button', onclick: () => addForm() }, 'Add a transaction'),
        el('button', { class: 'btn small', type: 'button', onclick: () => importTx() }, 'Import activity CSV'),
        tx.length ? el('button', { class: 'btn small', type: 'button', title: 'Add the dividends your holdings paid while you held them (about the last 13 months of dividend data)', onclick: async (e) => {
          e.currentTarget.disabled = true;
          const { add, missing } = await PRO.dividendTx(PF.load(), ctx.cal, ctx.today);
          if (add.length) { PRO.setTx(PRO.txOf(PF.load()).concat(add)); draw(); }
          const gap = missing.length ? ` No dividend data for ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}: add those by hand or import your broker's activity.` : '';
          alertBox((add.length ? `Added ${add.length} dividend${add.length > 1 ? 's' : ''} (${fmt.money(add.reduce((a, x) => a + x.amt, 0), 2)}): shares you held on each ex-date × the amount.` : 'No new dividends found for your holdings.') + gap);
        } }, 'Add dividends') : null,
        tx.length ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => { if (confirmClear()) { PRO.setTx([]); draw(); } } }, 'Clear') : null);
      if (!tx.length) {
        body.replaceChildren(el('p', { class: 'muted', text: 'Add your deposits, buys and sells (or import your broker’s activity file) to see your real returns: the time-weighted return that judges the investments, the money-weighted return on your own deposits, what each holding earned and your realized gains.' }),
          el('div', { class: 'row', style: { marginTop: '10px' } }, el('button', { class: 'btn primary', type: 'button', onclick: async () => { PRO.setTx(await PRO.fromHoldings(PF.load())); draw(); } }, 'Start from my holdings'),
            el('span', { class: 'muted small', text: 'One buy per holding at its cost basis on your start date: a quick approximation you can refine.' })));
        return;
      }
      body.replaceChildren(PW.skel(4, true));
      const r = await PRO.performance(p, { acct });
      if (!r) { body.replaceChildren(el('p', { class: 'muted', text: 'No transactions for this account.' })); return; }
      const yr = r.years >= 1;
      const notes = [];
      if (r.hasEst) notes.push(`Started from your holdings’ cost basis on ${fmt.date(r.start)}. Replace these with your actual buys and deposits for exact returns.`);
      if (r.implied) notes.push(`${r.implied} buy${r.implied > 1 ? 's' : ''} had no deposit recorded before ${r.implied > 1 ? 'them' : 'it'}; ${fmt.money(r.implied$, 0)} of new money is assumed to have paid for ${r.implied > 1 ? 'them' : 'it'}.`);
      if (r.mismatch.length) notes.push(`Your transactions don’t add up to your current holdings for ${r.mismatch.slice(0, 5).map((m) => `${m.s} (${fmt.num(m.tx, 3)} vs ${fmt.num(m.have, 3)} shares)`).join(', ')}${r.mismatch.length > 5 ? '…' : ''}. Returns follow the transactions.`);
      const per = r.rows.filter((x) => x.cost || x.value);
      body.replaceChildren(...[
        el('div', { class: 'tiles' },
          tile('Time-weighted return', fmt.signedPct(r.twrTotal, 1), yr ? `${fmt.signedPct(r.twrAnn, 1)} a year · the investments’ own record` : `since ${fmt.date(r.start)} · the investments’ own record`, color(r.twrTotal)),
          tile('S&P 500, same dates', fmt.signedPct(r.spyTotal, 1), yr ? `${fmt.signedPct(r.spyAnn, 1)} a year` : `you are ${signedPts(r.twrTotal - r.spyTotal)} against it`, color(r.spyTotal)),
          tile('Money-weighted return', isNum(r.mwr) ? fmt.signedPct(yr ? r.mwr : r.mwrTotal, 1) : '–', yr ? 'a year, on your actual deposits (IRR)' : 'over the period, on your actual deposits', color(r.mwr)),
          tile('Net deposits', fmt.money(r.netDeposits, 0), `value now ${fmt.money(r.valueNow, 0)}`),
          tile('Gain', fmt.signedMoney(r.gain, 0), 'value now minus everything you put in', color(r.gain)),
          tile('Realized gains', fmt.signedMoney(r.realized.st + r.realized.lt, 0), `short-term ${fmt.signedMoney(r.realized.st, 0)} · long-term ${fmt.signedMoney(r.realized.lt, 0)}`, color(r.realized.st + r.realized.lt))),
        notes.length ? el('div', { class: 'notice', style: { margin: '10px 0' } }, notes.map((t) => el('div', { text: t }))) : null,
        el('div', { class: 'grid cols-2' },
          el('div', null, el('h3', { class: 'pro-h', text: 'Time-weighted return against the S&P 500' }),
            chart({ x: r.dates, yFmt: (y) => fmt.signedPct(y, 0), tipFmt: (y) => fmt.signedPct(y, 2), zero: true, series: [{ name: p.sample ? 'Sample' : 'You', values: r.twr, color: PW.css('--series-1') }, { name: 'S&P 500 (SPY)', values: r.spy, color: PW.css('--ink-3'), width: 1.5 }] })),
          el('div', null, el('h3', { class: 'pro-h', text: 'Value against what you put in' }),
            chart({ x: r.dates, yFmt: (y) => fmt.money(y, 0), tipFmt: (y) => fmt.money(y, 0), series: [{ name: 'Value', values: r.value, color: PW.css('--series-1') }, { name: 'Net deposits', values: r.net, color: PW.css('--ink-3'), width: 1.5, dash: '5 4' }] }))),
        el('h3', { class: 'pro-h', text: 'What each holding earned' }),
        PW.table([
          { key: 's', label: 'Holding', fmt: (x) => tk(x.s) }, { key: 'sh', label: 'Shares now', num: true, fmt: (x) => (x.sh ? fmt.num(x.sh, 3) : 'sold') },
          { key: 'cost', label: 'Bought', num: true, fmt: (x) => fmt.money(x.cost, 0) }, { key: 'proceeds', label: 'Sold', num: true, fmt: (x) => (x.proceeds ? fmt.money(x.proceeds, 0) : '–') },
          { key: 'div', label: 'Dividends', num: true, fmt: (x) => (x.div ? fmt.money(x.div, 2) : '–') }, { key: 'value', label: 'Value now', num: true, fmt: (x) => fmt.money(x.value, 0) },
          { key: 'gain', label: 'Gain', num: true, fmt: (x) => el('span', { style: { color: color(x.gain) }, text: fmt.signedMoney(x.gain, 0) }) },
          { key: 'contrib', label: 'Added to return', num: true, title: 'Percentage points of the time-weighted return that came from this holding', fmt: (x) => el('span', { style: { color: color(x.contrib) }, text: signedPts(x.contrib, 2) }) },
        ], per, { sort: 'gain' }),
        r.realized.rows.length ? [el('h3', { class: 'pro-h', text: 'Realized gains (first in, first out)' }), PW.table([
          { key: 'd', label: 'Sold', fmt: (x) => fmt.date(x.d) }, { key: 's', label: 'Holding', fmt: (x) => tk(x.s) }, { key: 'sh', label: 'Shares', num: true, fmt: (x) => fmt.num(x.sh, 3) },
          { key: 'bought', label: 'Bought', fmt: (x) => fmt.date(x.bought) }, { key: 'buy', label: 'Cost', num: true, fmt: (x) => fmt.price(x.buy) }, { key: 'sell', label: 'Sale', num: true, fmt: (x) => fmt.price(x.sell) },
          { key: 'long', label: 'Term', fmt: (x) => (x.long ? 'Long' : 'Short') }, { key: 'gain', label: 'Gain', num: true, fmt: (x) => el('span', { style: { color: color(x.gain) }, text: fmt.signedMoney(x.gain, 2) }) },
        ], r.realized.rows, { sort: 'd' })] : null,
        el('details', { class: 'pro-tx' }, el('summary', { text: `Your ${r.tx.length} transactions` }), txTable(r.tx)),
        note('Time-weighted return removes the effect of when you added money, so it can be compared with the S&P 500; money-weighted return (IRR) is the yearly rate your own deposits earned. Dividends count only when recorded as transactions. Prices are daily closes.')].flat().filter(Boolean));
    };
    function txTable(tx) {
      return PW.table([
        { key: 'd', label: 'Date', fmt: (x) => fmt.date(x.d) }, { key: 'type', label: 'Type', fmt: (x) => PRO.TYPES[x.type] + (x.est ? ' (est.)' : '') }, { key: 's', label: 'Ticker', fmt: (x) => x.s || '–' },
        { key: 'sh', label: 'Shares', num: true, fmt: (x) => (x.sh ? fmt.num(x.sh, 4) : '–') }, { key: 'px', label: 'Price', num: true, fmt: (x) => (isNum(x.px) ? fmt.price(x.px) : '–') },
        { key: 'amt', label: 'Amount', num: true, sort: (x) => (x.amt != null ? x.amt : (x.sh || 0) * (x.px || 0)), fmt: (x) => fmt.money(x.amt != null ? x.amt : (x.sh || 0) * (x.px || 0), 2) },
        { key: 'acct', label: 'Account', fmt: (x) => x.acct || '–' },
        { key: 'del', label: '', nosort: true, fmt: (x) => el('span', { class: 'row', style: { gap: '2px', flexWrap: 'nowrap' } },
          el('button', { class: 'btn small ghost', type: 'button', title: 'Edit this transaction', onclick: () => addForm(x) }, '✎'),
          el('button', { class: 'btn small ghost', type: 'button', title: 'Delete this transaction', onclick: () => { const all = PRO.txOf(PF.load()); const i = all.findIndex((t) => JSON.stringify(t) === JSON.stringify(x)); if (i >= 0) { all.splice(i, 1); PRO.setTx(all); draw(); } } }, '✕')) },
      ], tx, { sort: 'd', maxHeight: '360px' });
    }
    function addForm(old) {
      body.querySelectorAll('.pro-add').forEach((n) => n.remove());
      const d = el('input', { type: 'date', value: old ? old.d : ctx.today, max: ctx.today, 'aria-label': 'Date' });
      const known = PRO.accounts(PF.load()), listId = 'pro-accts';
      const ac = el('input', { type: 'text', placeholder: 'Account (optional)', 'aria-label': 'Account', list: listId, value: (old && old.acct) || acct || '', style: { width: '150px' } });
      const type = el('select', { 'aria-label': 'Type' }, Object.entries(PRO.TYPES).map(([k, lab]) => el('option', { value: k, text: lab })));
      const s = el('input', { type: 'text', placeholder: 'Ticker', 'aria-label': 'Ticker', style: { textTransform: 'uppercase', width: '90px' } });
      const sh = el('input', { type: 'number', step: 'any', placeholder: 'Shares', 'aria-label': 'Shares', style: { width: '100px' } });
      const px = el('input', { type: 'number', step: 'any', placeholder: 'Price', 'aria-label': 'Price per share', style: { width: '100px' } });
      const amt = el('input', { type: 'number', step: 'any', placeholder: 'Amount $', 'aria-label': 'Amount in dollars', style: { width: '110px' } });
      const msg = el('span', { class: 'muted small' });
      if (old) { type.value = old.type; s.value = old.s || ''; sh.value = old.sh != null ? String(old.sh) : ''; px.value = old.px != null ? String(old.px) : ''; amt.value = old.amt != null ? String(old.amt) : ''; }
      const sync = () => { const trade = type.value === 'buy' || type.value === 'sell'; sh.style.display = px.style.display = trade ? '' : 'none'; amt.style.display = trade ? 'none' : ''; s.style.display = trade || type.value === 'div' ? '' : 'none'; };
      type.addEventListener('change', sync); sync();
      const box = el('div', { class: 'notice row pro-add' }, el('b', { text: old ? 'Edit' : 'New' }), d, type, s, sh, px, amt, ac, el('datalist', { id: listId }, known.map((a) => el('option', { value: a }))),
        el('button', { class: 'btn small primary', type: 'button', onclick: () => {
          const t = { d: d.value, type: type.value };
          if (t.type === 'buy' || t.type === 'sell') { t.s = s.value.trim().toUpperCase(); t.sh = +sh.value; t.px = px.value ? +px.value : null; if (!t.s || !(t.sh > 0)) { msg.textContent = 'Enter a ticker and a number of shares.'; return; } }
          else { t.amt = +amt.value; if (t.type === 'div' && s.value) t.s = s.value.trim().toUpperCase(); if (!(t.amt > 0)) { msg.textContent = 'Enter an amount.'; return; } }
          if (!t.d) { msg.textContent = 'Pick a date.'; return; }
          if (ac.value.trim()) t.acct = ac.value.trim();
          const all = PRO.txOf(PF.load());
          if (old) { const i = all.findIndex((q) => JSON.stringify(q) === JSON.stringify(old)); if (i >= 0) all.splice(i, 1); }
          PRO.setTx(all.concat([t])); box.remove(); draw();
        } }, old ? 'Save' : 'Add'), el('button', { class: 'btn small ghost', type: 'button', onclick: () => box.remove() }, 'Cancel'), msg);
      body.prepend(box);
    }
    function importTx() {
      body.querySelectorAll('.pro-add').forEach((n) => n.remove());
      const ac = el('input', { type: 'text', placeholder: 'Account name (optional)', 'aria-label': 'Account name', list: 'pro-accts2', style: { width: '190px' } });
      const f = el('input', { type: 'file', accept: '.csv,text/csv', style: { display: 'none' } });
      const box = el('div', { class: 'notice row pro-add' }, el('b', { text: 'Import' }), el('span', { class: 'muted small', text: 'Fidelity, Schwab or Vanguard activity export, or columns date, type, symbol, shares, price, amount.' }), ac,
        el('datalist', { id: 'pro-accts2' }, PRO.accounts(PF.load()).map((a) => el('option', { value: a }))), el('button', { class: 'btn small primary', type: 'button', onclick: () => f.click() }, 'Choose the file'), el('button', { class: 'btn small ghost', type: 'button', onclick: () => box.remove() }, 'Cancel'), f);
      body.prepend(box);
      f.addEventListener('change', async () => {
        const file = f.files[0]; if (!file) return;
        box.remove();
        const { tx, skipped } = PRO.parseTxCSV(await file.text(), { acct: ac.value.trim() || undefined });
        if (!tx.length) { alertBox(`No transactions found in that file${skipped ? ` (${skipped} rows skipped)` : ''}. Use columns date, type, symbol, shares, price, amount, or your broker’s activity export.`); return; }
        const keep = PRO.txOf(PF.load()).filter((t) => !t.est && (!ac.value.trim() || t.acct !== ac.value.trim()));
        PRO.setTx(keep.concat(tx)); draw();
        alertBox(`Imported ${tx.length} transactions${skipped ? `; skipped ${skipped} rows that were not deposits, trades, dividends or fees` : ''}.`);
      });
    }
    const alertBox = (t) => { const n = el('div', { class: 'notice', text: t }); body.prepend(n); setTimeout(() => n.remove(), 8000); };
    const confirmClear = () => window.confirm('Delete all your transactions from this browser?');
    draw();
    return node;
  }

  // ---------- 2. rebalancing ----------
  function rebalCard(ctx) {
    const { v, S } = ctx;
    const p = PF.load();
    let targets = p.targets && Object.keys(p.targets).length ? { ...p.targets } : Object.fromEntries(v.rows.map((r) => [r.s, +((r.value / v.total) * 100).toFixed(1)]));
    const opts = { sell: false, add: 500, band: 3, useCash: false };
    const out = el('div'), summary = el('div');
    const save = () => { PF.save({ ...PF.load(), targets }); };
    const presets = el('div', { class: 'row' },
      el('span', { class: 'muted small', text: 'Start from:' }),
      el('button', { class: 'btn small', type: 'button', onclick: () => { targets = Object.fromEntries(v.rows.map((r) => [r.s, +((r.value / v.total) * 100).toFixed(1)])); save(); draw(); } }, 'My current weights'),
      el('button', { class: 'btn small', type: 'button', onclick: () => { const n = v.rows.length; targets = Object.fromEntries(v.rows.map((r) => [r.s, +(100 / n).toFixed(2)])); save(); draw(); } }, 'Equal weights'),
      el('button', { class: 'btn small', type: 'button', onclick: () => { targets = {}; save(); draw(); } }, 'Clear'));
    const mode = PW.seg([['buy', 'New money only'], ['sell', 'Buy and sell']], 'buy', (k) => { opts.sell = k === 'sell'; draw(); });
    let by = (p.classTargets && Object.keys(p.classTargets).length && !(p.targets && Object.keys(p.targets).length)) ? 'class' : 'holding';
    let classTargets = p.classTargets && Object.keys(p.classTargets).length ? { ...p.classTargets } : (() => { const r = PRO.rebalanceClasses(v, {}, {}); const o = Object.fromEntries(r.cls.map((x) => [x.c, +x.w.toFixed(1)])); const big = r.cls.slice().sort((x, y) => y.w - x.w)[0].c; o[big] = +(o[big] + 100 - Object.values(o).reduce((q, z) => q + z, 0)).toFixed(1); return o; })();
    const byBox = PW.seg([['holding', 'By holding'], ['class', 'By asset class']], by, (k) => { by = k; draw(); });
    const add = el('input', { type: 'number', min: '0', step: '50', value: String(opts.add), 'aria-label': 'New money to invest', style: { width: '110px' } });
    const band = el('input', { type: 'number', min: '0', step: '0.5', value: String(opts.band), 'aria-label': 'Drift band in points', style: { width: '70px' } });
    const useCash = el('input', { type: 'checkbox', 'aria-label': 'Also invest spare cash' });
    add.addEventListener('input', () => { opts.add = +add.value || 0; draw(); });
    band.addEventListener('input', () => { opts.band = +band.value || 0; draw(); });
    useCash.addEventListener('change', () => { opts.useCash = useCash.checked; draw(); });
    const newT = el('input', { type: 'text', placeholder: 'Add a ticker', 'aria-label': 'Add a ticker to the targets', style: { width: '120px', textTransform: 'uppercase' } });
    const addT = () => { const t = newT.value.trim().toUpperCase(); if (t && (S.by[t] || t === 'CASH')) { targets[t] = targets[t] || 0; newT.value = ''; save(); draw(); } };
    newT.addEventListener('keydown', (e) => { if (e.key === 'Enter') addT(); });
    function draw() {
      if (by === 'class') return drawClasses();
      presets.style.visibility = '';
      const r = PRO.rebalance(v, targets, { ...opts, S });
      const inBand = (x) => Math.abs(x) <= opts.band;
      summary.replaceChildren(el('div', { class: 'tiles' },
        tile('Targets add up to', fmt.pct(r.sumT, 1), Math.abs(r.sumT - 100) < 0.05 ? 'ready' : `${r.sumT > 100 ? 'over' : 'short of'} 100% by ${fmt.num(Math.abs(r.sumT - 100), 1)}`, Math.abs(r.sumT - 100) < 0.05 ? 'var(--up)' : 'var(--down)'),
        tile('Largest drift now', `${fmt.num(r.maxDrift, 1)} pts`, `${r.rows.filter((x) => !inBand(x.drift)).length} outside your ±${fmt.num(opts.band, 1)} band`, r.maxDrift > opts.band ? 'var(--down)' : 'var(--up)'),
        tile('To buy', fmt.money(r.buys, 0), opts.sell ? 'across the underweights' : 'from new money'),
        opts.sell ? tile('To sell', fmt.money(r.sells, 0), v.taxable && r.realizes > 0 ? `realizes about ${fmt.money(r.realizes, 0)} of gains (average cost)` : 'from the overweights', r.realizes > 0 ? 'var(--down)' : null) : null,
        tile('Largest drift after', `${fmt.num(Math.max(0, ...r.rows.map((x) => Math.abs(x.driftAfter))), 1)} pts`, 'once these trades are done')));
      out.replaceChildren(PW.table([
        { key: 's', label: 'Holding', fmt: (x) => tk(x.s) },
        { key: 'w', label: 'Now', num: true, fmt: (x) => fmt.pct(x.w, 1) },
        { key: 'tgt', label: 'Target %', num: true, fmt: (x) => { const i = el('input', { type: 'number', min: '0', max: '100', step: '0.5', value: String(x.tgt), 'aria-label': `Target for ${x.s}`, class: 'pro-tgt' }); i.addEventListener('change', () => { targets[x.s] = Math.max(0, +i.value || 0); save(); draw(); }); return i; } },
        { key: 'drift', label: 'Drift', num: true, fmt: (x) => el('span', { class: 'pro-drift' + (inBand(x.drift) ? '' : ' out'), text: signedPts(x.drift) }) },
        { key: 'trade', label: 'Trade', num: true, fmt: (x) => (Math.abs(x.trade) < 0.5 ? '–' : el('span', { style: { color: x.trade > 0 ? 'var(--up)' : 'var(--down)' }, text: `${x.trade > 0 ? 'Buy' : 'Sell'} ${fmt.money(Math.abs(x.trade), 0)}` })) },
        { key: 'shares', label: 'Shares', num: true, fmt: (x) => (isNum(x.shares) && Math.abs(x.trade) >= 0.5 ? fmt.num(Math.abs(x.shares), 3) : '–') },
        { key: 'wAfter', label: 'After', num: true, fmt: (x) => fmt.pct(x.wAfter, 1) },
        { key: 'bar', label: 'Now → target', nosort: true, fmt: (x) => { const max = Math.max(...r.rows.map((q) => Math.max(q.w, q.tgt, q.wAfter)), 1); return el('div', { class: 'pro-bars' }, el('i', { class: 'now', style: { width: (x.w / max) * 100 + '%' } }), el('i', { class: 'tg', style: { left: (x.tgt / max) * 100 + '%' } }), el('i', { class: 'af', style: { width: (x.wAfter / max) * 100 + '%' } })); } },
        { key: 'x', label: '', nosort: true, fmt: (x) => (v.rows.some((q) => q.s === x.s) ? '' : el('button', { class: 'btn small ghost', type: 'button', onclick: () => { delete targets[x.s]; save(); draw(); } }, '✕')) },
      ], r.rows, { sort: 'w' }), el('div', { class: 'row', style: { marginTop: '8px' } }, el('span', { class: 'muted small', text: `Cash: ${fmt.pct(r.cashNow, 1)} now → ${fmt.pct(r.cashAfter, 1)} after (target ${fmt.pct(r.cashT, 1)}).` }), el('span', { class: 'spacer' }), newT, el('button', { class: 'btn small', type: 'button', onclick: addT }, 'Add target')));
    }
    function drawClasses() {
      presets.style.visibility = 'hidden';
      const r = PRO.rebalanceClasses(v, classTargets, opts);
      const inBand = (x) => Math.abs(x) <= opts.band;
      summary.replaceChildren(el('div', { class: 'tiles' },
        tile('Targets add up to', fmt.pct(r.sumT, 1), Math.abs(r.sumT - 100) < 0.05 ? 'ready' : `${r.sumT > 100 ? 'over' : 'short of'} 100% by ${fmt.num(Math.abs(r.sumT - 100), 1)}`, Math.abs(r.sumT - 100) < 0.05 ? 'var(--up)' : 'var(--down)'),
        tile('Largest drift now', `${fmt.num(Math.max(...r.cls.map((x) => Math.abs(x.drift))), 1)} pts`, `${r.cls.filter((x) => !inBand(x.drift)).length} classes outside ±${fmt.num(opts.band, 1)}`),
        tile('To buy', fmt.money(r.cls.filter((x) => x.trade > 0).reduce((a, x) => a + x.trade, 0), 0), opts.sell ? 'across the underweight classes' : 'from new money'),
        opts.sell ? tile('To sell', fmt.money(-r.cls.filter((x) => x.trade < 0).reduce((a, x) => a + x.trade, 0), 0), 'from the overweight classes') : null));
      out.replaceChildren(PW.table([
        { key: 'c', label: 'Asset class', fmt: (x) => el('b', { text: x.c }) },
        { key: 'w', label: 'Now', num: true, fmt: (x) => fmt.pct(x.w, 1) },
        { key: 'tgt', label: 'Target %', num: true, fmt: (x) => { const i = el('input', { type: 'number', min: '0', max: '100', step: '0.5', value: String(x.tgt), 'aria-label': `Target for ${x.c}`, class: 'pro-tgt' }); i.addEventListener('change', () => { classTargets[x.c] = Math.max(0, +i.value || 0); PF.save({ ...PF.load(), classTargets }); draw(); }); return i; } },
        { key: 'drift', label: 'Drift', num: true, fmt: (x) => el('span', { class: 'pro-drift' + (inBand(x.drift) ? '' : ' out'), text: signedPts(x.drift) }) },
        { key: 'trade', label: 'Trade', num: true, fmt: (x) => (Math.abs(x.trade) < 0.5 ? '–' : el('span', { style: { color: x.trade > 0 ? 'var(--up)' : 'var(--down)' }, text: `${x.trade > 0 ? 'Buy' : 'Sell'} ${fmt.money(Math.abs(x.trade), 0)}` })) },
        { key: 'wAfter', label: 'After', num: true, fmt: (x) => fmt.pct(x.wAfter, 1) },
        { key: 'orders', label: 'Orders', nosort: true, fmt: (x) => (x.empty ? el('span', { class: 'muted small', text: 'You hold nothing in this class yet: add a fund in “By holding”.' }) : el('span', { class: 'small' }, x.orders.map((o) => [el('b', { text: o.s }), ` ${o.trade > 0 ? 'buy' : 'sell'} ${fmt.money(Math.abs(o.trade), 0)}`, el('span', { class: 'muted', text: o.price ? ` (${fmt.num(Math.abs(o.trade) / o.price, 3)} sh)` : '' }), '  ']))) },
        { key: 'h', label: 'Holdings', nosort: true, fmt: (x) => el('span', { class: 'muted small', text: x.rows.map((q) => q.s).join(', ') || '–' }) },
      ], r.cls, { sort: null }));
    }
    draw();
    const node = card('Rebalance to your targets', presets,
      el('div', { class: 'row pro-ctl' }, byBox, mode, el('label', { class: 'row' }, el('span', { class: 'muted small', text: 'New money $' }), add), el('label', { class: 'row' }, useCash, el('span', { class: 'muted small', text: 'also invest spare cash' })),
        el('label', { class: 'row' }, el('span', { class: 'muted small', text: 'Drift band ±' }), band, el('span', { class: 'muted small', text: 'pts' }))),
      summary, out, note('Set a target weight for each holding (and CASH if you like). “New money only” puts deposits into the holdings furthest below target, so nothing is sold; “Buy and sell” trades every holding back to target. Targets are saved in this browser and the Desk’s deposit planner can use them. Not advice: check costs, taxes and your broker’s minimums.'));
    node.id = 'rebalance';
    return node;
  }

  // ---------- 3. risk and stress tests ----------
  function riskCard(ctx) {
    const { v } = ctx;
    const body = el('div', null, PW.skel(5, true));
    const node = card('Risk report and stress tests', el('span', { class: 'muted small', text: 'Your current holdings, measured over two years' }), body);
    node.id = 'risk';
    PRO.risk(v).then((R) => {
      const y = R.you, s = R.spy;
      if (!y) { body.replaceChildren(el('p', { class: 'muted', text: 'Not enough price history to measure risk.' })); return; }
      const vs = (a, b, f) => `S&P 500 ${f(b)}`;
      const selected = el('div');
      const showScen = (sc) => selected.replaceChildren(el('h3', { class: 'pro-h', text: `${sc.name}: by holding` }), PW.bars(sc.by.slice().sort((a, b) => a.d - b.d).map((x) => ({ label: x.s, value: x.d })), { fmt: (x) => fmt.signedMoney(x, 0) }));
      body.replaceChildren(
        el('div', { class: 'tiles' },
          tile('Sharpe ratio', fmt.num(y.sharpe, 2), `${vs(y.sharpe, s && s.sharpe, (x) => fmt.num(x, 2))} · return per unit of risk`),
          tile('Sortino ratio', fmt.num(y.sortino, 2), `${vs(y.sortino, s && s.sortino, (x) => fmt.num(x, 2))} · counts only downside swings`),
          tile('Volatility', fmt.pct(y.vol, 1), vs(y.vol, s && s.vol, (x) => fmt.pct(x, 1)) + ' · a year'),
          tile('Bad day (95% VaR)', fmt.money((y.var95 / 100) * v.total, 0), `${fmt.pct(y.var95, 2)}: 1 day in 20 is worse · average of those ${fmt.money((y.cvar / 100) * v.total, 0)}`, 'var(--down)'),
          tile('Worst month', fmt.pct(y.worst21, 1), vs(y.worst21, s && s.worst21, (x) => fmt.pct(x, 1)), 'var(--down)'),
          tile('Largest drop from a high', fmt.pct(y.mdd, 1), vs(y.mdd, s && s.mdd, (x) => fmt.pct(x, 1)), 'var(--down)')),
        el('div', { class: 'grid cols-2' },
          el('div', null, el('h3', { class: 'pro-h', text: 'Stress tests: estimated effect on today’s portfolio' }),
            el('div', { class: 'pro-scen' }, R.scenarios.map((sc) => {
              const b = el('button', { type: 'button', class: 'pro-sc', onclick: () => { node.querySelectorAll('.pro-sc').forEach((q) => q.classList.remove('on')); b.classList.add('on'); showScen(sc); } },
                el('span', { class: 'n' }, el('b', { text: sc.name }), el('em', { text: sc.about })), el('span', { class: 'bar' }, el('i', { style: { width: Math.min(100, Math.abs(sc.pct) * 1.6) + '%', background: sc.d < 0 ? 'var(--down-fill)' : 'var(--up-fill)' } })),
                el('span', { class: 'v', style: { color: color(sc.d) } }, el('b', { text: fmt.signedMoney(sc.d, 0) }), el('em', { text: fmt.signedPct(sc.pct, 1) })));
              return b;
            }))),
          el('div', null, selected)),
        el('h3', { class: 'pro-h', text: 'What drives it: each holding’s measured sensitivity' }),
        PW.table([
          { key: 's', label: 'Holding', fmt: (x) => tk(x.s) }, { key: 'value', label: 'Value', num: true, fmt: (x) => fmt.money(x.value, 0) },
          { key: 'beta', label: 'Market beta', num: true, title: 'Moves this much for each 1% the S&P 500 moves', fmt: (x) => fmt.num(x.beta, 2) },
          { key: 'm', label: 'If the S&P 500 falls 10%', num: true, sort: (x) => x.value * x.beta, fmt: (x) => el('span', { style: { color: 'var(--down)' }, text: fmt.signedMoney(-x.value * x.beta * 0.1, 0) }) },
          { key: 'rate', label: 'If the 10-year rises 1 pt', num: true, sort: (x) => x.value * x.rate, fmt: (x) => el('span', { style: { color: color(x.value * x.rate) }, text: fmt.signedMoney(x.value * x.rate, 0) }) },
        ], R.sens, { sort: 'value' }),
        note(`Ratios use daily returns of your current holdings over two years and a ${fmt.num(R.rf, 2)}% risk-free rate (the 3-month Treasury bill). Stress tests apply each period’s S&P 500 fall and 10-year yield change through every holding’s measured beta and rate sensitivity; in real crises correlations rise, so losses can be larger. Estimates, not forecasts.`));
      const first = node.querySelector('.pro-sc:nth-child(6)') || node.querySelector('.pro-sc');
      if (first) first.click();
    }).catch((e) => { console.error(e); body.replaceChildren(el('p', { class: 'muted', text: 'Could not load the price histories.' })); });
    return node;
  }

  // ---------- alerts ----------
  function alertsCard(ctx) {
    const node = el('section', { class: 'card section pro-alerts' });
    const draw = () => {
      const list = PRO.alerts({ ...ctx, targets: (PF.load() || {}).targets });
      if (!list.length) { node.replaceChildren(el('div', { class: 'pa-none' }, el('b', { text: 'Nothing needs a look today.' }), el('span', { class: 'muted small', text: ' Alerts cover earnings and ex-dividend dates for what you own, drift from your targets, big moves and your watchlist.' }))); return; }
      node.replaceChildren(el('div', { class: 'card-head' }, el('h2', { text: `${list.length} thing${list.length > 1 ? 's' : ''} to look at` }), el('span', { class: 'muted small', text: 'Dismissed alerts come back only if they still apply after the next close' })),
        el('div', { class: 'pa-list' }, list.map((a) => el('div', { class: 'pa pa-' + a.level }, el('i'), el('div', null, a.href ? el('a', { href: a.href, text: a.title }) : el('b', { text: a.title }), el('span', { text: a.detail })),
          el('button', { type: 'button', class: 'btn small ghost', title: 'Dismiss until the next close', onclick: () => { PRO.dismiss(a.id, ctx.S.asof); draw(); } }, '✕')))));
    };
    draw();
    return node;
  }

  // ---------- the Portfolio page's section bar ----------
  function nav(main) {
    const want = [['Holdings', /^Holdings$/], ['Returns', /^Performance from your transactions$/], ['Risk', /^Risk report/], ['Rebalance', /^Rebalance to your targets$/],
      ['Exposure', /^What you really own|^Where your money is/], ['Map', /^Holdings map/], ['Findings', /^Things to look at|^What the numbers say/],
      ['Deposit', /^Deposit calculator/], ['What if', /^What if/], ['Upcoming', /^Coming up/], ['Watchlist', /^Watchlist/]];
    const links = [];
    want.forEach(([label, re]) => {
      const h = [...main.querySelectorAll('section h2')].find((x) => re.test(x.textContent.trim()));
      if (!h) return;
      const sec = h.closest('section');
      if (!sec.id) sec.id = 'pf-' + label.toLowerCase().replace(/[^a-z]+/g, '-');
      links.push([label, sec]);
    });
    if (links.length < 3) return null;
    const bar = el('nav', { class: 'pf-nav', 'aria-label': 'Sections of this page' }, links.map(([label, sec]) => el('a', { href: '#' + sec.id, 'data-id': sec.id, text: label, onclick: (e) => { e.preventDefault(); window.scrollTo({ top: sec.getBoundingClientRect().top + scrollY - bar.offsetHeight - topOff() - 10, behavior: 'smooth' }); } })));
    const topOff = () => { const t = document.querySelector('.topbar'); return t ? t.offsetHeight : 0; };
    const place = () => { bar.style.top = topOff() + 'px'; };
    place(); addEventListener('resize', place);
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) bar.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.id === e.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
    links.forEach(([, sec]) => io.observe(sec));
    return bar;
  }

  return { perfCard, rebalCard, riskCard, alertsCard, nav };
})();
