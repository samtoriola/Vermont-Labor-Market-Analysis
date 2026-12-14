'use client';

import { REACH } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { HowTo, Panel, PickerPair, Legend } from '../ui';
import { RankedBars } from '../charts';
import { Split } from '../Detail';
import { shortLabel } from '@/lib/labels';

/**
 * MOCK 1 -- DEMAND FIRST
 * ----------------------
 * The same join the coverage reading uses, read from the other end. Instead of
 * starting with what VSCS offers and asking how much of Vermont it covers, this
 * starts with the jobs Vermont hires most for and asks what trains for each.
 *
 * The two views are the argument, not a convenience. Filtered to work that asks
 * for a credential VSCS awards, the list is a fair comparison. Unfiltered, the
 * first rows are fast food, home care, cashiering and retail -- which is why the
 * filtered view is the fair one, shown rather than asserted.
 *
 * The credential chips belong to the filtered view and are hidden on the other,
 * where the point is that most of the work asks for no credential at all.
 *
 * Status is colour, not a column: the label that would carry it ("no route, and
 * no course of study anywhere is linked to this job") is a sentence, and a
 * sentence per row at this width is a wall. It rides the key, the pane and the
 * table.
 *
 * NOT A FILL RATE. "Per 100" is graduates attributed to an occupation against
 * its openings. Nobody is observed entering a job.
 */
const TOP = 20;

const VIEWS = [
  { id: 'cred', label: 'Jobs asking for a college credential' },
  { id: 'all', label: 'Every job in Vermont' },
];

/** The credential a job asks for, as the occupation file records it. */
const CREDS = [
  { id: 'any', label: 'Any VSCS credential' },
  { id: 'Sub-baccalaureate', label: 'Certificate or associate' },
  { id: "Bachelor's", label: "Bachelor's degree" },
  { id: 'Graduate / professional', label: 'Graduate degree' },
];

/** Why nothing leads to an unreached job, short enough to sit in a tooltip. */
const WHY = {
  nothing: 'no course of study anywhere is linked to it',
  grad: 'it needs a graduate or professional degree',
  dormant: 'VSCS lists the course, nobody finished it in 2024',
  notoffered: 'a course exists elsewhere, VSCS does not run it',
};

const STATE = {
  trains: { lab: 'A VSCS programme leads here', col: '--s1' },
  none: { lab: 'None does', col: '--s2' },
  cant: { lab: 'Cannot tell from this data', col: '--s3' },
  nocred: { lab: 'Asks for no college credential', col: '--ink-3' },
};

function stateOf(r) {
  if (!r.c) return 'nocred';
  if (r.b === 0) return 'trains';
  if (r.b === 2) return 'cant';
  return 'none';
}

export default function Mock1() {
  const all = REACH.occ.slice().sort((a, b) => b.o - a.o);

  return (
    <>
      <HowTo>
        Vermont&rsquo;s hiring, largest first, with what trains for each beside it. A job
        counts as reached when a VSCS programme that produced graduates in 2024 is linked
        to it &mdash; <strong>the catalogue, not the volume</strong>. Click any bar for
        that occupation&rsquo;s own figures and the programmes feeding it.
      </HowTo>
      <PickerPair
        id="mock1"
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

          const reached = rows.filter((r) => r.b === 0).length;
          const firstGap = rows.find((r) => r.b === 1);
          const noCredTop = rows.filter((r) => !r.c);
          const noCredOpen = noCredTop.reduce((s, r) => s + r.o, 0);
          const credLab = CREDS.find((o) => o.id === cred).label.toLowerCase();

          // Only the states actually drawn. A key for a colour nowhere on the
          // chart reads as a row the reader has failed to find.
          const present = new Set(rows.map(stateOf));
          const shown = Object.keys(STATE).filter((k) => present.has(k));

          /** What opens beside the chart when a bar is clicked. */
          const detail = (r) => {
            const k = stateOf(r);
            const by = r.by || [];
            return {
              label: 'Occupation',
              title: r.n,
              stats: [
                [fmt(Math.round(r.o)), 'Openings a year'],
                [fmt(r.j), 'Jobs today'],
                [r.m ? money(r.m) : '—', 'Typical pay'],
                [r.p === undefined || r.p === null ? '—' : r.p.toFixed(1), 'Graduates per 100'],
              ],
              note:
                STATE[k].lab +
                (r.w ? ' — ' + WHY[r.w] + '.' : '.') +
                (r.x ? ' ' + r.x : '') +
                (r.cg === null || r.cg === undefined
                  ? ''
                  : ' Vermont employment here has moved ' +
                    (r.cg >= 0 ? 'up ' : 'down ') +
                    Math.abs(r.cg).toFixed(1) +
                    '% over ten years.') +
                (by.length
                  ? ' Graduates are one year of credentials awarded, split across every' +
                    ' occupation the programme is linked to, so each contributes a' +
                    ' fraction of its year here.'
                  : ''),
              cols: ['Programme', 'Graduates a year'],
              rows: by.length
                ? [
                    ...by.map((x) => [x.n, x.v.toFixed(1)]),
                    // So the column adds up to the figure above it.
                    ...(r.byRest
                      ? [
                          [
                            r.byRest.n + ' other programme' + (r.byRest.n === 1 ? '' : 's'),
                            r.byRest.v.toFixed(1),
                          ],
                        ]
                      : []),
                  ]
                : [['No VSCS programme is linked to this job', '—']],
            };
          };

          return (
            <Panel
              title="Vermont's biggest hiring needs — does VSCS train for them?"
              cap={
                isCred ? (
                  <>
                    The {Math.min(TOP, pool.length)} largest of {fmt(Math.round(poolOpen))}{' '}
                    openings a year
                    {cred === 'any'
                      ? ' that ask for a credential VSCS awards'
                      : ` that ask for a ${credLab}`}
                    . Bars are openings; colour is whether anything VSCS runs leads there.
                  </>
                ) : (
                  <>
                    The {TOP} largest of {fmt(REACH.allOpen)} openings a year, with no
                    filter at all. {fmt(REACH.nonCredOpen)} of those openings ask for no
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
                    `, ${reached} have a VSCS programme leading into them. The largest that ` +
                    `does not is ${firstGap ? firstGap.n : '—'}, at ` +
                    `${firstGap ? fmt(Math.round(firstGap.o)) : '—'} openings a year.`
                  : `${noCredTop.length} of Vermont's ${TOP} largest hiring needs ask for no ` +
                    `college credential — ${fmt(Math.round(noCredOpen))} openings a year. ` +
                    `Judging a college against that list is the comparison the other view refuses.`,
              }}
              src="Openings are a Vermont annual average · completions are the most recent year · programmes placed by the national guide to what they lead to"
              data={{
                cols: [
                  { k: 'n', label: 'Occupation', get: (r) => r.n },
                  { k: 'o', label: 'Openings a year', kind: 'num', get: (r) => r.o },
                  { k: 'j', label: 'Jobs today', kind: 'num', get: (r) => r.j },
                  { k: 't', label: 'Credential asked', get: (r) => r.t },
                  {
                    k: 'st',
                    label: 'Does VSCS train for it?',
                    get: (r) => STATE[stateOf(r)].lab,
                  },
                  { k: 'w', label: 'If not, why', get: (r) => (r.w ? WHY[r.w] : '—') },
                  { k: 'p', label: 'Graduates a year per 100 openings', kind: 'num1', get: (r) => r.p },
                  { k: 'm', label: 'Typical pay', kind: 'money', get: (r) => r.m },
                ],
                rows: pool,
                label: isCred ? `hiring-needs-${cred}` : 'hiring-needs-all',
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
                        right: r.p === undefined || r.p === null ? '—' : r.p.toFixed(1),
                        onClick: () => select(r.s),
                        active: active === r.s,
                        extra: [
                          ['Does VSCS train for it?', STATE[k].lab],
                          ...(r.w ? [['Why not', WHY[r.w]]] : []),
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
                      rightHead: 'PER 100',
                      clickHint: 'Click for this occupation’s figures',
                      aria: 'Vermont openings a year by occupation, coloured by whether a VSCS programme leads there',
                    }}
                  />
                )}
              </Split>
              <div className="obswarn">
                <p>
                  <strong>This counts the catalogue, not the volume.</strong> A programme
                  leading somewhere is not the same as students taking it: across all
                  credential-level openings VSCS produces about{' '}
                  {((REACH.nComp / REACH.credOpen) * 100).toFixed(1)} completions per 100.
                  &ldquo;Per 100&rdquo; is graduates attributed to an occupation against its
                  openings, never the share of jobs filled.
                </p>
                <p>
                  <strong>&ldquo;Cannot tell&rdquo; is a gap in measurement, not in
                  provision.</strong> Those jobs are entered with a certificate earned
                  outside a degree &mdash; nursing assistant, commercial driving, dental
                  assisting. Those courses often carry no college credit, and the graduate
                  counts behind this page cover credit-bearing awards only, so VSCS may
                  already train for them without it appearing here.
                </p>
              </div>
            </Panel>
          );
        }}
      </PickerPair>
    </>
  );
}
