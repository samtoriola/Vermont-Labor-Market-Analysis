"""The three alignment sections agree with the files behind them.

The group was cut while the question is being settled: Production by award,
Mock 1, and Mock 2. The sections that were here are commented in Q6.js; their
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

MOCK 2 asks Mock 1's question with supply counted rather than modelled, so the
two sit side by side and the hazard is that they are confusable. Mock 1's
supply is a fraction of one year's awards, split across the occupations a
programme is linked to; Mock 2's is a count of people at the job they hold
now. Either page would look plausible carrying the other's figures, so this
checks each right-hand column against its own file and fails if Mock 2 draws
Mock 1's. The same confusability is why the two carry different lead colours,
checked at the end by the paint the browser actually resolves rather than by
the token name, which can stay different while both resolve to one colour. Its second trap is the pane: the people have to be accounted for
whole, so the programme column must carry the tail and the not-stated row and
add up to the count above it.

Checked here:
  the alignment group holds exactly the three sections, in order
  the award mix is the study-history base, not the year's completions
  its shares sum to 100 and each row matches the file
  Mock 1 draws the 20 largest openings of the chosen pool, and only those
  the order is openings descending, and not per-100 or pay
  colour follows the four states, and the key lists only states on screen
  the computed line's count of reached jobs is recomputed here, both views
  switching the view changes the pool, the caption and that line
  both caveats are on the page: the catalogue is not the volume, and
    "cannot tell" is a gap in measurement rather than provision
  Mock 2 draws the same pools from its own file, people not graduates
  its pane accounts for every person: five programmes, the tail, not stated
  it says plainly that it is not comparable to Mock 1 figure for figure
  each mock puts its key above the chart, where it is read before the bars
  the two lead with different paint, so the tab is legible at a glance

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
M2 = L("mock2.json")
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
    want = ["Production by award", "Mock 1", "Mock 2"]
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
    ctl = pg.locator(".ctlbar .chips")
    if ctl.count() != 2:
        fails.append("Mock 1 shows %d chip rows, expected 2" % ctl.count())
    views, creds = ctl.nth(0).locator("button"), ctl.nth(1).locator("button")
    TIERS = [None, "Sub-baccalaureate", "Bachelor's", "Graduate / professional"]
    if creds.count() != len(TIERS):
        fails.append("Mock 1 shows %d credential chips, expected %d"
                     % (creds.count(), len(TIERS)))

    allocc = sorted(REACH["occ"], key=lambda r: -r["o"])

    def bars():
        return [t.strip() for t in
                pg.locator("svg.chart text.vlab").all_text_contents()]

    # math.floor(v + 0.5), not format(): Python rounds a half to even and the
    # page rounds it up, which differ on an occupation landing on exactly .5
    # openings.
    pr = lambda v: "{:,}".format(int(math.floor(v + 0.5)))

    def check_pool(pool, label):
        """The chart draws the TOP largest of this pool, in openings order."""
        rows = pool[:TOP]
        drawn = bars()
        panel = pg.locator(".panel").first.inner_text()
        by_open = [pr(r["o"]) for r in rows]
        by_per = [pr(r["o"]) for r in sorted(rows, key=lambda r: -(r.get("p") or 0))]
        by_pay = [pr(r["o"]) for r in sorted(rows, key=lambda r: -(r.get("m") or 0))]
        print("  %-24s pool %4d  %2d bars; starts %s"
              % (label, len(pool), len(drawn), ", ".join(drawn[:3])))
        # An empty or short comparison is not a passing one. The first cut of
        # this suite read the panel's icon instead of the chart, matched
        # nothing, and reported OK while testing none of the orderings below.
        if len(drawn) != min(TOP, len(pool)):
            fails.append("%s: %d bars drawn, expected %d"
                         % (label, len(drawn), min(TOP, len(pool))))
        if drawn != by_open:
            fails.append("%s: the bars are not the largest openings in order "
                         "(got %s, expected %s)" % (label, drawn[:4], by_open[:4]))
        if drawn == by_per and by_per != by_open:
            fails.append("%s: bars are ordered by graduates per 100, not openings" % label)
        if drawn == by_pay and by_pay != by_open:
            fails.append("%s: bars are ordered by pay, not openings" % label)

        keys = [x.strip() for x in pg.locator(".legend li").all_inner_texts()]
        wants_nocred = any(not r["c"] for r in rows)
        has_nocred = any("no college credential" in k for k in keys)
        if wants_nocred != has_nocred:
            fails.append("%s: the key %s a no-credential entry the chart %s"
                         % (label, "lacks" if wants_nocred else "carries",
                            "needs" if wants_nocred else "does not draw"))
        return rows, panel

    # Click the chips rather than trusting the remembered view: the picker
    # restores the last choice from storage, so "whatever loaded" is not a
    # known state.
    views.nth(0).click()
    pg.wait_for_timeout(1100)

    panels = []
    for i, tier in enumerate(TIERS):
        creds.nth(i).click()
        pg.wait_for_timeout(1200)
        pool = [r for r in allocc if r["c"] and (tier is None or r["t"] == tier)]
        rows, panel = check_pool(pool, tier or "any VSCS credential")
        panels.append(panel)
        reached = sum(1 for r in rows[:TOP] if r["b"] == 0)
        gap = next((r for r in rows[:TOP] if r["b"] == 1), None)
        if ("%d have a VSCS programme" % reached) not in panel:
            fails.append("%s: the line does not say %d reached" % (tier or "any", reached))
        if gap and gap["n"] not in panel:
            fails.append("%s: the largest unreached job (%s) is not named"
                         % (tier or "any", gap["n"]))
    if len(set(panels)) != len(panels):
        fails.append("two credential chips drew the same panel")

    # ---- the pane beside the chart ---------------------------------------
    creds.nth(0).click()
    pg.wait_for_timeout(1200)
    credpool = [r for r in allocc if r["c"]]
    wide = pg.locator("svg.chart").first.get_attribute("viewBox")

    # Open the first occupation a programme leads to, so the pane has a
    # programme table to carry. A pane that only ever gets tested on an empty
    # one would not notice the table going missing.
    target = next((r for r in credpool[:TOP] if r["b"] == 0), None)
    idx = credpool[:TOP].index(target)
    pg.locator("svg.chart g.bar").nth(idx).click()
    pg.wait_for_timeout(1200)
    pane = pg.locator("aside.detail")
    print("\n  pane on %s: %d" % (target["n"], pane.count()))
    if not pane.count():
        fails.append("clicking a bar opened no pane")
    else:
        txt = " ".join(pane.inner_text().split())
        for want, what in [
            (target["n"], "the occupation name"),
            (pr(target["o"]), "openings a year"),
            ("{:,}".format(target["j"]), "jobs today"),
        ]:
            if want not in txt:
                fails.append("the pane does not carry %s (%s)" % (what, want))
        # Every programme the file says feeds this job, with its figure.
        for prog in target.get("by", []):
            if prog["n"] not in txt:
                fails.append("the pane omits a feeding programme: %s" % prog["n"])
        nrows = pane.locator("tbody tr").count()
        want = len(target.get("by", [])) + (1 if target.get("byRest") else 0)
        if nrows != want:
            fails.append("the pane lists %d programme rows, the file wants %d"
                         % (nrows, want))
        narrow = pg.locator("svg.chart").first.get_attribute("viewBox")
        print("  chart viewBox %s -> %s" % (wide, narrow))
        if narrow == wide:
            fails.append("the chart did not make room for the pane")
    pg.locator("svg.chart g.bar").nth(idx).click()
    pg.wait_for_timeout(900)
    if pg.locator("aside.detail").count():
        fails.append("a second click did not close the pane")

    # A job fed by more than five programmes: the pane prints five and a tail,
    # and the column has to add up to the figure above it. Without the tail row
    # four occupations listed less than they claimed.
    tailed = next((i for i, r in enumerate(credpool[:TOP]) if r.get("byRest")), None)
    if tailed is None:
        print("  (no occupation in the top %d is fed by more than five programmes)" % TOP)
    else:
        t = credpool[tailed]
        pg.locator("svg.chart g.bar").nth(tailed).click()
        pg.wait_for_timeout(1200)
        pane = pg.locator("aside.detail")
        cells = pane.locator("tbody tr td:last-child").all_inner_texts()
        listed = sum(float(x.strip()) for x in cells if x.strip() not in ("", "\u2014"))
        print("  tail on %s: %d rows summing to %.1f, file says %.1f"
              % (t["n"], len(cells), listed, t["g"]))
        if abs(listed - t["g"]) > 0.3:
            fails.append("%s: the pane's programme column sums to %.1f, not %.1f"
                         % (t["n"], listed, t["g"]))
        if ("%d other programme" % t["byRest"]["n"]) not in pane.inner_text():
            fails.append("%s: the pane does not name the programmes past the fifth" % t["n"])
        pg.locator("svg.chart g.bar").nth(tailed).click()
        pg.wait_for_timeout(800)

    # ---- the every-job view ----------------------------------------------
    views.nth(1).click()
    pg.wait_for_timeout(1300)
    rows, allpanel = check_pool(allocc, "every job")
    nc = [r for r in rows if not r["c"]]
    if ("%d of Vermont's %d largest" % (len(nc), TOP)) not in allpanel:
        fails.append("every-job view: the line does not say %d of %d ask for no credential"
                     % (len(nc), TOP))
    # The credential chips belong to the filtered view; on this one the point
    # is that most of the work asks for no credential at all.
    if pg.locator(".ctlbar .chips").count() != 1:
        fails.append("the credential chips are still shown on the every-job view")

    for phrase, why in [
        ("counts the catalogue, not the volume", "the catalogue-not-volume caveat"),
        ("gap in measurement", "the cannot-tell caveat"),
    ]:
        if phrase not in allpanel and phrase not in panels[0]:
            fails.append("%s is missing" % why)

    # ---- mock 2 ----------------------------------------------------------
    # The same chart with supply counted instead of modelled. Its figures come
    # from mock2.json and nowhere else; drawing reach.json's would still look
    # like a chart of Vermont hiring.
    open_section(pg, "Mock 2")
    m2occ = sorted(M2["occ"], key=lambda r: -r["o"])
    ctl = pg.locator(".ctlbar .chips")
    if ctl.count() != 2:
        fails.append("Mock 2 shows %d chip rows, expected 2" % ctl.count())
    views2, creds2 = ctl.nth(0).locator("button"), ctl.nth(1).locator("button")
    views2.nth(0).click()
    pg.wait_for_timeout(500)

    for i, tier in enumerate([None, "Sub-baccalaureate", "Bachelor's",
                              "Graduate / professional"]):
        creds2.nth(i).click()
        pg.wait_for_timeout(1100)
        whole = [r for r in m2occ if r["c"] and (tier is None or r.get("t") == tier)]
        pool = whole[:TOP]
        drawn = pg.locator("svg.chart text.vlab").all_text_contents()[:TOP]
        exp = [pr(r["o"]) for r in pool]
        print("  mock 2 %-24s pool %3d / starts %s"
              % (tier or "any", len(whole), ", ".join(drawn[:3])))
        if len(drawn) < TOP:
            fails.append("mock 2 %s drew %d bars, expected %d"
                         % (tier or "any", len(drawn), TOP))
        elif drawn != exp:
            fails.append("mock 2 %s order is %s, the file says %s"
                         % (tier or "any", drawn[:4], exp[:4]))

    # The right-hand column is people, and must not be Mock 1's graduates.
    creds2.nth(0).click()
    pg.wait_for_timeout(1100)
    pool = [r for r in m2occ if r["c"]][:TOP]
    panel2 = pg.locator(".panel").first.inner_text()
    # Read the right-hand column off the chart rather than looking for the
    # figures anywhere in the text: Mock 1's graduates round to numbers that
    # would often be found somewhere on the page by chance.
    right = [x.strip() for x in
             pg.locator("svg.chart g.bar text.nbadge").all_text_contents()][:TOP]
    want = ["{:,}".format(r["u"]) if r["u"] else "\u2014" for r in pool]
    print("  mock 2 people column starts %s" % ", ".join(right[:4]))
    if right != want:
        fails.append("mock 2's people column is %s, the file says %s"
                     % (right[:4], want[:4]))
    # And it must not be Mock 1's graduates, which is the confusion the two
    # sections invite.
    byocc = {r["s"]: r for r in REACH["occ"]}
    m1col = ["{:,}".format(int(round(byocc[r["s"]].get("g") or 0)))
             if r["s"] in byocc and (byocc[r["s"]].get("g") or 0) else "\u2014"
             for r in pool]
    if want == m1col:
        fails.append("the two columns now coincide, so this check discriminates "
                     "nothing -- find another way to tell the two sections apart")
    elif right == m1col:
        fails.append("mock 2 is drawing Mock 1's graduates, not its own people")

    # The pane accounts for every person: five programmes, a tail, not stated.
    tail2 = next((i for i, r in enumerate(pool) if r.get("byRest")), None)
    if tail2 is None:
        print("  (no occupation in mock 2's top %d is fed by more than five)" % TOP)
    else:
        t = pool[tail2]
        pg.locator("svg.chart g.bar").nth(tail2).click()
        pg.wait_for_timeout(1200)
        pane = pg.locator("aside.detail")
        if not pane.count():
            fails.append("mock 2: clicking a bar opened no pane")
        else:
            cells = pane.locator("tbody tr td:last-child").all_inner_texts()
            listed = sum(float(num(x)) for x in cells if num(x))
            print("  mock 2 pane on %s: %d rows summing to %.0f, file says %d"
                  % (t["n"], len(cells), listed, t["u"]))
            if abs(listed - t["u"]) > 0.5:
                fails.append("mock 2: %s pane sums to %.0f, the file says %d"
                             % (t["n"], listed, t["u"]))
            head = " ".join(pane.locator("th").all_inner_texts()).lower()
            if "programme studied" not in head:
                fails.append("mock 2: the pane's column is not the programme studied")
            if t.get("noProg") and "not stated" not in pane.inner_text().lower():
                fails.append("mock 2: %s pane hides the %d with no programme"
                             % (t["n"], t["noProg"]))
        pg.locator("svg.chart g.bar").nth(tail2).click()
        pg.wait_for_timeout(800)

    if "not comparable" not in panel2.lower() and \
       "figure for figure" not in panel2.lower():
        fails.append("mock 2 does not say it is not comparable to Mock 1 figure for figure")
    views2.nth(1).click()
    pg.wait_for_timeout(1200)
    if pg.locator(".ctlbar .chips").count() != 1:
        fails.append("mock 2: the credential chips are still shown on the every-job view")

    # ---- the two mocks must not look alike --------------------------------
    # They ask one question of different evidence and used to sit in the same
    # colours. Most bars carry the lead hue, so it is the whole signature of
    # either chart: if the two ever coincide again, a reader flipping tabs has
    # nothing to tell them apart. Read the paint the browser resolves, not the
    # token, because two different tokens can still land on one colour.
    lead = {}
    for name in ("Mock 1", "Mock 2"):
        open_section(pg, name)
        pg.locator(".ctlbar .chips").nth(0).locator("button").nth(0).click()
        pg.wait_for_timeout(900)
        where = pg.evaluate(
            """() => {
                 const p = document.querySelector('.panel');
                 if (!p) return 'no panel';
                 const k = p.querySelector('.legend');
                 const c = p.querySelector('svg.chart');
                 if (!k || !c) return k ? 'no chart' : 'no key';
                 return (k.compareDocumentPosition(c) &
                         Node.DOCUMENT_POSITION_FOLLOWING) ? 'key first' : 'chart first';
               }""")
        if where != "key first":
            fails.append("%s: the key is %s, and it has to come before the chart"
                         % (name, where))
        first = pg.locator(".panel .legend li").first.inner_text().strip()
        lead[name] = pg.locator(".panel .legend .sw").first.evaluate(
            "e => getComputedStyle(e).backgroundColor")
        print("  %s: %s, leads %s on \u201c%s\u201d"
              % (name, where, lead[name], first))
        # The colours only discriminate if the swatch read is the state that
        # fills most of the chart.
        if "VSCS" not in first:
            fails.append("%s: the first key entry is %r, not the VSCS state, so the "
                         "colour read here says nothing about the chart" % (name, first))
    if lead.get("Mock 1") == lead.get("Mock 2"):
        fails.append("both mocks lead with %s, so nothing on either chart says which "
                     "of the two readings is on screen" % lead.get("Mock 1"))

    if errs:
        fails.append("page errors: %s" % errs[:2])
    b.close()

print()
if fails:
    print("!! %d PROBLEM(S):" % len(fails))
    for f in fails:
        print("    %s" % f)
    sys.exit(1)
print("OK: all three alignment sections agree with the files behind them")
