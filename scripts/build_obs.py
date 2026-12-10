"""Observed demand and supply, both read off the same coded taxonomy.

DEMAND is Vermont job postings from the last three years. SUPPLY is the people
VSCS taught, placed by the work they are actually doing now -- not by what
their programme maps to. Both sides are coded by the same model, so the
occupational taxonomy is applied once instead of being reconciled between two
vendors, which is the whole reason for taking both from the same place.

WHAT THIS IS NOT
----------------
A fill rate. Demand here is a three-year flow of postings; supply is a stock of
people currently employed. The ratio between them orders occupation groups
against each other and nothing more -- it is not graduates per opening and
cannot be read as one.

TWO LIMITS THAT BELONG ON THE PAGE
----------------------------------
1. Only about 30% of Vermont postings carry an occupation code, and the coded
   share is not a scale model of the whole: tested against the coding the rest
   of the dashboard uses, barely a quarter of occupations sit within 25% of the
   same share of the total. Demand LEVELS here are roughly a third of the real
   ones and the shares carry that distortion. Supply does not have this problem
   -- every job record in the VSCS set carries a code.
2. The supply side counts people who keep a public work profile. That group
   leans white-collar and mobile, so people who stayed in Vermont in local,
   non-desk work are the ones most likely to be missing.

Reads the cached pulls rather than the warehouse: the postings view does not
prune, so re-running the query costs the same 132 GB every time.
"""
import io
import json
import os
import sys

import pandas as pd

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE = r"C:\Users\sam.toriola\AppData\Local\Temp\claude\67771a85927b4c7b\b5a173ea-8a3e-4a77-a615-dd7aeea4badd\scratchpad"
CUT = "2023-12-10"              # three years back
MIN_DEMAND = 200                # a share needs a base worth dividing by

LC = json.load(io.open(os.path.join(DATA, "lightcast.json"), encoding="utf-8"))
occ = {o["s"]: o for o in LC["allOcc"]}
fam = lambda s: occ[s]["f"] if s in occ else None

# ---- demand: three years of coded Vermont postings ------------------------
p = pd.read_parquet(os.path.join(CACHE, "postings_vt_clean.parquet"))
d = p[(p.posted >= CUT) & p.strada_soc_6.notna()].copy()
d["fam"] = d.strada_soc_6.map(fam)
d = d.dropna(subset=["fam"])
dem = d.groupby("fam").size()

# ---- supply: VSCS people, by the work they are doing now ------------------
j = pd.read_parquet(os.path.join(CACHE, "vscs_jobs_clean.parquet"))
j["st"] = j.state_raw.astype(str).str.strip().str.lower()
cur = j[j.is_current.fillna(False)].drop_duplicates("id").copy()
cur["fam"] = cur.strada_soc_6.map(fam)
vt = cur[(cur.st == "vermont") & cur.fam.notna()]
sup = vt.groupby("fam").size()

t = pd.DataFrame({"demand": dem, "supply": sup}).fillna(0)
t = t[t.demand >= MIN_DEMAND]
t["dsh"] = t.demand / t.demand.sum() * 100
t["ssh"] = t.supply / t.supply.sum() * 100
t = t.sort_values("demand", ascending=False)

# occupation detail inside each group, for the drill-down
det = {}
for f in t.index:
    dd = d[d.fam == f].groupby(["strada_soc_6"]).size().rename("demand")
    ss = vt[vt.fam == f].groupby(["strada_soc_6"]).size().rename("supply")
    m = pd.DataFrame({"demand": dd, "supply": ss}).fillna(0)
    m = m[m.demand >= 25].sort_values("demand", ascending=False).head(10)
    det[f] = [{"s": s, "n": occ[s]["n"] if s in occ else s,
               "d": int(r.demand), "u": int(r.supply)} for s, r in m.iterrows()]

out = {
    "window": "December 2023 – December 2026",
    "minDemand": MIN_DEMAND,
    "demandTotal": int(t.demand.sum()),
    "supplyTotal": int(t.supply.sum()),
    "supplyAll": int(cur.shape[0]),
    "supplyInVt": int((cur.st == "vermont").sum()),
    "groups": [{"f": f, "d": int(r.demand), "u": int(r.supply),
                "dsh": round(r.dsh, 1), "ssh": round(r.ssh, 1),
                "gap": round(r.ssh - r.dsh, 1)} for f, r in t.iterrows()],
    "detail": det,
}
path = os.path.join(DATA, "observed.json")
io.open(path, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print("wrote %s (%.1f KB)" % (path, os.path.getsize(path) / 1024))
print("  demand %s postings over %s across %d groups"
      % ("{:,}".format(out["demandTotal"]), out["window"], len(out["groups"])))
print("  supply %s people working in Vermont, of %s with a current job"
      % ("{:,}".format(out["supplyInVt"]), "{:,}".format(out["supplyAll"])))
print("  widest gaps:")
for g in sorted(out["groups"], key=lambda x: -abs(x["gap"]))[:5]:
    print("     %-42s supply %5.1f%% demand %5.1f%%  %+5.1f" % (g["f"][:42], g["ssh"], g["dsh"], g["gap"]))
