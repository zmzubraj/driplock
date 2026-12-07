#!/usr/bin/env python3
"""Captures the README screenshots from the live realm (v4 by default) and the site.

Read-only: it only loads public pages. For the My wallet page it injects a tiny
stand-in for the Adena provider that returns the deployer's public address, so
the page can read that address's streams with DashboardJSON; nothing is signed.

Usage: python3 scripts/capture-screenshots.py   (needs: pip install playwright)
"""
import os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "assets")
OWNER = "g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8"
VER = os.environ.get("VER", "v4")
REALM = f"https://onyx.testnets.gno.land/r/{OWNER}/driplock/{VER}"
SITE = os.environ.get("SITE", "https://driplock.vercel.app")
STREAM = os.environ.get("STREAM", "2")  # on v4, #2 is the canceled ease-in stream

MOCK = """
// The real extension answers over message passing, so a reply is never instant.
const later = (v) => new Promise((r) => setTimeout(() => r(v), 300));
window.adena = {
  AddEstablish: () => later({status: 'success', code: 0, data: {}}),
  GetAccount: () => later({status: 'success', code: 0, data: {address: '%s', chainId: 'onyx-1'}}),
  SwitchNetwork: () => later({status: 'success', code: 0, data: {}}),
};
try { localStorage.setItem('driplock.wallet', '%s'); } catch (e) {}
""" % (OWNER, OWNER)

SHOTS = [
    # name, url, wait selector/text, max height, mock wallet
    ("proof-of-lock", f"{REALM}:lock/coin:ugnot", "Unlock calendar", 1800, False),
    ("stream", f"{REALM}:{STREAM}", "Cancel terms", 1500, False),
    ("statement", f"{REALM}:statement/{OWNER}", "Statement", 1500, False),
    ("wallet", f"{SITE}/wallet.html", "#dash-body", 1500, True),
]

with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, url, text, maxh, mock in SHOTS:
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        if mock:
            ctx.add_init_script(MOCK)
        page = ctx.new_page()
        page.goto(url, wait_until="networkidle", timeout=60000)
        (page.locator(text) if text.startswith("#") else page.get_by_text(text, exact=False).first).wait_for(state="visible", timeout=30000)
        page.wait_for_timeout(2500 if mock else 800)
        h = min(page.evaluate("document.documentElement.scrollHeight"), maxh)
        path = os.path.join(OUT, f"{name}.jpg")
        page.screenshot(path=path, type="jpeg", quality=85, full_page=True, clip={"x": 0, "y": 0, "width": 1920, "height": h})
        print(name, h, path)
        ctx.close()
    browser.close()
