"""axe-core audit of every mode, modal and popover in both themes (WCAG 2.0-2.2 A and AA).
Needs `npm install` (axe-core is a dev dependency). Run the dev server first: node test/devserver.js 3123
Usage: python test/ui_a11y.py http://localhost:3123 OUTDIR [--block-cdn] [--verbose]
Fails on any serious or critical violation. Moderate and minor ones are listed but don't fail."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
BLOCK = "--block-cdn" in sys.argv
VERBOSE = "--verbose" in sys.argv
AXE = open(os.path.join(os.path.dirname(__file__), "..", "node_modules", "axe-core", "axe.min.js"), encoding="utf-8").read()
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
found = {}  # (rule id, impact) -> {screens, nodes, help, sample}


def audit(page, where):
    page.wait_for_timeout(400)
    if not page.evaluate("!!window.axe"):
        page.add_script_tag(content=AXE)
    res = page.evaluate("(tags) => axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })", TAGS)
    for v in res["violations"]:
        k = (v["id"], v["impact"])
        f = found.setdefault(k, {"screens": set(), "nodes": 0, "help": v["help"], "sample": []})
        f["screens"].add(where)
        f["nodes"] += len(v["nodes"])
        for n in v["nodes"][: 3 if VERBOSE else 1]:
            if len(f["sample"]) < (8 if VERBOSE else 2):
                f["sample"].append(f'{where}: {" ".join(n["target"])} :: {n.get("failureSummary", "").splitlines()[-1].strip()[:160]}')


def cmd(page, text):
    page.fill("#cmd", text)
    page.press("#cmd", "Enter")
    page.wait_for_timeout(700)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for theme in ("dark", "light"):
        ctx = b.new_context(bypass_csp=True, viewport={"width": 1440, "height": 900})
        ctx.add_init_script(f"localStorage.setItem('compass-ui-v1', JSON.stringify({{theme: '{theme}'}}));")
        page = ctx.new_page()
        if BLOCK:
            page.route("**/vendor/lightweight-charts*", lambda r: r.abort())
        # First-run tour (shown once, before the tour key is set)
        page.goto(BASE + "/", wait_until="networkidle")
        if page.locator(".tour, [data-tour]").count():
            audit(page, f"{theme}/tour")
        page.evaluate("localStorage.setItem('compass-tour-v1', 'true')")
        page.goto(BASE + "/?notour", wait_until="networkidle")
        audit(page, f"{theme}/simple")
        page.click("[data-mode=chart]"); page.wait_for_timeout(800); audit(page, f"{theme}/chart")
        page.click("[data-mode=terminal]"); page.wait_for_timeout(1200); audit(page, f"{theme}/terminal")
        cmd(page, "PORT"); audit(page, f"{theme}/terminal-port")
        cmd(page, "JRNL"); audit(page, f"{theme}/terminal-jrnl")
        cmd(page, "RISK"); audit(page, f"{theme}/terminal-risk")
        cmd(page, "HELP"); audit(page, f"{theme}/terminal-help")
        page.click("[data-mode=simple]"); page.wait_for_timeout(600)
        cmd(page, "buy 5 aapl"); audit(page, f"{theme}/ticket"); page.keyboard.press("Escape"); page.wait_for_timeout(300)
        cmd(page, "SPY REPLAY"); audit(page, f"{theme}/replay-setup")
        page.select_option("[data-scen]", "covid"); page.click("[data-setup] button.primary")
        page.wait_for_selector("[data-rchart]", timeout=10000); audit(page, f"{theme}/replay-session")
        page.click("[data-rp-finish]"); page.wait_for_selector("[data-rp-again]"); audit(page, f"{theme}/replay-report")
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        cmd(page, "BT"); audit(page, f"{theme}/lab-setup")
        page.click("[data-bt] button.primary"); page.wait_for_selector("[data-btout] table", timeout=15000); audit(page, f"{theme}/lab-result")
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        cmd(page, "LEARN"); audit(page, f"{theme}/academy")
        page.click("[data-week='0']"); page.wait_for_selector("[data-quiz]"); audit(page, f"{theme}/academy-week")
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        cmd(page, "DRILL"); audit(page, f"{theme}/drills")
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        page.click("[data-ui-alerts]"); audit(page, f"{theme}/alerts")
        ctx.close()
    b.close()

bad = {k: v for k, v in found.items() if k[1] in ("serious", "critical")}
order = {"critical": 0, "serious": 1, "moderate": 2, "minor": 3}
for (rid, impact), f in sorted(found.items(), key=lambda kv: (order.get(kv[0][1], 9), kv[0][0])):
    print(f"[{impact}] {rid}: {f['help']} · {f['nodes']} nodes on {len(f['screens'])} screens")
    for s in f["sample"]:
        print("    " + s)
json.dump({f"{k[0]}|{k[1]}": {"nodes": v["nodes"], "screens": sorted(v["screens"])} for k, v in found.items()}, open(os.path.join(OUT, "a11y.json"), "w"), indent=1)
assert not bad, f"{len(bad)} serious/critical axe rules failing"
print("A11Y CHECK PASSED")
