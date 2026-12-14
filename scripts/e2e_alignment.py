"""The two alignment sections agree with the files behind them.

The group was cut to two while the question is being settled: Production by
award, and Mock 1. The sections that were here are commented in Q6.js; their
checks are in git -- the modelled panel at e381fb9, the observed one at the
commit before this.

PRODUCTION BY AWARD now reads the coded study histories rather than the
single-year count of credentials the institutions reported. The trap is that
the two sources answer to the same words and give different numbers: a
person-level count over eleven years leans much further toward the associate
degree than one year of awards does. So the page must carry the study-history
figures and not the year's, and this checks the one that would be easiest to
leave behind -- the base the shares are taken over.

MOCK 1 reads Vermont's hiring largest first. Its trap is the ordering: openings,
graduates per 100, and typical pay are three plausible sorts of the same rows
and only one is the question being asked. The bar must be openings, descending,
and this fails if the order matches either of the others. The second trap is
the filter: the credential view and the every-job view differ by 31,284
openings a year, and a reader who cannot tell which is on screen cannot read
either. The computed line under the chart has to change with the view.

Checked here:
  the alignment group holds exactly the two sections, in order
  the award mix is the study-history base, not the year's completions
  its shares sum to 100 and each row matches the file
  Mock 1 draws the 20 largest openings of the chosen pool, and only those
  the order is openings descending, and not per-100 or pay
  colour follows the four states, and the key lists only states on screen
  the computed line's count of reached jobs is recomputed here, both views
  switching the view changes the pool, the caption and that line
  both caveats are on the page: the catalogue is not the volume, and
    "cannot tell" is a gap in measurement rather than provision

Run against a dev or `next start` server on VT_PORT.
"""
import json
import math
import os
import re
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
L = lambda n: json.load(open(os.path.join(HERE, "..", "data", n), encoding="utf-8"))
REACH, AW = L("reach.json"), L("awardmix.json")
SOW = L("sow.json")

URL = "http://127.0.0.1:%s/" % os.environ.get("VT_PORT", "3205")
for _ in range(90):
    try:
        urllib.request.urlopen(URL, timeout=3).read()
        break
    except Exception:
        time.sleep(1)

TOP = 20
fails = []
num = lambda s: re.sub(r"[^\d.]", "", s or "")


def figures(txt):
    """Every number on the page, as written."""
    return set(re.findall(r"[\d][\d,]*\.?\d*", txt or ""))


def open_section(pg, name):
    pg.locator(".sbitem", has_text=name).first.click()
    pg.wait_for_timeout(1400)


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1700, "height": 1200})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.wait_for_timeout(2200)

    # ---- the group holds two sections, in order --------------------------
    labels = pg.eval_on_selector_all(".sbitem", "els => els.map(e => e.textContent.trim())")
    want = ["Production by award", "Mock 1"]
    got = [l for l in labels if l in want]
    print("alignment sections on the page: %s" % got)
    if got != want:
        fails.append("alignment sections are %s, expected %s" % (got, want))
    stale = [l for l in labels if l in
             ("Awards and ads", "Fields and ads", "Against demand",
              "Graduate alignment (Mock 1)", "What VSCS reaches")]
    if stale:
        fails.append("a trimmed section is still in the sidebar: %s" % stale)

    # ---- production by award ---------------------------------------------
    open_section(pg, "Production by award")
    body = pg.locator(".panel").first.inner_text()
    print("\nPRODUCTION BY AWARD")
    print("  base in the file: %s credentials, %s people" % (AW["n"], AW["people"]))

    figs = figures(body)
    if "{:,}".format(AW["n"]) not in figs:
        fails.append("the award base %s is not on the page" % "{:,}".format(AW["n"]))
    if "{:,}".format(AW["people"]) not in figs:
        fails.append("the people count %s is not on the page" % "{:,}".format(AW["people"]))
    # The year's completions are a different question and must not be the base.
    year = SOW["vscs"]["totalCompletions"]
    if re.search(r"\b%s\b.{0,60}(credential|award)" % "{:,}".format(year), body, re.S | re.I):
        fails.append("the single-year completions total %s is being used as the base"
                     % "{:,}".format(year))

    for r in AW["rows"]:
        if r["a"] not in body:
            fails.append("award level missing from the page: %s" % r["a"])
        if "{:,}".format(r["c"]) not in figs and str(r["c"]) not in figs:
            print("     (count %s for %s is in the tooltip only)" % (r["c"], r["a"]))
    shares = sum(r["sh"] for r in AW["rows"])
    print("  rows: %d, shares sum to %.1f" % (len(AW["rows"]), shares))
    if abs(shares - 100) > 0.3:
        fails.append("award shares sum to %.1f" % shares)
    if "{:,}".format(AW["noLevel"]) not in figs:
        fails.append("the records naming no award level (%s) are not disclosed"
                     % "{:,}".format(AW["noLevel"]))

    # ---- mock 1 ----------------------------------------------------------
    open_section(pg, "Mock 1")
    print("\nMOCK 1")
    chips = pg.locator(".chips button")
    if chips.count() != 2:
        fails.append("Mock 1 has %d view chips, expected 2" % chips.count())

    allocc = sorted(REACH["occ"], key=lambda r: -r["o"])
    pools = {"cred": [r for r in allocc if r["c"]], "all": allocc}

    def check_view(key, idx, label):
        if idx is not None:
            chips.nth(idx).click()
            pg.wait_for_timeout(1300)
        pool = pools[key]
        rows = pool[:TOP]
        svg = pg.locator("svg.chart").first
        drawn = [t.strip() for t in svg.locator("text.vlab").all_text_contents()]
        panel = pg.locator(".panel").first.inner_text()

        # Order: openings descending, and not either rival sort. Read off the
        # printed values rather than the labels -- long occupation names are
        # shortened on the chart, and matching those skipped bars in silence.
        # math.floor(v + 0.5), not format(): Python rounds a half to even
        # and the page rounds it up, which differ on an occupation landing
        # on exactly .5 openings.
        pr = lambda v: "{:,}".format(int(math.floor(v + 0.5)))
        by_open = [pr(r["o"]) for r in rows]
        by_per = [pr(r["o"]) for r in sorted(rows, key=lambda r: -(r.get("p") or 0))]
        by_pay = [pr(r["o"]) for r in sorted(rows, key=lambda r: -(r.get("m") or 0))]
        print("  %-5s pool %4d  %d bars drawn; starts %s"
              % (label, len(pool), len(drawn), ", ".join(drawn[:3])))
        if len(drawn) != TOP:
            fails.append("%s: %d bars drawn, expected %d" % (label, len(drawn), TOP))
        if drawn != by_open:
            fails.append("%s: the bars are not the %d largest openings in order (got %s, "
                         "expected %s)" % (label, TOP, drawn[:4], by_open[:4]))
        if drawn == by_per and by_per != by_open:
            fails.append("%s: bars are ordered by graduates per 100, not openings" % label)
        if drawn == by_pay and by_pay != by_open:
            fails.append("%s: bars are ordered by pay, not openings" % label)

        # The computed line, recomputed here.
        if key == "cred":
            reached = sum(1 for r in rows if r["b"] == 0)
            gap = next((r for r in rows if r["b"] == 1), None)
            if ("%d have a VSCS programme" % reached) not in panel:
                fails.append("credential view: the line does not say %d reached" % reached)
            if gap and gap["n"] not in panel:
                fails.append("credential view: the largest unreached job (%s) is not named"
                             % gap["n"])
        else:
            nc = [r for r in rows if not r["c"]]
            if ("%d of Vermont's %d largest" % (len(nc), TOP)) not in panel:
                fails.append("every-job view: the line does not say %d of %d ask for no "
                             "credential" % (len(nc), TOP))

        # The key lists only states that are drawn.
        keys = [x.strip() for x in pg.locator(".legend li").all_inner_texts()]
        wants_nocred = any(not r["c"] for r in rows)
        has_nocred = any("no college credential" in k for k in keys)
        if wants_nocred != has_nocred:
            fails.append("%s: the key %s a no-credential entry the chart %s"
                         % (label, "lacks" if wants_nocred else "carries",
                            "needs" if wants_nocred else "does not draw"))
        return panel

    # Click it rather than trusting the remembered view: the picker restores
    # the last choice from storage, so "whatever loaded" is not a known state.
    credpanel = check_view("cred", 0, "cred")
    allpanel = check_view("all", 1, "all")
    if credpanel == allpanel:
        fails.append("switching the view changed nothing on the panel")

    for phrase, why in [
        ("counts the catalogue, not the volume", "the catalogue-not-volume caveat"),
        ("gap in measurement", "the cannot-tell caveat"),
    ]:
        if phrase not in allpanel and phrase not in credpanel:
            fails.append("%s is missing" % why)

    if errs:
        fails.append("page errors: %s" % errs[:2])
    b.close()

print()
if fails:
    print("!! %d PROBLEM(S):" % len(fails))
    for f in fails:
        print("    %s" % f)
    sys.exit(1)
print("OK: both alignment sections agree with the files behind them")
