"""home.css is a cut-down verify.css. With either one, every element of the public pages must be styled the same: closed,
with a report open, with every section open, on a phone and a desktop, on screen and in print."""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FULL = open(os.path.join(ROOT, "verify.css"), encoding="utf-8").read()
READ = """() => [...document.querySelectorAll('body, body *')].flatMap((e) => ['', '::before', '::after'].map((p) => {
  const s = getComputedStyle(e, p || null); if (p && s.content === 'none') return '';
  let t = ''; for (const k of s) if (!k.startsWith('--')) t += k + ':' + s.getPropertyValue(k) + ';';
  return (e.id ? '#' + e.id : e.tagName + '.' + (e.getAttribute('class') || '')) + p + ' ' + t; }))"""

def states(b, full, w, h):
    cx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); g = cx.new_page(); out = {}
    if full: g.route("**/home.css", lambda r: r.fulfill(status=200, content_type="text/css", body=FULL))
    def snap(name): g.wait_for_timeout(250); out[name] = g.evaluate(READ)
    for u in ("/privacy.html", "/terms.html", "/report.html", "/quantconnect.html"):
        g.goto(BASE + u, wait_until="networkidle"); snap(u)
    g.goto(BASE + "/", wait_until="networkidle"); snap("home")
    for name in ("martingale", "peek", "honest"):
        g.evaluate("document.querySelector('#result1').innerHTML = ''"); g.click(f".ex[data-sample={name}]"); g.wait_for_selector("#result1 [data-verdict]"); g.wait_for_timeout(600); snap(name)
    log = "Close time,Profit\n" + "\n".join(f"202{y}-{m:02d}-{d:02d},{((d * 37 + m * 11) % 101) - 44}" for y in (2, 3) for m in range(1, 13) for d in range(1, 28))
    g.set_input_files("#file1", files=[{"name": "log.csv", "mimeType": "text/csv", "buffer": log.encode()}]); g.wait_for_selector("#result1 .trades")
    g.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; }); document.querySelectorAll('.rfold:not(.shown)').forEach((x) => x.click())")
    g.click("#sampleBatch"); g.wait_for_selector("#bSum", timeout=60000); g.click("#result1 [data-act=register]"); g.wait_for_timeout(600); g.click("#paste1"); g.mouse.move(0, 0); g.evaluate("document.activeElement.blur(); scrollTo(0, 0)"); g.wait_for_timeout(2500); snap("everything open")
    g.emulate_media(media="print"); snap("print"); g.emulate_media(media="screen")
    g.set_input_files("#file1", files=[{"name": "x.csv", "mimeType": "text/csv", "buffer": b"hello"}]); g.wait_for_selector("#result1 .rep-help"); snap("unreadable")
    cx.close(); return out

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    n, only = 0, [int(x) for x in sys.argv[3:]]  # a width may be given, to run each on its own
    for w, h in [s for s in ((390, 844), (1280, 800)) if not only or s[0] in only]:
        small, full = states(b, False, w, h), states(b, True, w, h)
        for name in full:
            a, z = small[name], full[name]; assert len(a) == len(z), (name, w, len(a), len(z))
            bad = []
            for x, y in zip(a, z):
                if x != y: bad.append((x.split(" ")[0], [(i, j) for i, j in zip(x.split(";"), y.split(";")) if i != j][:3]))
            assert not bad, f"home.css differs on {name} at {w}px, {len(bad)} elements: {bad[:4]}"
            n += len(a)
    b.close()
print(f"ui_home_css ok, {n} styles compared")
