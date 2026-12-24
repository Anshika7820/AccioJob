import React from 'react';
import { Award } from 'lucide-react';

export function LeaderboardPanel({ leaderboard }) {
  return (
    <section className="card" aria-label="Prediction Leaderboard">
      <div className="card-header">
        <h2 className="card-title">
          <Award size={17} color="#f59e0b" aria-hidden="true" />
          Fan Leaderboard
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Live standings</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          No predictions yet — lock a pick for the next over to top the board!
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
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((row) => (
                <tr key={row.userId}>
                  <td>{row.rank}</td>
                  <td>{row.name}</td>
                  <td>{row.exactHits}</td>
                  <td>{row.closeHits}</td>
                  <td>
                    <strong style={{ color: 'var(--emerald)' }}>{row.points}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
