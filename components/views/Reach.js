'use client';

import { useState } from 'react';
import { REACH } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { shortLabel } from '@/lib/labels';
import { HowTo, Panel, PickerPair } from '../ui';
import { RankedBars } from '../charts';

/**
 * What VSCS programs lead into, against what Vermont is hiring for.
 *
 * THE THIRD STATE IS THE POINT
 * ----------------------------
 * Two states would read as a scorecard: reached, or a gap. The third says the
 * question cannot be answered here, and it covers 2,036 openings a year --
 * nursing assistants, commercial driving, dental assisting. Those are entered
 * with a certificate earned outside a degree, usually taught without credit,
 * and the completions file behind this page counts credit-bearing awards only.
 * Reporting them as a shortfall would be reporting a gap in measurement as a
 * gap in provision, and the two call for different responses: one is a
 * curriculum decision, the other is a phone call to CCV.
 *
 * WHY THE NOTE SITS UNDER THE LIST
 * --------------------------------
 * The two states that need explaining get a note beneath the chart rather than
 * a caveat elsewhere, because the reader who needs it is the one looking at the
 * list. On "none does" it is four counted reasons, about half of them outside
 * anything VSCS could change -- which is the first thing anyone reading 5,262
 * as a to-do list needs to know.
 */

const SIDES = [
  { id: '0', label: 'A VSCS program leads here' },
  { id: '1', label: 'None does' },
  { id: '2', label: 'Can’t tell' },
];
const TIERS = [
  { id: 'All', label: 'Any' },
  { id: 'Sub-baccalaureate', label: 'Certificate or associate' },
  { id: "Bachelor's", label: 'Bachelor’s degree' },
  { id: 'Graduate / professional', label: 'Graduate degree' },
];
// Ocean where a route exists, Ember where none does, grey where the question
// cannot be answered. Grey is the dashboard's existing mark for absence -- Q6
// already uses --ink-3 where no graduate reaches a group -- and absence of
// information is not a result on the good/bad axis. The categorical --s2 here,
// never --bad: brand.js reserves the semantic pair and forbids reusing it as a
// series colour.
const BAND_COLOR = ['--s1', '--s2', '--ink-3'];
const SAY = [
  'A VSCS program leads to every one of them.',
  'No VSCS program leads to any of them.',
  'These are entered with a certificate earned outside a degree, which the ' +
    'graduate counts behind this page leave out — so this cannot say whether ' +
    'VSCS trains for them.',
];
const CAP = 22;

export default function Reach() {
  const [fam, setFam] = useState(null);

  return (
    <PickerPair
      id="reach"
      aLabel="Side"
      a={SIDES}
      bLabel="Credential the job asks for"
      b={TIERS}
    >
      {(side, tier) => {
        const band = Number(side);
        const set = REACH.occ.filter(
          (r) => r.b === band && (tier === 'All' || r.t === tier)
        );
        const open = set.reduce((a, r) => a + r.o, 0);
        const share = REACH.credOpen ? (open / REACH.credOpen) * 100 : 0;
        const color = BAND_COLOR[band];

        // Groups, largest first. One holding a fraction of an opening prints as
        // zero, which reads as a fault rather than as a small number.
        const byFam = {};
        set.forEach((r) => {
          byFam[r.f] = (byFam[r.f] || 0) + r.o;
        });
        const groups = Object.keys(byFam)
          .map((k) => ({ f: k, o: byFam[k] }))
          .filter((g) => Math.round(g.o) >= 1)
          .sort((a, b) => b.o - a.o);

        const live = groups.some((g) => g.f === fam) ? fam : null;
        const det = (live ? set.filter((r) => r.f === live) : set)
          .slice()
          .sort((a, b) => b.o - a.o);
        const show = det.slice(0, CAP);

        // Computed, not written. The hand-written version of this line claimed
        // nursing supplied more graduates against its openings than anything
        // else; it leads on graduates but not on the ratio, which belongs to
        // much smaller occupations. A rule that reads the rows cannot drift
        // like that when the data moves.
        const big = det.filter((r) => r.g !== undefined).sort((a, b) => b.g - a.g)[0];

        return (
          <>
            <HowTo>
              Vermont&rsquo;s job openings that ask for a credential VSCS awards, split by
              whether any VSCS program leads to that work. <strong>The third side is the one
              to read carefully</strong> &mdash; those jobs are entered with a certificate
              earned outside a degree, and the graduate counts behind this page do not cover
              them, so it marks what cannot be measured rather than what is missing.
            </HowTo>
            <Panel
              title={live || 'Vermont openings that ask for a credential VSCS awards'}
              cap={
                <>
                  <strong>{fmt(Math.round(open))} openings a year</strong>, across{' '}
                  <strong>{set.length}</strong> kinds of job —{' '}
                  <strong>{share.toFixed(0)}%</strong> of every Vermont opening that asks
                  for a credential VSCS awards. {SAY[band]}
                </>
              }
              src={'Openings are an annual average, 2021–2025 · graduates are 2024 awards'}
              note={{
                text:
                  band === 0
                    ? big
                      ? big.n +
                        ' draws the most graduates of any job here — ' +
                        big.g.toFixed(1) +
                        ' a year against ' +
                        fmt(Math.round(big.o)) +
                        ' openings, or ' +
                        (big.p === null ? '—' : big.p.toFixed(1)) +
                        ' per 100.'
                      : 'No job in this selection draws a graduate.'
                    : band === 1
                      ? 'About half of this is outside anything VSCS could change. The note under the list counts which half.'
                      : 'This side is a gap in what can be measured, not a gap in what VSCS offers.',
              }}
              data={{
                cols: [
                  { k: 'n', label: 'Job', get: (r) => r.n },
                  { k: 'f', label: 'Occupation group', get: (r) => r.f },
                  { k: 'o', label: 'Openings a year', kind: 'num', get: (r) => r.o },
                  { k: 'm', label: 'Typical pay', kind: 'money', get: (r) => r.m },
                  {
                    k: 'g',
                    label: 'Graduates a year',
                    kind: 'num1',
                    get: (r) => (r.g === undefined ? null : r.g),
                  },
                  {
                    k: 'p',
                    label: 'Graduates per 100 openings',
                    kind: 'num1',
                    get: (r) => (r.p === undefined ? null : r.p),
                  },
                ],
                rows: det,
                label: 'reach-' + side,
                initialSort: { k: 'o', dir: -1 },
                unit: 'jobs',
              }}
            >
              <div className="reachstack">
                <div>
                  <h4 className="reachhead">
                    Occupation group{' '}
                    <span>
                      {live
                        ? '— showing ' + live + ', click it again for all of them'
                        : '— click one to open the jobs inside it'}
                    </span>
                  </h4>
                  <RankedBars
                    rows={groups.map((g) => ({
                      label: shortLabel(g.f),
                      value: g.o,
                      color,
                      onClick: () => setFam(live === g.f ? null : g.f),
                      active: live === g.f,
                    }))}
                    opts={{
                      labelWidth: 248,
                      keepFill: true,
                      valueLabel: 'Openings a year',
                      valueHead: 'OPENINGS',
                      clickHint: 'Click to open the jobs inside it',
                      aria: 'Openings a year by occupation group',
                    }}
                  />
                </div>
                <div>
                  <h4 className="reachhead">
                    {live ? 'Jobs in ' + live : 'Every job on this side'}{' '}
                    <span>— most openings first</span>
                    {live ? (
                      <button type="button" className="reachclear" onClick={() => setFam(null)}>
                        Show all groups
                      </button>
                    ) : null}
                  </h4>
                  <RankedBars
                    rows={show.map((r) => ({
                      label: shortLabel(r.n),
                      // The bar is openings on all three sides, so switching
                      // sides never changes what its length means. Where a
                      // route exists, supply rides beside it as two figures
                      // rather than as a second scale to decode.
                      value: r.o,
                      color,
                      right:
                        band === 0
                          ? r.p === undefined || r.p === null
                            ? '—'
                            : r.p.toFixed(1)
                          : undefined,
                      right2: band === 0 ? (r.g || 0).toFixed(1) : undefined,
                      extra: [
                        ['Openings a year', fmt(Math.round(r.o))],
                        ['Typical pay', r.m ? money(r.m) : '—'],
                        ['Credential the job asks for', r.t],
                        ...(band === 0
                          ? [
                              ['Graduates a year', (r.g || 0).toFixed(1)],
                              ['Graduates per 100 openings', r.p === null ? '—' : r.p.toFixed(1)],
                              ['Largest program feeding it', (r.by || ['—'])[0]],
                            ]
                          : []),
                        ...(r.x ? [['Read this first', r.x]] : []),
                      ],
                    }))}
                    opts={{
                      labelWidth: 300,
                      valueLabel: 'Openings a year',
                      valueHead: 'OPENINGS',
                      rightHead: band === 0 ? 'PER 100' : undefined,
                      rightHead2: band === 0 ? 'GRADS' : undefined,
                      aria: 'Openings a year by job',
                    }}
                  />
                  {det.length > show.length ? (
                    <p className="cap">
                      Showing the {CAP} largest of {det.length}. {det.length - show.length}{' '}
                      smaller ones are in the table below.
                    </p>
                  ) : null}
                  {band === 1 ? <WhyNone /> : null}
                  {band === 2 ? <WhyUnknown /> : null}
                </div>
              </div>
            </Panel>
          </>
        );
      }}
    </PickerPair>
  );
}

/** Four counted reasons, and how much of the total is VSCS's to act on. */
function WhyNone() {
  const max = REACH.why.length ? REACH.why[0].pct : 100;
  return (
    <div className="reachwhy">
      <h4>Why no VSCS program leads to these</h4>
      <p className="lede">
        Four reasons, and they split about evenly. Roughly{' '}
        <strong>{REACH.whyActionable}%</strong> is work VSCS could decide to train for. The
        rest is outside anything it could change.
      </p>
      {REACH.why.map((w) => (
        <div className="reachwrow" key={w.k}>
          <span className="sh">
            <i style={{ width: (w.pct / max) * 100 + '%' }} />
          </span>
          <span className="tx">
            <strong>{w.lab}</strong>
            <span>{w.ex.join(', ')}.</span>
          </span>
          <span className="no">
            {fmt(w.o)}
            <i>{w.pct}% of them</i>
          </span>
        </div>
      ))}
    </div>
  );
}

/** One reason, and the three things that would settle it. */
function WhyUnknown() {
  return (
    <div className="reachwhy">
      <h4>Why this cannot say</h4>
      <p className="lede">
        These jobs are entered with a certificate earned outside a degree — nursing
        assistant, commercial driving, dental assisting. Those courses are often short and
        carry no college credit, and{' '}
        <strong>the graduate counts behind this page cover credit-bearing awards only</strong>
        . So VSCS, and the community college in particular, may already train for these
        without it appearing anywhere here.
      </p>
      <p className="lede">Three things would answer it:</p>
      <ul>
        <li>The community college’s own records of the short courses it runs</li>
        <li>Vermont’s list of approved training providers, which covers much of this work</li>
        <li>
          State certification counts, such as the nurse aide registry or commercial licences
          issued
        </li>
      </ul>
    </div>
  );
}
