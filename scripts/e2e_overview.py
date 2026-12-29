"""The front page, checked against the arithmetic behind its bars.

The Overview carries two measures in one mark: the whole bar is how many jobs an
occupation group holds, and the filled part of it is how much of that work pays
below a living wage. A bar drawn from the wrong column looks entirely plausible
and says something false, so this recomputes both straight from
data/lightcast.json and data/percentiles.json, without importing anything the
app uses.

This used to check a five-step ramp, and the strongest thing it could say was
"same band, same colour". The share is a length now, so the check is arithmetic
instead: the drawn width of the filled rect over the width of the one behind it
IS the share, and it has to come back as the number recomputed here. That is a
far harder thing to pass by accident than a palette lookup.

Checked here:

  Every one of the 22 groups is drawn, in descending order of jobs.

  The ratio of the two rects in each bar reproduces that group's share below
  the benchmark, to within a point and a half -- the slack is the 1.5px floor
  RankedBars puts under a bar so the smallest never disappears.

  Exactly two fills are in play. More than two means the ramp is back.

  The shares are not all alike: a chart drawing one constant proportion has
  stopped saying anything, which is the failure the old band check watched for.

  All three columns print -- jobs below, jobs, share -- because a reader cannot
  recover a figure from a length either, and this is the front page.

Run against a dev or `next start` server on VT_PORT.
"""
import json
import os
import sys
import time
import urllib.request
from collections import defaultdict
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

HERE = os.path.dirname(os.path.abspath(__file__))


def D(name):
    with open(os.path.join(HERE, "..", "data", name), encoding="utf-8") as f:
        return json.load(f)


LC, PCT = D("lightcast.json"), D("percentiles.json")
LWA = LC["livingWage"][LC["defaultLW"]] * LC["hours"]
PTS = [(10, "p10"), (25, "p25"), (50, "p50"), (75, "p75"), (90, "p90")]
# How far the drawn ratio may sit from the recomputed share, in points. A bar is
# floored at 1.5px so the smallest group still shows, which on the shortest bar
# here -- Architecture & Engineering, 109 jobs below -- is about a fifth of a
# point. The rest is sub-pixel rounding.
TOL = 1.5


def ladder(box):
    if not box:
        return None
    xs = [(box[k], q) for q, k in PTS if box.get(k)]
    return xs if len(xs) >= 2 else None


def share_below(xs, floor):
    if not xs:
        return None
    if floor <= xs[0][0]:
        return 0.0
    if floor >= xs[-1][0]:
        return 100.0
    for i in range(len(xs) - 1):
        (v0, q0), (v1, q1) = xs[i], xs[i + 1]
        if v0 <= floor <= v1:
            t = 0 if v1 == v0 else (floor - v0) / (v1 - v0)
            return q0 + t * (q1 - q0)
    return None


POOL = [o for o in LC["allOcc"] if ladder(PCT["occ"].get(o["s"]))]
by = defaultdict(list)
for o in POOL:
    by[o["f"]].append(o)

GROUPS = []
for f, ms in by.items():
    jobs = sum(o["j"] for o in ms)
    below = sum(o["j"] * share_below(ladder(PCT["occ"][o["s"]]), LWA) / 100 for o in ms)
    GROUPS.append({"f": f, "jobs": jobs, "belowN": below, "below": below / jobs * 100})
GROUPS.sort(key=lambda r: -r["jobs"])


def jsround(x):
    """JavaScript's Math.round, which is not Python's round().

    Python rounds a half to even, so round(5268.5) is 5268 while the app, having
    done Math.round on the same sum, prints 5269. Two of the twenty-two groups
    land exactly on a half.
    """
    import math
    return math.floor(x + 0.5)

URL = "http://127.0.0.1:%s/" % os.environ.get("VT_PORT", "3205")
for _ in range(60):
    try:
        urllib.request.urlopen(URL, timeout=3).read()
        break
    except Exception:
        time.sleep(1)

fails = []

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_context(viewport={"width": 1680, "height": 1400}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("localStorage.clear()")
    pg.reload(wait_until="networkidle")
    pg.locator(".sbitem, .navbtn", has_text="Overview").first.click()
    pg.wait_for_timeout(1100)

    # ---- one bar per group, largest first ------------------------------
    n = pg.locator(".view svg.chart g.bar").count()
    labels = [t.strip() for t in pg.eval_on_selector_all(
        ".view svg.chart text.clab", "els => els.map(e => e.textContent)")]
    print("--- bars ---")
    print("  %d bars, leads with %s" % (n, labels[0] if labels else "-"))
    if n != len(GROUPS):
        fails.append("%d bars, expected %d" % (n, len(GROUPS)))
    # The axis label is shortened, so compare on a prefix of the real name.
    if labels and not GROUPS[0]["f"].lower().startswith(labels[0].split(" &")[0].lower()):
        fails.append("leads with %r, expected %r" % (labels[0], GROUPS[0]["f"]))

    # The bar is the jobs paying below the benchmark, so the figure beside it is
    # that and not the group's size, which has moved to the second column. A
    # swap between the two would leave every number on the page still looking
    # like a job count, so both are checked against their own recomputation.
    def nums(sel):
        out = []
        for t in pg.eval_on_selector_all(sel, "els => els.map(e => e.textContent)"):
            t = t.strip().replace(",", "")
            out.append(int(t) if t.isdigit() else None)
        return out

    # Compared as numbers with a job of slack, not as strings. Lightcast reports
    # employment to one decimal, so a group of fifty-odd occupations can sum to
    # exactly x.5 -- Construction & Extraction does, at 14549.5 -- and whether
    # that lands above or below the half depends on the order the two languages
    # happen to accumulate the floats in. A one-job difference on a 14,000-job
    # group is not a defect worth failing a build over; a wrong column is.
    def column(got, key, what):
        off = []
        for r, g in zip(GROUPS, got):
            if g is None or abs(g - r[key]) > 1:
                off.append((r["f"], "%s vs %.1f" % (g, r[key])))
        print("  %d printed %s, %d off by more than a job" % (len(got), what, len(off)))
        if len(got) != len(GROUPS):
            fails.append("%d %s printed, expected %d" % (len(got), what, len(GROUPS)))
        if off:
            fails.append("printed %s not reproducible: %s" % (what, off[:4]))

    column(nums(".view svg.chart text.vlab"), "belowN", "jobs-below figures")
    # nbadge also paints the axis ticks, so take only the ones inside a bar.
    badges = nums(".view svg.chart g.bar text.nbadge")
    column(badges[0::2], "jobs", "job counts")

    # ---- the share is a length, and the length is the share -------------
    # Two painting rects per bar: the group behind, the part paying below in
    # front. A transparent one carries the click and is not part of the mark.
    bars = pg.evaluate("""() => [...document.querySelectorAll('.view svg.chart g.bar')]
        .map(g => [...g.querySelectorAll('rect')]
          .filter(r => (r.getAttribute('fill') || '').startsWith('var'))
          .map(r => ({w: parseFloat(r.getAttribute('width')),
                      fill: getComputedStyle(r).fill})))""")
    print("--- the filled part ---")
    paints = {s["fill"] for g in bars for s in g}
    print("  %d distinct fills across %d bars" % (len(paints), len(bars)))
    if len(paints) != 2:
        fails.append("%d distinct fills, expected 2 -- a ramp is back on the chart"
                     % len(paints))
    wrong, drawn = [], []
    for r, g in zip(GROUPS, bars):
        if len(g) != 2:
            wrong.append((r["f"], "%d painting rects, expected 2" % len(g)))
            continue
        back, ink = g[0]["w"], g[1]["w"]
        pc = ink / back * 100 if back else None
        drawn.append(pc)
        if pc is None or abs(pc - r["below"]) > TOL:
            wrong.append((r["f"], "drawn %.1f%%, recomputed %.1f%%" % (pc or 0, r["below"])))
    print("  drawn shares run %.0f%% to %.0f%%, recomputed %.0f%% to %.0f%%"
          % (min(drawn), max(drawn), min(r["below"] for r in GROUPS),
             max(r["below"] for r in GROUPS)) if drawn else "  nothing drawn")
    if wrong:
        fails.append("the filled length is not the share: %s" % wrong[:4])
    # A chart drawing one constant proportion has stopped saying anything. This
    # is what the old "all five bands are on screen" check was really for.
    if drawn and max(drawn) - min(drawn) < 20:
        fails.append("every bar fills to about the same point (%.0f%% to %.0f%%), "
                     "so the chart is not distinguishing the groups"
                     % (min(drawn), max(drawn)))

    # ---- the share is printed, not only drawn ---------------------------
    shares = [t.strip() for t in
              pg.eval_on_selector_all(".view svg.chart g.bar text.nbadge",
                                      "els => els.map(e => e.textContent)")][1::2]
    want_pc = ["%.0f%%" % r["below"] for r in GROUPS]
    bad_pc = [(r["f"], g, w) for r, g, w in zip(GROUPS, shares, want_pc) if g != w]
    print("  %d printed shares, %d not matching the recomputed one"
          % (len(shares), len(bad_pc)))
    if len(shares) != len(GROUPS):
        fails.append("%d share figures printed, expected %d" % (len(shares), len(GROUPS)))
    if bad_pc:
        fails.append("printed shares not reproducible: %s" % bad_pc[:4])

    note = " ".join(pg.locator(".view .pnote").first.inner_text().split())
    print("--- read-out ---\n  %s" % note[:150])
    if not note:
        fails.append("no read-out under the chart")

    # ---- the click-through: pane beside the chart, table one click on ----
    before = pg.locator(".view svg.chart").first.get_attribute("viewBox")
    pg.locator(".view svg.chart g.bar").nth(2).click()
    pg.wait_for_timeout(700)
    pane = pg.locator(".view .detail")
    print("--- click-through ---")
    print("  pane open: %s" % (pane.count() > 0))
    if not pane.count():
        fails.append("clicking a bar opened no detail pane")
    else:
        stats = [" ".join(x.inner_text().split())
                 for x in pane.locator(".detail-stats > div").all()]
        print("  pane stats: %s" % " | ".join(stats))
        if len(stats) < 3:
            fails.append("the pane shows %d stats, expected 3" % len(stats))
        if not pane.locator(".morelink").count():
            fails.append("the pane offers no way through to the whole table")

    after = pg.locator(".view svg.chart").first.get_attribute("viewBox")
    print("  chart viewBox %s -> %s" % (before, after))
    if before == after:
        fails.append("the chart did not narrow to make room for the pane")

    # The filled length carries the second measure, so choosing a bar must not
    # fade the others out of comparison -- the reader clicks one group to ask
    # how it sits against the rest. The labels do the fading instead.
    ops = pg.evaluate(
        "() => [...document.querySelectorAll('.view svg.chart g.bar rect')]"
        ".filter(r => (r.getAttribute('fill') || '').startsWith('var'))"
        ".map(r => getComputedStyle(r).fillOpacity)")
    print("  fill-opacities with a bar chosen: %s" % sorted(set(ops)))
    if any(float(o) < 1 for o in ops):
        fails.append("choosing a bar faded the shading, the chart's second measure")

    if pane.count():
        pane.locator(".morelink").click()
        pg.wait_for_timeout(800)
        dr = pg.locator(".drill")
        rows = dr.locator("tbody tr").count() if dr.count() else 0
        print("  full table opens: %s (%d rows)" % (dr.count() > 0, rows))
        if not dr.count():
            fails.append("the pane's link did not open the full table")
        elif rows < 5:
            fails.append("the full table opened with only %d rows" % rows)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)

    b.close()

print("")
if errs:
    print("PAGE ERRORS:", errs[:3])
print("FAIL: " + "; ".join(fails) if fails or errs else "CLEAN")
sys.exit(1 if fails or errs else 0)
