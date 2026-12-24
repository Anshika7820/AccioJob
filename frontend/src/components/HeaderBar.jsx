import React from 'react';
import { Bell, BellOff, LogIn, LogOut, Radio, WifiOff } from 'lucide-react';

export function HeaderBar({
  wsStatus,
  isOffline,
  notificationsEnabled,
  onToggleNotifications,
  user,
  onOpenAuth,
  onLogout,
}) {
  const statusClass = isOffline
    ? 'offline'
    : wsStatus === 'live'
    ? 'live'
    : wsStatus === 'reconnecting' || wsStatus === 'connecting'
    ? 'reconnecting'
    : 'offline';

  const statusLabel = isOffline
    ? 'Offline (Cached)'
    : wsStatus === 'live'
    ? 'LIVE'
    : wsStatus === 'reconnecting'
    ? 'Reconnecting…'
    : wsStatus === 'connecting'
    ? 'Connecting…'
    : 'Disconnected';

  return (
    <header className="header-bar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          KB
        </div>
        <div>
          <div className="brand-title">Krikbuzz Live</div>
          <div className="brand-sub">Real-time Match Centre</div>
        </div>
      </div>

      <div className="header-actions">
        <span
          className={`status-pill ${statusClass}`}
          role="status"
          aria-live="polite"
          title="WebSocket connection status"
        >
          {isOffline ? (
            <WifiOff size={13} aria-hidden="true" />
          ) : (
            <span className="pulse-dot" aria-hidden="true" />
          )}
          <Radio size={13} aria-hidden="true" />
          {statusLabel}
        </span>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleNotifications}
          aria-label={
            notificationsEnabled
              ? 'Disable wicket push notifications'
              : 'Enable wicket push notifications'
          }
          title={
            notificationsEnabled ? 'Wicket alerts ON' : 'Enable wicket alerts'
          }
        >
          {notificationsEnabled ? (
            <Bell size={16} color="#10b981" aria-hidden="true" />
          ) : (
            <BellOff size={16} aria-hidden="true" />
          )}
        </button>

        {user ? (
          <button
            type="button"
            className="btn"
            onClick={onLogout}
            aria-label={`Log out ${user.name}`}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>
              {user.name} {user.role === 'admin' ? '(Admin)' : ''}
            </span>
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onOpenAuth}>
            <LogIn size={15} aria-hidden="true" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}
