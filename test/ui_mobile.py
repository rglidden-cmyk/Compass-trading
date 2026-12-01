"""Phone layout at 390x844 with touch, both themes: every mode, Replay and the order ticket.
Checks: no horizontal scroll, 44px tap targets, stock card first, header menu, swipeable terminal with dots,
bottom-sheet ticket, session-only status bar. Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []

SMALL_TARGETS = """() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const bad = [];
  for (const e of document.querySelectorAll('button, select, input:not([type=checkbox]):not([type=radio]), .pill')) {
    if (!vis(e) || e.closest('.chart-a11y table, .tv-lightweight-charts') || e.closest('#modal.hidden')) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || (r.width < 43.5 && !e.matches('input, select'))) bad.push(`${e.tagName.toLowerCase()}${e.className ? '.' + String(e.className).split(' ')[0] : ''}[${(e.getAttribute('aria-label') || e.textContent || e.name || '').trim().slice(0, 24)}] ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return bad;
}"""


def no_hscroll(page, where):
    # Compare with the real screen width: if content is too wide, mobile Chrome zooms out and innerWidth grows too.
    w = page.evaluate("[document.documentElement.scrollWidth, innerWidth, innerHeight]")
    assert w[1] == 390 and w[0] <= 390, f"{where}: page is wider than the phone (content {w[0]}px, layout viewport {w[1]}x{w[2]})"


def targets_ok(page, where):
    bad = page.evaluate(SMALL_TARGETS)
    assert not bad, f"{where}: tap targets under 44px: {bad[:8]}"


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme in ("dark", "light"):
        ctx = b.new_context(bypass_csp=True, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        ctx.add_init_script(f"localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}})); localStorage.setItem('compass-tour-v1', 'true');")
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
        page.goto(BASE + "/?notour", wait_until="networkidle")
        shot = lambda name: page.screenshot(path=f"{OUT}/m_{theme}_{name}.png")

        # Simple: one column, stock card first, no sideways scroll, big targets
        page.wait_for_selector("[data-stock] .big")
        assert page.locator("[data-stock]").bounding_box()["y"] < page.locator(".hero").bounding_box()["y"], "stock card comes first"
        no_hscroll(page, "simple"); targets_ok(page, "simple")
        assert not page.locator(".statusbar [data-clock]").is_visible() and page.locator(".statusbar [data-sess]").is_visible(), "status bar shows the session only"
        shot("1_simple")

        # Header menu: badges and toggles hidden until the menu opens
        assert not page.locator(".badges").is_visible()
        page.tap(".menu-btn")
        assert page.locator(".badges").is_visible() and page.locator("[data-ui-theme]").is_visible()
        assert page.get_attribute(".menu-btn", "aria-expanded") == "true"
        targets_ok(page, "menu")
        brand, modes = page.locator(".brand").bounding_box(), page.locator(".modes").bounding_box()
        assert brand["x"] + brand["width"] <= modes["x"], "the open menu must not push the modes over the logo"
        page.tap("[data-ui-alerts]")
        pop = page.locator(".pop").bounding_box()
        assert pop["x"] >= 0 and pop["x"] + pop["width"] <= 390, f"alerts popover fits on screen: {pop}"
        page.keyboard.press("Escape")
        shot("2_menu")
        page.tap(".menu-btn")

        # Order ticket: a bottom sheet
        page.tap(".simple [data-side='buy']")
        page.wait_for_selector("#modal[data-code='TRADE']:not(.hidden) [data-ticket]")
        page.wait_for_function("document.querySelector('#modal .modal-card').getAnimations().length === 0")  # the sheet slides up
        box =page.locator("#modal .modal-card").bounding_box()
        assert abs(box["y"] + box["height"] - 844) <= 1 and box["y"] > 40, f"ticket sits on the bottom edge as a sheet: {box}"
        assert abs(box["width"] - 390) <= 1
        no_hscroll(page, "ticket"); targets_ok(page, "ticket"); shot("3_ticket")
        page.tap("#modal .close")

        # Chart mode
        page.tap("[data-mode=chart]")
        page.wait_for_selector(".chartmode .chartbox")
        no_hscroll(page, "chart"); targets_ok(page, "chart"); shot("4_chart")

        # Terminal: swipeable panels with dots
        page.tap("[data-mode=terminal]")
        page.wait_for_selector(".panel-dots [data-dot]")
        assert page.locator(".panel-dots [data-dot]").count() == 6
        grid = page.locator(".grid").bounding_box()
        first = page.locator(".grid .panel").first.bounding_box()
        assert abs(first["width"] - grid["width"]) <= 1, "each panel fills the screen width"
        assert page.evaluate("getComputedStyle(document.querySelector('.grid')).scrollSnapType").startswith("x")
        assert page.get_attribute("[data-dot='0']", "aria-current") == "true"
        page.tap("[data-dot='2']")
        page.wait_for_function("document.querySelector(\"[data-dot='2']\").getAttribute('aria-current') === 'true'", timeout=4000)
        page.evaluate("document.querySelector('.grid').scrollBy({ left: -innerWidth })")
        page.wait_for_function("document.querySelector(\"[data-dot='1']\").getAttribute('aria-current') === 'true'", timeout=4000)
        no_hscroll(page, "terminal"); targets_ok(page, "terminal"); shot("5_terminal")

        # Strategy Lab: a full backtest result fits the width
        page.tap("[data-mode=simple]")
        page.fill("#cmd", "bt"); page.press("#cmd", "Enter")
        page.tap("[data-bt] button.primary")
        page.wait_for_selector("[data-btout] table", timeout=15000)
        over = page.evaluate("[...document.querySelectorAll('#modalBody *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('table, .dtable')).map(e => e.tagName + '.' + e.className).slice(0, 5)")
        assert not over, f"Strategy Lab content runs off the right edge: {over}"
        shot("5b_lab")
        page.tap("#modal .close")

        # Replay: setup and a running session
        page.tap("[data-mode=simple]")
        page.fill("#cmd", "spy replay"); page.press("#cmd", "Enter")
        page.wait_for_selector("[data-setup]")
        no_hscroll(page, "replay setup"); targets_ok(page, "replay setup")
        page.select_option("[data-scen]", "covid"); page.tap("[data-setup] button.primary")
        page.wait_for_selector("[data-rchart]", timeout=10000)
        page.tap("[data-rp-next]")
        assert page.inner_text("[data-prog]").startswith("1 candle")
        no_hscroll(page, "replay"); targets_ok(page, "replay"); shot("6_replay")
        page.tap("#modal .close")
        ctx.close()
    b.close()

assert not errors, errors
print("MOBILE UI CHECK PASSED")
