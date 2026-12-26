import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  ClipboardList,
  MessageSquare,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { api } from './services/api.js';
import { createMatchSocket } from './services/wsClient.js';
import {
  loadAuth,
  loadMatchCache,
  saveAuth,
  saveMatchCache,
} from './services/offlineStore.js';
import { HeaderBar } from './components/HeaderBar.jsx';
import { Scoreboard } from './components/Scoreboard.jsx';
import { BallFeed } from './components/BallFeed.jsx';
import { PredictionsPanel } from './components/PredictionsPanel.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ChatPanel } from './components/ChatPanel.jsx';
import { AskMatchPanel } from './components/AskMatchPanel.jsx';
import { AdminControls } from './components/AdminControls.jsx';
import { AuthModal } from './components/AuthModal.jsx';

const MATCH_ID = 'demo';

async function notifyWicket(ball) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const title = `WICKET! ${ball.dismissedPlayer || ball.batsman} is OUT`;
  const body = `${ball.displayOver} — ${ball.wicketType} b ${ball.bowler}${
    ball.scorecard ? ` (${ball.scorecard.runs}/${ball.scorecard.wickets})` : ''
  }`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/icon.svg',
          tag: `wicket-${ball.seq}`,
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/icon.svg' });
  } catch {
    // Ignore notification restrictions
  }
}

export default function App() {
  const [auth, setAuth] = useState(() => loadAuth());
  const [authOpen, setAuthOpen] = useState(false);

  const [match, setMatch] = useState(null);
  const [scorecard, setScorecard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [inningsSummaries, setInningsSummaries] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [activeTab, setActiveTab] = useState('live');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  const lastSeqRef = useRef(0);
  const notifyEnabledRef = useRef(false);
  notifyEnabledRef.current = notificationsEnabled;
  const authTokenRef = useRef(auth?.token || null);
  authTokenRef.current = auth?.token || null;

  // Persist match cache for offline PWA scorecard
  useEffect(() => {
    if (scorecard) {
      saveMatchCache(MATCH_ID, {
        match,
        scorecard,
        balls: balls.slice(-120),
        inningsSummaries,
        leaderboard,
        lastSeq: lastSeqRef.current,
      });
    }
  }, [match, scorecard, balls, inningsSummaries, leaderboard]);

  const loadInitialMatch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [detail, lb, chat] = await Promise.all([
        api.getMatchDetail(MATCH_ID),
        api.getLeaderboard(MATCH_ID),
        api.getChat(MATCH_ID),
      ]);
      setMatch(detail.match);
      setScorecard(detail.scorecard);
      setBalls(detail.balls || []);
      setInningsSummaries(detail.inningsSummaries || []);
      setLeaderboard(lb.leaderboard || []);
      setChatMessages(chat.messages || []);

      const maxSeq =
        detail.balls?.length > 0
          ? detail.balls[detail.balls.length - 1].seq
          : detail.match?.lastSeq || 0;
      lastSeqRef.current = maxSeq;
      setIsOffline(false);
    } catch (err) {
      const cached = loadMatchCache(MATCH_ID);
      if (cached) {
        setMatch(cached.match);
        setScorecard(cached.scorecard);
        setBalls(cached.balls || []);
        setInningsSummaries(cached.inningsSummaries || []);
        setLeaderboard(cached.leaderboard || []);
        lastSeqRef.current = cached.lastSeq || 0;
        setIsOffline(true);
      } else {
        setLoadError(err.message || 'Unable to load match data');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialMatch();
  }, [loadInitialMatch]);

  // Load user's predictions when signed in
  useEffect(() => {
    if (!auth?.token) {
      setMyPredictions([]);
      return;
    }
    api
      .getMyPredictions(MATCH_ID, auth.token)
      .then((res) => setMyPredictions(res.predictions || []))
      .catch(() => {});
  }, [auth?.token]);

  // Track browser online/offline state
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      void loadInitialMatch();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadInitialMatch]);

  // WebSocket live subscription with replay-on-reconnect (`since=<lastSeq>`)
  useEffect(() => {
    if (loading) return;

    const socket = createMatchSocket({
      matchId: MATCH_ID,
      getLastSeq: () => lastSeqRef.current,
      onStatusChange: (status) => {
        setWsStatus(status);
        if (status === 'live') setIsOffline(false);
        if (status === 'offline') setIsOffline(true);
      },
      onEvent: (event) => {
        if (event.type === 'ball') {
          if (event.seq > lastSeqRef.current) {
            lastSeqRef.current = event.seq;
          }
          setBalls((prev) => {
            if (prev.some((b) => b.seq === event.seq)) return prev;
            const nextCycle = prev.filter((b) => b.cycle === event.cycle);
            return [...nextCycle, event].slice(-150);
          });
          if (event.scorecard) {
            setScorecard(event.scorecard);
          }
          if (event.isWicket && notifyEnabledRef.current) {
            void notifyWicket(event);
          }
        } else if (event.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === event.seq ? { ...b, commentary: event.commentary } : b
            )
          );
        } else if (event.type === 'chat') {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === event.message.id)) return prev;
            return [...prev, event.message].slice(-60);
          });
        } else if (event.type === 'leaderboard') {
          setLeaderboard(event.leaderboard || []);
          if (authTokenRef.current) {
            api
              .getMyPredictions(MATCH_ID, authTokenRef.current)
              .then((res) => setMyPredictions(res.predictions || []))
              .catch(() => {});
          }
        } else if (event.type === 'innings_summary') {
          setInningsSummaries((prev) => [
            ...prev.filter(
              (s) => !(s.cycle === event.cycle && s.innings === event.innings)
            ),
            {
              innings: event.innings,
              cycle: event.cycle,
              summary: event.summary,
              highlights: event.highlights,
            },
          ]);
        } else if (event.type === 'match_reset') {
          setBalls([]);
          setInningsSummaries([]);
          setMyPredictions([]);
          if (event.scorecard) setScorecard(event.scorecard);
        }
      },
    });

    return () => socket.close();
  }, [loading]);

  async function handleToggleNotifications() {
    if (typeof Notification === 'undefined') return;
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotificationsEnabled(true);
    }
  }

  function handleAuthSuccess(data) {
    saveAuth(data);
    setAuth(data);
  }

  function handleLogout() {
    saveAuth(null);
    setAuth(null);
    setMyPredictions([]);
  }

  async function handlePredict(payload) {
    const res = await api.placePrediction(MATCH_ID, payload, auth.token);
    setMyPredictions((prev) => [...prev, res.prediction]);
  }

  async function handleSendChat(text) {
    const res = await api.sendChat(MATCH_ID, text, auth.token);
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === res.message.id)) return prev;
      return [...prev, res.message].slice(-60);
    });
  }

  async function handleAsk(question) {
    return api.askMatch(MATCH_ID, question, auth?.token);
  }

  async function handleSimulate(payload) {
    await api.simulate(MATCH_ID, payload, auth.token);
  }

  return (
    <div className="app-shell">
      <HeaderBar
        wsStatus={wsStatus}
        isOffline={isOffline}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={handleToggleNotifications}
        user={auth?.user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      {isOffline && (
        <div className="banner offline" role="status">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <WifiOff size={16} aria-hidden="true" />
            Offline mode — displaying cached scorecard. Live feed will auto-replay when back online.
          </span>
        </div>
      )}

      {loadError && (
        <div className="banner error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn" onClick={loadInitialMatch}>
            Retry
          </button>
        </div>
      )}

      <main>
        <Scoreboard
          match={match}
          scorecard={scorecard}
          inningsSummaries={inningsSummaries}
          showFullTables={activeTab === 'scorecard'}
        />

        {auth?.user?.role === 'admin' && (
          <div style={{ marginTop: 12 }}>
            <AdminControls onSimulate={handleSimulate} isOffline={isOffline} />
          </div>
        )}

        <div className="main-grid">
          <div className={`col-stack ${activeTab === 'live' || activeTab === 'scorecard' ? '' : 'panel-hidden-mobile'}`}>
            <BallFeed balls={balls} loading={loading} />
          </div>

          <div className={`col-stack ${activeTab === 'predict' ? '' : 'panel-hidden-mobile'}`}>
            <PredictionsPanel
              scorecard={scorecard}
              user={auth?.user}
              myPredictions={myPredictions}
              onPredict={handlePredict}
              onOpenAuth={() => setAuthOpen(true)}
              isOffline={isOffline}
            />
            <LeaderboardPanel leaderboard={leaderboard} />
          </div>

          <div className={`col-stack ${activeTab === 'chat' || activeTab === 'ask' ? '' : 'panel-hidden-mobile'}`}>
            <div className={activeTab === 'ask' ? 'panel-hidden-mobile' : ''}>
              <ChatPanel
                messages={chatMessages}
                user={auth?.user}
                onSendChat={handleSendChat}
                onOpenAuth={() => setAuthOpen(true)}
                isOffline={isOffline}
              />
            </div>
            <div className={activeTab === 'chat' ? 'panel-hidden-mobile' : ''}>
              <AskMatchPanel onAsk={handleAsk} isOffline={isOffline} />
            </div>
          </div>
        </div>
      </main>

      <nav className="mobile-tabs" aria-label="Match sections">
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'live' ? 'active' : ''}`}
          onClick={() => setActiveTab('live')}
        >
          <Activity size={18} aria-hidden="true" />
          <span>Live</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'scorecard' ? 'active' : ''}`}
          onClick={() => setActiveTab('scorecard')}
        >
          <ClipboardList size={18} aria-hidden="true" />
          <span>Scorecard</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'predict' ? 'active' : ''}`}
          onClick={() => setActiveTab('predict')}
        >
          <Award size={18} aria-hidden="true" />
          <span>Predict</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => setActiveTab('chat')}
        >
          <MessageSquare size={18} aria-hidden="true" />
          <span>Chat</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'ask' ? 'active' : ''}`}
          onClick={() => setActiveTab('ask')}
        >
          <Sparkles size={18} aria-hidden="true" />
          <span>Ask AI</span>
        </button>
      </nav>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        api={api}
      />
    </div>
  );
}
