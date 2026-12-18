"""Smoke-test the production build or a deployed Pages URL."""
import http.server
import sys
import threading
from functools import partial
from itertools import product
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
    for width, lang in product((1440, 390, 320), ("zh", "en")):
        page = browser.new_page(locale=lang, viewport={"width": width, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.set_default_timeout(15000)
        page.goto(url)
        assert page.locator("html").get_attribute("lang").startswith(lang)
        labels = ("分支 A", "等代价", "分支 B") if lang == "zh" else ("branch A", "tie", "branch B")
        for z in page.locator("[data-z]").all():
            z.click()
            for key, expected in zip(("pre", "at", "post"), labels):
                page.click("#btn-" + key)
                assert expected in page.inner_text("#ch1 .badge")
        assert page.locator("[data-z]").count() == 3
        page.locator("#svg-delta + button").click()
        assert page.is_visible("dialog svg")
        page.keyboard.press("Escape")
        assert not page.is_visible("dialog")
        page.click('[data-group="nu=0.005"]')
        page.click('[data-budget="0.05"]')
        assert ("差异尚不明确" if lang == "zh" else "Inconclusive") in page.inner_text("#regime-callout")
        page.check("#toggle-l")
        page.click("#view-cells")
        page.click('[data-rule="C"]')
        page.click('[data-nu="0.005"]')
        cell = page.locator("button.cell-btn").last
        cell.press("Enter")
        assert cell.get_attribute("aria-pressed") == "true"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        key = cell.get_attribute("data-cell")
        position = page.input_value("#lam-slider")
        page.clock.install()
        page.click("#tour-start")
        page.click("#tour-toggle")
        page.clock.fast_forward(6000)
        assert page.inner_text("#tour progress + section h2") == ("三个频率，只能拟合两个" if lang == "zh" else "Three tones, two slots")
        page.keyboard.press("ArrowRight")
        assert page.locator("#tour progress").evaluate("el => el.value") == 2
        page.click("#tour-prev")
        page.click("#tour-toggle")
        for expected in ("0.00e+0", "12.47", "42.56%", "34.64%", "46.09%"):
            page.clock.fast_forward(5000)
            assert expected in page.inner_text("#tour section"), page.inner_text("#tour section")
            assert page.locator("#tour").evaluate("el => el.scrollWidth <= el.clientWidth")
        page.clock.fast_forward(5000)
        assert page.inner_text("#tour-toggle") == ("重播" if lang == "zh" else "Replay")
        page.click("#tour-toggle")
        assert page.locator("#tour progress").evaluate("el => el.value") == 1
        page.keyboard.press("Escape")
        assert not page.is_visible("#tour")
        assert page.input_value("#lam-slider") == position
        assert page.locator(".cell-btn.selected").get_attribute("data-cell") == key
        page.click("#locale")
        assert not page.locator("html").get_attribute("lang").startswith(lang)
        assert page.input_value("#lam-slider") == position
        assert page.locator(".cell-btn.selected").get_attribute("data-cell") == key
        assert page.locator("[data-rule].active").get_attribute("data-rule") == "C"
        assert page.locator("[data-nu].active").get_attribute("data-nu") == "0.005"
        page.click("#view-matched")
        assert page.is_checked("#toggle-l")
        assert ("Inconclusive" if lang == "zh" else "差异尚不明确") in page.inner_text("#regime-callout")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.goto(url)
        assert not page.locator("html").get_attribute("lang").startswith(lang)
        assert not errors, errors
        print("PASS", width, lang)
        page.close()
    browser.close()
