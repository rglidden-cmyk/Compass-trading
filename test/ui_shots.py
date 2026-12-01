"""Screenshot every key screen in both themes, with real charts if the CDN is reachable.
Usage: python test/ui_shots.py http://localhost:3123 OUTDIR [--block-cdn]. Fails on any console error."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
BLOCK = "--block-cdn" in sys.argv
W, H = (390, 844) if "--mobile" in sys.argv else (1440, 900)
errors = []
IGNORE = ("Failed to load resource", "fonts.g", "lightweight-charts")


def settle(page, ms=900):
    page.wait_for_timeout(ms)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme in ("dark", "light"):
        ctx = b.new_context(viewport={"width": W, "height": H}, is_mobile="--mobile" in sys.argv, has_touch="--mobile" in sys.argv)
        ctx.add_init_script(f"localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}})); localStorage.setItem('compass-tour-v1', 'true');")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"{theme} console: {m.text}") if m.type == "error" and not any(x in m.text for x in IGNORE) else None)
        page.on("pageerror", lambda e: errors.append(f"{theme} pageerror: {e}"))
        # This suite runs with the real Content-Security-Policy on: any violation fails it.
        page.expose_function("cspViolation", lambda d: errors.append(f"{theme} CSP violation: {d}"))
        page.add_init_script("document.addEventListener('securitypolicyviolation', (e) => window.cspViolation(e.violatedDirective + ' ' + e.blockedURI))")
        if BLOCK:
            page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
        page.goto(BASE + "/?notour", wait_until="networkidle")
        settle(page)
        shot = lambda name: page.screenshot(path=f"{OUT}/{theme}_{name}.png")
        shot("1_simple")
        page.click("[data-mode=chart]"); settle(page); shot("2_chart")
        page.click("[data-mode=terminal]"); settle(page, 1500); shot("3_terminal")
        page.click("[data-mode=simple]"); settle(page)
        for code, name in (("SPY REPLAY", "4_replay"), ("BT", "5_lab"), ("AAPL COUNSEL", "6_counsel")):
            page.fill("#cmd", code); page.press("#cmd", "Enter"); settle(page)
            if name == "4_replay":
                page.select_option("[data-scen]", "covid"); page.click("[data-setup] button.primary"); settle(page, 1500)
                for _ in range(15): page.keyboard.press("ArrowRight")
                settle(page)
            if name == "6_counsel":
                page.wait_for_selector(".counsel", timeout=15000); settle(page)
            if name == "5_lab":
                page.click("[data-bt] button.primary"); page.wait_for_selector("[data-btout] table", timeout=15000); settle(page)
            shot(name)
            page.keyboard.press("Escape"); settle(page, 300)
        if "--mobile" in sys.argv:
            page.click(".menu-btn"); settle(page, 200)  # phones keep the bell in the header menu
        page.click("[data-ui-alerts]"); settle(page, 300); shot("8_alerts")
        ctx.close()
    b.close()
assert not errors, errors
print("ui_shots OK", OUT)
