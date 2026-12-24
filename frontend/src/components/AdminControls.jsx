import React, { useState } from 'react';
import { FastForward, Play, RotateCcw, Shield, Square } from 'lucide-react';

export function AdminControls({ onSimulate, isOffline }) {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  async function runAction(payload, label) {
    setBusy(true);
    setStatusMsg('');
    try {
      await onSimulate(payload);
      setStatusMsg(label);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-label="Admin Simulator Controls">
      <div className="card-header">
        <h2 className="card-title">
          <Shield size={16} color="#10b981" aria-hidden="true" />
          Admin Match Controls
        </h2>
        {statusMsg && (
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{statusMsg}</span>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || isOffline}
          onClick={() => runAction({ action: 'step' }, 'Bowled 1 ball')}
        >
          <FastForward size={14} aria-hidden="true" />
          Bowl 1 Ball
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || isOffline}
          onClick={() => runAction({ action: 'step', isWicket: true, runs: 0 }, 'Bowled Wicket')}
        >
          Trigger Wicket
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || isOffline}
          onClick={() => runAction({ action: 'start' }, 'Auto simulator ON')}
        >
          <Play size={14} aria-hidden="true" />
          Start Loop
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || isOffline}
          onClick={() => runAction({ action: 'stop' }, 'Auto simulator paused')}
        >
          <Square size={14} aria-hidden="true" />
          Pause Loop
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={busy || isOffline}
          onClick={() => runAction({ action: 'reset' }, 'Match cycle reset')}
        >
          <RotateCcw size={14} aria-hidden="true" />
          New Cycle
        </button>
      </div>
    </section>
  );
}
