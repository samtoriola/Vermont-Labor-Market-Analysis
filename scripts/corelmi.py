"""Vermont occupation table from the cached Lightcast Core LMI pull (pull_corelmi.py).

load_vt_occ() returns one row per detailed SOC with the same column names the
Lightcast Analyst "Occupation Table" export used, so build.py and build_pct.py
change only where they read from. Definitions, each reconciled against that
export (Sept 2026) before the switch:

  Jobs            emp, classes 1+2 (QCEW + non-QCEW employees). 2021 total matched
                  the export to the job; 2025 within 28 jobs (release update).
  2021-2025       growth + replacements summed over years 2021..2024. Core LMI
  Openings        stamps a year's openings on the year they start from, so four
                  rows cover the 2021->2025 span. Matched the export to 0.02%.
                  build.py divides by OPEN_YEARS = 4, unchanged.
  Hires /         hires_seps, classes 1+2. Within 1.4% of the export.
  Separations
  Turnover        2025 separations / 2025 jobs (the export's own definition). Churn:
                  separations count every move between employers, 61% of jobs a year.
  Replacements    dat_occ.replacements, averaged over years 2021..2024 (the same
                  four rows as openings, so openings = replacements + growth
                  exactly). People leaving the occupation -- retiring, leaving the
                  labour force or changing occupation -- whose jobs must be refilled;
                  about 10% of jobs a year. "Replacement Rate" = that / 2025 jobs.
  Earnings        earn_p10..p90 (hourly) x 2,080, a job-weighted blend of the
                  class 1 and class 2 rows -- the same two classes as the jobs.
                  Matches the export exactly for 83% of occupations; the rest are
                  release revisions, 95% within 5%.
  Entry education dim_occid.typicaleducation (BLS). 19 occupations differ from the
                  export: the newer release carries BLS's updated assignments.
  Concentration   2025 location quotient: Vermont share of jobs / U.S. share,
                  classes 1+2.
"""
import json, pathlib

import numpy as np
import pandas as pd

ROOT = pathlib.Path(r"G:\My Drive\Vermont Labor Market Analysis\corelmi")
VT, US = "50", "0"
HOURS = 2080.0
PCT = {"earn_p10": "Pct. 10 Annual Earnings", "earn_p25": "Pct. 25 Annual Earnings",
       "earn_p50": "Median Annual Earnings", "earn_p75": "Pct. 75 Annual Earnings",
       "earn_p90": "Pct. 90 Annual Earnings"}


def release_dir(release=None):
    release = release or (ROOT / "LATEST").read_text(encoding="utf-8").strip()
    d = ROOT / release
    if not d.exists():
        raise SystemExit(f"No Core LMI cache at {d}. Run pull_corelmi.py first.")
    return d


def meta(release=None):
    return json.loads((release_dir(release) / "meta.json").read_text(encoding="utf-8"))


def load_vt_occ(release=None, area=VT):
    d = release_dir(release)
    dim = pd.read_parquet(d / "dim_occ.parquet")
    d5 = dim[dim.level == 5].set_index("occid")
    occ = pd.read_parquet(d / "occ.parquet")
    occ = occ[occ.occid.isin(d5.index)]
    earn = pd.read_parquet(d / "earn.parquet")
    hs = pd.read_parquet(d / "hires_seps.parquet")

    a = occ[occ.areaid == area].groupby(["occid", "year"])[["emp", "growth", "replacements"]].sum()
    emp = a.emp.unstack("year")
    opn = (a.growth + a.replacements).unstack("year")

    out = pd.DataFrame(index=emp.index)
    out["Description"] = d5.name.reindex(out.index)
    for y in range(2021, 2031):
        out[f"{y} Jobs"] = emp[y]
    out["2021 - 2025 Change"] = emp[2025] - emp[2021]
    out["2021 - 2025 Openings"] = opn.loc[:, 2021:2024].sum(axis=1)
    # Ten-year projection window, as Vermont DOL's Most Promising Jobs uses it:
    # openings in years 2024..2033 carry employment from 2024 to 2034.
    out["2034 Jobs"] = emp[2034]
    out["2024 - 2034 Openings"] = opn.loc[:, 2024:2033].sum(axis=1)
    out["Annual Replacements"] = a.replacements.unstack("year").loc[:, 2021:2024].sum(axis=1) / 4
    out["Annual Growth"] = a.growth.unstack("year").loc[:, 2021:2024].sum(axis=1) / 4

    h = hs[(hs.areaid == area) & hs.occid.isin(d5.index)].groupby(["occid", "year"])[["hires", "seps"]].sum()
    for y in (2021, 2025):
        out[f"{y} Hires"] = h.hires.unstack("year")[y].reindex(out.index)
        out[f"{y} Separations"] = h.seps.unstack("year")[y].reindex(out.index)
    out["2025 Turnover Rate"] = np.where(out["2025 Jobs"] > 0,
                                         out["2025 Separations"] / out["2025 Jobs"], np.nan)

    e = earn[(earn.areaid == area) & (earn.year == 2025) & earn.classid.isin(["1", "2"])]
    e = e[e.emp > 0]
    for src, col in PCT.items():
        m = e[e[src] > 0]
        w = (m[src] * m.emp).groupby(m.occid).sum() / m.emp.groupby(m.occid).sum()
        # 0 where Core LMI publishes no pay, the export's convention: the build
        # scripts treat <= 0 as "no pay ladder" and leave those rows unpriced.
        out[col] = (w * HOURS).reindex(out.index).fillna(0.0)
    out["Median Hourly Earnings"] = out["Median Annual Earnings"] / HOURS

    out["Typical Entry Level Education"] = d5.typicaleducation.reindex(out.index)
    out["Work Experience Required"] = d5.typicalexperience.reindex(out.index)
    out["Typical On-The-Job Training"] = d5.typicaltraining.reindex(out.index)

    us = occ[(occ.areaid == US) & (occ.year == 2025)].groupby("occid").emp.sum()
    vt_share = out["2025 Jobs"] / out["2025 Jobs"].sum()
    us_share = us / us.sum()
    out["2025 Employment Concentration"] = (vt_share / us_share.reindex(out.index)).where(us_share.reindex(out.index) > 0)

    # An occupation with no Vermont row in a year has no jobs that year: 0, as the
    # export printed it. Left as NaN it would reach the app's JSON as an invalid NaN.
    counts = [c for c in out.columns if c.endswith((" Jobs", " Hires", " Separations"))] + [
        "Annual Replacements", "Annual Growth"]
    opens = ["2021 - 2025 Openings", "2024 - 2034 Openings"]
    out[counts + opens] = out[counts + opens].fillna(0.0)
    out["2021 - 2025 Change"] = out["2025 Jobs"] - out["2021 Jobs"]
    out["Replacement Rate"] = np.where(out["2025 Jobs"] > 0,
                                       out["Annual Replacements"] / out["2025 Jobs"], np.nan)

    out = out.reset_index().rename(columns={"occid": "SOC"})
    return out.sort_values("SOC").reset_index(drop=True)


if __name__ == "__main__":
    o = load_vt_occ()
    m = meta()
    print("release", m["datarunVersion"], "| current jobs year", m["curJobsYear"], "| occupations", len(o))
    print("jobs 2021 %.0f  2025 %.0f  2030 %.0f" % (o["2021 Jobs"].sum(), o["2025 Jobs"].sum(), o["2030 Jobs"].sum()))
    print("openings 2021-2025 %.0f  separations 2025 %.0f" % (o["2021 - 2025 Openings"].sum(), o["2025 Separations"].sum()))
    print("priced (median > 0):", (o["Median Annual Earnings"] > 0).sum())


# ---------------------------------------------------------------------------
# Employment set (pull_corelmi.py --set employment): industries and age.
#
#   Industry jobs   dat_ind emp, classes 1+2, detailed NAICS (dim_indid level 6).
#                   Matched the Analyst industry export job-for-job (756 NAICS
#                   with Vermont jobs; the export also listed 191 at zero).
#   Industry pay    dat_ind earn is the industry's total WAGE bill, so pay per job
#                   = earn / emp. The export's "Avg. Earnings Per Job" added
#                   supplements (benefits, employer contributions): ~22% higher,
#                   16-36% by industry. Wages are used here so industry pay sits on
#                   the same basis as occupation pay, which is OEWS wages.
#   Age             dat_*_gender_age emp summed over gender, classes 1+2, 2025, in
#                   the export's eight bands (65-99 is the export's 65+).
# ---------------------------------------------------------------------------
AGE_COLS = {"14-18": "Current Year Age 14-18", "19-21": "Current Year Age 19-21",
            "22-24": "Current Year Age 22-24", "25-34": "Current Year Age 25-34",
            "35-44": "Current Year Age 35-44", "45-54": "Current Year Age 45-54",
            "55-64": "Current Year Age 55-64", "65-99": "Current Year Age 65+"}


def _age_wide(df, key, keep):
    a = df[df[key].isin(keep)].groupby([key, "ageid_name"]).emp.sum().unstack("ageid_name")
    return a.reindex(columns=list(AGE_COLS)).fillna(0.0).rename(columns=AGE_COLS)


def load_vt_industries(release=None, area=VT):
    d = release_dir(release)
    dim = pd.read_parquet(d / "dim_ind.parquet")
    d6 = dim[dim.level == 6].set_index("indid")
    ind = pd.read_parquet(d / "ind.parquet")
    ind = ind[(ind.areaid == area) & ind.indid.isin(d6.index)]
    ind = ind.assign(earn=ind.earn.fillna(0.0))
    g = ind.groupby(["indid", "year"])[["emp", "earn"]].sum()
    emp, wage = g.emp.unstack("year"), g.earn.unstack("year")
    out = pd.DataFrame(index=emp.index)
    out["Description"] = d6.name.reindex(out.index)
    for y in range(2021, 2026):
        out[f"{y} Jobs"] = emp[y].fillna(0.0) if y in emp else 0.0
    out["Avg. Earnings Per Job"] = np.where(emp[2025] > 0, wage[2025] / emp[2025], 0.0)
    out["Avg. Earnings Per Job"] = out["Avg. Earnings Per Job"].fillna(0.0)
    age = _age_wide(pd.read_parquet(d / "ind_age.parquet").query("areaid == @area"), "indid", d6.index)
    out = out.join(age).fillna({c: 0.0 for c in AGE_COLS.values()})
    return out.reset_index().rename(columns={"indid": "NAICS"}).sort_values("NAICS").reset_index(drop=True)


def load_vt_occ_age(release=None, area=VT):
    d = release_dir(release)
    dim = pd.read_parquet(d / "dim_occ.parquet")
    d5 = dim[dim.level == 5].occid
    age = _age_wide(pd.read_parquet(d / "occ_age.parquet").query("areaid == @area"), "occid", set(d5))
    return age.reset_index().rename(columns={"occid": "SOC"})


def load_county_occ(release=None):
    """Occupation x county x class rows in the shape of the old
    VT_CoreLMI_Occupation_by_County_2021_2025.csv (pull_counties.py), from the cache.
    Checked identical to that file for 2025, classes 1+2, level 5: every emp and
    every percentile to the last digit."""
    d = release_dir(release)
    dim = pd.read_parquet(d / "dim_occ.parquet")[["occid", "name", "level"]]
    occ = pd.read_parquet(d / "occ.parquet")
    occ = occ[occ.areaid.str.startswith("500") & (occ.year <= 2025)]
    earn = pd.read_parquet(d / "earn.parquet").drop(columns=["emp"])
    out = occ[["areaid", "occid", "year", "classid", "emp"]].merge(
        earn, on=["areaid", "occid", "year", "classid"], how="left")
    out = out.merge(dim.rename(columns={"name": "occupation", "level": "occ_level"}), on="occid", how="left")
    out["classid"] = out.classid.astype(int)
    return out
