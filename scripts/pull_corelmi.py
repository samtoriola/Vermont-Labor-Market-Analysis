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

Run: python pull_corelmi.py --dry    (prints bytes, runs nothing)
     python pull_corelmi.py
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
        WHERE areaid IN ({AREA_SQL}) AND classid IN ({CLASSES}) AND year BETWEEN 2021 AND 2030""",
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
if total > 1e12:
    sys.exit("Over 1 TB: stopping for review.")
if "--dry" in sys.argv:
    sys.exit()

out = ROOT / release
out.mkdir(parents=True, exist_ok=True)
for name, sql in SQL.items():
    df = client.query(sql).to_dataframe()
    df.to_parquet(out / f"{name}.parquet", index=False)
    print(f"{name:11s} {len(df):>9,} rows -> {out / (name + '.parquet')}")
(out / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
(ROOT / "LATEST").write_text(release, encoding="utf-8")
print("release", release, "written to", out)
