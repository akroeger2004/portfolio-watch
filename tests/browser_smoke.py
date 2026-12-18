"""Browser smoke test: every page loads and runs without errors, and the Desk's main controls work.

Run against a local server of site/ with data in site/data; in CI the workflow downloads the latest
published data first, so every push is tested against real numbers. Not collected by pytest."""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8000/")
PAGES = ["index.html", "brief.html", "desk.html", "portfolio.html", "screener.html", "map.html", "market.html", "calendar.html",
         "insiders.html", "compare.html", "about.html", "stock.html?t=AAPL"]
IGNORE = ("tradingview", "favicon", "Failed to load resource", "ERR_", "net::", "Permissions policy", "unload")  # third-party widgets, optional files


def main():
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        ctx.add_init_script("window.open = () => null;")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console: {m.text}") if m.type == "error" and not any(x in m.text for x in IGNORE) else None)
        for path in PAGES:
            errors.clear()
            page.goto(BASE + path, wait_until="load")
            page.wait_for_timeout(4000)
            print(f"{path}: {'ok' if not errors else errors}")
            if errors:
                failures.append((path, list(errors)))
        errors.clear()
        page.goto(BASE + "desk.html?smoke=1", wait_until="load")
        page.wait_for_timeout(4500)
        panels = page.evaluate("document.querySelectorAll('.pnl').length")
        page.keyboard.press("/")
        page.keyboard.type("AAPL EARN")
        page.keyboard.press("Enter")
        page.wait_for_timeout(3000)
        tab = page.evaluate("(document.querySelector('.sv-tabs .on') || {}).textContent")
        page.keyboard.press("Escape")
        page.keyboard.press("b")
        page.wait_for_timeout(1500)
        page.get_by_role("button", name="WEEK").click()
        page.wait_for_timeout(1500)
        chapters = page.evaluate("document.querySelectorAll('.chapter').length")
        print(f"desk: {panels} panels, opened tab {tab!r}, {chapters} chapters, errors {errors}")
        if panels < 6 or tab != "EARNINGS" or chapters < 8 or errors:
            failures.append(("desk interactions", [panels, tab, chapters] + errors))
        # the portfolio hub, on the made-up sample portfolio: every lens draws bubbles without errors
        errors.clear()
        page.goto(BASE + "portfolio.html#sample", wait_until="load")
        page.wait_for_timeout(8000)
        counts = {}
        for lens in ["Today", "Since bought", "Look through", "Through time", "What if"]:
            page.evaluate("(k) => [...document.querySelectorAll('.hub-lens button')].find(b => b.textContent === k).click()", lens)
            page.wait_for_timeout(2500)
            counts[lens] = page.evaluate("document.querySelectorAll('.hub-svg .hb').length")
        tabs = page.evaluate("document.querySelectorAll('.hub-tabs button').length")
        print(f"hub: bubbles per lens {counts}, {tabs} tabs, errors {errors}")
        if min(counts.values()) < 3 or tabs < 7 or errors:  # CI downloads only a few histories, so the sample is small there
            failures.append(("portfolio hub", [counts, tabs] + errors))
        browser.close()
    if failures:
        print("FAILED:", failures)
        sys.exit(1)
    print("every page ok")


if __name__ == "__main__":
    main()
