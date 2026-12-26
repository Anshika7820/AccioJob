import React from 'react';
import { Bell, BellOff, LogIn, LogOut, Radio, User, WifiOff } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'live', label: 'Live Matches' },
  { id: 'predict', label: 'Predictions' },
  { id: 'chat', label: 'Fan Arena' },
  { id: 'ai', label: 'MatchMind AI' },
  { id: 'leaderboard', label: 'Leaderboard' },
];

export function Navbar({
  route,
  onNavigate,
  wsStatus,
  isOffline,
  notificationsEnabled,
  onToggleNotifications,
  user,
  onOpenAuth,
  onLogout,
  scorecard,
}) {
  const statusClass = isOffline
    ? 'offline'
    : wsStatus === 'live'
    ? 'live'
    : wsStatus === 'reconnecting' || wsStatus === 'connecting'
    ? 'reconnecting'
    : 'offline';

  const statusLabel = isOffline
    ? 'Offline'
    : wsStatus === 'live'
    ? 'Connected'
    : wsStatus === 'reconnecting'
    ? 'Reconnecting…'
    : wsStatus === 'connecting'
    ? 'Connecting…'
    : 'Disconnected';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button
          type="button"
          className="brand-btn"
          onClick={() => onNavigate('home')}
          aria-label="Krikbuzz Live Home"
        >
          <div className="brand-mark" aria-hidden="true">
            KB
          </div>
          <div>
            <div className="brand-title">KRIKBUZZ LIVE</div>
            <div className="brand-sub">The Green Pavilion</div>
          </div>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-link ${route === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="nav-actions">
          <span
            className={`status-pill ${statusClass}`}
            role="status"
            aria-live="polite"
            title="Live WebSocket status"
          >
            {isOffline ? (
              <WifiOff size={12} aria-hidden="true" />
            ) : (
              <span className="pulse-dot" aria-hidden="true" />
            )}
            <Radio size={12} aria-hidden="true" />
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            className="btn btn-nav-ghost btn-icon"
            onClick={onToggleNotifications}
            aria-label={
              notificationsEnabled
                ? 'Disable wicket push notifications'
                : 'Enable wicket push notifications'
            }
            title={notificationsEnabled ? 'Wicket alerts ON' : 'Enable wicket alerts'}
          >
            {notificationsEnabled ? (
              <Bell size={15} color="#4ade80" aria-hidden="true" />
            ) : (
              <BellOff size={15} aria-hidden="true" />
            )}
          </button>

          {user ? (
            <>
              <button
                type="button"
                className="btn btn-nav-ghost"
                onClick={() => onNavigate('profile')}
                aria-label="Open profile"
              >
                <User size={14} aria-hidden="true" />
                <span>{user.name}</span>
              </button>
              <button
                type="button"
                className="btn btn-nav-ghost btn-icon"
                onClick={onLogout}
                aria-label={`Log out ${user.name}`}
                title="Log out"
              >
                <LogOut size={14} aria-hidden="true" />
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onOpenAuth}>
              <LogIn size={14} aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Persistent compact live score ticker for mobile */}
      {scorecard && (
        <div className="mobile-live-strip" aria-live="polite">
          <span>
            ● LIVE · {scorecard.currentInnings === 2 ? 'AUS' : 'IND'} {scorecard.runs}/
            {scorecard.wickets} ({scorecard.overs} ov)
          </span>
          <span>CRR {scorecard.runRate}</span>
        </div>
      )}
    </header>
  );
}
