import React, { useState } from 'react';
import { Target, Lock, CheckCircle2 } from 'lucide-react';

const BUCKETS = [
  { id: '0-5', label: '0–5', hint: 'Defensive' },
  { id: '6-10', label: '6–10', hint: 'Popular' },
  { id: '11+', label: '11+', hint: 'Aggressive' },
];

export function PredictionsPanel({
  scorecard,
  user,
  myPredictions,
  onPredict,
  onOpenAuth,
  isOffline,
}) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const nextOver = scorecard?.nextPredictableOver;
  const currentInnings = scorecard?.currentInnings || 1;
  const existingForNext = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === nextOver
  );

  async function handleSubmit() {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!nextOver) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onPredict({
        innings: currentInnings,
        over: nextOver,
        bucket: selectedBucket,
      });
      setFeedback({ type: 'ok', text: `Locked in ${selectedBucket} for Over ${nextOver}!` });
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" aria-label="Prediction Arena">
      <div className="card-header">
        <h2 className="card-title">
          <Target size={17} color="#16a34a" aria-hidden="true" />
          Prediction Arena
        </h2>
        <span style={{ fontSize: '0.74rem', color: 'var(--muted)', fontWeight: 600 }}>
          10 pts exact · 3 pts adjacent
        </span>
      </div>

      {!nextOver || scorecard?.status === 'completed' ? (
        <div className="empty-state">
          <Lock size={16} style={{ marginBottom: 4 }} aria-hidden="true" />
          <div>All overs in this innings have started or match ended.</div>
        </div>
      ) : existingForNext ? (
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: 'var(--mint)',
            border: '1px solid #86efac',
            fontSize: '0.86rem',
            color: 'var(--forest)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
            <CheckCircle2 size={16} color="#16a34a" aria-hidden="true" />
            <span>
              Locked for Inn {currentInnings}, Over {nextOver}:{' '}
              <strong>{existingForNext.bucket}</strong>
            </span>
          </div>
          <div style={{ marginTop: 4, fontSize: '0.76rem' }}>
            Points score automatically when Over {nextOver} completes.
          </div>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: '0.83rem', color: 'var(--muted)' }}>
            How many runs in <strong>Innings {currentInnings}, Over {nextOver}</strong>? (Locks
            when Over {nextOver} begins)
          </div>

          <div className="bucket-grid" role="radiogroup" aria-label="Run bucket options">
            {BUCKETS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={selectedBucket === b.id}
                className={`bucket-btn ${selectedBucket === b.id ? 'selected' : ''}`}
                onClick={() => setSelectedBucket(b.id)}
              >
                <div>{b.label}</div>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--muted)' }}>
                  {b.hint}
                </div>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting || isOffline}
            onClick={handleSubmit}
          >
            {user
              ? submitting
                ? 'Submitting…'
                : `Lock Prediction for Over ${nextOver}`
              : 'Sign in to Predict'}
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          style={{
            marginTop: 8,
            fontSize: '0.8rem',
            fontWeight: 600,
            color: feedback.type === 'ok' ? 'var(--primary)' : 'var(--crimson)',
          }}
        >
          {feedback.text}
        </div>
      )}

      {myPredictions.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="hud-label">Your Prediction History</div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Over</th>
                  <th>Pick</th>
                  <th>Actual</th>
                  <th>Pts</th>
                </tr>
              </thead>
              <tbody>
                {myPredictions.slice(-5).reverse().map((p) => (
                  <tr key={`${p.innings}-${p.over}`}>
                    <td>
                      I{p.innings}.{p.over}
                    </td>
                    <td>{p.bucket}</td>
                    <td>
                      {p.status === 'scored' ? `${p.actualRuns} (${p.actualBucket})` : 'Pending'}
                    </td>
                    <td>
                      <strong style={{ color: 'var(--forest)' }}>
                        {p.status === 'scored' ? `+${p.pointsAwarded}` : '—'}
                      </strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
