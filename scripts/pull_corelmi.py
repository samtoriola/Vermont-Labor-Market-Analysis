"""Pull Lightcast Core LMI for Vermont from BigQuery into a local cache.

Replaces the Lightcast Analyst CSV exports as the source for occupation jobs,
openings, separations, pay and typical entry education. One query per table, run
once per Core LMI release; build.py and build_pct.py read the cache, not BigQuery.

Tables (strada-data-lab-c9d1.lightcast):
  corelmi_us_v3_dat_occ            emp, growth, replacements   2021-2030
  corelmi_us_v3_dat_occ_earn       earn_p10..p90 (hourly)       2021-2025
  corelmi_us_v3_dat_occ_hires_seps hires, seps                  2021-2025
  corelmi_us_v3_dim_occid          names, typical entry education (level 5)
  corelmi_us_v3_corelmi_meta       release stamp

Areas: Vermont (50), its 14 counties (500xx) and the nation (0, for location
quotients). Classes 1 (QCEW employees) and 2 (non-QCEW employees), the pair
that reproduces Lightcast's default statewide total; summing all four classes
lands about 40% high.

COST: the dat_occ tables are not partitioned or clustered, so a WHERE clause does
not reduce the scan. dat_occ alone is ~0.9 TB (about $5.50) whatever the filter.
That is why counties and the nation ride along in the same query, and why the
result is cached: re-run only when the release (datarunVersion) changes.

Output: G:\\My Drive\\Vermont Labor Market Analysis\\corelmi\\<datarunVersion>\\
  occ.parquet, earn.parquet, hires_seps.parquet, dim_occ.parquet, meta.json

EMPLOYMENT SET (--set employment, for the Employment tab):
  corelmi_us_v3_dat_ind             emp, earn (avg earnings per job) by NAICS, 2021-2025
  corelmi_us_v3_dat_occ_gender_age  emp by occupation x age band, 2025
  corelmi_us_v3_dat_ind_gender_age  emp by industry x age band, 2025
  corelmi_us_v3_dim_indid           NAICS names and hierarchy
  Written beside the occupation set, in the same release folder.

Run: python pull_corelmi.py --dry                 (prints bytes, runs nothing)
     python pull_corelmi.py                       (occupation set)
     python pull_corelmi.py --set employment [--dry]   (1.07 TB: needs --approved)
"""
import json, pathlib, sys, warnings

warnings.filterwarnings("ignore")
from google.cloud import bigquery

P = "strada-data-lab-c9d1.lightcast"
ROOT = pathlib.Path(r"G:\My Drive\Vermont Labor Market Analysis\corelmi")
AREAS = ["0", "50"] + [str(50000 + i) for i in range(1, 28, 2)]
AREA_SQL = ", ".join(f"'{a}'" for a in AREAS)
CLASSES = "'1', '2'"

SQL = {
    "occ": f"""
        SELECT CAST(year AS INT64) AS year, areaid, classid, occid, emp, growth, replacements
        FROM `{P}.corelmi_us_v3_dat_occ`
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year BETWEEN 2021 AND 2036""",
    "earn": f"""
        SELECT CAST(year AS INT64) AS year, areaid, classid, occid, emp, earn_avg,
               earn_p10, earn_p25, earn_p50, earn_p75, earn_p90
        FROM `{P}.corelmi_us_v3_dat_occ_earn`
        WHERE areaid IN ({AREA_SQL}) AND year BETWEEN 2021 AND 2025""",
    "hires_seps": f"""
        SELECT CAST(year AS INT64) AS year, areaid, classid, occid, hires, seps
        FROM `{P}.corelmi_us_v3_dat_occ_hires_seps`
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year BETWEEN 2021 AND 2025""",
    "dim_occ": f"""
        SELECT occid, name, CAST(level AS INT64) AS level, typicaleducation,
               typicalexperience, typicaltraining, occid_parent
        FROM `{P}.corelmi_us_v3_dim_occid`""",
}

SQL_EMPLOYMENT = {
    "ind": f"""
        SELECT CAST(year AS INT64) AS year, areaid, classid, indid, emp, earn
        FROM `{P}.corelmi_us_v3_dat_ind`
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year BETWEEN 2021 AND 2025""",
    "occ_age": f"""
        SELECT areaid, classid, occid, ageid, ageid_name, SUM(emp) AS emp
        FROM `{P}.corelmi_us_v3_dat_occ_gender_age`
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year = 2025
        GROUP BY 1, 2, 3, 4, 5""",
    "ind_age": f"""
        SELECT areaid, classid, indid, ageid, ageid_name, SUM(emp) AS emp
        FROM `{P}.corelmi_us_v3_dat_ind_gender_age`
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year = 2025
        GROUP BY 1, 2, 3, 4, 5""",
    "dim_ind": f"""
        SELECT indid, name, CAST(level AS INT64) AS level, indid_parent
        FROM `{P}.corelmi_us_v3_dim_indid`""",
}
if "--set" in sys.argv and sys.argv[sys.argv.index("--set") + 1] == "employment":
    SQL = SQL_EMPLOYMENT
if "--only" in sys.argv:  # re-pull one table of the set, e.g. --only occ
    SQL = {k: v for k, v in SQL.items() if k == sys.argv[sys.argv.index("--only") + 1]}

client = bigquery.Client(project="strada-data-lab-c9d1")
meta = {r.key: r.value for r in client.query(
    f"SELECT key, value FROM `{P}.corelmi_us_v3_corelmi_meta`").result()}
release = meta["datarunVersion"]

total = 0
for name, sql in SQL.items():
    b = client.query(sql, job_config=bigquery.QueryJobConfig(dry_run=True)).total_bytes_processed
    total += b
    print(f"{name:11s} {b / 1e9:9.1f} GB")
print(f"{'total':11s} {total / 1e9:9.1f} GB  (~${total / 2**40 * 6.25:.2f})   release {release}")
if total > 1e12 and "--approved" not in sys.argv:
    sys.exit("Over 1 TB: stopping for review. Re-run with --approved once a person has OK'd the cost.")
if "--dry" in sys.argv:
    sys.exit()

out = ROOT / release
out.mkdir(parents=True, exist_ok=True)
for name, sql in SQL.items():
    df = client.query(sql).to_dataframe()
    df.to_parquet(out / f"{name}.parquet", index=False)
    print(f"{name:11s} {len(df):>9,} rows -> {out / (name + '.parquet')}")
(out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
if SQL is not SQL_EMPLOYMENT and "--only" not in sys.argv:
    (ROOT / "LATEST").write_text(release, encoding="utf-8")
print("release", release, "written to", out)
