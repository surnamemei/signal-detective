"""Smoke-test the production build or a deployed Pages URL."""
import http.server
import sys
import threading
from functools import partial
from playwright.sync_api import sync_playwright

if len(sys.argv) > 1:
    url = sys.argv[1]
else:
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(http.server.SimpleHTTPRequestHandler, directory="dist"))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    for width in (1440, 390, 320):
        page = browser.new_page(viewport={"width": width, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.set_default_timeout(6000)
        page.goto(url)
        for z in page.locator("[data-z]").all():
            z.click()
            for key, expected in (("pre", "分支 A"), ("at", "等代价"), ("post", "分支 B")):
                page.click("#btn-" + key)
                assert expected in page.inner_text("#ch1 .badge")
        assert page.locator("[data-z]").count() == 3
        page.locator("#svg-delta + button").click()
        assert page.is_visible("dialog svg")
        page.keyboard.press("Escape")
        assert not page.is_visible("dialog")
        page.click('[data-group="nu=0.005"]')
        page.click('[data-budget="0.05"]')
        assert "差异尚不明确" in page.inner_text("#regime-callout")
        page.click("#view-cells")
        cell = page.locator("button.cell-btn").last
        cell.press("Enter")
        assert cell.get_attribute("aria-pressed") == "true"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("PASS", width)
        page.close()
    browser.close()
