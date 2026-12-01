"""Browser test for the Strategy Lab. Run the dev server first: node test/devserver.js 3123"""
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

    page.click("[data-bt]")
    page.wait_for_selector("[data-bt] [name='strategy']")
    page.select_option("[data-bt] [name='strategy']", "rsi2")
    assert "Connors" in page.inner_text("[data-desc]") or "dips" in page.inner_text("[data-desc]")
    page.fill("[data-bt] [name='sym']", "SPY")
    page.select_option("[data-bt] [name='range']", "MAX")
    page.click("[data-bt] button.primary")
    page.wait_for_selector("text=Honesty check", timeout=15000)
    out = page.inner_text("[data-btout]")
    for needle in ["Total return", "Worst drop", "Last 30%", "Recent trades and why", "Past results never guarantee"]:
        assert needle in out, needle
    page.screenshot(path=f"{OUT}/8_bt.png")

    page.click("[data-bt-watch]")
    page.wait_for_timeout(2500)
    assert "account" in page.inner_text("[data-wdate]"), "playback not advancing"
    page.screenshot(path=f"{OUT}/9_bt_watch.png")
    page.click("[data-wend]")
    page.wait_for_selector("text=Honesty check")

    # Custom rule
    page.select_option("[data-bt] [name='strategy']", "custom")
    page.wait_for_selector("[data-bt] [name='enak']")
    page.select_option("[data-bt] [name='range']", "5Y")
    page.click("[data-bt] button.primary")
    # Wait for the new result itself: the previous one also says "Honesty check".
    page.wait_for_function("document.querySelector('[data-btout]').innerText.includes('Build your own rule')", timeout=15000)

    # Robustness across 10 stocks
    page.click("[data-multi]")
    page.wait_for_selector("text=on 10 random stocks", timeout=30000)
    txt = page.inner_text("[data-btout]")
    assert "Beat buy-and-hold on" in txt, txt[:300]
    page.screenshot(path=f"{OUT}/10_bt_multi.png")

    # Command line route from Terminal mode
    page.keyboard.press("Escape")
    page.click(".modes button[data-mode='terminal']")
    page.fill("#cmd", "nvidia backtest")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-bt]")
    assert page.input_value("[data-bt] [name='sym']") == "NVDA"
    b.close()

print("STRATEGY LAB UI CHECK PASSED" if not errors else "FAILED:\n" + "\n".join(errors))
