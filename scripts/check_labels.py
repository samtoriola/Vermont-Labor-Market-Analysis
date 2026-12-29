"""Walk every section and report chart labels still drawn with an ellipsis.

A truncated axis label is the one defect a build cannot catch: it compiles, it
renders, and it reads as a mistake. This asks the browser which labels actually
got cut, at the widths the charts are really drawn at.

It used to look only at the view each section opens on, which is why two cut
labels sat on Top jobs' Bottom 10 for as long as nobody clicked it. So it now
works every control on the panel as well -- the chip rows and the chart's own
toggles -- one at a time rather than in combination, which keeps this linear in
the number of controls while still reaching every set of rows a chart draws.

PNG is skipped because it downloads a file, and the figures table because it is
HTML rather than a chart and has no gutter to overrun.
"""
import os
import re
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:%s/" % os.environ.get("VT_PORT", "3163")

cut = {}
seen = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1700, "height": 1000})
    pg.goto(URL)
    pg.wait_for_timeout(1800)
    PROBE = """() => {
              const out = [];
              document.querySelectorAll('.panel svg.chart text').forEach(t => {
                const s = (t.textContent || '').trim();
                if (s.indexOf('\u2026') >= 0) out.push(s);
              });
              return out;
            }"""

    SKIP = ("png", "show the figures", "hide the figures")

    def probe(lab, via=None):
        """Record what is cut right now, and how many labels were on screen."""
        global seen
        for f in pg.evaluate(PROBE):
            cut.setdefault(f, set()).add(lab if via is None else "%s / %s" % (lab, via))
        seen += pg.locator(".panel svg.chart text").count()

    labels = pg.eval_on_selector_all(".sbitem", "els => els.map(e => e.textContent)")
    for lab in labels:
        pg.locator(".sbitem", has_text=lab).first.click()
        pg.wait_for_timeout(700)
        probe(lab)

        # Every other set of rows the panel can draw. Read the control names
        # first: clicking one re-renders the panel, so a handle taken before
        # the click goes stale.
        names = [" ".join((t or "").split())
                 for t in pg.eval_on_selector_all(
                     ".panel button", "els => els.map(e => e.textContent)")]
        for name in names:
            # The disclosure control is labelled with a chevron before its
            # words, so compare on the first letter onward or the skip list
            # quietly matches nothing.
            plain = re.sub(r"^[^0-9A-Za-z]+", "", name).lower()
            if not plain or plain.startswith(SKIP):
                continue
            btn = pg.locator(".panel button", has_text=name).first
            try:
                if not btn.is_visible() or btn.get_attribute("aria-pressed") == "true":
                    continue
                btn.click(timeout=2500)
            except Exception:
                continue        # a control that will not take a click is not a label defect
            pg.wait_for_timeout(450)
            probe(lab, name)

    b.close()

# A page that failed to hydrate has no chart text at all, and would otherwise
# report a clean pass. Nothing here is true unless the charts actually rendered.
#
# The floor sits above what the sections alone draw -- about 620, against about
# 840 with the controls worked -- so the sweep is load-bearing too. If the
# clicking silently stops, the count falls back to roughly 620 and this fails
# rather than reporting a clean pass over three quarters of the rows.
assert seen > 750, "only %d chart labels found -- the app did not render, or the \
panel controls were never worked" % seen
print("read %d chart labels" % seen)

if not cut:
    print("No truncated chart labels.")
else:
    print("Truncated chart labels (%d):" % len(cut))
    for text in sorted(cut):
        print("  %-40s on %s" % (text, ", ".join(sorted(cut[text]))[:70]))

raise SystemExit(1 if cut else 0)
