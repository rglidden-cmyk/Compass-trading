"""Performance: no main-thread long task over 200ms while a 10-year backtest and the 10-stock test run
(both happen in a Web Worker), and the big tools load only when opened. Run: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    requested = []
    page.on("request", lambda r: requested.append(r.url))
    page.add_init_script("""window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });""")
    page.goto(BASE + "/?notour", wait_until="networkidle")

    # Code splitting: Replay, Strategy Lab, the counsel and the strategy engine are not fetched on first load
    for mod in ("/ui/replay.js", "/ui/strategy-lab.js", "/counsel.js", "/ui/counsel.js", "/learn.js", "/strategies.js", "/backtest.worker.js"):
        assert not any(u.endswith(mod) for u in requested), f"{mod} loaded before it was needed"

    page.fill("#cmd", "bt"); page.press("#cmd", "Enter")
    page.wait_for_selector("[data-bt] [name='strategy']")
    assert any(u.endswith("/ui/strategy-lab.js") for u in requested), "Strategy Lab loads when opened"
    page.select_option("[data-bt] [name='strategy']", "ichimoku")
    page.fill("[data-bt] [name='sym']", "SPY")
    page.select_option("[data-bt] [name='range']", "MAX")
    page.wait_for_timeout(500)
    page.evaluate("window.__long = []")

    page.click("[data-bt] button.primary")
    page.wait_for_function("document.querySelector('[data-btout]').innerText.includes('Honesty check')", timeout=30000)
    years = page.inner_text("[data-btout] .row .muted")
    assert any(u.endswith("/backtest.worker.js") for u in requested), "the backtest ran in the worker"
    run_tasks = page.evaluate("window.__long.slice()")
    page.evaluate("window.__long = []")
    page.click("[data-multi]")
    try:
        page.wait_for_function("document.querySelector('[data-btout]').innerText.toLowerCase().includes('on 10 random stocks')", timeout=60000)
    except Exception:
        raise AssertionError(f"10-stock test never finished: msg={page.inner_text('[data-btmsg]')!r} out={page.inner_text('[data-btout]')[:200]!r} errors={errors}")
    multi_tasks = page.evaluate("window.__long.slice()")
    b.close()

print(f"10-year backtest ({years}): long tasks {run_tasks}; 10-stock test: {multi_tasks}")
worst = max(run_tasks + multi_tasks + [0])
assert worst <= 200, f"a long task of {worst}ms blocked the page"
assert not errors, errors
print(f"PERF CHECK PASSED (longest main-thread task {worst}ms)")
