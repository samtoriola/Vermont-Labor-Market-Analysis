'use client';

// Section: Regional variation -- the 13 labor market areas
import { useState } from 'react';
import { AREAS, AMAP } from '@/lib/data';
import { fmt, money } from '@/lib/format';
import { areaCols } from '@/lib/tables';
import { HowTo, Legend, Panel, Picker, PickerPair, VHead } from '../ui';
import { RankedBars, GroupedBars } from '../charts';
import AreaMap from '../AreaMap';
import Sections from '../Sections';

/**
 * THE AREAS. The Department of Labor's 2015 labor market areas, built from towns,
 * with the eight smallest folded into a bordering area so each of the thirteen is
 * large enough to show occupations. Every figure is counted for the area, never
 * shared out from a county: jobs are the sum of the area's census tracts in Core
 * LMI, postings are matched to the area by town, completions by the institution's
 * IPEDS address. scripts/build_areas.py says how, and what is left out.
 *
 * THE CREDENTIAL. One control, shared by both sections, that narrows every figure
 * to one tier: jobs and postings by the entry credential the occupation typically
 * asks for, completions by the award. The two sides are matched on the tier, not
 * on the occupation -- a bachelor's graduate is not assumed to take a bachelor's job.
 *
 * PAY IS AN AVERAGE. The tract slice carries average earnings only, so the area
 * figure is an average job, not the midpoint the county panels used, and it is not
 * comparable with the median pay elsewhere on the dashboard.
 */

const S = AREAS.state;
const CRED = [{ id: 'all', label: 'All credentials' }].concat(AREAS.tiers.map((t) => ({ id: t, label: t })));
const NEEDS = {
  'No formal credential': 'no formal credential',
  'High school': 'a high school diploma',
  'Sub-baccalaureate': 'a certificate or associate degree',
  "Bachelor's": 'a bachelor’s degree',
  'Graduate / professional': 'a graduate or professional degree',
};
// The completions that sit at each tier, in words.
const AWARDS = {
  'Sub-baccalaureate': 'certificate and associate',
  "Bachelor's": 'bachelor’s',
  'Graduate / professional': 'graduate and professional',
};
// Montpelier is where Lightcast puts many postings that name only "Vermont".
const POSTING_FLAG = 'BA';

const pct = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';

/** One row per area for a tier: the shape every chart, table and the map read. */
function rowsFor(tier) {
  return AREAS.areas.map((a) => {
    const t = a.t[tier];
    const comp = t.sites.reduce((s, x) => s + x.c, 0);
    return {
      ...a,
      ...t,
      comp,
      chg: t.emp21 ? +(((t.emp - t.emp21) / t.emp21) * 100).toFixed(1) : null,
      per: t.emp ? +((t.post / t.emp) * 100).toFixed(1) : null,
      share: (t.emp / a.t.all.emp) * 100,
    };
  });
}

const MEASURES = [
  { id: 'emp', label: 'Jobs', get: (r) => r.emp, fmt: (v) => fmt(v) },
  { id: 'chg', label: 'Change in jobs since ' + AREAS.base, get: (r) => r.chg, fmt: (v) => pct(v) },
  { id: 'pay', label: 'Average pay', get: (r) => r.pay, fmt: (v) => money(v) },
  { id: 'per', label: 'Postings per 100 jobs', get: (r) => r.per, fmt: (v) => v.toFixed(0) },
  { id: 'comp', label: 'Completions, 2024', get: (r) => r.comp, fmt: (v) => fmt(v) },
];

function tipFor(r, skip) {
  return [
    ['Jobs', fmt(r.emp), 'emp'],
    ['Average pay', r.pay ? money(r.pay) : '—', 'pay'],
    ['Job postings, 2025', fmt(r.post), 'post'],
    ['Completions, 2024', r.comp ? fmt(r.comp) : 'none reported here', 'comp'],
  ]
    .filter(([, , k]) => k !== skip)
    .map(([k, v]) => [k, v]);
}

function dotsFor(rows) {
  const by = {};
  rows.forEach((r) =>
    r.sites.forEach((s) => {
      const tw = AMAP.inst[s.n];
      if (tw) by[tw] = (by[tw] || 0) + s.c;
    })
  );
  return Object.entries(by).map(([town, c]) => ({ town, c }));
}

export default function Q7({ section }) {
  const [sel, setSel] = useState(AREAS.areas[0].k);
  const [metric, setMetric] = useState('emp');

  /** The pinned area, for whichever tier is in view. */
  const card = (rows, tier) => {
    const r = rows.filter((x) => x.k === sel)[0] || rows[0];
    const all = tier === 'all';
    const notes = [];
    if (r.k === POSTING_FLAG)
      notes.push('Montpelier collects many postings that name only “Vermont” as their location, so this area’s postings run high.');
    if (r.split.n)
      notes.push(`${r.split.n} rural census tract${r.split.n > 1 ? 's' : ''} (${fmt(r.split.j)} jobs) cross${r.split.n > 1 ? '' : 'es'} this area’s edge and ${r.split.n > 1 ? 'are' : 'is'} counted where most of ${r.split.n > 1 ? 'their' : 'its'} land is.`);
    const list = (title, items, empty) => (
      <div className="pcol">
        <div className="k">{title}</div>
        {items.length ? (
          <ol className="plist">
            {items.map((x) => (
              <li key={x.n}>
                <span className="pn">{x.n}</span>
                <span className="pv">{fmt(x.v)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="cap" style={{ margin: '6px 0 0' }}>{empty}</p>
        )}
      </div>
    );
    return (
      <Panel
        title={r.n}
        cap={`${r.towns} towns · ${fmt(r.pop)} residents${r.parts.length ? ' · includes ' + r.parts.join(', ') : ''}${r.cross ? ' · the Vermont side of a market shared with ' + r.cross : ''}. Click another area on the map, a bar or a row to change this.`}
        src={`Core LMI occupation employment by census tract, ${AREAS.year} · Strada autocoded job postings, 2025 · IPEDS completions 2024, first major`}
      >
        {all ? null : (
          <p className="cap" style={{ marginTop: 0 }}>
            Jobs and postings in occupations that typically need {NEEDS[tier]} to enter, and {AWARDS[tier] ? `${AWARDS[tier]} completions` : 'no completions: no college award sits at this tier'}.
          </p>
        )}
        <div className="dstats">
          <div className="dstat">
            <div className="k">{all ? 'Jobs in the area' : 'Jobs at this tier'}</div>
            <div className="v">{fmt(r.emp)}</div>
          </div>
          <div className="dstat">
            <div className="k">{all ? 'Share of Vermont’s jobs' : 'Share of the area’s jobs'}</div>
            <div className="v">{(all ? (r.emp / S.emp) * 100 : r.share).toFixed(0)}%</div>
          </div>
          <div className="dstat">
            <div className="k">Change since {AREAS.base}</div>
            <div className="v">{r.chg === null ? '—' : pct(r.chg)}</div>
          </div>
          <div className="dstat">
            <div className="k">Average pay</div>
            <div className="v">{r.pay ? money(r.pay) : '—'}</div>
          </div>
          <div className="dstat">
            <div className="k">Job postings, 2025</div>
            <div className="v">{fmt(r.post)}</div>
          </div>
          <div className="dstat">
            <div className="k">Postings per 100 jobs</div>
            <div className="v">{r.per === null ? '—' : r.per.toFixed(0)}</div>
          </div>
        </div>
        {notes.map((t) => (
          <p key={t} className="cap" style={{ margin: '0 0 6px' }}>{t}</p>
        ))}
        <div className="pcols">
          {list(all ? 'Largest occupations' : 'Largest occupations at this tier', r.top.map((o) => ({ n: o.n, v: o.j })), 'None at this tier.')}
          {list(
            `Completions, 2024${r.comp ? ' · ' + fmt(r.comp) : ''}`,
            r.sites.map((s) => ({ n: s.n, v: s.c })),
            all || r.t.all.sites.length === 0 ? 'No institution reports to IPEDS from this area.' : 'None at this tier.'
          )}
        </div>
        {r.camp ? (
          <p className="cap" style={{ margin: 0 }}>
            {r.camp} report under {/VSU/.test(r.camp) && /CCV/.test(r.camp) ? 'Vermont State University (Randolph) and CCV (Montpelier)' : /VSU/.test(r.camp) ? 'Vermont State University (Randolph)' : 'CCV (Montpelier)'} in IPEDS, so their graduates are not counted here.
          </p>
        ) : null}
      </Panel>
    );
  };

  /** Jobs, postings and completions across six occupation groups, as shares, for the pinned area. */
  const mix = (rows, tier) => {
    const r = rows.filter((x) => x.k === sel)[0] || rows[0];
    const comp = AREAS.groups.map((_, i) => r.sites.reduce((s, x) => s + x.g[i], 0));
    const tj = r.emp || 1;
    const tp = r.post || 1;
    const tc = r.comp || 0;
    const sh = (v, t) => (t ? (v / t) * 100 : 0);
    return (
      <Panel
        title={`Where ${r.n}’s jobs and postings are, and what its colleges award`}
        cap={`Each group’s share of the area’s jobs, of its 2025 postings, and of its 2024 completions in the program fields that train for it.${tc ? '' : ' No completions are reported from this area at this tier, so only jobs and postings show.'} The other occupation groups and fields are left out, so shares do not add to 100.`}
        src="Occupation groups by SOC major group; program fields by two-digit CIP family"
      >
        <Legend labels={['Share of jobs', 'Share of postings', 'Share of completions']} colors={['--s1', '--s2', '--s3']} />
        <GroupedBars
          rows={AREAS.groups.map((g, i) => ({
            label: g,
            parts: [{ v: sh(r.jobsG[i], tj) }, { v: sh(r.postG[i], tp) }, { v: sh(comp[i], tc) }],
            extra: [
              ['Jobs', `${fmt(r.jobsG[i])} · ${sh(r.jobsG[i], tj).toFixed(0)}%`],
              ['Postings', `${fmt(r.postG[i])} · ${sh(r.postG[i], tp).toFixed(0)}%`],
              ['Completions', tc ? `${fmt(comp[i])} · ${sh(comp[i], tc).toFixed(0)}%` : 'none reported'],
            ],
          }))}
          opts={{ colors: ['--s1', '--s2', '--s3'], aria: 'Shares of jobs, postings and completions by occupation group' }}
        />
      </Panel>
    );
  };

  const table = (rows, label) => ({
    cols: areaCols(),
    rows,
    label,
    initialSort: { k: 'emp', dir: -1 },
    unit: 'areas',
    onRowClick: (r) => setSel(r.k),
    note: `Jobs and pay are the workplaces in each area; residents are the people who live there. ${fmt(S.unplaced)} jobs Core LMI places in no county, ${fmt(S.postRemote)} fully remote postings and ${fmt(S.postNoCity)} with no city are counted for Vermont and in no area.`,
  });

  const credLine = (rows, tier) => {
    if (tier === 'all') return null;
    const e = rows.reduce((s, r) => s + r.emp, 0);
    const p = rows.reduce((s, r) => s + r.post, 0);
    const c = rows.reduce((s, r) => s + r.comp, 0);
    return {
      text: `At this tier: ${fmt(e)} jobs and ${fmt(p)} postings in occupations that typically need ${NEEDS[tier]}, and ${fmt(c)} completions across the thirteen areas.`,
    };
  };

  return (
    <>
      <VHead title="Regional variation">
        How does labor market opportunity vary across Vermont’s regions, including differences in occupational demand, wage sufficiency, educational attainment, and occupation-specific wage premiums?
      </VHead>

      <Sections
        id="regions"
        active={section}
        items={[
          {
            id: 'map',
            label: 'Area map',
            render: () => (
              <>
                <HowTo>
                  Thirteen labor market areas: the Department of Labor’s 2015 areas, with the eight smallest folded into a
                  bordering one. Choose a credential and what the shading shows, then click an area to see its figures below.
                </HowTo>
                <Picker id="q7-areas" label="Credential" options={CRED}>
                  {(tier) => {
                    const rows = rowsFor(tier);
                    return (
                      <>
                        <Panel
                          title="How does opportunity differ across Vermont’s labor market areas?"
                          note={credLine(rows, tier)}
                          cap="Click an area, or a row beside the map, to pin it. Dotted lines mark the 2015 boundaries inside a merged area, so the names partners know can still be found."
                          src={`Core LMI occupation employment by census tract, ${AREAS.year} · Strada autocoded job postings, 2025 · IPEDS 2024 · Census 2023 town boundaries, Vermont Department of Labor 2015 labor market areas`}
                          data={table(rows, 'labor-market-areas')}
                        >
                          <AreaMap
                            rows={rows}
                            measures={MEASURES}
                            metric={metric}
                            setMetric={setMetric}
                            selected={sel}
                            onSelect={setSel}
                            tipFor={tipFor}
                            dots={dotsFor(rows)}
                          />
                        </Panel>
                        {card(rows, tier)}
                        {mix(rows, tier)}
                      </>
                    );
                  }}
                </Picker>
              </>
            ),
          },
          {
            id: 'areas',
            label: 'Areas compared',
            render: () => (
              <>
                <HowTo>
                  One measure at a time across the thirteen areas. Pick the credential and the measure; the chart, the line
                  under it and the figures all follow. Click any bar to pin that area.
                </HowTo>
                <PickerPair id="q7-areas" aLabel="Credential" a={CRED} bLabel="Measure"
                  b={MEASURES.map(({ id, label }) => ({ id, label }))}>
                  {(tier, m) => {
                    const rows = rowsFor(tier);
                    const M = MEASURES.filter((x) => x.id === m)[0];
                    const ranked = rows.filter((r) => M.get(r) !== null && M.get(r) !== undefined)
                      .sort((a, b) => M.get(b) - M.get(a));
                    const top = ranked[0];
                    const low = ranked[ranked.length - 1];
                    return (
                      <>
                        <Panel
                          title={`${M.label}${tier === 'all' ? '' : ' · ' + tier}, by labor market area`}
                          note={top && low && ranked.length > 1 ? { text: `${top.n} is highest at ${M.fmt(M.get(top))} and ${low.n} lowest at ${M.fmt(M.get(low))}.` } : { text: 'Nothing to compare at this tier.', muted: true }}
                          cap={m === 'per'
                            ? 'Postings counted for the area against its jobs. Barre–Montpelier runs high because Montpelier collects postings that name only “Vermont”.'
                            : m === 'pay'
                              ? 'An average job, not the midpoint: the tract figures carry average earnings only, and each occupation is paid its county figure.'
                              : m === 'comp'
                                ? 'Completions at each institution’s IPEDS address. Vermont State University counts in White River Junction (Randolph) and CCV in Barre–Montpelier, wherever their campuses are.'
                                : 'Each area’s census tracts, summed. Rural tracts that cross an area edge are counted where most of their land is.'}
                          src={`Core LMI occupation employment by census tract, ${AREAS.base} and ${AREAS.year} · Strada autocoded job postings, 2025 · IPEDS 2024 · click a bar to pin the area`}
                          data={table(rows, 'labor-market-areas-compared')}
                        >
                          {ranked.length ? (
                            <RankedBars
                              rows={ranked.map((r) => ({
                                label: r.n,
                                value: M.get(r),
                                onClick: () => setSel(r.k),
                                active: sel === r.k,
                                color: m === 'chg' ? (r.chg >= 0 ? '--s3' : '--s2') : '--s1',
                                mode: m === 'chg' ? 'pct' : undefined,
                                big: [[M.fmt(M.get(r)), M.label]],
                                extra: tipFor(r, m),
                              }))}
                              opts={{
                                money: m === 'pay',
                                mode: m === 'chg' ? 'pct' : undefined,
                                signed: m === 'chg',
                                labelWidth: 190,
                                valueLabel: M.label,
                                clickHint: 'Click to pin this area',
                                aria: M.label + ' by labor market area',
                              }}
                            />
                          ) : (
                            <p className="cap">Nothing to rank at this tier.</p>
                          )}
                        </Panel>
                        {card(rows, tier)}
                      </>
                    );
                  }}
                </PickerPair>
              </>
            ),
          },
        ]}
      />
    </>
  );
}
