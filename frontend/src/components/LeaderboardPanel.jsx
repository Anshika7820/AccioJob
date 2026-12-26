import React from 'react';
import { Award } from 'lucide-react';

export function LeaderboardPanel({ leaderboard, currentUserId }) {
  return (
    <section className="card" aria-label="Fan Power Rankings Leaderboard">
      <div className="card-header">
        <h2 className="card-title">
          <Award size={17} color="#16a34a" aria-hidden="true" />
          Fan Power Rankings
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Live standings</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          No scored predictions yet — lock a pick in Prediction Arena to top the board!
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Fan</th>
                <th>Exact</th>
                <th>Close</th>
                <th>Acc</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((row) => {
                const isMe = currentUserId && row.userId === currentUserId;
                const accuracy =
                  row.scoredCount > 0
                    ? `${Math.round(((row.exactHits + row.closeHits) / row.scoredCount) * 100)}%`
                    : '—';
                return (
                  <tr
                    key={row.userId}
                    style={isMe ? { background: 'var(--mint)', fontWeight: 700 } : undefined}
                  >
                    <td>{row.rank}</td>
                    <td>
                      {row.name}
                      {isMe ? ' (You)' : ''}
                    </td>
                    <td>{row.exactHits}</td>
                    <td>{row.closeHits}</td>
                    <td>{accuracy}</td>
                    <td>
                      <strong style={{ color: 'var(--forest)' }}>{row.points}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
