"""Mock 2: the same demand-first question, with supply observed rather than
modelled.

Mock 1 places VSCS production by what a programme's code is LINKED to: a year
of completions spread across the occupations the national guide names for it.
That is a statement about the catalogue. Across the programmes that can be
checked, under half of VSCS graduates are actually in one of their programme's
named destinations, so the link is a design intent and not a prediction.

This places supply by what people are DOING: VSCS students' own work histories,
coded to the same occupation vocabulary, counted at the job they hold now in
Vermont. Nothing is modelled, and a job appears here only because somebody is
in it.

The two are not addable and the sections say so:

  Mock 1  graduates a year, one cohort, every occupation their programme names
  Mock 2  people employed today, many cohorts, the one occupation they are in

So Mock 2's figure is a count of people, not a yearly flow, and there is no
"per 100" on it -- dividing a stock of workers by a year of openings gives a
number that reads like a fill rate and is not one.

The programmes column is where the comparison bites. Mock 1 lists the
programmes LINKED to an occupation; Mock 2 lists the programmes the people
working there actually STUDIED.

Reads the cached pulls -- no query, nothing to dry-run. Refresh by re-pulling
sandbox.autocoded_coded_profiles_jobs and _educations for the two VSCS UNITIDs
and writing them back to the paths below.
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
SRC = r"G:\My Drive\Vermont Labor Market Analysis\autocoded"
JOBS = os.path.join(SRC, "profiles_jobs_vscs.parquet")
EDU = os.path.join(SRC, "profiles_educations_vscs.parquet")

CRED = {"Sub-baccalaureate", "Bachelor's", "Graduate / professional"}
# Programmes named by at most this many of an occupation's people are folded
# into a tail, so the column adds up to the figure above it.
TOPN = 5

L = lambda n: json.load(io.open(os.path.join(DATA, n), encoding="utf-8"))
LC = L("lightcast.json")
occ = {o["s"]: o for o in LC["allOcc"]}

jobs = pd.read_parquet(JOBS)
# One row per person: the job they hold now, in Vermont. "Now" and "here" are
# both needed -- a person with two current rows would otherwise be counted
# twice, and a graduate working in Boston is not Vermont supply.
cur = jobs[(jobs.is_current == True) & (jobs.state_raw == "vermont")]
cur = cur[cur.strada_soc_6.notna()].sort_values("start_date", ascending=False)
cur = cur.drop_duplicates("id")
print("current Vermont jobs, one per person: %s" % "{:,}".format(len(cur)))

edu = pd.read_parquet(EDU)
# A person's VSCS programme. Where someone studied more than one, take the
# most recent -- it is the credential they left with.
ed = edu[edu.strada_cip_4_title.notna()].sort_values("grad_year", ascending=False)
ed = ed.drop_duplicates("id")[["id", "strada_cip_4_title"]]
cur = cur.merge(ed, on="id", how="left")
withprog = int(cur.strada_cip_4_title.notna().sum())
print("of those, %s name a programme (%d%%)"
      % ("{:,}".format(withprog), round(withprog / len(cur) * 100)))

people = cur.groupby("strada_soc_6").size().to_dict()
total = len(cur)
inVt = {s: n for s, n in people.items() if s in occ}
print("people in an occupation the Vermont file carries: %s of %s"
      % ("{:,}".format(sum(inVt.values())), "{:,}".format(total)))

progs = {}
for s, g in cur[cur.strada_cip_4_title.notna()].groupby("strada_soc_6"):
    progs[s] = g.strada_cip_4_title.value_counts().to_dict()

rows = []
for s, o in occ.items():
    cred = o["t"] in CRED
    n = inVt.get(s, 0)
    r = {"s": s, "n": o["n"], "f": o["f"], "t": o["t"], "o": o["o"],
         "m": (int(o["m"]) if o.get("m") else None),
         "j": round(o["j"]), "cg": o.get("chgPct"),
         "c": 1 if cred else 0,
         "u": n,
         "sh": round(n / total * 100, 2) if total else 0}
    if n:
        pl = sorted(progs.get(s, {}).items(), key=lambda kv: -kv[1])
        r["by"] = [{"n": k, "v": int(v)} for k, v in pl[:TOPN]]
        named = sum(v for _, v in pl)
        if len(pl) > TOPN:
            r["byRest"] = {"n": len(pl) - TOPN, "v": int(sum(v for _, v in pl[TOPN:]))}
        # People whose study history names no programme. Stated rather than
        # left as a silent shortfall under the count above.
        if n - named:
            r["noProg"] = int(n - named)
    rows.append(r)
rows.sort(key=lambda r: -r["o"])

cr = [r for r in rows if r["c"]]
for r in rows:
    if not r["u"]:
        continue
    listed = (sum(x["v"] for x in r.get("by", []))
              + (r.get("byRest", {}).get("v") or 0) + r.get("noProg", 0))
    if listed != r["u"]:
        raise SystemExit("%s: programme rows account for %d of %d people"
                         % (r["n"], listed, r["u"]))

out = {
    "supplyInVt": total,
    "supplyPlaced": sum(inVt.values()),
    "withProgPct": round(withprog / len(cur) * 100),
    "allOpen": round(sum(r["o"] for r in rows)),
    "credOpen": round(sum(r["o"] for r in cr)),
    "nonCredOpen": round(sum(r["o"] for r in rows if not r["c"])),
    "nOcc": len(rows),
    "nCred": len(cr),
    "topN": TOPN,
    "fedCred": sum(1 for r in cr if r["u"]),
    "fedCredOpen": round(sum(r["o"] for r in cr if r["u"])),
    "occ": rows,
}
p = os.path.join(DATA, "mock2.json")
io.open(p, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print("wrote %s (%.1f KB)" % (p, os.path.getsize(p) / 1024))
print("credential-level occupations with a VSCS person in them: %d of %d, %s of %s openings"
      % (out["fedCred"], len(cr), "{:,}".format(out["fedCredOpen"]),
         "{:,}".format(out["credOpen"])))
print("\nthe 10 largest credential-level needs:")
for r in cr[:10]:
    print("   %-50s %5.0f openings  %4d people" % (r["n"][:50], r["o"], r["u"]))
