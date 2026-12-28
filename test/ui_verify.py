"""Compass Verify page: hero cloud, single checks on the three samples, register + track, batch screen of 30,
sorting and detail, mobile layout, CSP intact (no bypass), and no upload of the user's data."""
import base64, datetime, json, math, os, re, sys, time, urllib.parse
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def wait(page, expr, timeout=20000):
    """Poll with page.evaluate: wait_for_function needs eval, which the strict CSP (correctly) blocks."""
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if page.evaluate(expr):
                return
        except Exception:
            pass
        time.sleep(0.15)
    raise AssertionError(f"timed out waiting for: {expr[:80]}")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(viewport={"width": 1366, "height": 900})  # CSP enforced: no bypass
    errors, posts = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("request", lambda r: r.method == "POST" and posts.append(r.url))
    page.goto(BASE + "/screen.html", wait_until="networkidle")
    wait(page, "window.__verifyReady === true")

    # Hero cloud draws something (non-transparent pixels) within a few seconds.
    wait(page, """() => { const c = document.querySelector('#cloud'); if (!c) return false;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++; return n > 20; }""", 15000)
    page.screenshot(path=f"{OUT}/verify_hero.png")

    # Honest sample → a positive verdict and all report sections.
    page.click(".samples [data-sample=honest]")
    page.wait_for_selector("#result1 [data-verdict]", timeout=20000)
    v = page.inner_text("#result1 [data-verdict]").strip()
    assert v in ("Verified", "Promising"), v
    txt = page.inner_text("#result1")
    for s in ("Why", "What to do next", "Key numbers", "How the score is made", "Without its best days", "Trading costs", "simulated"):
        assert s.lower() in txt.lower(), f"missing {s}"
    # The tables say what a figure is in plain words; the expert's name for it is small, after the words, never the label itself.
    plain = page.evaluate("[...document.querySelectorAll('#result1 td:first-child, #result1 h3')].map((e) => { const c = e.cloneNode(true); c.querySelectorAll('.term').forEach((t) => t.remove()); return c.textContent.trim(); })")
    assert len(plain) > 20 and not [t for t in plain if not t or any(w in t for w in ("holdout", "Out-of-sample", "Deflated", "PBO", "SPA", "Reality Check", "Data-flag"))], plain
    assert any(t.startswith("Return a year after tuning stopped") for t in plain), f"says which stretch the return covers: {plain}"
    assert "1 bps is 0.01% of each trade" in page.text_content("#result1")
    market = page.evaluate("[...document.querySelectorAll('#result1 .conditions tr')].map((r) => [...r.cells].map((c) => c.textContent.trim()))")
    assert market[0] == ["Average month", "Strategy", "Benchmark"] and len(market) == 6 and all(len(r) in (2, 3) and all(r) for r in market) and "capture" not in page.text_content("#result1 .conditions").replace("captured", ""), market
    # The chart is read from the keyboard as with a pointer, and says the same to a screen reader.
    # Until a day is picked, the line under it gives the whole record: where the last day ends, and the deepest fall.
    whole = page.inner_text("#result1 .g-read"); assert whole.startswith("Whole record") and "Deepest fall" in whole and "-" in whole.split("Deepest fall")[1], whole
    chart = page.locator("#result1 .growth svg"); chart.focus(); page.keyboard.press("End"); last = page.inner_text("#result1 .g-read"); page.keyboard.press("Home"); first = page.inner_text("#result1 .g-read")
    assert "Strategy 0.0%" in first and "+0.0%" not in first and "Strategy" in last and first != last, (first, last)
    ends = lambda t: re.findall(r"(?:Strategy|Benchmark)\s+(\S+%)", t); assert len(ends(whole)) == 2 and ends(whole) == ends(last), (whole, last)
    page.keyboard.press("ArrowRight"); said = chart.get_attribute("aria-valuetext"); shown = page.inner_text("#result1 .g-read")
    assert shown != first and said.split(":")[0] in shown and "strategy" in said and "below peak" in said and int(chart.get_attribute("aria-valuenow")) > 0, (said, shown)
    page.keyboard.press("Tab"); assert page.inner_text("#result1 .g-read") == whole, "the reading clears when the chart is left"
    page.screenshot(path=f"{OUT}/verify_report.png", full_page=False)
    # What to do next follows the verdict, and a step about a form field leads to that field.
    page.click(".samples [data-sample=overfit]")
    page.get_by_text("Stop adjusting it on these dates.").wait_for(timeout=20000)
    steps = page.locator("#result1 .next li").all_inner_texts()
    assert steps[0].startswith("Stop adjusting") and not any("Track it" in s for s in steps), steps
    # The lucky pick gives its date, so it is not asked for one. The martingale bot gives none, so it is, and the step leads there.
    assert page.locator("#result1 .next [data-field=mHoldout]").count() == 0, steps
    page.click(".samples [data-sample=martingale]")
    page.click("#result1 .next [data-field=mHoldout]")
    assert page.evaluate("document.activeElement.id") == "mHoldout", "the step should lead to the date field"
    page.click(".samples [data-sample=honest]")
    page.locator("#result1 .next [data-act=register]").wait_for(timeout=20000)
    # "Print / save PDF" prints only the report, on white paper with dark text.
    page.emulate_media(media="print")
    page.evaluate("document.body.classList.add('print-report')")
    pr = page.evaluate("""(() => ({ bg: getComputedStyle(document.body).backgroundColor, h: getComputedStyle(document.querySelector('#result1 h3') || document.body).color,
      batch: getComputedStyle(document.querySelector('#batch')).display, form: getComputedStyle(document.querySelector('#check > .grid')).display, report: getComputedStyle(document.querySelector('#result1')).display }))()""")
    assert pr["bg"] in ("rgb(255, 255, 255)", "rgba(0, 0, 0, 0)"), pr
    assert sum(int(c) for c in pr["h"][pr["h"].index("(") + 1:pr["h"].index(")")].split(",")[:3]) < 384, f"report text should print dark: {pr}"
    assert pr["batch"] == "none" and pr["form"] == "none" and pr["report"] != "none", pr
    page.evaluate("document.body.classList.remove('print-report')")
    page.emulate_media(media="screen")

    # The years behind "Consistency across years" are shown, one column each.
    assert page.locator("#result1 .yrs li").count() >= 5 and "complete years" in page.inner_text("#result1 .yrs"), "the report should show each year"
    crossed = """() => [...document.querySelectorAll('#result1 .yrs li')].filter((li) => { const b = li.querySelector('.y-plot b').getBoundingClientRect(), l = li.querySelector('.y-bm')?.getBoundingClientRect(), box = li.closest('ol').getBoundingClientRect();
      return b.top < box.top || b.bottom > li.querySelector('.y-yr').getBoundingClientRect().top + 1 || (l && l.bottom > b.top + 2 && l.top < b.bottom - 2); }).map((li) => li.textContent.trim().slice(0, 60))"""
    assert page.evaluate(crossed) == [], f"a year's figure is crossed by the benchmark line or leaves its box: {page.evaluate(crossed)}"

    # A file checked after a sample is judged by its own settings, not the sample's; and changing a setting checks it again.
    # Real weekdays: a file with weekends in it is read as a seven-day record, where every absent day counts as missing.
    csv = "date,ret\n" + "\n".join(f"{datetime.date(2019, 1, 7) + datetime.timedelta(days=i // 5 * 7 + i % 5)},{0.0006 + 0.008 * ((i * 7919 % 101) / 50 - 1):.5f}" for i in range(900))
    page.click(".samples [data-sample=overfit]"); page.wait_for_selector("#result1 .growth", timeout=20000)
    wait(page, "document.querySelector('#result1 .verdict')?.textContent.includes('40 versions tried')", 20000)
    assert page.evaluate(crossed) == [], f"a year's figure is crossed by the benchmark line or leaves its box: {page.evaluate(crossed)}"
    page.set_input_files("#file1", files=[{"name": "mine.csv", "mimeType": "text/csv", "buffer": csv.encode()}])
    wait(page, "document.querySelector('#result1 .verdict')?.textContent.includes('mine ·')", 20000)
    mine = page.inner_text("#result1")
    assert "1 version tried" in mine, "the sample's versions tried should not carry over to a real file"
    low = mine.lower()
    assert "how much trading cost it could take" in low and "with the whole account traded" not in low, "unknown turnover should show the break-even cost, not a flat table"
    page.fill("#mTrials", "30"); page.fill("#mTurnover", "12"); page.press("#mTurnover", "Tab")
    wait(page, "document.querySelector('#result1 .verdict')?.textContent.includes('30 versions tried') && /account traded 12 times a year/.test(document.querySelector('#result1').textContent)", 20000)
    assert "mine ·" in page.inner_text("#result1 .verdict"), "the file keeps its name when a setting changes"
    # The report says what the change did, before and after, and tells a screen reader in one line.
    page.fill("#mTrials", "60"); page.press("#mTrials", "Tab")
    wait(page, "/Versions tried: 30 . 60/.test(document.querySelector('#result1 .rep-delta')?.textContent || '')", 20000)
    wait(page, "/Versions tried: 30 . 60/.test(document.querySelector('#vSay').textContent)", 5000)
    assert "luck-adjusted sharpe" in page.inner_text("#result1 .rep-delta").lower(), page.inner_text("#result1 .rep-delta")
    page.fill("#mTrials", "1"); page.fill("#mTurnover", "")

    # Overfit sample → not verified, PBO shown.
    page.click(".samples [data-sample=overfit]")
    wait(page, "document.querySelector('#result1 [data-verdict]') && document.querySelector('#result1').innerText.includes('Best of 40')", 30000)
    v2 = page.inner_text("#result1 [data-verdict]").strip()
    assert v2 in ("Likely overfit", "Unproven", "Underperforming"), v2
    assert "not checked" not in page.inner_text("#result1") and "other versions as columns" not in page.inner_text("#result1"), "PBO not computed for variant columns"

    # A risk-free rate and an excess return beside the returns change nothing in the answer.
    def judged(cols):
        t = "date," + ",".join(c for c, _ in cols) + "\n" + "\n".join(f"{datetime.date(2019, 1, 7) + datetime.timedelta(days=i // 5 * 7 + i % 5)}," + ",".join(f"{f(0.0006 + 0.008 * ((i * 7919 % 101) / 50 - 1)):.6f}" for _, f in cols) for i in range(900))
        z = b.new_page(viewport={"width": 390, "height": 844}); z.goto(page.url.split("#")[0], wait_until="networkidle"); wait(z, "window.__verifyReady === true")
        z.set_input_files("#file1", files=[{"name": "same.csv", "mimeType": "text/csv", "buffer": t.encode()}]); wait(z, "!!document.querySelector('#result1 .gauge')", 20000)
        got = z.evaluate("[document.querySelector('#result1 [data-verdict]').textContent, document.querySelector('#result1 .gauge').getAttribute('aria-label')]"); note = z.text_content("#result1 .rep-read") if z.locator("#result1 .rep-read").count() else ""; z.close(); return got, note
    alone, beside = judged([("return", lambda x: x)]), judged([("Risk Free", lambda x: .0001), ("return", lambda x: x), ("Excess Return", lambda x: x - .0001)])
    assert alone[0] == beside[0] and "were not used, and do not count as versions you tried" in beside[1], (alone, beside)
    # Nor does an indicator in front of them, which was once judged as the strategy.
    led = judged([("sma_50", lambda x: 100 + 1000 * x), ("buy_flag", lambda x: 1 if x > 0 else -1), ("return", lambda x: x)])
    assert led[0] == alone[0] and "“return” was judged" in led[1] and "sma_50" in led[1], (alone, led)
    # The same strategy at twice the size is one try, and the report says so.
    twice = judged([("return", lambda x: x), ("return_2x", lambda x: 2 * x)])
    assert twice[0] == alone[0] and "“return_2x” was not used" in twice[1], (alone, twice)
    # Prices with a signal hold no result: the page says so and gives no verdict on the price.
    z = b.new_page(viewport={"width": 390, "height": 844}); z.goto(page.url.split("#")[0], wait_until="networkidle"); wait(z, "window.__verifyReady === true")
    z.set_input_files("#file1", files=[{"name": "bars.csv", "mimeType": "text/csv", "buffer": ("date,close,signal\n" + "\n".join(f"{datetime.date(2019, 1, 7) + datetime.timedelta(days=i // 5 * 7 + i % 5)},{100 + i % 17},{i % 2}" for i in range(300))).encode()}])
    wait(z, "/Data problem/.test(document.querySelector('#result1').textContent)"); assert "not what the strategy made" in z.inner_text("#result1") and z.locator("#result1 .gauge").count() == 0; z.close()
    # One return a year is named as such: its years are not taken for row numbers, nor its results for days.
    y = b.new_page(viewport={"width": 390, "height": 844}); y.goto(page.url.split("#")[0], wait_until="networkidle"); wait(y, "window.__verifyReady === true")
    y.set_input_files("#file1", files=[{"name": "fund.csv", "mimeType": "text/csv", "buffer": ("Year,Return\n" + "\n".join(f"{1990 + i},{(i * 37 % 23) - 9}.5%" for i in range(34))).encode()}])
    wait(y, "/Data problem/.test(document.querySelector('#result1').textContent)"); said = y.inner_text("#result1")
    assert "one result for each year" in said and "by month or by day" in said and "2001" not in said and "daily returns" not in said, said[:400]
    y.close()
    # Look-ahead sample → data problem with a flag.
    page.click(".samples [data-sample=peek]")
    wait(page, "document.querySelector('#result1').innerText.includes('Peeks at the future')", 20000)
    assert page.inner_text("#result1 [data-verdict]").strip() == "Data problem"
    assert page.query_selector("#result1 .flag"), "no flag shown"
    # Nothing that reads like good news is worked out from returns that can't be trusted: on the page, in the saved
    # summary or on the certificate.
    all_said = page.evaluate("document.querySelector('#result1').textContent"); assert "are left out" in all_said
    for x in ("Prop-firm challenge", "Best balance", "Luck check, after", "Trading costs", "Without its best", "erase the whole", "needs 95%", "+0.0%"): assert x not in all_said, f"a data problem still shows: {x}"
    vp = page.viewport_size; page.set_viewport_size({"width": 390, "height": 844})
    for f in page.query_selector_all("#result1 [data-rfold]"):
        if f.get_attribute("aria-expanded") != "true": f.click()
    gaps = page.evaluate("[...document.querySelectorAll('#result1 .y-plot b')].map((b) => { const q = document.createRange(); q.selectNodeContents(b); return q.getBoundingClientRect(); }).map((r, i, a) => (i ? r.left - a[i - 1].right : 9))")
    assert len(gaps) > 8 and min(gaps) > 0, f"the year figures run into each other on a phone: {gaps}"
    page.set_viewport_size(vp)
    assert page.evaluate("""async () => { const [{ markdown }, { verify }, { concentrationHtml }] = await Promise.all([import('/ui/summary.js'), import('/verify.js'), import('/ui/robust.js')]);
      const n = 600, dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10)), rep = verify({ returns: Array.from({ length: n }, (_, i) => 0.004 + (i % 5) * 0.001), dates });
      const md = markdown(rep), t = concentrationHtml({ toErase: null, rows: [{ drop: 0, totalReturn: 12.875, sharpe: 1.49 }] });
      return rep.verdict.key === 'data' && !/Luck check|erase the return|whole gain is gone|replays/.test(md) && /Worst fall/.test(md) && t.includes('+1,287.5%') || md; }""") is True

    # Register the honest one and see it in Track forward with an intact chain.
    page.click(".samples [data-sample=honest]")
    wait(page, "document.querySelector('#result1').innerText.includes('Steady edge')", 20000)
    page.click("#result1 [data-act=register]")
    page.wait_for_selector("#trackList [data-track]")
    assert "intact" in page.inner_text("#trackList"), page.inner_text("#trackList")[:200]
    # At every width, each report table stays inside its own column (values used to slide under the next one).
    for w in (1440, 1280, 1100, 1024, 900, 768):
        page.set_viewport_size({"width": w, "height": 900}); page.wait_for_timeout(150)
        out = page.evaluate("""() => [...document.querySelectorAll('#result1 .cols > div, #result1 .pairs > div')].flatMap((d) => [...d.querySelectorAll('table')].filter((t) => t.getBoundingClientRect().right > d.getBoundingClientRect().right + 1).map((t) => d.textContent.trim().slice(0, 30)))""")
        assert out == [], f"at {w}px a report table runs past its column: {out}"
    page.set_viewport_size({"width": 1440, "height": 900})
    # Tracking the same report again keeps the one record; removing a record can be undone, live returns included.
    page.clock.set_fixed_time("2099-12-31T12:00:00Z")  # results can only be added once they have happened
    page.set_input_files("#trackList [data-append]", files=[{"name": "live.csv", "mimeType": "text/csv", "buffer": ("date,ret\n" + "\n".join(f"2099-01-{d:02d},0.001" for d in range(1, 26))).encode()}])
    wait(page, "document.querySelector('#trackList').innerText.includes('After 25 days')", 5000)
    saved = page.evaluate("localStorage.getItem('compass-verify-tracks-v1')")
    page.click("#result1 [data-act=register]")
    assert page.evaluate("localStorage.getItem('compass-verify-tracks-v1')") == saved, "tracking the same report twice must not touch its record"
    page.click("#trackList [data-tdelete]")
    assert page.locator("#trackList [data-track]").count() == 0 and page.evaluate("document.activeElement.matches('[data-tundo]')"), "Remove should offer Undo and move focus to it"
    page.keyboard.press("Enter")
    assert page.evaluate("localStorage.getItem('compass-verify-tracks-v1')") == saved and page.locator("#trackList .trackgone").count() == 0, "Undo should bring back the exact record"

    # Live results written day first are shown back before they are chained: Cancel adds nothing, a yes adds them all.
    live = {"name": "live.csv", "mimeType": "text/csv", "buffer": ("Datum;Rendite\n" + "\n".join(f"{d:02d}.03.2099;0,001" for d in range(1, 11))).encode()}
    page.set_input_files("#trackList [data-append]", files=[live])
    page.wait_for_selector(".trackask")
    ask = page.inner_text(".trackask")
    assert "10 periods, 1 Mar 2099 to 10 Mar 2099" in ask and "day first" in ask and "decimal commas" in ask, ask
    page.click("[data-tcancel]")
    assert page.evaluate("getComputedStyle(document.querySelector('#vtoast')).pointerEvents") == "none", "a message must not block the button under it"
    assert page.locator(".trackask").count() == 0 and page.evaluate("localStorage.getItem('compass-verify-tracks-v1')") == saved, "Cancel must add nothing"
    page.set_input_files("#trackList [data-append]", files=[live])
    page.click("[data-tadd]")
    n = page.evaluate("Object.values(JSON.parse(localStorage.getItem('compass-verify-tracks-v1')))[0].rows.map((r) => r.date)")
    assert n[-10:] == [f"2099-03-{d:02d}" for d in range(1, 11)], n[-10:]

    # Many strategies written the European way, one name in two files, and a file with more than the limit.
    def many(ids, n=300, first=0):
        rows = ["Datum;strategy_id;Rendite"]
        for k, i in enumerate(ids):
            for d in range(n):
                day = datetime.date(2022, 1, 3) + datetime.timedelta(days=d)
                rows.append(f"{day:%d.%m.%Y};{i};{str(round(0.0005 + 0.01 * math.sin(d * 7 + k + first), 5)).replace('.', ',')}")
        return "\n".join(rows).encode()
    csvf = lambda name, buf: {"name": name, "mimeType": "text/csv", "buffer": buf}
    page.set_input_files("#file2", files=[csvf("desk.csv", many(["alpha", "beta"])), csvf("desk2.csv", many(["alpha"], first=9))])
    page.wait_for_selector("#result2 > .rep-read", timeout=30000)
    ids = page.evaluate("[...document.querySelectorAll('#result2 tr[data-id]')].map((r) => r.dataset.id).sort()")
    assert ids == ["alpha", "alpha (2)", "beta"], ids
    assert "Data problem" not in page.inner_text("#result2 tbody"), page.inner_text("#result2 tbody")
    assert "day first. (all files)" in page.inner_text("#result2 > .rep-read"), page.inner_text("#result2 > .rep-read")
    page.locator("#result2").screenshot(path=f"{OUT}/batch_read.png")
    # The same results under another name are one strategy: left out, named, and not counted.
    page.set_input_files("#file2", files=[csvf("desk.csv", many(["alpha", "beta"])), csvf("copy.csv", many(["gamma"]))])
    wait(page, "(document.querySelector('#result2 > .flag')?.textContent || '').includes('gamma (same as alpha)')", 30000)
    assert "of 2 strategies" in page.inner_text("#bSum") and page.locator("#result2 tr[data-id]").count() == 2, page.inner_text("#bSum")
    page.locator("#result2").screenshot(path=f"{OUT}/batch_same.png")
    page.set_input_files("#file2", files=[csvf("big.csv", many([f"s{k}" for k in range(203)], 40))])
    wait(page, "(document.querySelector('#result2 > .flag')?.textContent || '').includes('3 more were left out')", 60000)
    assert page.locator("#result2 tr[data-id]").count() == 200

    # A column for each strategy: all are ranked, and one click reads them as versions of one strategy, and back.
    lines = ["date,trend,carry,value"] + [f"{datetime.date(2022, 1, 3) + datetime.timedelta(days=d)},{0.0005 + 0.01 * math.sin(d * 7):.5f},{0.0003 + 0.01 * math.sin(d * 5):.5f},{0.01 * math.cos(d * 3):.5f}" for d in range(300)]
    page.set_input_files("#file2", files=[csvf("book.csv", "\n".join(lines).encode())])
    shown = "[...document.querySelectorAll('#result2 tr[data-id]')].map((r) => r.dataset.id).sort().join()"
    wait(page, f"{shown} === 'carry,trend,value'", 30000)
    assert "3 return columns: trend, carry, value" in page.inner_text(".colask"), page.inner_text(".colask")
    page.locator("#result2").screenshot(path=f"{OUT}/batch_columns.png")
    page.click("[data-cols='0:one']")
    wait(page, f"{shown} === 'book' && document.activeElement.dataset.cols === '0:one'", 30000)
    assert "picked by luck" in page.inner_text(".colask")
    page.click("[data-cols='0:many']"); wait(page, f"{shown} === 'carry,trend,value'", 30000)

    # Blank cells inside a record are a data problem, said in the report and in the ranking.
    holes = [l if i % 20 or not i else l.split(",")[0] + "," for i, l in enumerate(",".join(x.split(",")[:2]) for x in lines)]
    page.set_input_files("#file1", files=[csvf("holes.csv", "\n".join(holes).encode())])
    wait(page, "/14 dates have no figure/.test(document.querySelector('#result1').innerText)", 30000)
    assert "Data problem" in page.inner_text("#result1") or "DATA PROBLEM" in page.inner_text("#result1")
    page.locator("#result1").screenshot(path=f"{OUT}/blank_cells.png")

    # Batch: 30 sample applicants ranked within the time budget.
    t0 = time.time()
    page.click("#sampleBatch")
    page.wait_for_selector("#result2 tbody tr", timeout=30000)
    rows = page.query_selector_all("#result2 tbody tr")
    assert len(rows) == 30, len(rows)
    ms = int(page.get_attribute("#result2", "data-ms") or "0")
    assert ms < 15000, f"batch took {ms} ms"
    first = page.inner_text("#result2 tbody tr:first-child")
    assert "verified" in first.lower() or "promising" in first.lower(), first
    assert "data problem" in page.inner_text("#result2").lower(), "the two broken applicants should be flagged"
    cells = page.evaluate("[...document.querySelectorAll('#result2 tbody tr[data-id]')].map((r) => [r.cells[1].textContent.trim(), r.cells[2].textContent.trim()])")
    assert all((s == "—") == (v in ("Data problem", "Not checked")) for v, s in cells) and ["Data problem", "—"] in cells, f"broken data gets no score: {cells}"
    # Columns follow the ranking (verdict and score next to the name); trade-log columns hide when no file was a trade log.
    heads = page.evaluate("[...document.querySelectorAll('#result2 thead th')].filter((t) => t.offsetParent).map((t) => t.innerText.trim().toLowerCase())")
    assert heads[:3] == ["strategy", "verdict", "score"], heads
    assert "account" not in heads and "trades" not in heads, heads
    page.click("#result2 th[data-sort=dd]")
    page.focus("#result2 tbody tr:first-child"); page.keyboard.press("Enter")  # keyboard path (rows are focusable)
    page.wait_for_selector("#batchDetail [data-verdict]")
    page.screenshot(path=f"{OUT}/verify_batch.png", full_page=False)
    # The table answers to the rules shown above it, and keeps its sort and the open report.
    marks = "[...document.querySelectorAll('#result2 .batch tr[data-id]')].map((r) => r.dataset.id + (r.querySelector('.pass') ? '+' : '-'))"
    before = page.evaluate(marks); n0 = sum(x.endswith("+") for x in before)
    page.fill("#thresholds [name=minScore]", "100"); page.press("#thresholds [name=minScore]", "Tab")
    after = page.evaluate(marks)
    assert n0 > 0 and not any(x.endswith("+") for x in after), f"stricter rules should be applied at once: {after}"
    assert [x[:-1] for x in after] == [x[:-1] for x in before], "changing a rule should not reorder a sorted table"
    assert f"(was {n0})" in page.inner_text("#bSum") and page.query_selector("#batchDetail [data-verdict]"), page.inner_text("#bSum")
    page.fill("#thresholds [name=minScore]", "60"); page.press("#thresholds [name=minScore]", "Tab")
    assert page.evaluate(marks) == before, "the same rules should give the same marks"
    page.fill("#thresholds [name=maxDrawdown]", ""); page.press("#thresholds [name=maxDrawdown]", "Tab")
    assert "Drawdown above" not in page.inner_text("#result2 .batch tbody"), "an empty rule is switched off"
    page.fill("#thresholds [name=maxDrawdown]", "35"); page.fill("#thresholds [name=trials]", "200"); page.press("#thresholds [name=trials]", "Tab")
    wait(page, "/pass your rules/.test(document.querySelector('#bSum').textContent)", 30000)
    assert page.locator("#result2 .batch tr[data-id]").count() == 30

    # Screening many is a search too: say how many would clear the luck check with no edge, once that is one or more.
    assert page.locator("#bLuck").is_hidden(), "30 strategies, each the best of 200: luck passes none"
    page.fill("#thresholds [name=trials]", "1"); page.press("#thresholds [name=trials]", "Tab")
    wait(page, "/about 6 of 30 would clear your luck check/.test(document.querySelector('#bLuck').innerText)", 30000)
    page.fill("#thresholds [name=minDsr]", "0"); page.press("#thresholds [name=minDsr]", "Tab"); assert "luck check is off" in page.inner_text("#bLuck")
    page.fill("#thresholds [name=minDsr]", "99"); page.press("#thresholds [name=minDsr]", "Tab"); assert page.locator("#bLuck").is_hidden()
    page.fill("#thresholds [name=minDsr]", "80"); page.press("#thresholds [name=minDsr]", "Tab")

    # Only analytics POSTs leave the page: never the returns.
    assert all(u.endswith("/api/event") for u in posts), posts

    # Certificate: a signed report opens with the seal and a print action; edit one number and the seal is gone.
    cx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    cp = cx.new_page(); cp.goto(BASE + "/screen.html", wait_until="networkidle"); wait(cp, "window.__verifyReady === true")
    cp.click("text=Steady edge"); cp.wait_for_selector("#result1 [data-act=badge]", timeout=30000)
    # Phone: every report table ends inside the report, so no number is cut off at the right edge.
    for btn in cp.query_selector_all("#result1 .rfold"):
        btn.click()
    wide = cp.evaluate("""(() => { const R = document.querySelector('#result1').getBoundingClientRect().right;
      return [...document.querySelectorAll('#result1 table')].filter((t) => t.getBoundingClientRect().right > R + 1).map((t) => (t.className || t.parentElement.className || 'table') + ' ends at ' + Math.round(t.getBoundingClientRect().right) + ' > ' + Math.round(R)); })()""")
    assert not wide, f"report tables run off a phone screen: {wide}"
    # The link stays on the page: a tab opened after the server's answer can be blocked, and the page used to say it had opened.
    cp.click("#result1 [data-act=badge]"); wait(cp, "/ready|not switched on/.test(document.getElementById('certBox')?.textContent || '')", 20000)
    assert cp.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0
    cert = None
    if cp.query_selector("#certBox a"):
        with cx.expect_page(timeout=10000) as info: cp.click("#certBox a")
        cert = info.value
    if cert:
        cert.wait_for_selector(".cert", timeout=10000)
        assert "Signature valid" in cert.inner_text(".cert-sig")
        assert "Steady edge" in cert.title() and cert.title().endswith("· Certificate · Compass"), cert.title()
        assert cert.query_selector(".cert .cert-seal") and cert.is_visible("#certPrint")
        assert cert.evaluate("document.documentElement.scrollWidth - innerWidth") <= 1, "certificate overflows a phone"
        # Whoever was sent the link reads what the verdict means, in the report's own words, with nothing left blank.
        said = cert.inner_text(".cert"); assert len(cert.inner_text(".cert-says")) > 40 and "Worst fall" in said and "Luck check" in said, said
        assert not re.search(r"Holdout|Out-of-sample|null|undefined|NaN|\d{4}-\d\d-\d\d|–", said), said
        assert "Compass checked the returns it was given" in said and not cert.is_visible(".cert-paper"), said
        cert.emulate_media(media="print"); assert cert.is_visible(".cert-paper") and cert.get_attribute(".cert-paper a", "href") == cert.url, "a printout says where its signature is checked"; cert.emulate_media(media="screen")
        tok = urllib.parse.unquote(cert.url.split("t=", 1)[1]); body, sig = tok.split(".", 1)
        data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))); data["score"] = 99
        forged = base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=") + "." + sig
        cert.goto(BASE + "/report.html?t=" + urllib.parse.quote(forged), wait_until="networkidle"); cert.wait_for_selector(".cert")
        assert "NOT verified" in cert.inner_text(".cert-sig") and not cert.query_selector(".cert-seal"), "an edited certificate must not carry the seal"
        # Anyone could have typed what a forged link holds, so none of it is repeated beside "NOT verified".
        fake = cert.inner_text("#cert"); assert "Do not rely on this certificate" in fake and cert.title().startswith("Not verified"), fake
        for x in ("Steady edge", "99", "Sharpe", "No problems found", "Compass checked", "issued 2", data["id"]): assert x not in fake, (x, fake)
        assert cert.evaluate("document.documentElement.scrollWidth - innerWidth") <= 1
        # A busy, broken, silent or unreachable server says nothing about the link, so the page must not blame whoever sent it.
        # "Try again" checks again on the spot, and the keyboard keeps its place.
        good = BASE + "/report.html?t=" + urllib.parse.quote(tok); pat = "**/api/verify?card=*"
        for name, answer in (("busy", lambda r: r.fulfill(status=429, content_type="application/json", body='{"error":"Too many"}')), ("broken", lambda r: r.fulfill(status=500, body="oops")),
                             ("not Compass", lambda r: r.fulfill(status=200, content_type="text/html", body="<p>Log in to the hotel wifi</p>")), ("unreachable", lambda r: r.abort())):
            cert.route(pat, answer); cert.goto(good, wait_until="networkidle"); cert.wait_for_selector("#certRetry")
            said = cert.inner_text("#cert"); assert "could not check this just now" in said and "says nothing about the certificate" in said, (name, said)
            for x in ("cut short", "changed", "NOT verified", "Do not rely"): assert x not in said, (name, x, said)
            cert.click("#certRetry"); wait(cert, "document.activeElement?.id === 'certRetry'"); cert.unroute(pat)
        cert.click("#certRetry"); cert.wait_for_selector(".cert-seal"); assert "Signature valid" in cert.inner_text(".cert-sig") and cert.evaluate("document.activeElement.id") == "cert"
        # At twice the text size the score stays on the certificate.
        cert.evaluate("document.documentElement.style.fontSize = '32px'"); assert cert.evaluate("document.querySelector('.cert-score').getBoundingClientRect().right <= document.querySelector('.cert').getBoundingClientRect().right - 18"), "the score runs off the certificate"
        # A link that really is cut short still says so.
        cert.goto(BASE + "/report.html?t=" + tok[:20], wait_until="networkidle"); assert "cut short" in cert.inner_text("#cert"), cert.inner_text("#cert")
    # A trade log checked at another starting balance: the certificate shows the same worst fall as the report. It used to be
    # signed for a balance nobody had entered. A refused clipboard is not reported as "copied", and a failure has a reason.
    cx2 = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); c2 = cx2.new_page()
    c2.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true })")
    c2.goto(BASE + "/", wait_until="networkidle"); wait(c2, "window.__verifyReady === true")
    c2.evaluate("document.querySelector('#moreRules').open = true"); c2.fill("#metaForm [name=accountSize]", "2000")
    c2.set_input_files("#file1", os.path.join(ROOT, "examples", "trade-log-mt5-simulated.csv")); c2.wait_for_selector("#result1 [data-act=badge]", state="attached", timeout=30000)
    fall = re.search(r"Worst (?:fall|drawdown)[^%]*?([\d.]+)%", c2.evaluate("document.querySelector('#result1').textContent")).group(1)
    c2.click("#result1 [data-rfold=save]"); c2.route("**/api/verify", lambda r: r.abort()); c2.click("#result1 [data-act=badge]"); wait(c2, "/could not be reached/.test(document.getElementById('certBox').textContent)"); c2.unroute("**/api/verify")
    c2.fill("#metaForm [name=turnoverPerYear]", ""); c2.evaluate("document.querySelector('#metaForm [name=accountSize]').dispatchEvent(new Event('change', { bubbles: true }))"); c2.wait_for_timeout(1500)
    assert "could not be reached" in (c2.text_content("#certBox") or ""), "the answer went when the same report was drawn again"
    c2.click("#result1 [data-act=badge]"); wait(c2, "/ready|not switched on/.test(document.getElementById('certBox').textContent)", 20000)
    if c2.query_selector("#certBox a"):
        c2.click("#certBox [data-act=certlink]"); wait(c2, "/Copying was blocked/.test(document.getElementById('vtoast').textContent)")
        c2.locator("#certBox").scroll_into_view_if_needed(); c2.screenshot(path=os.path.join(OUT, "certificate-ready.png"))
        with cx2.expect_page() as info: c2.click("#certBox a")
        k = info.value; k.wait_for_selector(".cert-grid"); assert f"{float(fall):.1f}%" in k.inner_text(".cert-grid") and float(fall) > 60, (fall, k.inner_text(".cert-grid"))
    # A site without a signing key says so, and nobody's returns are sent to find that out.
    c3 = cx2.new_page(); sent = []
    def unsigned(route):
        sent.append(route.request.post_data_json); a = route.fetch(); j = a.json(); j["token"] = None; route.fulfill(response=a, json=j)
    c3.route("**/api/verify", unsigned); c3.goto(BASE + "/", wait_until="networkidle"); wait(c3, "window.__verifyReady === true")
    c3.set_input_files("#file1", os.path.join(ROOT, "examples", "trade-log-mt5-simulated.csv")); c3.wait_for_selector("#result1 [data-rfold=save]", timeout=30000)
    c3.click("#result1 [data-rfold=save]"); assert not sent, "opening a part of the report sends nothing"
    c3.click("#result1 [data-act=badge]"); wait(c3, "/not switched on for this site yet. Your returns were not sent/.test(document.getElementById('certBox')?.textContent || '')", 20000)
    assert len(sent) == 1 and sent[0]["name"] == "SIMULATED" and len(sent[0]["returns"]) < 100, sent
    cx2.close()
    cx.close()

    # The report says how many tries the result can survive, and puts the number entered on that scale. Broken data gets no such claim.
    tp = b.new_page(viewport={"width": 390, "height": 844}); tp.on("pageerror", lambda e: errors.append(str(e)))
    tp.goto(BASE + "/screen.html", wait_until="networkidle"); wait(tp, "window.__verifyReady === true")
    tp.click(".samples [data-sample=honest]"); tp.wait_for_selector("#result1 .tries", timeout=20000)
    assert "You entered 3: luck is unlikely" in tp.inner_text("#result1 .tries"), tp.inner_text("#result1 .tries")
    dot = "document.querySelector('#result1 .tries-track b').getBoundingClientRect().left"; x0 = tp.evaluate(dot)
    tp.fill("#mTrials", "900"); tp.press("#mTrials", "Tab"); wait(tp, "/You entered 900: it could be luck/.test(document.querySelector('#result1 .tries')?.textContent || '')")
    assert tp.evaluate(dot) > x0 + 60 and tp.evaluate("document.documentElement.scrollWidth <= innerWidth"), "the marker should move along the scale"
    tp.click(".samples [data-sample=peek]"); wait(tp, "document.querySelector('#result1 [data-verdict]')?.textContent === 'Data problem'")
    assert tp.locator("#result1 .tries").count() == 0, "returns that can't be trusted should not be called unlikely to be luck"
    tp.close()

    # Numbers can be pasted instead of dropped: the box says how it read them before anything is checked, percents can be
    # declared, and the report repeats what was changed. Works by keyboard paste anywhere on the page too.
    px = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); q = px.new_page(); q.on("pageerror", lambda e: errors.append(str(e)))
    q.goto(BASE + "/screen.html", wait_until="networkidle"); wait(q, "window.__verifyReady === true")
    assert not q.is_visible("#pasteBox"); q.click("#paste1")
    assert q.evaluate("document.activeElement.id") == "pasteText" and q.is_disabled("#pasteGo") and q.get_attribute("#paste1", "aria-expanded") == "true"
    cells = [f"{(i % 252) % 21 + 1:02d}.{(i % 252) // 21 + 1:02d}.{2019 + i // 252};" + f"{0.06 + 0.8 * ((i * 7919 % 101) / 50 - 1):.3f}".replace(".", ",") for i in range(600)]
    q.fill("#pasteText", "\n".join(reversed(cells))); wait(q, "!document.getElementById('pasteGo').disabled")
    said = q.inner_text("#pasteRead")
    assert "600 daily returns, read as decimals" in said and "day first" in said and "decimal commas" in said and "newest row" in said and "1 Jan 2019" in said, said
    q.check("#pastePct"); wait(q, "/read as percents/.test(document.getElementById('pasteRead').textContent)")
    assert q.is_visible("#pastePct") and q.evaluate("document.documentElement.scrollWidth <= innerWidth"), "the percent box stays, and nothing scrolls sideways"
    q.click("#pasteGo"); q.wait_for_selector("#result1 .growth", timeout=20000)
    rep = q.inner_text("#result1")
    assert "Pasted returns" in rep and "How your data was read" in rep and "decimal commas" in rep, rep[:600]
    q.fill("#mTrials", "9"); q.press("#mTrials", "Tab"); wait(q, "document.querySelector('#result1 .verdict').textContent.includes('9 versions tried') && !!document.querySelector('#result1 .rep-read')", 20000)
    q.fill("#pasteText", "0.1\n0.2\n0.3"); wait(q, "/No dates were given/.test(document.getElementById('pasteRead').textContent)")
    assert not q.is_disabled("#pasteGo"), "numbers without dates can be checked, on stand-in dates"
    q.fill("#pasteText", "it made 40% last year"); wait(q, "document.getElementById('pasteGo').disabled")
    q.click("#pasteClear"); q.click("#paste1"); assert not q.is_visible("#pasteBox")
    paste = "(t, on) => document.querySelector(on).dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: (() => { const d = new DataTransfer(); d.setData('text/plain', t); return d; })() }))"
    q.evaluate(f"([t, on]) => ({paste})(t, on)", ["a\nb", "#mTrials"]); assert not q.is_visible("#pasteBox"), "pasting into a field stays in the field"
    q.evaluate(f"([t, on]) => ({paste})(t, on)", ["\n".join(cells), "body"]); wait(q, "!document.getElementById('pasteBox').hidden && !document.getElementById('pasteGo').disabled")
    px.close()

    # Phone: the answer and what to do come first, long tables wait behind a button, and printing has them all.
    fx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion="reduce"); f = fx.new_page(); f.on("pageerror", lambda e: errors.append(str(e)))
    f.goto(BASE + "/screen.html", wait_until="networkidle"); wait(f, "window.__verifyReady === true")
    f.set_input_files("#file1", files=[{"name": "mine.csv", "mimeType": "text/csv", "buffer": csv.encode()}]); wait(f, "!!document.querySelector('#result1 .growth')")
    order = f.evaluate("['.verdict', '.why', '.growth', '.tries'].map((s) => document.querySelector('#result1 ' + s).getBoundingClientRect().top)")
    assert order == sorted(order), f"verdict, why and next, chart, tries: {order}"
    tables = "[...document.querySelectorAll('#result1 :is(.cols:not(.why), .pairs, .challenge)')].map((e) => !!e.offsetParent)"
    assert f.evaluate(tables) == [False] * 3 and f.locator("#result1 .rfold").count() == 3, f.evaluate(tables)
    assert "Tap or slide" in f.inner_text("#result1 .g-hint")
    f.emulate_media(media="print"); assert f.evaluate(tables) == [True] * 3 and not f.is_visible("#result1 .rfold"), "print keeps everything"; f.emulate_media(media="screen")
    f.click("#result1 [data-rfold=numbers]")
    assert f.evaluate(tables) == [True, False, False] and f.get_attribute("#result1 [data-rfold=numbers]", "aria-expanded") == "true"
    # A setting changed far from the report says what happened, leads there, and goes once the report has been seen.
    f.click("#result1 .next [data-field=mTrials]"); f.fill("#mTrials", "30"); f.press("#mTrials", "Tab")
    wait(f, "!document.getElementById('repJump').hidden && /score \\d+ . \\d+/.test(document.getElementById('repJump').textContent)")
    assert f.evaluate(tables)[0], "an opened section stays open when the report is redrawn"
    f.click("#repJump"); wait(f, "document.getElementById('repJump').hidden && document.activeElement.matches('#result1 .verdict')")
    # A file that can't be checked offers a way on.
    f.set_input_files("#file1", files=[{"name": "bad.csv", "mimeType": "text/csv", "buffer": b"name,value\nfoo,1\nbar,2\n"}]); wait(f, "!!document.querySelector('#result1 .rep-help')")
    f.click("#result1 [data-act=paste]"); assert f.is_visible("#pasteBox")
    # Live results can be pasted, one day at a time, and are shown back before they are chained.
    f.click(".samples [data-sample=honest]"); wait(f, "document.querySelector('#result1 .verdict')?.textContent.includes('Steady edge')"); f.click("#result1 [data-act=register]")
    assert "Nothing added yet" in f.inner_text("#trackList")
    f.click("#trackList [data-tpaste]"); f.fill("#trackList textarea", "not a date 5"); f.click("#trackList [data-tread]")
    assert f.is_visible("#trackList .trackpaste .paste-read") and not f.query_selector(".trackask")
    # A mistyped year would shut out every later result, and could not be taken back.
    f.fill("#trackList textarea", "2099-01-05\t0.4%"); f.click("#trackList [data-tread]")
    assert "dated after today, from 5 Jan 2099" in f.inner_text("#trackList .paste-read") and not f.query_selector(".trackask")
    f.clock.set_fixed_time("2099-12-31T12:00:00Z")
    assert f.is_visible("#trackList .trackpaste .paste-read") and not f.query_selector(".trackask")
    f.fill("#trackList textarea", "2099-01-05\t0.4%"); f.click("#trackList [data-tread]")
    said = f.inner_text(".trackask"); assert "1 period, 5 Jan 2099" in said and "+0.40%" in said and "column names" not in said, said
    f.click("[data-tadd]")
    rows = f.evaluate("Object.values(JSON.parse(localStorage.getItem('compass-verify-tracks-v1')))[0].rows.map((r) => [r.date, r.r])")
    assert rows == [["2099-01-05", 0.004]], rows
    f.click("#trackList [data-tpaste]"); f.fill("#trackList textarea", "2099-01-05 0.4%"); f.click("#trackList [data-tread]")
    assert "Nothing new to add" in f.inner_text(".trackask") and not f.query_selector("[data-tadd]")
    assert f.evaluate("document.documentElement.scrollWidth <= innerWidth")
    fx.close()

    # A browser that won't store records: the record stays on the page, which says so, and a copy of it can be saved.
    nx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); n = nx.new_page(); n.on("pageerror", lambda e: errors.append(str(e)))
    n.add_init_script("window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }")
    n.goto(BASE + "/screen.html", wait_until="networkidle"); wait(n, "window.__verifyReady === true")
    n.click(".samples [data-sample=honest]"); wait(n, "!!document.querySelector('#result1 [data-act=register]')"); n.click("#result1 [data-act=register]")
    assert n.locator("#trackList [data-track]").count() == 1 and "not keeping your records" in n.inner_text("#trackList [data-unsaved]")
    n.clock.set_fixed_time("2099-12-31T12:00:00Z")
    n.click("#trackList [data-tpaste]"); n.fill("#trackList textarea", "2099-01-05\t0.4%"); n.click("#trackList [data-tread]"); n.click("[data-tadd]")
    with n.expect_download() as got: n.click("#trackList [data-texport]")
    copy = json.load(open(got.value.path())); assert [(x["date"], x["r"]) for x in copy["rows"]] == [("2099-01-05", 0.004)], copy["rows"]
    assert n.evaluate("document.documentElement.scrollWidth <= innerWidth")
    # Once it can store again, the next change saves everything and the warning goes.
    n.evaluate("() => { Storage.prototype.setItem = window.__set; }"); n.click("#trackList [data-tdelete]"); n.click("#trackList [data-tundo]")
    assert n.locator("#trackList [data-unsaved]").count() == 0 and len(n.evaluate("Object.values(JSON.parse(localStorage.getItem('compass-verify-tracks-v1')))[0].rows")) == 1
    nx.close()

    # Mobile: no horizontal overflow, hero stacks.
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.goto(BASE + "/classic.html", wait_until="networkidle")
    over = m.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    assert over <= 1, f"horizontal overflow {over}px"
    m.screenshot(path=f"{OUT}/verify_mobile.png", full_page=False)

    # Reduced motion: still renders without errors.
    r = b.new_context(reduced_motion="reduce").new_page()
    r.goto(BASE + "/screen.html", wait_until="networkidle")
    wait(r, "window.__verifyReady === true")

    assert not errors, errors
    print("ui_verify ok", {"batch_ms": ms, "verdicts": [v, v2]})
    b.close()
