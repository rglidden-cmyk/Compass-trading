# Browser tests for every page of the platform: loads without errors under the strict CSP, no horizontal overflow on
# a phone, the command palette, and each page's main interaction. Market data is not configured in CI, so the pages
# must show unavailable states and only use data stamped SIMULATED when asked.
import datetime, math, os, re, sys, time, urllib.parse
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
PAGES = ["/classic.html", "/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"]


def wait(page, expr, timeout=20000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if page.evaluate(expr):
            return
        time.sleep(0.2)
    raise AssertionError(f"timed out: {expr}")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    errors = []
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))

    for pg in PAGES:
        page.goto(BASE + pg, wait_until="networkidle")
        wait(page, "window.__pageReady === true || window.__landingReady === true || window.__verifyReady === true")
        assert page.query_selector("#top .nav"), f"no navigation on {pg}"
        assert page.query_selector("#foot .footer-in, .mx-foot"), f"no footer on {pg}"
        cur = page.get_attribute("#top .nav [aria-current=page]", "href") if pg != "/classic.html" else None
        assert pg == "/classic.html" or cur == pg, f"active nav {cur} on {pg}"
        name = pg.strip("/").replace(".html", "") or "index"
        page.screenshot(path=f"{OUT}/page_{name}.png")

    # Landing: headline resolves to the real text; results come from the records; FAQ opens.
    # The home page: every card says it can be pressed, the lead drawing fills its tile, and on a phone the picture's buttons line up with its caption.
    for w, h in ((1440, 900), (390, 844)):
        home = b.new_page(viewport={"width": w, "height": h}); home.goto(BASE + "/", wait_until="networkidle"); home.wait_for_selector(".fan-do button:visible"); home.locator("#tcStage").scroll_into_view_if_needed(); wait(home, "!!document.querySelector('.tc[data-ready]')")
        assert home.locator(".ex .ex-go:visible").count() == 4, f"cards at {w} do not say they can be pressed"
        fill = home.evaluate("(() => { const d = document.querySelector('#tcStage'), s = [...d.querySelectorAll('svg path')].map((p) => p.getBoundingClientRect()); return (Math.max(...s.map((r) => r.right)) - Math.min(...s.map((r) => r.left))) / d.clientWidth; })()")
        assert 0.8 < fill < 1, f"the lead drawing fills {fill:.2f} of its tile at {w}"
        if w == 390: assert abs(home.evaluate("document.querySelector('.fan-do button:not([hidden])').getBoundingClientRect().left - document.querySelector('.fan-say').getBoundingClientRect().left")) < 1, "the picture's buttons do not line up with its caption"
        home.close()
    page.goto(BASE + "/classic.html", wait_until="networkidle"); wait(page, "window.__landingReady === true")
    wait(page, "document.querySelector('#heroTitle').textContent === 'Backtests that tell the truth.'", 5000)
    assert "0/15" in page.inner_text("#bench"), page.inner_text("#bench")
    # Hero report card: the real engine on simulated samples; choosing a sample pauses the rotation.
    wait(page, "document.querySelector('#hvVerdict').textContent === 'Verified'", 15000)
    page.click("#hvTabs [data-s=overfit]")
    wait(page, "document.querySelector('#hvVerdict').textContent === 'Likely overfit'", 15000)
    assert page.get_attribute("#hvPause", "aria-pressed") == "true", "choosing a sample should pause the rotation"
    assert "fail" in page.get_attribute("#hvChecks li:nth-child(3)", "class"), "luck check should fail for the best of 40"
    assert "1.28" in page.inner_text("#cases"), page.inner_text("#cases")
    page.click(".mx-show"); page.wait_for_timeout(500); assert page.is_visible("#a1")
    page.click(".mx-fq:nth-child(2) .mx-show")
    # One answer open at a time. The first one hides once it has faded out, which takes longer on a busy machine.
    page.locator("#a1").wait_for(state="hidden", timeout=5000); assert page.is_visible("#a2"), "FAQ: the second answer should stay open"
    # The night chart plots its course as the page scrolls through its pinned section.
    page.evaluate("document.querySelector('#tileSec').scrollIntoView()"); page.wait_for_timeout(900)
    t1 = page.evaluate("document.querySelector('#chShip').getAttribute('transform')")
    page.evaluate("scrollBy(0, innerHeight * 0.8)"); page.wait_for_timeout(1500)
    t2 = page.evaluate("document.querySelector('#chShip').getAttribute('transform')")
    assert t1 and t2 and t1 != t2, f"chart course did not respond to scroll: {t1} / {t2}"
    assert len(page.query_selector_all("#chartSvg .isl")) == 4 and len(page.query_selector_all("#chWps .wp")) == 4, "chart missing hazards or waypoints"
    assert page.query_selector("#chWps .wp.on"), "no waypoint reached after scrolling"
    # The money logbook: eleven drawn plates; the strip slides sideways as the page scrolls and heads turn to the mouse.
    assert len(page.query_selector_all("#eras .plate")) == 11, "logbook should have 11 plates"
    assert len(page.query_selector_all("#eras .plate svg[role=img][aria-label]")) == 11, "every drawing needs a label"
    # Scrolling is smooth and takes about as long as a fixed wait would: measure once the page has come to rest.
    def rest():
        was, same = None, 0
        for _ in range(100):
            page.wait_for_timeout(100); y = page.evaluate("scrollY"); same = same + 1 if y == was else 0; was = y
            if same == 4: return
        raise AssertionError("the page never stopped scrolling")
    page.evaluate("document.querySelector('#eras').scrollIntoView()"); rest()
    if page.evaluate("document.querySelector('#eras').classList.contains('pin')"):
        x1 = page.evaluate("document.querySelector('#erasTrack').getBoundingClientRect().left")
        page.evaluate("scrollBy(0, innerHeight * 1.2)"); rest()
        x2 = page.evaluate("document.querySelector('#erasTrack').getBoundingClientRect().left")
        assert x2 < x1 - 100, f"logbook strip did not slide: {x1} -> {x2}"
        page.mouse.move(5, 5); page.wait_for_timeout(300)
        h1 = page.evaluate("[...document.querySelectorAll('#eras .hd')].map(h => h.getAttribute('transform')).join('|')")
        page.mouse.move(1200, 800); page.wait_for_timeout(300)
        h2 = page.evaluate("[...document.querySelectorAll('#eras .hd')].map(h => h.getAttribute('transform')).join('|')")
        assert h1 != h2 and 'translate' in h2, "heads should follow the pointer"
        # A plate picked up by the mouse lifts toward it, and settles back to rest once the pointer leaves.
        pl = page.evaluate("""(() => { const p = [...document.querySelectorAll('#eras .plate')].find((p) => { const r = p.getBoundingClientRect(); return r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight; });
          if (!p) return null; p.dataset.t = ''; const r = p.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()""")
        assert pl, "a logbook plate should be wholly on screen"
        page.mouse.move(pl[0], pl[1], steps=3); page.wait_for_timeout(600)
        assert page.evaluate("document.querySelector('#eras .plate[data-t]').style.transform") != "", "a plate should lift toward the mouse"
        page.mouse.move(5, 5); wait(page, "document.querySelector('#eras .plate[data-t]').style.transform === ''", 3000)
    # Plates that have been on screen are sketched in, then left fully drawn: no hidden strokes once they settle.
    page.wait_for_timeout(2400)
    inked = page.evaluate("[...document.querySelectorAll('#eras .plate.inked')].length")
    left = page.evaluate("document.querySelectorAll('#eras .plate.inked :is(.sk, .sf, .pf, .ff)').length")
    assert inked >= 1 and left == 0, f"logbook plates should finish drawing: {inked} inked, {left} parts still hidden"
    # Arms that move stay joined. Each moving arm is frozen at ten points through its motion; at each, a dot at the
    # shoulder inside the arm must sit on the same dot on the body, and a dot at the elbow inside the forearm on the
    # same dot on the upper arm (within half a pixel), while the hand really moves.
    arms = page.evaluate("""() => {
      const NS = 'http://www.w3.org/2000/svg', out = [];
      const at = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const dot = (parent, [x, y]) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', '.05'); parent.append(c); return c; };
      const start = (g) => g.querySelector(':scope > path').getAttribute('d').match(/-?[0-9.]+/g).slice(0, 2);
      for (const pl of document.querySelectorAll('#eras .plate')) {
        const moving = [...pl.querySelectorAll('.arm')];
        if (!moving.length) continue;
        pl.classList.add('play');
        const anims = pl.getAnimations({ subtree: true }); anims.forEach((a) => a.pause());
        for (const g of moving) {
          const fore = g.querySelector('.fore'), hand = fore.querySelector(':scope > circle');
          const joints = [[dot(g, start(g)), dot(g.parentNode, start(g))], [dot(fore, start(fore)), dot(g, start(fore))]];
          const mine = anims.filter((a) => g.contains(a.effect.target)), h0 = at(hand);
          let gap = 0, moves = 0;
          for (let k = 0.05; k < 1; k += 0.1) {
            mine.forEach((a) => { const t = a.effect.getTiming(); a.currentTime = (t.delay || 0) + k * t.duration; });
            for (const [a, b] of joints) { const p = at(a), q = at(b); gap = Math.max(gap, Math.hypot(p[0] - q[0], p[1] - q[1])); }
            const h = at(hand); moves = Math.max(moves, Math.hypot(h[0] - h0[0], h[1] - h0[1]));
          }
          joints.flat().forEach((c) => c.remove());
          out.push({ plate: pl.querySelector('h3').textContent, arm: g.getAttribute('class'), motions: mine.length, gap: +gap.toFixed(2), moves: +moves.toFixed(2) });
        }
        anims.forEach((a) => a.cancel()); pl.classList.remove('play');
      }
      return out;
    }""")
    assert len(arms) >= 12, f"logbook should have 12 moving arms, found {len(arms)}"
    loose = [a for a in arms if a["motions"] != 2 or a["gap"] > 0.5 or a["moves"] < 0.8]
    assert not loose, f"logbook arms should turn at the shoulder and bend at the elbow without coming loose: {loose}"
    # The how-it-works stack explodes as its pinned section scrolls.
    page.evaluate("document.querySelector('#howSec').scrollIntoView()"); page.wait_for_timeout(900)
    g1 = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#stack')).getPropertyValue('--gap'))")
    page.evaluate("scrollBy(0, innerHeight * 1.2)"); page.wait_for_timeout(1500)
    g2 = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#stack')).getPropertyValue('--gap'))")
    assert g2 > g1 + 10, f"stack did not explode: {g1} -> {g2}"
    # The stack runs a simulated sample through the real engine: every layer card gets a finding with a status, and
    # the sample can be switched.
    wait(page, "[...document.querySelectorAll('#layers .res')].every(x => /pass|warn|fail/.test(x.className))", 30000)
    assert "Likely overfit" in page.inner_text("#res4"), page.inner_text("#res4")
    assert "40 tries" in page.inner_text("#res3"), page.inner_text("#res3")
    page.click("#howPick [data-s=honest]")
    wait(page, "document.querySelector('#res4').textContent.includes('Verified')", 30000)
    # Pointing at a layer lifts it, and a resting pointer must not make it flicker on and off.
    page.wait_for_timeout(800)
    bx = page.evaluate("(() => { const r = document.querySelector('.slab.s3').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
    page.mouse.move(bx[0], bx[1], steps=4); page.wait_for_timeout(400)
    assert page.query_selector(".slab.hot"), "pointing at the stack should lift a layer"
    page.evaluate("window.__flips = 0; new MutationObserver((m) => { window.__flips += m.length; }).observe(document.getElementById('stack'), { attributes: true, subtree: true, attributeFilter: ['class'] })")
    page.wait_for_timeout(1500)
    assert page.evaluate("window.__flips") == 0, "a lifted layer flickers under a resting pointer"
    assert len(page.query_selector_all("#wires path")) == 4, "connector lines missing"
    page.hover("#layers li.c3"); assert "hot" in page.get_attribute(".slab.s3", "class")
    # Film scrubber moves the 'now' line and pauses the film.
    page.evaluate("document.querySelector('#filmSec').scrollIntoView()"); page.wait_for_timeout(400)
    page.fill("#filmScrub", "220"); page.dispatch_event("#filmScrub", "input")
    assert page.text_content("#filmDay") == "Day 220", page.text_content("#filmDay")
    assert page.get_attribute("#filmToggle", "aria-pressed") == "true", "scrubbing should pause the film"
    # Typewriter terminal: switching tabs types the command, then prints the output.
    page.evaluate("document.querySelector('#sp').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
    page.click("#st-1")
    wait(page, "document.querySelector('#termBody').innerText.includes('Compass on http://localhost:3000')", 8000)
    assert "npm start" in page.inner_text("#termBody") and "npm start" in page.text_content("#termText")
    # Research marquee: next/previous controls move the track; pause stops it.
    page.evaluate("document.querySelector('#marquee').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
    page.click("#mqPause"); page.wait_for_timeout(200)
    p0 = page.evaluate("window.__marquee.pos()"); page.click("#mqNext"); page.wait_for_timeout(900)
    p1 = page.evaluate("window.__marquee.pos()"); assert abs(p1 - p0) > 100, f"marquee next did nothing {p0} {p1}"
    # Count-up numbers reach their final values.
    page.evaluate("document.querySelector('#cases').scrollIntoView({block:'center'})"); page.wait_for_timeout(2200)
    vis = page.evaluate("[...document.querySelectorAll('#cases .v')].map((b) => (b.querySelector('[aria-hidden]') || b).textContent)")
    assert vis and vis[0] == "1.28", vis
    page.click("#runBatch"); page.wait_for_selector("#topList li.sum", timeout=30000)
    assert "of 30 pass" in page.inner_text("#topList")
    page.click("#chainTamper"); wait(page, "document.querySelector('#chain').innerText.includes('broken')")
    page.fill("#luckN", "100"); page.dispatch_event("#luckN", "input"); assert page.inner_text("#luckVal") != "1.00"
    page.click(".mx-ai-row:nth-child(2) > button"); page.wait_for_timeout(600); assert page.is_visible("#w1") and page.is_hidden("#w0")

    # Command palette: Ctrl+K, search, Enter navigates.
    page.keyboard.press("Control+k"); page.wait_for_selector("#palQ")
    page.keyboard.type("kalman")
    wait(page, "document.querySelector('#palList [aria-selected=true]')?.innerText.toLowerCase().includes('kalman')")
    page.keyboard.press("Enter"); page.wait_for_url("**/lab.html#kalman")
    wait(page, "document.querySelector('#detail h2')?.innerText === 'Kalman trend'")
    # Tickers are searchable, a topic word finds its report, a page outranks look-alikes, and a miss says so.
    def pal(q):
        page.keyboard.press("Control+k"); page.wait_for_selector("#palQ:visible"); page.fill("#palQ", q); page.wait_for_timeout(120)
        out = page.evaluate("[...document.querySelectorAll('#palList li')].map((l) => l.innerText.replace(/\\s+/g, ' ').trim())")
        page.keyboard.press("Escape"); return out
    assert any(x.startswith("TLT") for x in pal("tlt")), "tickers should be searchable"
    assert any("Holdout result" in x for x in pal("sharpe")), "'sharpe' should find the holdout report"
    assert pal("back")[1].startswith("Backtest Run"), "the Backtest page should come first for 'back'"
    assert "No matches" in pal("xyzq")[0]

    # Settings: two switches that do something (the chart-type picker that changed nothing is gone).
    page.click("#setBtn")
    assert len(page.query_selector_all("#setPop input[role=switch]")) == 2 and not page.query_selector("#setPop [data-ct]")
    page.click("label[for=sDense]"); assert "dense" in page.get_attribute("html", "class")
    page.click("label[for=sDense]"); assert "dense" not in (page.get_attribute("html", "class") or "")
    page.keyboard.press("Escape")

    # Lab: tabs switch; status labels are derived, never 'Verified' with a 1-day record.
    page.click("#detail [role=tab]:nth-child(3)")
    wait(page, "!document.querySelector('#panel-2').hidden")
    assert page.is_hidden("#panel-0") and page.is_hidden("#panel-1"), "the other tab panels must hide"
    # "Compare with champion" opens the settings side by side, not just the champion's own page.
    page.goto(BASE + "/lab.html#carry", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    page.click("#detail [data-tab='1']")
    assert not page.is_hidden("#panel-1") and page.is_hidden("#panel-0")
    assert "carry" in page.inner_text("#detail .detail-head h2").lower()
    # Every version says in words what it changes, beside what the champion does, and fits a phone.
    sp = b.new_page()
    for w in (1280, 768, 390, 320):
        sp.set_viewport_size({"width": w, "height": 844}); sp.goto(BASE + "/lab.html#carry", wait_until="networkidle"); wait(sp, "window.__pageReady === true")
        for vid in sp.evaluate("() => [...document.querySelectorAll('#stratList [data-id]')].map((b) => b.dataset.id)"):
            sp.evaluate("(id) => document.querySelector(`#stratList [data-id='${id}']`).click()", vid)
            sp.evaluate("() => document.getElementById('tab-1').click()")
            sp.evaluate("() => document.querySelectorAll('#panel-1 details').forEach((d) => { d.open = true; })")
            o = sp.evaluate("""() => { const p = document.getElementById('panel-1'), t = [...p.querySelectorAll('table')]; return {
              text: p.innerText, named: t.every((x) => x.getAttribute('aria-label')), chg: p.querySelectorAll('.chg').length, same: p.querySelectorAll('.sd-same tbody tr:not(.sd-g)').length,
              wide: t.some((x) => x.scrollWidth > x.closest('.tablewrap').clientWidth + 1), side: document.documentElement.scrollWidth - innerWidth }; }""")
            assert o["named"] and not o["wide"] and o["side"] <= 0, f"settings of {vid} at {w}px: {o}"
            assert "{" not in o["text"] and "volTarget" not in o["text"], f"{vid} shows code: {o['text'][:200]}"
            assert vid in ("champion", "60-40", "spy") or (o["chg"] >= 1 and o["chg"] + o["same"] == 21), f"{vid}: {o['chg']} changed, {o['same']} the same"
    sp.close()
    # Backtest runs a version the way it is defined: idle cash earns T-bills for every version that says so, not just one.
    bp = b.new_page()
    bp.add_init_script("window.__sent = []; const pm = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...r) { window.__sent.push(m); return pm.call(this, m, ...r); };")
    for vid, cash in (("core-satellite", True), ("tbill-cash", True), ("champion", False)):
        bp.goto(BASE + f"/backtest.html?v={vid}", wait_until="networkidle"); wait(bp, "window.__pageReady === true")
        assert ("T-bill" in bp.inner_text("#fixed")) == cash, f"{vid}: {bp.inner_text('#fixed')}"
        bp.click("#runBtn"); bp.wait_for_selector("#out .metric", timeout=60000)
        sent = bp.evaluate("() => window.__sent.filter((m) => m.series).map((m) => [!!(m.cash && m.cash.length), 'BIL' in m.series])")
        assert sent == [[cash, False]], f"{vid}: cash fund sent to the engine: {sent}"
    bp.close()
    assert "Verified" not in page.inner_text("#stratList")

    # Evidence: clicking a bar shows that version's details; the zoo has 15 rows.
    page.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    page.click("#crosscheck .hb.btnrow[data-id=erc]")
    assert "Equal risk contribution" in page.inner_text("#ccDetail")
    assert len(page.query_selector_all("#zoo .zrow")) == 15
    assert page.query_selector("#paper .era.fwd"), "forward record not marked as forward"
    # Evidence: the shortcuts test (A-003) lists the champion as tested and six variants; the paper record shows the
    # three health checks; the section bar links to the new test.
    rows = page.eval_on_selector_all("#scTable tbody tr", "rs => rs.map(r => r.cells[0].textContent)")
    assert len(rows) == 7 and rows[0] == "As tested", f"shortcuts table rows: {rows}"
    assert "calendar" in (page.get_attribute("#shortcuts svg", "aria-label") or ""), "the shortcuts chart needs a text alternative"
    checks = page.eval_on_selector_all("#health .hchecks li h4", "hs => hs.map(h => h.textContent)")
    assert checks == ["Within its limits", "Day-to-day swings", "Fall from its high"], f"health checks: {checks}"
    assert page.query_selector("#evToc a[data-id=shortcuts]"), "the section bar should link to the shortcuts test"
    # New ideas (A-007 to A-012): each one listed with its outcome, and only the registered one is kept.
    ideas = page.evaluate("[...document.querySelectorAll('#ideasTable tbody tr')].map((r) => [r.querySelector('b').textContent, r.lastElementChild.textContent.trim()])")
    assert len(ideas) == 6 and [i for i, o in ideas if o == "Kept for testing"] == ["Loss brake"], f"new ideas: {ideas}"
    assert page.query_selector("#evToc a[data-id=ideas]"), "the section bar should link to the new ideas"

    # Backtest without market data: says up front that a run uses SIMULATED prices made in the browser (so it works
    # on a deployment with no data service), and reports in- and out-of-sample separately.
    page.goto(BASE + "/backtest.html?v=champion", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    assert page.is_visible("#emptyRun"), "backtest empty state has a run button"
    assert "simulated" in page.inner_text(".bt-empty-in").lower(), "empty state should say runs use simulated prices"
    page.click("#emptyRun")
    page.wait_for_selector("#cEq svg", timeout=60000)
    t = page.inner_text("#out")
    for s in ("SIMULATED", "In-sample", "Out-of-sample", "Monthly returns", "Rebalance history", "Reproducibility"):
        assert s.lower() in t.lower(), f"backtest missing {s}"
    page.screenshot(path=f"{OUT}/page_backtest_run.png", full_page=False)
    assert "${" not in t and "how Champion did" in t, "a simulated run should say it is not how the version did"
    # Real execution (holdings drift, trades a day later): says so, and the rebalance history still lists trades, not
    # every day the weights moved with prices.
    n_reb = lambda: int(page.inner_text("#dlReb >> xpath=..").split(" rebalances")[0].strip().split()[-1])
    tested = n_reb()
    page.select_option("select[name=exec]", "real"); page.click("#runBtn")
    page.wait_for_selector("text=Real execution", timeout=60000)
    real = n_reb()
    assert 10 < real <= tested + 2, f"real execution lists {real} rebalances (as tested: {tested})"
    assert '"drift": true' in page.inner_text("pre.code") and '"lag": 1' in page.inner_text("pre.code"), "the config should record the execution options"
    page.select_option("select[name=exec]", "tested")
    # The monthly table shows all twelve months and the year total without scrolling at laptop width.
    page.set_viewport_size({"width": 1024, "height": 900}); page.wait_for_timeout(200)
    heat = page.evaluate("(() => { const t = document.querySelector('table.heat'); return t.scrollWidth - t.parentElement.clientWidth; })()")
    assert heat <= 1, f"monthly returns table is {heat}px wider than its card at 1024px"
    page.set_viewport_size({"width": 1440, "height": 900})
    # The glossary under the metrics and the bps explanation beside the cost field (plain words for the numbers).
    gl = page.evaluate("""(() => { const d = document.querySelector('#out details.rd-gloss#btGloss'); return d && { open: d.open, summary: d.querySelector('summary').textContent,
      terms: [...d.querySelectorAll('dt')].map((t) => t.textContent), text: d.textContent }; })()""")
    assert gl and gl["summary"] == "Reading these numbers in plain words" and not gl["open"], f"backtest glossary missing or open by default: {gl}"
    assert gl["terms"] == ["Sharpe", "CAGR", "Worst drawdown", "Turnover / year", "Cost drag / year", "In-sample / out-of-sample"], gl["terms"]
    assert "1 bps (basis point) is 0.01%" in gl["text"], "the glossary should define a basis point"
    page.click("#btGloss summary"); assert page.evaluate("document.querySelector('#btGloss').open") and page.is_visible("#btGloss dd"), "the glossary should open on click"
    assert page.get_attribute("input[name=cost]", "aria-describedby") == "bpsNote" and "5 cents on every $100" in page.inner_text("#bpsNote"), "the cost field should explain bps"

    # If the calculation worker cannot load, the run says so and offers Try again, which works once the file is back.
    wp = b.new_page(viewport={"width": 1280, "height": 900}); wp.on("pageerror", lambda e: errors.append(str(e)))
    wp.route("**/ui/backtest.worker.js", lambda r: r.abort())
    wp.goto(BASE + "/backtest.html?v=champion", wait_until="networkidle"); wait(wp, "window.__pageReady === true")
    wp.click("#emptyRun"); wp.wait_for_selector("#btRetry", timeout=30000)
    wt = " ".join(wp.inner_text("#out").split())
    assert "The backtest could not run" in wt and "calculation engine could not start" in wt, f"a blocked worker should be explained: {wt[:200]}"
    assert wp.is_enabled("#runBtn") and wp.inner_text("#runBtn") != "Running…", "the run button should come back after a failed start"
    wp.unroute("**/ui/backtest.worker.js")
    wp.click("#btRetry"); wp.wait_for_selector("#cEq svg", timeout=60000)
    assert not wp.query_selector("#btRetry"), "a successful retry should replace the error"
    wp.close()

    # With a price source that has nothing for some funds: a run says which it left out, and a benchmark it can't build is named.
    fd = b.new_page(viewport={"width": 1280, "height": 900}); fd.on("pageerror", lambda e: errors.append(str(e))); gone = {"GLD", "EEM"}
    def prices(r):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(r.request.url).query); s = q.get("symbol", [""])[0]
        if q["fn"][0] != "bars": return r.fulfill(json={"connected": True, "provider": "Test"})
        if s in gone: return r.fulfill(status=502, json={})
        day, out = datetime.date(2016, 1, 4), []
        for i in range(1500):
            out.append({"t": (day + datetime.timedelta(days=i // 5 * 7 + i % 5)).isoformat(), "c": round(100 * (1 + i / 4000) + 3 * math.sin(i / 9 + sum(map(ord, s))), 4)})
        r.fulfill(json={"bars": out, "demo": False, "provenance": {"provider": "Test"}})
    fd.route("**/api/market**", prices)
    fd.goto(BASE + "/backtest.html", wait_until="networkidle"); wait(fd, "window.__pageReady === true")
    fd.click("#runBtn"); fd.wait_for_selector("#out .metrics", timeout=60000)
    said = fd.inner_text("#btMissing"); assert "2 of 25 funds are missing" in said and "EEM, GLD" in said, said
    assert '"noPrices": "EEM GLD"' in fd.inner_text("#out pre.code")
    gone.clear(); gone.add("IEF"); wait(fd, "!document.querySelector('#runBtn').disabled"); fd.click("#runBtn"); fd.wait_for_selector("#btRetry", timeout=60000)
    assert "No prices came back for IEF, which the benchmark needs" in fd.inner_text("#out"), fd.inner_text("#out")
    gone.clear(); fd.click("#btRetry"); fd.wait_for_selector("#out .metrics", timeout=60000); assert not fd.query_selector("#btMissing")
    fd.close()

    # Screening report: a growth-and-drawdown chart drawn from the checked returns, with the holdout shaded and a hover readout.
    page.goto(BASE + "/screen.html", wait_until="networkidle")
    page.click("text=Best of 40 tries"); page.wait_for_selector("#result1 .growth svg", timeout=30000)
    assert page.query_selector("#result1 .growth .g-hold"), "holdout should be shaded on the growth chart"
    page.wait_for_timeout(1200)  # the report scrolls itself into view first
    page.query_selector("#result1 .growth svg").scroll_into_view_if_needed(); page.wait_for_timeout(300)
    bb = page.query_selector("#result1 .growth svg").bounding_box(); page.mouse.move(bb["x"] + bb["width"] * 0.5, bb["y"] + bb["height"] * 0.3); page.wait_for_timeout(200)
    assert "Strategy" in page.inner_text("#result1 .g-read"), "hovering the growth chart should read out values"

    # The chart is drawn at the width it is shown, so its labels never shrink; its axis uses round values; the short tables
    # pair up on wide screens; and the report says how deep the worst fall could have been.
    ax = page.evaluate("[...document.querySelectorAll('#result1 .growth .g-ax')].map((t) => t.textContent)")
    assert "0%" in ax and "+100%" in ax, f"the growth axis should use round values: {ax}"
    pair = page.evaluate("[...document.querySelectorAll('#result1 .pairs > *')].slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().top))")
    assert len(pair) == 2 and pair[0] == pair[1], f"the short report tables should sit side by side on a wide screen: {pair}"
    ddr = page.inner_text("#result1 .ddr")
    assert "As reported" in ddr and "Middle replay" in ddr and "500 replays" in ddr, ddr
    size0 = page.viewport_size; page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(500)
    fit = page.evaluate("(() => { const s = document.querySelector('#result1 .growth svg'); return [s.viewBox.baseVal.width / s.clientWidth, parseFloat(getComputedStyle(s.querySelector('.g-ax')).fontSize), document.documentElement.scrollWidth - innerWidth]; })()")
    assert abs(fit[0] - 1) < 0.02 and fit[1] >= 11 and fit[2] <= 0, f"on a phone the growth chart should be redrawn at its own width: {fit}"
    icon = page.evaluate("(() => { const f = document.querySelector('#mAccount').closest('.fld'), y = (s) => { const r = f.querySelector(s).getBoundingClientRect(); return r.top + r.height / 2; }; return Math.abs(y('label') - y('.i-tip')); })()")
    assert icon < 6, f"the Account size help button should stay on its label's line: {icon}"
    page.set_viewport_size(size0); page.wait_for_timeout(300)

    # Landing hero proof strip: three figures taken from the published records, not typed in.
    page.goto(BASE + "/classic.html", wait_until="networkidle"); wait(page, "window.__landingReady === true")
    wait(page, "document.querySelectorAll('#live b').length === 3", 5000)
    live = page.evaluate("[...document.querySelectorAll('#live b')].map((e) => e.textContent)")
    assert live[0].endswith(" ETFs") and live[1].endswith(" versions") and "\u2013" in live[2], f"hero proof strip: {live}"
    assert page.text_content("#live span") == "Tested on" and len(page.query_selector_all("#live i[aria-hidden=true]")) == 2, "the proof strip is a label, three figures and two decorative dividers"

    # Phone: every page fits without horizontal scrolling; the menu opens.
    page.close()
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.on("pageerror", lambda e: errors.append(str(e)))
    for pg in PAGES:
        m.goto(BASE + pg, wait_until="networkidle")
        over = m.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth")
        assert over <= 1, f"horizontal overflow {over}px on {pg}"
    m.click("#menuBtn"); assert m.is_visible("#nav a[href='/evidence.html']")
    # No horizontal scroll on the landing page at any common width.
    for w in (320, 390, 768, 1024, 1920):
        m.set_viewport_size({"width": w, "height": 900}); m.goto(BASE + "/classic.html", wait_until="networkidle")
        # scroll through so every reveal has run (a revealed card once pushed the page sideways)
        m.evaluate("(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } })()"); m.wait_for_timeout(900)
        over = m.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth")
        assert over <= 1, f"horizontal overflow {over}px on / at {w}px"

    # App header: every control stays inside the bar at laptop and tablet widths (the call to action once fell off at 1024px).
    # The prices chip never reads as a bare "off": tablets say "Prices off", laptops from 1260px "Live prices off".
    chip_text = {768: "Prices off", 900: "Prices off", 1260: "Live prices off", 1280: "Live prices off"}
    for w in (768, 900, 1024, 1100, 1180, 1260, 1280):
        m.set_viewport_size({"width": w, "height": 800}); m.goto(BASE + "/lab.html", wait_until="networkidle")
        spill = m.evaluate("(() => { const bar = document.querySelector('.top-in').getBoundingClientRect(); return Math.max(...[...document.querySelectorAll('.top-right > *')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().right - bar.right)); })()")
        assert spill <= 0, f"header control spills {spill}px out of the bar at {w}px"
        if w in chip_text:
            m.wait_for_function("document.querySelector('#dataChip b').textContent !== '…'")
            got = " ".join(m.inner_text("#dataChip").split())
            assert got == chip_text[w], f"prices chip at {w}px reads {got!r}, expected {chip_text[w]!r}"

    # Laptop width: no table on Overview or Evidence is wider than its card (the verdict column was once scrolled out of sight).
    m.set_viewport_size({"width": 1024, "height": 800})
    for pg in ("/overview.html", "/evidence.html"):
        m.goto(BASE + pg, wait_until="networkidle"); wait(m, "window.__pageReady === true")
        wide = m.evaluate("[...document.querySelectorAll('table')].filter((t) => t.getClientRects().length).map((t) => t.scrollWidth - (t.closest('.tablewrap') || t.parentElement).clientWidth).filter((d) => d > 1)")
        assert not wide, f"a table on {pg} is wider than its card at 1024px: {wide}"

    # In a narrow card a results table keeps every column in view, no word or figure is broken across lines, and screen
    # readers still get rows and headings. Strategies shows the same tables on its Evidence tab.
    for w in (320, 344, 360, 390, 430, 600, 700, 768, 820, 1024):
        m.set_viewport_size({"width": w, "height": 844})
        for pg in ("/evidence.html", "/lab.html"):
            m.goto(BASE + pg, wait_until="networkidle"); wait(m, "window.__pageReady === true")
            if pg == "/lab.html": m.evaluate("document.getElementById('tab-2').click()")
            else: m.evaluate("document.querySelectorAll('.ev-fold[aria-expanded=false]').forEach((b) => b.getClientRects().length && b.click())")  # every row
            bad = m.evaluate("""() => [...document.querySelectorAll('table.fit')].flatMap((t) => { const box = t.closest('.fit-b').getBoundingClientRect(), out = [];
              for (const c of t.querySelectorAll('th, td')) { const r = document.createRange(); r.selectNodeContents(c); const b = r.getBoundingClientRect();
                if (b.width && (b.left < box.left - 1 || b.right > box.right + 1)) out.push(['out of view', c.textContent]); if (c.scrollWidth > c.clientWidth + 1) out.push(['too long for its column', c.textContent]);
                if (!c.getAttribute('role') || !c.parentElement.getAttribute('role')) out.push(['no role', c.textContent]);
                if (/^[−+]?[\\d.]+%?$|^\\d{4}-\\d\\d-\\d\\d$/.test(c.textContent.trim()) && r.getClientRects().length > 1) out.push(['broken over lines', c.textContent]); }
              return t.getAttribute('aria-label') ? out : [...out, ['no name', t.id]]; })""")
            assert not bad and m.evaluate("document.querySelectorAll('table.fit').length") >= 2, f"tables on {pg} at {w}px: {bad[:4]}"

    # The luck card draws the whole curve from the same function as the slider; the dot follows the slider.
    m.set_viewport_size({"width": 1440, "height": 900}); m.goto(BASE + "/classic.html", wait_until="networkidle")
    assert m.query_selector("#luckCurve path.ln"), "luck curve should be drawn"
    cx0 = m.get_attribute("#luckDot", "cx"); m.fill("#luckN", "150"); m.dispatch_event("#luckN", "input")
    assert m.get_attribute("#luckDot", "cx") != cx0, "the dot on the luck curve should follow the slider"
    assert m.query_selector(".mx-conv .out code"), "the file card should show a trade log becoming daily returns"
    # A certificate link without a token explains itself instead of a bare line.
    m.goto(BASE + "/report.html", wait_until="networkidle")
    assert "No certificate in this link" in m.inner_text("#cert") and m.query_selector("#cert a[href='/']")
    # Still layout on a phone: no screen of black under the passage chart.
    m.close()
    r = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    r.goto(BASE + "/classic.html", wait_until="networkidle")
    gap = r.evaluate("(() => { const s = document.querySelector('#tileSec'), k = s.querySelector('.mx-tile-stick'); return s.getBoundingClientRect().height - k.getBoundingClientRect().height; })()")
    assert gap < 40, f"passage section leaves {gap}px of empty space with reduced motion"
    over = r.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    assert over <= 1, f"horizontal overflow {over}px on / with reduced motion"
    # Evidence timeline on a phone: drawn at the card's width (readable text), with a key instead of inner labels.
    r.goto(BASE + "/evidence.html", wait_until="networkidle")
    fit = r.evaluate("(() => { const h = document.querySelector('#timeline'), s = h.querySelector('svg'); return s.getBoundingClientRect().width - h.clientWidth; })()")
    assert fit <= 1, f"evidence timeline is {fit}px wider than its card on a phone"
    assert r.query_selector("#timeline .tl-key"), "phone timeline should show its key"
    # Evidence: a bar of the tests on the page; a jump lands below it and marks the test being read.
    r.click("#evToc a[data-id=zoo]"); r.wait_for_timeout(1800)
    assert r.get_attribute("#evToc a[data-id=zoo]", "aria-current") == "location"
    clear = r.evaluate("document.querySelector('#zoo-h').getBoundingClientRect().top - document.querySelector('#evToc').getBoundingClientRect().bottom")
    assert clear > 0, f"the section heading is {-clear}px under the section bar"
    zw = r.evaluate("(() => { const s = document.querySelector('#zoo svg'); return s.viewBox.baseVal.width / s.getBoundingClientRect().width; })()")
    assert 0.8 < zw < 1.25, f"zoo chart is drawn at {zw:.2f}x its shown width on a phone (text would shrink)"
    sw = r.evaluate("(() => { const s = document.querySelector('#shortcuts svg'); return s.viewBox.baseVal.width / s.getBoundingClientRect().width; })()")
    assert 0.9 < sw < 1.1, f"shortcuts chart is drawn at {sw:.2f}x its shown width on a phone (text would shrink)"

    # Strategies on a phone: the card row fades at its right edge until the end is reached; Sharpe stays in one piece.
    r.goto(BASE + "/lab.html", wait_until="networkidle"); wait(r, "window.__pageReady === true")
    assert "at-end" not in (r.get_attribute("#stratList", "class") or ""), "the card row should show there is more to swipe"
    r.evaluate("(() => { const L = document.querySelector('#stratList'); L.scrollLeft = L.scrollWidth; })()"); r.wait_for_timeout(200)
    assert "at-end" in r.get_attribute("#stratList", "class")
    assert r.inner_text("#stratList .shp").startswith("Sharpe ")

    # Layout shift on a phone: content that arrives after the first paint has its room kept, so nothing jumps.
    r.close()
    c = b.new_page(viewport={"width": 390, "height": 844})
    c.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
    for pg in ("/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"):
        c.goto(BASE + pg, wait_until="networkidle"); c.wait_for_timeout(600)
        shift = c.evaluate("window.__cls")
        assert shift < 0.05, f"layout shift {shift:.3f} on {pg} at 390px"
    # The home page on a phone holds still as it fills in (each of these once pushed the page down): a heading keeps its
    # lines while its words surface, the setup terminal holds its longest step, and the challenge chart and the
    # top-five list are already their finished size before they fill.
    c.goto(BASE + "/classic.html", wait_until="networkidle"); wait(c, "window.__landingReady === true")
    size = lambda sel: c.evaluate(f"document.querySelector('{sel}').offsetHeight")
    chal0, top0, term0 = size("#chalBars"), size("#topList"), size("#termBody")
    assert len(c.query_selector_all("#chalBars .mx-cb")) == 4, "the challenge chart should hold its four columns before the replays run"
    sample = """(async (sel) => { const el = document.querySelector(sel), seen = new Set(); el.scrollIntoView({ block: 'center' });
      for (let i = 0; i < 25; i++) { seen.add(el.offsetHeight); await new Promise((r) => setTimeout(r, 100)); } return [...seen]; })"""
    for sel in ("#saysTitle", "#termBody"):
        seen = c.evaluate(f"{sample}('{sel}')")
        assert len(seen) == 1, f"{sel} changed height as it animated on a phone: {seen}"
    assert size("#termBody") == term0, "the setup terminal should already be the height of its longest step"
    c.evaluate("document.querySelector('#chalBars').scrollIntoView({ block: 'center' })")
    wait(c, "document.querySelector('#chalBars small').textContent.includes('%')")
    assert size("#chalBars") == chal0, f"the challenge chart grew from {chal0}px to {size('#chalBars')}px when it filled"
    c.evaluate("document.querySelector('#runBatch').scrollIntoView({ block: 'center' })")
    wait(c, "!!document.querySelector('#topList li.sum')", 30000)
    assert size("#topList") == top0, f"the top-five list grew from {top0}px to {size('#topList')}px when the run finished"
    # A certificate's footer starts below the fold while the signature is checked, so the certificate never pushes it.
    c.set_viewport_size({"width": 1440, "height": 900}); c.goto(BASE + "/report.html", wait_until="networkidle")
    foot = c.evaluate("document.querySelector('#foot').getBoundingClientRect().top")
    assert foot >= 900, f"the certificate page's footer starts at {foot}px, inside the first screen"
    # Overview on a tablet: the cards below the champion's numbers wait for the record, so its note and the "record is
    # behind" notice never push them down (they once moved about 150px on load).
    c.set_viewport_size({"width": 768, "height": 1024}); c.goto(BASE + "/overview.html", wait_until="networkidle"); wait(c, "window.__pageReady === true")
    c.wait_for_timeout(500)
    assert "waiting" not in (c.get_attribute("#main", "class") or ""), "Overview's lower cards should be shown once the record is in"
    shift = c.evaluate("window.__cls")
    assert shift < 0.01, f"layout shift {shift:.3f} on Overview at 768px"
    # FAQ on a phone: the question has the row (the button is a round sign, its words kept for screen readers), a tap
    # anywhere on the question opens it, and each button is described by its own question. The close follows without
    # a screen of empty space.
    c.set_viewport_size({"width": 390, "height": 844}); c.goto(BASE + "/classic.html", wait_until="networkidle"); wait(c, "window.__landingReady === true")
    c.evaluate("document.querySelector('#faq').scrollIntoView({ block: 'start', behavior: 'instant' })")
    wait(c, "document.querySelector('#faq').classList.contains('in')"); c.wait_for_timeout(900)
    row = c.evaluate("(() => { const h = document.querySelector('#q4'), b = h.nextElementSibling; return { h: h.getBoundingClientRect().width, row: h.parentElement.getBoundingClientRect().width, b: b.getBoundingClientRect().width, name: b.textContent.trim(), desc: b.getAttribute('aria-describedby') }; })()")
    assert row["b"] <= 44 and row["h"] > row["row"] * 0.75, f"the FAQ question should have the row on a phone: {row}"
    assert row["name"].startswith("Show answer") and row["desc"] == "q4", f"FAQ button should say what it does and name its question: {row}"
    bb = c.locator("#q2").bounding_box(); c.mouse.click(bb["x"] + 10, bb["y"] + bb["height"] / 2); c.wait_for_timeout(600)
    assert c.get_attribute("#q2 + .mx-show", "aria-expanded") == "true" and c.is_visible("#a2"), "tapping a question should open its answer"
    gap = c.evaluate("document.querySelector('#final .mx-talk').getBoundingClientRect().top - document.querySelector('.mx-faq-side').getBoundingClientRect().bottom")
    assert gap < 200, f"{gap:.0f}px of empty space before the closing section on a phone"
    c.close()

    # Motion. A chart below the fold holds its marks back until it comes into view, plays its entrance once and ends
    # exactly as drawn, and a redraw (a resize) does not play it again. With reduced motion, or the site's own "Reduce
    # motion" switch, nothing is ever held back, moving between pages is a plain cut instead of a fade, and no light runs
    # around a home-page card as it arrives. Endless loops on the home page pause while their section is off screen.
    HELD = """(scope) => [...document.querySelectorAll(['.ch-line', '.ch-area', '.ch-bar', '.ch-dot', '.ch-slide', '.ch-seg', '.ch-label'].map((s) => `${scope} ${s}`).join(','))]
      .filter((m) => { const s = getComputedStyle(m); return s.opacity === '0' || s.transform.startsWith('matrix(0,') || s.clipPath !== 'none'; }).length"""
    # Also notes whether the old page started a fade, so a failure can say where it was dropped.
    VT = """(() => { const ss = () => { try { return sessionStorage; } catch { return null; } }; // some documents may not use it
      addEventListener('pageswap', (e) => { ss()?.setItem('vtWhy', e.viewTransition ? 'the old page started a fade; the browser dropped it before the new page showed' : 'the old page started no fade'); });
      addEventListener('pagereveal', (e) => { window.__vt = e.viewTransition ? 'fade' : 'cut'; window.__vtWhy = ss()?.getItem('vtWhy') || 'no swap seen'; }); })()"""
    # Counts the arrival lights added to cards, and the places a light is drawn at as it runs.
    RIMS = """() => { const w = window.__rim = { seen: 0, at: new Set() };
      new MutationObserver((ms) => { for (const m of ms) {
        if (m.type === 'childList') { for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches('.rim-run, .rim-glow')) w.seen++; }
        else if (m.target.parentElement?.matches('.rim-run')) w.at.add(m.target.style.transform);
      } }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] }); }"""
    mx = b.new_context(viewport={"width": 1440, "height": 900}); mx.add_init_script(VT)
    m = mx.new_page(); m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(m, "window.__pageReady === true")
    assert m.get_attribute("#zoo .card-b svg", "data-anim") == "" and m.evaluate(HELD, "#zoo") > 0, "the zoo chart, below the fold, should hold its marks until it is seen"
    m.evaluate("document.getElementById('zoo').scrollIntoView({ block: 'start', behavior: 'instant' })")
    wait(m, "document.querySelector('#zoo .card-b svg').dataset.anim === 'done'", 8000)
    assert m.evaluate(HELD, "#zoo") == 0, "the zoo chart should end fully drawn"
    assert m.evaluate("[...document.querySelectorAll('#zoo .ch-slide, #zoo .ch-bar')].every((c) => getComputedStyle(c).transform === 'none')"), "the zoo's marks should end where they are drawn"
    m.set_viewport_size({"width": 520, "height": 900}); m.wait_for_timeout(600)
    assert m.get_attribute("#zoo .card-b svg", "data-anim") == "done" and m.evaluate(HELD, "#zoo") == 0, "a redrawn chart should not play its entrance again"
    m.set_viewport_size({"width": 1440, "height": 900})
    fades = m.evaluate("'CSSViewTransitionRule' in window")
    m.click("header .nav a[href*='overview']"); m.wait_for_url("**/overview.html"); wait(m, "window.__vt !== undefined && window.__pageReady === true")
    if fades: assert m.evaluate("window.__vt") == "fade", f"moving between pages should fade when motion is allowed ({m.evaluate('window.__vtWhy')})"
    wait(m, "!!document.querySelector('#alloc svg')")
    m.evaluate("document.getElementById('alloc').scrollIntoView({ block: 'center', behavior: 'instant' })")
    wait(m, "document.querySelector('#alloc svg').dataset.anim === 'done'", 8000)
    assert m.evaluate(HELD, "#alloc") == 0, "the allocation donut should end fully drawn"
    # A page whose script arrives late, as on a slow connection, still fades in. Chrome reads a page's opt-in to the fade
    # from the styles in place when the parser reaches <body>; ui/early.js, a plain script after verify.css, makes the
    # parser wait for it. Before, such a page was shown with no fade and an error in the console.
    m.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(m, "window.__pageReady === true")
    m.route("**/ui/overview.js", lambda route: (time.sleep(1.2), route.continue_()))
    m.click("header .nav a[href*='overview']"); m.wait_for_url("**/overview.html"); wait(m, "window.__vt !== undefined && window.__pageReady === true", 15000)
    m.unroute("**/ui/overview.js")
    if fades: assert m.evaluate("window.__vt") == "fade", f"a page whose script arrives late should still fade in ({m.evaluate('window.__vtWhy')})"
    m.goto(BASE + "/classic.html", wait_until="networkidle"); wait(m, "window.__landingReady === true")
    rose = "(() => { const a = document.getAnimations().find((x) => x.animationName === 'roseSweep'); return a ? a.playState : 'none'; })()"
    wait(m, "document.getElementById('final').hasAttribute('data-off')")
    assert m.evaluate(rose) == "paused", f"the closing compass rose should rest while off screen, not {m.evaluate(rose)}"
    m.evaluate("document.getElementById('final').scrollIntoView({ behavior: 'instant' })")
    wait(m, f"{rose} === 'running'", 5000)
    mx.close()
    for name, kw, calm in (("reduced motion", {"reduced_motion": "reduce"}, False), ("the Reduce motion switch", {}, True)):
        cx = b.new_context(viewport={"width": 1440, "height": 900}, **kw); cx.add_init_script(VT)
        if calm: cx.add_init_script("localStorage.setItem('compass-settings-v1', JSON.stringify({ calm: true }))")
        q = cx.new_page(); q.on("pageerror", lambda e: errors.append(str(e)))
        q.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(q, "window.__pageReady === true")
        assert q.evaluate(HELD, "body") == 0, f"with {name} no chart mark should ever be held back"
        q.click("header .nav a[href*='overview']"); q.wait_for_url("**/overview.html"); wait(q, "window.__vt !== undefined && window.__pageReady === true")
        assert q.evaluate("window.__vt") == "cut", f"with {name} moving between pages should be a plain cut"
        assert q.evaluate(HELD, "body") == 0, f"with {name} the Overview charts should be drawn at once"
        if calm:  # the switch holds from the first frame, even before (here: without) the page's own script
            q.route("**/ui/landing.js", lambda route: route.abort())
            q.goto(BASE + "/classic.html", wait_until="load"); q.wait_for_timeout(300)
            early = q.evaluate("({ calm: document.documentElement.classList.contains('calm'), shown: getComputedStyle(document.querySelector('.rv')).opacity })")
            assert early == {"calm": True, "shown": "1"}, f"the Reduce motion switch should hold before the page's script runs: {early}"
            q.unroute("**/ui/landing.js")
        q.goto(BASE + "/classic.html", wait_until="networkidle"); wait(q, "window.__landingReady === true"); q.evaluate(RIMS)
        for y in range(0, q.evaluate("document.documentElement.scrollHeight"), 600): q.evaluate(f"scrollTo(0, {y})"); q.wait_for_timeout(60)
        q.wait_for_timeout(1000)
        assert q.evaluate("window.__rim.seen") == 0, f"with {name} no light should run around a card as it arrives"
        cx.close()

    # Explanations, names, headings and fields. An explanation opens in a bubble that no box can cut off (Overview's
    # metrics grid clips its content, and a bubble drawn inside it showed only a sliver): a hover shows all of it on
    # screen and leaving closes it; on a phone a tap opens it inside the screen and a tap elsewhere closes it. While a
    # badge's reason shows, it describes the badge. Long bar-chart names wrap instead of being cut, no heading ends on
    # a lone word, and on a phone no field has text small enough to make an iPhone zoom into it. On a phone Overview's
    # exposure bars sit beneath their names and get the card's width.
    READY = "window.__pageReady === true || window.__landingReady === true || window.__verifyReady === true"
    TIP = "(() => { const t = document.getElementById('tipbox'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight, text: t.textContent }; })()"
    LONE = """[...document.querySelectorAll('h1, h2, h3, h4')].filter((h) => h.getBoundingClientRect().height > 0).filter((h) => {
      const cs = getComputedStyle(h), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, ends = [];
      const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n;
      while ((n = tw.nextNode())) for (const m of n.data.matchAll(/\\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const rs = r.getClientRects(); if (rs.length) ends.push(rs[rs.length - 1].bottom); }
      if (ends.length < 3 || Math.round(h.getBoundingClientRect().height / lh) < 2) return false;
      const last = ends[ends.length - 1]; return ends.filter((e) => Math.abs(e - last) < lh / 2).length === 1;
    }).map((h) => h.textContent.trim())"""
    tx = b.new_context(viewport={"width": 1440, "height": 900}); t = tx.new_page(); t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(BASE + "/overview.html", wait_until="networkidle"); wait(t, READY)
    i = t.locator("#perf button.i-tip").nth(1); i.hover(); t.wait_for_timeout(200)
    box = t.evaluate(TIP)
    assert box and box["text"] == i.get_attribute("data-tip"), f"hovering an explanation should show it: {box}"
    assert box["l"] >= 0 and box["r"] <= box["w"] and box["t"] >= 0 and box["b"] <= box["h"], f"the explanation should be wholly on screen: {box}"
    t.mouse.move(5, 5); t.wait_for_timeout(150)
    assert t.evaluate(TIP) is None, "moving away should close the explanation"
    t.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(t, READY)
    cut = t.evaluate("[...document.querySelectorAll('.hb .lbl')].filter((l) => l.scrollWidth > l.clientWidth + 1 || l.scrollHeight > l.clientHeight + 1).map((l) => l.textContent)")
    assert not cut, f"bar-chart names should not be cut off: {cut}"
    bd = t.locator(".badge[data-tip]").first; bd.scroll_into_view_if_needed(); bd.hover(); t.wait_for_timeout(200)
    assert t.evaluate(TIP) and bd.get_attribute("aria-describedby") == "tipbox", "a badge's reason should show, and describe the badge"
    tx.close()
    ph = b.new_context(**p.devices["iPhone 13"]); f = ph.new_page(); f.on("pageerror", lambda e: errors.append(str(e)))
    f.goto(BASE + "/overview.html", wait_until="networkidle"); wait(f, READY)
    f.locator("#perf button.i-tip").nth(2).tap(); f.wait_for_timeout(200)
    box = f.evaluate(TIP)
    assert box and box["l"] >= 0 and box["r"] <= box["w"], f"on a phone a tapped explanation should open inside the screen: {box}"
    f.locator("h1").first.tap(); f.wait_for_timeout(200)
    assert f.evaluate(TIP) is None, "a tap elsewhere should close the explanation"
    tracks = f.evaluate("[...document.querySelectorAll('#exposure .hb .track')].map((t) => Math.round(t.getBoundingClientRect().width))")
    assert tracks and min(tracks) >= 200, f"on a phone Overview's exposure bars should get the card's width, not {tracks}px"
    for pg in ("/screen.html", "/evidence.html", "/backtest.html"):
        f.goto(BASE + pg, wait_until="networkidle"); wait(f, READY)
        lone = f.evaluate(LONE)
        assert not lone, f"headings on {pg} should not end on a lone word: {lone}"
        small = f.evaluate("[...document.querySelectorAll('input:not([type=hidden], [type=checkbox], [type=radio], [type=range], [type=file]), select, textarea')].filter((e) => e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.name || e.id)")
        assert not small, f"on a phone these fields on {pg} would make an iPhone zoom in: {small}"
    ph.close()

    # Cards. As a feature or case card arrives, a light runs once around its edge, in two small layers that are removed
    # afterwards. Pointing at a card raises its heading and text above its face. Pressing a slider inside a card holds the
    # card still, neither leaning nor pressing in, so the slider stays under the pointer, and the card follows the
    # pointer again once it is let go. Keyboard focus inside a card lights its rim without leaning it. Lift and lean
    # follow a spring in real time, so a card lifts and settles as fast on a 144 Hz screen as at 60 Hz (checked below;
    # they used to move a fixed share each frame, which made them two to three times as fast at 144 Hz).
    PROP = "document.querySelector('.mx-f:has(#cTarget)')"
    LIFT = """() => { const el = document.querySelector('.mx-f:has(#cTarget)'), tr = window.__lift = { t: [], v: [], enter: 0, leave: 0, rest: 0 };
      new MutationObserver(() => { const now = performance.now(); tr.t.push(now); tr.v.push(parseFloat(el.style.getPropertyValue('--lift')) || 0);
        if (tr.leave && !tr.rest && !el.classList.contains('tilting')) tr.rest = now; }).observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
      el.addEventListener('pointermove', () => { tr.enter ||= performance.now(); }); el.addEventListener('pointerleave', () => { tr.leave ||= performance.now(); });
      const r = el.getBoundingClientRect(); return [r.x + r.width * 0.3, r.y + 24]; }"""
    LIFTED = "(() => { const tr = window.__lift, i = tr.v.findIndex((v) => v >= 0.9); return { rise: i < 0 ? 0 : tr.t[i] - tr.enter, rest: tr.rest ? tr.rest - tr.leave : 0 }; })()"

    def card_lift(pg):
        """Milliseconds for the prop card to reach 90% of its lift once pointed at, and to come to rest once left."""
        pg.mouse.move(5, 5)
        pg.evaluate(f"{PROP}.scrollIntoView({{ block: 'center', behavior: 'instant' }})")
        wait(pg, f"{PROP}.classList.contains('in') && window.__rims() === 0", 8000); pg.wait_for_timeout(300)
        x, y = pg.evaluate(LIFT)
        pg.mouse.move(x, y); pg.wait_for_timeout(900)
        pg.mouse.move(5, 5); wait(pg, "window.__lift.rest > 0", 3000)
        return pg.evaluate(LIFTED)

    cc = b.new_context(viewport={"width": 1440, "height": 900}); cp = cc.new_page(); cp.on("pageerror", lambda e: errors.append(str(e)))
    cp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(cp, "window.__landingReady === true")
    cp.mouse.move(5, 5); cp.evaluate(RIMS)
    cp.evaluate("document.querySelector('.mx-feats').scrollIntoView({ block: 'center', behavior: 'instant' })")
    wait(cp, "window.__rim.seen > 0", 5000)
    wait(cp, "window.__rims() === 0 && !document.querySelector('.rim-run, .rim-glow')", 8000)
    assert cp.evaluate("window.__rim.at.size") >= 10, f"the arrival light should run along the edge, not stand still: {cp.evaluate('window.__rim.at.size')} places"
    hx = cp.evaluate(f"(() => {{ const r = {PROP}.querySelector('h3').getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2]; }})()")
    cp.mouse.move(hx[0], hx[1], steps=3); cp.wait_for_timeout(900)
    z = cp.evaluate(f"(() => {{ const k = {PROP}, z = (e) => parseFloat(getComputedStyle(e).translate.split(' ')[2] || 0); return {{ on: k.classList.contains('tilting'), h3: z(k.querySelector('h3')), text: z(k.querySelector('h3 + *')) }}; }})()")
    assert z["on"] and z["h3"] > z["text"] > 0, f"a card that is pointed at should raise its heading above its text, and its text above its face: {z}"
    SL = "(() => ({ tf: document.querySelector('.mx-f:has(#cTarget)').style.transform, v: +document.getElementById('cTarget').value }))()"
    sx = cp.evaluate("(() => { const r = document.getElementById('cTarget').getBoundingClientRect(); return [r.x + r.width * 0.375, r.y + r.height / 2]; })()")
    cp.mouse.move(sx[0], sx[1], steps=3); cp.wait_for_timeout(900)
    s0 = cp.evaluate(SL); cp.mouse.down(); cp.wait_for_timeout(300); s1 = cp.evaluate(SL)
    cp.mouse.move(sx[0] + 90, sx[1] + 30, steps=6); cp.wait_for_timeout(500); s2 = cp.evaluate(SL); cp.mouse.up()
    assert s2["v"] > s1["v"], f"dragging the slider should move it: {s1} -> {s2}"
    assert s0["tf"] and s1["tf"] == s0["tf"] and s2["tf"] == s0["tf"], f"a card should hold still while a slider in it is pressed and dragged: {s0['tf']} / {s1['tf']} / {s2['tf']}"
    cp.mouse.move(hx[0], hx[1], steps=3); cp.wait_for_timeout(600)
    assert cp.evaluate(SL)["tf"] != s0["tf"], "once the slider is let go the card should follow the pointer again"
    cp.mouse.move(5, 5); wait(cp, f"!{PROP}.classList.contains('tilting')", 3000)
    cp.focus("#cTarget"); cp.keyboard.press("Tab"); cp.wait_for_timeout(500)
    kf = cp.evaluate(f"(() => {{ const k = {PROP}; return {{ inside: k.contains(document.activeElement), rim: +getComputedStyle(k, '::after').opacity, lean: k.style.transform }}; }})()")
    assert kf["inside"] and kf["rim"] > 0.3 and kf["lean"] == "", f"keyboard focus inside a card should light its rim without leaning it: {kf}"
    cp.evaluate("document.activeElement.blur()")
    lift60 = card_lift(cp)
    cc.close()

    # The home page's animations on a fast screen, and what it tells a screen reader. With frames arriving 144 times a
    # second, the "lucky pick" film and the research marquee keep the speed they have at 60 Hz (both used to move a
    # fixed step per frame, so a 144 Hz screen ran them 2.4 times as fast). The film copies its grey walks from a layer
    # drawn once: up to "now" they are there, and after it nothing is drawn. Scrolling through the page, film playing
    # and demo cards filling themselves in, changes no live region (it used to make about sixty announcements); a card
    # speaks once it is used. The characters behind the headline are drawn.
    HZ144 = """(() => { let n = 0; const q = new Map(); window.__frames = 0;
      window.requestAnimationFrame = (cb) => { const i = ++n; q.set(i, setTimeout(() => { q.delete(i); window.__frames++; cb(performance.now()); }, 1000 / 144)); return i; };
      window.cancelAnimationFrame = (i) => { clearTimeout(q.get(i)); q.delete(i); }; })()"""
    SPEED = """(what) => new Promise((res) => setTimeout(() => {
      const film = what === 'film', s = document.getElementById('filmScrub'), o = [...document.querySelectorAll('#mqTrack .mx-q:not([aria-hidden])')];
      const read = () => (film ? +s.value : window.__marquee.pos()), W = film ? Infinity : o.at(-1).offsetLeft + o.at(-1).offsetWidth + 16 - o[0].offsetLeft;
      const v0 = read(), f0 = window.__frames, t0 = performance.now();
      setTimeout(() => { const t = (performance.now() - t0) / 1000; let d = read() - v0; if (d < 0) d += W; res({ speed: d / t, fps: (window.__frames - f0) / t }); }, 1000);
    }, 300))"""
    LIVE = """addEventListener('DOMContentLoaded', () => { window.__live = {}; const live = (x) => { for (let e = x.nodeType === 1 ? x : x.parentElement; e; e = e.parentElement) {
        const v = e.getAttribute('aria-live'); if (v) return v !== 'off' && e; if (e.matches('output, [role=status], [role=log], [role=alert]')) return e; } return null; };
      new MutationObserver((ms) => { for (const m of ms) { const r = live(m.target); if (r) window.__live[r.id || r.tagName] = (window.__live[r.id || r.tagName] || 0) + 1; } })
        .observe(document.body, { subtree: true, childList: true, characterData: true }); });"""
    FILM = """() => { const c = document.getElementById('film'), d = c.getContext('2d'), k = c.width / c.clientWidth, w = c.clientWidth, h = c.clientHeight, X = (i) => 36 + i / 259 * (w - 72);
      const lit = (x0, x1) => { const im = d.getImageData(Math.round(x0 * k), Math.round(50 * k), Math.round((x1 - x0) * k), Math.round((h - 100) * k)).data; let n = 0; for (let i = 3; i < im.length; i += 4) if (im[i] > 8) n++; return n; };
      return { drawn: lit(X(0) + 4, X(100) - 4), ahead: lit(X(100) + 20, X(170) - 4) }; }"""
    SCRUB = "(v) => { const s = document.getElementById('filmScrub'); s.value = String(v); s.dispatchEvent(new Event('input')); }"
    hz = b.new_context(viewport={"width": 1440, "height": 900}); hz.add_init_script(HZ144); hz.add_init_script(LIVE)
    hp = hz.new_page(); hp.on("pageerror", lambda e: errors.append(str(e)))
    hp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(hp, "window.__landingReady === true")
    lit = hp.evaluate("(() => { const c = document.getElementById('field'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; })()")
    assert lit > 2000, f"the characters behind the headline should be drawn: {lit} lit pixels"
    hp.mouse.move(5, 5)
    for y in range(0, hp.evaluate("document.documentElement.scrollHeight"), 450): hp.evaluate(f"scrollTo(0, {y})"); hp.wait_for_timeout(150)
    hp.evaluate("document.getElementById('film').scrollIntoView({ block: 'center', behavior: 'instant' })")
    wait(hp, "document.getElementById('filmScrub').value !== '0'", 5000); hp.wait_for_timeout(1500)
    assert hp.evaluate("window.__live") == {}, f"scrolling through the page should not make a screen reader speak: {hp.evaluate('window.__live')}"
    hp.locator("#runBatch").click(); wait(hp, "!!document.querySelector('#topList li.sum') && !document.querySelector('#runBatch').disabled", 15000)
    assert hp.get_attribute("#topList", "aria-live") == "polite" and hp.evaluate("window.__live.topList") > 0, f"a run someone asked for should be announced: {hp.evaluate('window.__live')}"
    hp.evaluate("document.getElementById('film').scrollIntoView({ block: 'center', behavior: 'instant' })")
    hp.evaluate(SCRUB, 0); hp.click("#filmToggle")  # back to day 0 (which pauses it), then play
    film = hp.evaluate(SPEED, "film")
    assert 40 <= film["speed"] <= 110, f"the film should advance about 78 days a second on any screen, not {film['speed']:.0f} ({film['fps']:.0f} animation callbacks a second)"
    hp.evaluate(SCRUB, 100); hp.wait_for_timeout(200)
    fl = hp.evaluate(FILM)
    assert fl["drawn"] > 500 and fl["ahead"] == 0, f"the film should show the walks up to now and nothing after it: {fl}"
    hp.evaluate("document.getElementById('marquee').scrollIntoView({ block: 'center', behavior: 'instant' })")
    mq = hp.evaluate(SPEED, "marquee")
    assert 12 <= mq["speed"] <= 34, f"the marquee should move about 24 pixels a second on any screen, not {mq['speed']:.0f} ({mq['fps']:.0f} animation callbacks a second)"
    lift144 = card_lift(hp)
    for k, lo, hi in (("rise", 40, 400), ("rest", 200, 1500)):
        assert lo <= lift60[k] <= hi and 0.7 <= lift144[k] / lift60[k] <= 1.4, f"a card should lift and settle as fast at 144 Hz as at 60 Hz ({k}, ms): {lift60} / {lift144}"
    hz.close()

    # On a phone (a touch screen: no hover, so no tilt):
    # - a results card's arrival light runs around its edge, and the card keeps its size while it runs. Without the tilt
    #   the light's two layers once sat in the card's column: each card grew by a line and shrank back, which moved the
    #   page (0.18 of layout shift), and the light showed as a blur outside the cards;
    # - "How it works" shows all four samples (the fourth was hidden past the edge of a row that scrolled sideways);
    # - Screening's field explanations and the header's prices chip open with a tap (a title shows on hover only), and
    #   each field keeps its own name.
    tc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    tc.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
    tp = tc.new_page(); tp.on("pageerror", lambda e: errors.append(str(e)))
    tp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(tp, "window.__landingReady === true")
    assert tp.evaluate("matchMedia('(pointer: coarse)').matches"), "the phone should have a touch pointer"
    tp.evaluate(RIMS)
    tp.evaluate("document.getElementById('cases').scrollIntoView({ block: 'start', behavior: 'instant' })")
    cls0 = tp.evaluate("window.__cls")
    runs = tp.evaluate("""(async () => { const cards = [...document.querySelectorAll('#cases .mx-case')], seen = cards.map(() => new Set()), pos = new Set();
      for (let i = 0; i < 50; i++) { cards.forEach((c, k) => seen[k].add(c.offsetHeight)); document.querySelectorAll('#cases .rim-run').forEach((r) => pos.add(getComputedStyle(r).position));
        await new Promise((r) => setTimeout(r, 50)); } return { heights: seen.map((s) => [...s]), pos: [...pos] }; })()""")
    lit = tp.evaluate("[window.__rim.seen, window.__rim.at.size]")
    assert lit[0] > 0 and lit[1] >= 10, f"on a phone a results card's arrival light should run along its edge (lights, places): {lit}"
    assert runs["pos"] == ["absolute"] and all(len(h) == 1 for h in runs["heights"]), f"a card should keep its size while its light runs on a phone: {runs}"
    shift = tp.evaluate("window.__cls") - cls0
    assert shift < 0.005, f"the results cards moved the page by {shift:.3f} as they arrived on a phone"
    tp.evaluate("document.getElementById('howPick').scrollIntoView({ block: 'center', behavior: 'instant' })"); tp.wait_for_timeout(300)
    pick = tp.evaluate("""(() => { const p = document.getElementById('howPick'), r = p.getBoundingClientRect(), bs = [...p.querySelectorAll('button')];
      return { n: bs.length, over: p.scrollWidth - p.clientWidth, low: Math.min(...bs.map((b) => b.getBoundingClientRect().height)),
        out: bs.filter((b) => { const q = b.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1 || q.right > innerWidth; }).map((b) => b.textContent) }; })()""")
    assert pick["n"] == 4 and pick["over"] <= 0 and not pick["out"] and pick["low"] >= 32, f"all four samples should show on a phone, each easy to tap: {pick}"
    tp.locator("#howPick [data-s='martingale']").tap()
    wait(tp, "document.querySelector(\"#howPick [data-s='martingale']\").getAttribute('aria-pressed') === 'true'", 5000)
    tp.goto(BASE + "/screen.html", wait_until="networkidle"); wait(tp, "window.__verifyReady === true || window.__pageReady === true")
    assert not tp.query_selector_all(".meta [title]"), "a field's explanation should not live in a title, which a touch screen never shows"
    assert tp.evaluate("document.querySelectorAll('.meta .fld .i-tip[data-tip]').length") == 7, "each explained field on Screening should have its i"
    assert tp.get_by_role("spinbutton", name="Versions tried", exact=True).count() == 1, "a field should keep its own name, without its explanation"
    tp.evaluate("document.getElementById('mTrials').scrollIntoView({ block: 'center', behavior: 'instant' })"); tp.wait_for_timeout(200)
    tp.locator(".fld:has(#mTrials) .i-tip").tap(); tp.wait_for_timeout(200)
    tip = tp.evaluate("(() => { const t = document.getElementById('tipbox'), r = t.getBoundingClientRect(); return { open: !t.hidden, text: t.textContent, inside: r.left >= 0 && r.right <= innerWidth }; })()")
    assert tip["open"] and tip["text"].startswith("Every version you backtested") and tip["inside"], f"a tap on a field's i should open its explanation on screen: {tip}"
    tp.goto(BASE + "/lab.html", wait_until="networkidle"); wait(tp, "window.__pageReady === true")
    wait(tp, "document.querySelector('#dataChip b').textContent !== '…'")
    chip = tp.get_by_role("button", name="Live prices off", exact=True)
    assert chip.count() == 1, "the prices chip should be a button named for what it shows, even where only its dot shows"
    chip.tap(); tp.wait_for_timeout(200)
    tip = tp.evaluate("(() => { const t = document.getElementById('tipbox'); return { open: !t.hidden, text: t.textContent }; })()")
    assert tip["open"] and tip["text"].startswith("No market data on this site") and ".env" not in tip["text"], f"a tap on the prices chip should explain it in the site's own words: {tip}"
    tc.close()

    # Touch screens, part two: what you read with a finger.
    # - Backtest's charts and Screening's growth chart show a date's values on a tap or a sideways slide of a finger,
    #   and the reading stays once it lifts, so Backtest's other charts can be scrolled to at the same date. A swipe up
    #   or down still scrolls and leaves the reading as it was; a tap elsewhere clears it. Before, Backtest's charts
    #   took the slide for a scroll and showed nothing, and Screening's reading cleared as soon as the finger lifted.
    #   Their hints, and Evidence's and Screening's "click" hints, say what to do on a touch screen.
    # - Screening's outcome cloud keeps turning after a swipe across it (it stopped for good once a swipe became a
    #   scroll, waiting for a lift that never came).
    # - Names in tables answer a tap anywhere in their cell, and a card's link, the legal links, the GitHub address and
    #   the evidence links 12 px above and below their text.
    # - Evidence's section bar fades where more links continue, instead of cutting a name off at the screen's edge.
    # And on a wide screen, notes and readings stop at about 100 characters a line (they ran to 140).
    gc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    g = gc.new_page(); g.on("pageerror", lambda e: errors.append(str(e))); cdp = gc.new_cdp_session(g)
    def finger(sel, fx=0.3, dx=0, dy=0, steps=12):
        r = g.evaluate(f"(() => {{ const r = document.querySelector({sel!r}).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }})()")
        x, y = r[0] + r[2] * fx, r[1] + r[3] * 0.5
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for k in range(1, steps + 1):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * k / steps, "y": y + dy * k / steps}]}); g.wait_for_timeout(16)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); g.wait_for_timeout(300)
    DATES = "[...document.querySelectorAll('.chart-legend')].map((l) => { const t = (l.querySelector('span:first-child b') || {}).textContent || ''; return /^\\d{4}-\\d{2}-\\d{2}$/.test(t) ? t : null; })"
    g.goto(BASE + "/backtest.html", wait_until="networkidle"); wait(g, "window.__pageReady === true")
    g.locator("#emptyRun").tap(); wait(g, "document.querySelectorAll('.chart-legend').length >= 3", 60000); g.wait_for_timeout(500)
    hint = g.evaluate("[...document.querySelectorAll('.card-h .small-note')].map((s) => s.textContent).join(' | ')")
    assert "Tap or slide along any chart" in hint and "Hover" not in hint, f"Backtest's chart hint should say what to do with a finger: {hint}"
    g.evaluate("document.getElementById('cEq').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(300)
    rest = g.evaluate(DATES)
    finger("#cEq svg", 0.3, dx=120)
    slid = g.evaluate(DATES)
    assert all(d is None for d in rest) and slid[0] and len(set(slid)) == 1, f"a finger sliding along a Backtest chart should show one date in every chart, and keep it once it lifts: {rest} -> {slid}"
    y0 = g.evaluate("scrollY"); finger("#cEq svg", 0.6, dy=-220)
    assert g.evaluate("scrollY") > y0 + 60 and g.evaluate(DATES) == slid, f"a swipe up a chart should scroll the page and keep the reading: {y0} -> {g.evaluate('scrollY')}, {g.evaluate(DATES)}"
    g.locator("h1").tap(); g.wait_for_timeout(200)
    assert all(d is None for d in g.evaluate(DATES)), "a tap outside the charts should put them back at rest"
    g.goto(BASE + "/screen.html", wait_until="networkidle"); wait(g, "window.__verifyReady === true")
    g.locator("button.chip[data-sample=honest]").tap(); wait(g, "!!document.querySelector('.growth svg')", 30000)
    g.evaluate("document.querySelector('.growth svg').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(300)
    assert g.text_content(".g-hint") == "Tap or slide for any day.", f"Screening's chart hint should say what to do with a finger: {g.text_content('.g-hint')}"
    finger(".growth svg", 0.4, dx=100)
    read = g.text_content(".g-read")
    assert re.match(r"\d{1,2} [A-Z][a-z]{2,3} \d{4}", read) and "Strategy" in read, f"Screening's growth chart should keep its reading once the finger lifts: {read!r}"
    SIG = "(() => { const d = document.getElementById('cloud').toDataURL(); let h = 0; for (let i = 0; i < d.length; i += 5) h = (h * 31 + d.charCodeAt(i)) | 0; return h; })()"
    g.evaluate("document.getElementById('cloud').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(400)
    finger("#cloud", 0.5, dy=-150); g.wait_for_timeout(150)
    s1 = g.evaluate(SIG); g.wait_for_timeout(600); s2 = g.evaluate(SIG)
    assert s1 != s2, "the outcome cloud should keep turning after a swipe across it"
    g.evaluate("document.getElementById('cloud').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(300)
    chk = g.evaluate("(() => { const l = document.querySelector('.meta .chk'), i = l.querySelector('input'); return [l.getBoundingClientRect().height, i.getBoundingClientRect().width]; })()")
    assert chk[0] >= 32 and chk[1] >= 18, f"the 'Live or forward-tracked' box should be easy to tap: {chk}"
    # A link answers a tap at points around it; `cell` also tries the far end of its table cell.
    REACH = """([sel, dy, cell]) => [...document.querySelectorAll(sel)].map((a) => { a.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = a.getBoundingClientRect(), y = r.top + r.height / 2, x = r.left + Math.min(8, r.width / 2);
      const hit = (px, py) => { const e = document.elementFromPoint(px, py); return !!e && (e === a || a.contains(e)); };
      const out = [hit(x, y - dy), hit(x, y + dy)]; if (cell) { const c = a.closest('td').getBoundingClientRect(); out.push(hit(c.right - 4, y)); }
      return { t: a.textContent.trim().slice(0, 20), h: Math.round(r.height), ok: out.every(Boolean), out }; })"""
    def reach(sel, dy, cell=False):
        rows = g.evaluate(REACH, [sel, dy, cell]); bad = [x for x in rows if not x["ok"]]
        assert rows and not bad, f"on a phone these should answer a tap around them ({sel}): {bad or rows}"
    g.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(g, "window.__pageReady === true")
    MASK = "(() => { const r = document.querySelector('#evToc .ev-toc-in'), s = getComputedStyle(r); return { l: r.classList.contains('more-l'), r: r.classList.contains('more-r'), mask: (s.maskImage || s.webkitMaskImage) !== 'none', over: r.scrollWidth > r.clientWidth }; })()"
    top = g.evaluate(MASK)
    assert top == {"l": False, "r": True, "mask": True, "over": True}, f"at the start, Evidence's section bar should fade only on the right: {top}"
    g.evaluate("document.getElementById('zoo').scrollIntoView({ block: 'start', behavior: 'instant' })"); g.wait_for_timeout(900)
    mid = g.evaluate(MASK)
    assert mid["l"] and mid["r"] and mid["mask"], f"in the middle, the section bar should fade on both sides: {mid}"
    g.evaluate("scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })"); g.wait_for_timeout(900)
    end = g.evaluate(MASK)
    assert end["l"] and not end["r"], f"at the end, the section bar should fade only on the left: {end}"
    g.locator("#paper [data-fold=books]").tap()
    reach("#paper table.cardtable td:first-child > a", 11, cell=True)
    g.evaluate("document.querySelector('#crosscheck .hb.btnrow').scrollIntoView({ block: 'center', behavior: 'instant' })"); g.wait_for_timeout(200)
    g.locator("#crosscheck .hb.btnrow").first.tap(); g.wait_for_timeout(300)
    reach(".ev-go a", 11)
    g.goto(BASE + "/overview.html", wait_until="networkidle"); wait(g, "window.__pageReady === true")
    reach("#glance td:first-child > a", 11, cell=True)
    g.goto(BASE + "/classic.html", wait_until="networkidle"); wait(g, "window.__landingReady === true")
    reach(".mx-link", 11); reach(".mx-mail a", 11); reach(".mx-legal a", 11)
    gc.close()
    wc = b.new_context(viewport={"width": 1440, "height": 900}); w = wc.new_page(); w.on("pageerror", lambda e: errors.append(str(e)))
    CPL = """(sel) => [...document.querySelectorAll(sel)].map((p) => { const r = p.getBoundingClientRect(), s = getComputedStyle(p), lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.55;
      const lines = Math.round(r.height / lh); return lines >= 2 ? Math.round(p.textContent.trim().length / lines) : 0; })"""
    for path, sel in (("/evidence.html", "main .notice > p, main p.small-note"), ("/overview.html", "main .notice > p"), ("/screen.html", "#batch p.muted, #track p.muted"), ("/privacy.html", ".doc p")):
        w.goto(BASE + path, wait_until="networkidle"); w.wait_for_timeout(600)
        H = w.evaluate("document.documentElement.scrollHeight")
        for y in range(0, H, 900): w.evaluate(f"scrollTo({{ top: {y}, behavior: 'instant' }})"); w.wait_for_timeout(60)
        w.wait_for_timeout(400)
        cpl = w.evaluate(CPL, sel)
        assert cpl and max(cpl) <= 108, f"on a wide screen a note on {path} should hold about 100 characters a line at most: {sorted(cpl)[-5:]}"
    w.goto(BASE + "/evidence.html", wait_until="networkidle"); w.wait_for_timeout(500)
    wide = w.evaluate("(() => { const r = document.querySelector('#evToc .ev-toc-in'); return [r.classList.contains('more-l'), r.classList.contains('more-r'), r.scrollWidth - r.clientWidth]; })()")
    assert wide == [False, False, 0], f"on a wide screen the whole section bar shows, with no fade: {wide}"
    wc.close()
    # With the site's Reduce motion switch on, the section bar jumps to the test being read instead of sliding there.
    kc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    kc.add_init_script("localStorage.setItem('compass-settings-v1', JSON.stringify({ calm: true }))")
    k = kc.new_page(); k.on("pageerror", lambda e: errors.append(str(e)))
    k.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(k, "window.__pageReady === true")
    x1 = k.evaluate("""(async () => { const a = document.querySelector('#evToc a[data-id=zoo]'), row = document.querySelector('#evToc .ev-toc-in');
      document.getElementById('zoo').scrollIntoView({ block: 'start', behavior: 'instant' });
      for (let i = 0; i < 120 && !a.hasAttribute('aria-current'); i++) await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => setTimeout(r, 0)); return row.scrollLeft; })()""")
    k.wait_for_timeout(700); x2 = k.evaluate("document.querySelector('#evToc .ev-toc-in').scrollLeft")
    assert x1 > 0 and abs(x1 - x2) < 1, f"with Reduce motion on, the section bar should jump to the test being read, not slide: {x1} -> {x2}"
    kc.close()

    # The phone menu behaves like a menu: a tap outside it or Escape closes it; opened from the keyboard it takes focus
    # (its links come before the button, so Tab would skip them); focus leaving it closes it; on a phone turned on its
    # side it scrolls inside itself; and the Compass name answers a tap above and below it.
    mc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = mc.new_page(); mp.on("pageerror", lambda e: errors.append(str(e)))
    mp.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(mp, "window.__pageReady === true")
    is_open = "document.querySelector('#nav').classList.contains('open') && document.querySelector('#menuBtn').getAttribute('aria-expanded') === 'true'"
    is_shut = "!document.querySelector('#nav').classList.contains('open') && document.querySelector('#menuBtn').getAttribute('aria-expanded') === 'false'"
    mp.tap("#menuBtn"); mp.wait_for_timeout(100)
    assert mp.evaluate(is_open), "a tap on the menu button should open the menu"
    mp.touchscreen.tap(195, mp.evaluate("document.querySelector('#nav').getBoundingClientRect().bottom") + 100); mp.wait_for_timeout(100)
    assert mp.evaluate(is_shut), "a tap outside the menu should close it"
    mp.focus("#menuBtn"); mp.keyboard.press("Enter"); mp.wait_for_timeout(100)
    assert mp.evaluate(is_open) and mp.evaluate("document.activeElement === document.querySelector('#nav a')"), "opened from the keyboard, the menu should move focus to its first link"
    mp.keyboard.press("Escape"); mp.wait_for_timeout(100)
    assert mp.evaluate(is_shut) and mp.evaluate("document.activeElement.id") == "menuBtn", "Escape should close the menu and give focus back to its button"
    mp.keyboard.press("Enter"); mp.wait_for_timeout(100); mp.keyboard.press("Shift+Tab"); mp.wait_for_timeout(100)
    assert mp.evaluate(is_shut), "moving focus out of the menu should close it"
    reach = mp.evaluate("""(() => { const a = document.querySelector('.top a.brand'), r = a.getBoundingClientRect(), x = r.left + r.width / 2;
      return [r.top - 11, r.bottom + 11].map((y) => !!document.elementFromPoint(x, y)?.closest('a.brand')); })()""")
    assert reach == [True, True], f"on a touch screen the Compass name should answer a tap 11 px above and below it: {reach}"
    mc.close()
    lc = b.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    lp = lc.new_page(); lp.on("pageerror", lambda e: errors.append(str(e)))
    lp.goto(BASE + "/overview.html", wait_until="networkidle"); lp.tap("#menuBtn"); lp.wait_for_timeout(400)
    fit = lp.evaluate("""(() => { const n = document.querySelector('#nav'); n.scrollTop = n.scrollHeight;
      return [n.getBoundingClientRect().bottom <= innerHeight, [...n.querySelectorAll('a')].at(-1).getBoundingClientRect().bottom <= innerHeight]; })()""")
    assert fit == [True, True], f"on a phone turned on its side every link in the menu should be reachable: {fit}"
    lc.close()

    # The Evidence timeline holds its place while it loads (it pushed the page down by 34 to 37 px at tablet and laptop
    # widths, and by up to 87 px the other way just below them) and is drawn at the card's inner width, so its text
    # keeps its size (on a phone it was drawn 32 px too wide and shrunk to fit).
    for w in (1440, 768, 680, 390, 320):
        tl = b.new_context(viewport={"width": w, "height": 900}, has_touch=w < 500, is_mobile=w < 500)
        hp = tl.new_page(); hp.route("**/ui/evidence.js", lambda r: r.abort())
        hp.goto(BASE + "/evidence.html", wait_until="load")
        held = hp.evaluate("[document.querySelector('#timeline').getBoundingClientRect().height, document.querySelector('#sections').getBoundingClientRect().top]")
        hp.close(); dp = tl.new_page(); dp.on("pageerror", lambda e: errors.append(str(e)))
        dp.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(dp, "window.__pageReady === true"); dp.evaluate("scrollTo({ top: 0, behavior: 'instant' })")
        drawn = dp.evaluate("[document.querySelector('#timeline').getBoundingClientRect().height, document.querySelector('#sections').getBoundingClientRect().top]")
        scale = dp.evaluate("(() => { const s = document.querySelector('#timeline svg'); return s.getBoundingClientRect().width / s.viewBox.baseVal.width; })()")
        assert abs(held[0] - drawn[0]) <= 1 and abs(held[1] - drawn[1]) <= 1, f"the Evidence timeline should hold its place while it loads at {w}px: {held} -> {drawn}"
        assert abs(scale - 1) < 0.01, f"the Evidence timeline should be drawn at its card's inner width at {w}px, not scaled by {scale:.3f}"
        tl.close()

    # Screening reads the ways spreadsheets and trading platforms save text, and says plainly why it can't read a file
    # that isn't text. Several ordinary single-strategy files screen as that many strategies, not one per day.
    ex_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "examples")
    ex1 = open(os.path.join(ex_dir, "1-steady-edge.csv"), encoding="utf-8").read()
    ex2 = open(os.path.join(ex_dir, "2-best-of-40-tries.csv"), encoding="utf-8").read()
    xlsx = {"name": "book.xlsx", "mimeType": "application/octet-stream", "buffer": b"PK\x03\x04" + bytes(60)}
    sp = b.new_page(viewport={"width": 1280, "height": 900}); sp.on("pageerror", lambda e: errors.append(str(e)))
    sp.goto(BASE + "/screen.html", wait_until="networkidle"); wait(sp, "window.__pageReady === true || window.__verifyReady === true")

    def drop_one(name, data):
        sp.evaluate("document.querySelector('#result1').innerHTML = ''")
        sp.set_input_files("#file1", files=[{"name": name, "mimeType": "application/octet-stream", "buffer": data}])
        # The score counts up when the report opens; aria-busy is off once the figures have settled.
        wait(sp, "(() => { const e = document.querySelector('#result1'), t = e.innerText.trim(); return !!t && t !== 'Checking…' && !e.hasAttribute('aria-busy'); })()")
        return " ".join(sp.inner_text("#result1").split())

    t = drop_one("Unicode text.txt", b"\xff\xfe" + "\r\n".join(l.replace(",", "\t") for l in ex1.strip().splitlines()).encode("utf-16-le"))
    assert "skill score" in t and "Data problem" not in t, f"a UTF-16 file (Excel's Unicode text) should be checked like any CSV: {t[:120]}"
    t = drop_one("no-mark.csv", ex1.encode("utf-16-le"))
    assert "skill score" in t and "Data problem" not in t, f"a UTF-16 file without a byte-order mark should be checked too: {t[:120]}"
    t = drop_one("book.xlsx", xlsx["buffer"])
    assert "Data problem" in t and "not an Excel workbook" in t and "Unzip it" in t, f"a file that only looks like a workbook should be explained: {t[:160]}"
    # Packed files are opened. One file with results is checked, and what else came along is said; several are ranked.
    import gzip, io, zipfile
    def packed(parts):
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for name, data in parts.items(): z.writestr(name, data)
        return out.getvalue()
    plain = drop_one("plain.csv", ex1.encode()); score = plain.split(" skill score")[0]
    for name, data in (("results.zip", packed({"out/plain.csv": ex1, "README.txt": "hi"})), ("plain.csv.gz", gzip.compress(ex1.encode()))):
        t = drop_one(name, data); assert t.split(" skill score")[0] == score and "Data problem" not in t, (name, t[:160], score)
    t = drop_one("mix.zip", packed({"summary.csv": "Metric,Value\nSharpe,1.2\nTrades,20", "plain.csv": ex1}))
    assert t.split(" skill score")[0] == score and "“plain.csv” was read from “mix.zip”. Compass found no results in the other file there." in t, t[:400]
    t = drop_one("code.zip", packed({"a.py": "x"})); assert "nothing inside that Compass reads" in t, t[:200]
    assert "Compass checked the returns it was given" in plain and "Compass verified" not in plain, "a report never says “verified” of a strategy that is not"
    # Real workbooks and saved reports are opened: the same returns give the same score as the CSV does.
    def platform_files():
        import io, re, zipfile
        from datetime import date
        def workbook(rows):
            cell = lambda c: f"<c><v>{c}</v></c>" if re.fullmatch(r"-?[\d.]+(e-?\d+)?", c) else f'<c s="1"><v>{(date.fromisoformat(c) - date(1899, 12, 30)).days}</v></c>' if re.fullmatch(r"\d{4}-\d\d-\d\d", c) else f'<c t="inlineStr"><is><t>{c}</t></is></c>'
            out = io.BytesIO()
            with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("xl/workbook.xml", "<workbook/>"); z.writestr("xl/styles.xml", '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>')
                z.writestr("xl/worksheets/sheet1.xml", "<worksheet><sheetData>" + "".join("<row>" + "".join(map(cell, r)) + "</row>" for r in rows) + "</sheetData></worksheet>")
            return out.getvalue()
        grid = [l.split(",") for l in ex1.strip().splitlines() if not l.startswith("#")]
        as_csv = drop_one("a.csv", ex1.encode()); as_book = drop_one("a.xlsx", workbook(grid)); score = lambda t: re.search(r"(\d+) skill score", t)
        assert score(as_csv) and score(as_book) and score(as_csv).group(1) == score(as_book).group(1), f"a workbook should score as its CSV does: {as_book[:160]}"
        # LibreOffice's kind of workbook gives the same score; one with a password says so.
        def opendoc(rows, manifest="<m/>"):
            cell = lambda c: f'<table:table-cell office:value-type="float" office:value="{c}"/>' if re.fullmatch(r"-?[\d.]+(e-?\d+)?", c) else f'<table:table-cell office:value-type="date" office:date-value="{c}"/>' if re.fullmatch(r"\d{4}-\d\d-\d\d", c) else f'<table:table-cell office:value-type="string"><text:p>{c}</text:p></table:table-cell>'
            out = io.BytesIO()
            with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("mimetype", "application/vnd.oasis.opendocument.spreadsheet"); z.writestr("META-INF/manifest.xml", manifest)
                z.writestr("content.xml", '<x><table:table table:name="S">' + "".join("<table:table-row>" + "".join(map(cell, r)) + "</table:table-row>" for r in rows) + "</table:table></x>")
            return out.getvalue()
        as_ods = drop_one("a.ods", opendoc(grid)); assert score(as_ods) and score(as_ods).group(1) == score(as_csv).group(1), as_ods[:160]
        t = drop_one("b.ods", opendoc(grid, "<encryption-data/>")); assert "locked with a password" in t and "without the password" in t, t[:200]
        t = drop_one("c.xlsx", bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) + bytes(600)); assert "locked with a password" in t and "older Office" not in t, t[:200]
        # TradingView's list of trades: an entry and an exit row for each trade, with cumulative columns that give the balance.
        rows, cum = [], 0
        for k in range(1, 161):
            p = round(((k * 37) % 101 - 44) * 6.5, 2); cum = round(cum + p, 2); d = date.fromordinal(date(2021, 1, 4).toordinal() + k * 7).isoformat()
            rows = [f"{k},{kind},{d} {h}:00,x,100,1,{p},1,{cum},{cum / 250:.2f}" for kind, h in (("Exit long", 15), ("Entry long", 10))] + rows
        tv = "\n".join(["Trade #,Type,Date and time,Signal,Price USD,Position size (qty),Net P&L USD,Net P&L %,Cumulative P&L USD,Cumulative P&L %"] + rows)
        t = drop_one("tv.csv", tv.encode())
        assert "skill score" in t and "160 closed trades, each counted once" in t and "on a 25,000 starting balance" in t and "assumed" not in t, f"a TradingView list of trades should be read as it is: {t[:300]}"
        t = drop_one("ReportTester.html", ("<html><body><table><tr>" + "".join(f"<td>{c}</td>" for c in "Time,Deal,Symbol,Type,Direction,Volume,Price,Order,Commission,Swap,Profit,Balance".split(",")) + "</tr><tr>" + "".join(f"<td>{c}</td>" for c in ["2021.01.04 00:00:00", "1", "", "balance", "", "", "", "", "0.00", "0.00", "25 000.00", "25 000.00"]) + "</tr>" + "".join(f"<tr><td>{r.split(',')[2].replace('-', '.')}:00</td><td>2</td><td>ES</td><td>sell</td><td>out</td><td>1</td><td>1</td><td>2</td><td>-1.00</td><td>0.00</td><td>{r.split(',')[6]}</td><td></td></tr>" for r in reversed(rows[::2])) + "</table><img src=x onerror='window.__ran=1'></body></html>").encode("utf-16"))
        assert "skill score" in t and "160 closing deals" in t and "on a 25,000 starting balance" in t, f"a MetaTrader report should be read as it is: {t[:300]}"
        assert not sp.evaluate("window.__ran"), "nothing inside a report may run"
    platform_files()
    t = drop_one("Statement.htm", b"<!DOCTYPE html><html><body><table><tr><td>Profit</td></tr></table></body></html>")
    assert "web page without a list of closed trades" in t and "In MetaTrader" in t, f"a web page without trades should be explained: {t[:160]}"
    t = drop_one("noise.csv", bytes(range(256)) * 4)
    assert "not a text file" in t, f"a binary file should be called that, not shown as garbled characters: {t[:160]}"

    def drop_many(files):
        sp.evaluate("document.querySelector('#result2').innerHTML = ''")
        sp.set_input_files("#file2", files=files)
        wait(sp, "/pass(es)? your rules|could (not )?be checked/.test(document.querySelector('#result2').innerText)")
        return sp.evaluate("[...document.querySelectorAll('#result2 tbody tr[data-id]')].map((r) => r.dataset.id)"), " ".join(sp.inner_text("#result2").split())

    csv = lambda name, text: {"name": name, "mimeType": "text/csv", "buffer": text.encode()}
    ids, t = drop_many([csv("steady.csv", ex1), csv("forty.csv", ex2)])
    assert sorted(ids) == ["forty", "steady"], f"two date,strategy,benchmark files should screen as two strategies: {len(ids)} rows {ids[:4]}"
    ids, t = drop_many([csv("steady.csv", ex1), xlsx])
    assert ids == ["steady"] and "Left out 1 file" in t and "book.xlsx" in t, f"a workbook among the files should be named and left out: {ids} {t[:160]}"
    gloss = sp.evaluate("""(() => { const d = document.querySelector('#result2 details.rd-gloss'); return d && { open: d.open, summary: d.querySelector('summary').textContent, terms: [...d.querySelectorAll('dt')].map((t) => t.textContent) }; })()""")
    assert gloss and gloss["summary"] == "What do these columns mean?" and not gloss["open"], f"Screening's column guide is missing or open: {gloss}"
    assert gloss["terms"] == ["Verdict", "Score", "Your rules", "Luck-adj. Sharpe", "Max DD", "Profit factor", "Challenge"], gloss["terms"]
    sp.click("#result2 details.rd-gloss summary"); assert sp.is_visible("#result2 details.rd-gloss dd"), "the column guide should open on click"
    sp.close()
    # With the site's Reduce motion switch on, Screening's outcome cloud is drawn once and holds still (the page checked
    # only the system setting, so the cloud kept turning).
    cc = b.new_context(viewport={"width": 1280, "height": 900})
    cc.add_init_script("localStorage.setItem('compass-settings-v1', JSON.stringify({ calm: true }))")
    cq = cc.new_page(); cq.on("pageerror", lambda e: errors.append(str(e)))
    cq.goto(BASE + "/screen.html", wait_until="networkidle"); cq.wait_for_timeout(500)
    HASH = """((blank) => { const c = document.querySelector('#cloud'), e = document.createElement('canvas'); e.width = c.width; e.height = c.height;
      const h = (d) => { let x = 0; for (let i = 0; i < d.length; i += 7) x = (x * 31 + d.charCodeAt(i)) | 0; return x; }; return blank ? h(e.toDataURL()) : h(c.toDataURL()); })"""
    h1 = cq.evaluate(HASH, False); cq.wait_for_timeout(700); h2 = cq.evaluate(HASH, False)
    assert h1 != cq.evaluate(HASH, True) and h1 == h2, "with the Reduce motion switch on, Screening's outcome cloud should be drawn and hold still"
    cc.close()

    # Labels are at least the site's 11 px on a phone: the smallest were 9 to 10.5 px ("score", "Simulated" stamps,
    # captions, the timeline's key). The "i" marks are icons and keep their size.
    sc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    sq = sc.new_page(); sq.on("pageerror", lambda e: errors.append(str(e)))
    TINY = """() => [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg, [aria-hidden=true], .visually-hidden, .sr-only, .i-tip')
      && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
      && parseFloat(getComputedStyle(e).fontSize) < 10.95).map((e) => (e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 20) + '" ' + getComputedStyle(e).fontSize)"""
    for path in ("/classic.html", "/evidence.html", "/backtest.html", "/overview.html"):
        sq.goto(BASE + path, wait_until="networkidle"); sq.wait_for_timeout(300)
        H = sq.evaluate("document.documentElement.scrollHeight")
        for y in range(0, H, 800): sq.evaluate(f"scrollTo({{ top: {y}, behavior: 'instant' }})"); sq.wait_for_timeout(60)
        sq.wait_for_timeout(600)
        tiny = sq.evaluate(TINY)
        assert not tiny, f"text smaller than 11 px on {path} on a phone: {tiny[:6]}"
    sc.close()

    # The home page's look (2026-12-13): the hero is a night chart (depth contours and soundings, lit by a drifting
    # beam) instead of a field of random characters, and it holds still with Reduce motion on; headings come up out of
    # a blur word by word instead of scrambling their letters, and get their own markup back; the pages other than the
    # home page end with a plain footer, without the giant wordmark.
    FIELD = """(() => { const c = document.getElementById('field'), d = c.toDataURL(); let x = 0; for (let i = 0; i < d.length; i += 7) x = (x * 31 + d.charCodeAt(i)) | 0; return x; })()"""
    dc = b.new_context(viewport={"width": 1440, "height": 900})
    dq = dc.new_page(); dq.on("pageerror", lambda e: errors.append(str(e)))
    dq.goto(BASE + "/classic.html", wait_until="networkidle"); wait(dq, "window.__landingReady === true")
    f1 = dq.evaluate(FIELD); dq.wait_for_timeout(700)
    assert dq.evaluate(FIELD) != f1, "the light on the hero's chart should drift"
    assert dq.evaluate("document.querySelectorAll('.mx-scr').length") == 0, "headings should not scramble their letters any more"
    dq.evaluate("document.getElementById('featTitle').scrollIntoView({ block: 'center', behavior: 'instant' })"); dq.wait_for_timeout(250)
    mid = dq.evaluate("[...document.querySelectorAll('#featTitle .mx-surf')].map((e) => e.textContent)")
    assert mid[:3] == ["Catch", "what", "backtests"] and dq.get_attribute("#featTitle", "aria-label") == "Catch what backtests hide.", f"a heading should surface word by word and keep its name: {mid}"
    wait(dq, "document.getElementById('featTitle').innerHTML === 'Catch what backtests <em>hide.</em>'", 4000)
    dq.goto(BASE + "/overview.html", wait_until="networkidle")
    assert dq.evaluate("document.querySelectorAll('.footer .mx-word, .footer .mx-tape').length") == 0, "the tool pages should end with a plain footer"
    dc.close()
    cc2 = b.new_context(viewport={"width": 1440, "height": 900}); cc2.add_init_script("localStorage.setItem('compass-settings-v1', JSON.stringify({ calm: true }))")
    cq2 = cc2.new_page(); cq2.on("pageerror", lambda e: errors.append(str(e)))
    cq2.goto(BASE + "/classic.html", wait_until="networkidle"); cq2.wait_for_timeout(400)
    f1 = cq2.evaluate(FIELD); cq2.wait_for_timeout(700)
    assert cq2.evaluate(FIELD) == f1 and cq2.evaluate("document.querySelectorAll('.mx-surf').length") == 0, "with Reduce motion on, the hero's chart should hold still and headings should not animate"
    assert cq2.evaluate("document.querySelector('.mx-word') !== null"), "the home page keeps its wordmark"
    cc2.close()

    # Motion on the tool pages (2026-12-13, ui/motion.js): a change moves from where it was to where it goes instead of
    # jumping, and ends exactly on the final markup; with Reduce motion on, nothing moves. Most checks start the change
    # from the page's own script and read the result in the same step, so they do not depend on the machine's speed.
    SAMPLER = """([name, sel, what]) => {
      const seen = (window.__seen = window.__seen || {})[name] = [], stop = performance.now() + 5000;
      const read = () => { const e = document.querySelector(sel); if (!e) return null;
        return what === 'text' ? e.textContent : what === 'transform' ? e.style.transform : what === 'points' ? (e.getAttribute('d') || '').split('L').length : null; };
      (function tick() { const v = read(); if (v != null && seen[seen.length - 1] !== v) seen.push(v); if (performance.now() < stop) requestAnimationFrame(tick); })();
    }"""
    ANIMS = "((sel) => [...document.querySelectorAll(sel)].reduce((a, e) => a + e.getAnimations().length, 0))"
    settled_report = {}
    for calm in (False, True):
        tag = "with Reduce motion on" if calm else "with motion"
        mc = b.new_context(viewport={"width": 1440, "height": 900})
        if calm: mc.add_init_script("localStorage.setItem('compass-settings-v1', JSON.stringify({ calm: true }))")
        mq = mc.new_page(); mq.on("pageerror", lambda e: errors.append(str(e))); mq.on("console", lambda m: m.type == "error" and errors.append(m.text))
        # The header: an underline under the current page, named for the page-to-page glide, and the bearing needle,
        # which swings from the last page's heading to this one's.
        mq.goto(BASE + "/overview.html", wait_until="networkidle"); wait(mq, "window.__pageReady === true")
        assert mq.evaluate("getComputedStyle(document.querySelector('#top .nav [aria-current=page] .nav-ind')).viewTransitionName") == "nav-ind", "the header's underline should glide between pages"
        # Overview: the period switch's pill slides to the chosen period.
        pm = mq.evaluate("""(() => { const g = document.getElementById('period'), i = g.querySelector('.mo-ind'); g.querySelector('[data-k="1M"]').click();
          return [getComputedStyle(i).transitionDuration, i.style.getPropertyValue('--x') === g.querySelector('[aria-pressed=true]').offsetLeft + 'px', g.querySelector('[aria-pressed=true]').dataset.k]; })()""")
        assert pm == ["0s" if calm else "0.32s, 0.32s, 0.32s", True, "1M"], f"the period pill should {'jump' if calm else 'slide'} to 1M {tag}: {pm}"
        mq.goto(BASE + "/lab.html", wait_until="domcontentloaded"); mq.evaluate(SAMPLER, ["brg", ".crumbs .brg i", "transform"])
        wait(mq, "window.__pageReady === true"); wait(mq, "document.querySelector('.crumbs .brg i').style.transform === 'rotate(72deg)'", 5000)
        # The swing overshoots, so it also passes 72° on the way: wait until it has held still for 20 frames.
        mq.evaluate("""new Promise((done) => { const n = document.querySelector('.crumbs .brg i'); let was = '', still = 0, all = 0;
          const f = () => { const t = n.style.transform; still = t === was ? still + 1 : 0; was = t; if (still >= 20 || ++all > 600) done(); else requestAnimationFrame(f); }; f(); })""")
        brg = mq.evaluate("window.__seen.brg")
        assert brg[-1] == "rotate(72deg)" and (len(brg) == 1 if calm else len(brg) >= 4), f"the bearing should {'hold' if calm else 'swing'} to 072° {tag}: {brg[:3]}…{brg[-2:]} ({len(brg)} values)"
        # Strategies: the selection travels to the chosen strategy, its page rises into place, and the tab underline
        # moves to the chosen tab.
        mq.evaluate("document.querySelector('#stratList [data-id=\"equal-partial\"]').scrollIntoView({ block: 'center', behavior: 'instant' })")
        st = mq.evaluate(f"""(() => {{ document.querySelector('#stratList [data-id="equal-partial"]').click();
          return [!!document.querySelector('#stratList > .mo-travel'), {ANIMS}('#detail > *') > 0]; }})()""")
        assert st == ([False, False] if calm else [True, True]), f"choosing a strategy should {'change at once' if calm else 'move the highlight and raise its page'} {tag}: {st}"
        mq.wait_for_timeout(700)
        assert mq.evaluate("[document.querySelectorAll('.mo-travel').length, document.getElementById('stratList').classList.contains('mo-moving'), document.querySelector('#stratList [aria-current=true]').dataset.id]") == [0, False, "equal-partial"], "the travelling highlight should clean up after itself"
        tm = mq.evaluate("""(() => { const bar = document.querySelector('#detail [role=tablist]'), i = bar.querySelector('.mo-ind'); document.getElementById('tab-1').click();
          return [getComputedStyle(i).transitionDuration, i.style.getPropertyValue('--x') === bar.querySelector('[aria-selected=true]').offsetLeft + 'px']; })()""")
        assert tm == ["0s" if calm else "0.32s, 0.32s, 0.32s", True], f"the tab underline should move to the chosen tab {tag}: {tm}"
        # Evidence: sorted rows glide to their new places; the chosen version's card rises in.
        mq.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(mq, "window.__pageReady === true")
        mq.evaluate("document.getElementById('ccTable').scrollIntoView({ block: 'center', behavior: 'instant' })"); mq.wait_for_timeout(200)
        ev = mq.evaluate(f"""(() => {{ document.querySelector('#ccTable th[data-sort=cagr]').click(); const rows = {ANIMS}('#ccTable tbody tr');
          const b = [...document.querySelectorAll('#crosscheck .hb.btnrow')].find((x) => x.getAttribute('aria-pressed') !== 'true'); b.click();
          return [rows > 0, {ANIMS}('#ccDetail > *') > 0, !!document.querySelector('#ccDetail h3').textContent]; }})()""")
        assert ev == ([False, False, True] if calm else [True, True, True]), f"sorting and choosing a version should {'change at once' if calm else 'glide and rise'} {tag}: {ev}"
        # Screening: the verdict arrives in order (the score counts up while its ring fills, the luck-corrected Sharpe
        # counts down from the reported one), and the region is busy until it settles so screen readers hear it once.
        mq.goto(BASE + "/screen.html", wait_until="networkidle"); wait(mq, "window.__pageReady === true || window.__verifyReady === true")
        mq.evaluate(SAMPLER, ["score", "#result1 .g-num", "text"]); mq.evaluate(SAMPLER, ["cut", "#result1 .haircut > span:nth-child(3) b.num", "text"])
        mq.click(".samples [data-sample=honest]"); wait(mq, "!!document.querySelector('#result1 [data-verdict]')", 30000)
        busy = mq.evaluate("document.getElementById('result1').getAttribute('aria-busy')")
        mq.wait_for_timeout(2400)
        score, cut, after = mq.evaluate("[window.__seen.score, window.__seen.cut, [document.getElementById('result1').getAttribute('aria-busy'), document.querySelector('#result1 .g-num').textContent, document.querySelector('#result1 .gauge').getAttribute('aria-label')]]")
        assert after[0] is None and f"Skill score {after[1]} out of 100" == after[2], f"the score should settle on the report's value {tag}: {after}"
        if calm:
            assert busy is None and len(score) == 1 and len(cut) == 1, f"with Reduce motion on, the verdict should appear as it is: busy {busy}, {score}, {cut}"
        else:
            assert busy == "true" and score[0] == "0" and len(score) >= 4 and len(cut) >= 3 and cut[-1] != cut[0], f"the score should count up and the corrected Sharpe count down: busy {busy}, {score[:4]}…, {cut}"
        settled_report[calm] = mq.inner_text("#result1")
        # The batch table: sorted and filtered rows glide; rows coming back fade in.
        mq.click("#sampleBatch"); wait(mq, "document.querySelectorAll('#result2 tbody tr[data-id]').length > 5", 60000)
        mq.evaluate("document.querySelector('#result2 table').scrollIntoView({ block: 'center', behavior: 'instant' })"); mq.wait_for_timeout(200)
        bt = mq.evaluate(f"""(() => {{ document.querySelector('#result2 th[data-sort=score]').click(); const sorted = {ANIMS}('#result2 tbody tr[data-id]');
          const f = document.getElementById('bFilter'), id = document.querySelector('#result2 tbody tr[data-id]:nth-child(3)').dataset.id;
          f.value = id; f.dispatchEvent(new Event('input', {{ bubbles: true }})); const narrowed = document.querySelectorAll('#result2 tbody tr[data-id]').length;
          f.value = ''; f.dispatchEvent(new Event('input', {{ bubbles: true }})); return [sorted > 0, narrowed < 6, {ANIMS}('#result2 tbody tr[data-id]') > 0]; }})()""")
        assert bt == ([False, True, False] if calm else [True, True, True]), f"batch rows should {'change at once' if calm else 'glide when sorted and fade back when the filter clears'} {tag}: {bt}"
        # Popovers fade out instead of vanishing (and at once with Reduce motion on).
        px = mq.evaluate("""(() => { const b = document.getElementById('setBtn'), p = document.getElementById('setPop'); b.click(); const open = !p.hidden && getComputedStyle(p).display !== 'none'; b.click();
          return [open, p.hidden, getComputedStyle(p).display !== 'none']; })()""")
        mq.wait_for_timeout(600)
        assert px == [True, True, not calm] and mq.evaluate("getComputedStyle(document.getElementById('setPop')).display") == "none", f"the settings popover should {'close at once' if calm else 'fade out, then leave the layout'} {tag}: {px}"
        mc.close()
    assert settled_report[False] == settled_report[True], "once settled, the animated Screening report should read exactly like the still one"

    # Backtest: a second run keeps the last results on screen, dimmed, while the engine works (the button says
    # "Running…" and the form keeps its width); then every figure counts to its new value, the lines move to their new
    # shapes, and the result is exactly what the run produced (the tiles agree with the segment table).
    mc = b.new_context(viewport={"width": 1440, "height": 900}); mq = mc.new_page()
    mq.on("pageerror", lambda e: errors.append(str(e))); mq.on("console", lambda m: m.type == "error" and errors.append(m.text))
    mq.goto(BASE + "/backtest.html", wait_until="networkidle"); wait(mq, "window.__pageReady === true")
    w0 = mq.evaluate("document.getElementById('vSel').getBoundingClientRect().width")
    mq.click("#runBtn"); wait(mq, "!!document.querySelector('#out .metrics') && !document.getElementById('runBtn').disabled", 60000); mq.wait_for_timeout(600)
    mq.select_option("#vSel", "equal-partial")
    mq.evaluate(SAMPLER, ["tile", "#out .metric .m-v", "text"]); mq.evaluate(SAMPLER, ["line", "#cEq .ch-line", "points"])
    busy = mq.evaluate("(() => { document.getElementById('runBtn').click(); return [document.getElementById('out').classList.contains('rerun'), document.getElementById('runBtn').textContent, !!document.querySelector('#out .metrics'), document.getElementById('vSel').getBoundingClientRect().width]; })()")
    assert busy[:3] == [True, "Running…", True] and abs(busy[3] - w0) < 0.5, f"a re-run should keep the last results, dimmed, with a busy button and a steady form: {busy} (form {w0})"
    wait(mq, "!document.getElementById('out').classList.contains('rerun')", 60000); mq.wait_for_timeout(1600)
    tile, line = mq.evaluate("[window.__seen.tile, window.__seen.line]")
    fin = mq.evaluate("""(() => { const t = (l) => [...document.querySelectorAll('#out .metric')].find((m) => m.querySelector('.m-l').textContent === l).querySelector('.m-v').textContent;
      const c = (l, i) => [...document.querySelectorAll('#segTable tbody tr')].find((r) => r.cells[0].textContent === l).cells[i].textContent;
      return { rolling: document.querySelectorAll('#out .mo-rolling').length, anim: document.querySelector('#cEq svg').dataset.anim, label: document.getElementById('runBtn').textContent,
        agree: [t('Out-of-sample Sharpe') === c('Sharpe', 3), t('Out-of-sample CAGR') === c('CAGR', 3), t('Worst drawdown (full)') === c('Max drawdown', 5)] }; })()""")
    assert len(tile) >= 3 and min(line) < line[-1] and line[-1] > 1000, f"the figures should count and the equity line move, ending on the full line: {tile[:3]}…, {line[:3]}…{line[-1:]}"
    assert fin == {"rolling": 0, "anim": "done", "label": "Run on simulated prices", "agree": [True, True, True]}, f"after a re-run settles, the tiles should agree with the table: {fin}"
    mc.close()

    # Backtest answers to its settings: a change after a run is flagged beside the old results, the next run says what it
    # changed, the address carries the settings (a value the form would refuse is ignored), and in a narrow card every
    # period of the segment table is in view (on a phone the out-of-sample figures were off the right edge).
    sc = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"); sp = sc.new_page()
    sp.on("pageerror", lambda e: errors.append(str(e)))
    done = "!!document.querySelector('#out .metrics') && !document.getElementById('runBtn').disabled"
    sp.goto(BASE + "/backtest.html?bench=SPY&cost=-4&exec=nonsense&slip=2.5", wait_until="networkidle"); wait(sp, "window.__pageReady === true")
    got = sp.evaluate("(() => { const e = document.getElementById('cfg').elements; return [e.bench.value, e.cost.value, e.exec.value, e.slip.value]; })()")
    assert got == ["SPY", "5", "tested", "2.5"], f"a link should set valid settings and ignore the rest: {got}"
    sp.click("#runBtn"); wait(sp, done, 60000)
    assert sp.url.endswith("/backtest.html?bench=SPY&slip=2.5") and not sp.is_visible("#btStale") and not sp.query_selector("#btMoved .rep-delta"), sp.url
    sp.fill("#cfg [name=slip]", "40")
    assert sp.is_visible("#btStale") and "Extra slippage (bps): 2.5 → 40" in sp.inner_text("#btStale"), "changed settings should be flagged beside the old results"
    sp.fill("#cfg [name=slip]", "2.5"); assert not sp.is_visible("#btStale"), "putting the setting back clears the flag"
    sp.fill("#cfg [name=slip]", "40"); sp.click("#btAgain"); wait(sp, done + " && !!document.querySelector('#btMoved .rep-delta')", 60000)
    moved = sp.inner_text("#btMoved")
    assert "2.5 → 40" in moved and "Cost drag / year" in moved and not sp.is_visible("#btStale") and "slip=40" in sp.url, moved
    for w in (1440, 1100, 960, 900, 768, 680, 520, 390, 320):
        sp.set_viewport_size({"width": w, "height": 900}); sp.wait_for_timeout(200)
        out = sp.evaluate("""() => { const c = document.querySelector('#segCard .card-b').getBoundingClientRect(), cells = [...document.querySelectorAll('#segTable :is(th, td)')].filter((x) => x.textContent.trim());
          const over = cells.filter((x) => x.getBoundingClientRect().right > c.right + 1 || x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent);
          return [over, document.documentElement.scrollWidth - innerWidth]; }""")
        assert out[0] == [] and out[1] <= 0, f"segment table at {w}px: {out}"
        tiles = sp.evaluate("""() => { const m = [...document.querySelectorAll('#out .metric')], rows = {}; for (const x of m) { const t = Math.round(x.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1; }
          return [Object.values(rows), m.filter((x) => [...x.children].some((c) => c.scrollWidth > x.clientWidth)).map((x) => x.textContent)]; }""")
        assert len(set(tiles[0])) == 1 and tiles[1] == [], f"headline tiles at {w}px should fill every row and fit: {tiles}"
    sc.close()

    # The passage chart is drawn 1000 units wide and shown from 1000 px down to about 340 px. At every width its names
    # show at 12 px or more and its numbers, title block and the rose's N at 11 px (the faint soundings are
    # decoration), no label overlaps another or a waypoint marker, and "Illustration · not to scale" shows under the
    # map, legibly, with the pinned section still fitting the screen (the scroll hint under the map stays in view).
    for w, h in [(1440, 900), (1366, 768), (1024, 768), (600, 900), (390, 844), (360, 740)]:
        nc = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 700, is_mobile=w < 500)
        npg = nc.new_page(); npg.on("pageerror", lambda e: errors.append(str(e)))
        npg.goto(BASE + "/classic.html", wait_until="networkidle"); wait(npg, "window.__landingReady === true")
        npg.evaluate("(() => { const s = document.querySelector('#tileSec'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * 0.97, behavior: 'instant' }); })()")
        npg.wait_for_timeout(900)
        # Sizes as laid out: the figure's scroll effect (a slight tilt, and a scale of 0.94 to 1) is taken off first.
        chart = npg.evaluate("""(() => { const vis = (t) => getComputedStyle(t).display !== 'none' && t.getBoundingClientRect().width > 0;
          document.querySelector('#chart').style.transform = 'none';
          const px = (t) => parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a;
          const words = [...document.querySelectorAll('#chartSvg .isl, #chartSvg .wpl, #chartSvg .wp0, #chartSvg .ct1, #chartSvg .ct2')].filter(vis);
          const small = [...words, ...document.querySelectorAll('#chartSvg .wpn, #chartSvg .rn')].filter((t) => px(t) < (t.matches('.wpn, .ct1, .ct2, .rn') ? 10.95 : 11.95)).map((t) => `${t.textContent} ${px(t).toFixed(1)}px`);
          const boxes = [...words.map((t) => [t.textContent, t.getBoundingClientRect()]), ...[...document.querySelectorAll('#chartSvg .wpm circle')].map((c, i) => ['marker ' + (i + 1), c.getBoundingClientRect()])];
          const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const hits = []; boxes.forEach(([n, r], i) => boxes.slice(i + 1).forEach(([m, q]) => { if (ov(r, q) && !(n.startsWith('marker') && m.startsWith('marker'))) hits.push(`${n} / ${m}`); }));
          const cap = document.querySelector('.mx-chart-cap'), cr = cap.getBoundingClientRect();
          return { small, hits, cap: vis(cap) && parseFloat(getComputedStyle(cap).fontSize) >= 11 && cr.bottom <= innerHeight, inSvg: !!document.querySelector('#chartSvg .ct3'),
            hint: document.querySelector('#tileSec .mx-scroll').getBoundingClientRect().top < innerHeight - 12 };
        })()""")
        assert chart == {"small": [], "hits": [], "cap": True, "inSvg": False, "hint": True}, f"the passage chart at {w}px: {chart}"
        nc.close()

    # Chart words stay at 11 px or more wherever a drawing is shown smaller than it was drawn: the landing page's dial,
    # luck curve and strategy zoo on a phone and a tablet, the Evidence charts at tablet widths (including after the
    # window is made narrower) and the Overview and Backtest pages.
    SMALL = """(roots) => { const out = [];
      for (const root of roots) for (const el of document.querySelectorAll(root)) for (const t of [el, ...el.querySelectorAll('*')]) {
        if (!(t instanceof SVGTextElement || t instanceof HTMLElement) || !t.getBoundingClientRect().width || t.closest('.visually-hidden, .sr-only, [hidden]')) continue;
        if (![...t.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        // As laid out: an SVG's own scale (getCTM stops at the drawing), not a reveal or tilt passing over the page.
        const px = parseFloat(getComputedStyle(t).fontSize) * (t instanceof SVGElement ? t.getCTM().a : 1);
        if (px < 10.95) out.push(`${root}: ${t.textContent.trim().slice(0, 20)} ${px.toFixed(1)}px`); }
      return out.slice(0, 8); }"""
    for path, w, roots, resize in [("/classic.html", 390, ["#dialSvg", "#luckCurve", "#zooFig", "#stack .file-h"], None), ("/classic.html", 768, ["#dialSvg", "#luckCurve", "#zooFig"], None),
                                   ("/evidence.html", 768, ["#zoo .card-b", "#shortcuts .card-b", "#timeline"], None),
                                   ("/evidence.html", 640, ["#zoo .card-b", "#shortcuts .card-b", "#timeline"], None),
                                   ("/evidence.html", 1440, ["#zoo .card-b", "#shortcuts .card-b"], 700),
                                   ("/overview.html", 1440, ["#alloc"], None), ("/backtest.html", 1440, ["#out"], None), ("/backtest.html", 1440, ["#out"], 700), ("/backtest.html", 390, ["#out"], None),
                                   ("/screen.html", 390, ["#result1"], None), ("/screen.html", 1440, ["#result1"], 700)]:
        sx = b.new_context(viewport={"width": w, "height": 900}, has_touch=w < 500, is_mobile=w < 500)
        sg = sx.new_page(); sg.on("pageerror", lambda e: errors.append(str(e)))
        sg.goto(BASE + path, wait_until="networkidle"); wait(sg, "window.__pageReady === true || window.__landingReady === true || window.__verifyReady === true")
        if path == "/backtest.html":  # the charts exist only after a run (this used to measure the empty page)
            sg.click("#runBtn"); sg.wait_for_selector("#cEq svg", timeout=60000); sg.wait_for_timeout(900)
            assert sg.evaluate("document.querySelectorAll('#out svg text').length") > 20, "a run should draw labelled charts"
            rb = sg.inner_text("#btRobust")
            assert "Best 10" in rb and "Middle replay" in rb and "score" not in rb, f"a run should show how fragile it is: {rb[:200]}"
            cut = sg.evaluate("[...document.querySelectorAll('#btRobust table, #btRobust .ddr-box')].filter((e) => e.getBoundingClientRect().right > document.querySelector('#btRobust').getBoundingClientRect().right - 8).length")
            assert cut == 0, f"the fragility tables should fit inside their card at {w}px"
            clip = sg.evaluate("[...document.querySelectorAll('#out .card-b svg text')].filter((t) => { const r = t.getBoundingClientRect(), s = t.ownerSVGElement.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1; }).map((t) => t.textContent)")
            assert not clip, f"chart labels cut off at the edge at {w}px: {clip}"
            assert sg.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, f"Backtest results scroll sideways at {w}px"
        if path == "/screen.html": sg.click(".samples [data-sample=overfit]"); sg.wait_for_selector("#result1 .growth svg", timeout=30000); sg.wait_for_timeout(1200)
        if resize: sg.set_viewport_size({"width": resize, "height": 900}); sg.wait_for_timeout(450)
        for r in roots: sg.evaluate(f"document.querySelector('{r}')?.scrollIntoView({{ block: 'center', behavior: 'instant' }})"); sg.wait_for_timeout(150)
        small = sg.evaluate(SMALL, roots)
        assert not small, f"chart words under 11px on {path} at {resize or w}px: {small}"
        sx.close()

    # The header's status chips keep their size when their values arrive ("…" becomes "off" or a date), so the
    # controls beside them do not jump sideways while the page loads.
    for w in (1600, 1440, 1024, 768):
        hc = b.new_context(viewport={"width": w, "height": 900}); hq = hc.new_page(); hq.on("pageerror", lambda e: errors.append(str(e)))
        held = []
        hq.route("**/api/**", lambda route: held.append(route)); hq.route("**/research/**", lambda route: held.append(route))
        hq.goto(BASE + "/screen.html", wait_until="domcontentloaded"); hq.wait_for_timeout(500)
        BOX = """[...['#dataChip', '#syncChip', '.top-right']].map((s) => { const e = document.querySelector(s); if (!e || !e.offsetWidth) return null; const r = e.getBoundingClientRect(); return [r.left, r.width]; })"""
        loading = hq.evaluate(BOX)
        assert hq.evaluate("document.querySelector('#dataChip b').textContent") == "…", "the data chip should show … while the status loads"
        for rt in held: rt.continue_()
        hq.unroute("**/api/**"); hq.unroute("**/research/**")
        wait(hq, "document.querySelector('#dataChip b').textContent !== '…' && document.querySelector('#syncChip b').textContent !== '…'")
        loaded = hq.evaluate(BOX)
        moved = [None if a is None or c is None else max(abs(a[0] - c[0]), abs(a[1] - c[1])) for a, c in zip(loading, loaded)]
        assert all(m is None or m < 0.6 for m in moved) and [m is None for m in moved] == [a is None for a in loading], f"the header chips should not change size when their values arrive at {w}px: {loading} -> {loaded}"
        hc.close()

    # The settings panel closes on a tap outside it, even on plain text, which on an iPhone sends pointer events but no
    # click; a tap inside it leaves it open; and moving focus out of it with Tab closes it.
    sx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    sg = sx.new_page(); sg.on("pageerror", lambda e: errors.append(str(e)))
    sg.goto(BASE + "/overview.html", wait_until="networkidle"); wait(sg, "window.__pageReady === true")
    TOUCH = """(sel) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(), o = { bubbles: true, pointerType: 'touch', isPrimary: true, clientX: r.left + 6, clientY: r.top + 4 };
      el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); }"""
    shown = "!document.querySelector('#setPop').hidden && document.querySelector('#setBtn').getAttribute('aria-expanded') === 'true'"
    sg.tap("#setBtn"); sg.wait_for_timeout(150)
    assert sg.evaluate(shown), "a tap on the gear should open the settings panel"
    sg.evaluate(TOUCH, "#setPop .desc"); sg.wait_for_timeout(100)
    assert sg.evaluate(shown), "a tap inside the settings panel should leave it open"
    sg.evaluate(TOUCH, "main h1"); sg.wait_for_timeout(100)
    assert not sg.evaluate(shown), "a tap on plain text outside the settings panel should close it (an iPhone sends no click for it)"
    sg.focus("#setBtn"); sg.keyboard.press("Enter"); sg.wait_for_timeout(100)
    assert sg.evaluate(shown), "Enter on the gear should open the settings panel"
    for _ in range(3): sg.keyboard.press("Tab")
    sg.wait_for_timeout(100)
    assert not sg.evaluate(shown), "Tab past the panel's last switch should close it"
    sx.close()

    # The strategy zoo's dots slide back from the reported Sharpe to what is left after counting the tries by transform:
    # nothing around them is laid out again (sliding by `left` counted as layout shift), and each ends on its value.
    zx = b.new_context(viewport={"width": 1440, "height": 900})
    zx.add_init_script("""window.__zs = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) for (const s of e.sources || []) window.__zs.push(s.node); })
      .observe({ type: 'layout-shift', buffered: true });""")
    zg = zx.new_page(); zg.on("pageerror", lambda e: errors.append(str(e)))
    zg.goto(BASE + "/classic.html", wait_until="networkidle"); wait(zg, "window.__landingReady === true")
    zg.evaluate("document.querySelector('#zooFig').scrollIntoView({ block: 'center', behavior: 'instant' })")
    wait(zg, "document.querySelector('#zooFig').classList.contains('fall')")
    zg.wait_for_timeout(100)
    wait(zg, "[...document.querySelectorAll('#zoo .zc')].every((z) => !z.getAnimations().length)", 8000)
    zoo = zg.evaluate("""(() => ({ shifted: window.__zs.filter((n) => n && (n.nodeType === 1 ? n : n.parentElement)?.closest('#zooFig')).length,
      off: Math.max(...[...document.querySelectorAll('#zoo .zt')].map((t) => { const r = t.getBoundingClientRect(), d = t.querySelector('.zc').getBoundingClientRect();
        return Math.abs(d.right - (r.left + parseFloat(getComputedStyle(t).getPropertyValue('--a')) / 100 * r.width)); })) }))()""")
    assert zoo["shifted"] == 0 and zoo["off"] < 1.5, f"the zoo's dots should slide by transform (no layout shift) and end on their values: {zoo}"
    zx.close()

    # Strategies: a row is its name, what it does, then its status and its Sharpe. The name has the row to itself (beside
    # the badge, 6 of 24 names wrapped on a computer and 14 on a phone) and "Sharpe" never starts a line of its own. On
    # a computer the column scrolls inside its card and fades at its foot until its end is in view (it stopped at a row
    # cut in half, with nothing to say more were below). A link to one strategy brings its row into the list without
    # moving the page (it stayed out of sight further down the list).
    for w, h in [(1440, 900), (1024, 768), (390, 844), (360, 740)]:
        lx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 500, is_mobile=w < 500)
        lp = lx.new_page(); lp.on("pageerror", lambda e: errors.append(str(e)))
        lp.goto(BASE + "/lab.html#aggressive", wait_until="networkidle"); wait(lp, "window.__pageReady === true")
        rows = lp.evaluate("""(() => { const L = document.querySelector('#stratList'), lr = L.getBoundingClientRect();
          const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; };
          const bs = [...L.querySelectorAll('.strat-list button')], a = L.querySelector('[aria-current=true]').getBoundingClientRect();
          return { wraps: bs.filter((x) => lines(x.querySelector('.nm')) > 1).map((x) => x.dataset.id),
            feet: bs.filter((x) => (x.querySelector('.foot')?.getBoundingClientRect().height ?? 99) > 20).map((x) => x.dataset.id),
            sharpes: bs.filter((x) => x.querySelector('.foot .shp')?.textContent.startsWith('Sharpe ')).length,
            shown: a.top >= lr.top - 1 && a.bottom <= lr.bottom + 1 && a.left >= lr.left - 1 && a.right <= lr.right + 1, y: scrollY }; })()""")
        assert rows["wraps"] == [] and rows["feet"] == [] and rows["sharpes"] >= 15, f"strategy rows at {w}px: {rows}"
        assert rows["shown"] and rows["y"] == 0, f"a link to one strategy should bring its row into the list without moving the page at {w}px: {rows}"
        if w > 860:
            lp.goto(BASE + "/lab.html", wait_until="networkidle"); wait(lp, "window.__pageReady === true")
            FADE = "(() => { const L = document.querySelector('#stratList'); return [L.classList.contains('at-end'), getComputedStyle(L).maskImage]; })()"
            end, mask = lp.evaluate(FADE)
            assert not end and "calc(100% - 64px)" in mask, f"the list should fade at its foot while more strategies are below at {w}px: {end} {mask}"
            lp.evaluate("(() => { const L = document.querySelector('#stratList'); L.scrollTop = L.scrollHeight; })()"); lp.wait_for_timeout(150)
            end, mask = lp.evaluate(FADE)
            assert end and "calc(100% - 64px)" not in mask, f"at the end of the list its foot should be clear at {w}px: {mask}"
        lx.close()

    # "Who it is for": the six pictures keep their words at 11 px or more at every width, none cut off by the frame,
    # "SIGNED VERDICT" inside its box and nothing under the "Illustration" caption. A box under 400 px wide, or one that
    # would show the whole picture at under 0.82 of its size, frames it tighter, and from 760 px down the list and the
    # picture share one column (beside it the picture was 257 to 315 px wide). Drawn whole in a 1.5:1 box, a 390 px
    # phone showed these words at 6.8 px; between 400 and 530 px wide they were still 9.7 to 10.9 px.
    ART = """(() => { document.getAnimations().forEach((x) => { if (x.effect?.getComputedTiming().iterations === Infinity) x.cancel(); else x.finish(); });
      const a = document.querySelector('#accArt'), s = a.querySelector('svg'), r = a.getBoundingClientRect(), k = s.getCTM().a, out = [];
      for (const t of s.querySelectorAll('text')) { const px = parseFloat(getComputedStyle(t).fontSize) * k, q = t.getBoundingClientRect();
        if (px < 10.95) out.push(`${t.textContent} ${px.toFixed(1)}px`);
        if (q.left < r.left - .5 || q.right > r.right + .5 || q.top < r.top - .5 || q.bottom > r.bottom + .5) out.push(`${t.textContent} cut off`); }
      const sv = [...s.querySelectorAll('text')].find((t) => t.textContent === 'SIGNED VERDICT'), box = s.querySelector('rect.pulse');
      if (sv && sv.getBoundingClientRect().right > box.getBoundingClientRect().right) out.push('SIGNED VERDICT outside its box');
      const cap = a.querySelector('.cap').getBoundingClientRect();
      for (const e of s.querySelectorAll('text, rect, circle')) { const q = e.getBoundingClientRect(); if (q.width && q.right > cap.left && q.left < cap.right && q.bottom > cap.top && q.top < cap.bottom) out.push(`${e.textContent || e.tagName} under the caption`); }
      return out; })()"""
    for w in (1440, 1024, 768, 700, 600, 540, 480, 460, 390, 360):
        ax = b.new_context(viewport={"width": w, "height": 900}, has_touch=w < 500, is_mobile=w < 500, reduced_motion="reduce")
        ap = ax.new_page(); ap.on("pageerror", lambda e: errors.append(str(e)))
        ap.goto(BASE + "/classic.html", wait_until="networkidle"); wait(ap, "window.__landingReady === true")
        ap.evaluate("document.querySelector('#accArt').scrollIntoView({ block: 'center', behavior: 'instant' })")
        for art in ("prop", "market", "copy", "community", "students", "own"):
            if art != "prop": ap.evaluate(f"document.querySelector('[data-art={art}]').click()"); ap.wait_for_timeout(80)
            bad = ap.evaluate(ART)
            assert not bad, f"the '{art}' picture at {w}px: {bad}"
        ax.close()

    # The 404 chart's two words stay at 11 px on the narrowest phones (9.9 px at 360 px).
    for w in (390, 360):
        fx = b.new_context(viewport={"width": w, "height": 800}, has_touch=True, is_mobile=True)
        fp = fx.new_page(); fp.goto(BASE + "/404.html", wait_until="networkidle")
        px = fp.evaluate("[...document.querySelectorAll('.nf-chart .nf-isl, .nf-chart .nf-lbl')].map((t) => +(parseFloat(getComputedStyle(t).fontSize) * t.getCTM().a).toFixed(2))")
        assert len(px) == 2 and min(px) >= 10.95, f"the 404 chart's words at {w}px: {px}"
        fx.close()

    # The "i" marks are an italic serif letter at 12 px (the 9 px monospaced one read as a speck) and answer a pointer
    # over 24 px or more.
    ix = b.new_context(viewport={"width": 1440, "height": 900}); ip = ix.new_page(); ip.on("pageerror", lambda e: errors.append(str(e)))
    for path in ("/overview.html", "/screen.html"):
        ip.goto(BASE + path, wait_until="networkidle"); wait(ip, "[...document.querySelectorAll('.i-tip')].some((t) => t.offsetWidth)")
        tips = ip.evaluate("""[...document.querySelectorAll('.i-tip')].filter((t) => t.offsetWidth).map((t) => { const cs = getComputedStyle(t);
          return [parseFloat(cs.fontSize), cs.fontStyle, t.offsetWidth - 2 * parseFloat(getComputedStyle(t, '::before').left)]; })""")
        assert all(t[0] >= 12 and t[1] == "italic" and t[2] >= 24 for t in tips), f"the i marks on {path}: {tips[:3]}"
    ix.close()

    # On a phone the landing page's engine cards are one row to swipe: the arrows and the count follow, every card's content
    # loads though most start off to the side, the next card shows at the edge, and the page itself never scrolls sideways.
    dkc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion="reduce"); dk = dkc.new_page(); dk.on("pageerror", lambda e: errors.append(str(e)))
    dk.goto(BASE + "/classic.html", wait_until="networkidle"); wait(dk, "window.__landingReady === true")
    dk.evaluate("document.getElementById('deck').scrollIntoView({ block: 'center', behavior: 'instant' })")
    wait(dk, "document.getElementById('repJson').textContent.length > 20", 30000)
    box = dk.evaluate("(() => { const d = document.getElementById('deck'), c = [...d.children].map((x) => x.getBoundingClientRect()); return [d.offsetHeight, c[0].right, c[1].left, document.documentElement.scrollWidth - innerWidth, new Set(c.map((x) => Math.round(x.top))).size]; })()")
    assert box[0] < 760 and box[1] < 390 and box[2] < 390 and box[3] <= 0 and box[4] == 1, f"the engine cards should be one row with the next card in sight: {box}"
    assert dk.inner_text("#deckN") == "1 of 7" and dk.is_disabled("#deckPrev")
    wait(dk, "!!document.querySelector('#topList li.sum')", 30000)
    for w in (430, 390, 375, 360, 320):
        dk.set_viewport_size({"width": w, "height": 844}); dk.wait_for_timeout(150)
        out = dk.evaluate("[...document.querySelectorAll('#deck .mx-f')].flatMap((c) => { const edge = (e) => { const x = e.parentElement.closest('.mx-f-viz, .mx-chal, .mx-luck, .mx-zero, .mx-f'); return x.getBoundingClientRect().right - (x.matches('.mx-zero') ? 0 : 6); }; return [...c.querySelectorAll('span, b, p, li, button, .mx-cb *')].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > edge(e) && !e.closest('pre')).map((e) => e.textContent.trim().slice(0, 30)); })")
        assert out == [], f"at {w}px these run out of their card: {out[:4]}"
    dk.set_viewport_size({"width": 390, "height": 844}); dk.wait_for_timeout(150)
    for k in range(2, 8):
        dk.click("#deckNext"); wait(dk, f"document.getElementById('deckN').textContent === '{k} of 7'", 5000)
    assert dk.is_disabled("#deckNext") and not dk.is_disabled("#deckPrev")
    last = dk.evaluate("(() => { const r = document.getElementById('deck').lastElementChild.getBoundingClientRect(); return [r.left, r.right]; })()")
    assert last[0] >= 0 and last[1] <= 390, f"the last card should be fully in view: {last}"
    dk.set_viewport_size({"width": 1024, "height": 768}); dk.wait_for_timeout(200)
    assert not dk.is_visible("#deckNav") and dk.evaluate("new Set([...document.getElementById('deck').children].map((x) => Math.round(x.getBoundingClientRect().top))).size") > 1, "wide screens keep the grid"
    dkc.close()

    # Overview opens with the answer, before any table of numbers, and shows the whole book: no row is hidden in a box that
    # scrolls. The two columns end close together, so no card leaves a hole beside it.
    ox = b.new_context(viewport={"width": 1440, "height": 900}); op = ox.new_page(); op.on("pageerror", lambda e: errors.append(str(e)))
    op.goto(BASE + "/overview.html", wait_until="networkidle"); wait(op, "window.__pageReady === true")
    st = op.evaluate("(() => { const s = document.getElementById('stand'), r = s.getBoundingClientRect(); return [r.bottom <= innerHeight, s.innerText, r.bottom <= document.getElementById('perf').getBoundingClientRect().top, [...s.querySelectorAll('a')].map((a) => a.getAttribute('href'))]; })()")
    assert st[0] and st[2] and "Not proven yet." in st[1] and len(st[3]) == 3, f"Overview should open with where the algorithm stands: {st}"
    al = op.evaluate("(() => { const t = document.querySelector('#alloc .tablewrap'), c = [...document.querySelectorAll('section[aria-label=Portfolio] > *')].map((x) => x.lastElementChild.getBoundingClientRect().bottom); return [t.scrollHeight - t.clientHeight, Math.abs(c[0] - c[1])]; })()")
    assert al[0] <= 1 and al[1] < 90, f"the allocation should be in full view, beside a column as tall: {al}"
    ox.close()

    # Strategies used in sequence: pick a version, switch tabs, pick another, go back, follow a link to a third. The page
    # must always be about one version: heading, list, answer and every tab, starting on the first tab.
    sq = b.new_context(viewport={"width": 1440, "height": 900}); s = sq.new_page(); s.on("pageerror", lambda e: errors.append(str(e)))
    def on_version(sid, name):
        wait(s, f"document.querySelector('#detail .detail-head h2')?.textContent === {name!r} && !document.querySelector('#detail').matches('.swapping')", 6000)
        s.wait_for_timeout(400)
        st = s.evaluate("""[[...document.querySelectorAll('#stratList [aria-current=true]')].map((x) => x.dataset.id), [...document.querySelectorAll('#detail [role=tab]')].map((t) => t.getAttribute('aria-selected')),
          [...document.querySelectorAll('#detail [role=tabpanel]')].map((p) => p.hidden), document.querySelectorAll('#detail .vstand').length, location.hash]""")
        assert st[:4] == [[sid], ["true", "false", "false", "false"], [False, True, True, True], 1], f"{sid}: {st}"
        return st[4]
    s.goto(BASE + "/overview.html", wait_until="networkidle"); wait(s, "window.__pageReady === true")
    overview = s.inner_text("#stand")
    s.goto(BASE + "/lab.html", wait_until="networkidle"); wait(s, "window.__pageReady === true")
    on_version("champion", "Champion")
    # The champion's page and Overview answer the question in the same words.
    for line in s.locator("#detail .vstand p").all_inner_texts()[:2]:
        assert line in overview, f"Overview and Strategies should say the same: {line!r} / {overview!r}"
    s.click("#tab-2"); assert not s.is_hidden("#panel-2")
    s.click("#stratList [data-id=weekly]"); assert on_version("weekly", "Weekly rebalance") == "#weekly"
    s.click("#tab-1"); assert "trades every" in s.inner_text("#panel-1").lower()
    s.click("#stratList [data-id=equal-partial]"); assert on_version("equal-partial", "Equal rules, half-way trading") == "#equal-partial"
    assert "above" not in s.inner_text("#panel-0").lower().split("signal generation")[0], "no pointer to another page's text"
    s.click("#detail [data-tab]"); assert not s.is_hidden("#panel-1"), "Compare with champion opens Settings"
    s.keyboard.press("ArrowRight"); assert not s.is_hidden("#panel-2") and s.is_hidden("#panel-1")
    s.evaluate("location.hash = 'spy'"); on_version("spy", "SPY")
    assert "yardstick" in s.inner_text("#detail .vstand")
    s.go_back(); wait(s, "location.hash === '#equal-partial'"); on_version("equal-partial", "Equal rules, half-way trading")
    s.go_forward(); on_version("spy", "SPY")
    s.goto(BASE + "/lab.html#kalman"); on_version("kalman", "Kalman trend")
    sq.close()

    # On a phone the long parts of Overview and Strategies wait behind a button. Everything is still in the page, one tap
    # shows it, it stays shown when the period changes, a wider screen and print show it without asking.
    fx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True); f = fx.new_page(); f.on("pageerror", lambda e: errors.append(str(e)))
    SEEN = "s => [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length).length"
    f.goto(BASE + "/overview.html", wait_until="networkidle"); wait(f, "window.__pageReady === true")
    assert f.evaluate(SEEN, "#perf .metric") == 4 and f.locator("#perf .metric").count() == 8
    held = f.locator("#alloc tbody tr").count()
    assert f.evaluate(SEEN, "#alloc tbody tr") == min(held, 6), "five funds and cash show first"
    f.locator("[data-fold=figures]").tap(); f.locator("[data-fold=holdings]").tap()
    assert f.evaluate(SEEN, "#perf .metric") == 8 and f.evaluate(SEEN, "#alloc tbody tr") == held
    f.locator("#period [data-k='1M']").tap(); f.wait_for_timeout(300)
    assert f.evaluate(SEEN, "#perf .metric") == 8, "the figures stay open when the period changes"
    f.locator("[data-fold=figures]").tap(); f.locator("#period [data-k=MAX]").tap(); f.wait_for_timeout(300)
    assert f.evaluate(SEEN, "#perf .metric") == 4
    f.emulate_media(media="print"); assert f.evaluate(SEEN, "#perf .metric") == 8 and f.evaluate(SEEN, "#alloc tbody tr") == held
    f.emulate_media(media="screen")
    f.goto(BASE + "/lab.html", wait_until="networkidle"); wait(f, "window.__pageReady === true")
    assert not f.is_visible("#panel-0 .prose") and f.is_visible("#panel-0 .legs")
    f.locator("[data-fold=rules]").tap(); assert f.is_visible("#panel-0 .prose")
    f.locator("#tab-1").tap(); rows = f.locator("#panel-1 tbody tr:not(.sd-g)").count()
    assert f.evaluate(SEEN, "#panel-1 tbody tr:not(.sd-g)") < rows
    f.locator("[data-fold=settings]").tap(); assert f.evaluate(SEEN, "#panel-1 tbody tr:not(.sd-g)") == rows
    assert f.evaluate("document.documentElement.scrollWidth") <= 390
    f.set_viewport_size({"width": 1024, "height": 800}); f.wait_for_timeout(200)
    assert not f.is_visible("[data-fold=settings]") and f.evaluate(SEEN, "#panel-1 tbody tr:not(.sd-g)") == rows
    fx.close()

    # Pages hold still while they load, on any screen. Strategies and Evidence keep the room their content will take, so
    # a tall screen never shows the footer mid-page before the content pushes it away (layout shift was 0.13 on
    # Strategies and 0.07 on Evidence at 1280x1300). From 800 to 1019 px the status under Overview's and Backtest's
    # titles has its own row from the first paint (it moved there once filled and pushed the page down 38 px). Every
    # page preloads its monospaced font, so text set in it does not re-flow when the font arrives (it nudged Backtest's
    # and Screening's forms 3 to 7 px).
    for path, w, h in (("/lab.html", 1280, 1300), ("/lab.html", 1920, 1300), ("/evidence.html", 1280, 1300),
                       ("/overview.html", 900, 1000), ("/overview.html", 1000, 1000), ("/backtest.html", 900, 1000)):
        sx = b.new_context(viewport={"width": w, "height": h})
        sx.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
        sp = sx.new_page(); sp.on("pageerror", lambda e: errors.append(str(e)))
        sp.goto(BASE + path, wait_until="networkidle"); wait(sp, "window.__pageReady === true"); sp.wait_for_timeout(600)
        shift = sp.evaluate("window.__cls")
        assert shift < 0.005, f"layout shift {shift:.4f} on {path} at {w}x{h}"
        sx.close()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for name in ("index.html", "classic.html", "overview.html", "lab.html", "backtest.html", "evidence.html", "screen.html", "report.html", "privacy.html", "terms.html", "404.html"):
        head = open(os.path.join(root, name), encoding="utf-8").read().split("</head>")[0]
        for font in ("geist-latin-var.woff2", "geist-mono-latin-var.woff2"):
            assert f'<link rel="preload" href="/vendor/fonts/{font}" as="font" type="font/woff2" crossorigin />' in head, f"{name} should preload {font}"
    # The landing page's top-five list is its finished height before the run fills it, at the widths where its summary
    # takes three lines (320 px) or two just above where a phone's room was held (521 to 525 px): it grew 48 px and
    # 16 px there. Its rows keep to one line.
    for w in (320, 360, 375, 522):
        tx = b.new_context(viewport={"width": w, "height": 800}, has_touch=w < 500, is_mobile=w < 500, reduced_motion="reduce")
        tq = tx.new_page(); tq.on("pageerror", lambda e: errors.append(str(e)))
        tq.goto(BASE + "/classic.html", wait_until="networkidle"); wait(tq, "window.__landingReady === true")
        h0 = tq.evaluate("document.querySelector('#topList').offsetHeight")
        tq.evaluate("document.querySelector('#runBatch').scrollIntoView({ block: 'center' })")
        wait(tq, "!!document.querySelector('#topList li.sum')", 30000)
        h1, rows = tq.evaluate("[document.querySelector('#topList').offsetHeight, [...document.querySelectorAll('#topList li:not(.sum)')].map((li) => li.offsetHeight)]")
        assert h1 == h0, f"the top-five list grew from {h0}px to {h1}px when the run finished at {w}px"
        assert max(rows) < 32, f"a top-five row broke over two lines at {w}px: {rows}"
        tx.close()

    # Evidence: the champion's health checks share one grid, so on a computer every explanation starts at the same place
    # (beside the short "Yes" badge the first one started 123 px further left). On a phone each badge keeps to the right
    # of its check's name and the explanation runs under both.
    for w in (1440, 1024, 390):
        hx = b.new_context(viewport={"width": w, "height": 900}, has_touch=w < 500, is_mobile=w < 500)
        hp = hx.new_page(); hp.on("pageerror", lambda e: errors.append(str(e)))
        hp.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(hp, "window.__pageReady === true")
        if w < 500: hp.locator("#paper [data-fold=checks]").tap()  # the explanations are one tap away on a phone
        rows = hp.evaluate("""[...document.querySelectorAll('#health .hchecks li')].map((li) => { const q = (s) => li.querySelector(s).getBoundingClientRect();
          return { h: Math.round(q('h4').left), bl: Math.round(q('.badge').left), br: Math.round(q('.badge').right), p: Math.round(q('p').left), card: Math.round(li.getBoundingClientRect().right) }; })""")
        assert len(rows) >= 3, f"the health checks did not render at {w}px: {rows}"
        if w > 760:
            assert len({r["p"] for r in rows}) == 1 and len({r["bl"] for r in rows}) == 1, f"the health checks should share columns at {w}px: {rows}"
        else:
            assert all(r["p"] == r["h"] and r["br"] == rows[0]["br"] and r["card"] - r["br"] < 4 for r in rows), f"the health checks on a phone at {w}px: {rows}"
        hx.close()

    # Larger text. A browser set to "large" or "very large" text (24 or 32px instead of 16) scales everything set in rem.
    # The layout's breakpoints are in em, so they follow it: nothing may be pushed past the screen edge, where the page
    # clips it. Each case runs in a real browser profile with that setting. Before, at 24px a 1280px window lost its
    # "Check a backtest" button and the search box to the right of the screen, and on a 390px phone at 32px the whole
    # Backtest form, its Run button, both footers' link columns and several badges ran off the edge.
    import json, tempfile

    def big_text(px):
        d = tempfile.mkdtemp(prefix="big-text-"); os.makedirs(d + "/Default")
        json.dump({"webkit": {"webprefs": {"default_font_size": px, "default_fixed_font_size": round(px * .8), "minimum_font_size": 0}}}, open(d + "/Default/Preferences", "w"))
        return d

    # text that ends past the screen edge or past the edge of a box that clips it, outside the places built to scroll
    CUT = """(root) => { const out = [];
      const scroller = (el) => { for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { if (['auto', 'scroll'].includes(getComputedStyle(a).overflowX)) return true; } return false; };
      const clip = (el, r) => { for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if ((o === 'clip' || o === 'hidden') && r.right > a.getBoundingClientRect().right + 1) return a; } return null; };
      for (const el of document.querySelectorAll(root.split(',').map((r) => r.trim() + ' *').join(','))) {
        if (el.closest('svg, [hidden], script, style, pre, .visually-hidden, .mx-eras-stick, .mx-tape, .mx-mq-view')) continue;
        const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || s.textOverflow === 'ellipsis') continue;
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect();
        if (!r.width || !r.height || scroller(el)) continue;
        if (r.right > innerWidth + 1 || clip(el, r)) out.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\\s+/)[0] : '') + ' "' + el.textContent.trim().slice(0, 24) + '"');
      }
      return [...new Set(out)].slice(0, 6); }"""

    bx = p.chromium.launch_persistent_context(big_text(24), executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"], viewport={"width": 1280, "height": 800})
    bp = bx.new_page(); bp.on("pageerror", lambda e: errors.append(str(e)))
    bp.goto(BASE + "/overview.html", wait_until="networkidle"); wait(bp, "window.__pageReady === true")
    assert bp.evaluate("getComputedStyle(document.documentElement).fontSize") == "24px", "the test browser did not take the larger default text"
    top = bp.evaluate("""[...document.querySelectorAll('#top .brand, #top .iconbtn, #top .status-chip, #top .cta-white')].filter((e) => e.offsetWidth).map((e) => [e.className || e.tagName, Math.round(e.getBoundingClientRect().right)])""")
    assert top and all(r <= 1280 for _, r in top), f"the header runs past the right edge at 24px text on a 1280px window: {top}"
    assert bp.evaluate("getComputedStyle(document.querySelector('#menuBtn')).display") != "none", "with 24px text a 1280px window has the menu layout, not the full header"
    bx.close()
    for px, w, pages in ((24, 390, ("/", "/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html", "/report.html")), (32, 390, ("/", "/backtest.html", "/lab.html", "/privacy.html"))):
        bx = p.chromium.launch_persistent_context(big_text(px), executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"], viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True)
        for pg in pages:
            bp = bx.new_page(); bp.on("pageerror", lambda e: errors.append(str(e)))
            bp.goto(BASE + pg, wait_until="networkidle"); wait(bp, "window.__pageReady === true || window.__verifyReady === true || !!document.querySelector('#foot :is(.footer-in, .plain-in)')")
            wait(bp, "!!document.querySelector('#foot :is(.footer-in, .plain-in)')", 10000)
            cut = bp.evaluate(CUT, "main, #foot")
            assert not cut, f"text runs off the screen on {pg} at {px}px default text on a {w}px phone: {cut}"
            bp.close()
        bx.close()
    # The report itself, with every part open. The Benchmark column used to run off a phone's edge at 20px and 24px, and at
    # 32px the score's figures did too. More years than fit start at the latest.
    for px, w in ((20, 320), (24, 390), (32, 390)):
        bx = p.chromium.launch_persistent_context(big_text(px), executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"], viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True)
        bp = bx.new_page(); bp.on("pageerror", lambda e: errors.append(str(e)))
        bp.goto(BASE + "/", wait_until="networkidle"); wait(bp, "window.__verifyReady === true")
        bp.click("[data-sample=honest]"); bp.wait_for_selector("#result1 .actions", state="attached")
        bp.evaluate("document.querySelectorAll('#result1 [data-rfold][aria-expanded=false]').forEach((x) => x.click())"); bp.wait_for_timeout(400)
        cut = bp.evaluate(CUT, "#result1")
        assert not cut and bp.evaluate("document.querySelector('#result1 .conditions td.n').offsetWidth > 0"), f"the report runs off a {w}px screen at {px}px default text: {cut}"
        assert bp.evaluate("(() => { const o = document.querySelector('.yrs ol').getBoundingClientRect(), y = document.querySelector('.yrs li:last-child .y-yr').getBoundingClientRect(); return y.right <= o.right + 1; })()"), f"the latest year is out of sight at {px}px"
        bx.close()
    bx = p.chromium.launch_persistent_context(big_text(24), executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"], viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    bp = bx.new_page(); bp.on("pageerror", lambda e: errors.append(str(e)))
    bp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(bp, "window.__landingReady === true")
    cut = bp.evaluate(CUT, ".mx-foot, #topList, #zoo")
    assert not cut, f"text runs off the screen on the home page's footer, top five or zoo at 24px default text: {cut}"
    bx.close()

    # Forced colours (Windows High Contrast): the browser replaces every colour with the user's palette and drops
    # shadows, so a current option shown only by a tint or a shadow looked like all the others. Each current option must
    # now differ from its neighbours in something the palette keeps (fill, text colour, outline, underline).
    fx = b.new_context(viewport={"width": 1280, "height": 900}, forced_colors="active", reduced_motion="reduce")
    SIG = """(e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.color, s.borderBottomColor, s.outlineStyle === 'none' ? '' : s.outlineWidth + s.outlineColor, s.textDecorationLine].join('|'); }"""
    # The report's drawings kept their numbers but lost every bar, the score inside its ring and the logo's compass.
    fp = fx.new_page(); fp.on("pageerror", lambda e: errors.append(str(e)))
    fp.goto(BASE + "/", wait_until="networkidle"); wait(fp, "window.__verifyReady === true")
    fp.click("[data-sample=honest]"); fp.wait_for_selector("#result1 .actions", state="attached")
    fp.evaluate("document.querySelectorAll('#result1 [data-rfold][aria-expanded=false]').forEach((x) => x.click())"); fp.wait_for_timeout(300)
    gone = fp.evaluate("""() => { const page = getComputedStyle(document.body).backgroundColor, out = [];
      for (const [sel, prop] of [['.y-bar', 'backgroundColor'], ['.y-bm', 'backgroundColor'], ['.cbar i', 'backgroundColor'], ['.clegend b', 'backgroundColor'], ['.ddr-track i', 'backgroundColor'], ['.ddr dt i', 'backgroundColor'], ['.parts .bar i', 'backgroundColor'], ['.gauge text', 'fill'], ['.brand svg path', 'fill'], ['.brand svg circle', 'stroke']]) {
        const all = [...document.querySelectorAll(sel)]; if (!all.length) out.push('no ' + sel);
        if (all.some((e) => { const c = getComputedStyle(e)[prop]; return c === page || c === 'rgba(0, 0, 0, 0)'; })) out.push(sel); }
      return out; }""")
    assert not gone, f"in forced colours these parts of the report cannot be seen: {gone}"
    fp.close()
    fp = fx.new_page(); fp.on("pageerror", lambda e: errors.append(str(e)))
    fp.goto(BASE + "/overview.html", wait_until="networkidle"); wait(fp, "window.__pageReady === true")
    on, off = fp.evaluate(SIG, fp.query_selector("#period button[aria-pressed=true]")), fp.evaluate(SIG, fp.query_selector("#period button[aria-pressed=false]"))
    assert on != off, f"in forced colours the chosen period looks like the others: {on}"
    cur, other = fp.evaluate(SIG, fp.query_selector("#top .nav a[aria-current=page]")), fp.evaluate(SIG, fp.query_selector("#top .nav a:not([aria-current])"))
    assert cur != other, f"in forced colours the current page in the header looks like the others: {cur}"
    fp.goto(BASE + "/lab.html", wait_until="networkidle"); wait(fp, "window.__pageReady === true")
    wait(fp, "!!document.querySelector('.tabs button[aria-selected=true]') && !!document.querySelector('.strat-list button[aria-current=true]')")
    on, off = fp.evaluate(SIG, fp.query_selector(".tabs button[aria-selected=true]")), fp.evaluate(SIG, fp.query_selector(".tabs button[aria-selected=false]"))
    assert on != off, f"in forced colours the chosen tab looks like the others: {on}"
    assert fp.evaluate("getComputedStyle(document.querySelector('.tabs button[aria-selected=false]')).borderBottomColor") == fp.evaluate("getComputedStyle(document.body).backgroundColor"), "in forced colours the tabs that are not chosen should not be underlined"
    row, rest = fp.evaluate(SIG, fp.query_selector(".strat-list button[aria-current=true]")), fp.evaluate(SIG, fp.query_selector(".strat-list button:not([aria-current=true])"))
    assert row != rest and row.split("|")[3], f"in forced colours the chosen strategy in the list is not outlined: {row} vs {rest}"
    fx.close()

    # The search palette finds the plain-words guide (searching "sharpe" used to list only pages and results), and
    # following the link opens the guide as well as scrolling to it.
    pq = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"); pp = pq.new_page(); pp.on("pageerror", lambda e: errors.append(str(e)))
    pp.goto(BASE + "/overview.html", wait_until="networkidle"); wait(pp, "window.__pageReady === true")
    pp.keyboard.press("Control+k"); pp.wait_for_selector("#palQ:visible"); pp.fill("#palQ", "glossary"); pp.wait_for_timeout(200)
    assert "Terms in plain words" in pp.evaluate("document.querySelector('#palList')?.innerText || ''"), "the search palette should offer the plain-words guide"
    pp.keyboard.press("Enter"); pp.wait_for_url("**/evidence.html#evGloss"); wait(pp, "document.getElementById('evGloss')?.open === true")
    pq.close()
    # Overview on a phone holds still while it loads: the market note is one line and reserves one line, not two.
    ps = b.new_context(viewport={"width": 390, "height": 844}); sp = ps.new_page(); sp.on("pageerror", lambda e: errors.append(str(e)))
    sp.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
    sp.goto(BASE + "/overview.html", wait_until="networkidle"); sp.wait_for_timeout(1200)
    cls = sp.evaluate("window.__cls")
    assert cls < 0.005, f"Overview at 390px shifts while loading (layout shift {cls:.4f})"
    ps.close()
    # When the published records fail to load, Overview and the landing page say so instead of showing blanks.
    for path, sel, want in (("/overview.html", "#perfNote", "could not be loaded"), ("/overview.html", "#stand", "could not be loaded"), ("/classic.html", "#cases", "could not be loaded")):
        nc = b.new_context(viewport={"width": 1440, "height": 900}); npg = nc.new_page(); npg.on("pageerror", lambda e: errors.append(str(e)))
        npg.route("**/research/**", lambda r: r.abort())
        npg.goto(BASE + path, wait_until="load"); npg.wait_for_timeout(1500)
        txt = npg.evaluate(f"document.querySelector('{sel}')?.innerText || ''")
        assert want in txt, f"{path} with no records should say so in {sel}, got: {txt!r}"
        nc.close()
    # With no paper record, Strategies says "Status unavailable" instead of calling every version "Experimental".
    lc = b.new_context(viewport={"width": 1440, "height": 900}); lp = lc.new_page(); lp.on("pageerror", lambda e: errors.append(str(e)))
    lp.route("**/research/**", lambda r: r.abort())
    lp.goto(BASE + "/lab.html", wait_until="load"); lp.wait_for_timeout(1500)
    lab_txt = lp.evaluate("document.querySelector('main').innerText")
    assert "STATUS UNAVAILABLE" in lab_txt.upper(), "Strategies with no record should say status unavailable"
    assert lab_txt.upper().count("EXPERIMENTAL") == 0, "no version should be labelled Experimental when the record did not load"
    lc.close()
    # A system-wide "more contrast" setting firms up the lines and the secondary text.
    for mode, want in (("no-preference", False), ("more", True)):
        hc = b.new_context(viewport={"width": 1280, "height": 800}, contrast=mode); hp = hc.new_page(); hp.goto(BASE + "/lab.html", wait_until="load")
        line = hp.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--line').trim()")
        assert ("0.32" in line or ".32" in line) == want, f"contrast {mode}: --line is {line}"
        hc.close()
    # The collapsible panels show a chevron (their block/flex summaries lose the browser's triangle).
    dc = b.new_context(viewport={"width": 1280, "height": 800}); dp = dc.new_page()
    for u, sel in (("/evidence.html", "#evGloss"), ("/screen.html", ".rules")):
        dp.goto(BASE + u, wait_until="load")
        shown = dp.evaluate("(s) => getComputedStyle(document.querySelector(s + ' > summary'), '::after').content", sel)
        assert shown not in ("none", "normal"), f"{u}: the disclosure panel has no chevron"
    dc.close()
    # Mouse: the landing page's small links (the legal links, the screening link) answer a click just outside their text.
    mc = b.new_context(viewport={"width": 1280, "height": 800}); mp = mc.new_page(); mp.goto(BASE + "/classic.html", wait_until="load")
    for sel in (".mx-legal a", ".mx-link"):
        box = mp.locator(sel).first; box.scroll_into_view_if_needed(); bb = box.bounding_box()
        assert bb, sel
        hit = mp.evaluate("([x, y, s]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(s)); }", [bb["x"] + bb["width"] / 2, bb["y"] - 4, sel])
        assert hit, f"{sel} should answer a click 4px above its text"
    mc.close()
    # Printed, the dark landing page must become ink on white: hidden-until-scrolled blocks shown, no black footer,
    # and no text left in a pale colour that would vanish on paper.
    pc = b.new_context(viewport={"width": 794, "height": 1123}); pp = pc.new_page()
    pp.goto(BASE + "/classic.html", wait_until="load"); pp.wait_for_timeout(1200); pp.emulate_media(media="print")
    pr = pp.evaluate("""() => {
      const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      let pale = 0, hidden = 0;
      for (const e of document.querySelectorAll('main *')) {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2) && lum(getComputedStyle(e).color) > 0.5) pale++;
        if (e.classList.contains('rv') && getComputedStyle(e).opacity !== '1') hidden++;
      }
      return { pale, hidden, foot: getComputedStyle(document.querySelector('.mx-foot')).backgroundColor, body: getComputedStyle(document.body).backgroundColor };
    }""")
    assert pr["pale"] == 0 and pr["hidden"] == 0, f"landing prints with pale text or hidden blocks: {pr}"
    assert pr["foot"] in ("rgb(255, 255, 255)", "rgba(0, 0, 0, 0)") and pr["body"] == "rgb(255, 255, 255)", f"landing prints on a dark ground: {pr}"
    pc.close()
    # Printed policy, report-empty and backtest-empty pages must not carry white-on-white labels.
    for u, sel in [("/privacy.html", ".glance b"), ("/terms.html", ".doc h2"), ("/report.html", ".cert-empty h1"), ("/report.html", ".ce-steps b")]:
        qc = b.new_context(viewport={"width": 794, "height": 1123}); qp = qc.new_page()
        qp.goto(BASE + u, wait_until="load"); qp.wait_for_timeout(800); qp.emulate_media(media="print"); qp.wait_for_timeout(300)
        col = qp.evaluate("(s) => getComputedStyle(document.querySelector(s)).color", sel)
        assert col != "rgb(255, 255, 255)", f"{u} {sel} prints white on white"
        qc.close()
    # On a touch screen the landing page's demo sliders and the Screening "choose a file" buttons are finger-sized.
    sc = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); sp = sc.new_page()
    sp.goto(BASE + "/classic.html", wait_until="load"); sp.wait_for_timeout(800)
    hs = sp.evaluate("() => ['#cTarget', '#cLoss', '#luckN'].map((s) => document.querySelector(s).offsetHeight)")
    assert all(h >= 44 for h in hs), f"landing sliders are too short to tap: {hs}"
    sp.goto(BASE + "/screen.html", wait_until="load"); sp.wait_for_timeout(800)
    hit = sp.evaluate("""() => { const e = document.querySelector('#pick1'); const r = e.getBoundingClientRect(); const a = getComputedStyle(e, '::after'); return { h: r.height, ah: parseFloat(a.height), top: parseFloat(a.top) }; }""")
    assert hit["ah"] + 0 >= 40 or hit["h"] >= 40, f"choose-a-file button has a tiny tap area: {hit}"
    sc.close()
    # Data tables carry a name (their card's title) so a screen reader announces more than "table".
    nc = b.new_context(viewport={"width": 1280, "height": 900}); np_ = nc.new_page()
    for u, want in [("/overview.html", ["Current allocation", "What the tests found"]), ("/evidence.html", ["Cross-market check", "Shortcuts", "Forward paper record"])]:
        np_.goto(BASE + u, wait_until="load"); np_.wait_for_timeout(1800)
        names = np_.evaluate("() => [...document.querySelectorAll('table')].map((t) => t.getAttribute('aria-label') || '')")
        for w in want:
            assert any(n.startswith(w) for n in names), f"{u}: no table is named {w!r}: {names}"
    nc.close()
    # Every graphic big enough to notice is either named (role img + label) or hidden from assistive tech: no silent "image".
    gc2 = b.new_context(viewport={"width": 1280, "height": 900}); gp = gc2.new_page()
    for u in ["/classic.html", "/overview.html", "/lab.html", "/evidence.html"]:
        gp.goto(BASE + u, wait_until="load"); gp.wait_for_timeout(1800)
        bare = gp.evaluate("""() => [...document.querySelectorAll('main svg, main canvas')].filter((s) => {
          const r = s.getBoundingClientRect(); if (r.width < 24 || r.height < 24 || s.closest('[aria-hidden="true"]')) return false;
          const named = s.getAttribute('aria-label') || s.getAttribute('aria-labelledby') || s.querySelector('title');
          return !(named && ['img', 'group', 'figure'].includes(s.getAttribute('role')) || named && s.tagName === 'svg'); }).map((s) => s.tagName + ' ' + (s.closest('.card, section')?.querySelector('h2, h3')?.textContent || '').trim().slice(0, 30))""")
        assert not bare, f"{u}: unnamed, unhidden graphics: {bare}"
    gc2.close()
    # Overview and Evidence give every test the same question and the same word.
    for w in (1280, 390, 320):
        ec = b.new_context(viewport={"width": w, "height": 900}); eo = ec.new_page(); eo.on("pageerror", lambda e: errors.append(str(e)))
        eo.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(eo, "window.__pageReady === true")
        there = eo.evaluate("[...document.querySelectorAll('#evAns li')].map((li) => [li.querySelector('h3 a').lastChild.textContent, li.querySelector('.badge').textContent])")
        eo.goto(BASE + "/overview.html", wait_until="networkidle"); wait(eo, "window.__pageReady === true")
        here = eo.evaluate("[...document.querySelectorAll('#glance tbody tr')].map((r) => [r.querySelector('a').textContent, r.querySelector('.badge').textContent])")
        assert len(there) == 6 and here[:6] == there, f"Overview says {here}, Evidence says {there}"
        assert eo.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#glance td')].every((d) => d.scrollWidth <= d.clientWidth + 1)"), f"the answers fit at {w}px"
        if w != 320: eo.locator("#glance").screenshot(path=f"{OUT}/overview_answers_{w}.png")
        ec.close()
    # Strategies says what a version does in plain words first, and marks the steps it changes.
    for w in (1280, 390, 320):
        sc = b.new_context(viewport={"width": w, "height": 900}); sg = sc.new_page(); sg.on("pageerror", lambda e: errors.append(str(e)))
        for sid, changed in (("champion", 0), ("equal-partial", 2)):
            sg.goto(BASE + "/lab.html#" + sid, wait_until="networkidle"); sg.reload(wait_until="networkidle"); wait(sg, "window.__pageReady === true")
            assert sg.locator("#panel-0 .legs li").count() == 4 and sg.locator("#panel-0 .legs li.chg .badge").count() == changed, f"{sid}: steps"
            assert sg.evaluate("!!(document.querySelector('.legs').compareDocumentPosition(document.querySelector('#panel-0 .prose')) & Node.DOCUMENT_POSITION_FOLLOWING)"), "plain words come before the exact rules"
            assert sg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{sid} scrolls sideways at {w}px"
            if w != 320: sg.locator("#panel-0").screenshot(path=f"{OUT}/steps_{sid}_{w}.png")
        sg.evaluate("location.hash = '#spy'"); wait(sg, "document.querySelector('#detail h2').textContent === 'SPY'")
        assert sg.locator(".legs").count() == 0, "a benchmark follows no steps"
        sc.close()
    # Evidence opens with a short answer for each test, taken from the same records as the sections, and linked to them.
    for w in (1280, 768, 390, 320):
        ac = b.new_context(viewport={"width": w, "height": 900}); ap = ac.new_page(); ap.on("pageerror", lambda e: errors.append(str(e)))
        ap.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(ap, "window.__pageReady === true")
        got = ap.evaluate("""[...document.querySelectorAll('#evAns li')].map((li) => { const p = li.querySelector('p'), s = getComputedStyle(p); return { id: li.dataset.test, text: p.textContent, tag: li.querySelector('.badge').textContent, lines: Math.round(p.scrollHeight / parseFloat(s.lineHeight)), wide: li.scrollWidth > li.clientWidth + 1, section: !!document.getElementById(li.dataset.test) }; })""")
        assert [g["id"] for g in got] == ["holdout", "backcast", "crosscheck", "zoo", "shortcuts", "paper"] and all(g["section"] for g in got), got
        assert all(len(g["text"]) > 20 and g["tag"] != "…" and "could not" not in g["text"] and "—" not in g["text"] and not g["wide"] for g in got), got
        assert all(g["lines"] <= (3 if w <= 360 else 2) for g in got), f"an answer needs more lines than are held for it at {w}px: {got}"
        if w in (1280, 390): ap.locator("#evAns").screenshot(path=f"{OUT}/evidence_answers_{w}.png")
        if w == 390:
            ap.click("#evAns li[data-test='zoo'] a"); wait(ap, "location.hash === '#zoo'")
        ac.close()
    ac = b.new_context(viewport={"width": 390, "height": 900}); ap = ac.new_page(); ap.route("**/research/zoo.json", lambda r: r.abort())
    ap.goto(BASE + "/evidence.html", wait_until="networkidle"); wait(ap, "window.__pageReady === true")
    assert ap.inner_text("#evAns li[data-test='zoo'] p") == "This result could not be loaded." and ap.get_attribute("#evAns li[data-test='zoo'] a", "href") is None, "a missing record is said, with no dead link"
    ac.close()
    # A research file that is valid JSON but empty (a bad deploy) must not crash any page's script.
    for u in ["/classic.html", "/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"]:
        ec = b.new_context(viewport={"width": 1280, "height": 800}); ep = ec.new_page(); crashes = []
        ep.on("pageerror", lambda e: crashes.append(str(e)))
        ep.route("**/research/**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
        ep.goto(BASE + u, wait_until="load"); ep.wait_for_timeout(1500)
        assert not crashes, f"{u} throws on an empty research file: {crashes[:1]}"
        ec.close()
    # With scripts off, the pages that are drawn by script say so instead of sitting empty.
    for u in ["overview", "lab", "backtest", "evidence", "screen", "report"]:
        nc = b.new_context(java_script_enabled=False); npg = nc.new_page(); npg.goto(BASE + f"/{u}.html", wait_until="load")
        assert "needs JavaScript" in npg.inner_text("main"), f"{u}.html is silent without scripts"
        nc.close()
    # A finished backtest is announced to screen readers (the results appear away from the button).
    bc = b.new_context(viewport={"width": 1280, "height": 900}); bp = bc.new_page(); bp.on("pageerror", lambda e: errors.append(str(e)))
    bp.goto(BASE + "/backtest.html", wait_until="networkidle"); wait(bp, "window.__pageReady === true")
    assert bp.evaluate("document.getElementById('btLive')?.getAttribute('role')") == "status", "backtest needs a status region"
    bp.evaluate("document.getElementById('runBtn').click()")
    wait(bp, "/results are below/.test(document.getElementById('btLive')?.textContent || '')")
    assert "finished" in bp.evaluate("document.getElementById('vtoast')?.textContent || ''").lower(), "the toast announces the finish"
    bc.close()
    # On paper the verdict words use dark colours (the pale on-screen tints were nearly invisible on white).
    pc = b.new_context(viewport={"width": 1000, "height": 900}); pr = pc.new_page(); pr.on("pageerror", lambda e: errors.append(str(e)))
    pr.goto(BASE + "/lab.html", wait_until="networkidle"); wait(pr, "window.__pageReady === true"); pr.emulate_media(media="print")
    lum = pr.evaluate("""() => { const h = document.querySelector('h1 em, h1 i, h1 span'); if (!h) return 0; const c = getComputedStyle(h).color.match(/\\d+/g).map(Number); return (c[0] + c[1] + c[2]) / 3; }""")
    assert lum < 140, f"the accent word in the page title is too pale for print (brightness {lum})"
    pc.close()

    # The landing page's result cards take their words from the same place as Evidence, so they turn with the records.
    import json as _json
    def turned(route):
        d = _json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "research", "holdouts.json")))
        for r in d["runs"]:
            if r["type"] == "backcast": r["results"]["portfolio"]["maxDD"] = 0.9
            if r["type"] == "crosscheck": r["results"]["champion"]["verdict"] = "Promising"
        route.fulfill(status=200, content_type="application/json", body=_json.dumps(d))
    for change, want in ((None, ["Ahead, but short", "Smaller falls only", "Not proven", "None pass"]), (turned, ["Ahead, but short", "No smaller falls", "Some pass", "None pass"])):
        wc = b.new_context(viewport={"width": 390, "height": 844}); wp = wc.new_page(); wp.on("pageerror", lambda e: errors.append(str(e)))
        if change: wp.route("**/research/holdouts.json", change)
        wp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(wp, "window.__landingReady === true && !!document.querySelector('#cases .badge')")
        got = wp.evaluate("[...document.querySelectorAll('#cases .badge, #bench .badge')].map((x) => x.textContent)")
        assert got == want, f"the landing cards should say what the records say: {got}"
        wc.close()
    # On a phone the chart of famous rules and the four layers stay short, with every rule and layer still shown.
    for w, tall_zoo, tall_how in ((390, 800, 1300), (320, 950, 1400)):
        sc2 = b.new_context(viewport={"width": w, "height": 844}); sp2 = sc2.new_page(); sp2.on("pageerror", lambda e: errors.append(str(e)))
        sp2.goto(BASE + "/classic.html", wait_until="networkidle"); wait(sp2, "window.__landingReady === true && document.querySelectorAll('#zoo li').length === 15")
        sp2.evaluate("document.getElementById('howSec').scrollIntoView({ behavior: 'instant' })"); wait(sp2, "[...document.querySelectorAll('#layers .res')].every((x) => /pass|warn|fail/.test(x.className))", 30000); sp2.wait_for_timeout(900)
        m = sp2.evaluate("""(() => { const h = (s) => Math.round(document.querySelector(s).getBoundingClientRect().height), box = (e) => e.getBoundingClientRect();
          return { zoo: h('#zooFig'), how: h('#howSec'), wide: document.documentElement.scrollWidth - innerWidth,
            names: [...document.querySelectorAll('#zoo .zn')].filter((n) => n.scrollWidth > n.clientWidth + 1).length,
            gap: Math.round(box(document.querySelector('#layers li.c4')).top - Math.max(...[...document.querySelectorAll('.slab')].map((s) => box(s).bottom))) }; })()""")
        assert m["zoo"] < tall_zoo and m["how"] < tall_how, f"the chart or the layers have grown tall again at {w}px: {m}"
        assert m["wide"] <= 0 and m["names"] == 0 and m["gap"] >= 0, f"at {w}px something is cut off or the stack sits under the first layer: {m}"
        sp2.locator("#zooFig").screenshot(path=f"{OUT}/landing_zoo_{w}.png")
        sc2.close()
    # Start-up runs in pieces, so the page can draw and answer while the rest is built: something urgent queued as the
    # first piece finishes runs before the drawings further down exist.
    yc = b.new_context(viewport={"width": 1440, "height": 900}); yp = yc.new_page()
    yp.add_init_script("new MutationObserver((_, o) => { if (document.querySelector('.mx-eras-track > :nth-child(2)')) { o.disconnect(); scheduler.postTask(() => { window.__between = !document.querySelector('#dialSvg').childElementCount; }, { priority: 'user-blocking' }); } }).observe(document, { childList: true, subtree: true });")
    yp.goto(BASE + "/classic.html", wait_until="networkidle"); wait(yp, "window.__landingReady === true")
    assert yp.evaluate("window.__between === true && !!document.querySelector('#dialSvg').childElementCount"), "the landing page builds everything in one long task again"
    yc.close()
    # Evidence on a phone: the two longest tests show the answer and a few rows; one tap shows the rest; a link to a
    # part of them still lands on it; paper and wider screens show everything.
    ec = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion="reduce")
    e = ec.new_page(); e.on("pageerror", lambda x: errors.append(str(x)))
    e.goto(BASE + "/evidence.html#health", wait_until="networkidle"); wait(e, "window.__pageReady === true")
    assert e.is_visible("#health h3"), "a link to the health checks should still land on them"
    SHOWN = "(sel) => [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).length"
    H = "(id) => document.getElementById(id).offsetHeight"
    for sid, most in (("crosscheck", 1300), ("paper", 1900)):
        assert e.evaluate(H, sid) < most, f"#{sid} on a phone is {e.evaluate(H, sid)}px tall"
    rows = (("#ccTable tbody tr", 1, 17), ("#crosscheck .hb.btnrow", 4, 17), ("#paperTable tbody tr", 2, 9))
    for sel, few, every in rows: assert e.evaluate(SHOWN, sel) == few, f"{sel} shows {e.evaluate(SHOWN, sel)} rows on a phone before a tap"
    assert not e.is_visible("#ccDetail") and not e.is_visible("#health .hchecks p[data-f]")
    e.locator("#crosscheck .hb.btnrow[data-id=champion]").tap(); assert e.is_visible("#ccDetail"), "a tapped bar should show its details"
    for f in ("rows", "funds"): e.locator(f"#crosscheck [data-fold={f}]").first.tap()
    for f in ("how", "checks", "books", "rule"): e.locator(f"#paper [data-fold={f}]").tap()
    for sel, few, every in rows: assert e.evaluate(SHOWN, sel) == every, f"a tap should show all of {sel}"
    assert e.evaluate(SHOWN, "#sections [data-f]:not(#ccDetail)") == e.evaluate("document.querySelectorAll('#sections [data-f]:not(#ccDetail)').length"), "every hidden part should be one tap away"
    e.locator("#ccTable th[data-sort=name]").tap(); e.wait_for_timeout(300)
    assert e.evaluate(SHOWN, "#ccTable tbody tr") == 17, "sorting should keep the opened rows"
    assert e.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 1
    e.reload(wait_until="networkidle"); wait(e, "window.__pageReady === true"); e.emulate_media(media="print")
    for sel, few, every in rows: assert e.evaluate(SHOWN, sel) == every, f"printing should show all of {sel}"
    # Backtest without market data: the published results on real prices come first, and follow the version picked.
    e.emulate_media(media="screen"); e.goto(BASE + "/backtest.html", wait_until="networkidle"); wait(e, "window.__pageReady === true")
    pub = e.inner_text("#btPub")
    for s in ("Champion", "Holdout", "1.28", "Backcast", "Cross-market", "Likely overfit"): assert s.lower() in pub.lower(), f"published results lack {s}: {pub}"
    assert not e.is_visible("select[name=exec]") and e.is_visible("#vSel") and e.is_visible("#runBtn"), "on a phone the form starts with the version and Run"
    e.select_option("#vSel", "erc"); pub = e.inner_text("#btPub")
    assert "Equal risk contribution" in pub and "not in this test" in pub.lower() and "1.28" not in pub, f"the figures should follow the version: {pub}"
    e.locator("#btMoreBtn").tap(); assert e.is_visible("select[name=exec]"), "the other settings should open on a tap"
    e.goto(BASE + "/backtest.html?cost=20", wait_until="networkidle"); wait(e, "window.__pageReady === true")
    assert e.is_visible("input[name=cost]"), "a link that carries settings should show them"
    ec.close()

    # Backtest: the version's settings come last in the form, so a version with a longer list never moves the Run button,
    # even when the page is painted before its script arrives.
    import time as _time
    vc = b.new_context(viewport={"width": 1440, "height": 900})
    vc.add_init_script("""window.__ry = new Set(); const f = () => { const r = document.querySelector('#runBtn'); if (r?.offsetHeight) window.__ry.add(Math.round(r.getBoundingClientRect().top + scrollY)); requestAnimationFrame(f); }; f();""")
    vp = vc.new_page(); vp.on("pageerror", lambda e: errors.append(str(e)))
    vp.route("**/ui/backtest.js", lambda r: (_time.sleep(0.4), r.continue_()))
    vp.goto(BASE + "/backtest.html?v=tranched", wait_until="networkidle"); wait(vp, "window.__pageReady === true && document.querySelector('#fixed').childElementCount > 0")
    ys = sorted(vp.evaluate("[...window.__ry]")); assert ys[-1] - ys[0] <= 1, f"the Run button moved while the page loaded: {ys}"
    vc.close()
    # The pages behind the front page look like it: the same buttons, the logo in the same place, no empty gap above the
    # heading, numbers only on real steps, and on a phone the two buttons of the QuantConnect page side by side.
    for w, h in ((1440, 900), (390, 844)):
        kc = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); kp = kc.new_page(); kp.on("pageerror", lambda e: errors.append(str(e)))
        kp.goto(BASE + "/", wait_until="networkidle"); left = kp.evaluate("document.querySelector('.brand').getBoundingClientRect().left")
        for u in ("/privacy.html", "/terms.html", "/quantconnect.html", "/report.html", "/no-such-page"):
            kp.goto(BASE + u, wait_until="networkidle")
            k = kp.evaluate("""() => { const at = (s) => document.querySelector(s)?.getBoundingClientRect(), css = (e, p) => getComputedStyle(e)[p]; return {
              left: at('.brand')?.left, gap: at('.doc h1') && at('.doc h1').top - at('.top').bottom, wide: document.documentElement.scrollWidth - innerWidth,
              btn: [...document.querySelectorAll('main .btn, main .mx-btn')].map((e) => [css(e, 'textTransform'), css(e, 'borderTopLeftRadius'), css(e, 'fontFamily').split(',')[0], e.offsetHeight >= 48]),
              tops: [...document.querySelectorAll('.qc-go .btn')].map((e) => Math.round(e.getBoundingClientRect().top)),
              nums: [...document.querySelectorAll('.doc h2')].filter((e) => getComputedStyle(e, '::before').content !== 'none').length }; }""")
            assert k["wide"] <= 0, f"{u} scrolls sideways at {w}px"
            assert all(x[0] == "none" and x[1] == "10px" and "Mono" not in x[2] and x[3] for x in k["btn"]), f"{u} has the old buttons at {w}px: {k['btn']}"
            assert k["left"] is None or abs(k["left"] - left) <= 1, f"{u} at {w}px: the logo jumps: {k}, home {left}"
            if k["gap"] is not None:
                assert k["gap"] <= 60, f"{u} at {w}px: a gap opens above the heading: {k}"
                assert k["nums"] == (3 if "quant" in u else 0), f"{u}: only steps are numbered: {k['nums']}"
            assert len(set(k["tops"])) <= 1, f"the two buttons should sit side by side at {w}px: {k['tops']}"
        kc.close()
    assert not errors, errors
    print("ui_pages ok", len(PAGES), "pages")
    b.close()
