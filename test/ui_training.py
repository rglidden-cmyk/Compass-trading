"""Browser test for the Academy, quizzes, XP and drills. Run the dev server first: node test/devserver.js 3123"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
errors = []
ANSWERS_W1 = [1, 0, 2]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: m.type == "error" and "ERR_FAILED" not in m.text and "ERR_TUNNEL" not in m.text and errors.append(f"console: {m.text}"))
    page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
    page.goto(BASE + "/?notour", wait_until="networkidle")
    assert "Lv 1" in page.inner_text("#xpBadge")
    assert "Week 1: How markets work" in page.inner_text(".simple")
    page.screenshot(path=f"{OUT}/20_simple_training.png")

    # Academy week 1: wrong quiz first, then right
    page.click("[data-learn]")
    page.wait_for_selector("[data-quiz]")
    for k in range(3):
        page.check(f"[data-q='{k}'] input[value='{(ANSWERS_W1[k] + 1) % 3}']")
    page.click("[data-quiz] button.primary")
    assert "try again" in page.inner_text("[data-qmsg]")
    assert page.locator(".why:not(.hidden)").count() == 3
    for k in range(3):
        page.check(f"[data-q='{k}'] input[value='{ANSWERS_W1[k]}']")
    page.click("[data-quiz] button.primary")
    assert "passed" in page.inner_text("[data-qmsg]")
    assert "150 XP" in page.inner_text("#xpBadge"), page.inner_text("#xpBadge")
    page.screenshot(path=f"{OUT}/21_week_quiz.png", full_page=True)
    page.click("[data-did]")
    assert "200 XP" in page.inner_text("#xpBadge")
    assert "Lv 2" in page.inner_text("#xpBadge"), "should level up to Apprentice"

    # Course overview
    page.click("[data-back]")
    page.wait_for_selector(".course")
    assert page.locator(".week.done").count() == 1
    assert "up next" in page.inner_text(".week.next")
    page.screenshot(path=f"{OUT}/22_course.png")

    # Week 9 practice opens Replay with the COVID scenario loaded
    page.click("[data-week='8']")
    page.click("[data-go]")
    page.wait_for_function("document.querySelector('[data-setup] [name=sym]') && document.querySelector('[data-setup] [name=sym]').value === 'SPY'")
    assert page.input_value("[data-setup] [name='date']") == "2020-02-12"
    page.keyboard.press("Escape")

    # Week 5 practice opens Strategy Lab on the RSI rule
    page.fill("#cmd", "learn"); page.press("#cmd", "Enter")
    page.wait_for_selector(".course")
    page.click("[data-week='4']")
    page.click("[data-go]")
    page.wait_for_selector("[data-bt] [name='strategy']")
    assert page.input_value("[data-bt] [name='strategy']") == "rsiRev"
    page.keyboard.press("Escape")

    # Drills via the command line
    page.fill("#cmd", "drill"); page.press("#cmd", "Enter")
    page.wait_for_selector("[data-tab='sizing']")
    txt = page.inner_text("[data-drill]")
    page.fill("[data-answer] [name='n']", "1")
    page.click("[data-answer] button")
    page.wait_for_selector("[data-again]")
    res = page.inner_text("[data-res]")
    assert "Shares =" in res, res
    page.click("[data-again]")
    page.wait_for_selector("[data-answer] [name='n']")

    page.click("[data-tab='expect']")
    page.click("[data-a='pos']")
    page.wait_for_selector("[data-again]")
    assert "Expectancy =" in page.inner_text("[data-res]")

    page.click("[data-tab='trend']")
    page.wait_for_selector("[data-chart] svg rect", timeout=10000)
    page.screenshot(path=f"{OUT}/23_trend_drill.png")
    page.click("[data-a='up']")
    page.wait_for_selector("[data-again]")
    assert "over 60 days" in page.inner_text("[data-res]")

    page.click("[data-tab='calc']")
    page.fill("[data-calc] [name='account']", "100000")
    page.fill("[data-calc] [name='risk']", "1")
    page.fill("[data-calc] [name='entry']", "50")
    page.fill("[data-calc] [name='stop']", "48")
    out = page.inner_text("[data-calcout]")
    assert "500 shares" in out, out
    page.screenshot(path=f"{OUT}/24_calc.png")
    page.fill("[data-calc] [name='sym']", "AAPL")
    page.fill("[data-calc] [name='entry']", "200")
    page.fill("[data-calc] [name='stop']", "196")
    page.click("[data-ticket]")
    page.wait_for_timeout(500)
    assert "AAPL" in page.inner_text("#modalTitle")

    # Progress survives a reload
    page.reload(wait_until="networkidle")
    assert "Lv 2" in page.inner_text("#xpBadge")
    b.close()

assert not errors, errors
print("ui_training OK")
