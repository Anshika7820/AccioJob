import React, { useState } from 'react';
import { Flame } from 'lucide-react';

export function MomentumMeter({ momentum }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!momentum) return null;

  const pct = Math.round((momentum.score / (momentum.max || 30)) * 100);
  const barColor =
    momentum.score >= 21 ? '#16a34a' : momentum.score >= 11 ? '#d97706' : '#dc2626';

  const weights = momentum.recentWeights || [];
  let running = 15;
  const points = [
    { x: 0, y: 15, label: 'Baseline (15)', badge: 'Start', displayOver: '—', weight: 0 },
    ...weights.map((w, idx) => {
      running = Math.max(0, Math.min(30, running + w.weight));
      return {
        x: idx + 1,
        y: running,
        label: `Over ${w.displayOver}: ${w.badge} (${w.weight > 0 ? `+${w.weight}` : w.weight}) → ${running}/30`,
        badge: w.badge,
        displayOver: w.displayOver,
        weight: w.weight,
      };
    }),
  ];

  const width = 260;
  const height = 60;
  const stepX = points.length > 1 ? width / (points.length - 1) : width;
  const svgPoints = points
    .map((pt) => {
      const px = Math.round(pt.x * stepX);
      const py = Math.round(height - 8 - (pt.y / 30) * (height - 16));
      return `${px},${py}`;
    })
    .join(' ');

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  const causeText =
    weights.length === 0
      ? 'Waiting for legal deliveries to compute rolling momentum.'
      : momentum.delta >= 6
      ? 'Driven by recent boundaries boosting the scoring rate.'
      : momentum.delta <= -4
      ? 'Wickets and dot balls have slowed batting momentum.'
      : 'Balanced exchange between bat and ball over the last 6 legal balls.';

  return (
    <section className="card" aria-label="Match Momentum Analytics">
      <div className="card-header">
        <h2 className="card-title">
          <Flame size={17} color={barColor} aria-hidden="true" />
          Match Momentum
        </h2>
        <span
          style={{
            fontSize: '0.78rem',
            fontWeight: 800,
            color: barColor,
            background: 'var(--soft-green)',
            border: '1px solid var(--mint-border)',
            padding: '3px 10px',
            borderRadius: 999,
          }}
        >
          {momentum.score}/30 · {momentum.label}
        </span>
      </div>

      <div
        className="momentum-track"
        role="progressbar"
        aria-valuenow={momentum.score}
        aria-valuemin={0}
        aria-valuemax={30}
      >
        <div
          className="momentum-fill"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>

      {weights.length > 0 && (
        <div
          style={{
            background: 'var(--soft-green)',
            border: '1px solid var(--mint-border)',
            borderRadius: 12,
            padding: '8px 10px',
            marginBottom: 8,
          }}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: '100%', height: 60, display: 'block', overflow: 'visible' }}
            aria-label="Momentum trend graph over last 6 legal balls"
          >
            <line
              x1="0"
              y1={height / 2}
              x2={width}
              y2={height / 2}
              stroke="#94a3b8"
              strokeDasharray="4 4"
              opacity="0.5"
            />
            <polyline
              fill="none"
              stroke={barColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={svgPoints}
            />
            {points.map((pt, i) => {
              const cx = Math.round(pt.x * stepX);
              const cy = Math.round(height - 8 - (pt.y / 30) * (height - 16));
              const isSelected = hoveredIdx === i;
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5.5 : 4}
                  fill={isSelected ? '#ffffff' : barColor}
                  stroke={barColor}
                  strokeWidth="2"
                  tabIndex={0}
                  role="img"
                  aria-label={pt.label}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(i)}
                  onBlur={() => setHoveredIdx(null)}
                >
                  <title>{pt.label}</title>
                </circle>
              );
            })}
          </svg>
          <div style={{ fontSize: '0.76rem', color: 'var(--forest)', fontWeight: 600, marginTop: 4 }}>
            {activePoint ? activePoint.label : causeText}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--muted)' }}>
        <span>0–10 Low</span>
        <span>11–20 Building</span>
        <span>21–30 High</span>
      </div>

      {weights.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {weights.map((item, idx) => (
            <button
              key={item.seq}
              type="button"
              className="chip-btn"
              onMouseEnter={() => setHoveredIdx(idx + 1)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx(idx + 1)}
              style={{
                color: item.weight >= 4 ? 'var(--primary)' : item.weight < 0 ? 'var(--crimson)' : 'var(--text)',
              }}
              title={`Over ${item.displayOver}`}
            >
              {item.badge} ({item.weight > 0 ? `+${item.weight}` : item.weight})
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
