import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, Trophy } from 'lucide-react';

function getChipClass(badge) {
  if (badge === 'W') return 'ball-chip wicket';
  if (badge === '6') return 'ball-chip six';
  if (badge === '4') return 'ball-chip four';
  return 'ball-chip';
}

export function Scoreboard({ match, scorecard, inningsSummaries, showFullTables }) {
  const [expanded, setExpanded] = useState(false);
  const showTables = showFullTables || expanded;

  if (!scorecard) {
    return (
      <section className="scoreboard-hero" aria-label="Live Scoreboard">
        <div className="empty-state">Loading live scorecard…</div>
      </section>
    );
  }

  const activeInn =
    scorecard.currentInnings === 2 ? scorecard.innings2 : scorecard.innings1;
  const activeBatters = (activeInn?.batters || []).filter((b) =>
    activeInn?.activeBatters?.includes(b.name)
  );
  const currentBowler = (activeInn?.bowlers || []).find(
    (bw) => bw.name === activeInn?.currentBowler
  );

  return (
    <section className="scoreboard-hero" aria-label="Live Scoreboard" aria-live="polite">
      <div className="match-meta-row">
        <span>
          <strong>{match?.title || scorecard.title}</strong> · {match?.venue || 'Mumbai'}
        </span>
        <span>
          {match?.format || 'T10'} · Innings {scorecard.currentInnings} · Cycle #{scorecard.cycle || 1}
        </span>
      </div>

      <div className="score-main-row">
        <div className="team-score-big">
          <span className="team-code">{activeInn?.teamCode || 'IND'}</span>
          <span className="score-digits">
            {scorecard.runs}/{scorecard.wickets}
          </span>
          <span className="overs-digits">
            ({scorecard.overs}/{scorecard.oversLimit} ov)
          </span>
        </div>

        <div className="rate-pills">
          <span className="rate-pill">CRR: {scorecard.runRate?.toFixed?.(2) ?? scorecard.runRate}</span>
          {scorecard.target !== null && scorecard.target !== undefined && (
            <>
              <span className="rate-pill">Target: {scorecard.target}</span>
              <span className="rate-pill">RRR: {scorecard.requiredRunRate}</span>
            </>
          )}
        </div>
      </div>

      {scorecard.resultText && (
        <div
          style={{
            marginTop: 8,
            color: scorecard.status === 'completed' ? '#fcd34d' : '#7dd3fc',
            fontWeight: 600,
            fontSize: '0.88rem',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {scorecard.status === 'completed' && <Trophy size={15} aria-hidden="true" />}
          <span>{scorecard.resultText}</span>
        </div>
      )}

      {scorecard.currentInnings === 2 && scorecard.innings1 && (
        <div style={{ marginTop: 6, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          1st Innings: {scorecard.innings1.teamCode} {scorecard.innings1.runs}/
          {scorecard.innings1.wickets} ({scorecard.innings1.overs} ov)
        </div>
      )}

      <div className="mini-hud-grid">
        <div className="hud-box">
          <div className="hud-label">At the crease</div>
          {activeBatters.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>Waiting for batters…</div>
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
            <div style={{ color: 'var(--text-muted)' }}>Waiting for bowler…</div>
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

      {scorecard.recentBalls?.length > 0 && (
        <div className="recent-balls-strip" aria-label="Recent deliveries">
          {scorecard.recentBalls.map((rb) => (
            <span
              key={rb.seq}
              className={getChipClass(rb.badge)}
              title={`Over ${rb.displayOver}`}
            >
              {rb.badge}
            </span>
          ))}
        </div>
      )}

      {inningsSummaries?.length > 0 && (
        <div className="innings-summary-box" aria-label="AI Innings Summary">
          {inningsSummaries.map((s) => (
            <div key={`${s.cycle}-${s.innings}`} style={{ marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <Sparkles size={14} color="#10b981" aria-hidden="true" />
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

      <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn"
          style={{ padding: '5px 10px', fontSize: '0.76rem' }}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={showTables}
        >
          {showTables ? (
            <>
              <ChevronUp size={14} aria-hidden="true" /> Hide Full Scorecard
            </>
          ) : (
            <>
              <ChevronDown size={14} aria-hidden="true" /> Full Batting &amp; Bowling
            </>
          )}
        </button>
      </div>

      {showTables && (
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
                            <div>{b.name}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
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
                            <td>{bw.name}</td>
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
