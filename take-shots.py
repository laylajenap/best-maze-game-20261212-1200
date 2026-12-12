"""Capture the four dossier screenshots from the running game.

Usage: serve the game first (node serve.ts 18099), then run this with a
Python that has Playwright:  python3 take-shots.py
Each shot is a deterministic ?shot= state of the real game, rendered by
headless Chromium at 1440x900 and saved as JPEG under screenshots/.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.environ.get("SHOT_BASE", "http://127.0.0.1:18099")


def main() -> int:
    with open(os.path.join(HERE, "shots.json")) as fh:
        shots = json.load(fh)
    os.makedirs(os.path.join(HERE, "screenshots"), exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for shot in shots:
            page.goto(BASE + "/" + shot["query"], wait_until="networkidle")
            page.wait_for_timeout(900)
            out = os.path.join(HERE, "screenshots", shot["name"])
            page.screenshot(path=out, type="jpeg", quality=82)
            print(shot["name"], os.path.getsize(out), "bytes")
        browser.close()
    if errors:
        print("PAGE ERRORS:", errors)
        return 1
    print("no page errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
