'use client';

import { SOW, SERIES, lwAnnual, occByFamily, credOpenByFamily, VSCS_TIERS } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { awardCols } from '@/lib/tables';
import { Callout, HowTo, LwPicker, Panel, Picker, Ranked, VHead, N } from '../ui';
import { useDrill, occDrill } from '../Drill';
import { Split, occDetail } from '../Detail';
import { RankedBars } from '../charts';
import DataTable from '../DataTable';
import Sections from '../Sections';
import Reach from './Reach'; // eslint-disable-line no-unused-vars -- section hidden below
import GradMock from './GradMock'; // eslint-disable-line no-unused-vars -- section hidden below
import Observed from './Observed'; // eslint-disable-line no-unused-vars -- section hidden below
import AwardsAds from './AwardsAds'; // eslint-disable-line no-unused-vars -- section hidden below
import FieldsAds from './FieldsAds'; // eslint-disable-line no-unused-vars -- section hidden below
import AwardMix from './AwardMix';
import Mock1 from './Mock1';
import Mock2 from './Mock2';
import { awardMix, credGap } from '@/lib/insight';

// Callout and N below are used only by the section(s) hidden further down. Kept
// imported so restoring one stays a single edit.

export default function Q6({ lw, setLw, section }) {
  const LWA = lwAnnual(lw);
  const { open } = useDrill();
  const V = SOW.vscs;

  /**
    * WHICH OPENINGS VSCS IS MEASURED AGAINST
    * ---------------------------------------
    * Not all of them. Dividing a group's graduates by every opening it has asks
    * VSCS to supply work a college is not the route into -- 6,065 food preparation
    * openings a year, 4,190 in sales -- and the chart then reads 3.5% overall with
    * five groups at zero. Against the openings whose entry credential is one VSCS
    * awards, the same production reads 9.7%, and three of those five turn out to
    * have no such openings at all.
    *
    * This is not a new measure. scripts/build_sow.py computes the total and its
    * own comment says why: "comparing VSCS output to ALL openings understates
    * alignment". It reaches the app as SOW.vscs.openCred and the chart had never
    * used it. All this does is split it by occupation group.
    */
  // Degree type, where the data has it. byAwardFamily drops anything under
  // 0.05 of a graduate, so a group can have a total with no mix behind it;
  // every caller treats that as "not broken down" rather than as zero.
  const AWARDS = V.awardOrder || [];
  const awardMix = (f) => (V.byAwardFamily || {})[f] || null;
  const awardRows = (f) => {
    const m = awardMix(f);
    return m ? AWARDS.filter((a) => m[a]).map((a) => [a, m[a].toFixed(1)]) : [];
  };

  // The award level most of a group's attributed graduates come out of. One
  // stat rather than six: the pane is for a glance and the full mix is on the
  // hover and in the table.
  const topAward = (f) => {
    const m = awardMix(f);
    if (!m) return [];
    const best = AWARDS.filter((a) => m[a]).sort((a, b) => m[b] - m[a])[0];
    return best ? [[m[best].toFixed(1), 'Most from ' + best.toLowerCase()]] : [];
  };

  const CRED_OPEN = credOpenByFamily();
  const famRows = V.byFamily.map((r) => ({
    ...r,
    // Left unrounded: rounding every group before summing them put the read-out's
    // total a job above the caption's, and two totals for one thing on one panel
    // reads as an error. Rounded once, at the point each is printed.
    openCred: CRED_OPEN[r.f] || 0,
    openAll: r.open,
  }));
  const CRED_TOTAL = famRows.reduce((a, r) => a + r.openCred, 0);
  const famShare = (r) => (r.openCred ? (r.linked / r.openCred) * 100 : null);

  // A ratio needs a base worth dividing by. Lightcast models openings to a
  // fraction, so "greater than zero" is not a test: food preparation carries 0.3
  // credential-requiring openings a year across 6,065 openings, and on a bare
  // > 0 test it joined Sales and Legal on the chart as though it were the same
  // kind of finding. Ten a year is the floor the dashboard already uses for a
  // rate -- see "Rates need a real base" on Methods -- and it separates food
  // preparation at 0.3 from farming at 11.8, which is the next one up.
  const MIN_CRED_OPEN = 10;
  const famAlign = famRows
    .filter((r) => r.openCred >= MIN_CRED_OPEN)
    .sort((a, b) => (famShare(b) || 0) - (famShare(a) || 0));
  const noCred = famRows
    .filter((r) => r.openCred < MIN_CRED_OPEN)
    .sort((a, b) => b.openAll - a.openAll);

  const famDrill = (r) =>
    open(
      occDrill({
        label: 'Occupation group',
        title: r.f,
        cap: 'The occupations in this group, and the graduates spread across them.',
        occ: occByFamily(r.f),
        lwAnnual: LWA,
        extraStats: [
          ['Openings asking for a VSCS credential', fmt(r.openCred)],
          ['All openings a year', fmt(r.openAll)],
          ['Graduates attributed', r.linked.toFixed(1)],
          [
            'Graduates as % of the openings that ask',
            famShare(r) === null ? '—' : famShare(r).toFixed(1) + '%',
          ],
        ],
      })
    );

  // What the pane shows for an occupation group on this tab: the alignment figures
  // first, because that is the question the chart asked.
  const famDetail = (r) =>
    occDetail({
      label: 'Occupation group',
      title: r.f,
      occ: occByFamily(r.f),
      lwAnnual: LWA,
      stats: [
        [famShare(r) === null ? '—' : famShare(r).toFixed(0) + '%', 'Of the openings that ask'],
        [fmt(r.openCred), 'Openings asking'],
        // Was 'Graduates', which is the one place on this tab a reader could
        // take the figure for a headcount. It is an allocation, like every
        // other `linked` here, and the tooltip and the table both say so.
        [r.linked.toFixed(1), 'Graduates attributed'],
        ...topAward(r.f),
      ],
      onMore: () => famDrill(r),
    });

  // Both ends of the linked-completion ratio in one sortable table. `under` is the
  // lowest ratios among occupations paying above the living wage; `over` the highest
  // overall, so the two can overlap and are de-duplicated on SOC.
  const ratioRows = V.under.concat(
    V.over.filter((r) => !V.under.some((u) => u.soc === r.soc))
  );
  // Two grains of one question -- where does production line up with demand --
  // which were two sections. The chart answers it for the 22 occupation groups; the
  // table answers it occupation by occupation, which is where a program sits.
  const LEVELS = [
    { id: 'family', label: 'By occupation group' },
    { id: 'occupation', label: 'By occupation' },
  ];

  const ratioCols = [
    { k: 'n', label: 'Occupation', kind: 'text', get: (r) => r.n },
    { k: 'open', label: 'Annual openings', kind: 'num', get: (r) => r.open },
    { k: 'linked', label: 'Graduates attributed', kind: 'num1', get: (r) => r.linked },
    {
      k: 'ratio',
      label: 'Graduates as % of openings',
      kind: 'rate',
      get: (r) => (r.ratio === null ? null : r.ratio * 100),
    },
    { k: 'm', label: 'Median pay', kind: 'money', get: (r) => r.m },
    { k: 'lw', label: 'Times the living wage', kind: 'x', get: (r) => r.lw },
    { k: 't', label: 'Typical entry education', kind: 'text', get: (r) => r.t },
  ];

  return (
    <>
      <VHead
        title="VSCS program alignment"
      >
        Does what VSCS graduates students in line up with where Vermont is hiring?
      </VHead>

      <Sections
        id="alignment"
        active={section}
        items={[
          {
            id: 'production-by-award',
            label: 'Production by award',
            render: () => <AwardMix />,
          },
          {
            id: 'mock-1',
            label: 'Mock 1',
            render: () => <Mock1 />,
          },
          {
            id: 'mock-2',
            label: 'Mock 2',
            render: () => <Mock2 />,
          },
          // --- Trimmed while the alignment question is being settled -------
          // All four still build and their data files are still produced; each
          // comes back by uncommenting its entry here and in lib/nav.js.
          //
          // Awards and ads   VSCS award levels against the level employers ask
          //                  for. Needs no programme-to-occupation mapping.
          // { id: 'awards-and-ads', label: 'Awards and ads', render: () => <AwardsAds /> },
          //
          // Fields and ads   the same comparison by field of work, with VSCS's
          //                  own graduates as the mapping.
          // { id: 'fields-and-ads', label: 'Fields and ads', render: () => <FieldsAds /> },
          //
          // Against demand   observed on both sides: three years of postings
          //                  for demand, where VSCS people work now for supply.
          // { id: 'against-demand', label: 'Against demand', render: () => <Observed /> },
          //
          // Graduate alignment  every Vermont college's graduates through the
          //                  tailored programme-to-occupation taxonomy.
          // { id: 'graduate-alignment-mock-1', label: 'Graduate alignment (Mock 1)',
          //   render: () => <GradMock /> },
          // --- Hidden for now ---------------------------------------------
          // Methods defines linked completions under "What the measures mean".
          // Restore by uncommenting this block and its entry in lib/nav.js.
          // {
          // id: 'how-completions-were-linked',
          // label: 'How completions were linked',
          // render: () => (
          // <Callout label="How completions were linked to openings">
          // <p>
          // A program rarely feeds one job. Nursing feeds several nursing occupations; business
          // feeds dozens. So each program&rsquo;s graduates are spread across the occupations it
          // feeds, <strong>in proportion to how many people those occupations employ in
          // Vermont</strong> &mdash; a broad program lands where the jobs actually are, rather than
          // split evenly across every occupation on its list.
          // </p>
          // <p>
          // Graduates land in <N>{fmt(V.nSocLinked)}</N> occupations this way. Spreading them by
          // employment is an assumption about where graduates go, not a record of where they went
          // &mdash; 21 programs feed only occupations with no Vermont employment at all, and those
          // are split evenly instead.
          // </p>
          // <p>
          // It is also <strong>one year only</strong> (2024 graduates against 2025 openings), it
          // counts credentials rather than people &mdash; one person earning two counts twice &mdash;
          // and it says nothing about whether graduates stay in Vermont. Read these figures as a
          // place to look, never as a verdict on whether a field has too few or too many people.
          // </p>
          // </Callout>
          // ),
          // },

        ]}
      />
    </>
  );
}
