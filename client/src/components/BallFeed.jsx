import React from 'react';
import { Activity } from 'lucide-react';

function getBallLabel(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.totalRuns > 1 ? `Wd+${ball.totalRuns - 1}` : 'Wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `Nb+${ball.runs}` : 'Nb';
  return String(ball.totalRuns ?? ball.runs ?? 0);
}

function getChipClass(label) {
  if (label === 'W') return 'ball-chip wicket';
  if (label === '6') return 'ball-chip six';
  if (label === '4') return 'ball-chip four';
  return 'ball-chip';
}

export function BallFeed({ balls, loading }) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <section className="card" aria-label="Ball-by-ball commentary feed">
      <div className="card-header">
        <h2 className="card-title">
          <Activity size={17} color="#10b981" aria-hidden="true" />
          Ball-by-Ball Commentary
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {ordered.length} balls
        </span>
      </div>

      {loading ? (
        <div className="empty-state">Loading live feed…</div>
      ) : ordered.length === 0 ? (
        <div className="empty-state">Waiting for the first delivery…</div>
      ) : (
        <div className="feed-list">
          {ordered.map((ball) => {
            const label = getBallLabel(ball);
            return (
              <article className="feed-item" key={ball.seq}>
                <div>
                  <div className="feed-over">{ball.displayOver}</div>
                  <span className={getChipClass(label)}>{label}</span>
                </div>
                <div>
                  <div className="feed-commentary">
                    {ball.commentary ||
                      `${ball.bowler} to ${ball.batsman}, ${
                        ball.isWicket
                          ? `OUT (${ball.wicketType})!`
                          : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`
                      }`}
                  </div>
                  <div className="feed-meta">
                    Inn {ball.innings} · Seq #{ball.seq} · {ball.bowler} → {ball.batsman}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
