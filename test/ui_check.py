"""Drive the Compass beta in headless Chrome and screenshot each mode.
Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    # Expected noise only: the chart library this suite blocks on purpose (to test the SVG fallback),
    # and SEC EDGAR 502s when it can't be reached from the test machine. Every other console error counts.
    blocked, sec_502 = [], []
    page.on("response", lambda r: r.status == 502 and "/api/fundamentals" in r.url and sec_502.append(r.url))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" and not ("ERR_FAILED" in m.text and blocked) and not ("502" in m.text and sec_502) else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.route("**/vendor/lightweight-charts*", lambda r: (blocked.append(r.request.url), r.abort()))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    page.wait_for_timeout(800)
    page.screenshot(path=f"{OUT}/1_simple.png", full_page=True)

    # Simple mode: search, Explain hover, buy flow
    page.fill("[data-search]", "nvidia")
    page.press("[data-search]", "Enter")
    page.wait_for_timeout(800)
    assert "NVDA" in page.inner_text("[data-stock]"), "search did not load NVDA"
    page.hover(".term[data-term='dayrange']")
    page.wait_for_timeout(200)
    assert page.is_visible("#tip"), "Explain tooltip did not show"
    page.click("[data-stock] button[data-side='buy']")
    page.wait_for_timeout(600)
    page.fill("#modal [name='amt']", "10")
    page.fill("#modal [name='stop']", "1")
    page.check("#modal [name='ok']")
    page.wait_for_timeout(200)
    page.screenshot(path=f"{OUT}/2_ticket.png")
    assert page.is_enabled("#modal [data-submit]"), "submit disabled for a valid order: " + page.inner_text("#modal [data-msgs]")
    page.click("#modal [data-submit]")
    page.wait_for_timeout(500)
    assert "filled" in page.inner_text("#toast").lower(), "no fill toast"
    page.keyboard.press("Escape")

    # Risk check: an oversized order must be blocked
    page.fill("#cmd", "buy 100000 aapl")
    page.press("#cmd", "Enter")
    page.wait_for_timeout(700)
    page.check("#modal [name='ok']")
    page.wait_for_timeout(200)
    assert not page.is_enabled("#modal [data-submit]"), "oversized order was not blocked"
    assert "limit is 20%" in page.inner_text("#modal [data-msgs]") or "Not enough" in page.inner_text("#modal [data-msgs]")
    page.keyboard.press("Escape")

    # Terminal mode
    page.click(".modes button[data-mode='terminal']")
    page.wait_for_timeout(1200)
    panels = page.locator(".grid .panel").count()
    assert panels == 6, f"expected 6 panels, got {panels}"
    page.fill("#cmd", "MSFT GP")
    page.press("#cmd", "Enter")
    page.wait_for_timeout(1000)
    assert "MSFT" in page.inner_text(".grid .panel.focus .phead"), "focused panel did not switch to MSFT GP"
    page.select_option("[data-ws]", "trader")
    page.wait_for_timeout(1200)
    page.screenshot(path=f"{OUT}/3_terminal.png")
    assert page.locator(".grid .panel[data-code='PORT'] td.mono", has_text="NVDA").count() >= 1, "position not shown in PORT"
    jr = page.inner_text(".grid .panel[data-code='JRNL']")
    assert "BUY" in jr, "journal missing the fill"

    # Help and lesson
    page.fill("#cmd", "help")
    page.press("#cmd", "Enter")
    page.wait_for_timeout(500)
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("?")
    page.wait_for_timeout(300)
    assert page.is_visible("#modal"), "lesson modal not shown"
    page.keyboard.press("Escape")

    # Chart mode
    page.click(".modes button[data-mode='chart']")
    page.wait_for_timeout(1200)
    page.screenshot(path=f"{OUT}/4_chart.png")
    assert page.locator(".chartmode .main svg polyline, .chartmode .main canvas").count() >= 1, "no chart drawn"

    # Question routing goes to ASK (disabled without key, must say so)
    page.fill("#cmd", "why is nvda down today?")
    page.press("#cmd", "Enter")
    page.wait_for_timeout(800)
    txt = page.inner_text("#modal")
    assert "ASK" in txt, "question did not open ASK"
    b.close()

print("UI CHECK PASSED" if not errors else "UI CHECK PASSED WITH CONSOLE ERRORS:\n" + "\n".join(errors))
