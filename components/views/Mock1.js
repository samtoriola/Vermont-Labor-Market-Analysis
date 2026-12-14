'use client';

import { REACH } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel, Picker, Legend } from '../ui';
import { RankedBars } from '../charts';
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
 * Status is colour, not a column: the label that would carry it ("no route, and
 * no course of study anywhere is linked to this job") is a sentence, and a
 * sentence per row at this width is a wall. It rides the tooltip and the table.
 *
 * NOT A FILL RATE. "Per 100" is graduates attributed to an occupation against
 * its openings. Nobody is observed entering a job.
 */
const TOP = 20;

const VIEWS = [
  { id: 'cred', label: 'Jobs asking for a college credential' },
  { id: 'all', label: 'Every job in Vermont' },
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
  const cred = all.filter((r) => r.c);

  const pools = { all, cred };
  const reachedInTop = cred.slice(0, TOP).filter((r) => r.b === 0).length;
  const firstGap = cred.slice(0, TOP).find((r) => r.b === 1);
  const noCredTop = all.slice(0, TOP).filter((r) => !r.c);
  const noCredOpen = noCredTop.reduce((s, r) => s + r.o, 0);

  return (
    <>
      <HowTo>
        Vermont&rsquo;s hiring, largest first, with what trains for each beside it. A job
        counts as reached when a VSCS programme that produced graduates in 2024 is linked
        to it &mdash; <strong>the catalogue, not the volume</strong>. Nobody is observed
        entering a job.
      </HowTo>
      <Picker id="mock1-view" label="Show" options={VIEWS}>
        {(view) => {
          const pool = pools[view];
          const rows = pool.slice(0, TOP);
          const isCred = view === 'cred';
          // Only the states actually drawn. A key for a colour nowhere on the
          // chart reads as a row the reader has failed to find.
          const present = new Set(rows.map(stateOf));
          const shown = Object.keys(STATE).filter((k) => present.has(k));
          return (
            <Panel
              title="Vermont's biggest hiring needs — does VSCS train for them?"
              cap={
                isCred ? (
                  <>
                    The {TOP} largest of {fmt(REACH.credOpen)} openings a year that ask for a
                    credential VSCS awards. Bars are openings; colour is whether anything VSCS
                    runs leads there.
                  </>
                ) : (
                  <>
                    The {TOP} largest of {fmt(REACH.allOpen)} openings a year, with no filter
                    at all. {fmt(REACH.nonCredOpen)} of those openings ask for no college
                    credential, which is what the other view sets aside.
                  </>
                )
              }
              note={{
                text: isCred
                  ? `Of the ${TOP} largest hiring needs that ask for a college credential, ` +
                    `${reachedInTop} have a VSCS programme leading into them. The largest that ` +
                    `does not is ${firstGap ? firstGap.n : '—'}, at ` +
                    `${firstGap ? fmt(firstGap.o) : '—'} openings a year.` 
                  : `${noCredTop.length} of Vermont's ${TOP} largest hiring needs ask for no ` +
                    `college credential — ${fmt(noCredOpen)} openings a year. Judging a ` +
                    `college against that list is the comparison the other view refuses.`,
              }}
              src="Openings are a Vermont annual average · completions are the most recent year · programmes placed by the national guide to what they lead to"
              data={{
                cols: [
                  { k: 'n', label: 'Occupation', get: (r) => r.n },
                  { k: 'o', label: 'Openings a year', kind: 'num', get: (r) => r.o },
                  { k: 't', label: 'Credential asked', get: (r) => r.t },
                  {
                    k: 'st',
                    label: 'Does VSCS train for it?',
                    get: (r) => STATE[stateOf(r)].lab,
                  },
                  {
                    k: 'w',
                    label: 'If not, why',
                    get: (r) => (r.w ? WHY[r.w] : '—'),
                  },
                  { k: 'p', label: 'Graduates per 100 openings', kind: 'num1', get: (r) => r.p },
                  { k: 'm', label: 'Typical pay', kind: 'money', get: (r) => r.m },
                ],
                rows: pool,
                label: isCred ? 'hiring-needs-credential' : 'hiring-needs-all',
                initialSort: { k: 'o', dir: -1 },
                unit: 'occupations',
              }}
            >
              <RankedBars
                rows={rows.map((r) => {
                  const k = stateOf(r);
                  return {
                    label: shortLabel(r.n),
                    value: r.o,
                    color: STATE[k].col,
                    right: r.p === undefined || r.p === null ? '—' : r.p.toFixed(1),
                    extra: [
                      ['Does VSCS train for it?', STATE[k].lab],
                      ...(r.w ? [['Why not', WHY[r.w]]] : []),
                      ...(r.by ? [['Programmes leading here', r.by.join(' · ')]] : []),
                      ['Credential asked', r.t],
                      ...(r.m ? [['Typical pay', '$' + fmt(r.m)]] : []),
                    ],
                  };
                })}
                opts={{
                  labelWidth: 300,
                  valueLabel: 'Openings a year',
                  valueHead: 'OPENINGS',
                  rightHead: 'PER 100',
                  aria: 'Vermont openings a year by occupation, coloured by whether a VSCS programme leads there',
                }}
              />
              <Legend
                labels={shown.map((k) => STATE[k].lab)}
                colors={shown.map((k) => STATE[k].col)}
              />
              <div className="obswarn">
                <p>
                  <strong>This counts the catalogue, not the volume.</strong> A programme
                  leading somewhere is not the same as students taking it: across all
                  credential-level openings VSCS produces about{' '}
                  {((REACH.nComp / REACH.credOpen) * 100).toFixed(1)} completions per 100. &ldquo;Per 100&rdquo; is graduates attributed to an
                  occupation against its openings, never the share of jobs filled.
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
      </Picker>
    </>
  );
}
