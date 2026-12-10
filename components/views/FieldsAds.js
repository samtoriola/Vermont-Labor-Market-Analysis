'use client';

import { MATCH } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel } from '../ui';
import { RankedBars } from '../charts';
import { Split } from '../Detail';
import { shortLabel } from '@/lib/labels';

/**
 * FIELDS AND ADS
 * --------------
 * Where a year of VSCS graduates is headed, against where Vermont's
 * advertising is. Both sides are shares of their own total, because the two
 * are different kinds of quantity -- one year of graduates, three years of
 * advertisements -- and dividing one by the other would read as a fill rate
 * and be nothing of the sort.
 *
 * THE BRIDGE IS THE POINT OF THIS PANEL. Everywhere else on the tab a
 * completion is placed by the occupations its programme code links to. That
 * national mapping says *literally zero* VSCS graduates head into Sales, Food
 * Preparation, Construction or Building & Grounds -- 23% of Vermont's
 * advertising between them -- because no programme code points there. Here a
 * completion is placed by where VSCS graduates are observed to land: 16,666
 * people hold both a coded programme and a coded current job, covering 98.5%
 * of completions. The crosswalk's own figure is kept in the table so the two
 * can be compared rather than one quietly replacing the other.
 *
 * MANAGEMENT IS OVERSTATED and the page says so. "General and Operations
 * Manager" is a catch-all in self-reported titles and tops four of the largest
 * programme families, which no outside evidence supports at that size.
 */
export default function FieldsAds() {
  const rows = MATCH.groups;
  const flagged = MATCH.catchAll;
  // The reading names the largest divergence, but not the group the page goes on
  // to tell you to discount -- a read-out leading with the one row under a
  // caveat argues against itself. The flagged row keeps its bar, its figures and
  // its own paragraph; it just does not get to be the sentence.
  const sound = rows.filter((r) => !flagged || r.f !== flagged.f);
  const over = sound.slice().sort((a, b) => b.gap - a.gap)[0];
  const under = sound.slice().sort((a, b) => a.gap - b.gap)[0];

  // The groups the programme-code mapping sends nobody to. Named and summed
  // from the same filter: a hand-written list beside a computed total is how a
  // sentence ends up naming four groups while its figure covers six.
  const zero = rows.filter((r) => r.modsh === 0).sort((a, b) => b.dsh - a.dsh);
  const zeroShare = zero.reduce((s, r) => s + r.dsh, 0);
  const zeroNames = zero
    .map((r) => shortLabel(r.f))
    .reduce((s, n, i) => (i === 0 ? n : i === zero.length - 1 ? s + ' and ' + n : s + ', ' + n), '');

  const detail = (r) => ({
    label: 'Occupation group',
    title: r.f,
    stats: [
      [r.ush.toFixed(1) + '%', 'Of VSCS graduates'],
      [r.dsh.toFixed(1) + '%', 'Of Vermont ads'],
      [fmt(r.d), 'Ads, 3 years'],
    ],
    note:
      r.gap >= 0
        ? 'A larger share of VSCS graduates than of Vermont advertising, by ' +
          r.gap.toFixed(1) +
          ' points.'
        : 'A smaller share of VSCS graduates than of Vermont advertising, by ' +
          Math.abs(r.gap).toFixed(1) +
          ' points.',
    cols: ['Occupation', 'Ads', 'Graduates'],
    rows: (MATCH.detail[r.f] || []).map((x) => [x.n, fmt(x.d), x.u ? x.u.toFixed(0) : '—']),
  });

  return (
    <>
      <HowTo>
        Where a year of VSCS graduates is headed, against where Vermont&rsquo;s advertising
        is. <strong>The bar is the graduates, the line is the advertising</strong> &mdash;
        each a share of its own total, so the gap between them is what to read.{' '}
        Graduates are placed by where VSCS graduates actually land, not by where their
        programme is meant to lead.
      </HowTo>
      <Panel
        title="Where the graduates head, where the ads are"
        cap={
          <>
            <strong>{fmt(MATCH.nComp)} completions</strong> against{' '}
            <strong>{fmt(MATCH.adsCoded)} ads</strong> carrying an occupation, over{' '}
            {MATCH.window}. Groups with fewer than {MATCH.minDemand} ads are left out: a
            share needs a base worth dividing by.
          </>
        }
        note={{
          text:
            shortLabel(over.f) +
            ' takes the largest share of graduates relative to the advertising — ' +
            over.ush.toFixed(1) +
            '% against ' +
            over.dsh.toFixed(1) +
            '% — and ' +
            shortLabel(under.f) +
            ' the smallest, ' +
            under.ush.toFixed(1) +
            '% against ' +
            under.dsh.toFixed(1) +
            '%.',
        }}
        src="Completions are the most recent year · ads are the last three years · graduates placed by where VSCS graduates are observed working"
        data={{
          cols: [
            { k: 'f', label: 'Occupation group', get: (r) => r.f },
            { k: 'ush', label: 'Share of VSCS graduates', kind: 'rate', get: (r) => r.ush },
            { k: 'dsh', label: 'Share of Vermont ads', kind: 'rate', get: (r) => r.dsh },
            { k: 'gap', label: 'Difference', kind: 'rate', get: (r) => r.gap },
            { k: 'd', label: 'Ads, 3 years', kind: 'num', get: (r) => r.d },
            { k: 'u', label: 'Graduates attributed', kind: 'num1', get: (r) => r.u },
            {
              k: 'modsh',
              label: 'Share under the programme-code mapping',
              kind: 'rate',
              get: (r) => r.modsh,
            },
          ],
          rows,
          label: 'fields-and-ads',
          initialSort: { k: 'dsh', dir: -1 },
          unit: 'occupation groups',
        }}
      >
        <Split items={rows} keyOf={(r) => r.f} detail={detail}>
          {(select, active, width) => (
            <RankedBars
              rows={rows.map((r) => ({
                label: shortLabel(r.f),
                value: r.ush,
                // The bar is the graduates; the line is the advertising. Bar
                // past the line means a larger share of graduates than of ads,
                // bar short of it means a smaller one. Drawn as a line rather
                // than a bar behind, which would disappear under the bar on
                // every row where the graduates are the larger share.
                mark: r.dsh,
                right: r.dsh.toFixed(1) + '%',
                onClick: () => select(r.f),
                active: active === r.f,
                extra: [
                  ['Share of VSCS graduates', r.ush.toFixed(1) + '%'],
                  ['Share of Vermont ads', r.dsh.toFixed(1) + '%'],
                  ['Ads, last 3 years', fmt(r.d)],
                  ['Graduates attributed', r.u.toFixed(0)],
                ],
              }))}
              opts={{
                mode: 'pct',
                dec: 1,
                labelWidth: 236,
                width,
                keepFill: true,
                valueLabel: 'Share of VSCS graduates',
                valueHead: 'GRADS',
                rightHead: 'ADS',
                clickHint: 'Click for the occupations inside it',
                aria: 'Share of VSCS graduates and share of Vermont ads, by occupation group',
              }}
            />
          )}
        </Split>
        <div className="obswarn">
          <p>
            <strong>Graduates are placed by where VSCS graduates actually land.</strong>{' '}
            {fmt(MATCH.bridgePeople)} people VSCS taught hold both a recorded programme and a
            recorded current job, which covers {MATCH.coveredPct}% of a year&rsquo;s
            completions; {MATCH.weightedPct}% rest on a programme with at least{' '}
            {MATCH.minPeople} observed graduates behind it. The alternative &mdash; placing
            each completion where its programme code points &mdash; puts{' '}
            <em>no graduates at all</em> into {zeroNames}, which are {zeroShare.toFixed(0)}%
            of Vermont&rsquo;s advertising. Both figures are in the table.
          </p>
          {flagged ? (
            <p>
              <strong>{flagged.f} is an upper bound.</strong> Its largest single destination
              is &ldquo;{flagged.n.toLowerCase()}&rdquo;, {flagged.sh}% of the group &mdash;
              and that is what a self-reported profile says when the job has no better name.
              The bar is kept whole, but it is the row on this chart to lean on least, so
              the reading above sets it aside and names the next largest.
            </p>
          ) : null}
          <p>
            <strong>Read the ad side as a shape, not a level.</strong> About three in ten
            Vermont ads carry an occupation, and the coded share is not a scale model of the
            whole.
          </p>
        </div>
      </Panel>
    </>
  );
}
