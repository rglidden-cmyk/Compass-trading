"""Terminal workspace engine: layouts, row height, add/move/resize/change/remove panels, drag to swap, save/restore."""
import os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3123"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"

def codes(page):
    return [e.get_attribute("data-code") for e in page.query_selector_all(".grid .panel")]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = b.new_page(bypass_csp=True, viewport={"width": 1500, "height": 950})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?notour", wait_until="networkidle")
    page.click(".modes button[data-mode=terminal]")
    page.wait_for_selector(".grid .panel")
    assert codes(page) == ["DES", "GP", "FA", "N", "ASK", "W"], codes(page)

    # Layout presets
    page.select_option("[data-layout]", "4x2")
    page.wait_for_function("document.querySelectorAll('.grid .panel').length === 8")
    assert "repeat(4" in page.eval_on_selector(".grid", "g => g.style.gridTemplateColumns")
    page.select_option("[data-layout]", "focus3")
    page.wait_for_function("document.querySelectorAll('.grid .panel').length === 3")
    assert page.eval_on_selector(".grid .panel", "p => p.style.gridRow") == "span 2"

    # Move, resize, change, add, remove
    page.click(".grid .panel >> nth=0 >> [data-pmove='1']")
    assert codes(page)[:2] == ["GP", "DES"], codes(page)
    page.click(".grid .panel >> nth=1 >> [data-pspan='w']")
    assert page.eval_on_selector_all(".grid .panel", "ps => ps[1].style.gridColumn") == "span 2"
    page.click("[data-addpanel]")
    assert len(codes(page)) == 4 and codes(page)[-1] == "W"
    page.click(".grid .panel >> nth=3 >> [data-pswap]")
    page.select_option(".grid .panel >> nth=3 >> select[data-pick]", "REL")
    page.wait_for_function("document.querySelectorAll('.grid .panel')[3].dataset.code === 'REL'")
    page.click(".grid .panel >> nth=3 >> [data-premove]")
    assert len(codes(page)) == 3

    # Drag the first panel onto the third to swap them
    before = codes(page)
    # Real HTML5 drag events with a shared DataTransfer (Playwright's mouse-based drag doesn't carry custom types).
    page.evaluate("""() => {
      const ps = document.querySelectorAll('.grid .panel');
      const dt = new DataTransfer();
      ps[0].querySelector('.phead').dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      ps[2].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      ps[2].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }""")
    after = codes(page)
    assert after[0] == before[2] and after[2] == before[0], (before, after)

    # Research panels load into the focused slot in the terminal
    page.click(".grid .panel >> nth=2 >> .phead .title")
    page.fill("#cmd", "EVID"); page.press("#cmd", "Enter")
    page.wait_for_function("document.querySelectorAll('.grid .panel')[2].dataset.code === 'EVID'")
    page.wait_for_selector(".grid .panel >> nth=2 >> [data-evform]")

    # Keyboard: Alt+Shift+Left moves the focused panel (EVID, slot 3) left; Alt+Left moves focus
    page.click(".grid .panel >> nth=2 >> .phead .title")
    page.keyboard.press("Alt+Shift+ArrowLeft")
    page.wait_for_function("document.querySelectorAll('.grid .panel')[1].dataset.code === 'EVID'")
    page.keyboard.press("Alt+ArrowLeft")
    assert page.eval_on_selector_all(".grid .panel", "ps => ps.findIndex(p => p.classList.contains('focus'))") == 0
    # Row height, save, switch away, restore
    page.select_option("[data-rowh]", "tall")
    assert "60vh" in page.eval_on_selector(".grid", "g => g.style.gridAutoRows")
    layout_codes = codes(page)
    page.fill("[data-savews] input", "My evidence desk")
    page.click("[data-savews] button")
    page.wait_for_selector("[data-delws]")
    page.screenshot(path=f"{OUT}/terminal_custom.png")
    page.select_option("[data-ws]", "lab")
    page.wait_for_function("document.querySelectorAll('.grid .panel').length === 6")
    assert codes(page)[0] == "EVID"
    saved_id = page.eval_on_selector("[data-ws]", "s => [...s.options].find(o => o.text === 'My evidence desk').value")
    page.select_option("[data-ws]", saved_id)
    page.wait_for_function(f"document.querySelectorAll('.grid .panel').length === {len(layout_codes)}")
    assert codes(page) == layout_codes, (codes(page), layout_codes)
    # Survives a reload
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".grid .panel")
    assert codes(page) == layout_codes
    page.click("[data-delws]")
    assert not page.query_selector("[data-delws]")
    assert not errors, errors
    b.close()
print("TERMINAL UI CHECK PASSED")
