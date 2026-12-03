"""Browser test for scenarios + new strategies. Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
    page.goto(BASE + "/?notour", wait_until="networkidle")

    # Famous scenario in Replay
    page.click("[data-replay]")
    page.wait_for_selector("[data-scen]")
    page.select_option("[data-scen]", "covid")
    assert page.input_value("[data-setup] [name='sym']") == "SPY"
    assert page.input_value("[data-setup] [name='date']") == "2020-02-12"
    desc = page.inner_text("[data-scen-desc]")
    assert "February 19, 2020" in desc and "DEMO" in desc, desc
    page.screenshot(path=f"{OUT}/11_scenario.png")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    assert "2020-02-12" in page.inner_text("[data-when]"), page.inner_text("[data-when]")
    page.keyboard.press("Escape")

    # New strategies with friendly labels
    page.click("[data-bt]")
    page.wait_for_selector("[data-bt] [name='strategy']")
    opts = page.locator("[data-bt] [name='strategy'] option").count()
    assert opts == 25, f"expected 16 classics + Composite + ML + Regime + Super Ensemble v1 and v2 + Quant Ensemble v3 and v3.1 + Counsel score + custom, got {opts}"
    page.select_option("[data-bt] [name='strategy']", "adxTrend")
    page.wait_for_timeout(200)
    params = page.inner_text("[data-params]")
    assert "Minimum ADX" in params and "ADX period" in params, params
    for key in ["adxTrend", "ichimoku", "keltner", "williams"]:
        page.select_option("[data-bt] [name='strategy']", key)
        page.select_option("[data-bt] [name='range']", "MAX")
        page.click("[data-bt] button.primary")
        page.wait_for_selector("text=Honesty check", timeout=15000)
        assert page.locator("[data-btout] h4").count() >= 1
    page.screenshot(path=f"{OUT}/12_new_strategy.png")
    b.close()

print("EXTRAS UI CHECK PASSED" if not errors else "FAILED:\n" + "\n".join(errors))
