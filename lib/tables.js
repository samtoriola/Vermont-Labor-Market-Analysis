/* Vermont's total employment, the denominator for a family's share. */
import { TOTJ as TOTAL_JOBS } from '@/lib/data';

/**
 * Column specs for the table that sits under each chart.
 *
 * A chart answers one question; the table under it carries everything behind the
 * chart, so a reader can sort it another way, search it, or take the CSV and do
 * their own work with it. `get` returns the underlying value and DataTable renders
 * and sorts from that, which is why sorting by pay orders numerically rather than
 * by the look of "$103,584".
 *
 * Occupation-level panels use occCols() instead — the same spec the full table and
 * the drill-downs use, so an occupation reads the same wherever it appears.
 */

/**
 * The 22 occupation groups. Pass the living-wage figure to get the ratio column; tabs
 * with no benchmark selector leave it out rather than quoting a benchmark the
 * reader never chose.
 */
export function familyCols(lwAnnual) {
  return [
    { k: 'f', label: 'Occupation group', kind: 'text', get: (r) => r.f },
    { k: 'jobs', label: 'Jobs today', kind: 'num', get: (r) => r.jobs },
    // The chart draws the share, so the table carries it too; a reader comparing
    // the two should not have to work out which number the bar was.
    { k: 'share', label: 'Share of all jobs', kind: 'rate', get: (r) => (r.jobs / TOTAL_JOBS) * 100 },
    { k: 'jobs21', label: 'Jobs in 2021', kind: 'num', get: (r) => r.jobs21 },
    { k: 'chgPct', label: 'Change since 2021', kind: 'pct', get: (r) => r.chgPct },
    { k: 'g5pct', label: 'Projected by 2030', kind: 'pct', get: (r) => r.g5pct },
    // The fourth measure's own number. The two columns above it are its inputs,
    // and a reader checking the chart should not have to subtract them by hand
    // -- which is also the subtraction that makes the unit points, not percent.
    {
      k: 'gap',
      label: 'Projected minus observed',
      kind: 'pp',
      get: (r) => (r.g5pct === null || r.chgPct === null ? null : r.g5pct - r.chgPct),
    },
    { k: 'med', label: 'Median pay', kind: 'money', get: (r) => r.med },
    ...(lwAnnual
      ? [
          {
            k: 'lw',
            label: 'Times the living wage',
            kind: 'x',
            get: (r) => (r.med ? r.med / lwAnnual : null),
          },
        ]
      : []),
    { k: 'open', label: 'Openings a year', kind: 'num', get: (r) => r.open },
    { k: 'post', label: 'Job ads, 5 yr', kind: 'num', get: (r) => r.post },
    { k: 'turn', label: 'Replacement rate', kind: 'rate', get: (r) => r.turn },
    { k: 'lq', label: 'Concentration vs US', kind: 'x', get: (r) => r.lq },
    ...ageCols(),
    { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
  ];
}

/**
 * The three age shares, which both the family and the sector tables carry.
 *
 * Shares rather than counts: the question the chart asks is what the mix is, and a
 * count of 55-year-olds in Retail only means something against the size of Retail.
 */
function ageCols() {
  const share = (k) => (r) => {
    const a = r.age;
    if (!a) return null;
    const tot = a.u35 + a.m + a.o55;
    return tot ? (a[k] / tot) * 100 : null;
  };
  return [
    { k: 'u35', label: 'Under 35', kind: 'rate', get: share('u35') },
    { k: 'a35', label: '35 to 54', kind: 'rate', get: share('m') },
    { k: 'o55', label: '55 and over', kind: 'rate', get: share('o55') },
  ];
}

/**
 * The General demand table: one row per place, one column per level.
 *
 * Carries the counts as well as the shares, because the chart can only show
 * composition -- a column holding 651 postings and one holding 70 million are
 * the same height there, and the difference belongs somewhere a reader can find
 * it. `perJob` is the check on reading posting volume as demand.
 */
export function demandCols(order, field, statedField) {
  return [
    { k: 'label', label: 'Place', kind: 'text', get: (r) => r.label },
    { k: 'postings', label: 'Postings', kind: 'num', get: (r) => r.postings },
    { k: statedField, label: 'Stating a level', kind: 'num', get: (r) => r[statedField] },
    {
      k: 'statedPct',
      label: 'Share stating one',
      kind: 'rate',
      get: (r) => (r.postings ? (r[statedField] / r.postings) * 100 : null),
    },
    { k: 'perJob', label: 'Postings per job', kind: 'num2', get: (r) => r.perJob },
    ...order.map((name, i) => ({
      k: `${field}${i}`,
      label: name,
      kind: 'rate',
      get: (r) => (r[statedField] ? (r[field][i] / r[statedField]) * 100 : null),
    })),
  ];
}

/** Industry sectors. Core LMI carries 2021, so sectors have a change column now. Pay is
 * wages per job, without supplements, on the same basis as occupation pay. */
export function sectorCols() {
  return [
    { k: 's', label: 'Industry', kind: 'text', get: (r) => r.s },
    { k: 'j', label: 'Jobs', kind: 'num', get: (r) => r.j },
    { k: 'share', label: 'Share of all jobs', kind: 'pct', get: (r) => r.share },
    { k: 'chgPct', label: 'Change since 2021', kind: 'pct', get: (r) => r.chgPct },
    { k: 'earn', label: 'Average wages per job', kind: 'money', get: (r) => r.earn },
    ...ageCols(),
    { k: 'nnaics', label: 'Industries in sector', kind: 'num', get: (r) => r.nnaics },
  ];
}

/** The detailed industries inside a sector. */
export function industryCols(secJobs) {
  return [
    { k: 'n', label: 'Industry', kind: 'text', get: (r) => r.n },
    { k: 'naics', label: 'Industry code', kind: 'text', get: (r) => r.naics },
    { k: 'j', label: 'Jobs', kind: 'num', get: (r) => r.j },
    { k: 'sec', label: 'Share of the sector', kind: 'rate',
      get: (r) => (secJobs ? (r.j / secJobs) * 100 : null) },
    { k: 'share', label: 'Share of all jobs', kind: 'rate', get: (r) => (r.j / TOTAL_JOBS) * 100 },
    { k: 'earn', label: 'Average wages per job', kind: 'money', get: (r) => r.earn },
  ];
}

/**
 * Size bands and credential tiers, which carry the same measures under different
 * names: size bands key off `s`, tiers off `t`.
 */
/**
 * The figures behind the pay-ladder chart.
 *
 * Every pay column here is pooled across the occupations at that credential and
 * weighted by their employment -- see pooledLadder() in lib/wage.js for why the
 * published ladder in percentiles.json will not do. "Times wider" is the p90
 * over the p10, which is the chart's spread stated as a number.
 */
export function credLadderCols(lwAnnual) {
  return [
    { k: 't', label: 'Typical entry education', kind: 'text', get: (r) => r.t },
    { k: 'jobs', label: 'Jobs today', kind: 'num', get: (r) => r.jobs },
    { k: 'share', label: 'Share of all jobs', kind: 'pct', get: (r) => r.share },
    { k: 'p10', label: 'Lowest-paid tenth', kind: 'money', get: (r) => r.box.p10 },
    { k: 'p25', label: 'Lower quarter', kind: 'money', get: (r) => r.box.p25 },
    { k: 'p50', label: 'The midpoint job', kind: 'money', get: (r) => r.box.p50 },
    { k: 'p75', label: 'Upper quarter', kind: 'money', get: (r) => r.box.p75 },
    { k: 'p90', label: 'Highest-paid tenth', kind: 'money', get: (r) => r.box.p90 },
    {
      k: 'spread',
      label: 'Times wider',
      kind: 'x',
      get: (r) => (r.box.p10 ? r.box.p90 / r.box.p10 : null),
    },
    {
      k: 'lw',
      label: 'The midpoint against the benchmark',
      kind: 'x',
      get: (r) => (r.box.p50 ? r.box.p50 / lwAnnual : null),
    },
    { k: 'above', label: 'Clears the benchmark', kind: 'rate', get: (r) => r.above },
    { k: 'belowN', label: 'Jobs below it', kind: 'num', get: (r) => r.belowN },
    { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
  ];
}

/**
 * A year's openings at each entry credential, split by the benchmark.
 *
 * "In work that pays" is weighted by each occupation's own pay distribution, so
 * an occupation whose midpoint clears the benchmark by a dollar contributes about
 * half its openings rather than all of them. See rollUpOn() in lib/wage.js.
 */
export function openingsCols() {
  return [
    { k: 't', label: 'Typical entry education', kind: 'text', get: (r) => r.t },
    { k: 'openAll', label: 'Openings a year', kind: 'num', get: (r) => r.openAll },
    { k: 'openPay', label: 'In work that pays a living wage', kind: 'num', get: (r) => r.openPay },
    { k: 'share', label: 'Share of its openings', kind: 'rate', get: (r) => r.share },
    { k: 'openShort', label: 'In work that does not', kind: 'num', get: (r) => r.openAll - r.openPay },
    { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
    { k: 'nDoor', label: 'Hiring 50+ a year and paying', kind: 'num', get: (r) => r.nPaying },
  ];
}

export function bandCols(lwAnnual, key = 's', label = 'Group') {
  return [
    { k: key, label, kind: 'text', get: (r) => r[key] },
    { k: 'jobs', label: 'Jobs today', kind: 'num', get: (r) => r.jobs },
    { k: 'share', label: 'Share of all jobs', kind: 'pct', get: (r) => r.share },
    { k: 'med', label: 'Median pay', kind: 'money', get: (r) => r.med },
    {
      k: 'lw',
      label: 'Times the living wage',
      kind: 'x',
      get: (r) => (r.med ? r.med / lwAnnual : null),
    },
    { k: 'open', label: 'Openings a year', kind: 'num', get: (r) => r.open },
    { k: 'chgPct', label: 'Change since 2021', kind: 'pct', get: (r) => r.chgPct },
    { k: 'g5pct', label: 'Projected by 2030', kind: 'pct', get: (r) => r.g5pct },
    { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
  ];
}

/**
 * The 14 counties, both sides at once: the jobs in the county and the people
 * living in it.
 *
 * These come from different places and count different things -- `emp` and
 * `med` are jobs located in the county, `pop`, `ba` and `inc` are the residents,
 * who may work in another one. They are in one table because a reader comparing
 * them is going to put them side by side anyway, and doing it here is the only
 * version where the column headings say which is which.
 */
export function countyCols() {
  return [
    { k: 'c', label: 'County', kind: 'text', get: (r) => r.c },
    { k: 'emp', label: 'Jobs in the county', kind: 'num', get: (r) => r.emp },
    { k: 'med', label: 'Median pay', kind: 'money', get: (r) => r.med },
    { k: 'chg', label: 'Change in jobs since 2021', kind: 'pct', get: (r) => r.chg },
    { k: 'pop', label: 'Population', kind: 'num', get: (r) => r.pop },
    { k: 'ba', label: 'Adults with a degree', kind: 'rate', get: (r) => r.ba },
    { k: 'inc', label: 'Typical household income', kind: 'money', get: (r) => r.inc },
    { k: 'lwH', label: 'Living wage an hour', kind: 'money', get: (r) => r.lwH },
    { k: 'lwA', label: 'Living wage a year', kind: 'money', get: (r) => r.lwA },
    { k: 'incLw', label: 'Times the living wage', kind: 'x', get: (r) => r.incLw },
  ];
}

/** Every county-and-family pair behind the concentration grid. */
export function areaCols() {
  return [
    { k: 'n', label: 'Area', kind: 'text', get: (r) => r.n },
    { k: 'emp', label: 'Jobs', kind: 'num', get: (r) => r.emp },
    { k: 'chg', label: 'Change in jobs since 2021', kind: 'pct', get: (r) => r.chg },
    { k: 'pay', label: 'Average pay', kind: 'money', get: (r) => r.pay },
    { k: 'post', label: 'Job postings, 2025', kind: 'num', get: (r) => r.post },
    { k: 'per', label: 'Postings per 100 jobs', kind: 'num1', get: (r) => r.per },
    { k: 'comp', label: 'Completions, 2024', kind: 'num', get: (r) => r.comp },
    { k: 'pop', label: 'Residents, 2020', kind: 'num', get: (r) => r.pop },
    { k: 'towns', label: 'Towns', kind: 'num', get: (r) => r.towns },
  ];
}

export function countyMixCols() {
  return [
    { k: 'c', label: 'County', kind: 'text', get: (r) => r.c },
    { k: 'f', label: 'Occupation group', kind: 'text', get: (r) => r.f },
    { k: 'jobs', label: 'Jobs', kind: 'num', get: (r) => r.jobs },
    { k: 'mix', label: 'Share of the county', kind: 'rate', get: (r) => r.mix },
    { k: 'st', label: 'Share of Vermont', kind: 'rate', get: (r) => r.st },
    { k: 'lq', label: 'Times the state share', kind: 'x', get: (r) => r.lq },
  ];
}

/**
 * Scored occupations. The four component scores are carried alongside the total,
 * because a score is only arguable if you can see what it is made of.
 */
export function scoreCols() {
  return [
    { k: 'n', label: 'Occupation', kind: 'text', get: (r) => r.n },
    { k: 'sc', label: 'Score', kind: 'num1', get: (r) => r.sc },
    { k: 'j', label: 'Jobs', kind: 'num', get: (r) => r.j },
    { k: 'm', label: 'Median pay', kind: 'money', get: (r) => r.m },
    { k: 'lw', label: 'Times the living wage', kind: 'x', get: (r) => r.lw },
    { k: 'o', label: 'Openings a year', kind: 'num', get: (r) => r.o },
    { k: 'pp', label: 'Ads per 100 jobs', kind: 'num1', get: (r) => r.pp },
    { k: 'g', label: 'Projected by 2030', kind: 'pct', get: (r) => r.g },
    { k: 't', label: 'Typical entry education', kind: 'text', get: (r) => r.t },
    { k: 's_size', label: 'Score: employment', kind: 'num1', get: (r) => r.s_size },
    { k: 's_growth', label: 'Score: growth', kind: 'num1', get: (r) => r.s_growth },
    { k: 's_replacement', label: 'Score: stability', kind: 'num1', get: (r) => r.s_replacement },
    { k: 's_pay', label: 'Score: pay', kind: 'num1', get: (r) => r.s_pay },
  ];
}

/**
 * Survey groups from the person-level charts -- the three places, and the six
 * credentials people hold.
 *
 * The rows here are groups, not the individual dots: a dot is one anonymous
 * respondent, and the useful export is the shape of each group rather than a
 * sample of the microdata. The percentiles are what the chart's lines are drawn
 * from, so the table and the chart cannot disagree.
 */
export function peopleCols(label = 'Group') {
  return [
    { k: 'label', label, kind: 'text', get: (r) => r.label },
    { k: 'n', label: 'Respondents', kind: 'num', get: (r) => r.n },
    { k: 'pop', label: 'Workers represented', kind: 'num', get: (r) => r.pop },
    { k: 'med', label: 'Midpoint earnings', kind: 'money', get: (r) => r.med },
    { k: 'avg', label: 'Average earnings', kind: 'money', get: (r) => r.avg },
    { k: 'p10', label: 'Lowest-paid tenth', kind: 'money', get: (r) => r.p10 },
    { k: 'p25', label: 'Lower quarter', kind: 'money', get: (r) => r.p25 },
    { k: 'p75', label: 'Upper quarter', kind: 'money', get: (r) => r.p75 },
    { k: 'p90', label: 'Highest-paid tenth', kind: 'money', get: (r) => r.p90 },
  ];
}

/** The percentile ladder rows: one occupation, its spread, midpoint and average. */
export function ladderCols(lwAnnual) {
  return [
    { k: 'label', label: 'Occupation', kind: 'text', get: (r) => r.label },
    { k: 'med', label: 'Midpoint pay', kind: 'money', get: (r) => r.med },
    { k: 'mu', label: 'Average pay', kind: 'money', get: (r) => r.mu },
    { k: 'p10', label: 'Lowest-paid tenth', kind: 'money', get: (r) => r.p10 },
    { k: 'p25', label: 'Lower quarter', kind: 'money', get: (r) => r.p25 },
    { k: 'p75', label: 'Upper quarter', kind: 'money', get: (r) => r.p75 },
    { k: 'p90', label: 'Highest-paid tenth', kind: 'money', get: (r) => r.p90 },
    ...(lwAnnual
      ? [
          {
            k: 'lw',
            label: 'Times the living wage',
            kind: 'x',
            get: (r) => (r.med ? r.med / lwAnnual : null),
          },
        ]
      : []),
  ];
}

/** VSCS awards. */
export function awardCols(total) {
  return [
    { k: 'a', label: 'Award', kind: 'text', get: (r) => r.a },
    { k: 'c', label: 'Graduates', kind: 'num', get: (r) => r.c },
    {
      k: 'share',
      label: 'Share of all awards',
      kind: 'rate',
      get: (r) => (total ? (r.c / total) * 100 : null),
    },
  ];
}

/**
 * The rows behind the shortfall chart, whatever the rows happen to be -- occupation
 * groups, entry credentials or the largest occupations all carry the same five
 * measures, so one spec serves the panel under all three.
 *
 * The median is here beside the share deliberately. They disagree often, and that
 * disagreement is the reason the share is no longer read off the median: Healthcare
 * Practitioners has a median well clear of the benchmark and still starts its bottom
 * tenth near it.
 */
export function shortfallCols(label = 'Occupation group') {
  return [
    { k: 'f', label, kind: 'text', get: (r) => r.f },
    { k: 'jobs', label: 'Priced jobs', kind: 'num', get: (r) => r.jobs },
    { k: 'below', label: 'Share below the benchmark', kind: 'rate', get: (r) => r.below },
    { k: 'belowN', label: 'Jobs below it', kind: 'num', get: (r) => r.belowN },
    { k: 'med', label: 'Median pay', kind: 'money', get: (r) => r.med },
    { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
  ];
}

/**
 * The 14 counties against a cost floor. Both shares are carried, because the
 * difference between them is the panel's finding and a reader checking it should
 * not have to switch the control and write the first number down.
 */
export function floorCols() {
  return [
    { k: 'c', label: 'County', kind: 'text', get: (r) => r.c },
    { k: 'local', label: 'Below its own floor', kind: 'rate', get: (r) => r.local },
    { k: 'state', label: 'Below the statewide floor', kind: 'rate', get: (r) => r.state },
    // One share minus another, so points rather than percent.
    { k: 'd', label: 'Difference', kind: 'pp', get: (r) => r.local - r.state },
    { k: 'lwA', label: 'Its own living wage', kind: 'money', get: (r) => r.lwA },
    { k: 'localN', label: 'Jobs below its own floor', kind: 'num', get: (r) => r.localN },
    { k: 'jobs', label: 'Jobs in the county', kind: 'num', get: (r) => r.jobs },
    { k: 'med', label: 'Median pay', kind: 'money', get: (r) => r.med },
  ];
}

/** Top jobs: the two tests first, then what sits behind them. */
export function topJobsCols() {
  return [
    { k: 'n', label: 'Occupation', kind: 'text', get: (r) => r.n },
    { k: 'o10', label: 'Openings 2024–2034', kind: 'num', get: (r) => r.o10 },
    { k: 'hr', label: 'Median hourly wage', kind: 'num2', get: (r) => r.hr },
    { k: 'm', label: 'Median annual wage', kind: 'money', get: (r) => r.m },
    { k: 'j24', label: 'Jobs 2024', kind: 'num', get: (r) => r.j24 },
    { k: 'j34', label: 'Jobs 2034', kind: 'num', get: (r) => r.j34 },
    { k: 'e', label: 'Typical entry education', kind: 'text', get: (r) => r.e },
    { k: 'f', label: 'Occupation group', kind: 'text', get: (r) => r.f },
  ];
}
