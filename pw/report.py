"""The daily GitHub issue: a short market report titled with the date.

Each run opens "Market report <date>" (or updates it on a second run the same day) and closes the
earlier reports, so GitHub notifies you once a day. The repository is public, so the report covers
the market only, never your holdings.

Move rule: a stock's move is its percent change from the previous close. The report lists the five
largest rises and falls among S&P 500 members.
"""
import json
import os
import urllib.error
import urllib.request

API = "https://api.github.com"
PREFIX = "Market report "


def pct(v, signed=True, nd=2):
    if v is None:
        return "–"
    return (f"{v:+.{nd}f}%" if signed else f"{v:.{nd}f}%")


def money(v):
    if v is None:
        return "–"
    a = abs(v)
    for unit, div in (("T", 1e12), ("B", 1e9), ("M", 1e6)):
        if a >= div:
            return f"${v / div:,.1f}{unit}"
    return f"${v:,.0f}"


def body(status, by_sym, market, fg, change_log, upcoming, econ, types, results, today):
    out = [f"Prices as of the {status.get('asof')} close. Site: https://akroeger2004.github.io/portfolio-watch/", ""]

    g = {x["s"]: x for x in market.get("gauges", [])}
    out += ["## Markets", "", "| | Close | Today | Year to date |", "|---|---:|---:|---:|"]
    for s in ("^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX", "^TNX", "DX-Y.NYB", "CL=F", "GC=F", "BTC-USD"):
        x = g.get(s)
        if x:
            price = f"{x['price']:,.2f}" + ("%" if s == "^TNX" else "") if x.get("price") is not None else "–"
            out.append(f"| {x['name']} | {price} | {pct(x.get('chg'))} | {pct(x.get('pytd'))} |")
    if fg:
        prev = fg.get("previous", {})
        out += ["", f"**Fear & Greed:** {fg['score']:.0f} ({fg['rating']}); yesterday {prev.get('close', 0):.0f}, "
                    f"a week ago {prev.get('1_week', 0):.0f}, a month ago {prev.get('1_month', 0):.0f}."]

    sectors = sorted(market.get("sectors", []), key=lambda x: -(x.get("chg") or -99))
    if sectors:
        out += ["", "## Sectors today", "", " · ".join(f"{x['name']} {pct(x.get('chg'))}" for x in sectors)]

    sp = [r for r in by_sym.values() if (r.get("idx") or "").find("S") >= 0 and r.get("chg") is not None]
    if sp:
        sp.sort(key=lambda r: r["chg"])
        b = market.get("breadth", {}).get("sp500", {})
        up = sum(1 for r in sp if r["chg"] > 0)
        out += ["", "## S&P 500 movers", "", f"{up} rose and {len(sp) - up} fell."
                + (f" {b['above50'][-1]:.0f}% are above their 50-day average and {b['above200'][-1]:.0f}% above their 200-day."
                   if b.get("above50") and b["above50"][-1] is not None and b["above200"][-1] is not None else ""),
                "", "| Rose most | | Fell most | |", "|---|---:|---|---:|"]
        for a, c in zip(sp[::-1][:5], sp[:5]):
            out.append(f"| {a['t']} {a.get('n', '')[:28]} | {pct(a['chg'])} | {c['t']} {c.get('n', '')[:28]} | {pct(c['chg'])} |")

    todays = [e for e in change_log.get("analysts", []) if e.get("d") == today]
    if todays:
        todays.sort(key=lambda e: -((by_sym.get(e["s"]) or {}).get("mcap") or 0))
        out += ["", "## Analyst changes noticed today", "", "| Stock | Rating (1 buy - 5 sell) | Average target |", "|---|---|---|"]
        for e in todays[:12]:
            r = f"{e['rec0']:.2f} → {e['rec1']:.2f}" if e.get("rec0") is not None and e.get("rec1") is not None else "–"
            t = f"${e['tgt0']:,.2f} → ${e['tgt1']:,.2f}" if e.get("tgt0") and e.get("tgt1") else "–"
            out.append(f"| {e['s']} | {r} | {t} |")

    lst = [e for e in change_log.get("listings", []) if e.get("d") == today]
    if lst:
        out += ["", "## Listings", ""]
        new = [e for e in lst if e["kind"] == "new"]
        gone = [e for e in lst if e["kind"] == "gone"]
        if new:
            out.append("New: " + ", ".join(f"{e['s']} ({(e.get('n') or '')[:30]})" for e in new[:15]))
        if gone:
            out.append("No longer listed: " + ", ".join(f"{e['s']}" for e in gone[:15]))

    recent = sorted((r for r in results if r[1] >= status.get("asof", today)), key=lambda r: -((by_sym.get(r[0]) or {}).get("mcap") or 0))
    if recent:
        out += ["", "## Earnings reported", "", "| Stock | EPS vs estimate | Surprise | Stock move |", "|---|---|---:|---:|"]
        for s, d, w, eps, est, surprise, move in recent[:10]:
            out.append(f"| {s} | {eps} vs {est if est is not None else '–'} | {pct(surprise, nd=1)} | {pct(move, nd=1)} |")

    week = [e for e in econ if today <= e["date"] <= _plus(today, 7)]
    big = sorted((x for x in upcoming if x[1] <= _plus(today, 7)), key=lambda x: -((by_sym.get(x[0]) or {}).get("mcap") or 0))[:12]
    if week or big:
        out += ["", "## Coming up this week", ""]
        for e in week:
            out.append(f"- {e['date']}: {types[e['type']]['name']} ({types[e['type']]['time']})")
        if big:
            out.append("- Earnings: " + ", ".join(f"{s} {d[5:]}" for s, d, *_ in big))

    failed = [x for x in status.get("sources", []) if not x["ok"]]
    out += ["", "## Data", "", f"{len(status.get('sources', [])) - len(failed)} of {len(status.get('sources', []))} sources answered"
            + (": failed " + ", ".join(x["name"] for x in failed) if failed else "") + f". {status.get('items')} symbols,"
            f" {status.get('days_with_success')} days of history since {status.get('first_run_date')}.", "",
            "Move rule: a stock's move is its percent change from the previous close; the table lists the five largest rises and falls among S&P 500 members."]
    return "\n".join(out)


def _plus(day, n):
    import datetime as dt
    return (dt.date.fromisoformat(day) + dt.timedelta(days=n)).isoformat()


def _api(method, path, token, data=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(data).encode() if data is not None else None,
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                                          "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "portfolio-watch"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"null")


def publish(status, by_sym, market, fg, change_log, upcoming, econ, types, results, today, log=print):
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        log("issue: GH_TOKEN or GITHUB_REPOSITORY not set; skipped")
        return None
    title = PREFIX + today
    text = body(status, by_sym, market, fg, change_log, upcoming, econ, types, results, today)
    issues = [i for i in _api("GET", f"/repos/{repo}/issues?state=open&per_page=100", token)
              if i["title"].startswith(PREFIX) and "pull_request" not in i]
    same = [i for i in issues if i["title"] == title]
    if same:
        number = same[0]["number"]
        _api("PATCH", f"/repos/{repo}/issues/{number}", token, {"body": text})
    else:
        number = _api("POST", f"/repos/{repo}/issues", token, {"title": title, "body": text})["number"]
    for i in issues:
        if i["number"] != number:
            _api("PATCH", f"/repos/{repo}/issues/{i['number']}", token, {"state": "closed"})
    log(f"issue #{number}: {title}")
    return number
