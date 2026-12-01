"""Evidence report (EVID): sample run, pasted CSV, bad input, downloads, analytics event, and no upload of the data."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1280, "height": 900})
    errors, posts = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("request", lambda r: r.method == "POST" and posts.append((r.url, r.post_data or "")))
    page.goto(BASE + "/?notour", wait_until="networkidle")

    # Entry point on the home screen
    page.click("[data-evid]")
    page.wait_for_selector("[data-evform]")
    page.fill("[data-evform] [name=trials]", "12")
    page.fill("[data-evform] [name=holdout]", "2023-01-02")
    page.click("[data-sample]")
    page.wait_for_selector("[data-evreport]", timeout=20000)
    txt = page.inner_text("[data-evreport]")
    assert "SAMPLE DATA: NOT EVIDENCE" in txt, txt[:300]
    assert page.inner_text("[data-verdict]").strip() in ("Insufficient Evidence", "Underperforming", "Competitive", "Promising", "Robust Historical Outperformance")
    assert "12 trials" in txt, "trial count not used"
    assert "declared" in txt and "2023-01-02" in txt
    assert page.query_selector("[data-rc]"), "Reality Check missing with a variant column"
    page.screenshot(path=f"{OUT}/evidence_sample.png", full_page=False)
    with page.expect_download() as dl:
        page.click("[data-dltxt]")
    assert dl.value.suggested_filename.endswith(".txt")

    # The returns never leave the browser: only the analytics event is posted, with no CSV content.
    ev = [json.loads(d) for (u, d) in posts if u.endswith("/api/event") and d]
    assert any(e.get("name") == "evidence_report_run" and e.get("props", {}).get("source") == "sample" for e in ev), ev
    assert not any("0.0" in d and "strategy" in d for (u, d) in posts), "CSV content was posted somewhere"

    # Pasted CSV with an error
    page.click("[data-evform] summary")
    page.fill("[data-evform] textarea[name=text]", "date,strategy\n2020-01-02,0.01\n2020-01-01,0.02\n" + "\n".join(f"2020-02-{d:02d},0.001" for d in range(1, 29)))
    page.fill("[data-evform] [name=holdout]", "")
    page.click("[data-evform] button.primary")
    page.wait_for_selector("text=Could not build a report", timeout=10000)
    assert "increase" in page.inner_text("[data-evout]")

    # Unparseable text
    page.fill("[data-evform] textarea[name=text]", "hello world")
    page.click("[data-evform] button.primary")
    page.wait_for_selector("text=Could not read that file", timeout=10000)

    # Command-line entry
    page.keyboard.press("Escape")
    page.fill("#cmd", "validate my backtest")
    page.press("#cmd", "Enter")
    page.wait_for_selector("[data-evform]")
    assert not errors, errors
    b.close()
print("EVIDENCE UI CHECK PASSED")
