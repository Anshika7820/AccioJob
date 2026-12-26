import React from 'react';
import { Activity, Award, Calendar, Play, Sparkles, Target } from 'lucide-react';
import { Scoreboard } from './Scoreboard.jsx';

export function HomePage({
  match,
  scorecard,
  inningsSummaries,
  upcomingFixtures,
  leaderboard,
  onNavigate,
}) {
  return (
    <div>
      <section className="hero-card" aria-label="Welcome to Krikbuzz Live">
        <span className="hero-kicker">
          <span className="pulse-dot" aria-hidden="true" />
          Cricket never stops. Neither should you.
        </span>
        <h1 className="hero-title">Feel every ball. Live every moment.</h1>
        <p className="hero-sub">
          Real-time cricket scores, Match Momentum analytics, AI commentary, over predictions,
          and a moderated community of fans — all inside The Green Pavilion.
        </p>
        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('live')}
          >
            <Play size={16} aria-hidden="true" />
            Watch Live Match
          </button>
          <button
            type="button"
            className="btn btn-nav-ghost"
            onClick={() => onNavigate('ai')}
          >
            <Sparkles size={16} aria-hidden="true" />
            Explore MatchMind AI
          </button>
        </div>
      </section>

      <Scoreboard
        match={match}
        scorecard={scorecard}
        inningsSummaries={inningsSummaries}
      />

      <div className="home-grid">
        <section className="card" aria-label="MatchMind AI Preview">
          <div className="card-header">
            <h2 className="card-title">
              <Sparkles size={17} color="#16a34a" aria-hidden="true" />
              MatchMind AI
            </h2>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--muted)', lineHeight: 1.5, marginTop: 0 }}>
            Ask questions grounded strictly in MongoDB ball-by-ball statistics: top scorer,
            run rate, wickets, and previous over summaries — never invented stats.
          </p>
          <button
            type="button"
            className="btn btn-forest"
            style={{ width: '100%' }}
            onClick={() => onNavigate('ai')}
          >
            Open MatchMind AI
          </button>
        </section>

        <section className="card" aria-label="Prediction Arena Preview">
          <div className="card-header">
            <h2 className="card-title">
              <Target size={17} color="#16a34a" aria-hidden="true" />
              Prediction Arena
            </h2>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--muted)', lineHeight: 1.5, marginTop: 0 }}>
            Predict the next over&apos;s runs (0–5, 6–10, 11+) before the first delivery is
            bowled. Score 10 points for an exact hit or 3 for adjacent.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => onNavigate('predict')}
          >
            Predict Next Over
          </button>
        </section>

        <section className="card" aria-label="Fan Power Rankings Preview">
          <div className="card-header">
            <h2 className="card-title">
              <Award size={17} color="#16a34a" aria-hidden="true" />
              Top Fan Rankings
            </h2>
          </div>
          {leaderboard.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: 0 }}>
              No predictions scored yet. Be the first to top the leaderboard!
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
              {leaderboard.slice(0, 3).map((r) => (
                <div
                  key={r.userId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.84rem',
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: 'var(--soft-green)',
                  }}
                >
                  <span>
                    #{r.rank} {r.name}
                  </span>
                  <strong>{r.points} pts</strong>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            className="btn"
            style={{ width: '100%' }}
            onClick={() => onNavigate('leaderboard')}
          >
            View Full Leaderboard
          </button>
        </section>
      </div>

      {upcomingFixtures?.length > 0 && (
        <section style={{ marginTop: 18 }} aria-label="Upcoming Demo Fixtures">
          <h2 className="card-title" style={{ marginBottom: 10 }}>
            <Calendar size={17} color="#16a34a" aria-hidden="true" />
            Upcoming Demo Fixtures
          </h2>
          <div className="home-grid" style={{ marginTop: 0 }}>
            {upcomingFixtures.map((fix) => (
              <article className="card" key={fix.matchId}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="live-badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                    DEMO FIXTURE
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{fix.format}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem', marginBottom: 4 }}>
                  {fix.teams?.[0]?.code} vs {fix.teams?.[1]?.code}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 10 }}>
                  {fix.venue} · {fix.scheduledTime || 'Scheduled Demo'}
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{ width: '100%' }}
                  onClick={() => onNavigate('live')}
                >
                  <Activity size={14} aria-hidden="true" />
                  Watch Active Demo Match
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
