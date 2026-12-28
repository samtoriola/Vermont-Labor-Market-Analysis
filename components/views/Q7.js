'use client';

// Section: Regional variation -- the 13 labor market areas, as in the approved mock
import { useEffect, useState } from 'react';
import D from '@/data/lma13.json';
import G from '@/data/lma13-geo.json';
import { VHead } from '../ui';
import Sections from '../Sections';

/**
 * THE AREAS. The Department of Labor's 2015 labor market areas, built from towns,
 * with the eight smallest folded into a bordering area so each of the thirteen is
 * large enough to show occupations. The old boundaries stay on the map as dotted
 * lines. Every figure is counted for the area, never shared out from a county: jobs
 * are the sum of the area's census tracts in Core LMI, postings are matched to the
 * area by town, completions by the institution's IPEDS address.
 *
 * This view is a port of mockup/lma13_template.html in the CIP-SOC Taxonomy project;
 * scripts/build_lma13.py copies its data in. Styles are scoped under .lma13 in
 * globals.css, with lm- class names so they never meet the dashboard's own.
 */

const B = D.lma;
const N = {
  BU: 'Burlington–South Burlington', BA: 'Barre–Montpelier', LE: 'White River Junction', BR: 'Brattleboro', RU: 'Rutland',
  MW: 'Morristown–Waterbury', MI: 'Middlebury', SJ: 'St. Johnsbury', BE: 'Bennington', MA: 'Manchester', DE: 'Derby',
  SP: 'Springfield', HG: 'Highgate', IS: 'the unassigned islands', NF: 'Northfield–Waitsfield', RA: 'Randolph',
  WO: 'Woodstock', NB: 'Newbury', LI: 'Littleton', CB: 'Colebrook', NA: 'North Adams',
};
const SHORT = {
  BU: 'Burlington', BA: 'Barre–Montpelier', LE: 'White River Jct.', MW: 'Morristown', RU: 'Rutland', BR: 'Brattleboro',
  MI: 'Middlebury', SJ: 'St. Johnsbury', BE: 'Bennington', MA: 'Manchester', DE: 'Derby', SP: 'Springfield', HG: 'Highgate',
};
const XB = { LE: 'New Hampshire', BR: 'New Hampshire', SJ: 'New Hampshire', DE: 'New Hampshire', BE: 'Massachusetts' };
const TOWN = {
  'Advanced Welding Institute': 'South Burlington', 'Bennington College': 'Bennington', 'Champlain College': 'Burlington',
  'Landmark College': 'Putney', 'Middlebury College': 'Middlebury', 'Norwich University': 'Northfield',
  "O'Briens Aveda Institute": 'Williston', "Saint Michael's College": 'Colchester', 'SIT Graduate Institute': 'Brattleboro',
  'Sterling College': 'Craftsbury', 'University of Vermont': 'Burlington', 'Vermont College of Fine Arts': 'Montpelier',
  'Vermont Law and Graduate School': 'Royalton', 'Vermont State University': 'Randolph', 'Community College of Vermont': 'Montpelier',
};
// Campuses and centers in an area that report under one IPEDS record placed elsewhere.
const CAMP = {
  BU: ['VSU Williston, CCV Winooski and CCV St. Albans', 'Vermont State University (Randolph) and CCV (Montpelier)'],
  RU: ['VSU Castleton and CCV Rutland', 'Vermont State University (Randolph) and CCV (Montpelier)'],
  SJ: ['VSU Lyndon and CCV St. Johnsbury', 'Vermont State University (Randolph) and CCV (Montpelier)'],
  MW: ['VSU Johnson', 'Vermont State University (Randolph)'],
  BR: ['CCV Brattleboro', 'CCV (Montpelier)'],
  BE: ['CCV Bennington', 'CCV (Montpelier)'],
  LE: ['CCV Upper Valley', 'CCV (Montpelier)'],
  DE: ['CCV Newport', 'CCV (Montpelier)'],
  MI: ['CCV Middlebury', 'CCV (Montpelier)'],
};
const CRED = [['all', 'All'], ['cert', 'Certificate'], ['assoc', 'Associate'], ['ba', 'Bachelor’s'], ['grad', 'Graduate']];
const CL = { cert: 'a certificate', assoc: 'an associate degree', ba: 'a bachelor’s degree', grad: 'a graduate degree' };
const CW = { cert: 'certificate', assoc: 'associate degree', ba: 'bachelor’s degree', grad: 'graduate degree' };
const GR = ['Health care', 'Education', 'Management & business', 'Computing & engineering', 'Trades & production', 'Hospitality & personal care'];
const COLS = [
  ['n', 'Area'], ['jobs', 'Jobs, 2025'], ['ch', 'Change since 2021'], ['wage', 'Average hourly wage'],
  ['post', 'Postings, 2025'], ['p100', 'Postings per 100 jobs'], ['comp', 'Completions, 2024'],
];

const HOST = {};
Object.keys(B).forEach((k) => B[k].parts.forEach((x) => (HOST[x] = k)));
const ORDER = Object.keys(B).sort((a, b) => B[b].c.all.jobs - B[a].c.all.jobs);
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const f0 = (n) => Math.round(n).toLocaleString('en-US');
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
const view = (k, cr) => ({ ...B[k], ...B[k].c[cr] });
const anchor = (c) => (c[0] < 90 ? 'start' : c[0] > G.w - 90 ? 'end' : 'middle');
const hue = (k) => `var(--a-${k})`;

function CredFilter({ cr, setCr }) {
  return (
    <fieldset className="lm-cred">
      <legend>Credential</legend>
      {CRED.map(([v, l]) => (
        <label key={v}>
          <input type="radio" name="lma13-cred" value={v} checked={cr === v} onChange={() => setCr(v)} />
          <span>{l}</span>
        </label>
      ))}
    </fieldset>
  );
}

function credLine(cr) {
  if (cr === 'all') return 'Showing every job, posting and completion.';
  const st = sum(ORDER, (k) => B[k].c[cr].jobs);
  const sp = sum(ORDER, (k) => B[k].c[cr].post);
  const sc = sum(ORDER, (k) => sum(B[k].c[cr].sites, (s) => s.tot));
  return `Showing ${f0(st)} jobs and ${f0(sp)} postings in occupations that typically need ${CL[cr]} to enter, and ${f0(sc)} ${CW[cr]} completions.`;
}

function AreaMap({ sel, setSel, cr }) {
  const towns = {};
  ORDER.forEach((k) =>
    B[k].c[cr].sites.forEach((s) => {
      const t = TOWN[s.n];
      if (t && G.town[t]) towns[t] = (towns[t] || 0) + s.tot;
    })
  );
  return (
    <svg className="lm-map" viewBox={`-6 -6 ${G.w + 12} ${G.h + 12}`} role="img" aria-label="Map of Vermont's thirteen labor market areas">
      {Object.keys(G.lma).map((k) => {
        const h = HOST[k];
        return (
          <path key={k} className="lm-area" d={G.lma[k]} fill={hue(h)} stroke={hue(h)} opacity={h === sel ? 1 : 0.55} onClick={() => setSel(h)}>
            <title>{N[h] + (h !== k ? ' (includes ' + N[k] + ')' : '')}</title>
          </path>
        );
      })}
      <path d={G.lmaB} fill="none" stroke="var(--panel)" strokeWidth="1" strokeDasharray="2 2.5" pointerEvents="none" />
      <path d={G.mB} fill="none" stroke="var(--panel)" strokeWidth="2" pointerEvents="none" />
      <path d={G.outer} fill="none" stroke="var(--ink-3)" strokeWidth=".8" pointerEvents="none" />
      <path d={G.medge[sel]} fill="none" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" pointerEvents="none" />
      {Object.entries(towns).map(([t, n]) => (
        <circle key={t} cx={G.town[t][0]} cy={G.town[t][1]} r={(2.2 + Math.sqrt(n) / 11).toFixed(1)} fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.3" pointerEvents="none" />
      ))}
      {ORDER.map((k) => {
        const c = G.mcent[k];
        return (
          <text key={k} className={'lm-lbl' + (k === sel ? ' on' : '')} x={c[0]} y={c[1] + (k === 'BU' ? -26 : k === 'BA' ? 14 : 0)} textAnchor={anchor(c)}>
            {SHORT[k]}
          </text>
        );
      })}
    </svg>
  );
}

function Card({ sel, cr }) {
  const a = view(sel, cr);
  const all = B[sel].c.all;
  const ch = ((a.jobs - a.j21) / a.j21) * 100;
  const inc = a.parts.slice(1).map((k) => N[k]);
  const sites = a.sites.slice().sort((x, y) => y.tot - x.tot);
  return (
    <>
      <h2 style={{ color: hue(sel) }}>{N[sel]}</h2>
      <p className="lm-note" style={{ margin: '4px 0 0' }}>
        {a.towns} towns · {f0(a.pop)} residents
        {inc.length ? ` · includes ${inc.join(', ')}` : ''}
        {XB[sel] ? ` · Vermont side of a market shared with ${XB[sel]}` : ''}
      </p>
      <div className="lm-kpis" style={{ '--rc': hue(sel) }}>
        <div className="lm-kpi">
          <b>{f0(a.jobs)}</b>
          <span>
            {cr === 'all'
              ? `jobs, 2025 · ${((a.jobs / D.stateJobs) * 100).toFixed(0)}% of state`
              : `jobs needing ${CL[cr]}, 2025 · ${((a.jobs / all.jobs) * 100).toFixed(0)}% of the area’s jobs`}
          </span>
        </div>
        <div className="lm-kpi">
          <b>{pct(ch)}</b>
          <span>jobs since 2021</span>
        </div>
        <div className="lm-kpi">
          <b>${a.wage.toFixed(2)}</b>
          <span>average hourly wage{cr === 'all' ? '' : ' in these jobs'}</span>
        </div>
        <div className="lm-kpi">
          <b>{f0(a.post)}</b>
          <span>
            {cr === 'all' ? 'job postings' : 'postings for these jobs'}, 2025 · {Math.round((a.post / a.jobs) * 100)} per 100 jobs
          </span>
        </div>
      </div>
      {sel === 'BA' ? (
        <p className="lm-note lm-flagged">Montpelier collects many postings that name only “Vermont” as their location, so this area’s postings run high.</p>
      ) : null}
      {a.split.n ? (
        <p className="lm-note">
          {a.split.n} rural census tract{a.split.n > 1 ? 's' : ''} ({f0(a.split.j)} jobs) {a.split.n > 1 ? 'cross' : 'crosses'} this area’s edge
          and {a.split.n > 1 ? 'are' : 'is'} counted where most of {a.split.n > 1 ? 'their' : 'its'} land is.
        </p>
      ) : null}
      <h3>
        Colleges
        {sites.length ? ` · ${f0(sum(sites, (s) => s.tot))} ${cr === 'all' ? '' : CW[cr] + ' '}completions in 2024` : ''}
      </h3>
      {sites.length ? (
        <div className="lm-chips">
          {sites.map((s) => (
            <span key={s.n}>
              {s.n}
              <b>{f0(s.tot)}</b>
            </span>
          ))}
        </div>
      ) : (
        <p className="lm-note">
          {cr !== 'all' && all.sites.length ? `No ${CW[cr]} completions reported to IPEDS from this area.` : 'No institution reports to IPEDS from this area.'}
        </p>
      )}
      {CAMP[sel] ? (
        <p className="lm-note" style={{ marginTop: 8 }}>
          {CAMP[sel][0]} report under {CAMP[sel][1]}, so their graduates are not counted here.
        </p>
      ) : null}
      <h3>Largest occupations{cr === 'all' ? '' : ` needing ${CL[cr]}`}</h3>
      <ul className="lm-occ">
        {a.top.map((o) => (
          <li key={o.t}>
            <span>{o.t}</span>
            <b>{f0(o.j)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Align({ sel, cr }) {
  const a = view(sel, cr);
  const ct = sum(a.sites, (s) => s.tot);
  const c = (g) => sum(a.sites, (s) => s.grp[g] || 0);
  const sj = (g) => (a.jobs ? ((a.jg[g] || 0) / a.jobs) * 100 : 0);
  const sp = (g) => (a.post ? ((a.pg[g] || 0) / a.post) * 100 : 0);
  const sc = (g) => (ct ? (c(g) / ct) * 100 : 0);
  const mx = Math.max(10, ...GR.map((g) => Math.max(sj(g), sp(g), sc(g)))) * 1.08;
  return (
    <div className="lm-sec">
      <h2>Where the jobs are, and where the graduates come from, in {N[sel]}</h2>
      <p className="lm-sub">
        Each occupation group’s share of the area’s 2025 jobs and 2025 job postings, beside its share of the area’s 2024 completions in related program fields.
      </p>
      <div className="lm-legend">
        <span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="6" fill="var(--s1)" /></svg> Share of jobs</span>
        <span><svg width="12" height="12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" transform="rotate(45 6 6)" fill="var(--ink-2)" /></svg> Share of postings</span>
        <span><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="var(--panel)" stroke="var(--ink-2)" strokeWidth="3" /></svg> Share of completions</span>
      </div>
      <div style={{ marginTop: 6 }}>
        {ct ? null : (
          <p className="lm-note">No {cr === 'all' ? '' : CW[cr] + ' '}completions are reported from this area, so only jobs and postings show.</p>
        )}
        {GR.map((g) => {
          const x = (sj(g) / mx) * 100;
          const y = (sc(g) / mx) * 100;
          const z = (sp(g) / mx) * 100;
          return (
            <div key={g} className="lm-dum" style={{ '--rc': hue(sel) }}>
              <span>{g}</span>
              <div className="lm-dline">
                <div className="ax" />
                {ct ? <div className="gap" style={{ left: `${Math.min(x, y)}%`, width: `${Math.abs(x - y)}%` }} /> : null}
                <div className="dot d" style={{ left: `${x}%` }} />
                <div className="dot p" style={{ left: `${z}%` }} />
                {ct ? <div className="dot s" style={{ left: `${y}%` }} /> : null}
              </div>
              <span className="v">
                {sj(g).toFixed(0)}% of jobs
                <br />
                {sp(g).toFixed(0)}% of postings
                {ct ? (
                  <>
                    <br />
                    {sc(g).toFixed(0)}% of completions
                  </>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Sources() {
  return (
    <>
    <p className="srcline lm-srcnote">
      Sources: Lightcast CoreLMI, 2021 and 2025, wage and salary jobs and average hourly earnings, summed from census tracts · Strada autocoded job
      postings, 2025 · IPEDS completions, 2024 · Census 2020 population and 2023 town boundaries · Vermont Department of Labor 2015 labor market
      areas, with the eight smallest merged into a neighbour. Credential levels use the occupation’s typical entry education (BLS) and the IPEDS
      award level. No figure on this page is estimated.
    </p>
    <details className="lm-src">
      <summary className="lm-note">Where the figures come from</summary>
      <div className="lm-note" style={{ marginTop: 10 }}>
        <p>
          <b>Areas.</b> Vermont Department of Labor 2015 labor market areas, built from Census 2023 town boundaries. Merged for reporting: the
          unassigned islands into Burlington–South Burlington; Northfield–Waitsfield into Barre–Montpelier; Randolph, Woodstock and Newbury into
          White River Junction; Littleton into St. Johnsbury; Colebrook into Derby; North Adams into Bennington.
        </p>
        <p>
          <b>Jobs.</b> Lightcast CoreLMI (<code>corelmi_us_v3_dat_occ</code>), 2021 and 2025, classes 1+2 (wage and salary jobs), summed from Vermont’s census tracts; tracts add up
          exactly to CoreLMI’s county totals. {D.splitN} rural tracts ({f0(D.splitJ)} jobs) cross an area edge; each is counted whole in the area
          holding most of its land. {f0(D.unplaced)} jobs that CoreLMI does not assign to a county are left out of every area but kept in the state
          total.
        </p>
        <p>
          <b>Job postings.</b> Strada’s autocoded postings (<code>sandbox.autocoded_coded_postings</code>), posted in 2025, with occupations from the
          Strada autocoder (<code>strada_soc_2</code>). Each posting’s city is matched to its town; villages and post-office names such as
          Morrisville or Bellows Falls go to the town they sit in. {f0(D.postRemote)} fully remote postings, which Lightcast mostly places in
          Montpelier, and {f0(D.postUnplaced)} with no city are counted for Vermont but in no area.
        </p>
        <p>
          <b>Average wage.</b> CoreLMI average hourly earnings by occupation, weighted by the area’s own jobs. CoreLMI gives each tract its county’s
          earnings for an occupation, so the figure reflects an area’s mix of jobs, not pay differences within a county.
        </p>
        <p>
          <b>Colleges.</b> IPEDS 2024 completions, first major, at each institution’s IPEDS location. Vermont State University and the Community
          College of Vermont each report as one institution, so their campuses and centers are not counted where they sit. Programs are grouped by
          two-digit CIP family as a stand-in for the dashboard’s CIP–SOC crosswalk.
        </p>
        <p>
          <b>Credential filter.</b> Jobs and postings are counted by the typical education needed to enter the occupation (BLS, from CoreLMI{' '}
          <code>dim_occid</code>): certificate covers postsecondary nondegree awards and some college; graduate covers master’s, doctoral and
          professional degrees. Jobs needing a high school diploma or less appear only under All. Completions are counted by IPEDS award level:
          certificate covers awards below an associate degree; graduate covers master’s, doctoral and post-baccalaureate certificates. Postings whose
          autocoded occupation has no entry-education match count under All only.
        </p>
        <p>
          <b>Not shown.</b> Median wages and hires: CoreLMI publishes these by county, not by tract, so they cannot be given for these areas without
          estimating.
        </p>
      </div>
    </details>
    </>
  );
}

function Compare({ sel, cr, open }) {
  const [sk, setSk] = useState('jobs');
  const [sd, setSd] = useState(-1);
  const row = (k) => {
    const a = view(k, cr);
    return { k, n: N[k], jobs: a.jobs, ch: ((a.jobs - a.j21) / a.j21) * 100, wage: a.wage, post: a.post, p100: (a.post / a.jobs) * 100, comp: sum(a.sites, (s) => s.tot) };
  };
  const rs = ORDER.map(row).sort((x, y) => (sk === 'n' ? sd * x.n.localeCompare(y.n) : sd * (x[sk] - y[sk])));
  const mj = Math.max(...rs.map((r) => r.jobs));
  const tj = sum(rs, (r) => r.jobs);
  const tj21 = sum(ORDER, (k) => B[k].c[cr].j21);
  const tp = sum(rs, (r) => r.post);
  const tc = sum(rs, (r) => r.comp);
  const tw = sum(ORDER, (k) => B[k].c[cr].wage * B[k].c[cr].jobs) / tj;
  const sortBy = (k) => {
    setSd(k === sk ? -sd : k === 'n' ? 1 : -1);
    setSk(k);
  };
  return (
    <div className="lm-panel">
      <h2>The thirteen areas side by side</h2>
      <p className="lm-sub" style={{ marginTop: 6 }}>Click a column to sort, or a row to open that area on the map.</p>
      <div className="lm-tblw">
        <table className="lm-tbl">
          <thead>
            <tr>
              {COLS.map(([k, l]) => (
                <th key={k} scope="col" aria-sort={k === sk ? (sd < 0 ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" onClick={() => sortBy(k)}>{l}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rs.map((r) => (
              <tr
                key={r.k}
                tabIndex={0}
                onClick={() => open(r.k)}
                onKeyDown={(e) => (e.key === 'Enter' ? open(r.k) : null)}
                className={r.k === sel ? 'on' : undefined}
              >
                <td>
                  <span className="lm-sw" style={{ background: hue(r.k) }} />
                  {r.n}
                  {r.k === 'BA' ? <span className="lm-flagged" title="Montpelier collects many postings that name only Vermont"> *</span> : null}
                </td>
                <td>
                  <span className="lm-bar" style={{ width: `${((r.jobs / mj) * 60).toFixed(0)}px` }} />
                  {f0(r.jobs)}
                </td>
                <td>{pct(r.ch)}</td>
                <td>${r.wage.toFixed(2)}</td>
                <td>{f0(r.post)}</td>
                <td>{r.p100.toFixed(0)}</td>
                <td>{r.comp ? f0(r.comp) : '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>All 13 areas</td>
              <td>{f0(tj)}</td>
              <td>{pct(((tj - tj21) / tj21) * 100)}</td>
              <td>${tw.toFixed(2)}</td>
              <td>{f0(tp)}</td>
              <td>{((tp / tj) * 100).toFixed(0)}</td>
              <td>{f0(tc)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="lm-note" style={{ marginTop: 12 }}>
        <span className="lm-flagged">*</span> Montpelier collects many postings that name only “Vermont” as their location, so Barre–Montpelier’s
        postings run high. Remote postings and postings with no city are counted for Vermont but in no area. — means no institution reports
        completions to IPEDS from the area; see the area map for campuses that report elsewhere.
      </p>
    </div>
  );
}

export default function Q7({ section, onGo }) {
  const [sel, setSel] = useState('BU');
  const [cr, setCr] = useState('all');
  const go = (d) => setSel((s) => ORDER[(ORDER.indexOf(s) + d + ORDER.length) % ORDER.length]);

  // Arrow keys step through the areas while the map section is open.
  useEffect(() => {
    const onKey = (e) => {
      if (!document.querySelector('.lma13 .lm-map')) return;
      const t = e.target;
      if (t && t.closest && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.closest('[role="tablist"],nav'))) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const head = (
    <>
      <CredFilter cr={cr} setCr={setCr} />
      <p className="lm-credline" aria-live="polite">{credLine(cr)}</p>
    </>
  );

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
              <div className="lma13">
                <h2 className="lm-h1">Thirteen labor market areas, each large enough to show occupations</h2>
                <p className="lm-sub">
                  The Department of Labor’s 2015 areas, with the eight smallest folded into a bordering area. Their old boundaries stay on the map as
                  dotted lines, so partners can still find the names they know.
                </p>
                {head}
                <div className="lm-grid">
                  <div className="lm-panel">
                    <AreaMap sel={sel} setSel={setSel} cr={cr} />
                    <div className="lm-legend">
                      <span>
                        <svg width="26" height="10" aria-hidden="true">
                          <line x1="0" y1="5" x2="26" y2="5" stroke="var(--ink-3)" strokeWidth="1.4" strokeDasharray="2 2.5" />
                        </svg>{' '}
                        2015 boundary inside a merged area
                      </span>
                      <span>
                        <svg width="12" height="12" aria-hidden="true">
                          <circle cx="6" cy="6" r="4.5" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.3" />
                        </svg>{' '}
                        College town, sized by completions
                      </span>
                    </div>
                  </div>
                  <div className="lm-panel" aria-live="polite">
                    <div className="lm-step">
                      <button type="button" aria-label="Previous area" onClick={() => go(-1)}>‹ Previous</button>
                      <span>{ORDER.indexOf(sel) + 1} of {ORDER.length}</span>
                      <button type="button" aria-label="Next area" onClick={() => go(1)}>Next ›</button>
                    </div>
                    <Card sel={sel} cr={cr} />
                  </div>
                </div>
                <Align sel={sel} cr={cr} />
                <Sources />
              </div>
            ),
          },
          {
            id: 'areas',
            label: 'Areas compared',
            render: () => (
              <div className="lma13">
                {head}
                <Compare
                  sel={sel}
                  cr={cr}
                  open={(k) => {
                    setSel(k);
                    if (onGo) onGo('regions', 'map');
                  }}
                />
                <Sources />
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
