'use client';

import { useState } from 'react';
import { OBS } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel } from '../ui';
import { RankedBars } from '../charts';
import { shortLabel } from '@/lib/labels';

/**
 * OBSERVED DEMAND AND SUPPLY
 * --------------------------
 * Shaped like Against demand on purpose: one bar per occupation group, one
 * ratio, the demand count on the right. The first cut of this panel had three
 * orderings and a diverging gap chart, which asked the reader to hold two
 * shares and a subtraction in their head before anything meant anything.
 *
 * What is different from Against demand is where both sides come from. There,
 * supply is modelled -- completions spread across the occupations a programme's
 * code links to. Here nothing is modelled: supply is the people VSCS taught,
 * placed by the work they are actually doing now, and demand is three years of
 * postings. Both sides are coded by the same model, so the taxonomy is applied
 * once rather than reconciled between two vendors.
 *
 * NOT A FILL RATE, for the same reason Against demand's number is not one, and
 * one more besides: postings are a three-year flow while the people are a stock
 * employed today. The ratio ranks groups against each other. It does not say
 * what share of Vermont's advertised jobs VSCS people fill, and no figure here
 * can.
 */
export default function Observed() {
  const [open, setOpen] = useState(null);

  const rows = OBS.groups
    .slice()
    .map((r) => ({ ...r, per: r.d ? (r.u / r.d) * 100 : null }))
    .sort((a, b) => (b.per || 0) - (a.per || 0));

  const live = rows.some((r) => r.f === open) ? open : null;
  const det = live ? OBS.detail[live] || [] : [];
  const top = rows[0];

  return (
    <>
      <HowTo>
        The people VSCS taught who are working in Vermont now, set against what Vermont has
        advertised for over the last three years. <strong>Neither side is modelled</strong>{' '}
        &mdash; the people are placed by the job they actually hold, not by what their
        programme maps to.
      </HowTo>
      <Panel
        title="VSCS people against what Vermont advertises for"
        cap={
          <>
            <strong>{fmt(OBS.supplyInVt)} people</strong> working in Vermont, against{' '}
            <strong>{fmt(OBS.demandTotal)} postings</strong> over {OBS.window}. Groups with
            fewer than {OBS.minDemand} postings are left out: a ratio needs a base worth
            dividing by.
          </>
        }
        note={{
          text:
            top && top.per
              ? shortLabel(top.f) +
                ' has the most VSCS people for the work advertised — ' +
                top.per.toFixed(1) +
                ' for every 100 postings, against ' +
                ((OBS.supplyTotal / OBS.demandTotal) * 100).toFixed(1) +
                ' across all groups.'
              : 'Click a bar for the occupations inside the group.',
        }}
        src="Postings are the last three years · each person is counted by the job they hold now"
        data={{
          cols: [
            { k: 'f', label: 'Occupation group', get: (r) => r.f },
            { k: 'u', label: 'VSCS people here', kind: 'num', get: (r) => r.u },
            { k: 'd', label: 'Postings, 3 years', kind: 'num', get: (r) => r.d },
            { k: 'per', label: 'People per 100 postings', kind: 'num1', get: (r) => r.per },
            { k: 'ssh', label: 'Share of VSCS people', kind: 'rate', get: (r) => r.ssh },
            { k: 'dsh', label: 'Share of postings', kind: 'rate', get: (r) => r.dsh },
          ],
          rows,
          label: 'observed-demand-supply',
          initialSort: { k: 'per', dir: -1 },
          unit: 'occupation groups',
        }}
      >
        <RankedBars
          rows={rows.map((r) => ({
            label: shortLabel(r.f),
            value: r.per || 0,
            // Grey where VSCS has nobody in that work. That is an absent
            // pipeline rather than a thin one, and the two should not look
            // the same -- the same rule Against demand uses.
            color: r.u > 0 ? '--s1' : '--ink-3',
            right: fmt(r.d),
            onClick: () => setOpen(live === r.f ? null : r.f),
            active: live === r.f,
            extra: [
              ['VSCS people working here', fmt(r.u)],
              ['Postings, last 3 years', fmt(r.d)],
              ['Share of all VSCS people here', r.ssh.toFixed(1) + '%'],
              ['Share of all postings', r.dsh.toFixed(1) + '%'],
            ],
          }))}
          opts={{
            dec: 1,
            labelWidth: 236,
            keepFill: true,
            valueLabel: 'VSCS people per 100 postings',
            valueHead: 'PER 100',
            rightHead: 'POSTINGS',
            clickHint: 'Click for the occupations inside it',
            aria: 'VSCS people per 100 Vermont postings, by occupation group',
          }}
        />
        {live ? (
          <div className="obsdet">
            <h4>Inside {live}</h4>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>Occupation</th>
                    <th className="n">Postings, 3 years</th>
                    <th className="n">VSCS people here</th>
                  </tr>
                </thead>
                <tbody>
                  {det.map((x) => (
                    <tr key={x.s}>
                      <td>{x.n}</td>
                      <td className="n">{fmt(x.d)}</td>
                      <td className="n">{x.u ? fmt(x.u) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {det.length === 0 ? (
              <p className="cap">No occupation in this group clears 25 postings.</p>
            ) : null}
          </div>
        ) : null}
        <div className="obswarn">
          <p>
            <strong>This ranks groups against each other. It is not a fill rate.</strong>{' '}
            Postings are three years of advertising and the people are a count of who is
            employed today, so the two are different kinds of number. Nothing here says what
            share of Vermont&rsquo;s advertised jobs VSCS people fill.
          </p>
          <p>
            <strong>Read the postings as a shape, not a level.</strong> About three in ten
            Vermont postings carry an occupation code, and the coded share is not a scale
            model of the whole. The people do not have this problem &mdash; every one of
            their job records is coded &mdash; but they are people who keep a public work
            profile, which leans white-collar and mobile.
          </p>
        </div>
      </Panel>
    </>
  );
}
