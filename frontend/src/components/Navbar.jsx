import React from 'react';
import { Bell, BellOff, LogIn, LogOut, Moon, Radio, Shield, Sun, User, WifiOff } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'live', label: 'Live Matches' },
  { id: 'predict', label: 'Predictions' },
  { id: 'chat', label: 'Fan Arena' },
  { id: 'ai', label: 'MatchMind AI' },
  { id: 'leaderboard', label: 'Leaderboard' },
];

function CricketBallLogo() {
  return (
    <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="kb-ball" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#b91c1c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#16a34a" />
      <circle cx="32" cy="32" r="20" fill="url(#kb-ball)" stroke="#dcfce7" strokeWidth="2.5" />
      <path
        d="M20 18 C28 28, 28 36, 20 46"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeDasharray="3.5 3"
        fill="none"
      />
      <path
        d="M44 18 C36 28, 36 36, 44 46"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeDasharray="3.5 3"
        fill="none"
      />
    </svg>
  );
}

export function Navbar({
  route,
  onNavigate,
  wsStatus,
  liveLatencyMs,
  theme,
  onToggleTheme,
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
          <CricketBallLogo />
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

          {/* Admin Dashboard item visible ONLY to admin users */}
          {user?.role === 'admin' && (
            <button
              type="button"
              className={`nav-link ${route === 'admin' ? 'active' : ''}`}
              onClick={() => onNavigate('admin')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                border: '1px solid rgba(167, 243, 208, 0.45)',
              }}
            >
              <Shield size={13} aria-hidden="true" />
              Admin Dashboard
            </button>
          )}
        </nav>

        <div className="nav-actions">
          <span
            className={`status-pill ${statusClass}`}
            role="status"
            aria-live="polite"
            title={
              typeof liveLatencyMs === 'number'
                ? `Last live ball delivery latency: ${liveLatencyMs} ms`
                : 'Live WebSocket status'
            }
          >
            {isOffline ? (
              <WifiOff size={12} aria-hidden="true" />
            ) : (
              <span className="pulse-dot" aria-hidden="true" />
            )}
            <Radio size={12} aria-hidden="true" />
            <span>
              {statusLabel}
              {wsStatus === 'live' && typeof liveLatencyMs === 'number'
                ? ` · ${liveLatencyMs}ms`
                : ''}
            </span>
          </span>

          <button
            type="button"
            className="btn btn-nav-ghost btn-icon"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? (
              <Sun size={15} color="#fde68a" aria-hidden="true" />
            ) : (
              <Moon size={15} aria-hidden="true" />
            )}
          </button>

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
                onClick={() => onNavigate(user.role === 'admin' ? 'admin' : 'profile')}
                aria-label="Open profile or admin dashboard"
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
