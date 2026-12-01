"""Keyboard-only browser test: no mouse at all. Places a paper trade, steps a replay, passes a quiz,
and opens and closes the alerts popover. Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []
ANSWERS_W1 = [1, 0, 2]


def active(page, sel):
    return page.evaluate("(s) => !!document.activeElement && document.activeElement.matches(s)", sel)


def tab_to(page, sel, limit=120):
    """Press Tab until the focused element matches sel. Fails if it is never reached."""
    for _ in range(limit):
        if active(page, sel):
            return
        page.keyboard.press("Tab")
    raise AssertionError(f"Tab never reached {sel}; stuck on {page.evaluate('document.activeElement.outerHTML.slice(0,120)')}")


def command(page, text):
    page.keyboard.press("Escape")
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("/")
    assert active(page, "#cmd"), "/ should focus the command line"
    page.keyboard.type(text)
    page.keyboard.press("Enter")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    sec_502 = []  # SEC EDGAR can be unreachable from test machines; the spec lists that 502 as expected
    page.on("response", lambda r: r.status == 502 and "/api/fundamentals" in r.url and sec_502.append(r.url))
    page.on("console", lambda m: m.type == "error" and "ERR_FAILED" not in m.text and "ERR_TUNNEL" not in m.text and not ("502" in m.text and sec_502) and errors.append(f"console: {m.text}"))
    page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
    page.goto(BASE + "/?notour", wait_until="networkidle")

    # 0) The first Tab lands on the skip link, and it moves focus to the main view
    page.keyboard.press("Tab")
    assert active(page, "a.skip"), "first Tab should reach the skip link"
    page.keyboard.press("Enter")
    assert active(page, "#view"), "skip link should move focus to the main view"

    # 1) Place a paper trade from the command line
    command(page, "buy 5 aapl")
    page.wait_for_selector("#modal:not(.hidden) [data-ticket]")
    assert page.input_value("[data-ticket] [name='amt']") == "5"
    tab_to(page, "[data-ticket] [name='ok']")
    page.keyboard.press("Space")
    tab_to(page, "[data-ticket] [data-submit]")
    page.keyboard.press("Enter")
    page.wait_for_function("JSON.parse(localStorage.getItem('compass-beta-v1')).acct.positions.AAPL?.qty === 5")

    # 2) Start a replay and step it with Enter on Next, then with the arrow key
    command(page, "spy replay")
    page.wait_for_selector("[data-setup]")
    tab_to(page, "[data-setup] button.primary")
    page.keyboard.press("Enter")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    tab_to(page, "[data-rp-next]")
    page.keyboard.press("Enter")
    assert page.inner_text("[data-prog]").startswith("1 candle"), page.inner_text("[data-prog]")
    page.keyboard.press("ArrowRight")
    assert page.inner_text("[data-prog]").startswith("2 candles"), page.inner_text("[data-prog]")
    label = page.get_attribute("[data-rchart]", "aria-label")
    assert label and "price so far" in label, label
    tab_to(page, "[data-dtable]")
    page.keyboard.press("Enter")
    assert page.get_attribute("[data-dtable]", "aria-expanded") == "true"
    assert page.locator(".dtable tbody tr").count() > 0

    # 3) Pass the week 1 quiz: open the Academy, reach a week card, answer with arrow keys
    command(page, "learn")
    tab_to(page, "[data-week='0']")
    page.keyboard.press("Enter")
    page.wait_for_selector("[data-quiz]")
    for k in range(3):
        tab_to(page, f"[data-q='{k}'] input")
        for _ in range(ANSWERS_W1[k]):
            page.keyboard.press("ArrowDown")
        page.keyboard.press("Space")
        assert page.is_checked(f"[data-q='{k}'] input[value='{ANSWERS_W1[k]}']"), f"question {k + 1}"
    tab_to(page, "[data-quiz] button.primary")
    page.keyboard.press("Enter")
    assert "passed" in page.inner_text("[data-qmsg]"), page.inner_text("[data-qmsg]")

    # 4) Alerts popover: open from the bell, add an alert, Escape returns focus to the bell
    page.keyboard.press("Escape")
    page.evaluate("document.querySelector('[data-ui-alerts]').focus()")
    page.keyboard.press("Enter")
    assert active(page, ".pop input[name='sym']"), "opening the popover should focus its first field"
    page.keyboard.type("AAPL")
    tab_to(page, ".pop [name='value']")
    page.keyboard.type("1")
    page.keyboard.press("Enter")
    assert page.locator(".pop [data-del]").count() == 1
    page.keyboard.press("Escape")
    assert active(page, "[data-ui-alerts]"), "Escape should return focus to the bell"
    page.screenshot(path=f"{OUT}/80_keyboard.png")
    b.close()

assert not errors, errors
print("KEYBOARD UI CHECK PASSED")
