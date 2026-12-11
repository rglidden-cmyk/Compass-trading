# Browser tests for every page of the platform: loads without errors under the strict CSP, no horizontal overflow on
# a phone, the command palette, and each page's main interaction. Market data is not configured in CI, so the pages
# must show unavailable states and only use data stamped SIMULATED when asked.
import os, sys, time
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
PAGES = ["/", "/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"]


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
        cur = page.get_attribute("#top .nav [aria-current=page]", "href") if pg != "/" else None
        assert pg == "/" or cur == pg, f"active nav {cur} on {pg}"
        name = pg.strip("/").replace(".html", "") or "index"
        page.screenshot(path=f"{OUT}/page_{name}.png")

    # Landing: headline resolves to the real text; results come from the records; FAQ opens.
    page.goto(BASE + "/", wait_until="networkidle"); wait(page, "window.__landingReady === true")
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
    page.click(".mx-fq:nth-child(2) .mx-show"); page.wait_for_timeout(500)
    assert page.is_visible("#a2") and page.is_hidden("#a1"), "FAQ: one answer open at a time"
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
    page.evaluate("document.querySelector('#eras').scrollIntoView()"); page.wait_for_timeout(600)
    if page.evaluate("document.querySelector('#eras').classList.contains('pin')"):
        x1 = page.evaluate("document.querySelector('#erasTrack').getBoundingClientRect().left")
        page.evaluate("scrollBy(0, innerHeight * 1.2)"); page.wait_for_timeout(600)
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
    assert not page.is_hidden("#panel-2")
    assert page.is_hidden("#panel-0") and page.is_hidden("#panel-1"), "the other tab panels must hide"
    # "Compare with champion" opens the settings side by side, not just the champion's own page.
    page.goto(BASE + "/lab.html#carry", wait_until="networkidle"); wait(page, "window.__pageReady === true")
    page.click("#detail [data-tab='1']")
    assert not page.is_hidden("#panel-1") and page.is_hidden("#panel-0")
    assert "changed" in page.inner_text("#panel-1").lower() and "carry" in page.inner_text("#detail .detail-head h2").lower()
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

    # Screening report: a growth-and-drawdown chart drawn from the checked returns, with the holdout shaded and a hover readout.
    page.goto(BASE + "/screen.html", wait_until="networkidle")
    page.click("text=Best of 40 tries"); page.wait_for_selector("#result1 .growth svg", timeout=30000)
    assert page.query_selector("#result1 .growth .g-hold"), "holdout should be shaded on the growth chart"
    page.wait_for_timeout(1200)  # the report scrolls itself into view first
    page.query_selector("#result1 .growth svg").scroll_into_view_if_needed(); page.wait_for_timeout(300)
    bb = page.query_selector("#result1 .growth svg").bounding_box(); page.mouse.move(bb["x"] + bb["width"] * 0.5, bb["y"] + bb["height"] * 0.3); page.wait_for_timeout(200)
    assert "Strategy" in page.inner_text("#result1 .g-read"), "hovering the growth chart should read out values"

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
        m.set_viewport_size({"width": w, "height": 900}); m.goto(BASE + "/", wait_until="networkidle")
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

    # The luck card draws the whole curve from the same function as the slider; the dot follows the slider.
    m.set_viewport_size({"width": 1440, "height": 900}); m.goto(BASE + "/", wait_until="networkidle")
    assert m.query_selector("#luckCurve path.ln"), "luck curve should be drawn"
    cx0 = m.get_attribute("#luckDot", "cx"); m.fill("#luckN", "150"); m.dispatch_event("#luckN", "input")
    assert m.get_attribute("#luckDot", "cx") != cx0, "the dot on the luck curve should follow the slider"
    assert m.query_selector(".mx-conv .out code"), "the file card should show a trade log becoming daily returns"
    # A certificate link without a token explains itself instead of a bare line.
    m.goto(BASE + "/report.html", wait_until="networkidle")
    assert "No certificate in this link" in m.inner_text("#cert") and m.query_selector("#cert a[href='/screen.html']")
    # Still layout on a phone: no screen of black under the passage chart.
    m.close()
    r = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    r.goto(BASE + "/", wait_until="networkidle")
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
    assert r.inner_text("#stratList .shp").startswith("· Sharpe ")

    # Layout shift on a phone: content that arrives after the first paint has its room kept, so nothing jumps.
    r.close()
    c = b.new_page(viewport={"width": 390, "height": 844})
    c.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });")
    for pg in ("/overview.html", "/lab.html", "/backtest.html", "/evidence.html", "/screen.html"):
        c.goto(BASE + pg, wait_until="networkidle"); c.wait_for_timeout(600)
        shift = c.evaluate("window.__cls")
        assert shift < 0.05, f"layout shift {shift:.3f} on {pg} at 390px"
    # The home page on a phone holds still as it fills in (each of these once pushed the page down): a heading keeps its
    # lines while its letters scramble, the setup terminal holds its longest step, and the challenge chart and the
    # top-five list are already their finished size before they fill.
    c.goto(BASE + "/", wait_until="networkidle"); wait(c, "window.__landingReady === true")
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
    c.set_viewport_size({"width": 390, "height": 844}); c.goto(BASE + "/", wait_until="networkidle"); wait(c, "window.__landingReady === true")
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
    m.goto(BASE + "/", wait_until="networkidle"); wait(m, "window.__landingReady === true")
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
            q.goto(BASE + "/", wait_until="load"); q.wait_for_timeout(300)
            early = q.evaluate("({ calm: document.documentElement.classList.contains('calm'), shown: getComputedStyle(document.querySelector('.rv')).opacity })")
            assert early == {"calm": True, "shown": "1"}, f"the Reduce motion switch should hold before the page's script runs: {early}"
            q.unroute("**/ui/landing.js")
        q.goto(BASE + "/", wait_until="networkidle"); wait(q, "window.__landingReady === true"); q.evaluate(RIMS)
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
    f.locator("#perf button.i-tip").nth(1).tap(); f.wait_for_timeout(200)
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
    cp.goto(BASE + "/", wait_until="networkidle"); wait(cp, "window.__landingReady === true")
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
    hp.goto(BASE + "/", wait_until="networkidle"); wait(hp, "window.__landingReady === true")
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
    tp.goto(BASE + "/", wait_until="networkidle"); wait(tp, "window.__landingReady === true")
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

    assert not errors, errors
    print("ui_pages ok", len(PAGES), "pages")
    b.close()
