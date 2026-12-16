"""A small daily snapshot of every symbol, kept on the state branch, and the change logs built from it.

Each run writes state/snapshots/<date>.csv.gz (one row per symbol, a dozen fields). A second run on
the same day replaces that day's file. Comparing today's snapshot with the previous one gives the
stocks that were listed or delisted; the fundamentals refresh adds analyst rating and target changes.
"""
import csv
import datetime as dt
import gzip
import io
from pathlib import Path

SNAP_COLS = ["t", "type", "price", "chg", "mcap", "pe", "fpe", "rec", "recn", "target", "shortf", "rsi", "h52", "divy", "sec", "n"]
KEEP_DAYS = 400


def write_snapshot(folder, day, rows):
    """rows: dicts with SNAP_COLS keys. Returns the file written."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(SNAP_COLS)
    for r in sorted(rows, key=lambda r: r["t"]):
        w.writerow(["" if r.get(c) is None else r.get(c) for c in SNAP_COLS])
    path = folder / f"{day}.csv.gz"
    with open(path, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as f:  # same rows, same bytes
        f.write(buf.getvalue().encode("utf-8"))
    return path


def read_snapshot(path):
    with gzip.open(path, "rt", encoding="utf-8", newline="") as f:
        return {r["t"]: r for r in csv.DictReader(f)}


def snapshot_days(folder):
    folder = Path(folder)
    return sorted(p.name[:10] for p in folder.glob("????-??-??.csv.gz")) if folder.exists() else []


def previous_day(folder, day):
    earlier = [d for d in snapshot_days(folder) if d < day]
    return earlier[-1] if earlier else None


def prune(folder, today, keep_days=KEEP_DAYS):
    cutoff = (dt.date.fromisoformat(today) - dt.timedelta(days=keep_days)).isoformat()
    for d in snapshot_days(folder):
        if d < cutoff:
            (Path(folder) / f"{d}.csv.gz").unlink()


def listing_changes(prev, today_rows, day):
    """Stocks in today's list but not the previous snapshot (new) and the reverse (gone).
    ETFs are left out: they enter and leave the list as their volume crosses the cut-off."""
    now = {r["t"]: r for r in today_rows if r.get("type") == "stock"}
    before = {t for t, r in prev.items() if r.get("type") == "stock"}
    new = [{"d": day, "s": t, "kind": "new"} for t in sorted(set(now) - before)]
    gone = [{"d": day, "s": t, "kind": "gone"} for t in sorted(before - set(now))]
    return new, gone


def merge_log(log, entries, day, replace_kinds=(), keep_days=120):
    """Add entries to a change log. Entries of `replace_kinds` already logged for `day` are dropped
    first, so a second run on the same day replaces them; other entries are added once per (d, s, kind)."""
    log = [e for e in log if not (e.get("d") == day and e.get("kind") in replace_kinds)]
    seen = {(e.get("d"), e.get("s"), e.get("kind")) for e in log}
    log += [e for e in entries if (e.get("d"), e.get("s"), e.get("kind")) not in seen]
    cutoff = (dt.date.fromisoformat(day) - dt.timedelta(days=keep_days)).isoformat()
    log = [e for e in log if e.get("d", "") >= cutoff]
    log.sort(key=lambda e: (e.get("d", ""), e.get("s", "")), reverse=True)
    return log
