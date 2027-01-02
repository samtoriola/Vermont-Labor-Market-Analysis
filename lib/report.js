/**
 * The canned report: findings computed from the data, not written by hand.
 *
 * WHY THIS IS A MODULE AND NOT COPY
 * ---------------------------------
 * A report travels away from the tool that made it. Nobody who reads it can
 * check a figure against the tab it came from, which means two things have to be
 * true at once: every number has to come from the same data the tabs use, and
 * no sentence may assert anything the numbers do not.
 *
 * So each finding is a rule. It reads the data for the chosen scope, works out
 * its own figures, and either fires or does not. Nothing here hard-codes a
 * figure, including the ones in the takeaways.
 *
 * HOW IT READS
 * ------------
 * The report opens with its takeaways: one plain sentence per finding, each
 * carried by the numbers that make it true. The findings under them are the
 * evidence, numbered to match, each with a short label, one small chart or
 * table, and one line of supporting arithmetic. A reader who stops after the
 * takeaways has the whole argument; a reader who goes on can check it.
 *
 * Takeaways say what the figures show, not what anyone ought to do about them.
 * Words that grade rather than measure -- best, worst, poor, healthy, failing,
 * problem, crisis -- and words that prescribe are out, and
 * scripts/check_report_language.py fails the build if one appears here.
 * Superlatives of a measured quantity are fine: "the largest group" names a row
 * in a sorted column.
 *
 * WHAT A FINDING LOOKS LIKE
 * -------------------------
 *   { id, head, take, stats[], body[], read, bars[], table{}, src }
 *
 * head  a short label for the evidence ("Where openings come from")
 * take  the takeaway: one sentence, number-led, listed at the top of the report
 * stats big figures, where the finding is carried by two or three numbers
 * body  explanatory sentences, carried on the slides only
 * read  one supporting line under the chart
 * bars  to-scale rows: { label, pct, value, color }
 * table cols/rows, already formatted
 * src   what the figures are and when they are from
 */
import { CTY, LC, SOW, TIER_ORDER, TOTJ, lwAnnual, occByFamily, topJobs, TOP_JOBS } from './data';
import { pricedPool, rollUp } from './wage';
import { fmt, money } from './format';
import L13 from '@/data/lma13.json';

export const FORMATS = [
  { id: 'brief', label: 'One-pager' },
  { id: 'slides', label: 'Slide deck' },
];

export const SCOPE_KINDS = [
  { id: 'vt', label: 'Vermont' },
  { id: 'area', label: 'A labor market area' },
  { id: 'fam', label: 'An occupation group' },
  { id: 'cip', label: 'A VSCS program' },
];

// The 13 labor market areas, as the Regions tab names them.
const AREA_N = {
  BU: 'Burlington–South Burlington', BA: 'Barre–Montpelier', LE: 'White River Junction', BR: 'Brattleboro', RU: 'Rutland',
  MW: 'Morristown–Waterbury', MI: 'Middlebury', SJ: 'St. Johnsbury', BE: 'Bennington', MA: 'Manchester', DE: 'Derby',
  SP: 'Springfield', HG: 'Highgate',
};
const OLD_N = {
  IS: 'the unassigned islands', NF: 'Northfield–Waitsfield', RA: 'Randolph', WO: 'Woodstock', NB: 'Newbury', LI: 'Littleton',
  CB: 'Colebrook', NA: 'North Adams',
};
const CRED = [
  ['cert', 'Certificate'],
  ['assoc', 'Associate'],
  ['ba', 'Bachelor’s'],
  ['grad', 'Graduate'],
];

/** The choices inside a scope kind, largest first so the useful ones are near the top. */
export function scopeOptions(kind) {
  if (kind === 'area') {
    return Object.keys(L13.lma)
      .sort((a, b) => L13.lma[b].c.all.jobs - L13.lma[a].c.all.jobs)
      .map((k) => ({ id: k, label: AREA_N[k] + ' — ' + fmt(L13.lma[k].c.all.jobs) + ' jobs' }));
  }
  if (kind === 'fam') {
    return LC.families
      .slice()
      .sort((a, b) => b.jobs - a.jobs)
      .map((r) => ({ id: r.f, label: r.f + ' — ' + fmt(r.jobs) + ' jobs' }));
  }
  if (kind === 'cip') {
    return (SOW.vscs.byCip || [])
      .filter((p) => p.c > 0)
      .map((p) => ({
        id: p.cip,
        label: p.n.replace(/\.$/, '') + ' — ' + p.c.toFixed(0) + ' completions',
      }));
  }
  return [];
}

// ---------------------------------------------------------------- helpers ---

const pc = (v, d = 1) => (v === null || v === undefined ? '—' : v.toFixed(d) + '%');
// A percent CHANGE, signed. Changes in jobs are percentages of the earlier
// figure, not percentage points; the previous report printed them as "pp".
const chg = (v, d = 1) => (v === null || v === undefined ? '—' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + '%');
// A difference between two shares, which is in points.
const pts = (v, d = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + ' points';
const one = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hr = (v) => '$' + v.toFixed(2);

/** "grew 4.2%" / "shrank 6.4%" / "held level" -- a direction and a size. */
function moved(v) {
  if (Math.abs(v) < 0.05) return 'held level';
  return (v > 0 ? 'grew ' : 'shrank ') + one(Math.abs(v)) + '%';
}

/** Difference between two figures, said without grading either of them. */
function vs(a, b, f) {
  if (Math.abs(a - b) < 0.005) return 'level with';
  return f(Math.abs(a - b)) + (a > b ? ' above' : ' below');
}

/** Share of each credential tier's jobs clearing the benchmark, in ladder order. */
function tierRows(lwKey) {
  return TIER_ORDER.map((t) => {
    const row = LC.tiers.filter((x) => x.t === t)[0];
    if (!row || !row.above) return null;
    return { t, above: row.above[lwKey], jobs: row.jobs, med: row.med };
  }).filter(Boolean);
}

/**
 * Statewide share of jobs below one household's floor, through rollUp over the
 * priced pool -- the function the Wage quality tab itself calls, so the report
 * and the tab print the same figure.
 */
const belowCache = new Map();

function stateBelow(lwKey) {
  if (belowCache.has(lwKey)) return belowCache.get(lwKey);
  const r = rollUp(pricedPool(LC.allOcc), lwAnnual(lwKey));
  const v = r ? r.below : null;
  belowCache.set(lwKey, v);
  return v;
}

/**
 * Openings a year, and how many of them are positions that did not exist before.
 *
 * Both terms are measured over one window. They were not: openings are counted
 * 2021-2025 and the jobs subtracted from them used to be g5, the projection from
 * 2025 to 2030. Subtracting a slow forecast from a fast period put the refilled
 * share at 96.8%, where pairing those openings with the growth actually recorded
 * over their own four years puts it at 80.3% -- a gap of sixteen points that was
 * an artefact of the seam, not a finding about Vermont. build.py carries both
 * series precisely because they disagree ("Vermont grew faster over the window
 * than the forecast implies"), so which one is paired with openings decides the
 * headline. o.chg is 2021-2025, the same years as openTotal, over the same
 * openYears.
 *
 * Added jobs are counted over the occupations that grew only, which is unchanged
 * and is the reason this is not the net figure: an occupation that shrinks still
 * refills positions, so its openings belong on the refilled side rather than as a
 * deduction from the added one. Netting would charge posts lost in one occupation
 * against posts created in another and report 4,584 new jobs a year where 9,635
 * were recorded.
 */
function openingSplit() {
  const open = LC.openTotal / LC.openYears;
  const added = LC.allOcc.reduce((a, o) => a + Math.max(o.chg || 0, 0), 0) / LC.openYears;
  return { open, added, held: open - added, pctAdded: (added / open) * 100 };
}

/** Openings summed over the 22 occupation groups, the denominator for group shares. */
let famOpenCache = null;

function famOpen() {
  if (famOpenCache === null) famOpenCache = LC.families.reduce((a, f) => a + (f.open || 0), 0);
  return famOpenCache;
}

const COL = { ord: ['--ord1', '--ord2', '--ord3', '--ord4', '--ord5'] };

// ------------------------------------------------- the 13 areas, summed ----

/** Totals over the 13 areas for one credential tier: the comparison every area finding uses. */
function areaTotals(cr) {
  const t = { jobs: 0, j21: 0, pay: 0, post: 0, jg: {}, pg: {}, comp: 0, cg: {} };
  Object.keys(L13.lma).forEach((k) => {
    const c = L13.lma[k].c[cr];
    t.jobs += c.jobs;
    t.j21 += c.j21;
    t.pay += c.wage * c.jobs;
    t.post += c.post;
    Object.keys(c.jg).forEach((g) => (t.jg[g] = (t.jg[g] || 0) + c.jg[g]));
    Object.keys(c.pg).forEach((g) => (t.pg[g] = (t.pg[g] || 0) + c.pg[g]));
    (c.sites || []).forEach((s) => {
      t.comp += s.tot;
      Object.keys(s.grp || {}).forEach((g) => (t.cg[g] = (t.cg[g] || 0) + s.grp[g]));
    });
  });
  t.wage = t.pay / t.jobs;
  t.chg = (t.jobs / t.j21 - 1) * 100;
  return t;
}

function areaRows() {
  return Object.keys(L13.lma).map((k) => {
    const c = L13.lma[k].c.all;
    return {
      k,
      n: AREA_N[k],
      jobs: c.jobs,
      chg: (c.jobs / c.j21 - 1) * 100,
      wage: c.wage,
      post: c.post,
      per: (c.post / c.jobs) * 100,
    };
  });
}

// ------------------------------------------------------------ Vermont ------

function vermont(lwKey) {
  const floor = lwAnnual(lwKey);
  const below = stateBelow(lwKey);
  const out = [];
  const sp = openingSplit();

  // 1. Where a year's openings come from.
  out.push({
    id: 'openings-source',
    head: 'Where a year’s openings come from',
    take:
      pc(100 - sp.pctAdded, 0) +
      ' of Vermont’s ' +
      fmt(Math.round(sp.open)) +
      ' openings a year refill jobs that already exist. ' +
      fmt(Math.round(sp.added)) +
      ' a year come from new jobs.',
    stats: [
      [fmt(Math.round(sp.open)), 'Openings a year'],
      [pc(sp.pctAdded), 'From new jobs'],
    ],
    body: [
      'Openings come from people leaving an occupation (retiring, leaving work or changing careers) and from positions that did not exist before. Both are counted over the same four years.',
    ],
    read: 'For every opening from a new job, ' + one(sp.held / sp.added) + ' come from a job that already existed.',
    bars: [
      { label: 'Refilling an existing job', pct: 100 - sp.pctAdded, value: fmt(Math.round(sp.held)) },
      { label: 'A new job', pct: sp.pctAdded, value: fmt(Math.round(sp.added)), color: '--s2' },
    ],
    src: 'Openings and job growth, 2021–2025',
  });

  // 2. Pay against the benchmark, by the credential the work asks for.
  const tr = tierRows(lwKey);
  if (tr.length > 1) {
    const first = tr[0];
    const last = tr[tr.length - 1];
    const steps = tr.slice(1).map((r, i) => ({ d: r.above - tr[i].above, from: tr[i].t, to: r.t }));
    const big = steps.slice().sort((a, b) => b.d - a.d)[0];
    const flat = Math.max(...tr.map((r) => r.above)) - Math.min(...tr.map((r) => r.above)) < 0.05;
    out.push({
      id: 'credential-ladder',
      head: 'Jobs paying at least the benchmark, by entry credential',
      take: flat
        ? pc(below) +
          ' of Vermont jobs pay below ' +
          money(floor) +
          ' a year. At this benchmark every credential level clears it on ' +
          pc(first.above, 0) +
          ' of its jobs.'
        : pc(below) +
          ' of Vermont jobs pay below ' +
          money(floor) +
          ' a year. The share that clears it runs from ' +
          pc(first.above, 0) +
          ' of jobs needing ' +
          first.t.toLowerCase() +
          ' to ' +
          pc(last.above, 0) +
          ' of jobs needing a ' +
          last.t.toLowerCase().replace(' / ', ' or ') +
          ' degree.',
      stats: [
        [pc(below), 'Of jobs below it'],
        [money(floor), 'A year, at ' + fmt(LC.hours) + ' hours'],
      ],
      body: [
        'The benchmark is ' +
          lwKey +
          ', at $' +
          LC.livingWage[lwKey].toFixed(2) +
          ' an hour. Each level is the credential a job asks for at entry, not the credential the person holding it has.',
      ],
      read: flat
        ? 'The benchmark sits below the pay of almost every job, so the levels do not differ.'
        : 'The largest jump, ' + pts(big.d) + ', comes between ' + big.from.toLowerCase() + ' and ' + big.to.toLowerCase() + '.',
      bars: tr.map((r, i) => ({
        label: r.t + ' · median ' + money(r.med),
        pct: r.above,
        value: pc(r.above, 0),
        color: COL.ord[Math.min(i, COL.ord.length - 1)],
      })),
      src: 'Share of jobs at or above ' + money(floor) + ' · MIT Living Wage Calculator 2025 · jobs, not people',
    });
  }

  // 3. Top jobs: good pay and steady hiring together.
  const tj = topJobs();
  if (tj.length) {
    const tjOpen = tj.reduce((a, o) => a + o.oy, 0);
    const allOpen = LC.allOcc.reduce((a, o) => a + (o.o10 || 0), 0) / 10;
    const lead = tj[0];
    out.push({
      id: 'top-jobs',
      head: 'Top jobs: median above $' + TOP_JOBS.hourly + ' an hour and ' + TOP_JOBS.openings + '+ openings in ten years',
      take:
        fmt(tj.length) +
        ' occupations pay a median above $' +
        TOP_JOBS.hourly +
        ' an hour and expect at least ' +
        TOP_JOBS.openings +
        ' openings over ten years. Together they offer ' +
        fmt(Math.round(tjOpen)) +
        ' openings a year, ' +
        pc((tjOpen / allOpen) * 100, 0) +
        ' of all openings.',
      body: [
        'The Vermont Department of Labor’s test for its list of top jobs, applied to projections for ' +
          TOP_JOBS.from +
          '–' +
          TOP_JOBS.to +
          '.',
      ],
      read:
        'The largest is ' +
        lead.n +
        ', with ' +
        fmt(Math.round(lead.oy)) +
        ' openings a year at a median of ' +
        hr(lead.hr) +
        ' an hour.',
      bars: tj.slice(0, 5).map((o) => ({
        label: o.n + ' · ' + hr(o.hr) + '/hr',
        pct: (o.oy / lead.oy) * 100,
        value: fmt(Math.round(o.oy)) + ' a year',
      })),
      src: 'Five with the most openings, of ' + tj.length + ' · projection ' + TOP_JOBS.from + '–' + TOP_JOBS.to,
    });
  }

  // 4. The largest groups, and which way each has moved.
  const fams = LC.families.slice().sort((a, b) => b.jobs - a.jobs);
  const top7 = fams.slice(0, 7);
  const top3 = fams.slice(0, 3);
  const up = top7.slice().sort((a, b) => b.chgPct - a.chgPct)[0];
  const down = top7.slice().sort((a, b) => a.chgPct - b.chgPct)[0];
  out.push({
    id: 'largest-groups',
    head: 'The largest occupation groups, and their change since 2021',
    take:
      'The three largest occupation groups, ' +
      top3[0].f +
      ', ' +
      top3[1].f +
      ' and ' +
      top3[2].f +
      ', hold ' +
      pc((top3.reduce((a, r) => a + r.jobs, 0) / TOTJ) * 100, 0) +
      ' of jobs. Among the seven largest, ' +
      up.f +
      ' ' +
      moved(up.chgPct) +
      ' since 2021 and ' +
      down.f +
      ' ' +
      moved(down.chgPct) +
      '.',
    body: ['Ranked by jobs in 2025. Change is the percent change in jobs since 2021.'],
    read: top3[0].f + ' is the largest at ' + fmt(top3[0].jobs) + ' jobs, ' + pc((top3[0].jobs / TOTJ) * 100) + ' of Vermont employment.',
    table: {
      cols: ['Occupation group', 'Jobs, 2025', 'Since 2021'],
      rows: fams.slice(0, 4).map((r) => [r.f, fmt(r.jobs), chg(r.chgPct)]),
    },
    src: 'Four largest of 22 groups · Lightcast 2025 against 2021',
  });

  // 5. The 13 labor market areas.
  const ar = areaRows();
  if (ar.length) {
    const byJobs = ar.slice().sort((a, b) => b.jobs - a.jobs);
    const byChg = ar.slice().sort((a, b) => b.chg - a.chg);
    const byWage = ar.slice().sort((a, b) => b.wage - a.wage);
    const fast = byChg[0];
    const slow = byChg[byChg.length - 1];
    const maxC = Math.max(...ar.map((a) => Math.abs(a.chg)));
    out.push({
      id: 'areas',
      head: 'Job change since 2021 across the 13 labor market areas',
      take:
        byJobs[0].n +
        ' holds ' +
        pc((byJobs[0].jobs / L13.stateJobs) * 100, 0) +
        ' of Vermont’s jobs. Since 2021, jobs grew fastest in ' +
        fast.n +
        ' (' +
        chg(fast.chg) +
        ')' +
        (slow.chg < 0 ? ' and fell in ' : ' and grew least in ') +
        slow.n +
        ' (' +
        chg(slow.chg) +
        ').',
      body: [
        'The Department of Labor’s 2015 labor market areas, with the eight smallest merged into a neighbour so each is large enough to show occupations.',
      ],
      read:
        'Average hourly pay runs from ' +
        hr(byWage[byWage.length - 1].wage) +
        ' in ' +
        byWage[byWage.length - 1].n +
        ' to ' +
        hr(byWage[0].wage) +
        ' in ' +
        byWage[0].n +
        '.',
      bars: byChg
        .slice(0, 5)
        .concat([slow])
        .map((a) => ({
          label: a.n + ' · ' + fmt(a.jobs) + ' jobs',
          pct: (Math.max(a.chg, 0) / maxC) * 100,
          value: chg(a.chg),
          color: a.chg < 0 ? '--ord3' : '--s1',
        })),
      src: 'Five fastest-growing areas and the slowest of 13 · CoreLMI jobs summed from census tracts, 2021 and 2025',
    });
  }

  // 6. VSCS graduates against openings.
  const V = SOW.vscs;
  const byFam = (V.byFamily || []).slice().sort((a, b) => b.linked - a.linked);
  if (byFam.length) {
    const thin = byFam.filter((x) => x.linked < 1);
    const thinOpen = thin.reduce((a, x) => a + x.open, 0);
    const lead = byFam[0];
    const per = (x) => (x.open ? one((x.linked / x.open) * 100) : '—');
    out.push({
      id: 'vscs-attribution',
      head: 'VSCS graduates per 100 openings, by occupation group',
      take:
        'VSCS’s ' +
        fmt(V.totalCompletions) +
        ' completions link most to ' +
        lead.f +
        ', ' +
        per(lead) +
        ' graduates per 100 openings. ' +
        thin.length +
        ' groups holding ' +
        pc((thinOpen / famOpen()) * 100, 0) +
        ' of Vermont’s openings link to under one graduate each.',
      body: [
        'Each program’s completions are divided across the occupations its program code links to, in proportion to Vermont employment. The figures are modelled rather than observed.',
      ],
      read: thin.length ? 'The groups with under one graduate include ' + thin.slice(0, 3).map((x) => x.f).join(', ') + '.' : null,
      table: {
        cols: ['Occupation group', 'Openings a year', 'Graduates', 'Per 100 openings'],
        ends: true,
        rows: byFam
          .slice(0, 3)
          .concat(thin.slice(0, 1))
          .map((x) => [x.f, fmt(x.open), one(x.linked), per(x)]),
      },
      src: 'Three most-linked groups and one linked to under one graduate · completions 2024 · modelled allocation',
    });
  }

  return out;
}

// ---------------------------------------------------- one labor market area --

function area(k) {
  const A = L13.lma[k];
  if (!A) return [];
  const name = AREA_N[k];
  const a = A.c.all;
  const st = areaTotals('all');
  const out = [];
  const aChg = (a.jobs / a.j21 - 1) * 100;
  const inc = (A.parts || []).filter((p) => p !== k).map((p) => OLD_N[p] || p);

  // 1. Size and growth.
  out.push({
    id: 'area-size',
    head: 'Size and growth',
    take:
      name +
      ' holds ' +
      fmt(a.jobs) +
      ' jobs, ' +
      pc((a.jobs / L13.stateJobs) * 100) +
      ' of Vermont’s. Jobs ' +
      moved(aChg) +
      ' since 2021, against ' +
      chg(st.chg) +
      ' across the 13 areas.',
    stats: [
      [fmt(a.jobs), 'Jobs, 2025'],
      [chg(aChg), 'Since 2021'],
      [fmt(A.pop), 'Residents, 2020'],
    ],
    body: ['Jobs are CoreLMI wage and salary jobs summed from the area’s census tracts.'],
    read: A.towns + ' towns' + (inc.length ? ', including the former ' + inc.join(', ') + ' area' + (inc.length > 1 ? 's' : '') : '') + '.',
    src: 'CoreLMI jobs, 2021 and 2025 · Census 2020 population',
  });

  // 2. Pay, by the credential the work asks for.
  const NEEDS = { cert: 'a certificate', assoc: 'an associate degree', ba: 'a bachelor’s degree', grad: 'a graduate degree' };
  const tiers = CRED.map(([c, l]) => ({ c, l, w: A.c[c].wage, j: A.c[c].jobs })).filter((r) => r.j > 0);
  const maxW = Math.max(...tiers.map((r) => r.w), a.wage);
  out.push({
    id: 'area-pay',
    head: 'Average hourly pay, by entry credential',
    take:
      'Average hourly pay is ' +
      hr(a.wage) +
      ', ' +
      vs(a.wage, st.wage, (d) => '$' + d.toFixed(2)) +
      ' the 13-area average of ' +
      hr(st.wage) +
      '.' +
      (tiers.length > 1
        ? ' It runs from ' +
          hr(tiers[0].w) +
          ' in jobs needing ' +
          NEEDS[tiers[0].c] +
          ' to ' +
          hr(tiers[tiers.length - 1].w) +
          ' in jobs needing ' +
          NEEDS[tiers[tiers.length - 1].c] +
          '.'
        : ''),
    body: ['CoreLMI average hourly earnings, each occupation at its county figure, weighted by the area’s own jobs.'],
    read: null,
    bars: [{ label: 'All jobs', pct: (a.wage / maxW) * 100, value: hr(a.wage), color: '--ord3' }].concat(
      tiers.map((r, i) => ({
        label: r.l + ' · ' + fmt(r.j) + ' jobs',
        pct: (r.w / maxW) * 100,
        value: hr(r.w),
        color: COL.ord[Math.min(i + 1, COL.ord.length - 1)],
      }))
    ),
    src: 'CoreLMI average hourly earnings, 2025 · credential is the typical entry education (BLS)',
  });

  // 3. Postings.
  const per = (a.post / a.jobs) * 100;
  const stPer = (st.post / st.jobs) * 100;
  const pgs = Object.keys(a.pg).sort((x, y) => a.pg[y] - a.pg[x]);
  const totPg = pgs.reduce((s, g) => s + a.pg[g], 0);
  out.push({
    id: 'area-postings',
    head: 'Job postings in 2025, by occupation group',
    take:
      'Employers posted ' +
      fmt(a.post) +
      ' jobs here in 2025, ' +
      Math.round(per) +
      ' for every 100 jobs, against ' +
      Math.round(stPer) +
      ' across the 13 areas. Of the six occupation groups tracked here, ' +
      pgs[0].toLowerCase() +
      ' drew the most, ' +
      pc((a.pg[pgs[0]] / a.post) * 100, 0) +
      ' of postings.',
    body: ['Strada’s autocoded job postings, matched to the area by town. Remote postings and postings with no city are left out of every area.'],
    read:
      k === 'BA'
        ? 'Montpelier collects many postings that name only “Vermont” as their location, so this area’s count runs high.'
        : null,
    bars: pgs.slice(0, 4).map((g) => ({
      label: g,
      pct: (a.pg[g] / a.pg[pgs[0]]) * 100,
      value: fmt(a.pg[g]),
    })),
    src: 'Postings in the four largest of six groups' + (totPg < a.post ? '; the rest are in other groups' : '') + ' · Strada autocoded postings, 2025',
  });

  // 4. Jobs against completions.
  const comp = (a.sites || []).reduce((s, x) => s + x.tot, 0);
  const cg = {};
  (a.sites || []).forEach((s) => Object.keys(s.grp || {}).forEach((g) => (cg[g] = (cg[g] || 0) + s.grp[g])));
  const jTot = a.jobs;
  const groups = Object.keys(a.jg).sort((x, y) => a.jg[y] - a.jg[x]);
  if (comp > 0) {
    const gap = groups
      .map((g) => ({ g, j: (a.jg[g] / jTot) * 100, c: ((cg[g] || 0) / comp) * 100 }))
      .sort((x, y) => y.j - y.c - (x.j - x.c))[0];
    out.push({
      id: 'area-supply',
      head: 'Share of jobs against share of local completions',
      take:
        'Colleges here reported ' +
        fmt(comp) +
        ' completions in 2024. The widest gap is in ' +
        gap.g.toLowerCase() +
        ': ' +
        pc(gap.j, 0) +
        ' of the area’s jobs, ' +
        pc(gap.c, 0) +
        ' of its completions.',
      body: ['Programs are grouped by their two-digit program family. Completions in other fields make up the rest.'],
      read: 'Reporting institutions: ' + a.sites.map((s) => s.n).join(', ') + '.',
      table: {
        cols: ['Occupation group', 'Share of jobs', 'Share of completions'],
        rows: groups.slice(0, 4).map((g) => [g, pc((a.jg[g] / jTot) * 100, 0), pc(((cg[g] || 0) / comp) * 100, 0)]),
      },
      src: 'Four largest of six groups by jobs · IPEDS completions 2024, first major, at the institution’s address',
    });
  } else {
    out.push({
      id: 'area-supply',
      head: 'Local completions',
      take:
        'No college in ' +
        name +
        ' reports completions to IPEDS, so its ' +
        fmt(a.jobs) +
        ' jobs draw on graduates trained elsewhere or at campuses that report from another town.',
      body: ['Vermont State University and the Community College of Vermont each report as one institution, from Randolph and Montpelier.'],
      read: null,
      src: 'IPEDS completions 2024, at the institution’s address',
    });
  }

  // 5. The largest occupations.
  const tops = a.top || [];
  if (tops.length) {
    const sum = tops.reduce((s, o) => s + o.j, 0);
    out.push({
      id: 'area-top',
      head: 'The largest occupations',
      take:
        'The largest occupation is ' +
        tops[0].t +
        ', with ' +
        fmt(tops[0].j) +
        ' jobs. The ' +
        (['', 'one', 'two', 'three', 'four', 'five'][tops.length] || tops.length) +
        ' largest hold ' +
        pc((sum / a.jobs) * 100, 0) +
        ' of the area’s jobs.',
      body: [],
      read: null,
      table: {
        cols: ['Occupation', 'Jobs, 2025'],
        rows: tops.slice(0, 4).map((o) => [o.t, fmt(o.j)]),
      },
      src: 'Four largest occupations · CoreLMI, 2025',
    });
  }

  return out;
}

// ------------------------------------------------- one occupation group ----

function family(name, lwKey) {
  const row = LC.families.filter((x) => x.f === name)[0];
  if (!row) return [];
  const floor = lwAnnual(lwKey);
  const occ = occByFamily(name);
  const roll = rollUp(occ, floor);
  const out = [];

  out.push({
    id: 'family-size',
    head: 'Size, openings and change',
    take:
      name +
      ' holds ' +
      fmt(row.jobs) +
      ' jobs, ' +
      pc((row.jobs / TOTJ) * 100) +
      ' of Vermont’s, and offers ' +
      fmt(row.open) +
      ' openings a year, ' +
      pc((row.open / famOpen()) * 100) +
      ' of the state’s.',
    stats: [
      [fmt(row.jobs), 'Jobs'],
      [fmt(row.open), 'Openings a year'],
      [money(row.med), 'Median pay'],
    ],
    body: ['The group covers ' + fmt(row.nocc) + ' occupations.'],
    read: 'Jobs ' + moved(row.chgPct) + ' since 2021; the projection to 2030 is ' + chg(row.g5pct) + '.',
    src: 'Lightcast 2025 · openings 2021–2025 · projection to 2030',
  });

  if (roll) {
    const state = stateBelow(lwKey);
    out.push({
      id: 'family-pay',
      head: 'Jobs paying below the benchmark',
      take:
        pc(roll.below) +
        ' of its jobs (' +
        fmt(roll.belowN) +
        ') pay below ' +
        money(floor) +
        ' a year, against ' +
        pc(state) +
        ' across Vermont.',
      body: [
        'Read off each occupation’s own pay distribution and weighted by employment, over the ' +
          roll.nocc +
          ' occupations in this group that carry one.',
      ],
      read: 'Median pay in the group is ' + money(row.med) + '.',
      bars: [
        { label: name, pct: roll.below, value: pc(roll.below) },
        { label: 'Vermont, all occupations', pct: state, value: pc(state), color: '--ord3' },
      ],
      src: 'Pay distributions 2025 · MIT Living Wage Calculator 2025',
    });
  }

  if (row.turn !== null && row.turn !== undefined) {
    const all = LC.families.filter((x) => x.turn !== null && x.turn !== undefined);
    const rank = all.filter((x) => x.turn > row.turn).length + 1;
    out.push({
      id: 'family-replacement',
      head: 'Positions refilled each year',
      take:
        'About ' +
        fmt(Math.round((row.jobs * row.turn) / 100)) +
        ' positions a year are refilled as people leave, ' +
        pc(row.turn) +
        ' of its jobs, the ' +
        (rank === 1 ? 'highest' : rank + (rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th') + '-highest') +
        ' rate of ' +
        all.length +
        ' groups.',
      stats: [
        [pc(row.turn), 'Replaced a year'],
        [rank + ' of ' + all.length, 'From the highest rate'],
      ],
      body: ['Replacements are people leaving the occupation: retiring, leaving work or changing careers.'],
      read: 'The statewide rate across all groups is ' + pc(LC.repPct) + '.',
      src: 'Replacements a year as a share of the group’s jobs, 2021–2025',
    });
  }

  const share = (CTY.state.share || {})[name];
  if (share !== undefined) {
    const local = CTY.counties
      .map((c) => ({ c: c.c, v: (c.mix || {})[name], emp: c.emp }))
      .filter((x) => x.v !== undefined)
      .sort((a, b) => b.v - a.v);
    out.push({
      id: 'family-geography',
      head: 'Counties where the group is the largest share of local jobs',
      take:
        local[0].c +
        ' County has the highest local share: ' +
        pc(local[0].v) +
        ' of its jobs are in this group, against ' +
        pc(share) +
        ' statewide.',
      body: ['Each figure is the group’s share of that county’s jobs.'],
      read: null,
      bars: local
        .slice(0, 3)
        .map((x) => ({ label: x.c + ' · ' + fmt(x.emp) + ' jobs', pct: x.v, value: pc(x.v) }))
        .concat([{ label: 'Vermont', pct: share, value: pc(share), color: '--ord3' }]),
      src: 'Three highest of 14 counties · Lightcast county occupational mix, 2025',
    });
  }

  const v = (SOW.vscs.byFamily || []).filter((x) => x.f === name)[0];
  if (v) {
    // Per opening against the group's own openings (row.open), the figure the
    // first takeaway quotes, so the two sentences agree.
    const per = row.open ? one((v.linked / row.open) * 100) : '—';
    out.push({
      id: 'family-vscs',
      head: 'VSCS graduates linked to the group',
      take:
        'VSCS completions link ' +
        one(v.linked) +
        ' graduates a year to this group, ' +
        per +
        ' for every 100 of its ' +
        fmt(row.open) +
        ' openings.',
      stats: [
        [one(v.linked), 'Graduates linked'],
        [fmt(row.open), 'Openings a year'],
        [per, 'Per 100 openings'],
      ],
      body: [
        'Each program’s completions are divided across the occupations its program code links to, in proportion to Vermont employment. The figures are modelled rather than observed.',
      ],
      read: null,
      src: 'Completions 2024 · program-to-occupation crosswalk · modelled allocation',
    });
  }

  return out;
}

// ------------------------------------------------------- one program -------

function program(cip) {
  const p = (SOW.vscs.byCip || []).filter((x) => x.cip === cip)[0];
  if (!p) return [];
  const name = p.n.replace(/\.$/, '');
  const out = [];
  const awards = Object.keys(p.awards || {}).sort((a, b) => p.awards[b] - p.awards[a]);

  out.push({
    id: 'program-size',
    head: 'Completions by award level',
    take:
      name +
      ' recorded ' +
      p.c.toFixed(0) +
      ' completions in 2024' +
      (awards.length
        ? ', ' + pc((p.awards[awards[0]] / p.c) * 100, 0) + ' of them at the ' + awards[0].toLowerCase() + ' level.'
        : '.'),
    stats: [
      [p.c.toFixed(0), 'Completions'],
      [String(p.nsoc), 'Linked occupations'],
    ],
    body: [
      'Awarded by ' +
        (p.inst || []).join(' and ') +
        '. ' +
        (p.nsoc
          ? 'The crosswalk links it to ' + p.nsoc + ' occupations that exist in Vermont.'
          : 'The crosswalk links it to no occupation recorded in Vermont.'),
    ],
    read: 'Awarded by ' + (p.inst || []).join(' and ') + '.',
    table: awards.length
      ? {
          cols: ['Award level', 'Completions', 'Share'],
          rows: awards.slice(0, 4).map((a) => [a, p.awards[a].toFixed(0), pc((p.awards[a] / p.c) * 100, 0)]),
        }
      : null,
    src: 'Federal completions data, 2024 · first majors only',
  });

  const mix = p.tierMix || {};
  const tiers = TIER_ORDER.filter((t) => mix[t]);
  if (tiers.length) {
    const placed = tiers.reduce((a, t) => a + mix[t], 0);
    const lead = tiers.slice().sort((a, b) => mix[b] - mix[a])[0];
    out.push({
      id: 'program-tiers',
      head: 'Entry credential of the jobs graduates lead to',
      take:
        tiers.length === 1
          ? 'All its linked graduates go to occupations entered at the ' + lead.toLowerCase() + ' level.'
          : 'Its graduates link to occupations entered at ' +
            tiers.length +
            ' credential levels; the most common is ' +
            lead.toLowerCase() +
            ', ' +
            pc((mix[lead] / placed) * 100, 0) +
            ' of linked graduates.',
      body: [
        'These are the credentials the work asks for at entry, not the award the program grants. A program can feed occupations entered at a different level than it awards.',
      ],
      read: null,
      bars: tiers.map((t, i) => ({
        label: t,
        pct: (mix[t] / placed) * 100,
        value: pc((mix[t] / placed) * 100, 0),
        color: COL.ord[Math.min(i + 1, COL.ord.length - 1)],
      })),
      src: 'Program-to-occupation crosswalk · entry credential per occupation · modelled allocation',
    });
  }

  const fams = (p.fams || []).slice();
  if (fams.length) {
    const open = fams.map((f) => {
      const v = (SOW.vscs.byFamily || []).filter((x) => x.f === f.f)[0];
      return { ...f, open: v ? v.open : null };
    });
    open.sort((a, b) => b.linked - a.linked);
    const totOpen = open.reduce((a, x) => a + (x.open || 0), 0);
    out.push({
      id: 'program-demand',
      head: 'Occupation groups the program feeds',
      take:
        'The occupation groups it feeds offer ' +
        fmt(totOpen) +
        ' openings a year, ' +
        pc((totOpen / famOpen()) * 100, 0) +
        ' of Vermont’s. The largest link is ' +
        open[0].f +
        '.',
      body: ['Graduates linked to each group, against the openings those groups carry a year.'],
      read: null,
      table: {
        cols: ['Occupation group', 'Graduates linked', 'Openings a year'],
        rows: open.slice(0, 4).map((x) => [x.f, one(x.linked), x.open === null ? '—' : fmt(x.open)]),
      },
      src: 'Program-to-occupation crosswalk · openings 2021–2025',
    });
  }

  return out;
}

// ----------------------------------------------------------- the report ----

/**
 * Build the report for one scope and one benchmark. A finding that cannot be
 * computed for this scope is simply absent, so the report is as long as the data
 * supports and no longer.
 */
export function buildReport(kind, pick, lwKey) {
  let findings = [];
  let title = 'Vermont';
  let sub = 'Statewide';
  let strip = [];
  let usesBenchmark = true;

  if (kind === 'area' && pick && L13.lma[pick]) {
    findings = area(pick);
    title = AREA_N[pick];
    sub = 'One of 13 labor market areas';
    usesBenchmark = false;
    const a = L13.lma[pick].c.all;
    strip = [
      [fmt(a.jobs), 'Jobs, 2025'],
      [chg((a.jobs / a.j21 - 1) * 100), 'Since 2021'],
      [hr(a.wage), 'Average hourly pay'],
      [fmt(a.post), 'Job postings, 2025'],
    ];
  } else if (kind === 'fam' && pick) {
    findings = family(pick, lwKey);
    title = pick;
    sub = 'One of 22 occupation groups';
    const r = LC.families.filter((x) => x.f === pick)[0];
    if (r) {
      strip = [
        [fmt(r.jobs), 'Jobs'],
        [fmt(r.open), 'Openings a year'],
        [money(r.med), 'Median pay'],
        [pc(r.above ? r.above[lwKey] : null), 'Clearing the benchmark'],
      ];
    }
  } else if (kind === 'cip' && pick) {
    const p = (SOW.vscs.byCip || []).filter((x) => x.cip === pick)[0];
    findings = program(pick);
    title = p ? p.n.replace(/\.$/, '') : pick;
    sub = 'One VSCS program';
    usesBenchmark = false;
    if (p) {
      strip = [
        [p.c.toFixed(0), 'Completions, 2024'],
        [String(p.nsoc), 'Linked occupations'],
        [one(p.linked), 'Graduates linked'],
        [String((p.tiers || []).length), 'Entry credentials reached'],
      ];
    }
  } else {
    findings = vermont(lwKey);
    strip = [
      [fmt(TOTJ), 'Jobs, 2025'],
      [fmt(Math.round(openingSplit().open)), 'Openings a year'],
      [pc(stateBelow(lwKey)), 'Of jobs below the benchmark'],
      [fmt(SOW.vscs.totalCompletions), 'VSCS completions, 2024'],
    ];
  }

  return {
    title,
    sub,
    strip,
    benchmark: lwKey,
    usesBenchmark,
    floor: lwAnnual(lwKey),
    hourly: LC.livingWage[lwKey],
    findings,
    takeaways: findings.map((f) => f.take || f.head),
    standfirst: usesBenchmark
      ? 'Pay is measured against ' + lwKey + ', ' + money(lwAnnual(lwKey)) + ' a year. Every figure comes from the same data the dashboard shows.'
      : 'Every figure comes from the same data the dashboard shows.',
  };
}

/** The rules every figure in the report depends on, carried with it. */
export const CAVEATS = [
  'Figures count jobs, not people: a person holding two jobs is counted twice.',
  'Graduate links are modelled: each program’s completions are divided across the occupations its program code leads to, in proportion to Vermont employment.',
];

/** Where the figures come from, grouped by what each source supplies. */
export const SOURCES = [
  ['Jobs, pay and openings', 'Lightcast CoreLMI, 2025'],
  ['Job postings', 'Strada autocoded job postings, 2025'],
  ['Cost of living', 'MIT Living Wage Calculator, 2025'],
  ['Graduates', 'IPEDS completions, 2024'],
  ['Areas and population', 'Vermont Department of Labor; U.S. Census Bureau'],
];
