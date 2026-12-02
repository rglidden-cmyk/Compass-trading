"""Browser test for price alerts, the first-run tour and modal focus. Run: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/vendor/lightweight-charts*", lambda r: r.abort()); page.route("**/fonts.g*/**", lambda r: r.abort())
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector(".tour")
    assert "1 of 4" in page.inner_text(".tour")
    page.screenshot(path=f"{OUT}/60_tour.png")
    page.click("[data-tnext]"); assert "2 of 4" in page.inner_text(".tour")
    page.click("[data-tnext]"); assert "backtest real" in page.inner_text(".tour")
    page.click("[data-tnext]"); page.click("[data-tnext]")
    assert page.locator(".tour").count() == 0 and page.locator(".tour-ring").count() == 0
    page.reload(wait_until="networkidle"); page.wait_for_timeout(1000)
    assert page.locator(".tour").count() == 0, "tour shows only once"

    # Alerts: AAPL demo price is ~227, so 'rises to 1' fires right away and 'rises to 99999' stays active
    page.click("[data-ui-alerts]")
    page.fill(".pop [name=sym]", "aapl"); page.select_option(".pop [name=dir]", "above"); page.fill(".pop [name=value]", "99999")
    page.click(".pop button.primary")
    assert "99,999.00" in page.inner_text(".pop")
    page.fill(".pop [name=sym]", "AAPL"); page.fill(".pop [name=value]", "1"); page.click(".pop button.primary")
    page.wait_for_function("document.querySelector('#toast').textContent.includes('Price alert')", timeout=8000)
    assert "rose to" in page.inner_text("#toast")
    page.screenshot(path=f"{OUT}/61_alerts.png")
    assert page.inner_text("[data-ui-alerts] .count") == "1"
    assert "triggered" in page.inner_text(".pop").lower(), "popover refreshes when an alert fires"
    page.keyboard.press("Escape")

    # Modal focus goes to Close and Tab stays inside
    page.fill("#cmd", "help"); page.press("#cmd", "Enter")
    page.wait_for_timeout(300)
    assert page.evaluate("document.activeElement.classList.contains('close')")
    for _ in range(40): page.keyboard.press("Tab")
    assert page.evaluate("document.getElementById('modal').contains(document.activeElement)")
    page.keyboard.press("Escape")
    b.close()
assert not errors, errors
print("ui_features OK")
