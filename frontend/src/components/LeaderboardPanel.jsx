import React from 'react';
import { Award, Medal } from 'lucide-react';

function getPodiumStyle(rank) {
  if (rank === 1) {
    return { bg: 'linear-gradient(180deg, #fef3c7, #fde68a)', color: '#92400e', label: '1st · Gold' };
  }
  if (rank === 2) {
    return { bg: 'linear-gradient(180deg, #f8fafc, #e2e8f0)', color: '#334155', label: '2nd · Silver' };
  }
  if (rank === 3) {
    return { bg: 'linear-gradient(180deg, #ffedd5, #fed7aa)', color: '#9a3412', label: '3rd · Bronze' };
  }
  return null;
}

export function LeaderboardPanel({ leaderboard, currentUserId }) {
  // Visual podium order: 2nd | 1st | 3rd when 3+ players exist
  const topThree = leaderboard.slice(0, 3);
  const podiumOrdered =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <section className="card" aria-label="Fan Power Rankings Leaderboard">
      <div className="card-header">
        <h2 className="card-title">
          <Award size={17} color="#16a34a" aria-hidden="true" />
          Fan Power Rankings
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
          Top 3 Podium · Badges
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          No scored predictions yet — lock a pick in Prediction Arena to top the board!
        </div>
      ) : (
        <>
          <div className="podium-grid" aria-label="Top three fans podium">
            {podiumOrdered.map((top) => {
              const podium = getPodiumStyle(top.rank);
              return (
                <div
                  key={top.userId}
                  className={`podium-card ${top.rank === 1 ? 'first' : ''}`}
                  style={{ background: podium.bg, color: '#111827' }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontWeight: 800,
                      color: podium.color,
                      fontSize: '0.72rem',
                    }}
                  >
                    <Medal size={14} aria-hidden="true" />
                    <span>{podium.label}</span>
                  </div>
                  <div style={{ fontWeight: 900, fontSize: '0.9rem', marginTop: 4 }}>
                    {top.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#334155', marginTop: 2 }}>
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
                  <th>Streak</th>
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
                      <td>{row.bestStreak ?? 0}</td>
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
