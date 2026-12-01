"""Browser test for theme, density, icons. Run the dev server first: node test/devserver.js 3123"""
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
    page.goto(BASE + "/?notour", wait_until="networkidle")
    assert page.evaluate("document.documentElement.dataset.theme") == "dark"
    page.click("[data-ui-theme]")
    assert page.evaluate("document.documentElement.dataset.theme") == "light"
    bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
    assert bg == "rgb(247, 247, 245)", bg
    page.screenshot(path=f"{OUT}/40_light_simple.png")
    page.click("[data-ui-density]")
    assert page.evaluate("document.documentElement.dataset.density") == "comfortable"
    page.click("[data-mode=terminal]"); page.wait_for_timeout(1000)
    assert page.locator(".phead [data-lesson] svg").count() >= 6
    page.screenshot(path=f"{OUT}/41_light_terminal.png")
    page.reload(wait_until="networkidle")
    assert page.evaluate("document.documentElement.dataset.theme") == "light", "theme should persist"
    page.click("[data-ui-theme]"); page.click("[data-ui-density]")
    assert page.evaluate("document.documentElement.dataset.density") == "compact"
    b.close()
assert not errors, errors
print("ui_polish OK")
