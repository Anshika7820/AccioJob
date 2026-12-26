import React from 'react';
import { Award, Medal } from 'lucide-react';

function getPodiumColor(rank) {
  if (rank === 1) return { bg: '#fef3c7', color: '#b45309', label: '1st' };
  if (rank === 2) return { bg: '#f1f5f9', color: '#475569', label: '2nd' };
  if (rank === 3) return { bg: '#ffedd5', color: '#c2410c', label: '3rd' };
  return null;
}

export function LeaderboardPanel({ leaderboard, currentUserId }) {
  return (
    <section className="card" aria-label="Fan Power Rankings Leaderboard">
      <div className="card-header">
        <h2 className="card-title">
          <Award size={17} color="#16a34a" aria-hidden="true" />
          Fan Power Rankings
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
          Top 3 highlighted · Badges
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          No scored predictions yet — lock a pick in Prediction Arena to top the board!
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 8,
              marginBottom: 12,
            }}
          >
            {leaderboard.slice(0, 3).map((top) => {
              const podium = getPodiumColor(top.rank);
              return (
                <div
                  key={top.userId}
                  style={{
                    padding: '10px 10px',
                    borderRadius: 12,
                    background: podium.bg,
                    border: '1px solid rgba(0,0,0,0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800, color: podium.color, fontSize: '0.76rem' }}>
                    <Medal size={14} aria-hidden="true" />
                    <span>{podium.label} Place</span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', marginTop: 3 }}>
                    {top.name}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    <strong>{top.points}</strong> pts · {top.exactHits} exact
                  </div>
                </div>
              );
            })}
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fan &amp; Achievements</th>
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
                        <div>
                          {row.name}
                          {isMe ? ' (You)' : ''}
                        </div>
                        {row.badges?.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                            {row.badges.map((badge) => (
                              <span key={badge} className="badge-pill">
                                {badge}
                              </span>
                            ))}
                          </div>
                        )}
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
        </>
      )}
    </section>
  );
}
