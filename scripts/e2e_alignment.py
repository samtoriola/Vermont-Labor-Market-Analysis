"""Against demand: the observed panel agrees with the file behind it.

The panel sets the people VSCS taught who work in Vermont against what Vermont
has advertised for over three years. Neither side is modelled.

This suite used to test the modelled panel, whose point was that two plausible
denominators -- openings that ask for a credential VSCS awards, or every
opening -- draw the same bars in a different order, so the only way to tell
which was on screen was to recompute both. That panel is commented in Q6.js and
its checks are in git at e381fb9.

The new panel has a denominator trap of its own, and it is checked below: the
bar must be people per 100 POSTINGS, not either side's share of its own total.
The three numbers are close enough to be mistaken for one another and mean
different things.

Checked here:
  every group in observed.json is drawn, and only those
  the bar is people per 100 postings, recomputed from the file
  the order is that ratio, descending, and not either share
  the right-hand column is the postings count
  clicking a bar opens the pane beside the chart with that group's occupations
  a second click closes it
  both caveats are on the page, because a single ratio invites being read as a
    fill rate and it is not one
  no modelled figure has leaked back onto the panel

Run against a dev or `next start` server on VT_PORT.
"""
import json
import os
import re
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
OBS = json.load(open(os.path.join(HERE, "..", "data", "observed.json"), encoding="utf-8"))

URL = "http://127.0.0.1:%s/" % os.environ.get("VT_PORT", "3205")
for _ in range(90):
    try:
        urllib.request.urlopen(URL, timeout=3).read()
        break
    except Exception:
        time.sleep(1)

fails = []
rows = sorted(
    [dict(r, per=(r["u"] / r["d"] * 100) if r["d"] else 0) for r in OBS["groups"]],
    key=lambda r: -r["per"])
overall = OBS["supplyTotal"] / OBS["demandTotal"] * 100
# The two orders the panel must NOT be in.
by_dsh = [r["f"] for r in sorted(OBS["groups"], key=lambda r: -r["dsh"])]
by_ssh = [r["f"] for r in sorted(OBS["groups"], key=lambda r: -r["ssh"])]

print("expected: %d groups, lead %s at %.1f per 100, %.1f overall"
      % (len(rows), rows[0]["f"], rows[0]["per"], overall))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_context(viewport={"width": 1700, "height": 1300}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(4000)
    pg.locator(".sbitem", has_text="Against demand").first.click()
    pg.wait_for_timeout(2200)

    # ---- the bars -------------------------------------------------------
    print("\n--- bars ---")
    bars = pg.locator(".view svg.chart g.bar").count()
    print("  drawn %d, expected %d" % (bars, len(rows)))
    if bars != len(rows):
        fails.append("%d bars, expected %d" % (bars, len(rows)))

    labels = pg.eval_on_selector_all(
        ".view svg.chart g.bar text", "e => e.map(x => x.textContent.trim())")
    vals = [t for t in labels if re.fullmatch(r"\d+\.\d", t or "")]
    want = ["%.1f" % r["per"] for r in rows]
    if vals[:len(want)] != want:
        fails.append("ratios read %s, expected %s" % (vals[:6], want[:6]))
    else:
        print("  every ratio matches the file, in descending order")

    # the trap: make sure it is the ratio and not either share
    if [r["f"] for r in rows] == by_dsh:
        fails.append("the order matches share of postings, not people per 100")
    if [r["f"] for r in rows] == by_ssh:
        fails.append("the order matches share of people, not people per 100")

    txt = " ".join(pg.locator(".view").inner_text().split())
    missing = [r["f"] for r in rows[:8] if "{:,}".format(r["d"]) not in txt]
    if missing:
        fails.append("postings counts missing for %s" % missing)
    else:
        print("  postings counts present for the eight largest ratios")

    # ---- the pane -------------------------------------------------------
    print("\n--- detail pane ---")
    if pg.locator(".split.open").count():
        fails.append("the pane is open before anything is clicked")
    w0 = pg.locator(".view svg.chart").first.bounding_box()["width"]
    pg.locator(".view svg.chart g.bar").first.click()
    pg.wait_for_timeout(1200)
    w1 = pg.locator(".view svg.chart").first.bounding_box()["width"]
    if not pg.locator("aside.detail").count():
        fails.append("clicking a bar opened no pane")
    elif w1 >= w0:
        fails.append("the chart did not narrow for the pane (%.0f -> %.0f)" % (w0, w1))
    else:
        print("  chart narrows %.0f -> %.0f to make room" % (w0, w1))

    top = rows[0]["f"]
    if pg.locator("aside.detail h4").count():
        head = pg.locator("aside.detail h4").first.inner_text().strip()
        if head != top:
            fails.append("the pane is headed %r, expected %r" % (head, top))
        want_occ = [x["n"] for x in (OBS["detail"].get(top) or [])]
        got = pg.eval_on_selector_all(
            "aside.detail .minitable tbody tr td:first-child",
            "e => e.map(x => x.textContent.trim())")
        if got != want_occ:
            fails.append("the pane lists %s, expected %s" % (got[:3], want_occ[:3]))
        else:
            print("  pane lists the %d occupations the file holds for %s" % (len(got), top))

    pg.locator(".view svg.chart g.bar").first.click()
    pg.wait_for_timeout(900)
    if pg.locator("aside.detail").count():
        fails.append("clicking the same bar again did not close the pane")
    else:
        print("  a second click closes it")

    # ---- what the page must say, and must not --------------------------
    print("\n--- caveats ---")
    for phrase in ["not a fill rate", "shape, not a level", "public work profile"]:
        if phrase not in txt.lower():
            fails.append("the page does not say %r" % phrase)
    print("  both caveats present" if not [f for f in fails if "does not say" in f]
          else "  MISSING")
    for stale in ["graduates attributed", "graduates as % of the openings"]:
        if stale in txt.lower():
            fails.append("a modelled figure is still on this panel: %r" % stale)

    if errs:
        fails.append("page errors: %s" % errs[:2])
    b.close()

print()
if fails:
    for f in fails:
        print("FAIL  %s" % f)
    sys.exit(1)
print("OK  Against demand agrees with observed.json")
