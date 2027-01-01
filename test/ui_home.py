"""The one-page site: everything on /, nothing else to find. A trade log gives a verdict and the trades' own figures,
the examples run, links open the part they name, and the older pages' addresses lead home."""
import datetime, json, os, random, re, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def wait(page, expr, timeout=20000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if page.evaluate(expr): return
        except Exception: pass
        time.sleep(0.1)
    raise AssertionError(f"timed out waiting for: {expr[:90]}")

random.seed(4)
day, rows = datetime.date(2021, 1, 4), []
for _ in range(300):
    day += datetime.timedelta(days=random.choice([2, 4, 7])); rows.append(f"{day},{random.gauss(18, 160):.2f}")
LOG = "Close time,Profit\n" + "\n".join(rows)
SIDE = "document.documentElement.scrollWidth <= innerWidth"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for w, h in ((1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 640)):
        cx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); g = cx.new_page()
        errors, posts = [], []
        g.on("pageerror", lambda e: errors.append(str(e))); g.on("console", lambda m: m.type == "error" and errors.append(m.text))
        g.on("request", lambda r: r.method == "POST" and posts.append(r.url))
        g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
        assert g.locator("h1").count() == 1 and g.locator("#top nav").count() == 0, "one page, no tabs"
        own = g.evaluate("[...document.querySelectorAll('a[href]')].filter((a) => a.origin === location.origin).map((a) => a.pathname)")
        assert set(own) <= {"/", "/quantconnect.html", "/privacy.html", "/terms.html"}, f"no way out to the older pages: {own}"
        assert g.evaluate("document.querySelector('#drop1').getBoundingClientRect().top < innerHeight * 0.75"), f"the tool is in the first screen at {w}"
        # The owner wants one minimal page: the tool with its examples, what it checks, and one list of questions.
        shape = g.evaluate("[[...document.querySelectorAll('main h2')].filter((h) => h.checkVisibility()).map((h) => h.textContent), document.documentElement.scrollHeight, document.querySelectorAll('main > section').length]")
        assert shape[0] == ["What it checks", "Questions"] and shape[2] == 3 and shape[1] < {1440: 2310, 1024: 2310, 768: 2530, 390: 2870, 320: 3070}[w], f"the page should stay three short parts: {shape}"
        g.click(".fan button"); g.click(".fan button")
        for _ in range(12):  # a winner of any size stays inside the picture, and new draws differ
            g.evaluate("document.querySelector('.fan button').click()"); x, y = map(int, g.get_attribute(".fan canvas", "data-tip").split(",")); cw, ch = g.evaluate("(() => { const r = document.querySelector('.fan canvas').getBoundingClientRect(); return [r.width, r.height]; })()")
            assert 0 < x <= cw - 30 and 30 <= y < ch, (w, x, y, cw, ch)
        assert g.inner_text(".fan-say").startswith("Draw 15:") and g.inner_text("#vSay").startswith("Draw 15") and g.locator(".fan canvas").count() == 1 and g.is_visible(".fan .sim-stamp")
        look = g.evaluate("(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r('#pick1'), b = r('#paste1'), f = r('.fan canvas'); return [a.height >= 44, b.height >= 44, f.height >= 120, f.right <= innerWidth + 1, getComputedStyle(document.querySelector('#pick1')).textTransform]; })()")
        assert look == [True, True, True, True, "none"], f"one clear button and the picture, inside the screen: {look}"
        tops = g.evaluate("[...document.querySelectorAll('.ex')].map((e) => e.getBoundingClientRect().top - e.querySelector('svg').getBoundingClientRect().top)")
        assert max(tops) - min(tops) < 1, f"the examples line up: {tops}"
        assert g.evaluate(SIDE), f"sideways scroll at {w}"

        g.set_input_files("#file1", files=[{"name": "mine.csv", "mimeType": "text/csv", "buffer": LOG.encode()}])
        g.wait_for_selector("#result1 .trades")
        # The report opens on the answer; every other part is one labelled button away, and none is lost.
        folds = g.evaluate("[...document.querySelectorAll('#result1 .rfold')].map((x) => x.dataset.rfold)")
        assert folds == ["trades", "tries", "numbers", "more", "challenge", "checked", "save"], folds
        assert g.evaluate("[...document.querySelectorAll('#result1 .rfold + *')].every((e) => !e.offsetParent)"), "folded parts start closed"
        assert g.locator("#result1 .next li:visible").count() == 4 and g.is_visible("#result1 [data-act=register].primary")
        assert "Days counted as a year" in g.text_content("#result1"), "trades that close on weekends too: a year is 365 days"
        # At 320px the sentence about luck takes four lines (90px); every other width keeps its limit.
        high = g.evaluate("document.querySelector('#result1').offsetHeight"); assert high < (3110 if w < 360 else 2920 if w < 500 else 2190 if w < 900 else 2040), f"the closed report is {high}px long at {w}"
        # The strategy's own line runs along the foot of the answer, clear of its words, and is not read out twice.
        assert g.evaluate("(() => { const c = document.querySelector('#result1 .verdict > .course'), r = c.getBoundingClientRect(), v = c.parentElement.getBoundingClientRect(); return c.getAttribute('aria-hidden') === 'true' && Math.abs(r.width - v.width) < 2 && Math.abs(r.bottom - v.bottom) < 2 && [...c.parentElement.querySelectorAll('p, .vlabel, .gauge')].every((e) => e.getBoundingClientRect().bottom <= r.top + 1); })()"), f"the answer's line at {w}"
        g.click("#result1 [data-rfold=trades]"); t = g.inner_text("#result1 .trades")
        for want in ("Each trade kept", "erase the whole profit", "Losing streaks", "does not change the score"): assert want in t, f"{want}: {t}"
        assert g.evaluate("[...document.querySelectorAll('#result1 .rfold')].every((x) => x.offsetParent) && !document.querySelector('#result1 .pairs').offsetParent"), "long tables wait behind a button at every width"
        assert g.evaluate("(() => { const box = document.querySelector('.trades').getBoundingClientRect(), t = document.querySelector('.trades table'); return t.getBoundingClientRect().right <= box.right && t.scrollWidth <= t.clientWidth + 1; })()"), f"the trades table is cut off at {w}"
        g.click("#result1 [data-rfold=save]"); assert g.locator("#result1 .rep-part [data-act]:visible").count() == 4, "save, print and share"
        t = g.evaluate("document.querySelector('#result1').textContent"); assert "Return a year after tuning stopped" in t and "tuning stopped, above the benchmark" not in t, "a log without a benchmark has no excess return"
        g.emulate_media(media="print"); under = g.evaluate("[...document.querySelectorAll('#result1 .growth .g-under')].map((e) => Number(getComputedStyle(e).fillOpacity))"); g.emulate_media(media="screen")
        assert len(under) == 1 and under[0] < 0.3, f"the area under the growth line must not print solid over the benchmark: {under}"
        g.click("#result1 [data-rfold=checked]"); t = g.inner_text("#result1"); assert "Read as a trade log" in t and "report cv-" in t, t
        g.emulate_media(media="print"); assert g.evaluate("[...document.querySelectorAll('#result1 .rfold + *')].every((e) => e.offsetParent || !e.textContent.trim())"), "print has every part"; g.emulate_media(media="screen")
        ch = g.evaluate("document.querySelector('#result1 .challenge').textContent"); assert "Almost no replay passes" in ch and "best balance" not in ch.lower(), "no size is best when none passes"
        g.click("#result1 [data-rfold=more]"); assert g.is_visible("#result1 .pairs")
        g.fill("#tvCost", "1"); assert "Leaves " in g.inner_text(".tv-try output")
        g.fill("#tvCost", "999"); assert "Erases the profit" in g.inner_text(".tv-try output")
        assert g.evaluate(SIDE), f"the report scrolls sideways at {w}"
        # A step about a field opens the details it sits in.
        assert not g.is_visible("#mTrials"); g.click("#result1 .ask-tries [data-field=mTrials]")
        assert g.is_visible("#mTrials") and g.evaluate("document.activeElement.id") == "mTrials"
        assert g.evaluate(SIDE), f"the open form scrolls sideways at {w}"
        assert not errors and not posts, (errors, posts)
        g.screenshot(path=f"{OUT}/home_{w}.png", full_page=True); cx.close()

    cx = b.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce"); g = cx.new_page()
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    for name, ok in (("honest", ("Verified", "Promising")), ("overfit", ("Likely overfit", "Underperforms", "Unproven")), ("peek", ("Data problem",)), ("martingale", None)):
        g.evaluate("document.querySelector('#result1').innerHTML = ''"); g.click(f".ex[data-sample={name}]"); g.wait_for_selector("#result1 [data-verdict]")
        v = g.inner_text("#result1 [data-verdict]"); print(name, v)
        assert v not in ("Verified", "Promising") if ok is None else v in ok, f"{name}: {v}"
        said = g.evaluate("[...document.querySelectorAll('#result1 :is(.flag, .reasons li)')].map((e) => e.textContent.replace(/^(Problem|Check): /, ''))"); assert said and len(said) == len(set(said)), f"{name} says a thing twice: {said}"
    g.evaluate("document.querySelector('.ex[data-sample=honest]').click()"); g.locator("#result1 .next [data-act=register]").wait_for()
    g.click("#result1 .next [data-act=register]"); wait(g, "document.querySelector('#track').open && !!document.querySelector('#trackList').innerText.trim()")
    # Printing keeps the whole report and nothing else.
    g.evaluate("document.body.classList.add('print-report')"); g.emulate_media(media="print")
    # A shape with no fill of its own prints solid black: the area under the growth line did.
    black = g.evaluate("[...document.querySelectorAll('#result1 .growth path, #result1 .growth polygon')].filter((e) => { const c = getComputedStyle(e); return c.fill === 'rgb(0, 0, 0)' && c.fillOpacity > .5; }).map((e) => e.getAttribute('class'))")
    assert g.query_selector("#result1 .growth .g-under") and not black, f"printed solid black: {black}"
    assert g.is_visible("#result1 .pairs") and not g.is_visible("#batch") and not g.is_visible("#oneTitle"); g.emulate_media(media="screen")

    g.goto(BASE + "/privacy.html"); g.goto(BASE + "/#batch", wait_until="networkidle"); wait(g, "document.querySelector('#batchBox').open")
    g.click("#sampleBatch"); wait(g, "/pass your rules/.test(document.querySelector('#result2').innerText)", 60000); assert g.evaluate(SIDE)
    # The shortlist fits without sideways scrolling and shows why each one failed; every other column is one press away.
    heads = "[...document.querySelectorAll('#result2 thead th')].filter((t) => t.offsetParent).map((t) => t.dataset.sort).join()"
    fits = "(() => { const w = document.querySelector('#result2 .tablewrap'); return w.scrollWidth <= w.clientWidth + 1; })()"
    for w, cols in ((390, "id,score,pass"), (320, "id,score,pass"), (640, "id,verdict,score,pass"), (1280, "id,verdict,score,pass,total")):
        g.set_viewport_size({"width": w, "height": 900}); assert g.evaluate(heads) == cols and g.evaluate(fits) and g.evaluate(SIDE), (w, g.evaluate(heads))
    why = g.inner_text("#bWhy"); fails = g.locator("#result2 tbody .fail").count()
    assert fails and sum(int(x) for x in re.findall(r"\((\d+)\)", why)) == fails, f"the reasons should add up to every failure: {why}"
    g.fill("#bFilter", "luck check"); assert 0 < g.locator("#result2 tbody tr").count() < 30; g.fill("#bFilter", "")
    g.click("#result2 [data-bact=cols]"); assert "sharpe" in g.evaluate(heads) and "verdict" in g.evaluate(heads); assert g.evaluate(SIDE)
    g.click("#result2 [data-bact=cols]"); assert "sharpe" not in g.evaluate(heads)
    # A strategy's report opens below the table: it comes into view, says whose it is, and leads back to the same row.
    for w in (1280, 390):
        g.set_viewport_size({"width": w, "height": 844}); g.locator("#result2 tbody tr").nth(2).click(); name = g.inner_text("#result2 tr.sel td:first-child")
        top = g.evaluate("document.querySelector('#batchDetail h3').getBoundingClientRect().top"); assert 0 <= top < 200, f"the report should come into view at {w}: {top}"
        assert g.evaluate("document.activeElement.textContent") == name and g.evaluate(SIDE)
        g.click("[data-bact=list]"); assert g.evaluate("(() => { const a = document.activeElement, t = a.getBoundingClientRect().top; return a.matches('tr.sel') && t > 0 && t < innerHeight; })()"), "back to the row it came from"
    # Every report opens, the broken applicants' too.
    g.on("pageerror", lambda e: errors.append(str(e))); errors.clear()
    for i in range(30):
        g.evaluate(f"document.querySelectorAll('#result2 tbody tr')[{i}].click()"); assert g.evaluate("document.querySelector('#batchDetail h3').textContent === document.querySelector('#result2 tr.sel').dataset.id && !!document.querySelector('#batchDetail [data-verdict]')"), f"report {i} should open"
    assert not errors, errors
    g.locator("#result2 tbody tr").nth(2).click()
    # Nothing in that report is a dead end: what needs the full check opens it, with the same verdict and settings.
    row = g.inner_text("#result2 tr.sel td:nth-child(3)"); assert g.locator("#batchDetail [data-act], #batchDetail input").count() == 0
    g.click("[data-bact=full]"); wait(g, f"document.querySelector('#result1 .verdict')?.innerText.includes({json.dumps(name)})", 30000)
    assert "simulated" in g.inner_text("#result1 .verdict") and g.input_value("#mTrials") == "10", "a sample stays labelled, with the versions it was screened with"
    assert g.get_attribute("#result1 .gauge", "aria-label") == f"Skill score {row.strip()} out of 100" and g.locator("#result1 [data-act=register]").count(), "the full check agrees with the list"
    # The number of tries behind every verdict is said, leads to its setting, and follows it.
    tried = lambda: g.inner_text("#bTried"); assert tried() == "Each is judged as the best of 10 versions tried.", tried(); fit = lambda: g.locator("#result2 tbody [data-verdict], #result2 tbody tr", has_text="Likely overfit").count(); was = fit()
    g.click("#result2 [data-bact=tries]"); assert g.evaluate("document.activeElement.id === 'bTrials' && (() => { const t = document.activeElement.getBoundingClientRect(); return t.top > 0 && t.bottom < innerHeight; })()")
    g.keyboard.type("1"); g.keyboard.press("Tab"); wait(g, "/only version tried/.test(document.querySelector('#bTried').textContent)", 60000); assert fit() < was, (was, fit())
    g.fill("#thresholds [name=minScore]", "100"); g.press("#thresholds [name=minScore]", "Tab"); assert g.inner_text("#bWhy") != why, "the reasons follow the rules"
    for u in ("/privacy.html", "/terms.html", "/report.html"):
        g.goto(BASE + u, wait_until="networkidle"); assert g.locator("#top nav").count() == 0 and g.is_visible("#top .brand"), f"{u} has the plain frame"
    b.close()

# A file in percent that does not say so: one press puts it right, and the answer is the one the decimals give.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
    day, pairs = datetime.date(2019, 1, 1), []
    while len(pairs) < 700:
        if day.weekday() < 5: pairs.append((day, random.gauss(.05, .9)))
        day += datetime.timedelta(days=1)
    def run(scale):
        g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
        g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(f"{d},{x * scale:.6f}" for d, x in pairs)).encode()})
        wait(g, "!!document.querySelector('#result1 [data-verdict]')", 30000)
    seen = "[document.querySelector('#result1 [data-verdict]').textContent, document.querySelector('#result1 .gauge').getAttribute('aria-label')]"
    run(.01); right = g.evaluate(seen); assert g.locator(".rep-fix").count() == 0, "decimals are not questioned"
    run(1); assert g.inner_text("#result1 [data-verdict]") == "Data problem" and g.evaluate(SIDE)
    g.locator(".rep-fix").screenshot(path=os.path.join(OUT, "fix.png")); g.click("[data-act=percents]")
    wait(g, "document.querySelector('#result1 [data-verdict]')?.textContent !== 'Data problem' && !!document.querySelector('#result1 .verdict')", 30000)
    assert g.evaluate(seen) == right, f"percents should end where decimals do: {g.evaluate(seen)} {right}"
    assert "read as percents, as you asked" in g.inner_text("#result1") and g.locator(".rep-fix").count() == 0
    wait(g, "document.activeElement.matches('#result1 .verdict')"); assert not errors, errors
    # A price beside the returns is not the strategy: the answer is the one the returns give alone, and the page says so.
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,close,returns\n" + "\n".join(f"{d},{100 + k / 10},{x / 100:.6f}" for k, (d, x) in enumerate(pairs))).encode()})
    wait(g, "!!document.querySelector('#result1 [data-verdict]')", 30000)
    assert g.evaluate(seen) == right, f"the price must not be judged: {g.evaluate(seen)} {right}"
    assert "“returns” was judged. “close” was not used, and does not count as a version you tried." in g.inner_text("#result1 .rep-read") and g.evaluate(SIDE) and not errors, errors
    # A tutorial's layout: "returns" is what the market did, so the strategy beside it is judged, and the page says so.
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,returns,strategy\n" + "\n".join(f"{d},{(k % 7 - 3) / 400:.6f},{x / 100:.6f}" for k, (d, x) in enumerate(pairs))).encode()})
    wait(g, "!!document.querySelector('#result1 [data-verdict]')", 30000)
    assert "“strategy” was judged. “returns” was read as the market’s own returns, so it is the benchmark." in g.inner_text("#result1 .rep-read") and g.evaluate(SIDE) and not errors, errors
    # A cumulative return is a running total: each day is worked out from it, and the page says so.
    run, tot = 1.0, []
    for d, x in pairs: run *= 1 + x / 100; tot.append(f"{d},{run - 1:.8f}")
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,cumulative_return\n" + "\n".join(tot)).encode()})
    wait(g, "!!document.querySelector('#result1 [data-verdict]')", 30000)
    assert "“cumulative_return” is a running total, so each period’s return was worked out from it." in g.inner_text("#result1 .rep-read") and g.evaluate(SIDE) and not errors, errors
    b.close()

# "What it checks" can be tried: a tile picks a check, the slider changes the answer, and the keyboard does both.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for motion in ("reduce", "no-preference"):
        cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion=motion); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto(BASE + "/", wait_until="networkidle"); g.locator("#tcStage").scroll_into_view_if_needed(); wait(g, "!!document.querySelector('.tc[data-ready]')")
        wait(g, "document.querySelector('.tc-ask output').textContent === '40'") # where it starts, or where the first slide ends
        first = g.inner_text(".tc-big b"); g.focus("#tcRange"); g.keyboard.press("End")
        assert g.inner_text(".tc-ask output") == "1,000" and float(g.inner_text(".tc-big b")) > float(first), "more tries should look better"
        wait(g, "document.querySelector('.tc-live').textContent.includes('Luck check')")
        g.focus("#tc-luck"); g.keyboard.press("ArrowRight"); g.keyboard.press("ArrowRight")
        assert g.evaluate("document.activeElement.id") == "tc-costs" and "after costs" in g.inner_text(".tc-big") and g.get_attribute("#tcStage", "aria-labelledby") == "tc-costs"
        g.focus("#tcRange"); g.keyboard.press("End"); assert g.get_attribute("#tcStage", "data-tone") == "bad" and g.get_attribute("#tcRange", "aria-valuetext") == "0.30%"
        g.click("#tc-luck"); assert g.inner_text(".tc-ask output") == "1,000", "a check should keep where its slider was left"
        assert not errors, errors
        cx.close()
    b.close()

# How many versions were tried is asked under the verdict: one press checks again, in place, and says what changed.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    up = [(d, x + .11) for d, x in pairs]; send = lambda: g.set_input_files("#file1", {"name": "up.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(f"{d},{x / 100:.6f}" for d, x in up)).encode()})
    send(); wait(g, "!!document.querySelector('#result1 .ask-tries')", 30000)
    assert "only try so far" in g.inner_text(".ask-tries") and g.locator(".ask-tries [aria-pressed=true]").count() == 0, "nothing is chosen for them"
    assert "Count every version" not in g.inner_text("#result1 .next"), "asked once"
    luck = "document.querySelector('#result1 .gauge').getAttribute('aria-label')"
    top = "document.querySelector('[data-act=tries][data-n=\"50\"]').getBoundingClientRect().top"
    g.evaluate("document.querySelector('.ask-tries').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(100)
    was, at = g.evaluate(luck), g.evaluate(top); g.click("[data-act=tries][data-n='50']")
    wait(g, "document.querySelector('[data-act=tries][data-n=\"50\"]')?.getAttribute('aria-pressed') === 'true'", 30000); wait(g, "document.activeElement.dataset.n === '50'")
    assert "best of 50" in g.inner_text(".ask-tries") and "Versions tried: 1 → 50" in g.inner_text("#result1 .rep-delta") and g.input_value("#mTrials") == "50"
    assert abs(g.evaluate(top) - at) < 3, "the answers stay under the finger"
    assert g.evaluate(luck) != was and g.evaluate(SIDE), "more tries, less skill"
    g.locator(".ask-tries").screenshot(path=os.path.join(OUT, "ask.png")); g.screenshot(path=os.path.join(OUT, "ask-page.png"))
    g.click("[data-act=tries][data-n='1']"); wait(g, "/only try\\./.test(document.querySelector('.ask-tries')?.textContent)", 30000); assert g.evaluate(luck) == was
    g.click("[data-sample=overfit]"); wait(g, "document.querySelector('#result1 [data-verdict]')?.textContent === 'Likely overfit' && !document.querySelector('.ask-tries')", 30000)
    assert not errors, errors; b.close()

# A trade log with no balance in it: the size is asked, and the figures, the chart and the saved returns all follow it.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
    for w in (1440, 768):
        v = cx.new_page(); v.set_viewport_size({"width": w, "height": 900}); v.goto(BASE + "/", wait_until="networkidle"); wait(v, "window.__verifyReady === true")
        v.set_input_files("#file1", {"name": "log.csv", "mimeType": "text/csv", "buffer": LOG.encode()}); wait(v, "!!document.querySelector('#result1 .ask-size')", 30000)
        assert v.evaluate("new Set([...document.querySelectorAll('.asks > *')].map((e) => Math.round(e.getBoundingClientRect().top))).size === 1"), "side by side where there is room"
        v.screenshot(path=os.path.join(OUT, f"size-{w}.png")); v.close()
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    log = "close time,profit\n" + "\n".join(f"{d} 15:00,{x * 60:.2f}" for d, x in pairs)
    g.set_input_files("#file1", {"name": "log.csv", "mimeType": "text/csv", "buffer": log.encode()}); wait(g, "!!document.querySelector('#result1 .ask-size')", 30000)
    fell = lambda: re.search(r"the worst fall was (\d+\.\d)%", g.inner_text(".ask-size"))[1]; first = fell()
    assert "100,000 is assumed" in g.inner_text(".ask-size") and g.locator(".ask-size [aria-pressed=true]").count() == 0
    assert "account size" not in g.inner_text("#result1 .next"), "asked once"
    grew = "document.querySelector('#result1 .growth svg').getAttribute('aria-label')"; was = g.evaluate(grew)
    g.click("[data-act=size][data-n='10000']"); wait(g, "document.querySelector('[data-act=size][data-n=\"10000\"]')?.getAttribute('aria-pressed') === 'true'", 30000)
    assert float(fell()) > float(first) and f"-{fell()}%" in g.inner_text("#result1 .growth"), ("the balance decides the fall, and the chart agrees", first, fell())
    assert "starting balance of 10,000" in g.inner_text(".ask-size") and "100,000 (assumed) → 10,000" in g.inner_text("#result1 .rep-delta") and "Worst drawdown" in g.inner_text("#result1 .rep-delta") and g.input_value("#mAccount") == "10000"
    now = g.evaluate(grew); fall = float(now.split("worst drop ")[1].split("%")[0].lstrip("-"))
    assert now != was and any(f"{fall:.1f}%" == t.strip() for t in g.evaluate("[...document.querySelectorAll('#result1 td.n')].map((x) => x.textContent)")), ("the chart and the table agree", now)
    assert g.evaluate(SIDE); g.screenshot(path=os.path.join(OUT, "size.png"))
    # Too small to have survived: it says so, and the other sizes are still there to press.
    g.evaluate("document.querySelector('[data-act=size]').dataset.n = '5'"); g.click("[data-act=size][data-n='5']"); wait(g, "!document.querySelector('#result1 .gauge') && !!document.querySelector('#result1 .ask-size')", 30000)
    assert "too small" in g.inner_text(".ask-size"); g.screenshot(path=os.path.join(OUT, "size-small.png")); g.click("[data-act=size][data-n='50000']"); wait(g, "!!document.querySelector('#result1 .gauge')", 30000)
    g.click("[data-sample=honest]"); wait(g, "/Verified/.test(document.querySelector('#result1 [data-verdict]')?.textContent) && !document.querySelector('.ask-size')", 30000)
    assert not errors, errors; b.close()

# Trades added to a tracked trade log continue on its own balance; a record in percent asks for one first.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for kind in ("trades", "percent"):
        cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
        body = "close time,profit\n" + "\n".join(f"{d} 15:00,{x * 60:.2f}" for d, x in pairs) if kind == "trades" else "date,return\n" + "\n".join(f"{d},{x / 100:.6f}" for d, x in pairs)
        g.set_input_files("#file1", {"name": "t.csv", "mimeType": "text/csv", "buffer": body.encode()}); wait(g, "!!document.querySelector('#result1 [data-act=register]')", 30000)
        if kind == "trades": g.click("[data-act=size][data-n='10000']"); wait(g, "document.querySelector('[data-act=size][data-n=\"10000\"]')?.getAttribute('aria-pressed') === 'true'", 30000)
        g.click("#result1 .actions [data-act=register]"); wait(g, "!!document.querySelector('#trackList [data-append]')")
        held = "Object.values(JSON.parse(localStorage.getItem('compass-verify-tracks-v1')))[0]"; start = g.evaluate(held + ".balance ?? null")
        g.set_input_files("#trackList [data-append]", {"name": "typo.csv", "mimeType": "text/csv", "buffer": b"close time,profit\n2099-01-05 15:00,100"}); g.wait_for_timeout(300)
        g.wait_for_selector(".trackask.refused"); g.wait_for_timeout(3000); why = g.inner_text(".trackask.refused")
        assert why.startswith("Nothing was added.") and "dated after today" in why and g.evaluate("document.querySelector('#trackList [data-append]').value") == "", f"the reason stays on the card, and the same file can be chosen again: {why}"
        g.click(".trackask.refused [data-tclose]"); assert g.locator(".trackask").count() == 0
        # A week's return is not a day's: results at another pace are refused, with what to add instead.
        now = g.evaluate("Date.now()"); g.clock.set_fixed_time("2099-12-31T12:00:00Z")
        g.set_input_files("#trackList [data-append]", {"name": "weekly.csv", "mimeType": "text/csv", "buffer": b"date,return\n2099-01-09,0.01\n2099-01-16,0.02\n2099-01-23,0.01"})
        g.wait_for_selector(".trackask.refused"); why = g.inner_text(".trackask.refused"); assert "checked on daily returns, but these are 7 or more days apart" in why and g.evaluate(SIDE) and not g.is_visible("#vtoast"), why
        g.locator(".trackcard").screenshot(path=os.path.join(OUT, f"pace-{kind}.png")); g.click(".trackask.refused [data-tclose]"); g.clock.set_fixed_time(now / 1000)
        g.clock.set_fixed_time("2099-12-31T12:00:00Z")
        g.set_input_files("#trackList [data-append]", {"name": "new.csv", "mimeType": "text/csv", "buffer": b"close time,profit\n2099-01-05 15:00,100"})
        g.wait_for_timeout(400); assert g.locator(".trackask").count(), (kind, g.inner_text("#vtoast"), errors)
        if kind == "percent":
            assert start is None and "What was the balance" in g.inner_text(".trackask"); g.locator(".trackask").screenshot(path=os.path.join(OUT, "balance.png"))
            g.click(".trackask [type=submit]"); assert "above zero" in g.inner_text(".trackask"); g.fill(".trackask input", "5000"); g.keyboard.press("Enter"); start = 5000
            wait(g, "!!document.querySelector('.trackask [data-tadd]')")
        said = g.inner_text(".trackask"); assert "the balance goes from" in said and "count as 0%" in said and f"5 Jan 2099: +{100 / start * 100:.2f}%" in said and "0.00%" not in said, said
        g.locator(".trackask").screenshot(path=os.path.join(OUT, f"live-{kind}.png")); g.click("[data-tadd]")
        rec = g.evaluate(held); assert abs(rec["rows"][-1]["r"] - 100 / start) < 1e-9 and abs(rec["balance"] - start - 100) < .011, (rec["rows"][-1], rec["balance"], start)
        # A running total has to reach back to the last recorded day, or its first new profit would be a guess.
        send = lambda text: (g.set_input_files("#trackList [data-append]", {"name": "more.csv", "mimeType": "text/csv", "buffer": text.encode()}), g.wait_for_timeout(300))
        head = "date,Cumulative P&L ($)\n"; send(head + "2099-01-06,5150\n2099-01-07,5120\n2099-01-08,5180")
        said = g.inner_text(".trackask.refused"); assert "is a running total" in said and "5 Jan 2099" in said and g.locator("[data-tadd]").count() == 0, said
        send(head + "2099-01-05,5100\n2099-01-06,5150\n2099-01-07,5120\n2099-01-08,5180"); said = g.inner_text(".trackask"); assert f"6 Jan 2099: +{50 / (start + 100) * 100:.2f}%" in said and "3 periods" in said, said
        g.click("[data-tcancel]")
        # Balances that start on a new day say that the first has no return; from the last recorded day on nothing is missing, so they are added.
        more = "2099-01-06,10100\n2099-01-07,10050\n2099-01-08,10080"; send("date,balance\n" + more); said = g.inner_text(".trackask"); assert "6 Jan 2099 is only the starting point" in said and "2 periods" in said, said
        assert g.evaluate(SIDE); g.locator(".trackask").screenshot(path=os.path.join(OUT, "live-start.png")); g.click("[data-tcancel]")
        n = len(rec["rows"]); send("date,balance\n2099-01-05,10000\n" + more); got = [x["date"] for x in g.evaluate(held)["rows"][n:]]; assert got == ["2099-01-06", "2099-01-07", "2099-01-08"], got
        assert g.evaluate(SIDE) and not errors, errors; cx.close()
    b.close()

# A tracked strategy says in words how it is doing, and its chart carries the same figures, for every outcome.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for w in (1280, 320):
        cx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
        body = "date,return\n" + "\n".join(f"{d},{x / 100:.6f}" for d, x in pairs)
        for shift, n, title in ((-.02, 30, "Falling short"), (.02, 30, "Ahead of"), (0, 25, "Too close to call"), (None, 25, "Keeping up"), (0, 5, "Too early"), (-.05, 5, "Too early")):
            g.goto(BASE + "/", wait_until="networkidle"); g.evaluate("localStorage.clear()"); g.reload(wait_until="networkidle"); wait(g, "window.__verifyReady === true")
            g.set_input_files("#file1", {"name": "t.csv", "mimeType": "text/csv", "buffer": body.encode()}); wait(g, "!!document.querySelector('#result1 [data-act=register]')", 30000)
            g.click("#result1 .actions [data-act=register]"); wait(g, "!!document.querySelector('#trackList [data-append]')")
            t0 = g.evaluate("Date.now()"); g.clock.set_fixed_time(t0 / 1000 + 90 * 86400)
            if shift is None: # inside the range, and more than luck would give
                e = g.evaluate("Object.values(JSON.parse(localStorage.getItem('compass-verify-tracks-v1')))[0].expected"); shift = e["mean"] / 2 + 1.645 * e["sd"] / n ** .5
            rows = [datetime.datetime.fromtimestamp(t0 / 1000 + 86400 * (k + 1), datetime.timezone.utc).strftime("%Y-%m-%d") for k in range(n)]
            g.set_input_files("#trackList [data-append]", {"name": "l.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(f"{d},{shift + (.0001 if k % 2 else -.0001):.6f}" for k, d in enumerate(rows))).encode()})
            g.wait_for_timeout(500); assert g.locator('.tsaid').count(), (title, g.inner_text('#trackList'), g.inner_text('#vtoast'))
            if title == "Falling short": assert "Fewer than 1 in 100 strategies as good as the backtest" in g.inner_text('.tsaid') and "1 in 20" not in g.inner_text('.tsaid'), g.inner_text('.tsaid')
            said = g.inner_text(".tsaid"); assert title in said and f"After {n} days" in said, said
            assert ("no edge could be here too" in said) == (title == "Too close to call"), said
            if title == "Falling short": assert "Fewer than 1 in 100" in said and "1 sound strategy in 20" not in said, said
            assert "period" not in g.inner_text("#vtoast"), g.inner_text("#vtoast")
            assert ("already far below" in said) == (n == 5 and shift < 0), said
            tops = g.evaluate("[...document.querySelectorAll('.tb-ends span')].map((e) => [e.textContent, e.getBoundingClientRect().top, e.getBoundingClientRect().right])")
            assert all(t in said for t, _, _ in tops) and all(y[1] - x[1] >= 12 for x, y in zip(tops, tops[1:])), ("labels match the words and never overlap", tops, said)
            assert g.evaluate(SIDE) and not errors, errors
            g.clock.set_fixed_time(t0 / 1000); g.locator(".trackcard").screenshot(path=os.path.join(OUT, f"track-{w}-{n}-{shift}.png"))
        cx.close()
    b.close()

# A tracked record can be saved, lost with the browser's storage, and brought back; an altered copy is refused.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true"); g.click("[data-sample=honest]"); wait(g, "!!document.querySelector('#result1 [data-act=register]')", 30000)
    g.click("#result1 .actions [data-act=register]"); wait(g, "!!document.querySelector('#trackList [data-append]')")
    g.clock.set_fixed_time("2099-12-31T12:00:00Z"); g.set_input_files("#trackList [data-append]", {"name": "l.csv", "mimeType": "text/csv", "buffer": b"date,return\n2099-01-05,0.004\n2099-01-06,-0.002"})
    held = "localStorage.getItem('compass-verify-tracks-v1')"; wait(g, "/After 2 days/.test(document.querySelector('#trackList').innerText)"); kept = g.evaluate(held)
    with g.expect_download() as d: g.click("[data-texport]")
    assert d.value.suggested_filename == "compass-record-steady-edge-simulated.json", d.value.suggested_filename
    copy = open(d.value.path(), "rb").read(); put = lambda to, body: g.set_input_files(to, {"name": "r.json", "mimeType": "application/json", "buffer": body})
    for to in ("#trackList [data-trestore]", "#file1"):  # its own button, or simply where returns go
        g.evaluate("localStorage.clear()"); g.reload(wait_until="networkidle"); wait(g, "window.__verifyReady === true"); assert g.evaluate(held) is None
        g.evaluate("document.querySelector('#track').open = true"); g.locator("#track").screenshot(path=os.path.join(OUT, "track-empty.png"))
        put(to, copy.replace(b"-0.002", b"0.002")); wait(g, "/Nothing was restored.*changed or damaged/s.test(document.querySelector('.track-keep .refused')?.innerText)"); assert g.evaluate(held) is None
        put(to, copy); wait(g, "/is back, with 2 live results/.test(document.querySelector('#vtoast').textContent)")
        assert __import__("json").loads(g.evaluate(held)) == __import__("json").loads(kept) and g.evaluate("document.activeElement.matches('.trackcard')") and g.evaluate(SIDE)
    put("#file1", copy); wait(g, "/are the same/.test(document.querySelector('#vtoast').textContent)"); g.locator("#track").screenshot(path=os.path.join(OUT, "track-back.png"))
    assert not errors, errors; b.close()

# A good file that is only too short is not called a data problem: it says how far there is to go, and how to get there.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]); g = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true"); dt = __import__("datetime")
    days = [d for d in (dt.date(2026, 3, 2) + dt.timedelta(i) for i in range(99)) if d.weekday() < 5]
    line = lambda ds: "date,return\n" + "\n".join(f"{d},{0.004 if i % 3 else -0.005}" for i, d in enumerate(ds))
    def short(csv):
        g.set_input_files("#file1", {"name": "s.csv", "mimeType": "text/csv", "buffer": csv.encode()}); wait(g, "!!document.querySelector('#result1 .verdict')"); g.wait_for_timeout(400); return g.inner_text("#result1")
    t = short(line(days[:40])); assert "Not enough results yet" in t and "This file has 40" in t and "20 trading days to go (about 4 weeks)" in t and "Data problem" not in t and "What Compass reads" not in t, t
    assert g.evaluate(SIDE) and g.evaluate("(() => { const r = (s) => document.querySelector('#result1 .short ' + s).getBoundingClientRect(); return Math.abs(r('.vlabel').left - r('p').left) < 1 && Math.abs(r('.on').width / r('.short-bar').width - 2 / 3) < .02; })()")
    g.locator("#result1").screenshot(path=os.path.join(OUT, "short.png"))
    assert "is 1 trading day to go." in short(line(days[:59]))
    t = short(line([dt.date(2025, m, 28) for m in range(1, 10)])); assert "Export daily returns" in t and "27 months to go" in t, t
    t = short(line(days[:39] + [days[38]])); assert "Data problem" in t and "Not enough" not in t, t  # a real fault still says so
    t = short(line(days[:60])); assert "Not enough results yet" not in t and "Data problem" not in t, t; b.close()

# On paper: at most three sheets on white, tables side by side with nothing cut off, and a PDF named after the strategy.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]); g = b.new_page(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true"); g.click("[data-sample=honest]"); wait(g, "!!document.querySelector('#result1 [data-act=print]') && !!document.querySelector('#result1 .growth svg')", 30000)
    title = g.title(); g.evaluate("window.print = () => { window.__named = document.title; }")
    if not g.is_visible("[data-act=print]"): g.click("#result1 [data-rfold=save]")
    g.click("#result1 [data-act=print]"); assert g.evaluate("window.__named") == "Compass check - Steady edge (simulated)", g.evaluate("window.__named")
    g.set_viewport_size({"width": 718, "height": 1046}); g.emulate_media(media="print", reduced_motion="reduce")  # A4 inside 10 mm margins
    pr = g.evaluate("""() => { const q = (s) => [...document.querySelectorAll('#result1 ' + s)]; const [a, b] = q('.pairs > *').map((e) => e.getBoundingClientRect());
      return { cut: q('table, .yrs ol').filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right + 1).length, side: a.top === b.top && b.left > a.right,
        ring: q('.gauge')[0].getBoundingClientRect().right < q('.vlabel')[0].getBoundingClientRect().left, scheme: getComputedStyle(document.documentElement).colorScheme, head: getComputedStyle(document.querySelector('#result1'), '::before').content }; }""")
    assert pr["cut"] == 0 and pr["side"] and pr["ring"] and pr["scheme"] == "light" and "Printed" in pr["head"], pr
    sheets = g.pdf(format="A4", margin={k: "10mm" for k in ("top", "bottom", "left", "right")}).count(b"/Type /Page\n"); assert 1 <= sheets <= 3, sheets
    g.evaluate("window.dispatchEvent(new Event('afterprint'))"); assert g.title() == title and not g.evaluate("document.body.classList.contains('print-report')")
    g.evaluate("window.dispatchEvent(new Event('beforeprint'))"); assert g.evaluate("document.body.classList.contains('print-report')"), "the browser's own Print gives the report too"; b.close()

# Costs written as positive amounts come off the profit, and the report says so.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]); g = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true"); dt = __import__("datetime")
    log = "Entry Time,Exit Time,P&L,Fees\n" + "\n".join(f"{d}T10:00:00Z,{d}T15:00:00Z,{150 if i % 3 else -180},20" for i, d in enumerate(d for d in (dt.date(2024, 1, 2) + dt.timedelta(i) for i in range(500)) if d.weekday() < 5))
    g.set_input_files("#file1", {"name": "qc.csv", "mimeType": "text/csv", "buffer": log.encode()}); wait(g, "!!document.querySelector('#result1 .rep-read')", 30000)
    assert "“Fees” was taken off each trade's profit." in g.inner_text("#result1 .rep-read") and g.evaluate(SIDE), g.inner_text("#result1 .rep-read")
    g.locator("#result1 .rep-read").screenshot(path=os.path.join(OUT, "costs.png"))
    # A whole Interactive Brokers statement can be dropped as it is.
    head = "Statement,Header,Field Name,Field Value\nTrades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,Comm/Fee,Realized P/L,Code\n"
    days = [d for d in (dt.date(2024, 1, 2) + dt.timedelta(i) for i in range(500)) if d.weekday() < 5]
    log = head + "\n".join(f'Trades,Data,Order,Stocks,USD,SPY,"{d}, 10:00:00",10,-1,0,O\nTrades,Data,Order,Stocks,USD,SPY,"{d}, 15:00:00",-10,-1,{150 if i % 3 else -180},C' for i, d in enumerate(days))
    g.evaluate("document.querySelector('#result1').innerHTML = ''"); g.set_input_files("#file1", {"name": "statement.csv", "mimeType": "text/csv", "buffer": log.encode()}); wait(g, "!!document.querySelector('#result1 .rep-read')", 30000)
    assert f"{len(days)} closing orders" in g.inner_text("#result1 .rep-read") and g.evaluate(SIDE), g.inner_text("#result1 .rep-read")
    g.set_viewport_size({"width": 390, "height": 844}); g.click("[data-sample=peek]"); wait(g, "/Data problem/.test(document.querySelector('#result1').textContent)", 30000)
    # A score made of wrong figures says nothing about the strategy, so none is shown, open or folded; the verdict leads.
    assert "score" not in g.text_content("#result1").lower() and not g.locator("#result1 .gauge, #result1 .haircut, #result1 .parts").count(), g.text_content("#result1")[:600]
    assert g.evaluate("document.querySelector('#result1 .vlabel').getBoundingClientRect().bottom <= document.querySelector('#result1 .verdict p').getBoundingClientRect().top")
    assert not g.evaluate("[...document.querySelectorAll('.growth .g-ax')].filter((t) => t.getBoundingClientRect().left < t.ownerSVGElement.getBoundingClientRect().left - 1).length"), "very large percents fit beside the chart"
    # Your own file with many things to do shows three, with the rest one press away.
    csv = g.evaluate("(async () => { const m = await import('/ui/verify-samples.js'); return m.sampleCsv('overfit').csv; })()"); g.evaluate("document.querySelector('#result1').innerHTML = ''")
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": csv.encode()}); g.click("#result1 [data-rfold=steps]")
    assert g.locator("#result1 .next li:visible").count() > 4 and not g.locator("#result1 [data-act=own]").count(), "the later steps are one press away"; b.close()

# The result can be copied in a few plain lines; when the browser refuses, the same words are shown, selected.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for refuse in (False, True):
        cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
        g.add_init_script("navigator.clipboard.writeText = (t) => %s" % ("Promise.reject(new Error('no'))" if refuse else "{ window.__took = t; return Promise.resolve(); }"))
        g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true"); g.click("[data-sample=martingale]")
        wait(g, "!!document.querySelector('#result1 [data-act=copy]')", 30000); assert g.is_visible("#result1 [data-act=copy]"), "not folded away"
        # After an example that failed, the next thing is your own file: no tracking it, no questions about its form fields.
        assert g.inner_text("#result1 .actions .primary") == "Check your own file" and not g.locator("#result1 .actions [data-act=register], #result1 .next [data-act=field]").count()
        with g.expect_file_chooser(): g.click("#result1 [data-act=own]")
        g.click("#result1 [data-act=copy]"); wait(g, "!document.getElementById('vtoast').hidden")
        if refuse:
            took = g.input_value("#copyText"); assert g.evaluate("(() => { const t = document.getElementById('copyText'); return document.activeElement === t && t.selectionEnd === t.value.length && t.selectionStart === 0; })()")
            assert "blocked" in g.inner_text("#vtoast"); g.locator("#copyText").scroll_into_view_if_needed(); g.screenshot(path=os.path.join(OUT, "copy.png"))
            g.click("#result1 [data-act=copy]"); assert g.locator("#copyText").count() == 1
        else: took = g.evaluate("window.__took"); assert "copied" in g.inner_text("#vtoast") and g.locator("#copyText").count() == 0
        assert took.startswith("Martingale bot (simulated example): Underperforming") and took.endswith("Checked with Compass: " + BASE), took
        assert g.evaluate(SIDE) and not errors, errors; cx.close()
    b.close()

# While the script is still loading, a press or a dropped file is kept and done as soon as it can be; it used to be lost.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for act in ("press", "drop", "miss"):  # miss: the page is ready, and the file lands outside the box
        cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); g = cx.new_page(); errors, held = [], []; g.on("pageerror", lambda e: errors.append(str(e)))
        if act != "miss": g.route("**/ui/verify-page.js", lambda r: held.append(r))
        g.goto(BASE + "/", wait_until="commit"); g.wait_for_selector("[data-sample=overfit]")
        if act == "miss": wait(g, "window.__verifyReady === true")
        else: assert g.evaluate("!window.__verifyReady")
        if act == "press": g.click("[data-sample=overfit]")
        else:
            rows = "date,return\n" + "\n".join(f"{d},{x / 100:.6f}" for d, x in pairs)
            stopped = g.evaluate("""(t) => { const d = new DataTransfer(); d.items.add(new File([t], 'early.csv', { type: 'text/csv' }));
              const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d }); document.querySelector('h1').dispatchEvent(e); return e.defaultPrevented; }""", rows)
            assert stopped, "the browser must not open the file in place of the page"
        assert act == "miss" or held and not g.evaluate("!!document.querySelector('#result1 [data-verdict]')")
        for r in held: r.continue_()
        wait(g, "!!document.querySelector('#result1 [data-verdict]')", 30000)
        if act == "press": assert g.inner_text("#result1 [data-verdict]") == "Likely overfit"
        else: assert g.evaluate("[document.querySelector('#result1 [data-verdict]').textContent, document.querySelector('#result1 .gauge').getAttribute('aria-label')]") == right, "a file dropped early gives the usual report"
        assert not errors, errors; cx.close()
    b.close()

# The sea on the front page moves, stops when asked, and never moves for someone who has motion turned off.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    look = "document.querySelector('.fan canvas').toDataURL()"
    for motion in ("no-preference", "reduce"):
        cx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion=motion); g = cx.new_page(); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto(BASE + "/", wait_until="networkidle"); g.wait_for_timeout(3200); hold = g.locator(".fan button").nth(1)
        mask = g.evaluate("getComputedStyle(document.querySelector('.fan canvas')).maskImage"); assert mask.count("linear-gradient") == 2, ("the light under the picture fades before the words below it", mask)
        one = g.evaluate(look); g.wait_for_timeout(500); moved = g.evaluate(look) != one
        assert moved == (motion != "reduce"), (motion, moved); assert hold.is_visible() == (motion != "reduce"), motion
        if motion != "reduce":
            hold.click(); g.wait_for_timeout(1500); one = g.evaluate(look); g.wait_for_timeout(500)
            assert hold.inner_text() == "Play" and g.evaluate(look) == one, "Pause stops the sea"
            g.mouse.click(900, 380); g.wait_for_timeout(300); assert g.evaluate(look) == one, "a paused sea does not ripple either"
            hold.click(); g.wait_for_timeout(500); assert hold.inner_text() == "Pause" and g.evaluate(look) != one, "Play starts it again"
            spot = g.evaluate("(() => { const r = document.querySelector('.fan canvas').getBoundingClientRect(), [x, y] = document.querySelector('.fan canvas').dataset.tip.split(',').map(Number); return [r.left + x, r.top + y]; })()")
            was = int(g.get_attribute(".fan canvas", "data-ripples") or 0); g.mouse.click(*spot); assert int(g.get_attribute(".fan canvas", "data-ripples") or 0) > was, "the water ripples where it is touched"
        assert not errors, errors; cx.close()
    # A phone held sideways: the tool is in the first screen, before the picture.
    for w, h in ((844, 390), (740, 360)):
        g = b.new_page(viewport={"width": w, "height": h}); g.goto(BASE + "/", wait_until="networkidle")
        assert g.evaluate("(() => { const r = document.querySelector('#pick1').getBoundingClientRect(); return r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; })()"), f"the tool at {w}x{h}"; g.close()
    # Without a date, the unseen part is Compass's own guess, and the report says so in both drawings. A file that cannot be read says why under the heading.
    g = b.new_page(viewport={"width": 1200, "height": 900}); g.goto(BASE + "/", wait_until="networkidle")
    rows = "".join(f"{(datetime.date(2021, 1, 4) + datetime.timedelta(days=i + 2 * (i // 5))).isoformat()},{((i * 37) % 21 - 9) / 1000}\n" for i in range(600))
    g.set_input_files("#file1", files=[{"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + rows).encode()}]); g.wait_for_selector("#result1 .course span", state="attached")
    assert g.text_content("#result1 .course span") == "Assumed end of tuning" and "treated as unseen because no date was given" in g.text_content("#result1 .growth figcaption")
    assert g.evaluate("[...document.querySelectorAll('#result1 .ask-tries .chip')].every((c) => c.offsetHeight >= 44)"), "the answers to the question are easy to press"
    # A file that cannot be read says which cell, what it says and what to write instead.
    days60 = [f"2021-{1 + i // 28:02d}-{1 + i % 28:02d},{(i % 3 - .9) / 100:.4f}" for i in range(120)]
    for odd, said in (("2021-02-30,0.01", "“2021-02-30” where its date should be"), ("2021-01-06,oops", "“return” says “oops”, which is not a number")):
        bent = days60[:]; bent[5] = odd; g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(bent)).encode()})
        wait(g, f"document.querySelector('#result1').textContent.includes({said!r})", 15000); assert "Invalid Date" not in g.inner_text("#result1")
    # Percents beside plain decimals cannot be read safely: both cells are named, and what to write instead.
    mixed = [f"{x.split(',')[0]},{float(x.split(',')[1]) * 100:.2f}%" if i % 3 else x for i, x in enumerate(days60)]
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(mixed)).encode()})
    wait(g, "/Some cells of “return” have a percent sign/.test(document.querySelector('#result1').textContent)", 15000); assert "1.5% in every row" in g.inner_text("#result1")
    # A file that holds only the market says so, and what to do when it is the reader's own.
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,benchmark\n" + "\n".join(days60)).encode()})
    wait(g, "/only results here are in “benchmark”/.test(document.querySelector('#result1').textContent)", 15000); assert "name the column “return”" in g.inner_text("#result1")
    # Dates that have not come yet are the first thing said.
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(x.replace("2021-", "2091-") for x in days60)).encode()})
    wait(g, "document.querySelector('#result1 .flag')", 15000); assert "All 120 returns are dated after today" in g.inner_text("#result1 .flag") and "Correct the dates" in g.inner_text("#result1 .next li"), g.inner_text("#result1")
    # A file with weeks missing: what broke it first, then where the hole is, then only the step that mends it.
    holed = [f"2021-{1 + i // 28:02d}-{1 + i % 28:02d},{(i * 7 % 11 - 4.9) / 1000:.4f}" for i in range(336) if not 100 < i < 220]
    g.set_input_files("#file1", {"name": "mine.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(holed)).encode()})
    wait(g, "document.querySelector('#result1 .flag')", 15000); boxes = g.eval_on_selector_all("#result1 .flag", "(b) => b.map((x) => x.textContent)")
    assert boxes[0].startswith("Problem") and any("17 Apr 2021 and 25 Aug 2021" in x for x in boxes), boxes
    todo = g.inner_text("#result1 .next"); assert "Export every period" in todo and "tuning" not in todo and "version" not in todo, todo
    # On a phone each question keeps its answers on one line, and no date breaks in the middle. What to look into stands with the reasons.
    g.set_viewport_size({"width": 390, "height": 844}); g.set_input_files("#file1", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "examples", "trade-log-mt5-simulated.csv"))
    wait(g, "document.querySelectorAll('#result1 .ask-tries').length === 2 && !!document.querySelector('#result1 .why .flag')", 30000)
    lines = g.evaluate("[...document.querySelectorAll('#result1 .ask-tries')].map((a) => new Set([...a.lastElementChild.children].map((c) => Math.round((c.getBoundingClientRect().top + c.getBoundingClientRect().bottom) / 2))).size)"); assert lines == [1, 1], lines
    assert g.evaluate("[...document.querySelectorAll('#result1 .verdict .day')].map((d) => d.getClientRects().length).join()") == "1,1"
    assert g.evaluate("(() => { const w = document.querySelector('#result1 .why > div'); return w.querySelector('h3').textContent === 'Why' && w.querySelectorAll('.flag').length === document.querySelectorAll('#result1 .flag').length; })()")
    g.click(".ex[data-sample=overfit]"); g.wait_for_timeout(1500); assert g.text_content("#result1 .course span") == "Tuning stopped", "a date that was given is stated plainly"
    # Numbers copied without their dates are read; what each covers is asked, and the dates are called stand-ins throughout.
    q = g.context.browser.new_page(viewport={"width": 390, "height": 844}); q.goto(g.url.split("#")[0], wait_until="networkidle"); q.click("#paste1")
    assert not q.is_visible("#pasteEvery")
    q.fill("#pasteText", "\n".join(f"{((i * 37) % 41 - 19) / 10:.1f}%" for i in range(72))); q.wait_for_selector("#pasteEvery", state="visible"); q.select_option("#pasteEvery", "month"); q.wait_for_timeout(300)
    said = q.inner_text("#pasteRead"); assert "72 monthly returns" in said and "No dates were given" in said and "2001 to" not in said, said
    assert q.evaluate(SIDE); q.click("#pasteGo"); q.wait_for_selector("#result1 .verdict"); t = q.inner_text("#result1")
    assert "(stand-in dates)" in t and "each number counts as one month" in t, t[:400]
    q.fill("#pasteText", "2024-01-02 0.4%\n2024-01-03 -0.2%\n2024-01-04 0.1%"); q.wait_for_timeout(500); assert not q.is_visible("#pasteEvery"), "dates that are given are used"
    assert q.inner_text("#pasteRead") == "Found 3 daily returns, read as percents. 2 Jan 2024 to 4 Jan 2024.", q.inner_text("#pasteRead")
    # A clock's seconds are dates. Six bad days after tuning are a warning, not a verdict, and their label stays on the chart.
    bal = [10000 * 1.0012 ** i * (1 + 0.012 * ((i * i * 7 + i * 3) % 23 - 11) / 11) for i in range(760)]; bal[-6:] = [bal[-7] * x for x in (0.99, 0.994, 0.981, 0.986, 0.97, 0.965)]
    q.fill("#pasteText", "\n".join(f"{1609718400 + 86400 * (i // 5 * 7 + i % 5)},{x:.2f}" for i, x in enumerate(bal))); q.wait_for_function("() => /Found 759 daily returns, an account balance/.test(document.querySelector('#pasteRead').textContent)")
    q.click("#pasteGo"); q.wait_for_function("() => /4 Jan 2021|5 Jan 2021/.test(document.querySelector('#result1 .verdict')?.textContent)"); q.evaluate("document.querySelector('#moreRules').open = true"); q.fill("#mHoldout", "2023-11-24"); q.press("#mHoldout", "Tab")
    q.wait_for_function("() => /too short to tell/.test(document.querySelector('#result1 .reasons')?.textContent)"); assert q.inner_text("#result1 .vlabel") == "Unproven", q.inner_text("#result1 .vlabel")
    assert q.evaluate("(() => { const t = document.querySelector('#result1 .g-lbl').getBoundingClientRect(); return t.width > 20 && t.right <= innerWidth && t.right <= document.querySelector('#result1 .growth').getBoundingClientRect().right + 1; })()"), "the chart's Unseen label is cut off"
    q.fill("#mHoldout", ""); q.press("#mHoldout", "Tab")
    # A record that lost money, too short to judge: the loss comes first, and it is not sent on to be tracked.
    q.fill("#pasteText", "\n".join(f"{(datetime.date(2022, 1, 3) + datetime.timedelta(i // 5 * 7 + i % 5)).isoformat()}\t{((i * i * 7 + i * 3) % 23 - 11) / 10 - 0.06:.3f}%" for i in range(300)))
    q.wait_for_function("() => /300 daily returns/.test(document.querySelector('#pasteRead').textContent)"); q.click("#pasteGo"); q.wait_for_function("() => /It lost money overall/.test(document.querySelector('#result1 .verdict')?.textContent)")
    t = q.evaluate("document.querySelector('#result1').textContent"); assert "could be skill" not in t and re.match(r"It lost \d+\.\d% over the whole record", q.inner_text("#result1 .reasons li")), t[:600]
    years = q.evaluate("document.querySelector('#result1 .yrs')?.textContent || ''"); assert "Track it forward" not in t and "behind" not in years and "Ahead" not in years, years
    assert q.locator("#result1 [data-act=register]").count() == 1 and q.locator("#result1 [data-act=register].primary").count() == 0, "tracking is not the first thing offered to a losing strategy"
    # The form under the tool: names of 14px or more, fields in line with each other, and no choice cut short.
    for w in (320, 390, 1280):
        q.set_viewport_size({"width": w, "height": 844}); q.evaluate("document.querySelectorAll('#moreRules, #moreRules details').forEach((d) => { d.open = true; })"); q.fill("#mTrials", "-5"); q.press("#mTrials", "Tab"); q.wait_for_selector("#bad-trials")
        small = q.evaluate("[...document.querySelectorAll('.meta label, .paste > label')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent)"); assert not small, (w, small)
        tops = q.evaluate("['[name=name]', '#mTrials'].map((s) => document.querySelector(s).getBoundingClientRect().top)"); assert abs(tops[0] - tops[1]) < 8, f"a message under one field should not push its neighbour down at {w}: {tops}"
        room = q.evaluate("""(() => { const s = document.querySelector('[name=cDrawdown]'), c = getComputedStyle(s), x = document.createElement('canvas').getContext('2d'); x.font = c.font;
          return s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - Math.max(...[...s.options].map((o) => x.measureText(o.text).width)); })()"""); assert room > 16, f"the loss limit is cut short at {w}: {room}"
        assert q.evaluate(SIDE)
    q.set_viewport_size({"width": 390, "height": 844}); q.fill("#mTrials", "1"); q.press("#mTrials", "Tab"); q.evaluate("document.querySelector('#moreRules').open = false")
    q.evaluate("document.querySelectorAll('#main details').forEach((d) => { d.open = true; })")
    hang = q.evaluate("[...document.querySelectorAll('#main details > ul')].filter((u) => u.getBoundingClientRect().left + parseFloat(getComputedStyle(u).paddingLeft) - u.parentElement.getBoundingClientRect().left < 16).length"); assert hang == 0, "a list's dots stay inside its column"
    q.evaluate("document.querySelectorAll('#main details').forEach((d) => { d.open = false; })")
    # Several files given to the main box are all ranked, in view, and never cut down to the first without a word.
    many = [(f"many{k}.csv", "date,return\n" + "\n".join(f"{2010 + i // 336}-{i // 28 % 12 + 1:02d}-{i % 28 + 1:02d},{((i * k) % 41 - 19) / 1000}" for i in range(700))) for k in (7, 11, 13)]
    SEEN = "() => { const o = document.querySelector('#result2'); return o.querySelectorAll('tbody tr').length === 3 && o.offsetParent && o.getBoundingClientRect().top >= -2 && o.getBoundingClientRect().top < innerHeight / 2; }"
    for how in ("box", "page", "picker"):
        r = g.context.browser.new_page(viewport={"width": 390, "height": 844}); r.goto(g.url.split("#")[0], wait_until="networkidle")
        if how == "picker": r.set_input_files("#file1", [{"name": n, "mimeType": "text/csv", "buffer": t.encode()} for n, t in many])
        else: r.evaluate("""([fs, at]) => { const d = new DataTransfer(); fs.forEach(([n, t]) => d.items.add(new File([t], n, { type: 'text/csv' })));
          document.querySelector(at).dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); }""", [many, "#drop1" if how == "box" else "h1"])
        r.wait_for_function(SEEN, timeout=20000); assert not r.inner_text("#result1").strip() and all(n[:-4] in r.inner_text("#result2") for n, _ in many), how
        assert r.evaluate(SIDE)
        if how == "picker": # a ranked strategy's report looks like the main one, and tracking names the part of the backtest it is measured against
            LOOK = "(s) => ['.vlabel', '.verdict p', '.why h3', '.why li', '.next h3', '.rfold'].flatMap((x) => { const e = document.querySelector(s + ' ' + x); if (!e) return []; const c = getComputedStyle(e); return [[x, c.fontSize, c.fontFamily, c.textTransform].join()]; })"
            r.click("#result2 tbody tr >> nth=0"); r.wait_for_selector("#batchDetail .verdict"); ranked = r.evaluate(LOOK, "#batchDetail"); assert r.evaluate(SIDE)
            r.click("#batchDetail [data-bact=full]"); r.wait_for_selector("#result1 .verdict"); full = r.evaluate(LOOK, "#result1"); both = {x.split(",")[0] for x in ranked} & {x.split(",")[0] for x in full}; assert len(both) >= 3 and [x for x in ranked if x.split(",")[0] in both] == [x for x in full if x.split(",")[0] in both], (ranked, full)
            r.click("#result1 [data-act=register] >> nth=-1"); r.wait_for_selector("#trackList .trackcard"); assert "the unseen part of its backtest, which had a Sharpe" in r.inner_text("#trackList"), r.inner_text("#trackList")
        r.close()
    # The same column as a file, with row numbers as pandas saves them: read at once, and the period is asked in the report.
    q.set_input_files("#file1", [{"name": "mine.csv", "mimeType": "text/csv", "buffer": (",returns\n" + "\n".join(f"{i},{((i * 37) % 41 - 19) / 1000}" for i in range(72))).encode()}])
    q.wait_for_function("() => /mine/.test(document.querySelector('#result1 .verdict')?.textContent)"); t = q.inner_text("#result1"); assert "mine (stand-in dates)" in t and "counted as one trading day" in t and "you stopped tuning" not in t.lower().split("what to do next")[1][:900], t[:400]
    q.click("#result1 [data-act=every][data-n=month]"); q.wait_for_selector("#result1 [data-act=every][data-n=month][aria-pressed=true]"); t = q.inner_text("#result1")
    assert "31 Jan 2001" in t and "Each number covers one: trading day → month" in t and q.evaluate("document.activeElement.dataset.n") == "month" and q.evaluate(SIDE), t[:600]
    q.click("#result1 [data-act=tries][data-n='10']"); q.wait_for_selector("#result1 [data-act=tries][data-n='10'][aria-pressed=true]"); assert q.is_visible("#result1 [data-act=every][data-n=month][aria-pressed=true]"), "the period is kept"
    # Many files at once: one without dates is ranked too, and called so.
    q.evaluate("document.querySelector('#file2').closest('details').open = true"); q.set_input_files("#file2", [{"name": f"{n}.csv", "mimeType": "text/csv", "buffer": ("ret\n" + "\n".join(str(((i * k) % 41 - 19) / 1000) for i in range(300))).encode()} for n, k in (("a", 37), ("b", 29))])
    q.wait_for_function("() => /a \\(stand-in dates\\)/.test(document.querySelector('#result2').textContent)")
    # An answer that can't be right is explained under its field, and never costs the report.
    q.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
    q.fill("#mHoldout", "2010-01-01"); q.wait_for_selector("#bad-holdoutStart"); assert "came without dates" in q.inner_text("#bad-holdoutStart")
    q.fill("#mHoldout", ""); rnd = random.Random(5); day0 = datetime.date(2015, 1, 1); days = [d for d in (day0 + datetime.timedelta(i) for i in range(1500)) if d.weekday() < 5]
    q.set_input_files("#file1", [{"name": "dated.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(f"{d},{rnd.gauss(0.0005, 0.01):.5f}" for d in days)).encode()}])
    q.wait_for_function("() => /dated/.test(document.querySelector('#result1 .verdict')?.textContent)"); was = q.inner_text("#result1 .vlabel")
    q.fill("#mHoldout", "2090-01-01"); q.wait_for_selector("#bad-holdoutStart")
    assert "These results end on" in q.inner_text("#bad-holdoutStart") and "1 Jan 2090" in q.inner_text("#bad-holdoutStart")
    q.wait_for_function("() => /that date was not used/.test(document.querySelector('#result1 .rep-read')?.textContent)"); assert q.inner_text("#result1 .vlabel") == was != "Data problem"
    q.fill("#mTrials", "-5"); q.press("#mTrials", "Tab"); assert q.inner_text("#bad-trials") == "Enter 1 or more." and q.is_visible("#bad-holdoutStart") and q.inner_text("#result1 .vlabel") == was
    assert q.get_attribute("#mTrials", "aria-describedby") == "bad-trials" and q.evaluate(SIDE)
    q.fill("#mTrials", "1"); q.fill("#mHoldout", ""); q.press("#mHoldout", "Tab"); q.wait_for_function("() => !document.querySelector('.fld-bad') && !/that date was not used/.test(document.querySelector('#result1').textContent)")
    q.fill("#thresholds [name=minScore]", "500"); q.press("#thresholds [name=minScore]", "Tab"); assert "or less" in q.inner_text("#bad-minScore")
    q.fill("#thresholds [name=minScore]", "60"); q.press("#thresholds [name=minScore]", "Tab"); assert not q.query_selector(".fld-bad")
    # A report writes dates the way people do, in its text, its drawings' descriptions and its folded parts.
    q.fill("#mHoldout", "2017-06-01"); q.press("#mHoldout", "Tab"); q.wait_for_function("() => /Stopped tuning on: not given → 1 Jun 2017/.test(document.querySelector('.rep-delta')?.textContent)")
    raw = q.evaluate("(document.querySelector('#result1').textContent + [...document.querySelectorAll('#result1 [aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')).match(/.{0,40}\\d{4}-\\d\\d-\\d\\d.{0,20}/g)")
    assert not raw and "1 Jan 2015 to " in q.inner_text("#result1 .verdict"), raw
    q.fill("#mHoldout", ""); q.press("#mHoldout", "Tab"); q.wait_for_function("() => /1 Jun 2017 → not given/.test(document.querySelector('.rep-delta')?.textContent)")
    # Python writes NaN for the first day's return; a trade list without its dates is told what is missing.
    q.set_input_files("#file1", [{"name": "nan.csv", "mimeType": "text/csv", "buffer": ("Month,Return\n2014-12,NaN\n" + "\n".join(f"{2015 + i // 12}-{i % 12 + 1:02d},{((i * 37) % 41 - 19) / 1000}" for i in range(80))).encode()}])
    q.wait_for_function("() => /nan · 31 Jan 2015/.test(document.querySelector('#result1 .verdict')?.textContent)")
    q.set_input_files("#file1", [{"name": "trades.csv", "mimeType": "text/csv", "buffer": ("Trade,Profit,Size\n" + "\n".join(f"{i * 3},{i * 37 % 41 - 19},2" for i in range(80))).encode()}])
    q.wait_for_function("() => /The first column should hold dates, but it starts with “0”/.test(document.querySelector('#result1')?.textContent)"); assert "Put the date of each result first" in q.inner_text("#result1") and "YYYY" not in q.inner_text("#result1") and q.evaluate(SIDE)
    # A table that Python saved as JSON, and one it printed: whole, it is read; shortened, it is refused with the reason.
    days = [f"{2015 + i // 12}-{i % 12 + 1:02d}-28" for i in range(80)]; val = lambda i: ((i * 37) % 41 - 19) / 1000
    q.set_input_files("#file1", [{"name": "frame.json", "mimeType": "application/json", "buffer": json.dumps({"strategy": {d: val(i) for i, d in enumerate(days)}, "SPY": {d: val(i) / 2 for i, d in enumerate(days)}}).encode()}])
    q.wait_for_function("() => /frame · 28 Jan 2015/.test(document.querySelector('#result1 .verdict')?.textContent)"); assert "exactly with the benchmark, 2 times as much" in q.text_content("#result1")
    q.set_input_files("#file1", [{"name": "print.txt", "mimeType": "text/plain", "buffer": ("Date\n" + "\n".join(f"{d}   {val(i):.6f}" for i, d in enumerate(days)) + "\nName: returns, Length: 900, dtype: float64").encode()}])
    q.wait_for_function("() => /Some rows or columns are missing/.test(document.querySelector('#result1')?.textContent)"); assert "to_csv('returns.csv')" in q.inner_text("#result1") and q.evaluate(SIDE)
    # Hourly results are put together by day, and the report says so.
    q.set_input_files("#file1", [{"name": "hourly.csv", "mimeType": "text/csv", "buffer": ("time,return\n" + "\n".join(f"{datetime.date(2021, 1, 1) + datetime.timedelta(i)} {h}:00,{((i * 37 + h) % 41 - 19) / 3000}" for i in range(80) for h in (10, 12, 14))).encode()}])
    q.wait_for_function("() => /hourly · 1 Jan 2021 to 21 Mar 2021/.test(document.querySelector('#result1 .verdict')?.textContent)"); assert "its 240 rows were combined into daily returns" in q.text_content("#result1") and q.evaluate(SIDE)
    # Two columns without dates: named, they are compared; unnamed, Compass asks which is which and never mixes them.
    two = [f"{((i * 37) % 41 - 19) / 1000}\t{((i * 53) % 37 - 17) / 1000}" for i in range(90)]
    if not q.is_visible("#pasteText"): q.click("#paste1")
    q.fill("#pasteText", "\n".join(two)); q.wait_for_function("() => /no dates and no names/.test(document.querySelector('#pasteRead').textContent)"); assert q.is_disabled("#pasteGo")
    q.fill("#pasteText", "My algo\tSPY\n" + "\n".join(two)); q.wait_for_function("() => /90 (daily|monthly) returns/.test(document.querySelector('#pasteRead').textContent)"); assert "“My algo” was read as the strategy, compared with “SPY”." in q.inner_text("#pasteRead")
    q.click("#pasteGo"); q.wait_for_function("() => /compared with “SPY”/.test(document.querySelector('#result1').textContent)"); assert q.evaluate(SIDE)
    # A date that gives only the month, as most monthly records do.
    q.set_input_files("#file1", [{"name": "months.csv", "mimeType": "text/csv", "buffer": ("Month,Return\n" + "\n".join(f"{2015 + i // 12}-{i % 12 + 1:02d},{((i * 37) % 41 - 19) / 1000}" for i in range(130))).encode()}])
    q.wait_for_function("() => /31 Jan 2015 to 31 Oct 2025/.test(document.querySelector('#result1 .verdict')?.textContent)"); t = q.text_content("#result1"); assert "The dates give only the month" in t and "Without its best months" in t and "best days" not in t and "daily returns" not in t.split("What Compass reads")[0], "a monthly record is spoken of in months"
    # Monthly returns as fact sheets print them: a row for each year. Among several files too, where a month is not a strategy.
    mon = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
    sheet = {"name": "fund.csv", "mimeType": "text/csv", "buffer": ("Year," + ",".join(mon) + ",YTD\n" + "\n".join(f"{y}," + ",".join("" if y == 2023 and m > 7 else f"{(y * 7 + m * 13) % 90 / 10 - 3.15:.2f}" for m in range(12)) + ",5" for y in range(2023, 2011, -1))).encode()}
    q.set_input_files("#file1", [sheet]); q.wait_for_function("() => /31 Jan 2012 to 31 Aug 2023/.test(document.querySelector('#result1 .verdict')?.textContent)")
    assert "Read as a table of months: 140 monthly returns, Jan 2012 to Aug 2023." in q.inner_text("#result1")
    q.set_input_files("#file2", [sheet, {**sheet, "name": "fund2.csv", "buffer": sheet["buffer"].replace(b".85,", b".25,")}]); q.wait_for_function("() => /of 2 strategies|2 strategies|None of (these|2)/.test(document.querySelector('#bSum')?.textContent)")
    # Nothing could be read: say why for each file, and claim no ranking.
    q.set_input_files("#file2", [{"name": "empty.csv", "mimeType": "text/csv", "buffer": b"\n"}, {"name": "words.csv", "mimeType": "text/csv", "buffer": b"hello there\nnot data"}])
    q.wait_for_function("() => /None of these files could be checked/.test(document.querySelector('#bSum')?.textContent)")
    assert "Ranked" not in q.inner_text("#result2 .b-hint") and "to see why" in q.inner_text("#result2 .b-hint") and "This file is empty" in q.inner_text("#result2 tr[data-id=empty]"), q.inner_text("#result2")
    # Many at once: a file that can't be checked is not a strategy that failed, and a phone still shows each verdict.
    q.set_input_files("#file2", [{"name": "good.csv", "mimeType": "text/csv", "buffer": ("date,return\n" + "\n".join(f"{2000 + i // 336}-{i // 28 % 12 + 1:02d}-{i % 28 + 1:02d},{(0.012, -0.008, 0.004)[i % 3]}" for i in range(1500))).encode()}, {"name": "bad.csv", "mimeType": "text/csv", "buffer": b"hello there\nnot data"}])
    q.wait_for_function("() => /1 strategy pass(es)? your rules. 1 file could not be checked/.test(document.querySelector('#bSum')?.textContent)")
    t = q.inner_text("#result2 tr[data-id=bad]"); assert "Not checked" in t and "This does not read as returns yet" in t and "Open to see why" not in t and "—" in t and "0" not in t, t
    assert q.evaluate("(() => { const r = document.querySelector('#result2 tr[data-id=good]'), v = r.querySelector('.c-v').textContent; return !r.querySelector('.c-v').offsetParent && r.lastElementChild.parentElement.innerText.includes(v); })()"), q.inner_text("#result2 tr[data-id=good]")
    with q.expect_download() as d: q.click("#result2 [data-bact=csv]")
    row = next(x for x in open(d.value.path(), encoding="utf-8-sig").read().splitlines() if x.startswith('"bad"')); assert ",Not checked,," in row and "a date and a return on each line" in row, row
    # Printed, a ranking is the table alone, whole, with its rules and every reason; the page around it stays off the paper.
    q.evaluate("window.dispatchEvent(new Event('beforeprint'))"); q.emulate_media(media="print"); assert q.title().startswith("Compass ranking"), q.title()
    pr = q.evaluate("""() => ({ h1: !!document.querySelector('h1').offsetParent, form: !!document.querySelector('#thresholds').offsetParent, tools: !!document.querySelector('#result2 .tbl-tools').offsetParent, rows: [...document.querySelectorAll('#result2 tbody tr')].filter((r) => r.offsetParent).length,
      cut: (() => { const w = document.querySelector('#result2 .tablewrap'); return w.scrollHeight > w.clientHeight + 1; })(), more: [...document.querySelectorAll('#result2 .r-n')].some((x) => x.offsetParent), head: getComputedStyle(document.querySelector('#result2'), '::before').content })""")
    assert not (pr["h1"] or pr["form"] or pr["tools"] or pr["cut"] or pr["more"]) and pr["rows"] == 2 and "at least 2 years, skill score 60" in pr["head"], pr
    q.emulate_media(media="screen"); q.evaluate("window.dispatchEvent(new Event('afterprint'))"); assert q.is_visible("h1") and not q.title().startswith("Compass ranking")
    q.set_input_files("#file2", [{"name": f"{n}.csv", "mimeType": "text/csv", "buffer": b"hello there\nnot data"} for n in ("one", "two")])
    q.wait_for_function("() => document.querySelector('#bSum')?.textContent === 'None of these files could be checked.'")
    # Following a strategy: results from before the record began don't count, and the card says why, not a passing message.
    q.click("#result1 .actions [data-act=register] >> nth=-1"); q.wait_for_selector("#trackList [data-append]", state="attached")
    q.set_input_files("#trackList [data-append]", [{"name": "old.csv", "mimeType": "text/csv", "buffer": b"date,return\n2002-01-02,0.01\n2002-01-03,0.02\n"}]); q.wait_for_selector("#trackList .trackask")
    t = q.inner_text("#trackList .trackask"); assert "Nothing new to add" in t and "This record began on" in t and "Only later results count" in t and "Close" in t and "Cancel" not in t, t
    q.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
    small = q.evaluate("[...document.querySelectorAll('.meta input:not([type=checkbox]), .meta select, .paste-go .btn, #sampleBatch, #trackList .actions :is(button, .abtn)')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => e.name || e.innerText)")
    assert not small, f"too small for a finger: {small}"; assert q.evaluate(SIDE); q.close()
    # Nothing moves while the page loads: the script fills the header and shows the picture's buttons in room kept for them.
    for w, h in ((390, 844), (1440, 900)):
        q = g.context.browser.new_page(viewport={"width": w, "height": h})
        q.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
        q.goto(g.url.split("#")[0], wait_until="networkidle"); q.wait_for_timeout(500); moved = q.evaluate("window.__cls"); assert moved < 0.002, f"the page moved {moved} while loading at {w}"; q.close()
    # The words beside the dashed line never lie on the record's own line, which can run along the foot of the chart.
    for k in ("overfit", "martingale", "honest"):
        g.click(f".ex[data-sample={k}]"); g.wait_for_timeout(1500)
        hit = g.evaluate('''(() => { const c = document.querySelector('#result1 .course'), box = c.getBoundingClientRect(), s = c.querySelector('span'), t = document.createRange(); t.selectNodeContents(s); const r = t.getBoundingClientRect();
          return c.querySelector('path.was:not(.u)').getAttribute('d').split(/[ML]/).filter(Boolean).map((p) => p.trim().split(' ').map(Number)).filter(([x, y]) => { const X = box.left + x / 1000 * box.width, Y = box.top + y / 100 * box.height; return X > r.left && X < r.right && Y > r.top + 3 && Y < r.bottom - 3; }).length; })()''')
        assert hit == 0, f"{k}: {hit} points of the line run through the words"
    small = g.evaluate('''[...document.querySelectorAll('#result1 *')].filter((e) => e.offsetParent !== null && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.matches('.sim-stamp') && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className + e.textContent.slice(0, 20))''')
    assert not small, f"text under 12px in the report: {small[:5]}"
    g.click(".ex[data-sample=overfit]"); g.wait_for_timeout(1500)
    # Strategies with no edge race the record from the day tuning stopped; the words count the lines that are drawn.
    race = g.evaluate("(() => { const d = document.querySelector('#result1 .rival').getAttribute('d'), x = d.match(/M[0-9.]+/g); return [x.length, new Set(x).size, document.querySelector('#result1 .race').textContent]; })()")
    assert race[0] == 40 and race[1] == 1 and "40 strategies with no edge" in race[2] and "SIMULATED" in race[2], race
    g.click(".ex[data-sample=peek]"); g.wait_for_timeout(1500); assert not g.locator("#result1 .race, #result1 .rival").count(), "returns with a data problem are not raced"
    g.click(".ex[data-sample=overfit]"); g.wait_for_timeout(1500)
    g.set_input_files("#file1", files=[{"name": "x.csv", "mimeType": "text/csv", "buffer": b"hello,world\nfoo,bar\n"}]); g.wait_for_selector("#result1 .unread")
    for w in (1280, 390):  # the heading comes before its explanation, on a phone too
        g.set_viewport_size({"width": w, "height": 844}); assert g.evaluate("document.querySelector('.unread .reasons').getBoundingClientRect().top >= document.querySelector('.unread .vlabel').getBoundingClientRect().bottom"), w
    g.close()
    # On a graphics chip the sea is drawn in full 3D and turns when it is dragged. If the chip's drawing fails, there is still a picture.
    # This machine only imitates a chip, so its name is hidden to see that drawing.
    CHIP = "const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return n === 'WEBGL_debug_renderer_info' ? null : o.call(this, n); };"
    BROKEN = CHIP + "WebGL2RenderingContext.prototype.linkProgram = () => {};"
    PAINTED = "(() => { const c = document.createElement('canvas'), f = document.querySelector('.fan canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.drawImage(f, 0, 0, 60, 40); const d = x.getImageData(0, 0, 60, 40).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) n++; return n; })()"
    for script, kind in ((CHIP, "chip"), (BROKEN, "plain")):
        g = b.new_page(viewport={"width": 1000, "height": 700}, reduced_motion="reduce"); errs = []; g.on("pageerror", lambda e: errs.append(str(e))); g.add_init_script(script); g.goto(BASE + "/", wait_until="networkidle"); g.wait_for_selector(".fan canvas[data-tip]")
        assert g.get_attribute(".fan canvas", "data-paint") == kind and g.evaluate(PAINTED) > 150 and not errs, (kind, g.evaluate(PAINTED), errs); g.close()
    g = b.new_page(viewport={"width": 1000, "height": 700}); g.add_init_script(CHIP); g.goto(BASE + "/", wait_until="networkidle"); g.wait_for_timeout(4000)
    spot = g.evaluate("(() => { const r = document.querySelector('.fan canvas').getBoundingClientRect(), [x, y] = document.querySelector('.fan canvas').dataset.tip.split(',').map(Number); return [r.left + x, r.top + y]; })()")
    g.mouse.move(*spot); g.mouse.down(); g.mouse.move(spot[0] - 200, spot[1], steps=5)
    assert float(g.get_attribute(".fan canvas", "data-spin") or 0) < -0.3 and g.evaluate("document.documentElement.classList.contains('turning')"), "the sea turns when it is dragged"
    g.mouse.move(spot[0] - 700, spot[1]); g.wait_for_timeout(2500); right = g.evaluate("(() => { const c = document.createElement('canvas'), f = document.querySelector('.fan canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'); x.drawImage(f, 0, 0, 200, 100); const d = x.getImageData(199, 0, 1, 100).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) n++; return n; })()")
    assert right < 5, f"turned all the way, the sea still ends inside the picture: {right}"
    g.mouse.up(); assert not g.evaluate("document.documentElement.classList.contains('turning')")
    # The guessing game: four charts that give nothing away, and one press that checks the pick and names them all.
    for size in ((1280, 800), (390, 844)):
        for name, says in (("honest", "You spotted it. C is the real one."), ("overfit", "Fooled. A was only lucky."), ("martingale", "Fooled. B hides its big losses."), ("peek", "Fooled. D uses tomorrow’s prices.")):
            q = b.new_page(viewport={"width": size[0], "height": size[1]}, reduced_motion="reduce"); q.goto(BASE + "/", wait_until="networkidle"); wait(q, "window.__verifyReady === true")
            cards = "[...document.querySelectorAll('.ex')]"
            assert q.evaluate(f"{cards}.map((e) => e.innerText.trim().split(/\\s*\\n\\s*/).join(', '))") == [f"Strategy {x}, Check it" for x in "ABCD"], "no card says what it is before a pick"
            assert q.evaluate(f"new Set({cards}.map((e) => getComputedStyle(e.querySelector('.hl')).stroke)).size") == 1 and q.evaluate("[...document.querySelectorAll('.ex .bg, .ex .cut')].every((e) => getComputedStyle(e).opacity === '0')"), "nor does its drawing"
            box = "(() => { const r = document.querySelector('.exs').getBoundingClientRect(); return [r.width, r.height]; })()"; was = q.evaluate(box)
            q.click(f".ex[data-sample={name}]"); q.wait_for_selector("#result1 [data-verdict]")
            assert q.inner_text(".ex-q") == says and q.evaluate(box) == was, (q.inner_text(".ex-q"), was, q.evaluate(box))
            assert q.evaluate(f"{cards}.every((e) => !e.innerText.includes('Strategy'))") and q.locator(".ex-you").count() == 1 and q.locator(".ex[aria-pressed=true]").count() == 1
            assert q.is_visible(".ex-hint .sim-stamp") and q.evaluate("(() => { const a = document.querySelector('.ex-q').getBoundingClientRect(), v = document.querySelector('#result1 .verdict').getBoundingClientRect(); return a.top >= 0 && v.top < innerHeight; })()"), "the unmasked cards and the answer are seen together"
            assert q.locator(".ex-go:visible").count() == 0, "a card that has given its answer still asks to be checked"
            q.click(".ex[data-sample=honest]"); wait(q, "document.querySelector('#result1 [data-verdict]')?.textContent === 'Verified'"); assert q.inner_text(".ex-q") == says and q.locator(".ex-you").count() == 1, "only the first pick is the guess"
            # The report of an example leads on to the visitor's own file; their result then stands apart from the guess.
            assert q.evaluate("document.querySelector('.ask-own').getBoundingClientRect().top - document.querySelector('#result1 .verdict').getBoundingClientRect().bottom < 40") and q.evaluate("[...document.querySelectorAll('.ask-own button')].every((e) => e.offsetHeight >= 44)")
            with q.expect_file_chooser() as pick: q.click(".ask-own [data-act=own]")
            pick.value.set_files(files=[{"name": "mine.csv", "mimeType": "text/csv", "buffer": (",date,return\n" + "\n".join(f"{i},{x}" for i, x in enumerate(rows.split()))).encode()}]); wait(q, "/mine/.test(document.querySelector('#result1 .verdict')?.textContent) && !document.querySelector('.ask-own')")
            assert q.inner_text(".ex-q") == "The real edge was C." and q.locator(".ex:is(.on, [aria-pressed])").count() == 0, "no words about the guess stand above their own answer"
            assert "only numbers the rows" in q.inner_text("#result1 .rep-read"), "a pandas file with its row numbers is read, and the page says so"
            q.close()
    g.emulate_media(media="print"); paper = g.evaluate("getComputedStyle(document.querySelector('.ex')).backgroundColor"); g.wait_for_timeout(500)
    assert paper == g.evaluate("getComputedStyle(document.querySelector('.ex')).backgroundColor"), "printing does not catch the cards mid-fade"; g.emulate_media(media="screen")
    with g.expect_file_chooser(): g.click("#tryOwn")  # the last button on the page opens the same file window
    g.evaluate("scrollTo(0, 0)"); g.wait_for_timeout(700)
    # The example cards lean towards the pointer, and stand straight again after it.
    card = g.locator(".ex").first; card.hover(position={"x": 8, "y": 8}); assert card.evaluate("(c) => parseFloat(c.style.getPropertyValue('--ry')) < -3")
    g.mouse.move(2, 2); assert card.evaluate("(c) => c.style.getPropertyValue('--ry') === '0deg'"); g.close()
    # A device that manages 11 pictures a second gets a softer sea rather than a jerky one, and it keeps moving.
    g = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    g.add_init_script("window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 90)")
    g.goto(BASE + "/", wait_until="networkidle"); g.wait_for_selector(".fan canvas[data-sharp='0.5']", timeout=15000)
    one = g.evaluate(look); g.wait_for_timeout(600); assert g.evaluate(look) != one, "a softer sea still moves"
    b.close()

# A large monitor gets a larger page, a laptop keeps its own, and nothing scrolls sideways. The button stays beside long answers.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for w, wide in ((1440, 1040), (1599, 1040), (1600, 1240), (1920, 1240), (2560, 1240)):
        g = b.new_page(viewport={"width": w, "height": 1000}, reduced_motion="reduce"); g.goto(BASE + "/", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
        got = g.evaluate("(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return [r('#check').width, r('#drop1').left - r('#top .plain-in').left, r('.ex').left - r('#drop1').left, document.documentElement.scrollWidth, r('.ex').top < innerHeight]; })()")
        assert got == [wide, 20, 0, w, True], (w, got)
        if w != 1440: g.close(); continue
        # A record that ends just after New Year keeps its last year whole at the chart's edge.
        rnd = random.Random(9); day, rows = datetime.date(2022, 1, 3), ["date,return"]
        while day <= datetime.date(2024, 1, 2):
            if day.weekday() < 5: rows.append(f"{day},{rnd.gauss(0.0006, 0.009):.5f}")
            day += datetime.timedelta(1)
        g.set_input_files("#file1", {"name": "new-year.csv", "mimeType": "text/csv", "buffer": "\n".join(rows).encode()}); g.wait_for_selector("#result1 .growth svg", timeout=30000)
        ends = g.evaluate("[...document.querySelectorAll('#result1 .growth .g-ax')].filter((t) => /^20\\d\\d$/.test(t.textContent)).map((t) => [t.textContent, t.getBoundingClientRect().right <= t.ownerSVGElement.getBoundingClientRect().right])")
        assert ends[-1] == ["2024", True], ends; g.reload(wait_until="networkidle"); wait(g, "window.__verifyReady === true")
        # Each example's fill fades out below its own line, and takes the colour of the answer once it is given.
        fills = "[...document.querySelectorAll('.ex')].map((e) => { const a = e.querySelector('.ar'), id = getComputedStyle(a).fill.match(/#([^\")]+)/)[1]; return [id, e.contains(document.getElementById(id)), getComputedStyle(e.querySelector('stop')).stopColor, getComputedStyle(e.querySelector('.hl')).strokeWidth]; })"
        was = g.evaluate(fills); assert len({f[0] for f in was}) == 4 and all(f[1] and f[3] == "2.5px" for f in was) and len({f[2] for f in was}) == 1, was
        for d in g.locator("main > section:last-of-type > details > summary").all()[:5]: d.click()
        g.evaluate("document.querySelector('#batchBox').scrollIntoView({ block: 'center' })"); g.wait_for_timeout(400)
        assert g.evaluate("(() => { const r = document.querySelector('#tryOwn').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })()"), "the button stays beside the answers"
        g.click("#batchBox > summary"); g.click("#sampleBatch"); g.wait_for_selector("#result2 table", timeout=60000); g.evaluate("document.querySelector('#result2').scrollIntoView()"); g.wait_for_timeout(400)
        assert g.evaluate("document.querySelector('.one-last').getBoundingClientRect().bottom < document.querySelector('#result2').getBoundingClientRect().top"), "the button never lies over the table of traders"
        g.click("[data-sample=martingale]"); g.wait_for_selector("#result1 .flag"); g.wait_for_timeout(700)
        now = g.evaluate(fills); assert now[2][2] != now[0][2] == now[1][2] and now[0][2] != was[0][2], now
        assert "mono" not in g.evaluate("getComputedStyle(document.querySelector('#result1 .verdict .g-num')).fontFamily").lower()
        g.close()
    b.close()

to_home = {r["source"]: r["destination"] for r in json.load(open(os.path.join(ROOT, "vercel.json")))["redirects"]}
for page in ("classic", "overview", "lab", "backtest", "evidence", "screen"): assert to_home.get(f"/{page}.html") == "/", f"{page} should lead home"

# The parts of an opened report agree with its verdict and its advice, and wear the page's own font and colours.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    rnd = random.Random(4); day = datetime.date(2018, 1, 2); rows = ["Symbol,Entry time,Exit time,Profit"]
    while len(rows) < 2200:
        if day.weekday() < 5: rows.append(f"ES,{day} 09:00,{day} 10:00,{rnd.gauss(22, 520):.2f}")
        day += datetime.timedelta(1)
    g = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); errors = []; g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(BASE + "/", wait_until="networkidle"); g.set_input_files("#file1", files=[{"name": "log.csv", "mimeType": "text/csv", "buffer": "\n".join(rows).encode()}]); g.wait_for_selector("#result1 .actions", state="attached")
    t = g.evaluate("document.querySelector('#result1').textContent")
    assert "Years needed to be 95% sure" not in t, "a wait measured on the tuned part too says less than the advice does"
    row = g.evaluate("[...document.querySelectorAll('#result1 tr')].find((r) => r.cells[0].textContent === 'Years after tuning stopped').cells[1].textContent")
    assert re.fullmatch(r"\d+\.\d(, needs \d+\.\d)?", row), row
    wait_for = re.search(r"Waiting would take about (\d+) years", t)
    if wait_for: have, need = map(float, row.split(", needs ")); assert abs(need - have - int(wait_for[1])) <= 0.7, (row, wait_for[0])
    # The table asks for no less than the verdict does: "needs at least 12 months" stood above "0.7, needs 0.1". Half marks have a reason.
    g.set_input_files("#file1", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "examples", "trade-log-mt5-simulated.csv"))
    wait(g, "/Only 8 months/.test(document.querySelector('#result1 .why')?.textContent || '')", 30000)
    assert g.evaluate("[...document.querySelectorAll('#result1 tr')].find((r) => r.cells[0].textContent === 'Years after tuning stopped').cells[1].textContent") == "0.7, needs 1.0"
    marks = g.evaluate("[...document.querySelectorAll('#result1 .parts tr')].map((r) => r.textContent.replace(/\\s+/g, ' '))")
    assert any("3 full years" in m and "7.5 / 15" in m for m in marks) and any("other versions as columns" in m and "7.5 / 15" in m for m in marks) and not any("Enough data" in m for m in marks), marks
    # A size that mostly fails is never marked as best, and an assumed balance is said where the odds are.
    sizes = g.evaluate("[...document.querySelectorAll('#result1 .csizes tbody tr')].map((r) => [parseInt(r.cells[1].textContent), parseInt(r.cells[2].textContent), !!r.querySelector('.pill')])")
    assert len(sizes) == 4 and all(not best or (ok >= 50 and out <= 15) for ok, out, best in sizes), sizes
    assert "so 100,000 is assumed, and these odds depend on it" in g.evaluate("document.querySelector('#result1 .challenge').textContent")
    # Ten years scored 0 of 10 for length: the reason is beside it.
    g.click("[data-sample=overfit]"); wait(g, "/Likely overfit/.test(document.querySelector('#result1 [data-verdict]')?.textContent)", 30000)
    assert g.evaluate("[...document.querySelectorAll('#result1 .parts tr')].some((r) => /Length of the whole record.*did not make money after tuning stopped.*0\\.0 \\/ 10/.test(r.textContent.replace(/\\s+/g, ' ')))")
    odd = g.evaluate("""() => [...document.querySelectorAll('#result1 *')].filter((e) => { const s = getComputedStyle(e), m = s.backgroundColor.match(/^rgb\\((\\d+), (\\d+), (\\d+)\\)$/);
      return (!e.matches('.i-tip') && /Iowan|Palatino|Georgia/.test(s.fontFamily)) || (m && +m[1] < 60 && m[3] - m[1] < 6); }).map((e) => e.tagName + '.' + e.className)""")
    steps = g.evaluate("getComputedStyle(document.querySelector('#result1 .next li'), '::before').fontFamily"); assert not re.search("Iowan|Palatino|Georgia", steps), ("the step numbers", steps)
    assert g.evaluate("[...document.querySelectorAll('#result1 .y-yr')].every((e) => e.scrollHeight < 24)"), "a year and its star stay on one line"
    # Printed from a phone, the chart is drawn for the sheet instead of stretched to it, and goes back afterwards.
    seen = "document.querySelector('#result1 .growth svg').viewBox.baseVal.width"; small = g.evaluate(seen); assert small < 400, small
    g.evaluate("window.dispatchEvent(new Event('beforeprint'))"); assert g.evaluate(seen) == 700, g.evaluate(seen)
    g.evaluate("window.dispatchEvent(new Event('afterprint'))"); assert g.evaluate(seen) == small, g.evaluate(seen)
    assert not odd, ("text in another font, or boxes in black instead of navy", odd[:8]); assert not errors, errors
    b.close()
print("ui_home ok")
