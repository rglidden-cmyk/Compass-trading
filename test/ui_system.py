"""System monitor (SYS): real provider table and pipeline, tab counters, founder tab needs the token."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    # Run one worker job first so the tab counters have something real to show.
    page.click("[data-evid]")
    page.wait_for_selector("[data-sample]")
    page.click("[data-sample]")
    page.wait_for_selector("[data-evreport]", timeout=20000)
    page.keyboard.press("Escape")
    page.fill("#cmd", "system monitor")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-providers]", timeout=10000)
    t = page.inner_text("[data-providers]")
    for name in ["Alpaca", "SEC EDGAR", "FRED", "Anthropic", "demo generator"]:
        assert name in t, f"{name} missing"
    assert "not configured" in t  # no keys in the test server
    assert page.locator("[data-pipeline] li").count() == 11
    assert "partial" in page.inner_text("[data-pipeline]")
    assert "evidence" in page.inner_text("[data-jobs]")
    assert "untrained" in page.inner_text("[data-models]") and "counsel-ensemble" in page.inner_text("[data-models]")
    page.screenshot(path=f"{OUT}/system_monitor.png")
    page.click("[data-tab=founder]")
    page.wait_for_selector("[data-tokform]", timeout=10000)
    assert not errors, errors
    b.close()
print("SYSTEM UI CHECK PASSED")
