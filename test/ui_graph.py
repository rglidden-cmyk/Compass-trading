"""Company connections (REL): opens from the command line and shows SEC data or an honest unavailable message."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    page.fill("#cmd", "AAPL REL"); page.press("#cmd", "Enter")
    page.wait_for_function("document.querySelector('[data-rel]') || (document.querySelector('[data-relmsg]') && !document.querySelector('[data-relmsg]').textContent.startsWith('Reading'))", timeout=40000)
    txt = page.inner_text("body")
    assert ("Apple" in txt and "source" in txt) or "No SEC company record" in txt, txt[:400]
    assert not errors, errors
    b.close()
print("GRAPH UI CHECK PASSED")
