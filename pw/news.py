"""Headlines: why the day's biggest movers moved, plus a market wrap. Free RSS feeds, no keys.

Google News search gives the most relevant headlines for a company; Yahoo Finance's per-ticker feed
is the fallback. Only public market symbols are looked up (the day's movers and the largest
companies), never anyone's holdings: those stay in the browser.
"""
import datetime as dt
import email.utils
import re
import time
import xml.etree.ElementTree as ET
from urllib.parse import quote_plus

from . import net

GOOGLE = "https://news.google.com/rss/search?q={q}&hl=en-US&gl=US&ceid=US:en"
YAHOO = "https://feeds.finance.yahoo.com/rss/2.0/headline?s={s}&region=US&lang=en-US"
_SUFFIX = re.compile(r",?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Co\.?|Company|Ltd\.?|Limited|plc|PLC|Holdings?|Group|N\.V\.|S\.A\.|SE|AG)\b.*$")


def short_name(name):
    """'Oracle Corporation' -> 'Oracle'; 'Meta Platforms, Inc.' -> 'Meta Platforms'."""
    n = (name or "").replace("(The)", "").strip()
    n = _SUFFIX.sub("", n).strip(" ,.")
    return n or (name or "").strip()


def _xml(data):
    """Parse a feed from bytes so the XML declaration sets the encoding; some feeds say UTF-8 but
    send Windows-1252 punctuation, so fall back to reading them as that."""
    if isinstance(data, str):
        return ET.fromstring(data)
    try:
        return ET.fromstring(data)
    except ET.ParseError:
        text = data.decode("cp1252", errors="replace")
        return ET.fromstring(re.sub(r"^\s*<\?xml[^>]*\?>", "", text))


def parse_rss(text, now=None, max_age_days=3, limit=6):
    """Items [{t, src, link, ts}] from an RSS document (bytes or text), newest first, without old or
    repeated titles."""
    now = now or dt.datetime.now(dt.timezone.utc)
    root = _xml(text)
    out, seen = [], set()
    for item in root.iter("item"):
        title = " ".join((item.findtext("title") or "").replace("�", "’").split())
        link = (item.findtext("link") or "").strip()
        src_el = item.find("source")
        src = " ".join((src_el.text or "").split()) if src_el is not None and src_el.text else ""
        if src and title.endswith(" - " + src):
            title = title[: -len(src) - 3].strip()
        elif not src and " - " in title:  # Google puts the publisher after the last dash
            title, src = (x.strip() for x in title.rsplit(" - ", 1))
        when = None
        pub = item.findtext("pubDate")
        if pub:
            try:
                when = email.utils.parsedate_to_datetime(pub)
            except (TypeError, ValueError):
                when = None
        if when is not None and when.tzinfo is None:
            when = when.replace(tzinfo=dt.timezone.utc)
        if not title or not link.startswith("http"):
            continue
        if when is not None and (now - when).total_seconds() > max_age_days * 86400:
            continue
        key = re.sub(r"\W+", " ", title.lower()).strip()
        if key in seen:
            continue
        seen.add(key)
        out.append({"t": title, "src": src, "link": link,
                    "ts": when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ") if when else None})
    out.sort(key=lambda x: x["ts"] or "", reverse=True)
    return out[:limit]


_MOVE_WORDS = re.compile(r"\b(why|jump|surge|soar|rall|plunge|sink|slide|slump|tumble|fall|fell|drop|climb|rise|rose|gain|beat|miss|earnings|results|guidance|outlook|upgrade|downgrade|price target|shares|stock)\w*")


def relevant(items, sym, name):
    """Headlines that name the company or its ticker, the ones that explain a move first."""
    words = {sym.lower().replace("-", ".")}
    base = short_name(name).lower()
    if base:
        words.add(base)
        first = base.split()[0]
        if len(first) >= 4 and first not in {"bank", "first", "general", "united", "american", "national", "international"}:
            words.add(first)
    pats = [re.compile(r"(?<![\w$])" + re.escape(w) + r"(?!\w)") for w in words]
    ticker = re.compile(r"(?<![\w$])" + re.escape(sym.lower().replace("-", ".")) + r"(?!\w)")
    keep = [x for x in items if any(p.search(x["t"].lower()) for p in pats)]
    # lists and match-ups ("Top 5 stocks to watch", "A vs. B: which is the better buy?") rarely explain a move
    specific = [x for x in keep if not is_listicle(x["t"])]
    keep = specific or keep

    def score(x):
        low = x["t"].lower()
        return 3 * low.startswith("why") + 2 * bool(ticker.search(low)) + min(3, len(set(_MOVE_WORDS.findall(low))))
    return sorted(keep, key=lambda x: (score(x), x["ts"] or ""), reverse=True)


_LISTICLE = re.compile(r"^(top|best|the \d+)\s+\d*\s*\w*\s*(stocks?|picks?|names|reasons|things|ways)\b|\b\d+\s+(stocks|reasons|things|ways|picks)\b"
                       r"|\bstocks? to (buy|watch|own|sell)\b|\bvs\.?\s|\bversus\b|\bwhich (is|one|stock)\b.*\bbetter\b|\bbetter buy\b", re.I)
_TICKER_TAG = re.compile(r"\((?:NYSE|NASDAQ|NYSEARCA|NYSEAMERICAN|AMEX|BATS|OTC)\s*:", re.I)


def is_listicle(title):
    """A roundup or comparison rather than news about one company."""
    return bool(_LISTICLE.search(title)) or len(_TICKER_TAG.findall(title)) >= 3


def _feed(url, now, sym, name, max_age_days=3):
    return relevant(parse_rss(net.get_bytes(url, retries=1, timeout=15), now, max_age_days), sym, name)


def fetch_company(sym, name, now=None, google=True):
    """(headlines, google_ok) for one company: Google News first, Yahoo Finance as the fallback."""
    items, google_ok = [], google
    if google:
        query = f"{short_name(name)} {sym} stock when:2d" if name else f"{sym} stock when:2d"
        try:
            items = _feed(GOOGLE.format(q=quote_plus(query)), now, sym, name)
        except Exception:  # noqa: BLE001 - try the next feed
            google_ok = False
    if not items:
        try:
            items = _feed(YAHOO.format(s=quote_plus(sym)), now, sym, name)
        except Exception:  # noqa: BLE001
            items = []
    return items[:4], google_ok


def fetch_news(movers, large, names, log=print, now=None, pause=0.35, budget=150):
    """{"market": [...], "by": {symbol: [...]}} for the movers first, then the largest companies.

    Symbols that share a company (GOOG and GOOGL) are looked up once. The step stops after `budget`
    seconds, and stops asking Google after three failures in a row, so it never slows the nightly run."""
    start = time.time()
    out = {"market": [], "by": {}}
    try:
        text = net.get_bytes(GOOGLE.format(q=quote_plus("stock market today when:1d")), retries=1, timeout=15)
        out["market"] = parse_rss(text, now, max_age_days=1, limit=8)
    except Exception as exc:  # noqa: BLE001
        log(f"news: market wrap failed {exc!r}")
    done, google, misses = {}, True, 0
    symbols = list(dict.fromkeys(list(movers) + list(large)))
    for n, sym in enumerate(symbols):
        if time.time() - start > budget:
            log(f"news: time budget reached after {n} of {len(symbols)} symbols")
            break
        key = short_name(names.get(sym)).lower() or sym
        if key in done:
            if done[key]:
                out["by"][sym] = done[key]
            continue
        items, ok = fetch_company(sym, names.get(sym), now, google)
        misses = 0 if ok else misses + 1
        if google and misses >= 3:
            google = False
            log("news: Google News is refusing requests; using Yahoo Finance for the rest")
        done[key] = items
        if items:
            out["by"][sym] = items
        time.sleep(pause)
    log(f"news: headlines for {len(out['by'])} of {len(symbols)} symbols, {len(out['market'])} market stories, "
        f"{time.time() - start:.0f}s")
    if not out["by"] and not out["market"]:
        raise RuntimeError("no headlines from any feed")
    return out
