# -*- coding: utf-8 -*-
"""
VSCS production against what Vermont employers advertise for.  ->  data/match.json

Two comparisons, both from cached pulls. Nothing here queries the warehouse.

  A. AWARDS AND ADS -- credential level.
     The one comparison on this tab that needs no crosswalk at all: IPEDS award
     levels and a posting's stated minimum are the same vocabulary, so the two
     sides are set side by side without anything in between.

  B. FIELDS AND ADS -- occupation group.
     Needs a programme -> occupation bridge, and uses a better one than the tab's
     other panels. The national crosswalk says *literally zero* VSCS graduates
     head into Sales, Food Preparation, Construction or Building & Grounds --
     23% of Vermont's advertising between them -- because no programme code
     points there. VSCS's own graduates say otherwise: 16,666 people hold both a
     coded programme and a coded current job, which covers 98.5% of completions
     at 4-digit CIP. So completions are weighted by where VSCS graduates are
     observed to land, not by where their programme code points.

     Weights need a base: a programme family is only weighted when at least
     MIN_PEOPLE observed graduates stand behind it (90% of completions clear it).

WHY THE DEMAND SIDE IS NOT PROJECTED OPENINGS. Against demand uses projected
annual openings; this uses three years of advertisements. They answer different
questions -- what the labour market is expected to need, versus what employers
actually went looking for -- and the ads are the only one that records what the
employer asked of the applicant, which is the whole of comparison A.

CAVEATS carried onto the page, not buried here:
  - Half of Vermont ads state no education requirement at all, so A's ad column
    is a share of those that do.
  - About three in ten ads carry an occupation code, and the coded share is not
    a scale model of the whole: read B's ad side as a shape, not a level.
  - 'Management' is inflated on the graduate side. 'General and Operations
    Manager' is a catch-all in self-reported profile titles, and it is the
    single most common destination in four of the biggest programme families.
"""
import io, json, os, sys
import pandas as pd

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE = r"C:\Users\sam.toriola\AppData\Local\Temp\claude\67771a85927b4c7b\b5a173ea-8a3e-4a77-a615-dd7aeea4badd\scratchpad"
CUT = "2023-12-10"          # three years back, matching build_obs
MIN_PEOPLE = 30             # observed graduates needed before a weight is trusted
MIN_DEMAND = 200            # a share needs a base worth dividing by
NONE_STATED = "No Education Listed"

LC = json.load(io.open(os.path.join(DATA, "lightcast.json"), encoding="utf-8"))
occ = {o["s"]: o for o in LC["allOcc"]}
SOW = json.load(io.open(os.path.join(DATA, "sow.json"), encoding="utf-8"))["vscs"]

# IPEDS carries CIP as a float, so 51.3801 and 13.1210 both round-trip; the
# profiles carry 4-digit NN.NN. Four digits is the grain they share.
k4 = lambda c: ("%07.4f" % float(c))[:5]

p = pd.read_parquet(os.path.join(CACHE, "postings_vt_clean.parquet"))
p["posted"] = pd.to_datetime(p["posted"])
ads = p[p.posted >= CUT].copy()
stated = ads[ads.min_edulevels_name != NONE_STATED]

# ---- A. awards and ads ----------------------------------------------------
aw = {r["a"]: r["c"] for r in SOW["byAward"]}
nComp = sum(aw.values())
es = stated.min_edulevels_name.value_counts()
# Case matters here: "Post-master's certificate" is a graduate award, not one of
# the sub-baccalaureate certificates, and a naive substring test drops it from
# both rows -- five completions that then belong to no row and break the sum.
low = lambda k: k.lower()
isGrad = lambda k: "master" in low(k) or "doctor" in low(k)
cert = sum(v for k, v in aw.items() if "certificate" in low(k) and not isGrad(k))
grad = sum(v for k, v in aw.items() if isGrad(k))
gradAd = int(es.get("Master's degree", 0) + es.get("Ph.D. or professional degree", 0))

cred = [
    # label, VSCS completions, ads asking, flag
    ["Associate degree", aw.get("Associate degree", 0), int(es.get("Associate degree", 0)), None],
    ["Bachelor's degree", aw.get("Bachelor's degree", 0), int(es.get("Bachelor's degree", 0)), None],
    ["Certificates", cert, None, "no-ad-category"],
    ["Master's degree or higher", grad, gradAd, None],
    ["High school or equivalent", 0, int(es.get("High school or GED", 0)), "no-vscs-award"],
]
credRows = [
    {"k": k, "v": int(v), "vsh": v / nComp * 100,
     "a": a, "ash": None if a is None else a / len(stated) * 100, "flag": f}
    for k, v, a, f in cred
]
# Every completion lands in exactly one row, and every ad that states a
# requirement lands in exactly one row. A silent remainder would read as a
# smaller VSCS output, or a smaller demand, than there is.
assert sum(r["v"] for r in credRows) == nComp, "credential rows lose completions"
assert sum(r["a"] or 0 for r in credRows) == len(stated), "credential rows lose ads"

# ---- B. fields and ads ----------------------------------------------------
fam = lambda s: occ[s]["f"] if s in occ else None
d = ads[ads.strada_soc_6.notna()].copy()
d["fam"] = d.strada_soc_6.map(fam)
d = d.dropna(subset=["fam"])

e = pd.read_parquet(os.path.join(CACHE, "educations_vscs_clean.parquet"))
j = pd.read_parquet(os.path.join(CACHE, "vscs_jobs_clean.parquet"))
cur = j[j.is_current.fillna(False)].drop_duplicates("id")[["id", "strada_soc_6"]]
br = e[e.strada_cip_4.notna()][["id", "strada_cip_4"]].merge(cur, on="id")
br = br[br.strada_soc_6.notna()].copy()
br["fam"] = br.strada_soc_6.map(fam)
br = br.dropna(subset=["fam"])
br["k"] = br.strada_cip_4.astype(str).str.strip()
pn = {k: g for k, g in br.groupby("k")}

ip = {}
for r in SOW["byCip"]:
    k = k4(r["cip"])
    ip[k] = ip.get(k, 0) + r["c"]
covered = sum(c for k, c in ip.items() if k in pn)
weighted, bySoc = {}, {}
for k, c in ip.items():
    g = pn.get(k)
    if g is None or len(g) < MIN_PEOPLE:
        continue
    for f, s in g.fam.value_counts(normalize=True).items():
        weighted[f] = weighted.get(f, 0) + c * s
    for s6, sh in g.strada_soc_6.value_counts(normalize=True).items():
        bySoc[s6] = bySoc.get(s6, 0) + c * sh
supTotal = sum(weighted.values())

dem = d.groupby("fam").size()
mod = {r["f"]: r["linked"] for r in SOW["byFamily"]}
t = pd.DataFrame({"d": dem, "u": pd.Series(weighted), "mod": pd.Series(mod)}).fillna(0)
t = t[t.d >= MIN_DEMAND]
t["dsh"] = t.d / t.d.sum() * 100
t["ush"] = t.u / t.u.sum() * 100
t["modsh"] = t["mod"] / t["mod"].sum() * 100
t = t.sort_values("d", ascending=False)

det = {}
for f in t.index:
    dd = d[d.fam == f].groupby("strada_soc_6").size().rename("d")
    ss = pd.Series({s: v for s, v in bySoc.items() if fam(s) == f}, dtype=float).rename("u")
    m = pd.DataFrame({"d": dd, "u": ss}).fillna(0)
    m = m[m.d >= 25].sort_values("d", ascending=False).head(10)
    det[f] = [{"s": s, "n": occ[s]["n"] if s in occ else s,
               "d": int(r.d), "u": round(float(r.u), 1)} for s, r in m.iterrows()]

# Which group, if any, leans on the known catch-all title. "General and
# Operations Managers" is what a self-reported profile says when the job has no
# better name, so a group it tops is quoting an upper bound. Derived, not
# asserted: the flag only lands where that occupation really is the group's
# largest single destination, and it carries its own figure so the page can
# quote a number rather than hand-wave. Read off bySoc rather than det, which
# keeps only the ten occupations with the most ads and could hide it.
CATCH_ALL = "11-1021"
catch = None
for fname in t.index:
    inside = {s: v for s, v in bySoc.items() if fam(s) == fname}
    if not inside:
        continue
    top = max(inside, key=inside.get)
    if top == CATCH_ALL:
        catch = {"f": fname, "n": occ[top]["n"], "u": round(inside[top], 1),
                 "sh": round(inside[top] / float(t.loc[fname, "u"]) * 100, 1)}

out = {
    "window": "December 2023 \u2013 December 2026",
    "catchAll": catch,
    "adsAll": int(len(ads)),
    "adsStated": int(len(stated)),
    "adsCoded": int(len(d)),
    "nComp": int(nComp),
    "cred": credRows,
    "minDemand": MIN_DEMAND,
    "minPeople": MIN_PEOPLE,
    "bridgeRows": int(len(br)),
    "bridgePeople": int(br.id.nunique()),
    "coveredPct": round(covered / nComp * 100, 1),
    "weightedPct": round(supTotal / nComp * 100, 1),
    "supTotal": round(supTotal, 1),
    "groups": [{"f": f, "d": int(r.d), "dsh": round(r.dsh, 1),
                "u": round(r.u, 1), "ush": round(r.ush, 1),
                "modsh": round(r.modsh, 1), "gap": round(r.ush - r.dsh, 1)}
               for f, r in t.iterrows()],
    "detail": det,
}
io.open(os.path.join(DATA, "match.json"), "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=1))

print("match.json written")
print("  A  %s completions | %s ads, %s state a requirement (%.1f%%)"
      % ("{:,}".format(nComp), "{:,}".format(len(ads)), "{:,}".format(len(stated)),
         len(stated) / len(ads) * 100))
for r in credRows:
    print("     %-26s VSCS %5.1f%%   ads %s"
          % (r["k"], r["vsh"], "n/a" if r["ash"] is None else "%5.1f%%" % r["ash"]))
print("  B  %s coded ads | bridge %s people | %.1f%% of completions covered, %.1f%% weighted"
      % ("{:,}".format(len(d)), "{:,}".format(br.id.nunique()),
         out["coveredPct"], out["weightedPct"]))
for g in out["groups"][:5]:
    print("     %-38s ads %5.1f%%  grads %5.1f%%  (crosswalk %5.1f%%)"
          % (g["f"][:38], g["dsh"], g["ush"], g["modsh"]))
