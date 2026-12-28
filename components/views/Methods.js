'use client';

import { lwHourly, lwAnnual, LC, TOTJ, SOW, TOP_JOBS, topJobs } from '@/lib/data';
import { money, fmt } from '@/lib/format';
import { Panel, Table, VHead, Defs } from '../ui';

// Jobs the charts total: the 22 occupation groups, without military and unclassified codes.
const GROUPJ = LC.families.reduce((s, f) => s + f.jobs, 0);

/**
 * Methods, kept short: where the data comes from, what the key terms mean, the
 * few rules a reader needs, and a register of which source and workfile sits
 * behind each section. scripts/verify_app.py checks the register has a row per
 * section, and scripts/check_methods_cover.py checks the definitions that hidden
 * sub-tabs used to carry are still here.
 */
export default function Methods({ lw }) {
  return (
    <>
      <VHead title="Methods &amp; limits">How the figures are made, in brief.</VHead>

      <Panel title="Sources" cap="The line under each chart names its source in plain words.">
        <Defs
          items={[
            [
              'Jobs, pay and openings',
              `Lightcast CoreLMI, release ${LC.release}: wage and salary jobs 2021–${LC.jobsYear}, projections to 2030, openings and pay ranges. Called “Vermont occupation data” under charts.`,
            ],
            ['Job postings', `Lightcast job postings (${LC.postWindow}) and Strada’s autocoded postings for 2025 on the Regions tab. Called “job ads”.`],
            ['State comparisons', 'BLS Occupational Employment and Wage Statistics, for the Vermont, New Hampshire and U.S. reference bars.'],
            ['Cost of living', 'MIT Living Wage Calculator, 2025, statewide and by county. Called the “living-wage benchmark”.'],
            ['Graduates', 'IPEDS completions, 2024, linked to occupations through the federal CIP-to-SOC crosswalk. Called “federal completions data”.'],
            ['People and places', 'Census household survey (the employed-Vermonters tile only), Census town boundaries, and the Vermont Department of Labor’s 2015 labor market areas.'],
          ]}
        />
      </Panel>

      <Panel title="Key terms">
        <Defs
          items={[
            [
              'Jobs vs workers',
              'Charts count jobs and the credential a job asks for at entry, not the people in them or what they hold. A person with two jobs counts twice. Compare shares, not levels, when a chart sets jobs beside people.',
            ],
            [
              'Openings',
              `Positions to fill each year: people leaving an occupation (replacements) plus new jobs (growth). ${fmt(LC.openTotal / LC.openYears)} a year statewide. Not separations, which count every move between employers.`,
            ],
            [
              'Replacement rate',
              `Replacements a year as a share of an occupation’s jobs: ${LC.repPct}% statewide.`,
            ],
            [
              'Below a living wage',
              'Where the benchmark falls along each occupation’s own pay range, weighted by its jobs. So an occupation can be partly above and partly below the benchmark.',
            ],
            [
              'Living-wage benchmark',
              `A setting. Currently ${money(lwAnnual(lw))} a year ($${lwHourly(lw).toFixed(2)} an hour at 2,080 hours, ${lw}). MIT’s Vermont figures run from $17.06 to $63.91 an hour depending on the household.`,
            ],
            [
              'Projected growth',
              'A model of change to 2030, not an observation. Change since 2021 is what happened; the two are shown apart.',
            ],
            [
              'Opportunity index',
              'The mean of four percentile ranks, 25% each: jobs, projected growth, stability (a low replacement rate) and median pay. Occupations with 100+ jobs.',
            ],
            [
              'Top jobs',
              `The Vermont Department of Labor’s test applied to CoreLMI projections: a median above $${TOP_JOBS.hourly} an hour and ${fmt(TOP_JOBS.openings)}+ openings over ${TOP_JOBS.from}–${TOP_JOBS.to}. ${fmt(topJobs().length)} occupations pass.`,
            ],
            [
              'Linked completions',
              'A program can lead to several occupations, so its completions are split across them in proportion to their Vermont employment. A model of where graduates go, not a record of it.',
            ],
            [
              'Openings asking for a VSCS credential',
              `The ${fmt(SOW.vscs.openCred)} openings a year, of ${fmt(SOW.vscs.openAll)}, in occupations entered with a sub-baccalaureate, bachelor’s or graduate credential, the levels VSCS awards.`,
            ],
            [
              'Labor market areas',
              'The Department of Labor’s 2015 areas, built from towns, with the eight smallest merged into a neighbour to make 13. Jobs are summed from census tracts; pay is average hourly earnings; postings are matched by town; completions sit at each college’s IPEDS address, so VSU and CCV each count in one place.',
            ],
          ]}
        />
      </Panel>

      <Panel title="Rules and limits">
        <Defs
          items={[
            [
              'A low score is not a verdict',
              'Every measure here is a labor-market one. Programs also serve public, civic and care needs that labor demand does not price.',
            ],
            [
              'Small numbers are left blank',
              'Growth, change and replacement rates are blank for occupations under 10 jobs. A blank means the base was too small, not zero.',
            ],
            [
              'Two job totals',
              `The home page shows ${fmt(TOTJ)} jobs; charts by occupation group total ${fmt(GROUPJ)}. The ${fmt(TOTJ - GROUPJ)} difference is military and unclassified jobs.`,
            ],
            [
              'Some figures are modelled',
              'Where graduates go, growth to 2030 and the openings that ask for a VSCS credential are estimates built from the sources, not counts.',
            ],
          ]}
        />
      </Panel>

      <Panel
        title="Which source each section uses"
        cap="Each workfile in workfiles/ reproduces a section’s figures step by step. Start at 00_headline_figures.csv."
      >
        <Table
          cols={['Section', 'Source', 'Workfile']}
          text={[1, 2]}
          rows={[
            { cells: ['Home', 'Lightcast occupations · Census household survey · IPEDS', '14_home_tiles.csv'] },
            { cells: ['Overview', 'Lightcast occupations · MIT', '02_overview_and_wage_by_group.csv'] },
            { cells: ['Employment · Industry sectors', 'Lightcast industries', '06_employment_sectors.csv'] },
            { cells: ['Employment · Occupation', 'Lightcast occupations · BLS', '07_employment_occupation_groups.csv'] },
            { cells: ['Wage quality · Wage benchmark', 'Lightcast occupations · MIT', '02_overview_and_wage_by_group.csv'] },
            { cells: ['Wage quality · County living wage', 'Lightcast by county · MIT by county', '05_wage_county_floor.csv'] },
            { cells: ['Demand & growth · General demand', 'Lightcast job postings', '12_demand_what_postings_ask.csv'] },
            { cells: ['Demand & growth · Hiring and growth', 'Lightcast occupations and postings', '01_occupations_master.csv'] },
            { cells: ['Pathways · By credential level', 'Lightcast occupations · MIT', '03_pathways_credential_ladder.csv'] },
            { cells: ['Pathways · Which credentials pay', 'Lightcast occupations and openings · MIT', '04_pathways_openings_by_credential.csv'] },
            { cells: ['Opportunities · Highest scoring', 'Lightcast occupations', '08_opportunity_scores.csv'] },
            { cells: ['Opportunities · Top jobs', 'Lightcast projections', '13_top_jobs.csv'] },
            { cells: ['VSCS alignment · Production by award', 'IPEDS', '10_vscs_production.csv'] },
            { cells: ['VSCS alignment · Mock 1', 'IPEDS · CIP-to-SOC crosswalk · Lightcast openings', '—'] },
            { cells: ['VSCS alignment · Mock 2', 'Lightcast openings · Lightcast worker profiles (where VSCS-educated people work now)', '—'] },
            { cells: ['Regions · Area map', 'Lightcast by census tract · Strada autocoded postings · IPEDS · Census · Department of Labor areas', '16_regions_labor_market_areas.csv'] },
            { cells: ['Regions · Areas compared', 'As the area map', '16_regions_labor_market_areas.csv'] },
          ]}
        />
      </Panel>
    </>
  );
}
