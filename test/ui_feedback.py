"""Feedback form and anonymous analytics: events are sent, carry no tickers, and the opt-out stops them."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1280, "height": 860})
    sent = []
    page.on("request", lambda r: r.url.endswith("/api/event") and r.method == "POST" and sent.append(json.loads(r.post_data)))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    assert any(e.get("name") == "app_open" for e in sent), f"no app_open event: {sent}"
    assert all("AAPL" not in json.dumps(e) for e in sent), "an event leaked a ticker"

    page.click("#feedbackLink")
    page.wait_for_selector("[data-fb]")
    page.click("[data-fb] button.primary")
    assert "Pick a rating" in page.inner_text("[data-fbmsg]")
    page.check("input[name=rating][value='4']")
    page.select_option("select[name=kind]", "confusing")
    page.fill("textarea[name=text]", "The optimizer label was unclear.")
    page.screenshot(path=f"{OUT}/feedback_form.png")
    page.click("[data-fb] button.primary")
    page.wait_for_selector("#modal.hidden", state="attached")
    page.wait_for_timeout(300)
    fb = [e for e in sent if e.get("type") == "feedback"]
    assert fb and fb[0]["rating"] == 4 and fb[0]["kind"] == "confusing", fb
    assert "Thanks" in page.inner_text("#toast")
    assert any(e.get("name") == "feedback_sent" for e in sent)

    # Opt out: no more events from this browser.
    page.click("#feedbackLink")
    page.check("[data-optout]")
    page.keyboard.press("Escape")
    n = len(sent)
    page.fill("#cmd", "AAPL BT")
    page.press("#cmd", "Enter")
    page.wait_for_timeout(600)
    assert len(sent) == n, f"events sent after opt-out: {sent[n:]}"
    assert not errors, errors
    b.close()
print("FEEDBACK UI CHECK PASSED")
