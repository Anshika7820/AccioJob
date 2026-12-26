import React from 'react';
import { Activity } from 'lucide-react';

function getBallLabel(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.totalRuns > 1 ? `Wd+${ball.totalRuns - 1}` : 'Wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `Nb+${ball.runs}` : 'Nb';
  return String(ball.totalRuns ?? ball.runs ?? 0);
}

function getChipClass(label) {
  if (label === 'W') return 'ball-chip wicket ball-pop';
  if (label === '6') return 'ball-chip six ball-pop';
  if (label === '4') return 'ball-chip four ball-pop';
  return 'ball-chip ball-pop';
}

export function BallFeed({ balls, loading }) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <section className="card" aria-label="AI Commentary Studio">
      <div className="card-header">
        <h2 className="card-title">
          <Activity size={17} color="#16a34a" aria-hidden="true" />
          AI Commentary Studio
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
          {ordered.length} deliveries
        </span>
      </div>

      {loading ? (
        <div className="empty-state">Loading live ball-by-ball feed…</div>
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
                    Innings {ball.innings} · Seq #{ball.seq} · {ball.bowler} → {ball.batsman}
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
