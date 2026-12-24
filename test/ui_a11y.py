"""axe-core audit of the Compass Verify page in dark and light themes (WCAG 2.0-2.2 A and AA): the landing view,
a single-strategy report, a batch screen and the tracking list. Needs `npm install` (axe-core is a dev dependency).
Usage: python test/ui_a11y.py http://localhost:3123 OUTDIR
Fails on any serious or critical violation; moderate and minor ones are listed but don't fail."""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
AXE = open(os.path.join(os.path.dirname(__file__), "..", "node_modules", "axe-core", "axe.min.js"), encoding="utf-8").read()
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
found = {}


def audit(page, where):
    # Audit the page as it settles, not a frame of an entrance: a region that is still arriving (Screening's verdict
    # fading in, a backtest re-running) says so with aria-busy, and colours measured mid-fade are not the page's.
    wait(page, "!document.querySelector('[aria-busy=\"true\"]')")
    # Always from the top. axe measures the whole page wherever it is scrolled to, but a button that happens to be halfway
    # under the fixed top bar counts as too small, and one more line of text anywhere moves which button that is.
    page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
    page.wait_for_timeout(300)
    if not page.evaluate("!!window.axe"):
        page.add_script_tag(content=AXE)
    res = page.evaluate("(tags) => axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })", TAGS)
    for v in res["violations"]:
        f = found.setdefault((v["id"], v["impact"]), {"screens": set(), "nodes": 0, "help": v["help"], "sample": []})
        f["screens"].add(where); f["nodes"] += len(v["nodes"])
        for n in v["nodes"][:1]:
            if len(f["sample"]) < 3:
                f["sample"].append(f'{where}: {" ".join(n["target"])} :: {n.get("failureSummary", "").splitlines()[-1].strip()[:160]}')


def wait(page, expr, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        if page.evaluate(expr):
            return
        time.sleep(0.2)
    raise AssertionError(f"timed out: {expr}")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for scheme in ("dark", "light"):
        ctx = b.new_context(bypass_csp=True, color_scheme=scheme, viewport={"width": 1366, "height": 900})
        page = ctx.new_page()
        for pg, ready in (("/", "window.__landingReady === true"), ("/overview.html", "window.__pageReady === true"), ("/lab.html", "window.__pageReady === true"), ("/backtest.html", "window.__pageReady === true"), ("/evidence.html", "window.__pageReady === true")):
            page.goto(BASE + pg, wait_until="networkidle"); wait(page, ready); audit(page, f"{scheme}{pg}")
        page.goto(BASE + "/screen.html", wait_until="networkidle")
        wait(page, "window.__verifyReady === true")
        audit(page, f"{scheme}/screen")
        for pg in ("/privacy.html", "/terms.html", "/report.html", "/404.html"):
            page.goto(BASE + pg, wait_until="networkidle"); page.wait_for_timeout(400); audit(page, f"{scheme}{pg}")
        page.goto(BASE + "/screen.html", wait_until="networkidle"); wait(page, "window.__verifyReady === true")
        page.click(".samples [data-sample=honest]"); wait(page, "!!document.querySelector('#result1 [data-verdict]')")
        audit(page, f"{scheme}/report")
        page.click("#result1 [data-act=register]"); wait(page, "!!document.querySelector('#trackList [data-track]')")
        page.click("#sampleBatch"); wait(page, "document.querySelectorAll('#result2 tbody tr').length === 30")
        audit(page, f"{scheme}/batch+track")
        ctx.close()
    b.close()

bad = {k: v for k, v in found.items() if k[1] in ("serious", "critical")}
for (rid, impact), f in sorted(found.items()):
    print(f"[{impact}] {rid}: {f['help']} · {f['nodes']} nodes on {len(f['screens'])} screens")
    for s in f["sample"]:
        print("    " + s)
json.dump({f"{k[0]}|{k[1]}": {"nodes": v["nodes"], "screens": sorted(v["screens"])} for k, v in found.items()}, open(os.path.join(OUT, "a11y.json"), "w"), indent=1)
assert not bad, f"{len(bad)} serious/critical axe rules failing: " + " || ".join(f"{k[0]} on {sorted(v['screens'])[:3]}: {v['sample'][:2]}" for k, v in bad.items())
print("A11Y CHECK PASSED")
