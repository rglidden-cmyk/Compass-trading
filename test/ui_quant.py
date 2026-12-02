"""Quant Ensemble v3 in Strategy Lab: runs, shows average position, turnover and the position-size chart."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1300, "height": 950})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    page.fill("#cmd", "AAPL BT"); page.press("#cmd", "Enter")
    page.wait_for_selector("[data-bt] [name='strategy']")
    page.select_option("[data-bt] [name='strategy']", "quantEnsemble")
    page.select_option("[data-bt] [name='range']", "5Y") if page.query_selector("[data-bt] [name='range'] option[value='5Y']") else None
    page.click("[data-bt] button.primary")
    page.wait_for_selector("[data-btweights] svg", timeout=60000)
    t = page.inner_text("#modal")
    assert "Turnover" in t and "Average position" in t, t[:500]
    page.screenshot(path=f"{OUT}/quant_ensemble.png", full_page=False)
    assert not errors, errors
    b.close()
print("QUANT UI CHECK PASSED")
