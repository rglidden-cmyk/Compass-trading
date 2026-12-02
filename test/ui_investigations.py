"""Investigations (INV): start, add note/source/calculation, refuse bad input, conclude with evidence, export."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    # Put a real experiment in the research log via the evidence report (pasted CSV, not the sample)
    rows = ["date,strategy,benchmark"] + [f"2021-{m:02d}-{d:02d},{0.001*((d%5)-2):.4f},{0.0005*((d%3)-1):.4f}" for m in range(1, 13) for d in range(1, 26)]
    page.click("[data-evid]"); page.wait_for_selector("[data-evform]")
    page.click("[data-evform] summary")
    page.fill("[data-evform] textarea[name=text]", "\n".join(rows))
    page.click("[data-evform] button.primary")
    page.wait_for_selector("[data-evreport]", timeout=20000)
    page.keyboard.press("Escape")
    page.fill("#cmd", "investigations"); page.press("#cmd", "Enter")
    page.wait_for_selector("[data-newinv]")
    page.click("[data-newinv] button.primary")
    assert "question" in page.inner_text("[data-nmsg]")
    page.fill("[data-newinv] input[name=q]", "Is the strategy edge real?")
    page.click("[data-newinv] button.primary")
    page.wait_for_selector("[data-question]")
    page.fill("[data-addsrc] input[name=url]", "javascript:alert(1)")
    page.evaluate("document.querySelector('[data-addsrc] input[name=url]').type='text'")
    page.click("[data-addsrc] button")
    assert "http" in page.inner_text("[data-imsg]")
    page.fill("[data-addsrc] input[name=url]", "https://www.sec.gov/edgar")
    page.click("[data-addsrc] button")
    page.fill("[data-addnote] input[name=text]", "Tried 12 versions.")
    page.click("[data-addnote] button")
    page.click("[data-addcalc] button")
    assert page.locator("[data-item]").count() == 3, page.inner_text(".inv-items")
    page.click("text=Conclude")
    page.fill("[data-conclude] textarea", "Not convincing yet.")
    page.click("[data-conclude] button.primary")
    assert "Cite" in page.inner_text("[data-imsg]")
    page.check("[data-conclude] input[name=ev] >> nth=2")
    page.click("[data-conclude] button.primary")
    page.wait_for_selector("text=low confidence")
    page.screenshot(path=f"{OUT}/investigation.png")
    with page.expect_download() as dl:
        page.click("[data-export]")
    assert dl.value.suggested_filename.endswith(".md")
    page.click("[data-back]")
    assert "concluded" in page.inner_text(".inv-list")
    assert not errors, errors
    b.close()
print("INVESTIGATIONS UI CHECK PASSED")
