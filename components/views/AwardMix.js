'use client';

import { AWARDMIX } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel } from '../ui';
import { RankedBars } from '../charts';
import { SERIES } from '@/lib/brand';

/**
 * PRODUCTION BY AWARD -- from the coded study histories
 * ----------------------------------------------------
 * This counted a single year of credentials as the institutions reported them.
 * It now counts what people who studied at CCV or Vermont State say they
 * earned, coded to one award vocabulary.
 *
 * The swap is not cosmetic and the two are not interchangeable:
 *
 *   the year's awards    complete, one year, counted per award -- one person
 *                        earning two credentials is two
 *   study histories      many years, counted per person, and it follows the
 *                        same student across both institutions. But it sees
 *                        only people who keep a public profile, and three in
 *                        ten records in the window name no award level at all.
 *
 * The mix leans further toward the associate degree here than the single-year
 * federal count does, which is what a person-level count of a pool CCV
 * dominates would be expected to do. Treat it as the shape of what VSCS
 * students report earning, not as a production total.
 */
export default function AwardMix() {
  const A = AWARDMIX;
  const top = A.rows[0];

  return (
    <>
      <HowTo>
        What VSCS students say they earned, before any comparison with the labour market.
        Each record is one credential; a person who earned two appears twice.{' '}
        <strong>These are self-reported</strong> &mdash; the count is of people who keep a
        public study history, not of everyone VSCS taught.
      </HowTo>
      <Panel
        title="What credentials do VSCS students report earning?"
        cap={
          <>
            <strong>{fmt(A.n)} finished credentials</strong> held by {fmt(A.people)} people
            who studied at CCV or Vermont State and finished between {A.from} and {A.to}.
            Hover for the count and the split between the two institutions.
          </>
        }
        note={{
          text:
            top.a +
            ' is the most common, at ' +
            top.sh.toFixed(1) +
            '% of the credentials in this window — ' +
            fmt(top.c) +
            ' of ' +
            fmt(A.n) +
            '.',
        }}
        src={`Coded study histories · finished ${A.from}–${A.to} · self-reported`}
        data={{
          cols: [
            { k: 'a', label: 'Award level', get: (r) => r.a },
            { k: 'c', label: 'Credentials', kind: 'num', get: (r) => r.c },
            { k: 'sh', label: 'Share', kind: 'rate', get: (r) => r.sh },
            ...A.byInst.map((x) => ({
              k: x.i,
              label: x.i,
              kind: 'num',
              get: (r) => r.inst[x.i] || 0,
            })),
          ],
          rows: A.rows,
          label: 'vscs-award-mix',
          initialSort: { k: 'c', dir: -1 },
          unit: 'award levels',
        }}
      >
        <RankedBars
          rows={A.rows.map((r, i) => ({
            label: r.a,
            value: r.sh,
            color: SERIES[i % SERIES.length],
            extra: [
              ['Credentials', fmt(r.c)],
              ...A.byInst.map((x) => [x.i, fmt(r.inst[x.i] || 0)]),
            ],
          }))}
          opts={{
            mode: 'pct',
            dec: 1,
            labelWidth: 300,
            valueLabel: 'Share of credentials in this window',
            aria: 'Share of VSCS credentials by award level',
          }}
        />
        <div className="obswarn">
          <p>
            <strong>Three in ten records name no award level.</strong> {fmt(A.noLevel)} of
            the {fmt(A.winRecords)} study records in this window say where the person
            studied and not what they earned, so they are outside the mix above. A further{' '}
            {fmt(A.unfinished)} are unfinished and {fmt(A.nonCred)} report no credential.
          </p>
          <p>
            <strong>This is a shape, not a production total.</strong> It counts people who
            keep a public study history, which leans toward those who went on to
            office-based work, and it cannot say how long a certificate ran &mdash; the
            coded vocabulary has one bucket where the award itself may be twelve weeks or
            two years.
          </p>
        </div>
      </Panel>
    </>
  );
}
