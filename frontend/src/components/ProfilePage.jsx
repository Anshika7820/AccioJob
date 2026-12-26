import React from 'react';
import { Award, LogOut, Shield, User } from 'lucide-react';
import { AdminControls } from './AdminControls.jsx';

export function ProfilePage({
  user,
  myPredictions,
  leaderboard,
  onOpenAuth,
  onLogout,
  onSimulate,
  isOffline,
}) {
  if (!user) {
    return (
      <section className="card" aria-label="Authentication and Profile">
        <div className="card-header">
          <h2 className="card-title">
            <User size={18} color="#16a34a" aria-hidden="true" />
            Fan Profile &amp; Sign In
          </h2>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
          Sign in or create a fan account to lock over predictions, climb Fan Power Rankings,
          and join Fan Arena live chat.
        </p>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--soft-green)',
            border: '1px solid var(--mint-border)',
            fontSize: '0.82rem',
            marginBottom: 14,
            color: 'var(--forest)',
          }}
        >
          <div>
            <strong>Recruiter Fan Demo:</strong> fan-demo@krikbuzz.live{' '}
            {import.meta.env.DEV ? '/ RecruiterFan@2026' : '(use provided demo password)'}
          </div>
          <div>
            <strong>Recruiter Admin Demo:</strong> admin-demo@krikbuzz.live{' '}
            {import.meta.env.DEV ? '/ RecruiterAdmin@2026' : '(use provided demo password)'}
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenAuth}>
          Sign In / Create Account
        </button>
      </section>
    );
  }

  const myRow = leaderboard.find((r) => r.userId === user.id);

  return (
    <div className="col-stack">
      <section className="card" aria-label="User Profile">
        <div className="card-header">
          <h2 className="card-title">
            <User size={18} color="#16a34a" aria-hidden="true" />
            {user.name}
          </h2>
          <span className="live-badge">
            {user.role === 'admin' ? (
              <>
                <Shield size={12} aria-hidden="true" /> ADMIN
              </>
            ) : (
              'FAN'
            )}
          </span>
        </div>

        <div style={{ fontSize: '0.86rem', color: 'var(--muted)', marginBottom: 14 }}>
          {user.email}
        </div>

        <div className="stat-pills-grid" style={{ maxWidth: 480, marginBottom: 14 }}>
          <div className="stat-pill">
            <div className="stat-pill-label">Rank</div>
            <div className="stat-pill-value">{myRow ? `#${myRow.rank}` : '—'}</div>
          </div>
          <div className="stat-pill">
            <div className="stat-pill-label">Points</div>
            <div className="stat-pill-value">{myRow?.points ?? 0}</div>
          </div>
          <div className="stat-pill">
            <div className="stat-pill-label">Best Streak</div>
            <div className="stat-pill-value">{myRow?.bestStreak ?? 0}</div>
          </div>
        </div>

        {myRow?.badges?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
            {myRow.badges.map((b) => (
              <span key={b} className="badge-pill">
                {b}
              </span>
            ))}
          </div>
        )}

        <button type="button" className="btn btn-danger" onClick={onLogout}>
          <LogOut size={15} aria-hidden="true" />
          Sign Out
        </button>
      </section>

      {user.role === 'admin' && (
        <AdminControls onSimulate={onSimulate} isOffline={isOffline} />
      )}

      <section className="card" aria-label="Personal Prediction History">
        <div className="card-header">
          <h2 className="card-title">
            <Award size={17} color="#16a34a" aria-hidden="true" />
            Your Prediction History
          </h2>
        </div>
        {myPredictions.length === 0 ? (
          <div className="empty-state">You haven&apos;t placed any over predictions yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Innings / Over</th>
                  <th>Pick</th>
                  <th>Actual</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {[...myPredictions].reverse().map((p) => (
                  <tr key={`${p.innings}-${p.over}`}>
                    <td>
                      Innings {p.innings}, Over {p.over}
                    </td>
                    <td>{p.bucket}</td>
                    <td>
                      {p.status === 'scored'
                        ? `${p.actualRuns} runs (${p.actualBucket})`
                        : 'Pending'}
                    </td>
                    <td>
                      <strong>{p.status === 'scored' ? `+${p.pointsAwarded}` : '—'}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
