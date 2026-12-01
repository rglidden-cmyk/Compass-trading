"""Browser test for smarter alerts: v1 migration, row and stock-page buttons, dashed chart lines, percent alerts.
Run the dev server first: node test/devserver.js 3123"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []
V1 = [{"id": 1700000000000, "sym": "MSFT", "dir": "above", "px": 99999, "done": False},
      {"id": 1700000000001, "sym": "TSLA", "dir": "below", "px": 1, "done": True, "at": 1700000500000, "hit": 0.9}]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme, cdn in (("dark", False), ("light", True)):
        ctx = b.new_context(bypass_csp=True, viewport={"width": 1440, "height": 900})
        ctx.add_init_script(f"if (!sessionStorage.getItem('seeded')) {{ sessionStorage.setItem('seeded', '1'); localStorage.setItem('compass-alerts-v1', {json.dumps(json.dumps(V1))}); localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}})); localStorage.setItem('compass-tour-v1', 'true'); }}")
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        if not cdn:
            page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
        page.goto(BASE + "/?notour", wait_until="networkidle")

        # 1) Beta 0.7 alerts migrate to v2; the old key is left readable
        v2 = page.evaluate("JSON.parse(localStorage.getItem('compass-alerts-v2'))")
        assert [a["kind"] for a in v2] == ["price", "price"] and v2[0]["value"] == 99999 and v2[1]["firedPrice"] == 0.9, v2
        assert page.evaluate("localStorage.getItem('compass-alerts-v1')") is not None
        assert page.inner_text("[data-ui-alerts] .count") == "1", "only the unfired alert is active"

        # 2) The watchlist row button opens the popover with the symbol and current price filled in
        page.click("[data-mode=terminal]")
        page.select_option("[data-ws]", "trader")
        page.wait_for_selector("[data-alert-sym='NVDA']")
        page.click("[data-alert-sym='NVDA']")
        assert page.input_value(".pop [name=sym]") == "NVDA"
        px = float(page.input_value(".pop [name=value]"))
        assert px > 0, "prefilled with the current price"
        assert page.evaluate("document.activeElement.name") == "value", "focus lands on the level"
        page.fill(".pop [name=value]", f"{px * 1.5:.2f}")
        page.click(".pop button.primary")
        page.keyboard.press("Escape")

        # 3) The alert level is drawn as a dashed line on the NVDA chart
        page.fill("#cmd", "nvda gp"); page.press("#cmd", "Enter")
        page.wait_for_function(f"[...document.querySelectorAll('.chartbox')].some(e => (e.dataset.alertLines || '').includes('{px * 1.5:.2f}'))", timeout=10000)
        if not cdn:
            assert page.locator(".chartbox svg line[data-alert]").count() >= 1, "SVG fallback draws the dashed line"
            assert page.locator(".alert-tag").count() >= 1
        page.screenshot(path=f"{OUT}/62_alert_line_{theme}.png")
        page.keyboard.press("Escape")

        # 4) A percent-move alert either way fires on today's move, with the move in the toast
        page.click("[data-mode=simple]")
        page.wait_for_selector(".simple [data-alert-sym]")
        page.click(".simple [data-alert-sym]")
        page.select_option(".pop [name=kind]", "pct")
        page.select_option(".pop [name=dir]", "either")
        page.fill(".pop [name=value]", "0.01")
        page.check(".pop [name=rearm]")
        page.click(".pop button.primary")
        try:
            page.wait_for_function("document.querySelector('#toast').textContent.includes('today')", timeout=8000)
        except Exception:
            raise AssertionError(f"{theme}: toast={page.inner_text('#toast')!r} alerts={page.evaluate('localStorage.getItem(`compass-alerts-v2`)')} pop={page.evaluate('document.querySelector(`.pop`).className + ` :: ` + document.querySelector(`.pop`).innerText.replace(/\\n/g, ` | `)')}")
        assert "% today" in page.inner_text("#toast"), page.inner_text("#toast")
        saved = page.evaluate("JSON.parse(localStorage.getItem('compass-alerts-v2'))")
        pct = [a for a in saved if a["kind"] == "pct"][0]
        assert pct["rearm"] is True and pct["firedDay"], pct
        ctx.close()
    b.close()

assert not errors, errors
print("ALERTS UI CHECK PASSED")
