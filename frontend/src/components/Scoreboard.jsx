import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, TrendingUp, Trophy } from 'lucide-react';

function getChipClass(badge) {
  if (badge === 'W') return 'ball-chip wicket ball-pop';
  if (badge === '6') return 'ball-chip six ball-pop';
  if (badge === '4') return 'ball-chip four ball-pop';
  return 'ball-chip ball-pop';
}

export function Scoreboard({ match, scorecard, inningsSummaries, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!scorecard) {
    return (
      <section className="scoreboard-card" aria-label="Pulse Scoreboard">
        <div className="empty-state">Loading live match scorecard…</div>
      </section>
    );
  }

  const activeInn =
    scorecard.currentInnings === 2 ? scorecard.innings2 : scorecard.innings1;
  const otherInn =
    scorecard.currentInnings === 2 ? scorecard.innings1 : scorecard.innings2;
  const activeBatters = (activeInn?.batters || []).filter((b) =>
    activeInn?.activeBatters?.includes(b.name)
  );
  const currentBowler = (activeInn?.bowlers || []).find(
    (bw) => bw.name === activeInn?.currentBowler
  );
  const timelineLastSix = (scorecard.recentBalls || []).slice(-6);
  const insights = scorecard.insights;

  return (
    <section className="scoreboard-card" aria-label="Pulse Scoreboard" aria-live="polite">
      <div className="match-meta-row">
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="live-badge">
            <span className="pulse-dot" style={{ width: 7, height: 7, background: '#16a34a' }} />
            LIVE DEMO
          </span>
          <strong>{match?.title || scorecard.title}</strong>
          <span>· {match?.venue || 'Mumbai'}</span>
        </span>
        <span>
          INNINGS {scorecard.currentInnings} · {scorecard.overs}/{scorecard.oversLimit} Overs · Cycle #{scorecard.cycle || 1}
        </span>
      </div>

      <div className="score-main-row">
        <div className="score-teams">
          <span className="team-badge">{activeInn?.teamCode || 'IND'}</span>
          <span className="score-digits">
            {scorecard.runs}/{scorecard.wickets}
          </span>
          <span className="vs-muted">VS</span>
          <span className="team-badge" style={{ background: '#f1f5f9', color: '#334155' }}>
            {otherInn?.teamCode || 'AUS'}{' '}
            {scorecard.currentInnings === 2
              ? `${scorecard.innings1.runs}/${scorecard.innings1.wickets}`
              : '—'}
          </span>
        </div>

        <div className="stat-pills-grid">
          <div className="stat-pill">
            <div className="stat-pill-label">Run Rate</div>
            <div className="stat-pill-value">{scorecard.runRate}</div>
          </div>
          <div className="stat-pill">
            <div className="stat-pill-label">Boundaries</div>
            <div className="stat-pill-value">{scorecard.boundaries ?? 0}</div>
          </div>
          <div className="stat-pill">
            <div className="stat-pill-label">Wickets</div>
            <div className="stat-pill-value">{scorecard.wickets}</div>
          </div>
        </div>
      </div>

      {scorecard.resultText ? (
        <div
          style={{
            marginTop: 10,
            color: 'var(--forest)',
            fontWeight: 700,
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {scorecard.status === 'completed' && <Trophy size={16} color="#16a34a" aria-hidden="true" />}
          <span>{scorecard.resultText}</span>
          {scorecard.target !== null && scorecard.target !== undefined && (
            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
              (Target {scorecard.target} · RRR {scorecard.requiredRunRate})
            </span>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 8, color: 'var(--primary-hover)', fontWeight: 600, fontSize: '0.86rem' }}>
          {activeInn?.teamName || 'Batting side'} setting the pace in Innings {scorecard.currentInnings} ({scorecard.overs} ov).
        </div>
      )}

      {/* Match Timeline: Latest 6 deliveries horizontal timeline */}
      {timelineLastSix.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="hud-label">Match Timeline — Latest 6 Deliveries</div>
          <div className="timeline-strip" aria-label="Latest 6 deliveries timeline">
            {timelineLastSix.map((rb) => (
              <div key={rb.seq} className="timeline-node">
                <span className={getChipClass(rb.badge)}>{rb.badge}</span>
                <span className="timeline-over">{rb.displayOver}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mini-hud-grid">
        <div className="hud-box">
          <div className="hud-label">At the crease</div>
          {activeBatters.length === 0 ? (
            <div style={{ color: 'var(--muted)' }}>Waiting for batters…</div>
          ) : (
            activeBatters.map((b, idx) => (
              <div className="hud-row" key={b.name}>
                <span>
                  {b.name}
                  {idx === 0 ? '*' : ''}
                </span>
                <span>
                  <strong>{b.runs}</strong> ({b.balls}) · SR {b.strikeRate}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="hud-box">
          <div className="hud-label">Bowling</div>
          {!currentBowler ? (
            <div style={{ color: 'var(--muted)' }}>Waiting for bowler…</div>
          ) : (
            <div className="hud-row">
              <span>{currentBowler.name}</span>
              <span>
                {currentBowler.overs}-{currentBowler.runs}-{currentBowler.wickets} (Econ{' '}
                {currentBowler.economy})
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Calculated Match Insights Panel */}
      {insights && (
        <div className="insights-grid" aria-label="Calculated Match Insights">
          <div className="insight-tile">
            <div className="hud-label">
              <TrendingUp size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Scoring Trend
            </div>
            <div className="insight-val">{insights.scoringTrend}</div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">Best Over</div>
            <div className="insight-val">
              {insights.bestOver
                ? `Inn ${insights.bestOver.innings}, Over ${insights.bestOver.over}: ${insights.bestOver.runs} runs`
                : '—'}
            </div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">Recent Wicket</div>
            <div className="insight-val">
              {insights.recentWicket
                ? `${insights.recentWicket.player} (${insights.recentWicket.wicketType} b ${insights.recentWicket.bowler}, ${insights.recentWicket.displayOver})`
                : 'No wickets yet'}
            </div>
          </div>
          <div className="insight-tile">
            <div className="hud-label">Innings Summary</div>
            <div className="insight-val">{insights.inningsSummaryLine}</div>
          </div>
        </div>
      )}

      {inningsSummaries?.length > 0 && (
        <div className="innings-summary-box" aria-label="AI Innings Summary">
          {inningsSummaries.map((s) => (
            <div key={`${s.cycle}-${s.innings}`} style={{ marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
                <Sparkles size={15} color="#16a34a" aria-hidden="true" />
                <span>Innings {s.innings} AI Summary</span>
              </div>
              <div style={{ marginTop: 4 }}>{s.summary}</div>
              {s.highlights?.length > 0 && (
                <ul>
                  {s.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn"
          style={{ padding: '6px 12px', fontSize: '0.78rem' }}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? (
            <>
              <ChevronUp size={14} aria-hidden="true" /> Hide Batting &amp; Bowling Card
            </>
          ) : (
            <>
              <ChevronDown size={14} aria-hidden="true" /> Full Batting &amp; Bowling Card
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: 14, display: 'grid', gap: 14 }}>
          {[scorecard.innings1, scorecard.innings2]
            .filter((inn) => inn && (inn.batters?.length > 0 || inn.bowlers?.length > 0))
            .map((inn) => (
              <div className="hud-box" key={inn.innings}>
                <div className="hud-label">
                  Innings {inn.innings} — {inn.teamName} ({inn.runs}/{inn.wickets} in {inn.overs} ov)
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Batter</th>
                        <th>R</th>
                        <th>B</th>
                        <th>4s</th>
                        <th>6s</th>
                        <th>SR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inn.batters.map((b) => (
                        <tr key={b.name}>
                          <td>
                            <div>
                              <strong>{b.name}</strong>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                              {b.dismissal}
                            </div>
                          </td>
                          <td>
                            <strong>{b.runs}</strong>
                          </td>
                          <td>{b.balls}</td>
                          <td>{b.fours}</td>
                          <td>{b.sixes}</td>
                          <td>{b.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {inn.bowlers?.length > 0 && (
                  <div className="table-wrap" style={{ marginTop: 10 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Bowler</th>
                          <th>O</th>
                          <th>R</th>
                          <th>W</th>
                          <th>Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inn.bowlers.map((bw) => (
                          <tr key={bw.name}>
                            <td>
                              <strong>{bw.name}</strong>
                            </td>
                            <td>{bw.overs}</td>
                            <td>{bw.runs}</td>
                            <td>
                              <strong>{bw.wickets}</strong>
                            </td>
                            <td>{bw.economy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
