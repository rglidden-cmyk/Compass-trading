"""The QuantConnect page: its example runs through the real reader, a person's own results file gives a verdict, a list of
orders is refused with a way forward, and nothing is uploaded."""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = open(os.path.join(ROOT, "examples", "quantconnect-results.json"), "rb").read()
ORDERS = b"Time,Symbol,Price,Quantity,Type,Status,Value,Tag\n2024-01-02T14:31:00Z,SPY,470,10,Market,Filled,4700,\n2024-01-03T14:31:00Z,SPY,472,-10,Market,Filled,-4720,\n"

def wait(page, expr, seconds=20):  # wait_for_function needs eval, which the site's security policy forbids
    end = time.time() + seconds
    while time.time() < end:
        try:
            if page.evaluate(expr): return
        except Exception: pass
        time.sleep(0.1)
    raise AssertionError(f"timed out waiting for: {expr[:90]}")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for w, h in ((1280, 800), (390, 844), (320, 640)):
        cx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); g = cx.new_page(); errors, posts = [], []
        g.on("pageerror", lambda e: errors.append(str(e))); g.on("console", lambda m: m.type == "error" and errors.append(m.text))
        g.on("request", lambda r: r.method == "POST" and posts.append(r.url))
        g.goto(BASE + "/quantconnect.html", wait_until="networkidle")
        assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"sideways scroll at {w}"
        assert g.evaluate("document.querySelector('main .btn.primary').getBoundingClientRect().bottom < innerHeight"), f"the button is in the first screen at {w}"
        g.screenshot(path=os.path.join(OUT, f"quantconnect-{w}.png"), full_page=True)
        g.click("text=See an example"); g.wait_for_selector("#result1 [data-verdict]", timeout=30000)
        said = g.inner_text("#result1"); assert "Likely overfit" in said and "Read as a QuantConnect result" in said, said[:400]
        assert g.input_value("#mTrials") == "30"; g.wait_for_timeout(300)
        g.screenshot(path=os.path.join(OUT, f"quantconnect-result-{w}.png"))
        g.goto(BASE + "/quantconnect.html", wait_until="networkidle"); g.click("text=Check my backtest"); wait(g, "window.__verifyReady === true")
        g.set_input_files("#file1", files=[{"name": "My strategy.json", "mimeType": "application/json", "buffer": FILE}]); g.wait_for_selector("#result1 [data-verdict]", timeout=30000)
        assert "Read as a QuantConnect result" in g.inner_text("#result1") and g.input_value("#mTrials") == "1"
        g.set_input_files("#file1", files=[{"name": "orders.csv", "mimeType": "text/csv", "buffer": ORDERS}]); wait(g, "document.querySelector('#result1').innerText.includes('list of orders')")
        g.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
        g.set_input_files("#file2", files=[{"name": "a.json", "mimeType": "application/json", "buffer": FILE}, {"name": "b.json", "mimeType": "application/json", "buffer": FILE}, {"name": "bad.json", "mimeType": "application/json", "buffer": b'{"a": 1}'}])
        g.wait_for_selector("#bSum", timeout=60000); said = g.inner_text("#result2"); assert g.locator("#result2 tbody tr[data-id]").count() == 1 and "b (same as a)" in said and "not a QuantConnect result" in said, said # both files are read; the same results count once
        assert not errors and not posts, (errors, posts); cx.close()
    b.close()
print("ui_quantconnect ok")
