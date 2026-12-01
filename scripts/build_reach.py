"""Reach: how much of Vermont's credential-level hiring VSCS programs lead into.

Three states per occupation, and the third is the point of the thing:

  0  a VSCS program leads here
  1  none does
  2  the question cannot be answered from these sources

State 2 is every unreached occupation whose typical entry credential is a
postsecondary nondegree award -- the CNA, CDL, dental-assisting territory.
Those are usually taught in short non-credit courses, and the federal
completions file counts credit-bearing awards only. Folding them into state 1
would report a gap in provision where what exists is a gap in measurement, and
the two call for completely different responses.

The dashboard's own tier map cannot make that split: build.py folds
"Postsecondary nondegree award" into "Sub-baccalaureate" alongside associate
degrees, so the distinction is lost before it reaches the app. Statewide the
nondegree class carries 2,823 openings a year against associate's 1,018, which
is why it is worth separating here rather than left inside that tier.

Reads the occupation CSV and data/sow.json, and pulls only the crosswalk from
BigQuery -- 0.55 MB scanned, dry-run before it runs.
"""
import io
import json
import os
import sys
import warnings

import pandas as pd
from google.cloud import bigquery

warnings.filterwarnings("ignore")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
FOLDER = r"G:\My Drive\Vermont Labor Market Analysis"
UPD = os.path.join(FOLDER, "Occupation_Table_All_Occupations_in_Vermont_37191a85abaf7e4a_Updated.csv")

ND = "Postsecondary nondegree award"
# The tiers a VSCS award can satisfy, matching VSCS_TIERS in lib/data.js.
CRED = {"Sub-baccalaureate", "Bachelor's", "Graduate / professional"}
# An occupation counts as reached above this many attributed graduates. The
# allocation spreads to fractions, so without a floor a hundredth of a graduate
# would pull a whole occupation's openings in. At 0.5 the shares move by under
# a tenth of a point on almost every group, so the choice is not load-bearing.
FLOOR = 0.05

L = lambda n: json.load(io.open(os.path.join(DATA, n), encoding="utf-8"))
LC, SOW = L("lightcast.json"), L("sow.json")
V = SOW["vscs"]
occ = {o["s"]: o for o in LC["allOcc"]}

up = pd.read_csv(UPD, encoding="utf-8-sig", low_memory=False)
up["soc"] = up["SOC"].astype(str)
EDU = dict(zip(up.soc, up["Typical Entry Level Education"]))

SQL = """SELECT CIP2020Code AS cip, CIP2020Title AS cipname, SOC2018Code AS soc
         FROM `strada-data-lab-c9d1.cip_soc_crosswalk.cip2020_soc2018_crosswalk`"""
c = bigquery.Client(project="strada-data-lab-c9d1")
dry = c.query(SQL, job_config=bigquery.QueryJobConfig(dry_run=True, use_query_cache=False))
print("crosswalk dry run: %.3f MB" % (dry.total_bytes_processed / 1e6))
if dry.total_bytes_processed > 50e6:
    raise SystemExit("unexpectedly large scan -- stopping")
xw = c.query(SQL).to_dataframe()
xw["cips"] = xw.cip.map(lambda v: "%07.4f" % v)

# Every VSCS program code on record, and the subset with 2024 completions. The
# difference matters: a code with no completions is a course that exists and
# produced nobody, which is a different finding from one VSCS never ran.
allcip = {("%07.4f" % float(p["cip"])): p for p in V["byCip"]}
vs = {k: p for k, p in allcip.items() if p["c"]}

alloc, feedby = {}, {}
for k, p in vs.items():
    vt = [s for s in xw[xw.cips == k].soc if s in occ]
    if not vt:
        continue
    w = {s: occ[s]["j"] for s in vt}
    tot = sum(w.values())
    for s in vt:
        v = p["c"] * ((w[s] / tot) if tot else 1.0 / len(vt))
        alloc[s] = alloc.get(s, 0.0) + v
        feedby.setdefault(s, {})
        feedby[s][p["n"].rstrip(".")] = feedby[s].get(p["n"].rstrip("."), 0.0) + v
fed = {s for s, v in alloc.items() if v > FLOOR}

bysoc = {}
for _, r in xw.iterrows():
    bysoc.setdefault(r.soc, set()).add(r.cips)

# Rows a reader should not chase. Two are taught without credit; the third
# cannot be matched at all, because the occupation file carries one aggregate
# postsecondary-teaching code and the crosswalk only ever names specific ones.
FLAG = {
    "25-1099": "Cannot be matched: this file holds one combined teaching occupation, "
               "and the national guide only ever names specific teaching jobs.",
    "31-1131": "Usually taught in short courses that carry no college credit, so the "
               "graduate counts behind this page would not see it.",
    "53-3032": "Usually taught in short courses that carry no college credit, so the "
               "graduate counts behind this page would not see it.",
}

rows = []
for s, o in occ.items():
    if o["t"] not in CRED:
        continue
    nd = EDU.get(s) == ND
    r = {"s": s, "n": o["n"], "f": o["f"], "t": o["t"], "o": o["o"],
         "m": (int(o["m"]) if o.get("m") else None),
         "b": 0 if s in fed else (2 if nd else 1)}
    if s in fed:
        r["g"] = round(alloc[s], 1)
        r["p"] = round(alloc[s] / o["o"] * 100, 1) if o["o"] else None
        r["by"] = [n for n, _ in sorted(feedby.get(s, {}).items(), key=lambda kv: -kv[1])[:2]]
    if s in FLAG:
        r["x"] = FLAG[s]
    rows.append(r)
rows.sort(key=lambda r: -r["o"])

# Why nothing leads to the state-1 occupations. Mutually exclusive, in order.
WHY = [
    ("nothing", "No course of study anywhere is linked to this job"),
    ("grad", "The job needs a graduate or professional degree"),
    ("dormant", "VSCS lists the course but nobody finished it in 2024"),
    ("notoffered", "A course exists elsewhere, VSCS does not run it"),
]
cat = {}
for r in rows:
    if r["b"] != 1:
        continue
    s = r["s"]
    cips = bysoc.get(s, set())
    if not cips:
        k = "nothing"
    elif occ[s]["t"] == "Graduate / professional":
        k = "grad"
    elif [x for x in cips if x in allcip and x not in vs]:
        k = "dormant"
    else:
        k = "notoffered"
    cat.setdefault(k, []).append(s)

band_open = [sum(r["o"] for r in rows if r["b"] == b) for b in (0, 1, 2)]
why = []
for k, lab in WHY:
    g = cat.get(k, [])
    if not g:
        continue
    why.append({
        "k": k, "lab": lab, "n": len(g),
        "o": round(sum(occ[s]["o"] for s in g)),
        "pct": round(sum(occ[s]["o"] for s in g) / band_open[1] * 100),
        "ex": [occ[s]["n"] for s in sorted(g, key=lambda s: -occ[s]["o"])[:3]],
    })
why.sort(key=lambda w: -w["o"])

out = {
    "floor": FLOOR,
    "credOpen": round(sum(r["o"] for r in rows)),
    "bands": [{"n": sum(1 for r in rows if r["b"] == b), "o": round(band_open[b])}
              for b in (0, 1, 2)],
    "why": why,
    # Actionable = a course VSCS could run or already lists. The other two
    # reasons are outside anything VSCS could decide.
    "whyActionable": sum(w["pct"] for w in why if w["k"] in ("notoffered", "dormant")),
    "occ": rows,
}
if sum(w["o"] for w in why) != out["bands"][1]["o"]:
    raise SystemExit("why rows sum to %d, band is %d"
                     % (sum(w["o"] for w in why), out["bands"][1]["o"]))

p = os.path.join(DATA, "reach.json")
io.open(p, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print("wrote %s (%.1f KB)" % (p, os.path.getsize(p) / 1024))
print("  leads here %s · none does %s · cannot say %s  of %s credential-level openings"
      % (tuple("{:,}".format(b["o"]) for b in out["bands"])
         + ("{:,}".format(out["credOpen"]),)))
for w in why:
    print("    %-52s %5s openings  %2d%%" % (w["lab"], "{:,}".format(w["o"]), w["pct"]))
