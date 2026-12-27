// Static data, imported at build time. Regenerate via scripts/ then re-run
// scripts/mk_app_data.py. Nothing here queries anything at runtime.
import cps from '@/data/cps.json';
import lightcast from '@/data/lightcast.json';
import percentiles from '@/data/percentiles.json';
import sow from '@/data/sow.json';
import vtmap from '@/data/vt-map.json';
import compare from '@/data/compare.json';
import people from '@/data/people.json';
import glance from '@/data/glance.json';
import demand from '@/data/demand.json';
import counties from '@/data/counties.json';
import wagefloor from '@/data/wagefloor.json';
import countyPostings from '@/data/county_postings.json';
import reach from '@/data/reach.json';
import awardmix from '@/data/awardmix.json';
import mock2 from '@/data/mock2.json';
import observed from '@/data/observed.json';
import match from '@/data/match.json';
import areas from '@/data/areas.json';
import areasMap from '@/data/areas-map.json';

export const DATA = cps; // CPS microdata aggregates, Vermont 2021-2025
export const LC = lightcast; // Lightcast occupation / industry / postings
export const PCT = percentiles; // Wage percentile distributions
export const SOW = sow; // Opportunity index, VSCS alignment, county figures
export const MAP = vtmap; // Simplified Vermont county SVG paths
export const COMPARE = compare; // OEWS wage distributions: Vermont, New Hampshire, US
export const PEOPLE = people; // ACS person-level earnings, one record per respondent
export const GLANCE = glance; // CPS Vermont labor-force structure, 2025
export const DEMAND = demand; // Job postings: what employers ask for, by place
export const CTY = counties; // Jobs, pay and occupational mix for all 14 counties
export const WF = wagefloor; // Each county's jobs against its own cost floor
export const CPOST = countyPostings; // Who advertises in each county, and in what
export const REACH = reach;
// Award mix from the coded study histories, replacing the single-year
// count of credentials the institutions reported.
export const AWARDMIX = awardmix;
// Vermont hiring with supply counted rather than modelled: VSCS people at
// the job they hold now, against the same openings Mock 1 uses.
export const MOCK2 = mock2; // Credential-level openings a VSCS program leads to, or not
export const OBS = observed; // Observed demand (postings) and supply (where VSCS people work)
export const MATCH = match; // VSCS production against what employers advertised for
export const AREAS = areas; // The 13 labor market areas: jobs, pay, postings, completions by credential tier
export const AMAP = areasMap; // Town-built SVG paths for the 21 original areas and the 13 they merge into

export const TOTJ = LC.totalJobs;

export const TIER_ORDER = [
  'No formal credential',
  'High school',
  'Sub-baccalaureate',
  "Bachelor's",
  'Graduate / professional',
];

export const SIZE_ORDER = ['Large (2,000+)', 'Medium (500-2,000)', 'Smaller (<500)'];

/**
 * The three age bands, youngest first, as the exports' eight roll up to them.
 *
 * Ordered, not categorical, so they take the sequential ramp rather than the
 * categorical series: a reader should be able to see the age gradient without
 * reading the legend. The 55+ share is the one to watch -- it is the work that has
 * to be replaced, whatever else is true of it.
 */
export const AGE_ORDER = ['u35', 'm', 'o55'];
export const AGE_LABELS = ['Under 35', '35 to 54', '55 and over'];
export const AGE_COLORS = ['--ord1', '--ord3', '--ord5'];

/** The detailed industries inside a sector, largest first. */
export function indBySector(sec) {
  return (LC.industries || []).filter((d) => d.sec === sec).sort((a, b) => b.j - a.j);
}

/** The three bands as counts, or null where the row carries no age breakdown. */
export function ageParts(row) {
  const a = row && row.age;
  if (!a) return null;
  const parts = AGE_ORDER.map((k) => ({ v: a[k] || 0 }));
  const total = parts.reduce((x, p) => x + p.v, 0);
  return total > 0 ? { parts, total, o55: (a.o55 || 0) / total } : null;
}

export {
  SERIES,
  SERIES_HEX,
  ORDINAL,
  ORDINAL_HEX,
  BRAND,
  GOOD,
  BAD,
  GOOD_HEX,
  BAD_HEX,
  rampStep,
  rampHex,
} from './brand';

export const DEFAULT_LW = LC.defaultLW;

export function lwHourly(key) {
  return LC.livingWage[key];
}

export function lwAnnual(key) {
  return LC.livingWage[key] * LC.hours;
}

export function tierRow(t) {
  return LC.tiers.filter((r) => r.t === t)[0];
}

export function cpsSubBacc() {
  return DATA.pathways
    .filter(
      (p) => p.p === 'Associate degree (sub-baccalaureate)' || p.p === 'Some college, no degree'
    )
    .reduce((a, p) => a + p.sh, 0);
}

export function cpsHsOrLess() {
  return DATA.pathways
    .filter((p) => p.p === 'High school diploma' || p.p === 'Less than high school')
    .reduce((a, p) => a + p.sh, 0);
}

/** Occupations passing the active filters. */
export function filterOcc(occ, f) {
  if (!f) return occ;
  return occ.filter((o) => {
    if (f.tiers && f.tiers.length && !f.tiers.includes(o.t)) return false;
    if (f.wage === 'above' && !(o.m && o.m >= f.lwAnnual)) return false;
    if (f.wage === 'below' && !(o.m && o.m < f.lwAnnual)) return false;
    if (f.minJobs && o.j < f.minJobs) return false;
    return true;
  });
}

/** Detailed occupations belonging to one family, for drill-down. */
/**
 * The entry credentials VSCS awards into.
 *
 * Kept in step with CRED in scripts/build_sow.py, which uses the same three to
 * compute SOW.vscs.openCred. Certificates and associate degrees land at
 * sub-baccalaureate; bachelor's and master's at their own levels.
 */
export const VSCS_TIERS = ['Sub-baccalaureate', "Bachelor's", 'Graduate / professional'];

/**
 * Annual openings per occupation group in work that asks for one of those.
 *
 * The alignment chart divides VSCS graduates by openings, and dividing by ALL of
 * an occupation group's openings asks VSCS to supply work a college is not the
 * route into: 6,065 food preparation openings a year, 4,190 in sales. Measured
 * that way the whole system reads 3.5% and five groups read as zero. Against the
 * openings that actually ask for a credential it awards the same production reads
 * 9.7%, and three of those five turn out to have no such openings at all -- which
 * is not a gap, it is a different kind of work.
 *
 * Computed once: it depends on nothing the reader can change.
 */
let credOpenCache = null;
export function credOpenByFamily() {
  if (credOpenCache) return credOpenCache;
  const by = {};
  LC.allOcc.forEach((o) => {
    if (!by[o.f]) by[o.f] = 0;
    if (VSCS_TIERS.includes(o.t)) by[o.f] += o.o || 0;
  });
  credOpenCache = by;
  return by;
}

export function occByFamily(fam) {
  return LC.allOcc.filter((o) => o.f === fam).sort((a, b) => b.j - a.j);
}

/** Detailed occupations at one credential tier, for drill-down. */
export function occByTier(tier) {
  return LC.allOcc.filter((o) => o.t === tier).sort((a, b) => b.j - a.j);
}

/**
 * Employment-weighted mean and median of a set of occupation medians. The mean is
 * the line the dot charts draw as "average"; the median is the wage that splits
 * employment in half. They differ whenever a few well-paid occupations sit far
 * above the bulk, which is the gap the dot charts exist to show.
 */
export function wageStats(occ) {
  const priced = occ.filter((o) => o.m > 0 && o.j > 0);
  if (!priced.length) return { avg: 0, med: 0, jobs: 0, n: 0 };
  const jobs = priced.reduce((a, o) => a + o.j, 0);
  const avg = priced.reduce((a, o) => a + o.m * o.j, 0) / jobs;
  const sorted = priced.slice().sort((a, b) => a.m - b.m);
  let cum = 0;
  let med = sorted[sorted.length - 1].m;
  for (const o of sorted) {
    cum += o.j;
    if (cum >= jobs / 2) {
      med = o.m;
      break;
    }
  }
  return { avg, med, jobs, n: priced.length };
}

/** Occupation records reshaped as chart dots: value is pay, size is employment. */
export function occDots(occ) {
  return occ
    .filter((o) => o.m > 0 && o.j > 0)
    .map((o) => ({ v: o.m, e: o.j, n: o.n, s: o.s, t: o.t, f: o.f, g: o.g, turn: o.turn }));
}

/** The size band an occupation falls in, matching SIZE_ORDER. */
export function sizeBand(o) {
  if (o.j >= 2000) return SIZE_ORDER[0];
  if (o.j >= 500) return SIZE_ORDER[1];
  return SIZE_ORDER[2];
}

/** Detailed occupations in one size band, for drill-down. */
export function occBySize(band) {
  return LC.allOcc.filter((o) => sizeBand(o) === band).sort((a, b) => b.j - a.j);
}

/**
 * The published vintage of a reference column, without naming the publisher. The
 * build writes "OEWS state, 2025" into the data; a chart says what the figures are
 * and when they are from, and Methods is where the source is named.
 */
function refVintage(src) {
  const year = (String(src).match(/\b(20\d\d)\b/) || [])[1];
  const scope = /national/i.test(src) ? 'national' : 'state';
  return year ? `published ${scope} wages, ${year}` : 'published wages';
}

/** A reference column built from the published wage comparison file. */
export function compareCol(label) {
  const a = COMPARE.areas.filter((x) => x.label === label)[0];
  if (!a) return null;
  return {
    label: a.label,
    sub: refVintage(a.src),
    ref: true,
    avg: a.avg,
    med: a.med,
    dots: a.dots.map((d) => ({ v: d.v, e: d.e, n: d.n, s: d.s, lo: d.lo, hi: d.hi })),
  };
}

/**
 * How many occupations at each entry credential actually hire at scale, and of those,
 * how many pay a self-sufficient wage. Counting occupations rather than jobs is the
 * point: it answers whether a credential opens a door, not how many people are already
 * through it. `minOpen` is a judgement call and is stated wherever this is shown.
 */
export function credentialFunnel(lwAnnual, minOpen = 50) {
  return TIER_ORDER.map((t) => {
    const all = LC.allOcc.filter((o) => o.t === t);
    const hiring = all.filter((o) => o.o && o.o >= minOpen);
    const paying = hiring.filter((o) => o.m && o.m >= lwAnnual);
    const tierOpen = all.reduce((a, o) => a + (o.o || 0), 0);
    const payOpen = paying.reduce((a, o) => a + o.o, 0);
    return {
      t,
      nAll: all.length,
      nHiring: hiring.length,
      nPaying: paying.length,
      open: payOpen,
      // Each level against its own total openings, not against the other levels:
      // a pass rate for the credential, so the five do not sum to 100%.
      shareOpen: tierOpen ? (payOpen / tierOpen) * 100 : null,
    };
  });
}

/**
 * TOP JOBS -- Vermont Department of Labor's "Most Promising Jobs" test, run on
 * our own projections: a median wage above $32 an hour and at least 300
 * openings over the ten years 2024-2034. `m` is the median annual wage at 2,080
 * hours; `o10` is growth plus replacement openings summed over 2024-2033, the
 * years that carry employment from 2024 to 2034. Both thresholds live here so the
 * tab, its captions and Methods quote the same numbers.
 */
export const TOP_JOBS = { hourly: 32, openings: 300, hours: 2080, from: 2024, to: 2034 };

export function topJobs() {
  return LC.allOcc
    .filter((o) => o.m && o.m / TOP_JOBS.hours > TOP_JOBS.hourly && (o.o10 || 0) >= TOP_JOBS.openings)
    .map((o) => ({ ...o, hr: o.m / TOP_JOBS.hours, oy: o.o10 / 10, g10: o.j34 - o.j24 }))
    .sort((a, b) => b.o10 - a.o10);
}
