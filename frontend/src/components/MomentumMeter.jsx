import React from 'react';
import { Flame } from 'lucide-react';

export function MomentumMeter({ momentum }) {
  if (!momentum) return null;

  const pct = Math.round((momentum.score / (momentum.max || 30)) * 100);
  const barColor =
    momentum.score >= 21 ? '#16a34a' : momentum.score >= 11 ? '#d97706' : '#dc2626';

  return (
    <section className="card" aria-label="Match Momentum Meter">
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

      <div className="momentum-track" role="progressbar" aria-valuenow={momentum.score} aria-valuemin={0} aria-valuemax={30}>
        <div
          className="momentum-fill"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--muted)' }}>
        <span>0–10 Low</span>
        <span>11–20 Building</span>
        <span>21–30 High</span>
      </div>

      {momentum.recentWeights?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {momentum.recentWeights.map((item) => (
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
