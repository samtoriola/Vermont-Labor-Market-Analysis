'use client';

import { MOCK2 } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { HowTo, Panel, PickerPair, Legend } from '../ui';
import { RankedBars } from '../charts';
import { Split } from '../Detail';
import { shortLabel } from '@/lib/labels';

/**
 * MOCK 2 -- DEMAND FIRST, SUPPLY OBSERVED
 * ---------------------------------------
 * Same question and same shape as Mock 1. The difference is the supply side.
 *
 * Mock 1 places graduates by what their programme's code is LINKED to. Mock 2
 * places people by the job they are actually in. Nothing is modelled here, and
 * an occupation appears only because somebody VSCS taught is working in it.
 *
 * NOT COMPARABLE FIGURE FOR FIGURE. Mock 1 counts a year of credentials spread
 * across every occupation a programme names; this counts people employed today
 * in the one occupation they hold. There is deliberately no "per 100" on this
 * panel: a stock of workers over a year of openings reads as a fill rate and
 * is not one.
 *
 * There is no "cannot tell" state here either, and its absence is the point.
 * Mock 1 cannot say whether VSCS serves nursing assistants or truck drivers,
 * because those are trained without college credit and the completions file
 * never sees them. People are visible whatever they studied.
 */
const TOP = 20;

const VIEWS = [
  { id: 'cred', label: 'Jobs asking for a college credential' },
  { id: 'all', label: 'Every job in Vermont' },
];

const CREDS = [
  { id: 'any', label: 'Any VSCS credential' },
  { id: 'Sub-baccalaureate', label: 'Certificate or associate' },
  { id: "Bachelor's", label: "Bachelor's degree" },
  { id: 'Graduate / professional', label: 'Graduate degree' },
];

// Mock 1 leads in Ocean, this one in Pine, because the two sections answer the
// same question from different evidence and sat in the same colours.  The lead
// hue is the whole signature of either chart -- most bars carry it -- so a
// reader flipping between the tabs can now see which reading is on screen
// before reading a word.  Ocean against Pine is 21.6 DE2000 to normal vision
// and no worse than 27.6 simulated dichromatic, so the difference survives the
// trip between tabs.
//
// Absence keeps Mock 1's colours on purpose: red means VSCS is not there and
// grey means the job asks for no credential, in both sections.  Making those
// differ too would have bought distinctness by teaching the reader two keys for
// one idea.  Within this chart Pine/Ember/grey separate by at least 16.1
// DE2000 under either dichromacy, Pine against Ember by 45.1.
const STATE = {
  here: { lab: 'VSCS people work here', col: '--s4' },
  none: { lab: 'None observed here', col: '--s2' },
  nocred: { lab: 'Asks for no college credential', col: '--ink-3' },
};

function stateOf(r) {
  if (!r.c) return 'nocred';
  return r.u > 0 ? 'here' : 'none';
}

export default function Mock2() {
  const all = MOCK2.occ.slice().sort((a, b) => b.o - a.o);

  return (
    <>
      <HowTo>
        The same question as Mock 1, with supply counted rather than modelled. A job
        appears in teal because <strong>somebody VSCS taught is doing it now</strong>, not
        because a programme is linked to it. The figures are people employed today, so
        they are not the same kind of number as Mock 1&rsquo;s graduates a year.
      </HowTo>
      <PickerPair
        id="mock2"
        aLabel="Show"
        a={VIEWS}
        bLabel="Credential asked"
        b={CREDS}
        hideB={(a) => a === 'all'}
      >
        {(view, cred) => {
          const isCred = view === 'cred';
          const pool = isCred
            ? all.filter((r) => r.c && (cred === 'any' || r.t === cred))
            : all;
          const rows = pool.slice(0, TOP);
          const poolOpen = pool.reduce((s, r) => s + r.o, 0);

          const withPeople = rows.filter((r) => r.c && r.u > 0).length;
          const firstGap = rows.find((r) => r.c && !r.u);
          const noCredTop = rows.filter((r) => !r.c);
          const noCredOpen = noCredTop.reduce((s, r) => s + r.o, 0);
          const credLab = CREDS.find((o) => o.id === cred).label.toLowerCase();

          const present = new Set(rows.map(stateOf));
          const shown = Object.keys(STATE).filter((k) => present.has(k));

          /** What opens beside the chart when a bar is clicked. */
          const detail = (r) => {
            const by = r.by || [];
            const extra = [];
            if (r.byRest) {
              extra.push([
                r.byRest.n + ' other programme' + (r.byRest.n === 1 ? '' : 's'),
                fmt(r.byRest.v),
              ]);
            }
            if (r.noProg) {
              extra.push(['Programme not stated', fmt(r.noProg)]);
            }
            return {
              label: 'Occupation',
              title: r.n,
              stats: [
                [fmt(Math.round(r.o)), 'Openings a year'],
                [fmt(r.j), 'Jobs today'],
                [r.m ? money(r.m) : '—', 'Typical pay'],
                [fmt(r.u), 'VSCS people here now'],
              ],
              note:
                (r.u
                  ? r.u +
                    ' of the ' +
                    fmt(MOCK2.supplyInVt) +
                    ' VSCS people working in Vermont are in this job — ' +
                    r.sh.toFixed(2) +
                    '% of them. The programmes below are what they studied, not what the ' +
                    'national guide links here.'
                  : 'No VSCS person in these records is working in this job now.') +
                (r.cg === null || r.cg === undefined
                  ? ''
                  : ' Vermont employment here has moved ' +
                    (r.cg >= 0 ? 'up ' : 'down ') +
                    Math.abs(r.cg).toFixed(1) +
                    '% over ten years.'),
              cols: ['Programme studied', 'People'],
              rows: by.length
                ? [...by.map((x) => [x.n, fmt(x.v)]), ...extra]
                : [['No VSCS person is working in this job now', '—']],
            };
          };

          return (
            <Panel
              title="Vermont's biggest hiring needs — are VSCS people in them?"
              cap={
                isCred ? (
                  <>
                    The {Math.min(TOP, pool.length)} largest of {fmt(Math.round(poolOpen))}{' '}
                    openings a year
                    {cred === 'any'
                      ? ' that ask for a credential VSCS awards'
                      : ` that ask for a ${credLab}`}
                    . Bars are openings; colour is whether anyone VSCS taught is in that
                    work now.
                  </>
                ) : (
                  <>
                    The {TOP} largest of {fmt(MOCK2.allOpen)} openings a year, with no
                    filter at all. {fmt(MOCK2.nonCredOpen)} of those openings ask for no
                    college credential, which is what the other view sets aside.
                  </>
                )
              }
              note={{
                text: isCred
                  ? `Of the ${rows.length} largest hiring needs ` +
                    (cred === 'any'
                      ? 'that ask for a college credential'
                      : `that ask for a ${credLab}`) +
                    `, ${withPeople} have VSCS people working in them. The largest with ` +
                    `none is ${firstGap ? firstGap.n : '—'}, at ` +
                    `${firstGap ? fmt(Math.round(firstGap.o)) : '—'} openings a year.`
                  : `${noCredTop.length} of Vermont's ${TOP} largest hiring needs ask for no ` +
                    `college credential — ${fmt(Math.round(noCredOpen))} openings a year. ` +
                    `VSCS people turn up in that work too, which the other view cannot show.`,
              }}
              src="Openings are a Vermont annual average · people are counted at the job they hold now · self-reported work histories"
              data={{
                cols: [
                  { k: 'n', label: 'Occupation', get: (r) => r.n },
                  { k: 'o', label: 'Openings a year', kind: 'num', get: (r) => r.o },
                  { k: 'u', label: 'VSCS people here now', kind: 'num', get: (r) => r.u },
                  { k: 'sh', label: 'Share of VSCS people in Vermont', kind: 'rate', get: (r) => r.sh },
                  { k: 'j', label: 'Jobs today', kind: 'num', get: (r) => r.j },
                  { k: 't', label: 'Credential asked', get: (r) => r.t },
                  { k: 'm', label: 'Typical pay', kind: 'money', get: (r) => r.m },
                ],
                rows: pool,
                label: isCred ? `vscs-people-${cred}` : 'vscs-people-all',
                initialSort: { k: 'o', dir: -1 },
                unit: 'occupations',
              }}
            >
              <Legend
                labels={shown.map((k) => STATE[k].lab)}
                colors={shown.map((k) => STATE[k].col)}
              />
              <Split items={rows} keyOf={(r) => r.s} detail={detail}>
                {(select, active, width) => (
                  <RankedBars
                    rows={rows.map((r) => {
                      const k = stateOf(r);
                      return {
                        label: shortLabel(r.n),
                        value: r.o,
                        color: STATE[k].col,
                        right: r.u ? fmt(r.u) : '—',
                        onClick: () => select(r.s),
                        active: active === r.s,
                        extra: [
                          ['VSCS people here now', r.u ? fmt(r.u) : 'none'],
                          ['Jobs today', fmt(r.j)],
                          ['Credential asked', r.t],
                          ...(r.m ? [['Typical pay', money(r.m)]] : []),
                        ],
                      };
                    })}
                    opts={{
                      labelWidth: 300,
                      width,
                      keepFill: true,
                      valueLabel: 'Openings a year',
                      valueHead: 'OPENINGS',
                      rightHead: 'PEOPLE',
                      clickHint: 'Click for this occupation’s figures',
                      aria: 'Vermont openings a year by occupation, coloured by whether VSCS people work there',
                    }}
                  />
                )}
              </Split>
              <div className="obswarn">
                <p>
                  <strong>These are people, not a yearly figure, and they are not Mock
                  1&rsquo;s graduates.</strong> Mock 1 counts one year of credentials spread
                  across every occupation a programme is linked to. This counts{' '}
                  {fmt(MOCK2.supplyInVt)} people employed in Vermont today, each in the one
                  job they hold. The two cannot be added or compared figure for figure.
                </p>
                <p>
                  <strong>Observed reach is wider than the linked reach.</strong> VSCS
                  people turn up in {MOCK2.fedCred} of the {MOCK2.nCred} credential-level
                  occupations Vermont hires for, carrying {fmt(MOCK2.fedCredOpen)} of the{' '}
                  {fmt(MOCK2.credOpen)} openings a year. Mock 1 reaches fewer, because a
                  programme is linked to the work it was designed for and people turn up in
                  work nobody designed a programme for. That is a finding about where
                  graduates go, not a correction to Mock 1.
                </p>
                <p>
                  <strong>Self-reported, so it leans.</strong> These are people who keep a
                  public work history, which favours office-based work and under-represents
                  certificate holders. {MOCK2.withProgPct}% of them name what they studied;
                  the rest appear in the counts and not in the programme lists.
                </p>
              </div>
            </Panel>
          );
        }}
      </PickerPair>
    </>
  );
}
