"""Production by award, from the coded study histories rather than the
one-year federal completions file.

The two count different things and the numbers are not interchangeable:

  federal completions   credentials awarded in a single year, counted by the
                        institutions themselves. Complete, but one year only,
                        and it counts awards, so one person earning two is two.
  coded study histories what people who studied at CCV or Vermont State say
                        they earned. Many years, person-level, and it reaches
                        the same student across both institutions -- but it is
                        self-reported, so it sees only people who keep a public
                        profile, and 30% of the records name no award level.

This builds the second. The window is graduation years 2015 onwards, so the
mix is recent production rather than a seventy-year stock; records still in
progress or marked not completed are left out, because an award not finished
was not produced.

Reads the cached pull -- no query, nothing to dry-run. Refresh it by re-pulling
sandbox.autocoded_coded_profiles_educations filtered to the two VSCS UNITIDs
(~38 GB scanned) and writing it back to the path below.
"""
import io
import json
import os
import sys
import warnings

import pandas as pd

warnings.filterwarnings("ignore")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
SRC = r"G:\My Drive\Vermont Labor Market Analysis\autocoded\profiles_educations_vscs.parquet"

FROM, TO = 2015, 2026
# The coded award vocabulary, coarsest first. "certificate or nondegree award"
# is one bucket here where the federal file splits it by length, so this cannot
# say whether a certificate ran twelve weeks or two years.
AWARDS = ["certificate or nondegree award", "associate", "bachelor's",
          "master's", "doctoral or professional"]
LABEL = {
    "certificate or nondegree award": "Certificate or other non-degree award",
    "associate": "Associate degree",
    "bachelor's": "Bachelor's degree",
    "master's": "Master's degree",
    "doctoral or professional": "Doctoral or professional degree",
}
# An award recorded as unfinished was not produced.
UNFINISHED = {"in progress", "no"}
INST = {230861: "Community College of Vermont", 231165: "Vermont State University"}

d = pd.read_parquet(SRC)
d["lvl"] = d.strada_award_level.fillna("not stated")
win = d[(d.grad_year >= FROM) & (d.grad_year <= TO)].copy()

done = win[~win.strada_completed.fillna("").isin(UNFINISHED)]
mix = done[done.lvl.isin(AWARDS)]
tot = len(mix)
if not tot:
    raise SystemExit("no records survived the filters")

rows = []
for k in AWARDS:
    g = mix[mix.lvl == k]
    if not len(g):
        continue
    byinst = {INST[i]: int(n) for i, n in g.school_ipeds.value_counts().items() if i in INST}
    rows.append({"a": LABEL[k], "c": int(len(g)), "sh": round(len(g) / tot * 100, 1),
                 "inst": byinst})
rows.sort(key=lambda r: -r["c"])

# What the mix cannot see, stated rather than quietly dropped.
nolevel = int((win.lvl == "not stated").sum())
unfinished = int(win.strada_completed.fillna("").isin(UNFINISHED).sum())
noncred = int(win.lvl.isin(["some college", "high school or GED", "none"]).sum())

out = {
    "from": FROM, "to": TO,
    "n": tot,
    "people": int(mix.id.nunique()),
    "winRecords": int(len(win)),
    "winPeople": int(win.id.nunique()),
    "noLevel": nolevel,
    "noLevelPct": round(nolevel / len(win) * 100),
    "unfinished": unfinished,
    "nonCred": noncred,
    "rows": rows,
    "byInst": [{"i": INST[i], "c": int(n)}
               for i, n in mix.school_ipeds.value_counts().items() if i in INST],
}
if abs(sum(r["sh"] for r in rows) - 100) > 0.3:
    raise SystemExit("award shares sum to %.1f" % sum(r["sh"] for r in rows))
if sum(r["c"] for r in rows) != tot:
    raise SystemExit("award rows lose records")

p = os.path.join(DATA, "awardmix.json")
io.open(p, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print("wrote %s (%.1f KB)" % (p, os.path.getsize(p) / 1024))
print("%s-%s: %s records in the window, %s people" % (FROM, TO, "{:,}".format(out["winRecords"]),
                                                      "{:,}".format(out["winPeople"])))
print("mix base: %s finished awards with a stated level, %s people"
      % ("{:,}".format(tot), "{:,}".format(out["people"])))
for r in rows:
    print("   %-40s %5s  %4.1f%%" % (r["a"], "{:,}".format(r["c"]), r["sh"]))
print("not visible: %s records name no award level (%d%% of the window), "
      "%s unfinished, %s report no credential"
      % ("{:,}".format(nolevel), out["noLevelPct"], "{:,}".format(unfinished),
         "{:,}".format(noncred)))
