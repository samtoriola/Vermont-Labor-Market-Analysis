"""The Report tab: the output agrees with the tabs it came from.

A report travels away from the dashboard, so the thing that matters is not that
it renders but that it cannot print a figure the tool would contradict. Two of
these checks exist because the first build did exactly that:

  openings a year   48,718 printed against the home page's 48,893, because
                    summing the 22 occupation groups drops the occupations that
                    carry no group
  share below       42.5% printed against Wage quality's 41.1%, because rolling
                    the five credential tiers up is not the same arithmetic as
                    reading every occupation's pay ladder

Both are recomputed here from data/ and compared with what the page prints.

Also checked: every scope builds (all 13 labor market areas, all 22 groups, a
sample of programs), both formats render, the benchmark moves the figures, the
caveats reach the output, and the rendered text carries none of the words
check_report_language.py bans -- that check reads the source, this one reads
what a person would actually see, which includes anything arriving from data.

The county scope became "A labor market area" and nothing here followed it, so
every run since died on a chip that no longer exists -- before reaching 4c, the
check that counts printed pages. The one-pager had gone to two pages for
Vermont and for an area in the meantime, with its own guard dead in the water.
That is why 4d exists now: page count alone can always be bought back by
shrinking the type, so the floor under the type is asserted beside it.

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
D = lambda n: json.load(open(os.path.join(HERE, "..", "data", n), encoding="utf-8"))
LC = D("lightcast.json")
PCT = D("percentiles.json")
SOW = D("sow.json")
CTY = D("counties.json")

URL = "http://127.0.0.1:%s/" % os.environ.get("VT_PORT", "3205")
for _ in range(60):
    try:
        urllib.request.urlopen(URL, timeout=3).read()
        break
    except Exception:
        time.sleep(1)

fails = []

# ---- the arithmetic the page has to match, computed here independently -----

PTS = [(10, "p10"), (25, "p25"), (50, "p50"), (75, "p75"), (90, "p90")]


def share_below(box, floor):
    if not box:
        return None
    xs = [(box[k], q) for q, k in PTS if box.get(k)]
    if len(xs) < 2:
        return None
    if floor <= xs[0][0]:
        return 0.0
    if floor >= xs[-1][0]:
        return 100.0
    for i in range(len(xs) - 1):
        v0, q0 = xs[i]
        v1, q1 = xs[i + 1]
        if v0 <= floor <= v1:
            t = 0 if v1 == v0 else (floor - v0) / (v1 - v0)
            return q0 + t * (q1 - q0)
    return None


def state_below(lw_key):
    floor = LC["livingWage"][lw_key] * LC["hours"]
    tot = 0.0
    bel = 0.0
    for o in LC["allOcc"]:
        s = share_below(PCT["occ"].get(o.get("s")), floor)
        if s is None:
            continue
        j = o.get("j") or 0.0
        tot += j
        bel += j * s / 100
    return 100 * bel / tot if tot else None


OPEN = LC["openTotal"] / LC["openYears"]
# The jobs added over the occupations that grew, measured over 2021-2025 -- the
# same years as the openings, and over the same openYears. The other two are the
# figures the page must NOT be printing, kept so the checks below can tell them
# apart: NET charges posts lost in one occupation against posts created in
# another, and PROJ is the 2025-2030 forecast the page used to subtract from
# 2021-2025 openings. All three draw a plausible bar. Only GROSS shares a window
# with the openings it is taken out of.
GROSS = sum(max(o.get("chg") or 0, 0) for o in LC["allOcc"]) / LC["openYears"]
NET = sum((o.get("chg") or 0) for o in LC["allOcc"]) / LC["openYears"]
PROJ = sum(max(o.get("g5") or 0, 0) for o in LC["allOcc"]) / 5
BELOW_DEFAULT = state_below(LC["defaultLW"])

print("expected: openings %s/yr, added %s/yr observed gross "
      "(not %s/yr net, not %s/yr projected), below %.1f%%"
      % ("{:,.0f}".format(OPEN), "{:,.0f}".format(GROSS), "{:,.0f}".format(NET),
         "{:,.0f}".format(PROJ), BELOW_DEFAULT))

# Words the output must not contain, mirroring check_report_language.py.
BANNED = ["best", "worst", "poor", "problem", "crisis", "failing", "underpaid",
          "healthy", "struggling", "alarming", "troubling", "should", "must",
          "simply", "clearly", "obviously", "vulnerable", "mismatch"]


def chips(pg, group):
    return pg.locator(".rankctl", has_text=group).locator("button")


def pick_chip(pg, group, label):
    chips(pg, group).filter(has_text=re.compile("^%s$" % re.escape(label))).first.click()
    pg.wait_for_timeout(700)


def out_text(pg):
    return " ".join(pg.locator("#rpt-out").inner_text().split())


with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_context(viewport={"width": 1680, "height": 1400}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(600)
    pg.locator(".sbitem", has_text="Report").first.click()
    pg.wait_for_timeout(1400)

    if not pg.locator("#rpt-out").count():
        fails.append("the report output did not render at all")
        print("FAIL  no #rpt-out")
        b.close()
        sys.exit(1)

    # ---- 1. the two figures that disagreed with the tabs on the first build
    txt = out_text(pg)
    want_open = "{:,.0f}".format(OPEN)
    want_below = "%.1f%%" % BELOW_DEFAULT
    print("\n--- Vermont / one-pager ---")
    print("  openings printed as %s (home page prints %s)"
          % ("found" if want_open in txt else "MISSING", want_open))
    if want_open not in txt:
        fails.append("openings a year: %s is not in the output (the home page prints it)" % want_open)
    if want_below not in txt:
        fails.append("share below: %s is not in the output (Wage quality prints it)" % want_below)
    else:
        print("  share below printed as %s, matching Wage quality" % want_below)

    # The number of findings should match what the control bar claims. The bar
    # counts them as "takeaways" now and this looked for "findings", so the
    # count went unchecked and the failure it raised read as a contradiction:
    # says '6 takeaways' but the page has 6 findings. Either word counts.
    n_fnd = pg.locator("#rpt-out .rfnd").count()
    claim = pg.locator(".rptgo .ctrlnote").inner_text()
    m = re.search(r"(\d+) (?:findings|takeaways)", claim)
    if not m or int(m.group(1)) != n_fnd:
        fails.append("control bar says %r but the page has %d findings" % (claim, n_fnd))
    else:
        # Printed only when it is true: this line used to go out regardless,
        # directly under a failure saying the opposite.
        print("  %d findings rendered, control bar agrees" % n_fnd)

    # Every finding needs a figure the reader can check, not just a headline.
    thin = []
    for i in range(n_fnd):
        f = pg.locator("#rpt-out .rfnd").nth(i)
        has = f.locator(".rbar").count() + f.locator(".rtbl tr").count() + f.locator(".rstat").count()
        if not has:
            thin.append(f.locator("h4").inner_text()[:50])
        if not f.locator(".rsrc").count():
            fails.append("a finding carries no source line: %s" % f.locator("h4").inner_text()[:50])
    if thin:
        fails.append("findings with no figures under them: %s" % thin)

    # Caveats travel with the output.
    for key in ["jobs, not people", "modelled", "pay distribution"]:
        if key.lower() not in txt.lower():
            fails.append("the one-pager does not carry the caveat about %r" % key)

    # ---- 2. the benchmark actually moves the figures
    sel = pg.locator("#lw-select")
    sel.select_option(value="1 adult, 1 child")
    pg.wait_for_timeout(900)
    txt2 = out_text(pg)
    want2 = "%.1f%%" % state_below("1 adult, 1 child")
    if want2 not in txt2:
        fails.append("after switching benchmark, %s is not in the output" % want2)
    else:
        print("  benchmark switch moves the share to %s" % want2)
    if txt2 == txt:
        fails.append("switching the benchmark changed nothing in the output")
    sel.select_option(value=LC["defaultLW"])
    pg.wait_for_timeout(800)

    # ---- 3. the deck renders, and prints every slide rather than one
    pick_chip(pg, "Format", "Slide deck")
    n_sl = pg.locator("#rpt-out .rslide").count()
    shown = pg.locator("#rpt-out .rslide:not(.off)").count()
    print("\n--- Vermont / slide deck ---")
    print("  %d slides in the DOM, %d visible" % (n_sl, shown))
    if n_sl != n_fnd + 2:
        fails.append("%d slides for %d findings; expected %d" % (n_sl, n_fnd, n_fnd + 2))
    if shown != 1:
        fails.append("%d slides visible at once; the viewer should show one" % shown)
    # All of them have to be in the document, or printing yields a one-slide deck.
    if n_sl < 3:
        fails.append("the deck has fewer than three slides")
    pg.locator(".rdots .rdot").nth(2).click()
    pg.wait_for_timeout(500)
    if pg.locator("#rpt-out .rslide:not(.off)").count() != 1:
        fails.append("after paging, the deck does not show exactly one slide")

    # ---- 3b. no slide silently drops a row ----------------------------
    # The frame is fixed 16:9 and clips rather than scrolls, so content that
    # does not fit simply disappears -- at its worst a source line reading
    # "five highest replacement rates, and the lowest" sat above four rows.
    # Measured with rectangles, not scrollHeight: the fit box is scaled with a
    # transform, which layout metrics do not see.
    CLIP = """() => {
      const s = document.querySelector('.rslide:not(.off)');
      const bdy = s.querySelector('.rbody');
      if (!bdy) return { over: 0, head: '' };
      const inner = bdy.firstElementChild;
      const br = bdy.getBoundingClientRect();
      let bottom = br.top;
      Array.from(inner ? inner.children : []).forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height) bottom = Math.max(bottom, r.bottom);
      });
      return { over: Math.round(bottom - br.bottom),
               head: s.querySelector('h3').textContent.slice(0, 44) };
    }"""

    def clip_scan(tag):
        n = pg.locator(".rdots .rdot").count()
        worst = []
        for i in range(n):
            pg.locator(".rdots .rdot").nth(i).click()
            pg.wait_for_timeout(190)
            o = pg.evaluate(CLIP)
            # Up to 6px is the last row's own border, not a dropped row.
            if o["over"] > 6:
                worst.append((i + 1, o["over"], o["head"]))
        print("  %-22s %d slides, clipped: %s" % (tag, n, worst or "none"))
        if worst:
            fails.append("%s: slides clip their content: %s" % (tag, worst))
        return n

    print()
    pick_chip(pg, "Format", "Slide deck")
    clip_scan("Vermont")

    # ---- 4. every scope builds
    print("\n--- every scope ---")
    for group, label, sel_id, n_expect in [
        ("Scope", "A labor market area", "#rpt-pick", 13),
        ("Scope", "An occupation group", "#rpt-pick", 22),
        ("Scope", "A VSCS program", "#rpt-pick", None),
    ]:
        pick_chip(pg, group, label)
        pick_chip(pg, "Format", "One-pager")
        opts = pg.locator(sel_id + " option")
        n = opts.count()
        if n_expect and n != n_expect:
            fails.append("%s offers %d options, expected %d" % (label, n, n_expect))
        print("  %-22s %d options" % (label, n))
        # Walk a sample rather than all 149 programs: first, middle, last.
        idx = sorted({0, n // 2, n - 1})
        for i in idx:
            val = opts.nth(i).get_attribute("value")
            pg.locator(sel_id).select_option(value=val)
            pg.wait_for_timeout(450)
            k = pg.locator("#rpt-out .rfnd").count()
            t = out_text(pg)
            if k == 0:
                fails.append("%s = %r produced no findings" % (label, val))
            if "NaN" in t or "undefined" in t or "—%" in t:
                fails.append("%s = %r prints a broken figure" % (label, val))
            bad = [w for w in BANNED if re.search(r"(?<![a-z])%s(?![a-z])" % w, t.lower())]
            if bad:
                fails.append("%s = %r prints a word that grades: %s" % (label, val, bad))
        print("    sampled %d of them, all built" % len(idx))
        # The deck for this scope, on the option left selected above.
        pick_chip(pg, "Format", "Slide deck")
        clip_scan(label)
        pick_chip(pg, "Format", "One-pager")

    # ---- 4a. claims match the data, and both ends survive a trim ------
    # The headline on the replacement finding used to read "groups with higher
    # replacement rates have smaller shares clearing the benchmark", which
    # states a rule the data does not carry: at r = -0.71 roughly four ordered
    # pairs in five run that way, and the group with the fifth-highest
    # replacement rate clears 85.8%. It now counts the run at the top, which is
    # checkable -- so it is checked, against the same data the tab reads.
    pick_chip(pg, "Scope", "Vermont")
    pick_chip(pg, "Format", "One-pager")

    fams = [r for r in LC["families"]
            if r.get("turn") is not None and r.get("above")]
    fams.sort(key=lambda r: -r["turn"])
    clear = lambda r: r["above"][LC["defaultLW"]]
    state_clear = 100 - BELOW_DEFAULT
    run = 0
    while run < len(fams) and clear(fams[run]) < state_clear:
        run += 1
    import math
    top_max = math.ceil(max(clear(r) for r in fams[:run]))
    lowest_turn = fams[-1]["f"]

    found = pg.evaluate("""() => Array.from(document.querySelectorAll('.rfnd')).map((f) => ({
        head: f.querySelector('h4').textContent.replace(/\s+/g, ' ').trim(),
        src: (f.querySelector('.rsrc') || {}).textContent || '',
        last: (() => { const rs = f.querySelectorAll('tbody tr');
          return rs.length ? rs[rs.length - 1].querySelector('td').textContent.trim() : null; })(),
      }))""")

    rep = [f for f in found if "replacement rates" in f["head"]]
    if not rep:
        fails.append("the replacement finding is not on the one-pager")
    else:
        h = rep[0]["head"]
        print()
        print("  headline: %s" % h[2:])
        if ("%d highest" % run) not in h or ("%d%%" % top_max) not in h:
            fails.append("the headline says %r; the data says a run of %d under %d%%"
                         % (h, run, top_max))
        if rep[0]["last"] != lowest_turn:
            fails.append("the trimmed table ends on %r; the lowest replacement rate is %r"
                         % (rep[0]["last"], lowest_turn))
        else:
            print("  table still ends on %s, the lowest replacement rate" % lowest_turn)

    # Any table whose source line promises both ends has to show both ends.
    # Bars carry the same promise in their own note, which reads "showing 5 of
    # 14, including both ends" with no "rows" in it -- so match on the row
    # wording, or every bar chart looks like a table with no rows.
    thin = {r["f"] for r in SOW["vscs"]["byFamily"] if r["linked"] < 1}
    for f in found:
        if "rows, including both ends" in f["src"] and f["last"] is None:
            fails.append("a finding promises both table ends with no table: %s"
                         % f["head"][:50])
    vscs = [f for f in found if "Attributed graduates" in f["head"]]
    if vscs and vscs[0]["last"] not in thin:
        fails.append("the VSCS table ends on %r, which is not one of the groups "
                     "under one attributed graduate" % vscs[0]["last"])
    elif vscs:
        print("  VSCS table still ends on %s, a group under one graduate" % vscs[0]["last"])

    # ---- 4b. the headlines that state a shape, at every benchmark ----
    # Five more claims went the way the replacement one did, and four of them
    # were wrong at a benchmark that is not the default:
    #
    #   credential ladder   "rises with the credential the work asks for" --
    #                       it falls at a rung at three of the eight, and is
    #                       flat at 100% at two more
    #   openings split      counted NET job change as "jobs the projection
    #                       creates", netting 171 shrinking occupations against
    #                       the rest
    #   group geography     "where the group is a larger share of local jobs"
    #                       over the six highest local shares, which for nine
    #                       of the 22 groups included counties below the state
    #   county mix          named the group that differs most from the state
    #                       without putting it in the table, in 5 of 14
    #   replacement run     run = 0 at the two-earner benchmark printed
    #                       "under -Infinity% of jobs"
    #
    # So the shape is recomputed here and the headline has to match it.
    print("\n--- headlines that state a shape ---")

    TIERS = ["No formal credential", "High school", "Sub-baccalaureate",
             "Bachelor's", "Graduate / professional"]
    trow = {t["t"]: t for t in LC["tiers"]}
    seen = {"rises": 0, "spans": 0, "same": 0}
    for key in LC["livingWage"]:
        pg.locator("#lw-select").select_option(value=key)
        pg.wait_for_timeout(620)
        heads = pg.eval_on_selector_all(
            "#rpt-out .rfnd h4",
            "e => e.map(x => x.textContent.replace(/\\s+/g, ' ').trim())")
        lad = [h for h in heads
               if "clear" in h.lower() and ("credential" in h.lower() or "rung" in h.lower())]
        vals = [trow[t]["above"][key] for t in TIERS if t in trow]
        mono = all(b >= a - 0.05 for a, b in zip(vals, vals[1:]))
        flat = max(vals) - min(vals) < 0.05
        if not lad:
            fails.append("no credential-ladder headline at %r" % key)
        else:
            h = lad[0]
            if flat:
                ok, seen["same"] = "same share" in h, seen["same"] + 1
            elif mono:
                ok, seen["rises"] = "rises at every rung" in h, seen["rises"] + 1
            else:
                ok, seen["spans"] = ("spans" in h and "rises" not in h), seen["spans"] + 1
            if not ok:
                fails.append("at %r the ladder is %s, and the headline reads %r"
                             % (key, "flat" if flat else "rising" if mono
                                else "not monotonic", h))
        # Nothing anywhere in the output may print a non-finite figure.
        t_k = out_text(pg)
        for junk in ["Infinity", "NaN", "undefined"]:
            if junk in t_k:
                fails.append("at %r the report prints %r" % (key, junk))
    print("  credential ladder: %d rising, %d spanning, %d flat, over %d benchmarks"
          % (seen["rises"], seen["spans"], seen["same"], len(LC["livingWage"])))
    pg.locator("#lw-select").select_option(value=LC["defaultLW"])
    pg.wait_for_timeout(650)

    # The jobs taken out of openings have to come from the openings' own years.
    # Both terms are now 2021-2025. Subtracting the 2025-2030 projection instead
    # put the refilled share at 96.8% against 80.3% here -- sixteen points off a
    # headline, from a seam between two windows and not from anything in
    # Vermont. The wrong figure is as plausible as the right one on the page, so
    # it is not enough to look for the right number: the two the page must not be
    # printing are named and checked for.
    t = out_text(pg)
    # Its own list, not `fails`: that one already carries every earlier failure
    # in this run, so testing it here would report the split as broken whenever
    # anything else was, and stay silent about the split when it was fine.
    split = []
    if "{:,}".format(round(GROSS)) not in t:
        split.append("the openings split does not print %s, the jobs added a year "
                     "over 2021-2025" % "{:,}".format(round(GROSS)))
    elif ("%.1f" % round((OPEN - GROSS) / GROSS, 1)) not in t:
        split.append("the openings split does not print the ratio %.1f"
                     % round((OPEN - GROSS) / GROSS, 1))
    for nm, v in (("the 2025-2030 projection", PROJ),
                  ("net of the occupations that shrank", NET)):
        if "{:,}".format(round(v)) in t:
            split.append("the openings split prints %s, which is %s, not the jobs "
                         "added over the openings' own 2021-2025"
                         % ("{:,}".format(round(v)), nm))
    fails.extend(split)
    if not split:
        print("  openings split: %s added a year over 2021-2025, %.1f refilled per "
              "added job (not %s projected, not %s net)"
              % ("{:,}".format(round(GROSS)), (OPEN - GROSS) / GROSS,
                 "{:,}".format(round(PROJ)), "{:,}".format(round(NET))))

    # The "Occupation mix" finding this used to check is gone from
    # lib/report.js -- the area scope now carries Size and growth, pay by
    # credential, postings, jobs against completions, and the largest
    # occupations. The loop survived the removal and kept passing, because a
    # finding it cannot find makes it `continue`: it iterated every option,
    # asserted nothing, and printed that the group named as differing most had
    # a row in all of them. Retired rather than repointed, since the sentence
    # it guarded is no longer written anywhere.

    # And the geography bars carry the statewide share, so the comparison the
    # headline used to assert is on the page instead.
    pick_chip(pg, "Scope", "An occupation group")
    gopts = pg.locator("#rpt-pick option")
    vals = [gopts.nth(i).get_attribute("value") for i in range(gopts.count())]
    for val in [v for v in vals if "Healthcare Support" in (v or "")] or vals[:1]:
        pg.locator("#rpt-pick").select_option(value=val)
        pg.wait_for_timeout(520)
        got = pg.evaluate("""() => {
          const f = Array.from(document.querySelectorAll('.rfnd')).filter(
            (x) => /counties/.test(x.querySelector('h4').textContent))[0];
          if (!f) return null;
          return { head: f.querySelector('h4').textContent,
                   bars: Array.from(f.querySelectorAll('.rbl')).map((b) => b.textContent) };
        }""")
        if not got:
            fails.append("%s carries no geography finding" % val)
        elif "larger share" in got["head"]:
            fails.append("%s still claims its counties hold a larger share" % val)
        elif not [b for b in got["bars"] if "Vermont" in b]:
            fails.append("%s: the geography bars carry no statewide row to compare "
                         "against" % val)
        else:
            print("  %s: the bars carry the statewide share" % val)
    pick_chip(pg, "Scope", "Vermont")

    # ---- 4c. the one-pager is one page -------------------------------
    # The name is a promise, and it is the promise that breaks quietly: adding
    # a finding, or a county whose name wraps a headline, costs a line and the
    # document silently becomes two pages. Counted from a real PDF rather than
    # from element heights, because the panel's own chrome printing above the
    # report is what made it five pages the first time and no element
    # measurement of the report itself would have shown that.
    print()
    pick_chip(pg, "Format", "One-pager")
    for label in ["Vermont", "A labor market area", "An occupation group", "A VSCS program"]:
        pick_chip(pg, "Scope", label)
        pdf = pg.pdf(format="Letter", print_background=True,
                     margin={"top": "0.5in", "bottom": "0.5in",
                             "left": "0.5in", "right": "0.5in"})
        n = len(re.findall(rb"/Type\s*/Page[^s]", pdf))
        print("  one-pager / %-22s %d page(s)" % (label, n))
        if n != 1:
            fails.append("the one-pager prints %d pages for %s" % (n, label))

    # The deck is the opposite promise: every slide on its own page, not just
    # the one the viewer happens to be showing.
    pick_chip(pg, "Scope", "Vermont")
    pick_chip(pg, "Format", "Slide deck")
    want = pg.locator("#rpt-out .rslide").count()
    pdf = pg.pdf(format="Letter", print_background=True,
                 margin={"top": "0.5in", "bottom": "0.5in",
                         "left": "0.5in", "right": "0.5in"})
    n = len(re.findall(rb"/Type\s*/Page[^s]", pdf))
    print("  deck / Vermont             %d page(s) for %d slides" % (n, want))
    if n != want:
        fails.append("the deck prints %d pages for %d slides" % (n, want))
    pick_chip(pg, "Format", "One-pager")

    # ---- 4d. one page, but not at any price --------------------------
    # 4c can always be satisfied by making the letters smaller, and that is
    # what had happened: to hold a page the one-pager had gone to 8pt body,
    # 6.5pt bar labels and table cells, 5.5pt column headings and source lines,
    # 5pt footer. It printed two pages anyway, because the one block the print
    # rules never sized -- the takeaways, left at their 15px screen size --
    # was taking 400 of the 960 points on the page, more than all six findings,
    # their bars and their tables put together.
    #
    # So the promise has two halves and both are asserted. The page count is
    # 4c. The floor under the type is here, because at 5pt a source line is
    # not small print, it is decoration.
    print()
    PT = 96.0 / 72.0          # one point, in CSS pixels
    FLOOR = 6.0               # points; the footer and the sources list sit here

    for label in ["Vermont", "A labor market area", "An occupation group", "A VSCS program"]:
        pick_chip(pg, "Scope", label)
        pg.emulate_media(media="print")
        pg.set_viewport_size({"width": 720, "height": 960})
        pg.wait_for_timeout(300)
        small = pg.evaluate("""() => {
          const out = [];
          document.querySelectorAll('.rpage *').forEach((e) => {
            const t = (e.textContent || '').trim();
            if (!t) return;
            // only the element that actually carries the text, not its wrappers
            if ([...e.children].some((k) => (k.textContent || '').trim() === t)) return;
            out.push({ px: parseFloat(getComputedStyle(e).fontSize),
                       cls: String(e.className || e.tagName).slice(0, 24) });
          });
          return out;
        }""")
        # A printed bar label is held to one line and ellipsed, so it can lose
        # text with nothing on the page saying so -- "General and Operations
        # Managers · $47.42/hr" printed without its wage, and a label broke off
        # mid-clause. Raising the type from 6.5pt made it worse before
        # shortLabel and a wider label track made it go away. On a document
        # that leaves the tool, text silently dropped is worse than a short bar.
        chopped = pg.evaluate("""() => [...document.querySelectorAll('.rpage .rbl')]
            .filter((e) => e.scrollWidth - e.clientWidth > 1)
            .map((e) => e.textContent.trim().slice(0, 46))""")
        pg.emulate_media(media="screen")
        pg.set_viewport_size({"width": 1600, "height": 1200})
        pg.wait_for_timeout(260)

        if chopped:
            fails.append("printed %s cuts %d bar label(s) off: %s"
                         % (label, len(chopped), chopped[:3]))

        under = sorted({(round(s["px"] / PT, 2), s["cls"]) for s in small
                        if s["px"] / PT < FLOOR - 0.01})
        least = min((s["px"] for s in small), default=0) / PT
        if under:
            fails.append("printed %s sets text below %.1fpt: %s"
                         % (label, FLOOR, under[:4]))
        elif not chopped:
            print("  print type / %-22s smallest is %.1fpt across %d elements"
                  % (label, least, len(small)))

    # ---- 4e. the one-pager on screen ---------------------------------
    # Three things a reader meets before any figure does, each of which had
    # gone wrong while every arithmetic check above stayed green: labels that
    # wrapped mid-phrase, small print below the contrast floor, and a finding
    # left alone in its row with an empty track beside it.
    print()
    for label in ["Vermont", "A labor market area", "An occupation group", "A VSCS program"]:
        pick_chip(pg, "Scope", label)
        pg.wait_for_timeout(430)
        got = pg.evaluate("""() => {
          const lum = (c) => {
            const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92
                                      : Math.pow((x + 0.055) / 1.055, 2.4); };
            return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
          };
          // parseFloat, not Number: the last component of "rgb(119, 124, 129)"
          // splits as " 129)", Number gives NaN, every ratio came out NaN, and
          // `NaN < 4.5` is false -- so this reported that the small print
          // cleared the floor no matter what colour it actually was.
          const rgb = (s) => s.slice(s.indexOf('(') + 1).split(',').slice(0, 3)
                              .map((v) => parseFloat(v));
          const ratio = (a, b) => { const x = lum(a), y = lum(b);
            return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

          // the background actually behind the page, not an assumed white
          let bg = [255, 255, 255];
          for (let e = document.querySelector('.rpage'); e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c && c.indexOf('rgba(0, 0, 0, 0)') !== 0) { bg = rgb(c); break; }
          }

          const wrapped = [...document.querySelectorAll('.rpage .rbl')].filter((e) => {
            const lh = parseFloat(getComputedStyle(e).lineHeight);
            return e.getBoundingClientRect().height > lh * 1.4;
          }).map((e) => e.textContent.trim().slice(0, 40));

          const dim = [...document.querySelectorAll(
              '.rpage .rsrc, .rpage .rtbl th, .rpage .rcell .rk, .rpage .rstat .rk,'
              + ' .rpage .rsrclist li, .rpage .rsrclist .rfh')]
            .map((e) => [Math.round(ratio(rgb(getComputedStyle(e).color), bg) * 100) / 100,
                         String(e.className || e.tagName).slice(0, 20)])
            .filter((r) => r[0] < 4.5);

          const f = [...document.querySelectorAll('.rpage .rfnd')]
            .map((e) => Math.round(e.getBoundingClientRect().width));
          const full = f.length ? Math.max(...f) : 0;
          const narrow = f.filter((w) => w < full * 0.75).length;

          return { wrapped, dim, n: f.length, narrow, wide: f.length - narrow,
                   lab: document.querySelectorAll('.rpage .rbl').length };
        }""")
        if got["wrapped"]:
            fails.append("%s: %d bar label(s) wrap on screen, e.g. %s"
                         % (label, len(got["wrapped"]), got["wrapped"][:2]))
        if got["dim"]:
            fails.append("%s: small print under 4.5:1 on the one-pager -- %s"
                         % (label, got["dim"][:3]))
        # Narrow findings sit two to a row, so an odd count means one of them
        # is alone with a column of white beside it.
        if got["narrow"] % 2:
            fails.append("%s: %d narrow findings, so one is left alone in its row"
                         % (label, got["narrow"]))
        if not (got["wrapped"] or got["dim"] or got["narrow"] % 2):
            print("  screen / %-22s %d findings (%d paired, %d full width), "
                  "%d labels, none wrapped, small print clears 4.5:1"
                  % (label, got["n"], got["narrow"], got["wide"], got["lab"]))
    pick_chip(pg, "Scope", "Vermont")

    # ---- 5. back to Vermont, and the rendered text stays clean
    pick_chip(pg, "Scope", "Vermont")
    t = out_text(pg)
    bad = [w for w in BANNED if re.search(r"(?<![a-z])%s(?![a-z])" % w, t.lower())]
    if bad:
        fails.append("the Vermont report prints a word that grades: %s" % bad)
    else:
        print("\n  rendered text carries none of the %d banned terms" % len(BANNED))

    if errs:
        fails.append("page errors: %s" % errs[:2])
    b.close()

print()
if fails:
    for f in fails:
        print("FAIL  %s" % f)
    sys.exit(1)
print("OK  the report agrees with the tabs it came from")
