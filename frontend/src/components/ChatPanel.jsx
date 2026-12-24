import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';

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
    <section className="card" aria-label="Live Fan Chat">
      <div className="card-header">
        <h2 className="card-title">
          <MessageSquare size={17} color="#10b981" aria-hidden="true" />
          Fan Chat
        </h2>
        <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          AI Moderated · 5 msgs / 10s
        </span>
      </div>

      <div className="chat-messages" ref={listRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="empty-state">Cheer on your team — chat is live!</div>
        ) : (
          messages.map((m) => (
            <div className="chat-bubble" key={m.id || m._id || `${m.userName}-${m.createdAt}`}>
              <span className="chat-author">
                {m.userName}
                {m.userRole === 'admin' ? ' ★' : ''}
              </span>
              <span>{m.text}</span>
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
            color: '#fca5a5',
            fontSize: '0.79rem',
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
          placeholder={user ? 'Say something to the stadium…' : 'Sign in to join fan chat…'}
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
