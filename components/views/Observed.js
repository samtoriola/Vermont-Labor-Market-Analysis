'use client';

import { useState } from 'react';
import { OBS } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel, Picker } from '../ui';
import { RankedBars } from '../charts';
import { shortLabel } from '@/lib/labels';

/**
 * OBSERVED DEMAND AND SUPPLY
 * --------------------------
 * Every other VSCS panel on this tab is modelled: completions spread across the
 * occupations a programme's code links to. This one is not. Demand is three
 * years of Vermont job postings; supply is the people VSCS taught, placed by
 * the work they are actually doing now. Both sides are coded by the same model,
 * so the taxonomy is applied once rather than reconciled between two vendors.
 *
 * SHARES, NOT A FILL RATE
 * -----------------------
 * Demand is a three-year flow of postings and supply is a stock of people
 * currently employed, so the two cannot be divided into anything meaningful.
 * The panel compares each side's SHARE of its own total, which is a question
 * the units do support: of everything Vermont advertises for, how much is this
 * kind of work, and of the VSCS people now working here, how many do it.
 *
 * The gap between those two shares is the finding, and it is the only number
 * here worth arguing about.
 */

const VIEWS = [
  { id: 'gap', label: 'Where the shares differ' },
  { id: 'demand', label: 'By demand' },
  { id: 'supply', label: 'By supply' },
];

export default function Observed() {
  const [open, setOpen] = useState(null);

  return (
    <Picker id="obs" label="Order by" options={VIEWS}>
      {(view) => {
        const rows = OBS.groups.slice();
        if (view === 'gap') rows.sort((a, b) => b.gap - a.gap);
        if (view === 'demand') rows.sort((a, b) => b.d - a.d);
        if (view === 'supply') rows.sort((a, b) => b.u - a.u);

        const live = rows.some((r) => r.f === open) ? open : null;
        const det = live ? OBS.detail[live] || [] : [];

        return (
          <>
            <HowTo>
              Vermont&rsquo;s job postings over the last three years, set against the people
              VSCS taught who are working here now. <strong>Both sides are read the same
              way</strong> &mdash; each occupation as a share of its own total &mdash; because
              postings over three years and people employed today are not the same kind of
              count and cannot be divided into one another.
            </HowTo>
            <Panel
              title={
                view === 'gap'
                  ? 'Where VSCS supply and Vermont demand sit differently'
                  : view === 'demand'
                    ? 'What Vermont advertises for'
                    : 'What VSCS people do here'
              }
              cap={
                <>
                  <strong>{fmt(OBS.demandTotal)} postings</strong> over {OBS.window}, against{' '}
                  <strong>{fmt(OBS.supplyInVt)}</strong> VSCS people working in Vermont &mdash;{' '}
                  {Math.round((OBS.supplyInVt / OBS.supplyAll) * 100)}% of the{' '}
                  {fmt(OBS.supplyAll)} whose current job is known. Groups with fewer than{' '}
                  {OBS.minDemand} postings are left out: a share needs a base worth dividing by.
                </>
              }
              note={{
                text:
                  view === 'gap'
                    ? 'Management is the widest gap on the supply side; sales, food service and transport on the demand side.'
                    : 'Click a bar for the occupations inside the group.',
              }}
              src="Postings are the last three years · supply is each person’s current job, not the programme they studied"
              data={{
                cols: [
                  { k: 'f', label: 'Occupation group', get: (r) => r.f },
                  { k: 'd', label: 'Postings, 3 years', kind: 'num', get: (r) => r.d },
                  { k: 'dsh', label: 'Share of postings', kind: 'rate', get: (r) => r.dsh },
                  { k: 'u', label: 'VSCS people here', kind: 'num', get: (r) => r.u },
                  { k: 'ssh', label: 'Share of VSCS people', kind: 'rate', get: (r) => r.ssh },
                  { k: 'gap', label: 'Supply share minus demand share', kind: 'pp', get: (r) => r.gap },
                ],
                rows: OBS.groups,
                label: 'observed-demand-supply',
                initialSort: { k: 'd', dir: -1 },
                unit: 'occupation groups',
              }}
            >
              <RankedBars
                rows={rows.map((r) => ({
                  label: shortLabel(r.f),
                  // The bar is the measure the view is ordered by, so switching
                  // the order never leaves the bar meaning something else.
                  value: view === 'gap' ? r.gap : view === 'demand' ? r.dsh : r.ssh,
                  color: view === 'gap' ? (r.gap >= 0 ? '--s1' : '--s2') : '--s1',
                  right: view === 'gap' ? null : fmt(view === 'demand' ? r.d : r.u),
                  onClick: () => setOpen(live === r.f ? null : r.f),
                  active: live === r.f,
                  extra: [
                    ['Postings, last 3 years', fmt(r.d)],
                    ['Share of all postings', r.dsh.toFixed(1) + '%'],
                    ['VSCS people working here', fmt(r.u)],
                    ['Share of those people', r.ssh.toFixed(1) + '%'],
                    ['Supply share minus demand share', (r.gap > 0 ? '+' : '') + r.gap.toFixed(1) + ' pp'],
                  ],
                }))}
                opts={{
                  // The gap is one share minus another, which is points, not
                  // percent. Labelling it '%' is how "+11.8 pp" gets read aloud
                  // as "11.8% more", and format.js grew the pp mode for exactly
                  // this. The other two views are genuine shares.
                  mode: view === 'gap' ? 'pp' : 'pct',
                  dec: 1,
                  signed: view === 'gap',
                  labelWidth: 236,
                  keepFill: true,
                  valueLabel:
                    view === 'gap'
                      ? 'Supply share minus demand share'
                      : view === 'demand'
                        ? 'Share of Vermont postings'
                        : 'Share of VSCS people working here',
                  valueHead: view === 'gap' ? 'DIFFERENCE' : 'SHARE',
                  rightHead: view === 'gap' ? null : view === 'demand' ? 'POSTINGS' : 'PEOPLE',
                  clickHint: 'Click for the occupations inside it',
                  aria: 'Vermont demand and VSCS supply by occupation group',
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
                  <strong>Read the demand side as a shape, not a level.</strong> Only about
                  three in ten Vermont postings carry an occupation code, and the coded
                  share is not a scale model of the whole &mdash; against the coding used
                  elsewhere on this dashboard, barely a quarter of occupations sit within
                  25% of the same share. The supply side does not have this problem: every
                  job record in the VSCS set is coded.
                </p>
                <p>
                  <strong>The supply side counts people who keep a public work profile.</strong>{' '}
                  That group leans white-collar and mobile, so the people most likely to be
                  missing are those who stayed in Vermont in local, non-desk work.
                </p>
              </div>
            </Panel>
          </>
        );
      }}
    </Picker>
  );
}
