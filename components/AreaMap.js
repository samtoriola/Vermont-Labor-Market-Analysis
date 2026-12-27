'use client';

import { AMAP, ORDINAL_HEX } from '@/lib/data';
import { useTipHandlers } from './Tooltip';

/**
 * Vermont's thirteen labor market areas, shaded by one measure.
 *
 * Built from Census town outlines grouped by the Department of Labor's 2015 town
 * lists, so the paths are the 21 original areas: each is filled with the measure
 * of the reporting area it now belongs to, and the lines between two originals
 * that were merged are drawn dotted. A partner who knows "Randolph" can still find
 * it inside White River Junction. One hue, light to dark, as on every other map
 * here, because each measure is sequential.
 *
 * `rows` is one row per reporting area for the credential tier in view, carrying
 * `k`, `n`, `short` and whatever `measure.get` reads.
 */
function Piece({ d, fill, title, tipRows, onClick }) {
  const h = useTipHandlers(title, tipRows);
  return (
    <path
      d={d}
      fill={fill}
      style={{ stroke: fill }}
      role="button"
      aria-label={title}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      {...h}
    />
  );
}

export default function AreaMap({ rows, measures, metric, setMetric, selected, onSelect, tipFor, dots }) {
  const M = measures.filter((m) => m.id === metric)[0] || measures[0];
  const by = {};
  rows.forEach((r) => {
    by[r.k] = r;
  });
  const vals = rows.map((r) => M.get(r)).filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  const lo = vals.length ? Math.min(...vals) : 0;
  const hi = vals.length ? Math.max(...vals) : 0;
  const stepFor = (v) => {
    if (v === null || v === undefined || Number.isNaN(v)) return 'var(--rule)';
    const t = hi === lo ? 0.999 : (v - lo) / (hi - lo);
    const i = Math.min(ORDINAL_HEX.length - 1, Math.floor(t * ORDINAL_HEX.length));
    return `var(--ord${i + 1})`;
  };
  const ordered = rows.slice().sort((a, b) => (M.get(b) ?? -Infinity) - (M.get(a) ?? -Infinity));
  // Labels sit at each area's centroid; the edge ones are anchored inwards so they stay on the map.
  const anchor = (x) => (x < 90 ? 'start' : x > AMAP.w - 90 ? 'end' : 'middle');
  const nudge = { BU: -26, BA: 14 };

  return (
    <>
      <div className="ctrls">
        <label htmlFor="area-metric">
          <span>Shade areas by</span>
          <select id="area-metric" value={M.id} onChange={(e) => setMetric(e.target.value)}>
            {measures.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <span className="ctrlnote">
          {vals.length ? `${M.fmt(lo)} – ${M.fmt(hi)} across ${vals.length} areas` : 'Nothing to shade for this credential'}
        </span>
      </div>

      <div className="mapwrap">
        <svg
          className="mapsvg areamap"
          viewBox={`-6 -6 ${AMAP.w + 12} ${AMAP.h + 12}`}
          role="img"
          aria-label={'Vermont labor market areas shaded by ' + M.label}
        >
          {AMAP.pieces.map((p) => {
            const r = by[p.a];
            if (!r) return null;
            return (
              <Piece
                key={p.k}
                d={p.d}
                fill={stepFor(M.get(r))}
                title={r.n + (p.k !== p.a ? ` (includes ${p.n})` : '')}
                tipRows={[[M.label, M.fmt(M.get(r))], ...tipFor(r, M.id), ['', 'click to pin']]}
                onClick={() => onSelect(r.k)}
              />
            );
          })}
          <path className="am-old" d={AMAP.old} />
          <path className="am-border" d={AMAP.borders} />
          <path className="am-outer" d={AMAP.outer} />
          {selected && AMAP.edge[selected] ? <path className="am-sel" d={AMAP.edge[selected]} /> : null}
          {dots.map((t) => (
            <circle key={t.town} className="am-dot" cx={AMAP.towns[t.town][0]} cy={AMAP.towns[t.town][1]}
              r={(2.4 + Math.sqrt(t.c) / 11).toFixed(1)} />
          ))}
          {rows.map((r) => {
            const c = AMAP.label[r.k];
            return (
              <text key={r.k} className={r.k === selected ? 'am-lbl on' : 'am-lbl'} x={c[0]} y={c[1] + (nudge[r.k] || 0)}
                textAnchor={anchor(c[0])}>
                {r.short}
              </text>
            );
          })}
        </svg>

        <div className="mapside">
          <div className="ramp">
            {ORDINAL_HEX.map((hex, i) => (
              <i key={hex} style={{ background: `var(--ord${i + 1})` }} title={hex} />
            ))}
          </div>
          <div className="ramplabs">
            <span>{vals.length ? M.fmt(lo) : ''}</span>
            <span>{vals.length ? M.fmt(hi) : ''}</span>
          </div>
          <p className="ctrlnote" style={{ margin: '8px 0 0' }}>
            Dotted lines are the 2015 boundaries inside a merged area. Circles are college towns, sized by completions.
          </p>

          <div className="tblwrap" style={{ marginTop: 14 }}>
            <table>
              <thead>
                <tr>
                  <th>Area</th>
                  <th>{M.label}</th>
                  {M.id !== 'emp' ? <th>Jobs</th> : null}
                </tr>
              </thead>
              <tbody>
                {ordered.map((r) => (
                  <tr
                    key={r.k}
                    onClick={() => onSelect(r.k)}
                    style={{ cursor: 'pointer', background: selected === r.k ? 'var(--accent-soft)' : undefined }}
                  >
                    <td>{r.n}</td>
                    <td className="num">{M.fmt(M.get(r))}</td>
                    {M.id !== 'emp' ? <td className="num">{r.emp.toLocaleString('en-US')}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
