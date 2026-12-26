import React, { useState } from 'react';
import { Mic, MicOff, Sparkles, Volume2, VolumeX } from 'lucide-react';

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many wickets have fallen?',
  'What happened on the last ball?',
  'Who has the most wickets?',
];

export function AskMatchPanel({ onAsk, isOffline }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [listening, setListening] = useState(false);
  const [speakAloud, setSpeakAloud] = useState(false);

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  async function submitQuestion(qText) {
    const clean = (qText ?? question).trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await onAsk(clean);
      setResult({ question: clean, ...resp });
      if (speakAloud && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(resp.answer);
        utter.rate = 1.04;
        window.speechSynthesis.speak(utter);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleVoiceToggle() {
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser. Please type your question.');
      return;
    }
    if (listening) return;

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError(null);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };

    recognition.onerror = (event) => {
      setError(`Voice capture error: ${event.error || 'unavailable'}`);
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  }

  return (
    <section className="card" aria-label="MatchMind AI Assistant">
      <div className="card-header">
        <h2 className="card-title">
          <Sparkles size={17} color="#16a34a" aria-hidden="true" />
          MatchMind AI
        </h2>
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => setSpeakAloud((v) => !v)}
          aria-label={speakAloud ? 'Mute spoken AI answers' : 'Read AI answers aloud'}
          title={speakAloud ? 'Voice reply ON' : 'Voice reply OFF'}
        >
          {speakAloud ? (
            <Volume2 size={15} color="#16a34a" aria-hidden="true" />
          ) : (
            <VolumeX size={15} aria-hidden="true" />
          )}
        </button>
      </div>

      <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--muted)' }}>
        Ask anything about the match. Grounded strictly in stored deliveries.
      </p>

      <div className="chip-row">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip-btn"
            disabled={loading || isOffline}
            onClick={() => {
              setQuestion(q);
              void submitQuestion(q);
            }}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="input-row"
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion();
        }}
      >
        <label htmlFor="ask-match-input" className="sr-only">
          Ask MatchMind AI about the live match
        </label>
        <input
          id="ask-match-input"
          type="text"
          className="text-input"
          placeholder="Ask stats or tap mic…"
          value={question}
          disabled={isOffline}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button
          type="button"
          className={`btn btn-icon ${listening ? 'btn-danger' : ''}`}
          onClick={handleVoiceToggle}
          disabled={isOffline}
          aria-label={listening ? 'Listening for voice question' : 'Ask with voice microphone'}
          title="Voice Ask the Match"
        >
          {listening ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
        </button>
        <button type="submit" className="btn btn-primary" disabled={loading || isOffline}>
          {loading ? '…' : 'Ask'}
        </button>
      </form>

      {error && (
        <div role="alert" style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--crimson)' }}>
          {error}
        </div>
      )}

      {result && (
        <div className="ai-answer-box" role="region" aria-live="polite">
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--forest)', marginBottom: 4 }}>
            Q: {result.question}
          </div>
          <div>{result.answer}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 6 }}>
            {result.refused
              ? 'Guardrail: Refused ungrounded / out-of-scope query'
              : 'Verified from MongoDB ball-by-ball match records'}
          </div>
        </div>
      )}
    </section>
  );
}
