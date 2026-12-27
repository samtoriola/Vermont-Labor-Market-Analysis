"""Writes ../data/areas.json and ../data/areas-map.json -- the Regions tab's thirteen labor market areas.

THE AREAS
---------
The Vermont Department of Labor's 2015 labor market areas, built from towns (lmadef2015.pdf), with the eight
smallest folded into a bordering area so every one is large enough to show occupations: the unassigned islands
into Burlington-South Burlington, Northfield-Waitsfield into Barre-Montpelier, Randolph, Woodstock and Newbury
into White River Junction, Littleton into St. Johnsbury, Colebrook into Derby, North Adams into Bennington.
Town lists, the merge and the map geometry live with the mock-up that settled them (MOCK below):
lma_geo.py (town lists, merge, SVG paths from the Census 2023 town shapefile) and tract_map.py (which area each
census tract falls in).

NO FIGURE IS SHARED OUT
-----------------------
Core LMI holds occupation jobs for every Vermont census tract, and the tracts add up exactly to the county
slice the rest of the dashboard uses. An area's jobs are the sum of its tracts -- classes 1+2, as everywhere
else. 17 rural tracts straddle an area edge; each is counted whole in the area holding most of its land.
Jobs Core LMI does not place in a county (areaid 50999) are kept in the state total and in no area.
Pay is Core LMI average earnings (Core LMI gives every tract its county's figure for an occupation), weighted
by the area's own jobs: it reflects an area's mix of work, not pay differences inside a county. The tract
slice carries no percentiles, so this is an average, not the midpoint the county panels used.
Postings: Strada's autocoded postings view, 2025, by city matched to town. Fully remote postings (which
Lightcast mostly places in Montpelier) and postings with no city are kept in the state total and in no area.
Completions: IPEDS 2024, first major, at each institution's IPEDS address -- VSU and CCV are one record each.

CREDENTIAL TIERS
----------------
The dashboard's own: jobs and postings by the occupation's BLS typical entry education (Core LMI dim_occid,
the EDU_TIER map in build.py); completions by IPEDS award level (below an associate and associate degrees are
Sub-baccalaureate; master's, doctoral and post-baccalaureate certificates are Graduate / professional).

INPUTS (pulled once; see the mock-up folder's scripts for the BigQuery that made them)
    VT_CoreLMI_Occupation_by_Tract_2021_2025.csv     lightcast.corelmi_us_v3_dat_occ, Vermont tracts
    VT_Autocoded_Postings_by_City_Education_2025.csv sandbox.autocoded_coded_postings, Vermont, 2025
    CoreLMI_Occupation_Typical_Education.csv         lightcast.corelmi_us_v3_dim_occid
    CIP-SOC Taxonomy/completions_vt_5yr.pkl          IPEDS completions, first major
    CIP-SOC Taxonomy/mockup/{lma_geo.py, lma_geo.json, tract_area.csv, vt_town_pop2020.csv}

    python build_areas.py
"""
import io
import json
import os
import sys

import pandas as pd

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data")
ROOT = os.environ.get("VT_ROOT", r"G:\My Drive\Vermont Labor Market Analysis")
MOCK = os.path.join(ROOT, "CIP-SOC Taxonomy", "mockup")
YEAR, BASE = 2025, 2021
CLASSES = [1, 2]  # QCEW and non-QCEW employees, as build.py and the county slice

ns = {}
src = io.open(os.path.join(MOCK, "lma_geo.py"), encoding="utf-8").read()
exec(src[src.index("A = {"):src.index("T2L = {")], ns)
MERGE = ns["MERGE"]
M = lambda l: MERGE.get(l, l)
T2L = {t.strip(): k for k, v in ns["A"].items() for t in v.split(";")}

NAME = {"BU": "Burlington–South Burlington", "BA": "Barre–Montpelier", "LE": "White River Junction", "BR": "Brattleboro",
        "RU": "Rutland", "MW": "Morristown–Waterbury", "MI": "Middlebury", "SJ": "St. Johnsbury", "BE": "Bennington",
        "MA": "Manchester", "DE": "Derby", "SP": "Springfield", "HG": "Highgate",
        "IS": "the unassigned islands", "NF": "Northfield–Waitsfield", "RA": "Randolph", "WO": "Woodstock", "NB": "Newbury",
        "LI": "Littleton", "CB": "Colebrook", "NA": "North Adams"}
SHORT = {"BU": "Burlington", "LE": "White River Jct.", "MW": "Morristown"}
CROSS = {"LE": "New Hampshire", "BR": "New Hampshire", "SJ": "New Hampshire", "DE": "New Hampshire", "BE": "Massachusetts"}
# Campuses and centres inside an area that IPEDS counts under one record placed elsewhere.
CAMP = {"BU": "VSU Williston, CCV Winooski and CCV St. Albans", "RU": "VSU Castleton and CCV Rutland",
        "SJ": "VSU Lyndon and CCV St. Johnsbury", "MW": "VSU Johnson", "BR": "CCV Brattleboro", "BE": "CCV Bennington",
        "LE": "CCV Upper Valley", "DE": "CCV Newport", "MI": "CCV Middlebury"}

TIERS = ["No formal credential", "High school", "Sub-baccalaureate", "Bachelor's", "Graduate / professional"]
EDU_TIER = {"No formal educational credential": "No formal credential", "High school diploma or equivalent": "High school",
            "Some college, no degree": "Sub-baccalaureate", "Postsecondary nondegree award": "Sub-baccalaureate",
            "Associate's degree": "Sub-baccalaureate", "Bachelor's degree": "Bachelor's",
            "Master's degree": "Graduate / professional", "Doctoral or professional degree": "Graduate / professional"}
AW_TIER = {1: "Sub-baccalaureate", 2: "Sub-baccalaureate", 3: "Sub-baccalaureate", 4: "Sub-baccalaureate",
           20: "Sub-baccalaureate", 21: "Sub-baccalaureate", 5: "Bachelor's", 6: "Graduate / professional",
           7: "Graduate / professional", 8: "Graduate / professional", 17: "Graduate / professional",
           18: "Graduate / professional", 19: "Graduate / professional"}

# Six occupation groups on the jobs side (SOC major group) and the program fields that train for them (CIP family).
GROUPS = ["Health care", "Education", "Management & business", "Computing & engineering", "Trades & production",
          "Hospitality & personal care"]
SOC_G = {"29": 0, "31": 0, "25": 1, "11": 2, "13": 2, "15": 3, "17": 3, "47": 4, "49": 4, "51": 4, "35": 5, "37": 5, "39": 5}
CIP_G = {"51": 0, "13": 1, "52": 2, "11": 3, "14": 3, "15": 3, "46": 4, "47": 4, "48": 4, "49": 4, "12": 5}

INST = {456001: ("Advanced Welding Institute", "BU", "South Burlington"), 230816: ("Bennington College", "BE", "Bennington"),
        230852: ("Champlain College", "BU", "Burlington"), 247649: ("Landmark College", "BR", "Putney"),
        230959: ("Middlebury College", "MI", "Middlebury"), 230995: ("Norwich University", "BA", "Northfield"),
        231004: ("O'Briens Aveda Institute", "BU", "Williston"), 231059: ("Saint Michael's College", "BU", "Colchester"),
        231068: ("SIT Graduate Institute", "BR", "Brattleboro"), 231095: ("Sterling College", "MW", "Craftsbury"),
        231174: ("University of Vermont", "BU", "Burlington"), 455992: ("Vermont College of Fine Arts", "BA", "Montpelier"),
        231147: ("Vermont Law and Graduate School", "LE", "Royalton"), 231165: ("Vermont State University", "LE", "Randolph"),
        230861: ("Community College of Vermont", "BA", "Montpelier")}

# Lightcast cities are towns, villages or post-office names; a village goes to the town it sits in.
VILLAGE = {"Saint Albans": "St. Albans", "Saint Albans Town": "St. Albans", "Saint Johnsbury": "St. Johnsbury",
    "E Saint JOHNSBRY": "St. Johnsbury", "Saint JHNSBRY CT": "St. Johnsbury", "Saint George": "St. George",
    "Town of Rockingham": "Rockingham", "Bellows Falls": "Rockingham", "Cambridgeport": "Rockingham",
    "Waterbury Village Historic District": "Waterbury", "Waterbury Center": "Waterbury", "Enosburg": "Enosburgh",
    "North Bennington": "Bennington", "East Johnson": "Johnson", "Bolton Valley": "Bolton", "Barre Town": "Barre",
    "East Barre": "Barre", "Graniteville": "Barre", "Clarendn Spgs": "Clarendon", "North Clarendon": "Clarendon",
    "Morrisville": "Morristown", "Hartland Cors": "Hartland", "East Middlebury": "Middlebury", "West Glover": "Glover",
    "West Brattleboro": "Brattleboro", "Bread Loaf": "Ripton", "West Hartford": "Hartford", "White River Junction": "Hartford",
    "East Thetford": "Thetford", "Thetford Center": "Thetford", "Post Mills": "Thetford", "North Chittenden": "Chittenden",
    "North Pomfret": "Pomfret", "Bomoseen": "Castleton", "Randolph Center": "Randolph", "East Randolph": "Randolph",
    "Forest Dale": "Brandon", "Gaysville": "Stockbridge", "East Wallingford": "Wallingford", "Wells River": "Newbury",
    "Riverton": "Berlin", "Bridgewtr Cor": "Bridgewater", "Manchester Center": "Manchester", "Manchestr Ctr": "Manchester",
    "Northfld Fls": "Northfield", "Newport Center": "Newport", "South Ryegate": "Ryegate", "East Ryegate": "Ryegate",
    "Smuglrs Ntch": "Cambridge", "East Corinth": "Corinth", "West Arlingtn": "Arlington", "Westmnstr Sta": "Westminster",
    "West Topsham": "Topsham", "Belmont": "Mount Holly", "East Calais": "Calais", "Jacksonville": "Whitingham",
    "Highgate Sprg": "Highgate", "Highgate Center": "Highgate", "Middletwn Spg": "Middletown Springs",
    "South Newfane": "Newfane", "West Rupert": "Rupert", "East Dover": "Dover", "West Dover": "Dover",
    "Greensbro Bnd": "Greensboro", "East Fairfield": "Fairfield", "West Pawlet": "Pawlet", "Taftsville": "Woodstock",
    "South Woodstock": "Woodstock", "West Burke": "Burke", "South Royalton": "Royalton", "Jericho Center": "Jericho",
    "Craftsbry Cmn": "Craftsbury", "East Dorset": "Dorset", "South Londonderry": "Londonderry", "North Derby": "Derby",
    "Lyndonville": "Lyndon", "Orleans": "Barton"}

# ---- inputs
pop = pd.read_csv(os.path.join(MOCK, "vt_town_pop2020.csv"))
pop["town"] = pop.name.str.replace(r" (town|city|gore|grant)$", "", regex=True)
pop["orig"] = pop.town.map(T2L)
assert pop.orig.notna().all(), pop[pop.orig.isna()]
pop["area"] = pop.orig.map(M)

ed = pd.read_csv(os.path.join(ROOT, "CoreLMI_Occupation_Typical_Education.csv"), dtype={"occid": str})
TIER_OF = dict(zip(ed.occid, ed.typicaleducation.map(EDU_TIER)))

ta = pd.read_csv(os.path.join(MOCK, "tract_area.csv"), dtype={"tract": str})
t = pd.read_csv(os.path.join(ROOT, "VT_CoreLMI_Occupation_by_Tract_2021_2025.csv"), dtype={"areaid": str, "occid": str})
t = t[t.classid.isin(CLASSES) & (t.areaid.str.len() == 11)]
tot = t[t.occ_level == 1]
unplaced = tot[(tot.areaid.str[:5] == "50999") & (tot.year == YEAR)].emp.sum()
state_emp, state_emp21 = tot[tot.year == YEAR].emp.sum(), tot[tot.year == BASE].emp.sum()
t = t.merge(ta[["tract", "area", "share"]], left_on="areaid", right_on="tract")
tot = t[t.occ_level == 1]
d5 = t[t.occ_level == 5].copy()
d5["tier"] = d5.occid.map(TIER_OF)
d5["g"] = d5.occid.str[:2].map(SOC_G)
d5["pay"] = d5.emp * d5.earn_avg
split = tot[(tot.year == YEAR) & (tot.share < .98)].groupby("area").agg(n=("tract", "nunique"), j=("emp", "sum"))

po = pd.read_csv(os.path.join(ROOT, "VT_Autocoded_Postings_by_City_Education_2025.csv"), dtype={"strada_soc_6": str})
post_total = int(po.postings.sum())
post_remote = int(po[po.remote == True].postings.sum())
po = po[po.remote != True].copy()
po["town"] = po.city_name.str.replace(r", VT$", "", regex=True).replace(VILLAGE)
po["area"] = po.town.map(T2L).map(M)
assert set(po[po.area.isna()].town) <= {"[Unknown City]"}, set(po[po.area.isna()].town)
post_nocity = int(po[po.area.isna()].postings.sum())
po = po.dropna(subset=["area"])
po["tier"] = po.strada_soc_6.map(TIER_OF)
po["g"] = po.strada_soc_2.str[:2].map(SOC_G)
post_untiered = int(po[po.tier.isna()].postings.sum())

cp = pd.read_pickle(os.path.join(ROOT, "CIP-SOC Taxonomy", "completions_vt_5yr.pkl"))
cp = cp[cp.year == 2024].copy()
assert set(cp.unitid) <= set(INST), set(cp.unitid) - set(INST)
assert set(cp.awlevel) <= set(AW_TIER), set(cp.awlevel) - set(AW_TIER)
cp["tier"] = cp.awlevel.map(AW_TIER)
cp["g"] = cp.cip6.str[:2].map(CIP_G)
cp["completions"] = cp.completions.astype(int)


def groups(df, col):
    out = [0] * len(GROUPS)
    for g, v in df.dropna(subset=["g"]).groupby("g")[col].sum().items():
        out[int(g)] = int(round(v))
    return out


def figures(a, tier):
    d = d5[d5.area == a] if tier == "all" else d5[(d5.area == a) & (d5.tier == tier)]
    d25, d21 = d[d.year == YEAR], d[d.year == BASE]
    p = po[po.area == a] if tier == "all" else po[(po.area == a) & (po.tier == tier)]
    c = cp if tier == "all" else cp[cp.tier == tier]
    if tier == "all":
        emp, emp21 = tot[(tot.area == a) & (tot.year == YEAR)].emp.sum(), tot[(tot.area == a) & (tot.year == BASE)].emp.sum()
    else:
        emp, emp21 = d25.emp.sum(), d21.emp.sum()
    sites = []
    for uid, (n, home, _) in INST.items():
        x = c[c.unitid == uid]
        if home == a and x.completions.sum() > 0:
            sites.append({"n": n, "c": int(x.completions.sum()), "g": groups(x, "completions")})
    sites.sort(key=lambda s: -s["c"])
    top = d25.groupby("occupation").emp.sum().sort_values(ascending=False).head(5)
    return {"emp": int(round(emp)), "emp21": int(round(emp21)),
            "pay": int(round(d25.pay.sum() / d25.emp.sum() * 2080)) if d25.emp.sum() else None,
            "post": int(p.postings.sum()), "top": [{"n": k, "j": int(round(v))} for k, v in top.items()],
            "jobsG": groups(d25, "emp"), "postG": groups(p, "postings"), "sites": sites}


areas = []
for a in sorted(pop.area.unique()):
    pp = pop[pop.area == a]
    parts = sorted(pp.orig.unique().tolist(), key=lambda x: x != a)
    areas.append({"k": a, "n": NAME[a], "short": SHORT.get(a, NAME[a]), "parts": [NAME[x] for x in parts[1:]],
                  "towns": int(len(pp)), "pop": int(pp.pop2020.sum()), "cross": CROSS.get(a), "camp": CAMP.get(a),
                  "split": {"n": int(split.n.get(a, 0)), "j": int(round(split.j.get(a, 0)))},
                  "t": {tier: figures(a, tier) for tier in ["all"] + TIERS}})
areas.sort(key=lambda r: -r["t"]["all"]["emp"])

data = {"year": YEAR, "base": BASE, "tiers": TIERS, "groups": GROUPS,
        "state": {"emp": int(round(state_emp)), "emp21": int(round(state_emp21)), "unplaced": int(round(unplaced)),
                  "posts": post_total, "postRemote": post_remote, "postNoCity": post_nocity, "postUntiered": post_untiered,
                  "comp": int(cp.completions.sum()), "splitN": int(split.n.sum()), "splitJ": int(round(split.j.sum()))},
        "areas": areas}
json.dump(data, io.open(os.path.join(OUT, "areas.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

# ---- map: only what the Regions map draws
G = json.load(io.open(os.path.join(MOCK, "lma_geo.json"), encoding="utf-8"))
host = {k: M(k) for k in G["lma"]}
need = {town for _, _, town in INST.values()}
geo = {"w": G["w"], "h": G["h"], "pieces": [{"k": k, "a": host[k], "n": NAME[k], "d": d} for k, d in G["lma"].items()],
       "old": G["lmaB"], "borders": G["mB"], "outer": G["outer"], "edge": G["medge"], "label": G["mcent"],
       "towns": {k: v for k, v in G["town"].items() if k in need},
       "inst": {n: town for n, _, town in INST.values()}}
missing = need - set(geo["towns"])
assert not missing, missing
json.dump(geo, io.open(os.path.join(OUT, "areas-map.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

print("areas", len(areas), "jobs placed", sum(r["t"]["all"]["emp"] for r in areas), "unplaced", round(unplaced),
      "state", round(state_emp))
for tier in ["all"] + TIERS:
    print(f"{tier:24s} jobs {sum(r['t'][tier]['emp'] for r in areas):>8,} posts {sum(r['t'][tier]['post'] for r in areas):>7,} "
          f"comp {sum(s['c'] for r in areas for s in r['t'][tier]['sites']):>6,}")
