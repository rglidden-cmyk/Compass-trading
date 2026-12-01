"""DES and FA for a fund (GLD) and a company (AAPL), both themes: funds show what they are and skip P/E and EPS;
demo prices sit at realistic levels. SEC data may be unreachable from a test machine; FA checks adapt.
Run: npm run test:ui -- ui_funds   (or start node test/devserver.js 3123 and run this file)"""
import os, re, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []


def panel_text(page, code):
    page.wait_for_function(f"(() => {{ const p = document.querySelector(\".panel[data-code='{code}'] .pbody\"); return p && !/Loading/.test(p.innerText) && p.innerText.trim().length > 20; }})()", timeout=20000)
    return page.inner_text(f".panel[data-code='{code}'] .pbody")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme in ("dark", "light"):
        ctx = b.new_context(bypass_csp=True, viewport={"width": 1440, "height": 900})
        ctx.add_init_script(f"localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}})); localStorage.setItem('compass-tour-v1', 'true');")
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.goto(BASE + "/?notour", wait_until="networkidle")
        page.click("[data-mode=terminal]")
        page.wait_for_selector(".panel[data-code='DES']")

        # Fund: GLD
        page.fill("#cmd", "gld des"); page.press("#cmd", "Enter")
        page.wait_for_function("document.querySelector(\".panel[data-code='DES'] .pbody\").innerText.includes('GLD') || document.querySelector(\".panel[data-code='DES'] .pbody\").innerText.includes('GOLD')", timeout=20000)
        des = panel_text(page, "DES")
        assert "FUND" in des.upper() and "What it is" in des and "gold" in des.lower(), des
        for row in ("P/E", r"EPS.*", "Market cap", r"Revenue.*"):
            assert not re.search(rf"^{row}$", des, re.M), f"no {row} row for a fund: {des}"
        price = float(re.search(r"\$([\d,]+\.\d\d)", des).group(1).replace(",", ""))
        assert 200 < price < 600, f"GLD demo price looks real ({price})"
        assert "Where in that range" in des and "1-year change" in des
        fa = panel_text(page, "FA")
        if "SEC" in fa and "error" not in fa.lower() and "unavailable" not in fa.lower():
            assert "is a fund" in fa and "Revenue" not in fa, fa
            assert "$-" not in fa, "negative dollars use a true minus sign"
        page.screenshot(path=f"{OUT}/fund_gld_{theme}.png")

        # Company: AAPL
        page.fill("#cmd", "aapl des"); page.press("#cmd", "Enter")
        page.wait_for_function("document.querySelector(\".panel[data-code='DES'] .pbody\").innerText.includes('AAPL') || document.querySelector(\".panel[data-code='DES'] .pbody\").innerText.toUpperCase().includes('APPLE')", timeout=20000)
        des = panel_text(page, "DES")
        assert "FUND" not in des and re.search(r"^P/E$", des, re.M) and re.search(r"^Market cap$", des, re.M), des
        page.wait_for_function("(() => { const t = document.querySelector(\".panel[data-code='DES'] [data-filings]\")?.innerText || ''; return /Latest SEC filings|unavailable/i.test(t) && !/Loading/.test(t); })()", timeout=20000)
        filed = page.inner_text(".panel[data-code='DES'] [data-filings]")
        if re.search("latest sec filings", filed, re.I):  # SEC reachable
            assert "Form 4" in filed and "SEC EDGAR" in filed, filed
        fa = panel_text(page, "FA")
        if "Revenue" in fa:
            assert "Revenue growth" in fa and "Return on equity" in fa, fa
        page.screenshot(path=f"{OUT}/fund_aapl_{theme}.png")

        # Sector heatmap periods (Macro Desk workspace)
        page.select_option("[data-ws]", "macro")
        page.wait_for_selector(".panel[data-code='SECT'] .tile", timeout=20000)
        page.click(".panel[data-code='SECT'] [data-per='1M']")
        page.wait_for_function("document.querySelector(\".panel[data-code='SECT'] .pbody\").innerText.includes('last month')", timeout=20000)
        sect = page.inner_text(".panel[data-code='SECT'] .pbody")
        assert page.locator(".panel[data-code='SECT'] .tile").count() == 11, sect
        assert page.get_attribute(".panel[data-code='SECT'] [data-per='1M']", "aria-pressed") == "true"
        assert "-" not in re.sub(r"[A-Za-z]-[A-Za-z]", "", sect.split("last month")[0].split("1Y")[-1]), "negatives use a true minus sign"
        page.screenshot(path=f"{OUT}/sect_{theme}.png")
        page.select_option("[data-ws]", "research")
        ctx.close()
    b.close()

assert not errors, errors
print("FUNDS UI CHECK PASSED")
