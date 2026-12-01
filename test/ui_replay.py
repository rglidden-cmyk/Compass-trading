"""Browser test for Replay. Run the dev server first: node test/devserver.js 3123"""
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

    # 1) Mystery daily replay from Simple mode
    page.click("[data-replay]")
    page.wait_for_selector("[data-setup]")
    page.check("[data-setup] [name='mystery']")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    head = page.inner_text(".rp-main")
    assert "Mystery stock" in head, head
    assert "Day 0" in head, "dates should be hidden in mystery mode"
    price = float(page.inner_text("[data-racct] .kv div:nth-child(2)").replace("$", "").replace(",", ""))
    assert 99 <= price <= 101, f"mystery prices should be rescaled to ~100, got {price}"
    page.click("[data-rp-next]")
    page.fill("[data-rtrade] [name='qty']", "100")
    page.fill("[data-rtrade] [name='stop']", str(round(price * 0.9, 2)))
    assert "Sizing for 1% risk" in page.inner_text("[data-size]")
    page.click("[data-act='buy']")
    page.wait_for_timeout(200)
    assert "100 sh" in page.inner_text("[data-racct]"), page.inner_text("[data-racct]") + page.inner_text("[data-rmsg]")
    page.evaluate("document.activeElement.blur()")
    for _ in range(5):
        page.keyboard.press("ArrowRight")
    page.keyboard.press("Shift+ArrowRight")
    prog = page.inner_text("[data-prog]")
    assert prog.startswith("16 candles in"), prog
    page.screenshot(path=f"{OUT}/5_replay.png")
    page.click("[data-rp-finish]")
    page.wait_for_timeout(200)
    rep = page.inner_text("[data-rnote]")
    assert "The mystery stock was" in rep and "Buy & hold" in rep, rep
    page.screenshot(path=f"{OUT}/6_replay_report.png")

    # 2) New replay: named stock, specific date, then history table shows the first session
    page.click("[data-rp-again]")
    page.wait_for_selector("[data-setup]")
    assert "Your recent practice" in page.inner_text("#modalBody")
    page.fill("[data-setup] [name='sym']", "NVDA")
    page.fill("[data-setup] [name='date']", "2023-06-01")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    assert "2023-06-01" in page.inner_text("[data-when]"), page.inner_text("[data-when]")

    # 3) One past day of 5-minute candles, via the command line from Terminal mode
    page.keyboard.press("Escape")
    page.click(".modes button[data-mode='terminal']")
    page.fill("#cmd", "tesla replay")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-setup]")
    assert page.input_value("[data-setup] [name='sym']") == "TSLA"
    page.select_option("[data-setup] [name='kind']", "day")
    page.fill("[data-setup] [name='date']", "2024-03-15")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    when = page.inner_text("[data-when]")
    assert "2024-03-15" in when and "ET" in when, when
    page.click("[data-rp-play]")
    page.wait_for_timeout(1200)
    page.click("[data-rp-play]")
    assert not page.inner_text("[data-prog]").startswith("0 candles"), "play did not advance"
    page.screenshot(path=f"{OUT}/7_replay_day.png")

    # 4) Picking a market holiday names it and offers the next open day in one click
    page.keyboard.press("Escape")
    page.fill("#cmd", "spy replay")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-setup]")
    page.fill("[data-setup] [name='date']", "2025-07-04")
    page.click("[data-setup] button.primary")
    page.wait_for_selector("[data-use-next]")
    msg = page.inner_text("[data-err]")
    assert "Independence Day" in msg and "2025-07-07" in msg, msg
    page.screenshot(path=f"{OUT}/7b_replay_holiday.png")
    page.click("[data-use-next]")
    page.wait_for_selector("[data-rchart]", timeout=10000)
    assert "2025-07-07" in page.inner_text("[data-when]"), page.inner_text("[data-when]")
    b.close()

print("REPLAY UI CHECK PASSED" if not errors else "FAILED:\n" + "\n".join(errors))
