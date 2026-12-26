'use client';

import { useState } from 'react';
import { LC, SOW, TIER_ORDER, TOP_JOBS, lwAnnual, occByFamily, topJobs } from '@/lib/data';
import { opportunityScreen, screenCols, SCREEN_TIERS, SUPPLY } from '@/lib/screen';
import { fmt, money } from '@/lib/format';
import { scoreCols, topJobsCols } from '@/lib/tables';
import { Callout, HowTo, Legend, Panel, Picker, Ranked, VHead, N } from '../ui';
import Filters, { ActiveFilters } from '../Filters';
import { useFilters } from '../FilterContext';
import OccTable from '../OccTable';
import { RankedBars, StackedRows } from '../charts';
import Sections from '../Sections';
import { topScoreCredentials, screenYield, screenNarration } from '@/lib/insight';
import DataTable from '../DataTable';
import { Split } from '../Detail';
import { useDrill, occDrill } from '../Drill';
import { LwPicker } from '../ui';

// Callout, N and screenNarration below are used only by the section(s) hidden further down. Kept
// imported so restoring one stays a single edit.

export default function Q5({ lw, setLw, section }) {
  const { apply } = useFilters();
  const { open } = useDrill();
  const LWA = lwAnnual(lw);

  // The screen's own criteria. Held here because two sections read them, and rendered
  // inside the panel they govern rather than above the whole tab.
  const [minOpen, setMinOpen] = useState(50);
  const [screenTiers, setScreenTiers] = useState(SCREEN_TIERS);
  const [excludeObvious, setExcludeObvious] = useState(true);
  const screened = opportunityScreen({
    lwAnnual: LWA, minOpen, tiers: screenTiers, excludeObvious,
  });
  const acted = screened.filter((r) => r.nSignals >= 2 && r.supply !== SUPPLY.established);
  const toggleTier = (t) =>
    setScreenTiers((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.concat(t)));
  const screenDrill = (r) =>
    open(
      occDrill({
        label: 'Occupation group',
        title: r.f,
        cap: `Opened from ${r.n}. Every occupation in this group.`,
        occ: occByFamily(r.f),
        lwAnnual: LWA,
      })
    );
  const controls = (
    <div className="screenctl">
      <div className="scl">
        <span className="sclab">Minimum annual openings</span>
        <div className="chips">
          {[25, 50, 100].map((n) => (
            <button key={n} type="button" className={n === minOpen ? 'on' : undefined}
              aria-pressed={n === minOpen} onClick={() => setMinOpen(n)}>
              {n}+
            </button>
          ))}
        </div>
      </div>
      <div className="scl">
        <span className="sclab">Credentials VSCS awards</span>
        <div className="chips">
          {TIER_ORDER.map((t) => (
            <button key={t} type="button" className={screenTiers.includes(t) ? 'on' : undefined}
              aria-pressed={screenTiers.includes(t)} onClick={() => toggleTier(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="scl">
        <span className="sclab">The obvious</span>
        <div className="chips">
          <button type="button" className={excludeObvious ? 'on' : undefined}
            aria-pressed={excludeObvious} onClick={() => setExcludeObvious((v) => !v)}>
            {excludeObvious ? 'Excluding the 25 largest' : 'Including the 25 largest'}
          </button>
        </div>
      </div>
      <LwPicker value={lw} onChange={setLw} />
    </div>
  );
  const O = SOW.opp;

  /**
   * THE SCORE, UNPACKED
   * -------------------
   * The score is the mean of four percentile ranks at 25% each, and the chart used
   * to draw only the mean. Two occupations two points apart can be nothing alike:
   * Registered Nurses score 79.7 off the 99th percentile for size and the 52nd for
   * growth, Computer Network Architects 77.5 off the 23rd and the 96th. One is a
   * large occupation that is not growing; the other is a small one growing fast,
   * and they call for different responses. The four ranks were on the hover, which
   * put the chart's argument in a tooltip.
   *
   * So the bar is split into what it is made of. Length is unchanged, so the
   * ranking is unchanged and nothing a reader learned is now wrong -- they can
   * just see which legs a score stands on.
   *
   * The ramp skips --ord3: four segments from one hue need the contrast between
   * neighbours more than they need even spacing.
   *
   * STABILITY, not advertising. The 11/18 review swapped the postings component
   * for the replacement rate, inverted: an occupation that replaces less of its
   * workforce each year scores higher. Worth knowing when reading the bar that
   * this component ranks r = +0.611 against pay, where postings ranked +0.394 --
   * low-replacement work is well-paid work in Vermont, so the pay dimension is
   * carrying more of this score than a quarter of it. Methods says so too.
   */
  const COMPS = [
    { k: 's_size', label: 'Employment', color: '--ord5' },
    { k: 's_growth', label: 'Growth', color: '--ord4' },
    { k: 's_replacement', label: 'Stability', color: '--ord2' },
    { k: 's_pay', label: 'Pay', color: '--ord1' },
  ];

  const occDrillFor = (r, from) =>
    open(
      occDrill({
        label: 'Occupation group',
        title: r.f,
        cap: `Opened from ${r.n}. Every occupation in this group.`,
        occ: occByFamily(r.f),
        lwAnnual: LWA,
      })
    );

  const scoreDetail = (r) => ({
    label: 'Occupation',
    title: r.n,
    stats: [
      [r.sc.toFixed(1), 'Opportunity score'],
      [fmt(r.j), 'Jobs today'],
      [r.m ? money(r.m) : '\u2014', 'Median pay'],
    ],
    note: `Each rank is this occupation against the ${fmt(O.nEligible)} scored ones, on that measure alone.`,
    cols: ['Component', 'Rank', 'Behind it'],
    rows: [
      ['Employment', r.s_size, fmt(r.j) + ' jobs'],
      [
        'Growth',
        r.s_growth,
        r.g === null || r.g === undefined ? '\u2014' : (r.g > 0 ? '+' : '') + r.g + '% by 2030',
      ],
      ['Stability', r.s_replacement, r.turn + '% replaced a year'],
      ['Pay', r.s_pay, r.m ? money(r.m) : '\u2014'],
    ],
    more: { label: `All occupations in ${r.f}`, onClick: () => occDrillFor(r) },
  });

  // What the pane shows for a screened candidate: the three figures the bar
  // carries, then the three signal tests spelled out rather than counted.
  const PIPE_COLOR = {
    [SUPPLY.none]: '--ord5',
    [SUPPLY.thin]: '--ord3',
    [SUPPLY.established]: '--ord1',
  };
  const candDetail = (r) => ({
    label: 'Candidate',
    title: r.n,
    stats: [
      [fmt(r.o), 'Openings a year'],
      [r.linked ? r.linked.toFixed(1) : 'none', 'Graduates attributed'],
      [r.m ? money(r.m) : '\u2014', 'Median pay'],
    ],
    note: `${r.supply}. Each signal is judged against other occupations needing ${r.t.toLowerCase()}.`,
    cols: ['Signal', 'This', 'Passes'],
    rows: [
      ['Openings per 100 jobs', r.opRate.toFixed(1), r.signals.includes('openings') ? 'yes' : 'no'],
      ['Ads per 100 jobs', r.postRate.toFixed(1), r.signals.includes('postings') ? 'yes' : 'no'],
      [
        'Projected by 2030',
        r.g === null || r.g === undefined ? '\u2014' : (r.g > 0 ? '+' : '') + r.g + '%',
        r.signals.includes('growth') ? 'yes' : 'no',
      ],
    ],
    more: { label: `All occupations in ${r.f}`, onClick: () => occDrillFor(r) },
  });

  // Which credential's list to show. "By credential" was a separate section
  // holding the same scores in a table: the score is the composite, computed
  // across every scored occupation, and picking a credential takes the highest
  // scorers that ask for it. That is a filter, not a second measure -- so it is
  // a control here rather than a page of its own.
  const CREDENTIALS = [{ id: 'all', label: 'All credentials' }].concat(
    TIER_ORDER.filter((t) => O.byTier[t] && O.byTier[t].length).map((t) => ({ id: t, label: t }))
  );
  // Filters narrow the scored list; the composite itself is unchanged. Filtered
  // on the row's own family key -- the rows carry `f`, like every other
  // occupation list on the dashboard.
  const poolFor = (cred) => apply(cred === 'all' ? O.top : O.byTier[cred]);

  // TOP JOBS. Vermont DOL's Most Promising Jobs test on our projections. The
  // bar is ten-year openings, coloured by the credential the work asks for, so
  // the credential picker and the colour say the same thing.
  const TOP = topJobs();
  // Five credential levels, so the five-step ordinal ramp (darker = more
  // schooling) rather than the four-colour categorical series.
  const TIER_COL = ['--ord5', '--ord4', '--ord3', '--ord2', '--ord1'];
  const tierCol = (t) => TIER_COL[TIER_ORDER.indexOf(t)];
  const T = TOP_JOBS;
  const hr = (v) => '$' + v.toFixed(2);
  const TOP_CREDS = [{ id: 'all', label: 'All credentials' }].concat(
    TIER_ORDER.filter((t) => TOP.some((r) => r.t === t)).map((t) => ({ id: t, label: t }))
  );
  const topDetail = (r) => ({
    label: 'Top job',
    title: r.n,
    stats: [
      [fmt(r.o10), `Openings ${T.from}–${T.to}`],
      [hr(r.hr), 'Median hourly wage'],
      [fmt(r.j), 'Jobs today'],
    ],
    note: `Passes both tests: a median above ${hr(T.hourly)} an hour and at least ${fmt(T.openings)} openings over ${T.from}–${T.to}.`,
    cols: ['Measure', 'Value'],
    rows: [
      ['Openings a year, on average', fmt(Math.round(r.oy))],
      [`Jobs ${T.from} → ${T.to}`, `${fmt(r.j24)} → ${fmt(r.j34)} (${r.g10 >= 0 ? '+' : ''}${fmt(r.g10)})`],
      ['Median annual wage', money(r.m)],
      ['Typical entry education', r.e],
      ['Occupation group', r.f],
    ],
    more: { label: `All occupations in ${r.f}`, onClick: () => occDrillFor(r) },
  });

  return (
    <>
      <VHead
        title="Opportunities"
      >
        Which occupations are worth paying attention to — hiring in numbers, growing, and paying well?
      </VHead>

      <Sections
        id="opportunity"
        active={section}
        items={[
          {
            id: 'highest-scoring',
            label: 'Highest scoring',
            render: () => (
              <>
                <HowTo>
                  One score per occupation, the average of four percentile ranks: how many
                  it employs, how fast it is growing, how little of it has to be replaced
                  each year, and what it pays. Each bar is split into those four, so a score you can see
                  the inside of. Pick a credential to see the highest scorers that ask for
                  it — the score is the same either way, a credential narrows the list, it
                  does not re-grade it.
                </HowTo>
                {/* No filter bar: the pool is already a short list of the highest
                    scorers, and the Show control on the chart is the only narrowing
                    worth offering over it. ActiveFilters stays because a filter set
                    on another tab still applies here -- it appears only when there
                    is one, and lets the reader see and clear it rather than wonder
                    why the chart is short. */}
                <ActiveFilters />
                <Picker id="q5-tier" label="Credential" options={CREDENTIALS}>
                  {(cred) => {
                    const shown = poolFor(cred);
                    return (
                      <Panel
                        title={
                          cred === 'all'
                            ? 'Which occupations combine scale, growth, stability and pay?'
                            : `Which ${cred.toLowerCase()} occupations score highest?`
                        }
                        note={cred === 'all' ? topScoreCredentials(O.top) : null}
                        cap={
                          `Each occupation is ranked against all the others on four things — how many it employs, how fast it is growing, how little of it has to be replaced each year as people leave the occupation, and what it pays — and the four ranks are averaged. The bar is that average; the segments are the four ranks it is made of, each contributing up to a quarter of the length. An even bar is strong on everything; a lopsided one is a bet on one thing. Click a bar for its ranks and the occupations around it.` +
                          (cred === 'all'
                            ? ''
                            : ` These are the highest scorers whose entry credential is ${cred.toLowerCase()}; the score is still the one computed across every occupation, so it can be compared with the others.`)
                        }
                        src={`Vermont occupation data, 2025 · mean of four percentile ranks at ${O.weightEach}% each · occupations with ≥${O.minJobs} jobs (${fmt(O.nEligible)} of ${fmt(LC.allOcc.length)})`}
                        data={{ cols: scoreCols(), rows: shown, label: 'highest-scoring',
                                initialSort: { k: 'sc', dir: -1 }, unit: 'occupations' }}
                      >
                        <Legend
                          labels={COMPS.map((c) => c.label)}
                          colors={COMPS.map((c) => c.color)}
                        />
                        <Split items={shown} keyOf={(r) => r.n} detail={scoreDetail}>
                          {(select, active, width) => (
                            <Ranked id="q5-score" rows={shown} show={10}>
                              {(pick) => (
                                <StackedRows
                                  rows={pick.map((r) => ({
                                    label: r.n,
                                    // Fixed total with the parts in the same units as
                                    // the axis: the bar ends at the score, and each
                                    // segment is one rank's quarter of it.
                                    total: 100,
                                    parts: COMPS.map((c) => ({
                                      v: r[c.k] / 4,
                                      extra: [
                                        ['Jobs', fmt(r.j)],
                                        ['Median pay', r.m ? money(r.m) : '—'],
                                        ['Openings a year', fmt(r.o)],
                                        ['Ads per 100 jobs', r.pp],
                                        ['Projected by 2030', r.g === null || r.g === undefined ? '—' : r.g + '%'],
                                        ['Typical entry education', r.t],
                                      ],
                                    })),
                                    hi: r.sc.toFixed(1),
                                    onClick: () => select(r.n),
                                    active: active === r.n,
                                  }))}
                                  opts={{
                                    width,
                                    // 11/18 review moved Computer and Information
                                    // Systems Managers to the top of this chart, and
                                    // it is the longest name in the eligible set.
                                    labelWidth: 300,
                                    ticks: [0, 25, 50, 75, 100],
                                    axisMax: 100,
                                    absolute: true,
                                    partFmt: (v) => String(Math.round(v * 4)),
                                    shareLabel: 'Percentile rank',
                                    tierNames: COMPS.map((c) => c.label),
                                    colors: COMPS.map((c) => c.color),
                                    rightLabel: 'SCORE',
                                    hiFmt: (v) => v,
                                    // The segments are the measure here.
                                    keepFill: true,
                                    clickHint: 'Click for its four ranks and its group',
                                    aria:
                                      'Highest-scoring occupations, each bar split into the four ranks it is the mean of',
                                  }}
                                />
                              )}
                            </Ranked>
                          )}
                        </Split>
                      </Panel>
                    );
                  }}
                </Picker>
              </>
            ),
          },
          {
            id: 'top-jobs',
            label: 'Top jobs',
            render: () => (
              <>
                <HowTo>
                  The Vermont Department of Labor’s “Most Promising Jobs” test, run on
                  this dashboard’s own projections: an occupation is a top job if its
                  median wage is above {hr(T.hourly)} an hour and it is projected to have at
                  least {fmt(T.openings)} openings in Vermont over {T.from}–{T.to}. Two
                  pass-or-fail tests, not a score — every bar here passes both, and the
                  bar is how many openings. Pick a credential to see the top jobs that
                  ask for it. Click a bar for its detail.
                </HowTo>
                <ActiveFilters />
                <Picker id="q5-top" label="Credential" options={TOP_CREDS}>
                  {(cred) => {
                    const shown = apply(cred === 'all' ? TOP : TOP.filter((r) => r.t === cred));
                    const opens = shown.reduce((a, r) => a + r.o10, 0);
                    return (
                      <Panel
                        title={
                          cred === 'all'
                            ? 'Which jobs pay well and keep opening up?'
                            : `Which top jobs ask for ${cred.toLowerCase()}?`
                        }
                        cap={
                          `${fmt(shown.length)} occupations pay a median above ${hr(T.hourly)} an hour and are projected to open at least ${fmt(T.openings)} positions over ${T.from}–${T.to}` +
                          ` — ${fmt(opens)} openings between them. Openings count both new jobs and the ones that come free as workers retire or leave the occupation.` +
                          ` The bar is ten-year openings; its colour is the credential the work typically asks for at entry. Click a bar for the detail.`
                        }
                        src={`Vermont occupation data, Core LMI ${LC.release} · projected openings ${T.from}–${T.to} · median wage ${LC.jobsYear} at ${fmt(T.hours)} hours · Vermont Department of Labor’s Most Promising Jobs method`}
                        data={{ cols: topJobsCols(), rows: shown, label: 'top-jobs',
                                initialSort: { k: 'o10', dir: -1 }, unit: 'occupations' }}
                      >
                        <Legend
                          labels={TIER_ORDER.filter((t) => shown.some((r) => r.t === t))}
                          colors={TIER_ORDER.filter((t) => shown.some((r) => r.t === t)).map(tierCol)}
                        />
                        <Split items={shown} keyOf={(r) => r.n} detail={topDetail}>
                          {(select, active, width) => (
                            <Ranked id="q5-top" rows={shown} show={10}>
                              {(pick) => (
                                <RankedBars
                                  rows={pick.map((r) => ({
                                    label: r.n,
                                    value: r.o10,
                                    color: tierCol(r.t),
                                    onClick: () => select(r.n),
                                    active: active === r.n,
                                    big: [[fmt(r.o10), `Openings ${T.from}–${T.to}`]],
                                    extra: [
                                      ['Median hourly wage', hr(r.hr)],
                                      ['Jobs today', fmt(r.j)],
                                      ['Typical entry education', r.e],
                                    ],
                                  }))}
                                  opts={{
                                    width,
                                    labelWidth: 300,
                                    valueLabel: `Openings ${T.from}–${T.to}`,
                                    clickHint: 'Click for its wage, growth and group',
                                    aria: 'Top jobs by projected openings, coloured by typical entry education',
                                  }}
                                />
                              )}
                            </Ranked>
                          )}
                        </Split>
                      </Panel>
                    );
                  }}
                </Picker>
              </>
            ),
          },
          {
            id: 'program-candidates',
            label: 'Program candidates',
            render: () => (
              <>
                <HowTo>
                  A screen, not a ranking: set the four tests below and the chart shows
                  what passes all of them, shaded by how much VSCS already produces for
                  it. It is a list of places to look, never a recommendation — the scope
                  of this work stops short of saying whether a program should be created,
                  expanded or cut.
                </HowTo>
              <Panel
                title="Which occupations could VSCS act on?"
                cap={`Occupations that pass four tests at once: at least ${minOpen} openings a year, pay at or above the living wage, and a credential VSCS already awards${excludeObvious ? ', and not one of the 25 largest' : ''}. The bar is annual openings and its shade is how much VSCS already produces for that work, so the order stays the one that matters while the gap shows without a sort. Signals counts how many of three things an occupation has going for it — openings, advertising and projected growth — each judged against others needing the same credential. Click a bar or a row for the detail.`}
                src="Vermont occupation data, 2025, against federal completions data, 2024 · thresholds set above · a candidate for investigation, not a recommendation"
                note={screenYield(screened, acted, LC.allOcc.length)}
              >
                {controls}
                <Legend
                  labels={[SUPPLY.none, SUPPLY.thin, SUPPLY.established]}
                  colors={[PIPE_COLOR[SUPPLY.none], PIPE_COLOR[SUPPLY.thin], PIPE_COLOR[SUPPLY.established]]}
                />
                <Split items={screened} keyOf={(r) => r.s} detail={candDetail}>
                  {(select, active, width) => (
                    <Ranked id="q5-screen" rows={screened} show={20}>
                      {(pick) => (
                        <RankedBars
                          rows={pick.map((r) => ({
                            label: r.n,
                            value: r.o,
                            // Shaded by pipeline rather than ranked by it, so the
                            // order stays the one a reader expects -- hardest hiring
                            // first -- and the gap shows without a sort.
                            color: PIPE_COLOR[r.supply] || '--ord3',
                            right: r.linked ? r.linked.toFixed(1) : 'none',
                            right2: r.nSignals + ' of 3',
                            onClick: () => select(r.s),
                            active: active === r.s,
                            big: [[r.supply, 'VSCS pipeline']],
                            extra: [
                              ['Jobs', fmt(r.j)],
                              ['Median pay', r.m ? money(r.m) : '—'],
                              ['Projected by 2030', r.g === null || r.g === undefined ? '—' : r.g + '%'],
                              ['Signals', r.signals.length ? r.signals.join(', ') : 'none'],
                              ['Typical entry education', r.t],
                            ],
                          }))}
                          opts={{
                            width,
                            labelWidth: 290,
                            // The bar's shade is the pipeline, so choosing one must
                            // not fade the other fifteen into one colour.
                            keepFill: true,
                            valueLabel: 'Openings a year',
                            valueHead: 'OPENINGS',
                            rightHead: 'GRADUATES',
                            rightHead2: 'SIGNALS',
                            clickHint: 'Click for its signals and its group',
                            aria:
                              'Occupations clearing the screen, by annual openings, shaded by VSCS pipeline',
                          }}
                        />
                      )}
                    </Ranked>
                  )}
                </Split>
                <DataTable
                  cols={screenCols()}
                  rows={screened}
                  initialSort={{ k: 'o', dir: -1 }}
                  exportLabel="program-opportunities"
                  rowKey={(r) => r.s}
                  onRowClick={screenDrill}
                  pageSize={30}
                />
              </Panel>
              </>
            ),
          },
          // --- Hidden for now ---------------------------------------------
          // A prose restatement of the Program candidates table.
          // Restore by uncommenting this block and its entry in lib/nav.js.
          // {
          // id: 'read-out',
          // label: 'Read out',
          // render: () => (
          // <Panel
          // title="How would these read out loud?"
          // cap="The same candidates written as you would say them out loud rather than read them off a table, ordered by openings a year. Set the tests on the previous section."
          // src="Generated from the figures in the table · no figure appears here that is not in it"
          // >
          // {acted.length ? (
          // <ol className="narr">
          // {acted.slice(0, 10).map((r) => (
          // <li key={r.s}>{screenNarration(r)}</li>
          // ))}
          // </ol>
          // ) : (
          // <p className="cap">
          // No occupation clears the screen at these criteria. Loosen the minimum
          // openings, add a credential, or include the largest occupations.
          // </p>
          // )}
          // </Panel>
          // ),
          // },

          // --- Hidden for now ---------------------------------------------
          // The same table now sits under the charts it belongs to.
          // Restore by uncommenting this block and its entry in lib/nav.js.
          // {
          // id: 'all-occupations',
          // label: 'All occupations',
          // render: () => (
          // <>
          // <ActiveFilters />
          // <Filters shown={shown.length} total={O.top.length} note="of the 30 highest scoring" pool={O.top} showFamilies />
          // <OccTable lw={lw} />
          // </>
          // ),
          // },

          // --- Hidden for now ---------------------------------------------
          // Methods defines the opportunity index under "What the measures mean".
          // Restore by uncommenting this block and its entry in lib/nav.js.
          // {
          // id: 'how-the-index-is-built',
          // label: 'How the index is built',
          // render: () => (
          // <Callout label="How the index is built">
          // <p>
          // Four components, <N>25%</N> each: employment, projected change 2025&ndash;2030,
          // postings per 100 jobs, and median pay. Each occupation is ranked by percentile
          // within every component and the index is the mean of those four ranks. Only
          // occupations with at least <N>100</N> jobs and a published wage are scored.
          // </p>
          // <p>
          // The four measure different things: their strongest mutual correlation is{' '}
          // <N>0.39</N>, and effective influence spans <N>18.6%</N> to <N>29.4%</N> against a
          // nominal <N>25%</N>. Living-wage ratios and absolute openings are reported per
          // occupation but are not part of the score.
          // </p>
          // </Callout>
          // ),
          // },

        ]}
      />
    </>
  );
}
