# Data pipeline

These scripts regenerate the four JSON files in `../data/`. The app never queries
anything at runtime — it imports those JSONs at build time — so this is the only way
the numbers change.

## Setup

```bash
pip install -r requirements.txt
gcloud auth application-default login --disable-quota-project
```

The `--disable-quota-project` flag matters. Setting a quota project on these accounts
causes every BigQuery request to return 403, because our IAM roles lack
`serviceusage.services.use`. If that has already happened, the command above is also
the recovery.

Do **not** install `google-cloud-bigquery-storage`. Our roles lack
`bigquery.readsessions.create`, and with that package present `.to_dataframe()` hard-fails
with 403 instead of falling back to REST.

## Inputs

Two kinds. BigQuery (project `strada-data-lab-c9d1`):

| Dataset / table | Used for |
| --- | --- |
| `monthly_cps.cps` | CPS Vermont microdata, 2021–2025 |
| `ipeds.2024_Completions_AwardsByCIP_C2024_A` | VSCS completions |
| `cip_soc_crosswalk.cip2020_soc2018_crosswalk` | CIP → SOC mapping |
| `census_bureau_acs.county_2020_5yr` | County attainment and income |
| `sandbox.mit_living_wage_2025` | Living-wage benchmarks |

And three Lightcast CSV exports, expected in the parent Drive folder
(`G:\My Drive\Vermont Labor Market Analysis`), referenced by the `FOLDER` constant at
the top of `build.py`, `build_pct.py` and `build_sow.py`:

- `Occupation_Table_All_Occupations_in_Vermont_37191a85abaf7e4a_Updated.csv` — the
  window-consistent export: 2021/2025 jobs, `2021 - 2025 Openings`, annual wage
  percentiles, entry education, projections to 2030
- `Occupation_Table_All_Occupations_in_Vermont_947ddfb5a42985dc.csv` — carried forward
  **only** for `2025 Employment Concentration`, which the updated export omits
- `Industry_Table_All_Industries_in_Vermont_2f9f3aeb90250b18.csv`
- `Job_Postings_Table_Vermont_46d10895226907a6.csv`

If Lightcast re-exports under new hashed filenames, update those constants.

## Run order

```bash
python get_lw.py           # -> vt_living_wage.csv   (BigQuery; needed by build.py, build_sow.py)
python cps_vt_extract.py   # -> cps_vt_dashboard_data.json
python make_js.py          # -> dash_data.js
python build.py            # -> lc_data.js
python build_pct.py        # -> pct_data.js
python build_sow.py        # -> sow_data.js          (BigQuery + CSVs)
python mk_app_data.py      # -> ../data/*.json
python verify_app.py       # structural check of the app
```

`vt_living_wage.csv` is committed, so `get_lw.py` only needs re-running if MIT publishes
a new year.

### The county and postings slices, which are not in that loop

Two builds read a materialised CSV instead of `*_data.js`, and write their JSON
straight into `../data/`. They are out of the run order because the pull behind
each is a one-off: the tables are unpartitioned and a re-pull costs a full scan.

```bash
python pull_counties.py    # -> G:\...\VT_CoreLMI_*_by_County_2021_2025.csv   (BigQuery, ~95 GiB)
python build_counties.py   # -> ../data/counties.json   (county jobs, pay and occupational mix)
python pull_postings.py    # -> G:\...\VT_Postings_Education_Experience_by_Area.csv
python build_demand.py     # -> ../data/demand.json     (what postings ask for, by place)
```

The `build_*` halves are free and safe to re-run; the `pull_*` halves are not.
Both refuse to run above a scan budget and refuse to write an empty result.

## Decisions baked into these scripts

Change them here, not in the app.

- **`OPEN_YEARS = 4`** in `build.py` and `build_sow.py`. Lightcast's
  `2021 - 2025 Openings` is a cumulative total; 4 matches how Lightcast computes
  `2021 - 2025 Change` (an endpoint difference across four intervals). If that window is
  meant inclusively as five years, change it to 5 and every openings figure drops a fifth.
- **`LW_DEFAULT = 23.95 * 2080`** in `build_sow.py` — one adult, no children. The app
  exposes all eight household types as a live selector; this constant only sets the
  default and the Q5 context columns.
- **Q5 composite** in `build_sow.py`: four components at 25% each — employment, projected
  growth, postings per 100 jobs, median pay. Two earlier components were removed after
  measurement: living-wage ratio (rank-identical to pay, r = 1.000, because the benchmark
  is a constant) and openings intensity (correlated −0.68 with pay, contributed −4.7% of
  composite variance). `build_sow.py` prints the component correlation matrix on every
  run — check it if you add a component back.
- **Q6 allocation**: each CIP's completions are split *equally* across its linked SOCs.
  All 149 VSCS programs and all 1,983 completions match the crosswalk, so nothing is
  dropped, but the equal split is an assumption.
- **VSCS = `[230861, 231165]`** — Community College of Vermont and Vermont State
  University. UVM (231174) is deliberately excluded; it is not part of VSCS.

## Building while a dev server is running

Use `python scripts/next_build.py`, not `next build`.

`next build` writes `.next`, which is the directory `next dev` serves from.
Build while a dev server is up and that server starts 404ing its own chunks.
The trap is how quietly it fails: **the sidebar still renders, so a check that
only asks "did the page load?" passes**, while the section under test is blank.
Restarting afterwards then hits the port the old process still holds, the new
one exits on `EADDRINUSE`, and the broken server carries on serving.

Measured on one section, same server, three states:

| | sidebar items | section renders | 4xx/5xx |
| --- | --- | --- | --- |
| before any build | 19 | yes | 0 |
| after `next_build.py` | 19 | yes | 0 |
| after bare `next build` | 19 | **no** | **5** |

`next_build.py` checks whether anything holds the dev port and sets
`NEXT_DIST_DIR=.next-verify` when something does, so the build goes elsewhere
and the dev server is left alone. With nothing running it builds into `.next`
as usual. `next.config.mjs` has honoured `NEXT_DIST_DIR` for a while and
`.gitignore` already carried `.next-verify`; nothing was wired to either, which
is why the hatch only helped whoever remembered it existed.

```
python scripts/next_build.py              # port from VT_PORT, else 3205
python scripts/next_build.py --port 3010
python scripts/next_build.py -- --debug   # after -- goes to next build
```

## Known data traps

- **October 2025 CPS is missing nationally**, so 2025 is an 11-month average.
  `cps_vt_extract.py` divides by the actual month count, not 12.
- **IPUMS CPS is sample microdata** — always weight by `WTFINL`. `COUNT(*)` is meaningless.
- **The CPS rotating panel** means person-months ≠ people. Over 2021–2025 Vermont has
  80,569 person-month records but 16,887 distinct people.
- **The industry export has no 2021 column** — only 2001 and 2025. Sector change over the
  study window is therefore not computed, deliberately, rather than shown from a 2001 base.
- **16 occupations have zero earnings** and are excluded from all wage figures. They
  account for 0.00% of jobs.
- **`bigquery-public-data` and `lightcast.corelmi_us_v3_dat_occ` are expensive.** The
  latter is 2,820 GiB, unpartitioned and unclustered. Unpartitioned means a WHERE clause
  removes no bytes at all — the scan is the sum of the columns referenced, whatever the
  filter, so one county costs exactly what fourteen cost. `pull_counties.py` materialises
  the slice once; nothing else should touch the table.
- **Use `corelmi_us_v3_dat_occ_earn`, not `dat_occ`.** It is 67.6 GiB against 2,820,
  shares the grain exactly, and carries `emp` *and* the p10–p90 percentile set that
  `dat_occ` does not have at all. The cheaper table is also the better one here.
- **`classid` is 1–4 in the Core LMI fact tables. There is no class 0.** "All Employment"
  exists only in `dim_classid`, as the level-1 parent. Filtering a fact table to
  `classid = '0'` returns zero rows — silently, and only after a full scan. That mistake
  cost a 759 GiB scan for nothing.
- **Classes 1+2 are the basis the dashboard is on.** QCEW + non-QCEW employees = 326,610
  against the statewide 326,582 from the CSV export, a 0.009% difference. Adding
  self-employed and extended proprietors gives 458,172, which would put county totals 40%
  above the state total shown on every other tab.
- **Core LMI earnings are hourly**, not the annual figures the rest of the dashboard
  shows. Multiply by `LC.hours` (2080).
- **`dat_occ_earn` carries occupation levels 1 and 5 only** — "Total, All Occupations" and
  detailed SOC — not the level-2 major groups the reference docs describe for `dim_occid`.
  Roll the 22 families up from detailed SOC with `build_maps.SOC_MAJOR`.
- **The postings skill arrays are JSON-encoded strings, not JSON arrays.**
  `common_skills_name` holds the *string* `"[\"Communication\",...]"`, so
  `JSON_VALUE_ARRAY(common_skills_name)` returns nothing. Unwrap first:
  `JSON_VALUE_ARRAY(JSON_VALUE(common_skills_name))`.
- **`min_edulevels_name` is never null.** Postings that state nothing carry the literal
  `'No Education Listed'` — about half of Vermont's. Any share must divide by the stated
  subset, not by all postings.
- **Check your own spend with `bq ls -j`.** `INFORMATION_SCHEMA.JOBS_BY_PROJECT` needs
  `bigquery.jobs.listAll`, which these roles lack, but `bq ls -j` lists your own jobs with
  `totalBytesBilled` and works fine. Do that before a large scan, not after.

## build_compare.py

OEWS wage distributions for Vermont, New Hampshire and the United States, written to
`../data/compare.json`. Vermont and New Hampshire come from the 2025 state file; there
is no 2025 national file in the warehouse, so the US column is OEWS 2024 and every
chart that uses it says so.

Two traps in that source. The national table stores its numerics as strings with
thousands separators, so `SAFE_CAST('96,310' AS FLOAT64)` silently returns NULL and
every US row disappears; commas have to be stripped first. And `#` means "at or above
$239,200" while `*` means suppressed, so both need handling rather than casting.

It also writes `vtLadder`, the mean and five percentiles for each Vermont occupation,
which is what lets the percentile ladder put the mean and the median on one line.

## build_people.py

Person-level earnings from ACS 1-year 2024 (IPUMS USA), written to `../data/people.json`.
Every dot in those charts is one respondent.

Two traps here too. `2024_acs1_household_geographic` holds one row per PERSON, not per
household, so joining on SERIAL alone matches every person in the household and inflates
the sample by household size -- 2.23x. Use `SELECT DISTINCT SERIAL, STATEFIP`. And the
measure is INCEARN, not INCWAGE: wage income alone reads zero for the self-employed,
which would silently drop 135 of Vermont's 2,028 full-time year-round workers.

Columns hold more respondents than a chart can render, so each carries a weighted random
sample drawn without replacement with probability proportional to PERWT. The average and
median lines are computed from every respondent, not from the sampled dots.

## e2e_dots.py, shoot_panels.py

`e2e_dots.py` drives a real browser against `next start` and checks that every tab
renders, that the dot charts draw, that hovering a dot produces a tooltip, that clicking
a column opens the drill-down, and that nothing overflows at 390px. Run it after any
chart change: `next build` compiles a stale identifier happily and it only fails at
runtime. `shoot_panels.py` crops each chart panel to `../_shots/` for eyeballing.

## e2e_rates.py

Guards the minimum-base rule. `build.py` publishes projected growth, observed change
and turnover only where the denominator carries at least 10 jobs, because Lightcast
models employment to a fraction of a job: Gambling Managers has 0.005 jobs against a
projected gain of 1.0, which computes as 19,390% growth, and Bailiffs goes 0.1 to 55.9
jobs, which computes as +54,601%. This script checks the suppressed cells render as a
dash and that blanks sort below real values in both directions.

Note that `build.py` writes `lc_data.js` here, not `../data/lightcast.json`. Run
`mk_app_data.py` afterwards to convert. It now converts whatever `*_data.js` files are
present and leaves the other committed JSONs alone, so a Lightcast-only change does not
require re-running the CPS and percentile builds against BigQuery.

## build_glance.py

CPS Vermont labor-force structure for the overview panel, written to
`../data/glance.json`. One source, one vintage -- no survey mixing on that panel.

Two decisions it makes explicitly. Full-time comes from `UHRSWORKT >= 35`, not
`WKSTAT`, whose level codes are easy to misread; 690 of 6,976 employed records report
997 ("hours vary") and are reported as their own group rather than folded into either
side. And the unemployment interval uses distinct `CPSIDP` (2,726 people) rather than
person-month records (7,166), because the 4-8-4 rotation re-interviews the same
households -- that widens it from +/-0.38pp to +/-0.62pp.

`WTFINL` sums over every month present, so divide by the month count for a monthly
average. 2025 has 11 months: October is missing nationally.

## Sub-sections and the e2e suites

Every visual tab now puts its panels behind an in-tab sub-navigation
(`components/Sections.js`), so only one panel is in the DOM at a time. Any browser
test that clicks a tab and then looks for a chart will find nothing until it opens the
right section first -- `e2e_dots.py` has an `open_section(pg, tab, label)` helper for
exactly that, and `e2e_rates.py` opens "All occupations" before reading the table.

`Sections` takes `render` functions rather than nodes, so a chart with a few thousand
marks is never built for a section nobody is looking at.

## check_nav.py

`lib/nav.js` holds the sidebar: which views exist, which sections sit under each, and
the labels shown for them. The views declare the same section ids independently, so the
two can drift -- and a drifted label shows a sidebar entry that opens the wrong panel
while the build compiles and every section still renders. This compares them and fails
on any difference. Run it with the other checks after touching a view's sections.
