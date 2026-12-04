# Browser tests for every page of the platform: loads without errors under the strict CSP, no horizontal overflow on
# a phone, the command palette, and each page's main interaction. Market data is not configured in CI, so the pages
# must show unavailable states and only use data stamped SIMULATED when asked.
import os, sys, time
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
PAGES = ["/", "/overview.html", "/markets.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"]


def wait(page, expr, timeout=20000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if page.evaluate(expr):
            return
        time.sleep(0.2)
    raise AssertionError(f"timed out: {expr}")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    errors = []
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))

    for pg in PAGES:
        page.goto(BASE + pg, wait_until="networkidle")
        wait(page, "window.__pageReady === true || window.__landingReady === true || window.__verifyReady === true")
        assert page.query_selector("#top .nav"), f"no navigation on {pg}"
        assert page.query_selector("#foot .footer-in, .mx-foot"), f"no footer on {pg}"
        cur = page.get_attribute("#top .nav [aria-current=page]", "href") if pg != "/" else None
        assert pg == "/" or cur == pg, f"active nav {cur} on {pg}"
        name = pg.strip("/").replace(".html", "") or "index"
        page.screenshot(path=f"{OUT}/page_{name}.png")

    # Landing: headline resolves to the real text; results come from the records; FAQ opens.
    page.goto(BASE + "/", wait_until="networkidle"); wait(page, "window.__landingReady === true")
    wait(page, "document.querySelector('#heroTitle').textContent === 'Backtests That Tell The Truth.'", 5000)
    assert "0/15" in page.inner_text("#bench"), page.inner_text("#bench")
    assert "1.28" in page.inner_text("#cases"), page.inner_text("#cases")
    page.click(".mx-show"); assert page.is_visible("#a1")
    page.click("#st-1"); assert "npm start" in page.inner_text("#termBody")
    page.click(".mx-ai-row:nth-child(2) > button"); assert page.is_visible("#w1") and page.is_hidden("#w0")

    # Command palette: Ctrl+K, search, Enter navigates.
    page.keyboard.press("Control+k"); page.wait_for_selector("#palQ")
    page.keyboard.type("kalman")
    wait(page, "document.querySelector('#palList [aria-selected=true]')?.innerText.toLowerCase().includes('kalman')")
    page.keyboard.press("Enter"); page.wait_for_url("**/lab.html#kalman")
    wait(page, "document.querySelector('#detail h2')?.innerText === 'Kalman trend'")

    # Lab: tabs switch; status labels are derived, never 'Verified' with a 1-day record.
    page.click("#detail [role=tab]:nth-child(3)")
    assert not page.is_hidden("#panel-2")
    assert "Verified" not in page.inner_text("#stratList")

    # Evidence: clicking a bar shows that version's details; the zoo has 15 rows.
    page.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    page.click("#crosscheck .hb.btnrow[data-id=erc]")
    assert "Equal risk contribution" in page.inner_text("#ccDetail")
    assert len(page.query_selector_all("#zoo .zrow")) == 15
    assert page.query_selector("#paper .era.fwd"), "forward record not marked as forward"

    # Markets: no data configured → unavailable state; the simulated sample is stamped and charts with indicators.
    page.goto(BASE + "/markets.html?layout=price-rsi-macd", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    assert "not connected" in page.inner_text("#chartArea").lower()
    page.click("#simBtn"); page.wait_for_selector("#chart canvas")
    assert "SIMULATED" in page.inner_text("#mSub")
    wait(page, "document.querySelectorAll('#chart .chart-legend').length >= 3")  # main + RSI + MACD legends
    page.click("#indBtn"); page.check("[data-ind=kalman]")
    wait(page, "[...document.querySelectorAll('#chart .chart-legend')].some(e => !e.hidden && e.innerText.includes('Kalman'))")
    page.focus("#chart"); page.keyboard.press("-"); page.keyboard.press("ArrowLeft")
    assert "Bull" in page.inner_text("#conditions") or "Bear" in page.inner_text("#conditions")

    # Backtest: unavailable without data; the simulated run reports in- and out-of-sample separately.
    page.goto(BASE + "/backtest.html?v=champion", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    page.click("#runBtn"); page.wait_for_selector("#simRun"); page.click("#simRun")
    page.wait_for_selector("#cEq svg", timeout=60000)
    t = page.inner_text("#out")
    for s in ("SIMULATED", "In-sample", "Out-of-sample", "Monthly returns", "Rebalance history", "Reproducibility"):
        assert s.lower() in t.lower(), f"backtest missing {s}"
    page.screenshot(path=f"{OUT}/page_backtest_run.png", full_page=False)

    # Phone: every page fits without horizontal scrolling; the menu opens.
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.on("pageerror", lambda e: errors.append(str(e)))
    for pg in PAGES:
        m.goto(BASE + pg, wait_until="networkidle")
        over = m.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth")
        assert over <= 1, f"horizontal overflow {over}px on {pg}"
    m.click("#menuBtn"); assert m.is_visible("#nav a[href='/evidence.html']")

    assert not errors, errors
    print("ui_pages ok", len(PAGES), "pages")
    b.close()
