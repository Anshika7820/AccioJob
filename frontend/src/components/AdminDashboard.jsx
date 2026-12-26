import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Cpu,
  FastForward,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Square,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../services/api.js';

export function AdminDashboard({ user, token, onSimulate, isOffline, liveLatencyMs }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!token || isOffline) return;
    setLoading(true);
    try {
      const data = await api.getAdminOverview(token, 'demo');
      setOverview(data);
    } catch (err) {
      setActionMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, isOffline]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function runSim(payload, label) {
    setActionMsg('');
    try {
      await onSimulate(payload);
      setActionMsg(label);
      setConfirmReset(false);
      await loadOverview();
    } catch (err) {
      setActionMsg(err.message);
    }
  }

  async function handleDeleteChat(messageId) {
    try {
      await api.deleteChatMessage(messageId, token);
      setActionMsg('Chat message removed');
      await loadOverview();
    } catch (err) {
      setActionMsg(err.message);
    }
  }

  if (!user || user.role !== 'admin') {
    return (
      <section className="card">
        <div className="empty-state">Admin role required to access this dashboard.</div>
      </section>
    );
  }

  const counts = overview?.counts || {};
  const ai = overview?.aiStatus || {};
  const sim = overview?.simulator || {};

  return (
    <div className="col-stack">
      {user.isDemoAccount && (
        <div
          className="card"
          style={{
            background: 'var(--mint)',
            borderColor: '#4ade80',
            color: 'var(--forest)',
          }}
          role="status"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800 }}>
            <Shield size={18} color="#16a34a" aria-hidden="true" />
            <span>Recruiter Demo Mode</span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '0.86rem', lineHeight: 1.5 }}>
            Welcome to Krikbuzz Live Admin. Explore the match simulator, fan activity,
            predictions and AI monitoring. Demo safety active: permanent role changes, account
            deletions, and secret key exposure are blocked.
          </p>
        </div>
      )}

      {/* 1. Overview */}
      <section className="card" aria-label="Admin Overview">
        <div className="card-header">
          <h2 className="card-title">
            <Shield size={18} color="#16a34a" aria-hidden="true" />
            Admin Overview
          </h2>
          <button type="button" className="btn" onClick={loadOverview} disabled={loading || isOffline}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </div>

        <div className="insights-grid" style={{ marginTop: 0 }}>
          <div className="insight-tile">
            <div className="hud-label">Match Status</div>
            <div className="insight-val">
              {overview?.match?.status?.toUpperCase() || 'LIVE'} · Cycle #{overview?.match?.cycle || 1} · Seq #{overview?.match?.lastSeq || 0}
            </div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">WS Clients / Latency</div>
            <div className="insight-val">
              {sim.connectedWsClients ?? 0} online · {sim.pubsubMode || 'memory'} ·{' '}
              {typeof liveLatencyMs === 'number' ? `${liveLatencyMs}ms` : 'awaiting live ball'}
            </div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">Registered Users</div>
            <div className="insight-val">{counts.users ?? 0} accounts</div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">Stored Records</div>
            <div className="insight-val">
              {counts.balls ?? 0} balls · {counts.predictions ?? 0} picks · {counts.chatMessages ?? 0} chats
            </div>
          </div>
        </div>
      </section>

      {/* 2 & 3. Match Control + Live Simulator */}
      <section className="card" aria-label="Match Control and Live Simulator">
        <div className="card-header">
          <h2 className="card-title">
            <Activity size={17} color="#16a34a" aria-hidden="true" />
            Match Control &amp; Live Simulator ({sim.running ? 'Running' : 'Paused'})
          </h2>
          {actionMsg && (
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)' }}>
              {actionMsg}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isOffline}
            onClick={() => runSim({ action: 'step' }, 'Bowled 1 delivery')}
          >
            <FastForward size={14} aria-hidden="true" /> Bowl 1 Ball
          </button>
          <button
            type="button"
            className="btn"
            disabled={isOffline}
            onClick={() => runSim({ action: 'step', runs: 6, extraType: 'none', isWicket: false }, 'Triggered SIX!')}
          >
            Trigger Six (6)
          </button>
          <button
            type="button"
            className="btn"
            disabled={isOffline}
            onClick={() => runSim({ action: 'step', runs: 0, isWicket: true }, 'Triggered Wicket!')}
          >
            Trigger Wicket
          </button>
          <button
            type="button"
            className="btn btn-forest"
            disabled={isOffline}
            onClick={() => runSim({ action: 'start' }, 'Auto simulator started')}
          >
            <Play size={14} aria-hidden="true" /> Start Loop
          </button>
          <button
            type="button"
            className="btn"
            disabled={isOffline}
            onClick={() => runSim({ action: 'stop' }, 'Auto simulator paused')}
          >
            <Square size={14} aria-hidden="true" /> Pause Loop
          </button>

          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-danger"
              disabled={isOffline}
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={14} aria-hidden="true" /> Reset Match Cycle…
            </button>
          ) : (
            <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => runSim({ action: 'reset', confirm: true }, 'Started new cycle (seq preserved)')}
              >
                Confirm New Cycle
              </button>
              <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
        {/* 4. Ball Management */}
        <section className="card" aria-label="Ball Management">
          <div className="card-header">
            <h2 className="card-title">
              <Activity size={17} color="#16a34a" aria-hidden="true" />
              Ball Management (Latest 25)
            </h2>
          </div>
          <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Over</th>
                  <th>Matchup</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.recentBalls || []).map((b) => (
                  <tr key={b.seq}>
                    <td>#{b.seq}</td>
                    <td>{b.displayOver}</td>
                    <td>
                      {b.bowler} → {b.batsman}
                    </td>
                    <td>
                      <strong>{b.isWicket ? 'WICKET' : `${b.totalRuns}r`}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Fan Management */}
        <section className="card" aria-label="Fan Management">
          <div className="card-header">
            <h2 className="card-title">
              <Users size={17} color="#16a34a" aria-hidden="true" />
              Fan Management
            </h2>
          </div>
          <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.users || []).map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <span className="badge-pill">
                        {u.role}
                        {u.isDemoAccount ? ' · demo' : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
        {/* 6. Predictions */}
        <section className="card" aria-label="Predictions Monitor">
          <div className="card-header">
            <h2 className="card-title">
              <Target size={17} color="#16a34a" aria-hidden="true" />
              Predictions Activity
            </h2>
          </div>
          {(overview?.predictions || []).length === 0 ? (
            <div className="empty-state">No predictions recorded yet.</div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fan</th>
                    <th>Inn.Over</th>
                    <th>Pick</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.predictions.map((p) => (
                    <tr key={p._id}>
                      <td>{p.userName}</td>
                      <td>
                        I{p.innings}.{p.over}
                      </td>
                      <td>{p.bucket}</td>
                      <td>
                        {p.status === 'scored' ? `+${p.pointsAwarded} pts` : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 7. Leaderboard */}
        <section className="card" aria-label="Admin Leaderboard View">
          <div className="card-header">
            <h2 className="card-title">
              <Award size={17} color="#16a34a" aria-hidden="true" />
              Leaderboard Standings
            </h2>
          </div>
          {(overview?.leaderboard || []).length === 0 ? (
            <div className="empty-state">No scored leaderboard entries yet.</div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Fan</th>
                    <th>Exact</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.leaderboard.map((row) => (
                    <tr key={row.userId}>
                      <td>{row.rank}</td>
                      <td>{row.name}</td>
                      <td>{row.exactHits}</td>
                      <td>
                        <strong>{row.points}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
        {/* 8. Chat Moderation */}
        <section className="card" aria-label="Chat Moderation">
          <div className="card-header">
            <h2 className="card-title">
              <MessageSquare size={17} color="#16a34a" aria-hidden="true" />
              Chat Moderation
            </h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Blocked by AI: {ai.moderatedBlockedCount ?? 0}
            </span>
          </div>
          {(overview?.recentChat || []).length === 0 ? (
            <div className="empty-state">No chat messages to review.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {overview.recentChat.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--soft-green)',
                    border: '1px solid var(--mint-border)',
                    fontSize: '0.83rem',
                  }}
                >
                  <div>
                    <strong>{m.userName}:</strong> {m.text}
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-icon"
                    onClick={() => handleDeleteChat(m.id)}
                    aria-label={`Remove chat message from ${m.userName}`}
                    title="Remove message"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 9. AI Monitoring */}
        <section className="card" aria-label="AI Service Monitoring">
          <div className="card-header">
            <h2 className="card-title">
              <Cpu size={17} color="#16a34a" aria-hidden="true" />
              AI Monitoring (No Secrets Exposed)
            </h2>
          </div>
          <div className="insights-grid" style={{ marginTop: 0 }}>
            <div className="insight-tile">
              <div className="hud-label">Provider / Mode</div>
              <div className="insight-val">
                {ai.provider || 'deterministic-fallback'} ({ai.model || 'built-in'})
              </div>
            </div>
            <div className="insight-tile">
              <div className="hud-label">Commentary Generated</div>
              <div className="insight-val">{ai.commentaryGeneratedCount ?? 0} lines</div>
            </div>
            <div className="insight-tile">
              <div className="hud-label">MatchMind Q&amp;A Calls</div>
              <div className="insight-val">{ai.askQueriesCount ?? 0} queries</div>
            </div>
            <div className="insight-tile">
              <div className="hud-label">Moderation Allowed / Blocked</div>
              <div className="insight-val">
                {ai.moderatedAllowedCount ?? 0} allowed · {ai.moderatedBlockedCount ?? 0} blocked
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 10. Live Activity Feed */}
      <section className="card" aria-label="Admin Live Activity Feed">
        <div className="card-header">
          <h2 className="card-title">
            <Activity size={17} color="#16a34a" aria-hidden="true" />
            Live Activity Feed
          </h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            Real database events
          </span>
        </div>
        {(overview?.activityFeed || []).length === 0 ? (
          <div className="empty-state">No recorded activity yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
            {overview.activityFeed.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'var(--soft-green)',
                  border: '1px solid var(--mint-border)',
                  fontSize: '0.82rem',
                }}
              >
                <span>
                  <span className="badge-pill" style={{ marginRight: 6 }}>
                    {item.kind}
                  </span>
                  {item.summary}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--muted)', flexShrink: 0 }}>
                  {item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
