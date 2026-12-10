'use client';

import { MATCH } from '@/lib/data';
import { fmt } from '@/lib/format';
import { HowTo, Panel } from '../ui';
import { RankedBars } from '../charts';

/**
 * AWARDS AND ADS
 * --------------
 * The only comparison on this tab with nothing in between. Everywhere else a
 * programme has to be mapped to an occupation before the two sides can be set
 * against each other, and that mapping is where the argument goes. Here both
 * sides already speak the same vocabulary: VSCS awards an associate degree, and
 * an advertisement asks for one.
 *
 * THE AD COLUMN IS A SHARE OF THOSE THAT SAY. Half of Vermont ads state no
 * education requirement at all, and a blank is not a "no requirement" -- it is
 * an employer who did not write one down. Spreading those across the stated
 * categories would invent requirements; counting them as "none" would invent a
 * floor. They are held out, and the caption says how many.
 *
 * TWO ROWS ARE THE FINDING AND BOTH ARE ZERO ON ONE SIDE. Certificates are 17%
 * of what VSCS awards and have no category an employer can ask for. High school
 * or equivalent is 39% of stated requirements and nothing VSCS awards. Dropping
 * either row would make the remaining comparison look tidier than it is.
 */
export default function AwardsAds() {
  const rows = MATCH.cred;
  // The largest divergence, named rather than left to be spotted. Rows with no
  // counterpart on one side are excluded: a gap needs two numbers.
  const paired = rows.filter((r) => r.ash !== null && r.v > 0);
  const worst = paired.slice().sort((a, b) => Math.abs(b.vsh - b.ash) - Math.abs(a.vsh - a.ash))[0];

  return (
    <>
      <HowTo>
        What VSCS awarded in a year, against what employers asked of applicants in Vermont
        over three years. <strong>The bar is what VSCS awards, the line is what the ads ask
        for.</strong> Nothing is modelled &mdash; an award level and a stated requirement are
        the same thing named twice, so the two sides are set side by side directly.
      </HowTo>
      <Panel
        title="What VSCS awards, and what the ads ask for"
        cap={
          <>
            <strong>{fmt(MATCH.nComp)} completions</strong> against{' '}
            <strong>{fmt(MATCH.adsStated)} ads</strong> that state a requirement, of{' '}
            {fmt(MATCH.adsAll)} placed over {MATCH.window}. The other{' '}
            {fmt(MATCH.adsAll - MATCH.adsStated)} ask for nothing in particular and are held
            out rather than counted as asking for nothing.
          </>
        }
        note={{
          text: worst
            ? worst.k +
              ' is the widest gap: ' +
              worst.vsh.toFixed(1) +
              '% of what VSCS awards, ' +
              worst.ash.toFixed(1) +
              '% of what the ads that say ask for.'
            : '',
        }}
        src="Completions are the most recent year · ads are the last three years, those that state a requirement"
        data={{
          cols: [
            { k: 'k', label: 'Credential', get: (r) => r.k },
            { k: 'v', label: 'VSCS completions', kind: 'num', get: (r) => r.v },
            { k: 'vsh', label: 'Share of completions', kind: 'rate', get: (r) => r.vsh },
            { k: 'a', label: 'Ads asking for it', kind: 'num', get: (r) => r.a },
            { k: 'ash', label: 'Share of ads that state one', kind: 'rate', get: (r) => r.ash },
          ],
          rows,
          label: 'awards-and-ads',
          unit: 'credential levels',
        }}
      >
        <RankedBars
          rows={rows.map((r) => ({
            label: r.k,
            value: r.vsh,
            // The bar is what VSCS awards; the line is what employers ask for.
            // A bar drawn behind would vanish under it on exactly the rows
            // worth looking at -- the associate degree, where VSCS awards four
            // times what the ads request. A line stays legible either way.
            mark: r.ash,
            color: r.v > 0 ? '--s1' : '--ink-3',
            right: r.ash === null ? '—' : r.ash.toFixed(1) + '%',
            extra: [
              ['VSCS completions', fmt(r.v)],
              ['Share of all completions', r.vsh.toFixed(1) + '%'],
              ['Ads asking for it', r.a === null ? 'no such category' : fmt(r.a)],
              [
                'Share of ads that state one',
                r.ash === null ? 'no such category' : r.ash.toFixed(1) + '%',
              ],
            ],
          }))}
          opts={{
            mode: 'pct',
            dec: 1,
            labelWidth: 214,
            valueLabel: 'Share of VSCS completions',
            valueHead: 'VSCS',
            rightHead: 'ADS ASK',
            aria: 'Share of VSCS completions and share of Vermont ads, by credential level',
          }}
        />
        <div className="obswarn">
          <p>
            <strong>The associate degree is where the two sides part.</strong> It is the
            largest single thing VSCS awards and the credential Vermont employers ask for
            least often of the four. Bachelor&rsquo;s and graduate study line up closely.
          </p>
          <p>
            <strong>Two rows have no counterpart, and both matter.</strong> Certificates are{' '}
            {rows.find((r) => r.flag === 'no-ad-category')?.vsh.toFixed(1)}% of what VSCS
            awards, and no Vermont advertisement can ask for one &mdash; there is no such
            category, so that work sits in &ldquo;high school or equivalent&rdquo; or states
            nothing. High school or equivalent is{' '}
            {rows.find((r) => r.flag === 'no-vscs-award')?.ash.toFixed(1)}% of stated
            requirements and nothing a college awards.
          </p>
        </div>
      </Panel>
    </>
  );
}
