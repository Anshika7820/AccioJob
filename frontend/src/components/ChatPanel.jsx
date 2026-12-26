import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';

function getInitials(name = 'Fan') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ChatPanel({ messages, user, onSendChat, onOpenAuth, isOffline }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSending(true);
    setError(null);
    try {
      await onSendChat(clean);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card" aria-label="Fan Arena Live Chat">
      <div className="card-header">
        <h2 className="card-title">
          <MessageSquare size={17} color="#16a34a" aria-hidden="true" />
          Fan Arena
        </h2>
        <span style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>
          AI Moderated · 5 msgs / 10s
        </span>
      </div>

      <div className="chat-messages" ref={listRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="empty-state">Cheer on your team — Fan Arena is live!</div>
        ) : (
          messages.map((m) => (
            <div className="chat-bubble chat-row" key={m.id || m._id || `${m.userName}-${m.createdAt}`}>
              <div className="chat-avatar" aria-hidden="true">
                {getInitials(m.userName)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'baseline' }}>
                  <span className="chat-author">
                    {m.userName}
                    {m.userRole === 'admin' ? ' ★' : ''}
                  </span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--muted)' }}>
                    {formatTime(m.createdAt)}
                  </span>
                </div>
                <div style={{ marginTop: 2 }}>{m.text}</div>
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            color: 'var(--crimson)',
            fontSize: '0.8rem',
            fontWeight: 600,
            marginBottom: 8,
          }}
        >
          <ShieldAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form className="input-row" onSubmit={handleSubmit}>
        <label htmlFor="fan-chat-input" className="sr-only">
          Send a fan chat message
        </label>
        <input
          id="fan-chat-input"
          type="text"
          className="text-input"
          placeholder={user ? 'Type your message…' : 'Sign in to join Fan Arena…'}
          value={text}
          maxLength={500}
          disabled={isOffline}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={sending || isOffline}
          aria-label="Send chat message"
        >
          <Send size={15} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
