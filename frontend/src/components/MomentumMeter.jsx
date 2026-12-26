import React from 'react';
import { Flame } from 'lucide-react';

export function MomentumMeter({ momentum }) {
  if (!momentum) return null;

  const pct = Math.round((momentum.score / (momentum.max || 30)) * 100);
  const barColor =
    momentum.score >= 21 ? '#16a34a' : momentum.score >= 11 ? '#d97706' : '#dc2626';

  // Compute cumulative trend points over the last 6 legal balls for the SVG sparkline
  const weights = momentum.recentWeights || [];
  let running = 15;
  const points = [
    { x: 0, y: 15 },
    ...weights.map((w, idx) => {
      running = Math.max(0, Math.min(30, running + w.weight));
      return { x: idx + 1, y: running };
    }),
  ];
  const width = 260;
  const height = 56;
  const stepX = points.length > 1 ? width / (points.length - 1) : width;
  const svgPoints = points
    .map((pt) => {
      const px = Math.round(pt.x * stepX);
      const py = Math.round(height - 6 - (pt.y / 30) * (height - 12));
      return `${px},${py}`;
    })
    .join(' ');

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
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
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
            style={{ width: '100%', height: 56, display: 'block' }}
            aria-label="Momentum trend graph over last 6 legal balls"
          >
            <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="#cbd5e1" strokeDasharray="4 4" />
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
              const cy = Math.round(height - 6 - (pt.y / 30) * (height - 12));
              return <circle key={i} cx={cx} cy={cy} r="3.5" fill={barColor} />;
            })}
          </svg>
          <div style={{ fontSize: '0.76rem', color: 'var(--forest)', fontWeight: 600, marginTop: 4 }}>
            {causeText}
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
          {weights.map((item) => (
            <span
              key={item.seq}
              className="chip-btn"
              style={{
                cursor: 'default',
                color: item.weight >= 4 ? '#15803d' : item.weight < 0 ? '#dc2626' : '#334155',
              }}
              title={`Over ${item.displayOver}`}
            >
              {item.badge} ({item.weight > 0 ? `+${item.weight}` : item.weight})
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
