"""Finance-math tests, run in a real browser against site/assets/pro.js.

Each case is small enough to work out by hand; the expected answers are written next to it.
Price history is stubbed (PW.dates / PW.hists), so these tests need no market data.
Run against a local server of site/:  BASE=http://127.0.0.1:8000/ python tests/finance_browser.py
Not collected by pytest."""
import json
import os
import sys
from datetime import date

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8000/")

JS = r"""
async () => {
  const out = {};
  const stub = (D, H) => { PW.dates = async () => D; PW.hists = async () => H; };

  // A. two deposits, prices 100 -> 120 -> 90. TWR = 1.2 * 0.75 - 1 = -10%. Accounts: B's deposit is filtered out.
  stub(['2025-01-02', '2025-07-01', '2026-01-02'], { X: { c: [100, 120, 90] }, SPY: { c: [500, 550, 600] } });
  const txA = [
    { d: '2025-01-02', type: 'deposit', amt: 1000, acct: 'A' }, { d: '2025-01-02', type: 'buy', s: 'X', sh: 10, px: 100, acct: 'A' },
    { d: '2025-07-01', type: 'deposit', amt: 1200, acct: 'A' }, { d: '2025-07-01', type: 'buy', s: 'X', sh: 10, px: 120, acct: 'A' },
    { d: '2025-01-02', type: 'deposit', amt: 5000, acct: 'B' },
  ];
  const a = await PRO.performance({ tx: txA, positions: [] }, { acct: 'A' });
  const all = await PRO.performance({ tx: txA, positions: [] });
  out.A = { twr: a.twrTotal, twrAnn: a.twrAnn, value: a.valueNow, net: a.netDeposits, gain: a.gain, mwr: a.mwr, spy: a.spyTotal,
            contribX: a.rows.find((r) => r.s === 'X').contrib, allValue: all.valueNow, accounts: PRO.accounts({ tx: txA, positions: [] }) };

  // B. no deposits recorded (both buys imply new money), then a FIFO sale of 15 shares across two lots.
  stub(['2024-01-02', '2025-06-02', '2025-09-02'], { X: { c: [100, 150, 200] }, SPY: { c: [1, 1, 1] } });
  const b = await PRO.performance({ tx: [
    { d: '2024-01-02', type: 'buy', s: 'X', sh: 10, px: 100 }, { d: '2025-06-02', type: 'buy', s: 'X', sh: 10, px: 150 },
    { d: '2025-09-02', type: 'sell', s: 'X', sh: 15, px: 200 }], positions: [{ s: 'X', sh: 5 }] });
  out.B = { lt: b.realized.lt, st: b.realized.st, lots: b.realized.rows.length, implied: b.implied, implied$: b.implied$, cash: b.cash,
            value: b.valueNow, twr: b.twrTotal, mismatch: b.mismatch.length };

  // C. rebalance A 60% / B 40% to 50/50
  const v = { total: 1000, cash: 0, rows: [{ s: 'A', value: 600, price: 10, sh: 60, cost: 500 }, { s: 'B', value: 400, price: 20, sh: 20, cost: 400 }] };
  const c1 = PRO.rebalance(v, { A: 50, B: 50 }, { add: 200 });
  const c2 = PRO.rebalance(v, { A: 50, B: 50 }, { sell: true });
  const T = (r, s) => r.rows.find((x) => x.s === s);
  out.C = { addA: T(c1, 'A').trade, addB: T(c1, 'B').trade, addBsh: T(c1, 'B').shares, wA: T(c1, 'A').wAfter,
            sellA: T(c2, 'A').trade, sellB: T(c2, 'B').trade, realizes: c2.realizes, maxDrift: c2.maxDrift };

  // D. asset classes: US 600, bonds 300, cash 100; targets 60/30/10 with $100 more
  const vD = { total: 1000, cash: 100, rows: [
    { s: 'US1', value: 400, price: 10, row: { type: 'stock', ctry: 'United States', sec: 'Technology' } },
    { s: 'US2', value: 200, price: 10, row: { type: 'etf', n: 'Vanguard S&P 500 ETF' } },
    { s: 'BD', value: 300, price: 10, row: { type: 'etf', n: 'Vanguard Total Bond Market Index Fund' } }] };
  const d = PRO.rebalanceClasses(vD, { 'US stocks': 60, Bonds: 30, Cash: 10 }, { add: 100 });
  const K = (c) => d.cls.find((x) => x.c === c);
  out.D = { us: K('US stocks').trade, bonds: K('Bonds').trade, us1: K('US stocks').orders.find((o) => o.s === 'US1').trade,
            classes: ['VXUS', 'VNQ', 'TSM'].map((s, i) => PRO.classOf([{ type: 'etf', n: 'Vanguard Total International Stock' }, { type: 'etf', n: 'Vanguard Real Estate Index Fund' }, { type: 'stock', ctry: 'Taiwan' }][i])) };

  // E. correlation and F. the even fill used by the Desk's deposit planner
  const x = Array.from({ length: 50 }, (_, i) => i + 1);
  out.E = { pos: PRO.corr(x, x.map((q) => 2 * q + 3)), neg: PRO.corr(x, x.map((q) => -q)), short: PRO.corr(x.slice(0, 10), x.slice(0, 10)),
            gaps: PRO.corr([1, null, 3, 4].concat(x), [2, 5, null, 8].concat(x.map((q) => 2 * q)), 3) };
  out.F = { even: PRO.fillEven([100, 300, 600], 300), past: PRO.fillEven([100, 300], 1000) };

  // G. broker activity files
  const FID = 'Run Date,Action,Symbol,Description,Type,Quantity,Price ($),Commission ($),Fees ($),Accrued Interest ($),Amount ($),Settlement Date\n'
    + '01/03/2026,Electronic Funds Transfer Received (Cash),,No Description,Cash,0,,,,,2500,\n'
    + '01/04/2026,YOU BOUGHT VANGUARD TOTAL STOCK MKT (VTI) (Cash),VTI,VANGUARD,Cash,5,300,,,,-1500,01/06/2026\n'
    + '01/04/2026,YOU BOUGHT FIDELITY GOVERNMENT MONEY MARKET (SPAXX) (Cash),SPAXX,FIDELITY GOVT,Cash,1000,1,,,,-1000,\n'
    + '03/30/2026,DIVIDEND RECEIVED VANGUARD TOTAL STOCK (VTI) (Cash),VTI,VANGUARD,Cash,0,,,,,4.1,\n'
    + '03/30/2026,REINVESTMENT VANGUARD TOTAL STOCK (VTI) (Cash),VTI,VANGUARD,Cash,0.013,315.38,,,,-4.1,\n';
  const SCH = '"Date","Action","Symbol","Description","Quantity","Price","Fees & Comm","Amount"\n'
    + '"03/02/2026","MoneyLink Transfer","","Tfr BANK","","","","$2,000.00"\n'
    + '"03/03/2026","Buy","VTI","VANGUARD","5","$300.10","","-$1,500.50"\n'
    + '"06/20/2026","Reinvest Dividend","VTI","VANGUARD","","","","$4.50"\n'
    + '"06/20/2026","Reinvest Shares","VTI","VANGUARD","0.015","$300.00","","-$4.50"\n'
    + '"09/01/2026","MoneyLink Transfer","","Tfr BANK","","","","-$100.00"\n';
  const VAN = 'Account Number,Trade Date,Settlement Date,Transaction Type,Transaction Description,Investment Name,Symbol,Shares,Share Price,Principal Amount,Commission Fees,Net Amount,Accrued Interest,Account Type\n'
    + '123,2026-02-02,2026-02-02,Funds Received,Electronic Bank Transfer,Vanguard Federal Money Market,VMFXX,0,1,3000,0,3000,0,CASH\n'
    + '123,2026-02-03,2026-02-04,Buy,Buy,Vanguard Total Bond,BND,20,72.5,-1450,0,-1450,0,CASH\n'
    + '123,2026-03-31,2026-03-31,Dividend,Dividend Received,Vanguard Total Bond,BND,0,0,5.2,0,5.2,0,CASH\n';
  const sig = (r) => r.tx.map((t) => [t.d, t.type, t.s || '', t.sh || 0, t.px || 0, t.amt || 0].join('|'));
  out.G = { fid: sig(PRO.parseTxCSV(FID)), fidSkipped: PRO.parseTxCSV(FID).skipped, sch: sig(PRO.parseTxCSV(SCH)), van: sig(PRO.parseTxCSV(VAN)),
            acct: PRO.parseTxCSV(VAN, { acct: 'IRA' }).tx.every((t) => t.acct === 'IRA') };

  // H. dividends from the calendar: shares held on each ex-date x the amount; no duplicates on a second run
  const txH = [{ d: '2026-01-05', type: 'buy', s: 'X', sh: 10, px: 50 }, { d: '2026-03-01', type: 'sell', s: 'X', sh: 4, px: 55 }];
  const cal = { dividends: [['X', '2026-02-10', 0.5, '2026-02-20'], ['X', '2026-04-10', 0.5, '2026-04-20'], ['X', '2025-12-01', 0.5, '2025-12-10'], ['Y', '2026-02-10', 1, null], ['X', '2026-05-01', 0.5, null]] };
  const HH = { X: { d: [['2026-01-20', 0.25, '2026-01-25'], ['2026-02-10', 0.5, '2026-02-20']] }, Z: {} };
  const txZ = txH.concat([{ d: '2026-01-05', type: 'buy', s: 'Z', sh: 1, px: 10 }]);
  const h1 = await PRO.dividendTx({ tx: txZ }, cal, '2026-04-15', HH);
  out.H = { first: h1.add.map((t) => [t.d, t.s, t.amt]), missing: h1.missing, again: (await PRO.dividendTx({ tx: txZ.concat(h1.add) }, cal, '2026-04-15', HH)).add.length };
  return out;
}
"""


def xirr(flows):
    """flows: [(date, amount)] with money in negative. Bisection on NPV, independent of the site's code."""
    t0 = flows[0][0]
    npv = lambda r: sum(v / (1 + r) ** ((d - t0).days / 365) for d, v in flows)
    lo, hi = -0.99, 10.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if npv(lo) * npv(mid) <= 0:
            hi = mid
        else:
            lo = mid
    return (lo + hi) / 2 * 100


EXPECT = {
    # A: TWR 1.2 * 0.75 - 1; value 20 sh x 90; deposits 2200; X contributed +20% of 1000 then -30 x 20 of 2400 = 0.20 - 0.25
    "A.twr": -10.0, "A.twrAnn": -10.0, "A.value": 1800.0, "A.net": 2200.0, "A.gain": -400.0, "A.spy": 20.0, "A.contribX": -5.0,
    "A.mwr": xirr([(date(2025, 1, 2), -1000), (date(2025, 7, 1), -1200), (date(2026, 1, 2), 1800)]),
    "A.allValue": 6800.0, "A.accounts": ["A", "B"],
    # B: FIFO: 10 sh of the 2024 lot (held > 1 year) gain 10 x 100; 5 sh of the 2025 lot gain 5 x 50
    "B.lt": 1000.0, "B.st": 250.0, "B.lots": 2, "B.implied": 2, "B.implied$": 2500.0, "B.cash": 3000.0, "B.value": 4000.0,  # the sale cash plus 5 sh x 200
   
    "B.twr": 100.0, "B.mismatch": 0,  # +50% then +33.3%
    # C: new money goes to the gap only (B is $200 short of 600); buy-and-sell moves $100 from A to B.
    # Average cost of A is 500/60 = 8.333, so selling $100 at $10 realizes 100 x (1 - 0.8333) = 16.67
    "C.addA": 0.0, "C.addB": 200.0, "C.addBsh": 10.0, "C.wA": 50.0, "C.sellA": -100.0, "C.sellB": 100.0, "C.realizes": 100 / 6, "C.maxDrift": 10.0,
    # D: total 1100; US wants 660 (gap 60), bonds 330 (gap 30); gaps fill first (90), the last $10 by target weight 60:30
    "D.us": 60 + 10 * 60 / 90, "D.bonds": 30 + 10 * 30 / 90, "D.us1": (60 + 10 * 60 / 90) * 400 / 600,
    "D.classes": ["International stocks", "Real estate", "International stocks"],
    "E.pos": 1.0, "E.neg": -1.0, "E.short": None, "E.gaps": 1.0,
    # F: raise 100 to 300 (200), then both to 350 (100); with more money than the gaps, everything levels up
    "F.even": [250.0, 50.0, 0.0], "F.past": [600.0, 400.0],
    "G.fid": ["2026-01-03|deposit||0|0|2500", "2026-01-04|buy|VTI|5|300|0", "2026-03-30|div|VTI|0|0|4.1", "2026-03-30|buy|VTI|0.013|315.38|0"],
    "G.fidSkipped": 1,  # the money-market sweep
    "G.sch": ["2026-03-02|deposit||0|0|2000", "2026-03-03|buy|VTI|5|300.1|0", "2026-06-20|div|VTI|0|0|4.5", "2026-06-20|buy|VTI|0.015|300|0", "2026-09-01|withdraw||0|0|100"],
    "G.van": ["2026-02-02|deposit||0|0|3000", "2026-02-03|buy|BND|20|72.5|0", "2026-03-31|div|BND|0|0|5.2"],
    "G.acct": True,
    # H: Feb: 10 sh x 0.50 paid 02-20; Apr: 6 sh x 0.50, not paid yet so dated at the ex-date; Dec is before the first buy; Y never held; May is in the future
    # Jan comes from the history file only (10 sh x 0.25); Feb is in both sources and counted once
    "H.first": [["2026-01-25", "X", 2.5], ["2026-02-20", "X", 5.0], ["2026-04-10", "X", 3.0]], "H.missing": ["Z"], "H.again": 0,
}


def close(a, b):
    if isinstance(b, float) and isinstance(a, (int, float)):
        return abs(a - b) < 1e-6 * max(1, abs(b))
    if isinstance(b, list) and isinstance(a, list):
        return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b))
    return a == b


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get("CHANNEL") or None)
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "portfolio.html", wait_until="load")
        page.wait_for_function("typeof PRO === 'object' && typeof PW === 'object'")
        got = page.evaluate(JS)
        browser.close()
    flat = {f"{k}.{j}": v for k, sub in got.items() for j, v in sub.items()}
    bad = [(k, flat.get(k), want) for k, want in EXPECT.items() if not close(flat.get(k), want)]
    for k, want in EXPECT.items():
        print(f"{'ok  ' if close(flat.get(k), want) else 'FAIL'} {k}: {json.dumps(flat.get(k))}")
    if bad or errors:
        print("FAILED:", bad, errors)
        sys.exit(1)
    print(f"all {len(EXPECT)} finance checks pass")


if __name__ == "__main__":
    main()
