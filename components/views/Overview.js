'use client';

import { LC, PCT, TIER_ORDER, TOTJ, lwAnnual, occByFamily } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { Panel, Legend, PickerPair, Tiles, LwPicker } from '../ui';
import { RankedBars } from '../charts';
import { useDrill, occDrill } from '../Drill';
import { Split, occDetail } from '../Detail';
import { pricedPool, rollUp, rollUpBy } from '@/lib/wage';
import { marketShape } from '@/lib/insight';

/**
 * One chart that is the Vermont labour market.
 *
 * The Overview used to carry ten figures across two tile rows and one chart,
 * which is a lot of reading and no argument. It is the only page that has to
 * work for someone who will not click anything else, and a grid of headline
 * numbers does not tell that reader what the analysis found.
 *
 * So: every occupation group on one chart, as long as it is big and with as
 * much of it inked as pays below a living wage. Two measures in one mark --
 * the whole bar for scale, the filled part for how much of that work pays
 * below the benchmark -- which is the only way the state fits on one screen
 * without the reader doing the joining themselves. Office & Admin Support and
 * Food Preparation are nearly the same size and fill to opposite extents, and
 * that contrast is the finding.
 *
 * WHY NOT A RAMP
 * It was five Ocean tints, --ovr1 to --ovr5, and the steps were too close to
 * read: 4.5-5.9 dE2000 to normal vision and 2.1-2.6 simulated dichromatic,
 * where about 5 is the threshold for telling two patches apart side by side.
 * The bands also fell away from the data. Sorted, the twenty-two shares run
 * 2, 2, 3, 3, 5, 7, 10, 24, 24, 29 ... and the widest gap in the whole series,
 * the fourteen points between 10% and 24%, sat INSIDE one band and so drew as
 * no difference at all, while 7% and 10% drew as two.
 *
 * A length fixes that, because the eye reads a length far more accurately than
 * a shade, and because every bar starts at the same x so the short ones are
 * still comparable down the column. The alternative tried first -- one bar
 * with a rule marking the cut -- was rejected on a mock: at 3% the rule lands
 * about six pixels from the bar's own edge and reads as a border, so it failed
 * in exactly the band that prompted the change.
 *
 * STILL NOT RED
 * Ember would be the semantic choice for below-a-living-wage and is still the
 * wrong one here, for the reason Q2.js records: a bar that is 87% red reads as
 * an alarm rather than a measurement. Ocean against the --track remainder is
 * the pairing Q2 settled on for this same question.
 *
 * WHAT IT COSTS
 * The remainder is now --track rather than a tint of the series colour, so a
 * group whose work nearly all pays enough -- Legal, Architecture & Engineering
 * -- carries less ink on the page than it did. Its length is unchanged and its
 * figures are printed; what it loses is weight in a glance.
 *
 * WHAT LEFT
 * The jobs-require-against-workers-hold chart and the four labour-force tiles.
 * The first is the only panel that deliberately crosses units and is worth
 * putting back somewhere; it is a one-line restore.
 */

// Two parts, not five bands. The filled part is the measure; the remainder is
// the rest of the group's work, in the house track colour rather than a sixth
// shade of the same hue.
const PARTS = [
  { color: '--s1', label: 'Pays below a living wage' },
  { color: '--track', label: 'At or above it' },
];

// Narrowing to a tier asks a different question of the same chart: not "how much
// of this group's work pays enough" but "how much of the work it enters people
// into at this credential does". The roll-up happens after the filter for that
// reason, and the caption changes with it.
const CREDS = [{ id: 'all', label: 'All credentials' }].concat(
  TIER_ORDER.map((t) => ({ id: t, label: t }))
);

// The table could always sort by any column. The chart could only rank by size,
// which is the one measure on it that is not the finding.
const SORTS = [
  { id: 'jobs', label: 'Jobs' },
  { id: 'below', label: 'Share below' },
];

export default function Overview({ lw, setLw }) {
  const LWA = lwAnnual(lw);
  const { open } = useDrill();

  // Only occupations carrying a usable pay ladder can be shaded at all, so the
  // bars are drawn over the priced pool and the source line says how much of the
  // state that is.
  const pool = pricedPool(LC.allOcc);
  const head = rollUp(pool, LWA);

  const tiles = [
    ['Jobs', fmt(TOTJ), `across ${fmt(LC.allOcc.length)} occupations`],
    ['The typical job pays', money(PCT.statewide.p50), `living wage ${money(LWA)}`],
    [
      'Pay below it',
      head ? head.below.toFixed(0) + '%' : '—',
      head ? `${fmt(head.belowN)} jobs` : '',
    ],
  ];

  const groupDrill = (r) =>
    open(
      occDrill({
        label: 'Occupation group',
        title: r.f,
        cap: 'Every occupation in this group, largest first.',
        occ: occByFamily(r.f),
        lwAnnual: LWA,
      })
    );

  // What the pane beside the chart shows: the three figures the bar encodes,
  // then the largest occupations inside the group, then the way through to the
  // whole table. The same shape Employment opens, because it is the same click.
  //
  // The list is every occupation in the group, not only the priced ones the bar
  // was drawn over -- the pane answers "what work is this", and an occupation
  // without a published pay ladder is still part of the answer.
  const groupDetail = (r) =>
    occDetail({
      label: 'Occupation group',
      title: r.f,
      occ: occByFamily(r.f),
      lwAnnual: LWA,
      stats: [
        [fmt(r.jobs), 'Jobs today'],
        [r.below.toFixed(0) + '%', 'Below a living wage'],
        [fmt(r.belowN), 'Jobs short'],
      ],
      onMore: () => groupDrill(r),
    });

  // The bar is the jobs paying below the benchmark; the backdrop behind it is
  // the whole group. So the ink is the finding and the full length is still the
  // scale, and the share is the ratio between them rather than a shade.
  const bar = (r, select, active) => ({
    label: r.f,
    value: r.belowN,
    backdrop: r.jobs,
    right: fmt(r.jobs),
    right2: r.below.toFixed(0) + '%',
    onClick: () => select(r.f),
    active: active === r.f,
    big: [[r.below.toFixed(1) + '%', 'Below the benchmark']],
    extra: [
      ['Jobs below it', fmt(r.belowN)],
      ['At or above it', fmt(r.jobs - r.belowN)],
      ['Share of all Vermont jobs', ((r.jobs / TOTJ) * 100).toFixed(1) + '%'],
      ['Occupations', fmt(r.nocc)],
      ...(r.worst
        ? [['Most jobs short', `${r.worst.o.n} (${fmt(Math.round(r.worst.n))})`]]
        : []),
    ],
  });

  return (
    <>
      <Tiles items={tiles} />

      <LwPicker value={lw} onChange={setLw} />

      <PickerPair id="ov-rows" aLabel="Credential" a={CREDS} bLabel="Sort by" b={SORTS}>
        {(tier, sort) => {
          const sub = tier === 'all' ? pool : pool.filter((o) => o.t === tier);
          const subHead = rollUp(sub, LWA);
          const groups = rollUpBy(sub, (o) => o.f, LWA).sort((a, b) =>
            sort === 'below' ? b.below - a.below : b.jobs - a.jobs
          );
          const scope = tier === 'all' ? '' : ` entered at ${tier.toLowerCase()}`;
          return (
      <Panel
        title="What Vermont does for a living, and how much of it pays enough"
        note={marketShape(groups, subHead ? subHead.jobs : TOTJ)}
        cap={`The whole bar is jobs${scope}. The filled part is the jobs${scope} paying below a living wage for ${lw}, read off each occupation’s own pay distribution rather than from its median. Click any bar for the occupations inside it.`}
        src={`Vermont occupation data, 2025 · ${fmt(subHead ? subHead.jobs : 0)} jobs with a published pay distribution${scope} · benchmark ${money(LWA)} a year (${lw})`}
        data={{
          cols: [
            { k: 'f', label: 'Occupation group', kind: 'text', get: (r) => r.f },
            { k: 'jobs', label: 'Jobs', kind: 'num', get: (r) => r.jobs },
            {
              k: 'share',
              label: 'Share of all jobs',
              kind: 'rate',
              get: (r) => (r.jobs / TOTJ) * 100,
            },
            { k: 'below', label: 'Share below the benchmark', kind: 'rate', get: (r) => r.below },
            { k: 'belowN', label: 'Jobs below it', kind: 'num', get: (r) => r.belowN },
            { k: 'nocc', label: 'Occupations', kind: 'num', get: (r) => r.nocc },
          ],
          rows: groups,
          label: 'vermont-at-a-glance',
          initialSort: { k: sort === 'below' ? 'below' : 'jobs', dir: -1 },
          unit: 'occupation groups',
        }}
      >
        <Legend
          labels={PARTS.map((b) => b.label)}
          colors={PARTS.map((b) => b.color)}
        />
        <Split items={groups} keyOf={(r) => r.f} detail={groupDetail}>
          {(select, active, width) => (
            <RankedBars
              rows={groups.map((r) => bar(r, select, active))}
              opts={{
                width,
                // The filled length is the second measure here, so a chosen
                // bar must not fade the other twenty-one out of comparison.
                keepFill: true,
                labelWidth: 206,
                valueLabel: 'Jobs paying below the benchmark',
                valueHead: 'BELOW',
                rightHead: 'JOBS',
                rightHead2: 'SHARE',
                clickHint: 'Click for the occupations inside it',
                aria:
                  'Vermont employment by occupation group, with the part paying below a living wage filled in',
              }}
            />
          )}
        </Split>
      </Panel>
          );
        }}
      </PickerPair>
    </>
  );
}
