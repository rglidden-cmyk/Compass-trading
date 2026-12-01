"""Browser test for portfolio analytics in PORT and Simple mode with zero, one and many equity snapshots, both themes.
Run the dev server first: node test/devserver.js 3123"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []


def state(n_days):
    log = [{"date": f"2026-10-{d:02d}", "equity": 100000 * (1 + 0.004 * d - (0.03 if d == 12 else 0)), "spy": 580 * (1 + 0.002 * d)} for d in range(1, n_days + 1)]
    fills = [
        {"id": 1, "time": "2026-10-01T15:00:00Z", "symbol": "AAPL", "side": "buy", "qty": 10, "price": 200, "realized": None, "orderType": "market", "stop": 190},
        {"id": 2, "time": "2026-10-05T15:00:00Z", "symbol": "AAPL", "side": "sell", "qty": 10, "price": 220, "realized": 200, "orderType": "market"},
    ]
    return {"schemaVersion": 2, "mode": "simple", "symbol": "AAPL", "watchlist": ["AAPL", "XOM"],
            "acct": {"cash": 90000, "startCash": 100000, "positions": {"AAPL": {"qty": 20, "avg": 200}, "XOM": {"qty": 30, "avg": 100}, "MSFT": {"qty": 5, "avg": 400}},
                     "orders": [], "fills": fills, "day": None, "seq": 10},
            "equityLog": log}


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme in ("dark", "light"):
        for n in (0, 1, 30):
            ctx = b.new_context(bypass_csp=True, viewport={"width": 1440, "height": 900})
            ctx.add_init_script(f"if (!sessionStorage.getItem('seeded')) {{ sessionStorage.setItem('seeded', '1'); localStorage.setItem('compass-beta-v1', {json.dumps(json.dumps(state(n)))}); localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}})); }}")
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
            if n == 0:
                # No prices means no snapshot gets recorded, so this really is the zero-day state.
                page.route("**/api/market?fn=snapshots*", lambda r: r.fulfill(status=502, body='{"error":"offline"}', content_type="application/json"))
            page.goto(BASE + "/?notour", wait_until="networkidle")
            if n:
                page.wait_for_function("JSON.parse(localStorage.getItem('compass-beta-v1')).equityLog.length > %d" % n)
                page.wait_for_timeout(300)
            days = page.evaluate("JSON.parse(localStorage.getItem('compass-beta-v1')).equityLog.length")
            assert days == (0 if n == 0 else n + 1), days
            card = page.inner_text("[data-analytics]")
            # Simple mode: compact tiles always render; the curve only from day 2
            assert "TOTAL RETURN" in card.upper() and "EXPECTANCY" in card.upper(), f"{theme}/{n}: {card} {errors}"
            assert "+2.00R" in card, f"one trade bought at 200 with a 190 stop and sold at 220 is +2R: {card}"
            if days < 2:
                assert page.locator("[data-analytics] [data-eqcurve]").count() == 0
                assert "starts tomorrow" in card, card
            else:
                assert page.locator("[data-analytics] [data-eqcurve] polyline[data-line='account']").count() == 1
                assert page.locator("[data-analytics] [data-eqcurve] polyline[data-line='spy']").count() == 1
                label = page.get_attribute("[data-analytics] [data-eqcurve]", "aria-label")
                assert label and "rebased to 100" in label, label
            if n == 30:
                page.screenshot(path=f"{OUT}/90_analytics_simple_{theme}.png", full_page=True)

            if n == 0:
                page.unroute("**/api/market?fn=snapshots*")
            # PORT: full tiles and sector bars
            page.fill("#cmd", "port"); page.press("#cmd", "Enter")
            page.wait_for_selector("#modal:not(.hidden) .sector-bars, .panel[data-code='PORT'] .sector-bars")
            text = page.inner_text("#modalBody") if page.locator("#modal:not(.hidden)").count() else page.inner_text(".panel[data-code='PORT']")
            assert "Technology" in text and "Energy" in text, text
            assert page.locator("#modalBody .sector-bars .sbar, .panel[data-code='PORT'] .sector-bars .sbar").count() == 2, "AAPL and MSFT share Technology"
            if n == 30:
                import re
                assert re.search(r"WORST DAY\s*\n\s*−\d", text, re.I), f"the worst day shows with a minus sign: {text}"
                page.screenshot(path=f"{OUT}/91_analytics_port_{theme}.png")
            ctx.close()
    b.close()

assert not errors, errors
print("ANALYTICS UI CHECK PASSED")
