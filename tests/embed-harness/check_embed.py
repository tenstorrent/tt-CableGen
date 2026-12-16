#!/usr/bin/env python3
"""Drive the embed harness in Chrome: load descriptors by postMessage, select, highlight, clear. Needs `playwright`."""
import sys
from playwright.sync_api import sync_playwright

SET = sys.argv[1] if len(sys.argv) > 1 else "SC16-B"
BASE = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:5004"
failures = []


def check(label, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + label + (f"  {detail}" if detail else ""))
    if not ok:
        failures.append(label)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    for mode in ("same", "cross"):
        page = browser.new_page(viewport={"width": 1500, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{BASE}/?mode={mode}&set={SET}&auto=1")
        page.wait_for_function("()=>window.harness.events.some(e=>e.type==='cablegen:loaded'||e.type==='cablegen:error')", timeout=30000)
        events = lambda t: page.evaluate("(t)=>window.harness.events.filter(e=>e.type===t)", t)
        check(f"[{mode}] viewer loaded the descriptors", bool(events("cablegen:loaded")) and not events("cablegen:error"))
        page.wait_for_timeout(2500)
        page.evaluate("()=>window.harness.post({type:'cablegen:select', id:'0'})")
        page.wait_for_timeout(500)
        check(f"[{mode}] select -> cablegen:select back", any(e["id"] == "0" for e in events("cablegen:select")))
        # a host can be named by hostname as well as by id; events still carry the canonical id
        hostname = next((e["hostname"] for e in events("cablegen:select") if e["id"] == "0"), None)
        page.evaluate("()=>window.harness.post({type:'cablegen:clearSelection'})")
        page.wait_for_timeout(300)
        before = len(events("cablegen:select"))
        page.evaluate("(h)=>window.harness.post({type:'cablegen:select', id:h})", hostname)
        page.wait_for_timeout(500)
        check(f"[{mode}] select by hostname -> cablegen:select with the canonical id",
              bool(hostname) and any(e["id"] == "0" for e in events("cablegen:select")[before:]), str(hostname))
        page.evaluate("(h)=>window.harness.post({type:'cablegen:highlightGroup', id:h, level:1})", hostname)
        page.wait_for_timeout(500)
        check(f"[{mode}] highlightGroup by hostname -> cablegen:group", bool(events("cablegen:group")))
        page.evaluate("()=>window.harness.post({type:'cablegen:highlightGroup', id:'0', level:1})")
        page.wait_for_timeout(500)
        check(f"[{mode}] highlightGroup -> cablegen:group", bool(events("cablegen:group")))
        page.evaluate("()=>window.harness.post({type:'cablegen:clearSelection'})")
        page.wait_for_timeout(500)
        check(f"[{mode}] clearSelection -> cablegen:deselect", bool(events("cablegen:deselect")))
        check(f"[{mode}] no foreign messages accepted by the host page", page.evaluate("()=>window.harness.rejected.length") == 0)
        check(f"[{mode}] no page errors", not errors, str(errors))
        page.close()
    browser.close()
sys.exit(1 if failures else 0)
