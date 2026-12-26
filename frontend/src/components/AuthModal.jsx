import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export function AuthModal({ isOpen, onClose, onAuthSuccess, api }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data =
        mode === 'signup'
          ? await api.signup({ name, email, password })
          : await api.login({ email, password });
      onAuthSuccess(data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="modal-card">
        <div className="card-header">
          <h2 className="card-title" id="auth-modal-title">
            {mode === 'signup' ? 'Create Fan Account' : 'Sign In to Krikbuzz Live'}
          </h2>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close sign in dialog"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="form-field">
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                type="text"
                className="text-input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav"
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              className="text-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan-demo@krikbuzz.live"
            />
          </div>

          <div className="form-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              className="text-input"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>

          {error && (
            <div role="alert" style={{ color: 'var(--crimson)', fontSize: '0.82rem', marginBottom: 10 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? 'Please wait…' : mode === 'signup' ? 'Sign Up' : 'Sign In'}
          </button>
        </form>

        {mode === 'login' && (
          <div
            style={{
              marginTop: 10,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'var(--soft-green)',
              border: '1px solid var(--mint-border)',
              fontSize: '0.75rem',
              color: 'var(--forest)',
              lineHeight: 1.5,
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
        )}

        <div style={{ marginTop: 12, textAlign: 'center', fontSize: '0.82rem', color: 'var(--muted)' }}>
          {mode === 'signup' ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
              >
                Sign In
              </button>
            </>
          ) : (
            <>
              New to Krikbuzz?{' '}
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
              >
                Create Fan Account
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
