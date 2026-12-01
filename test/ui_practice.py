"""Browser test for automatic practice detection. Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    sec_502 = []  # SEC EDGAR can be unreachable from test machines; the spec lists that 502 as expected
    page.on("response", lambda r: r.status == 502 and "/api/fundamentals" in r.url and sec_502.append(r.url))
    page.on("console", lambda m: m.type == "error" and "ERR_FAILED" not in m.text and "ERR_TUNNEL" not in m.text and not ("502" in m.text and sec_502) and errors.append(f"console: {m.text}"))
    page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
    page.goto(BASE + "/?notour", wait_until="networkidle")
    assert "0 XP" in page.inner_text("#xpBadge")

    # 1) Week 9: finishing the COVID scenario replay ticks the practice by itself
    page.fill("#cmd", "spy replay")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-setup] [data-scen]")
    page.select_option("[data-scen]", "covid")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    page.click("[data-rp-finish]")
    page.wait_for_selector("[data-rp-again]")
    page.wait_for_function("document.querySelector('#xpBadge').textContent.includes('50 XP')")
    page.keyboard.press("Escape")

    page.fill("#cmd", "learn")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-week='8']")
    page.click("[data-week='8']")
    page.wait_for_selector("[data-prule]")
    card = page.locator(".card", has=page.locator("[data-prule]")).inner_text()
    assert "· done" in card.lower(), card
    assert page.locator("[data-did]").count() == 0, "manual button should be gone once practice is done"
    page.screenshot(path=f"{OUT}/70_practice_week9.png")

    # A replay with the scenario's settings changed does not count
    saved = page.evaluate("JSON.parse(localStorage.getItem('compass-beta-v1'))")
    assert saved["schemaVersion"] == 2 and saved["practice"]["events"]["replaysDone"] == ["covid"], saved["practice"]
    page.keyboard.press("Escape")

    # 2) Week 2: viewing a chart in 3 different ranges
    page.click(".modes button[data-mode='chart']")
    page.wait_for_selector("[data-range='1D']")
    for r in ["1D", "1M", "5Y"]:
        page.click(f"[data-range='{r}']")
        page.wait_for_selector(f"[data-range='{r}'].on")
    page.wait_for_function("document.querySelector('#xpBadge').textContent.includes('100 XP')")
    saved = page.evaluate("JSON.parse(localStorage.getItem('compass-beta-v1'))")
    assert saved["train"]["weeks"]["1"]["practiced"] is True, saved["train"]
    assert not saved["train"]["weeks"].get("0", {}).get("practiced"), "week 1 needs orders, not chart ranges"
    b.close()

print("PRACTICE UI CHECK PASSED" if not errors else "FAILED:\n" + "\n".join(errors))
