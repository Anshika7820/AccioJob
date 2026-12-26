import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Home,
  MessageSquare,
  Target,
  User,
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
import { Navbar } from './components/Navbar.jsx';
import { HomePage } from './components/HomePage.jsx';
import { Scoreboard } from './components/Scoreboard.jsx';
import { MomentumMeter } from './components/MomentumMeter.jsx';
import { BallFeed } from './components/BallFeed.jsx';
import { PredictionsPanel } from './components/PredictionsPanel.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ChatPanel } from './components/ChatPanel.jsx';
import { AskMatchPanel } from './components/AskMatchPanel.jsx';
import { AdminControls } from './components/AdminControls.jsx';
import { ProfilePage } from './components/ProfilePage.jsx';
import { AdminDashboard } from './components/AdminDashboard.jsx';
import { AuthModal } from './components/AuthModal.jsx';

const MATCH_ID = 'demo';

const ROUTE_PATHS = {
  home: '/',
  live: '/live',
  predict: '/predict',
  chat: '/chat',
  ai: '/ai',
  leaderboard: '/leaderboard',
  profile: '/profile',
  admin: '/admin',
};

function pathToRoute(pathname) {
  const entry = Object.entries(ROUTE_PATHS).find(([, p]) => p === pathname);
  return entry ? entry[0] : 'live';
}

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
    // Ignore notification permission errors
  }
}

export default function App() {
  const [route, setRoute] = useState(() =>
    typeof window !== 'undefined' ? pathToRoute(window.location.pathname) : 'live'
  );
  const [auth, setAuth] = useState(() => loadAuth());
  const [authOpen, setAuthOpen] = useState(false);

  const [match, setMatch] = useState(null);
  const [upcomingFixtures, setUpcomingFixtures] = useState([]);
  const [scorecard, setScorecard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [inningsSummaries, setInningsSummaries] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [liveLatencyMs, setLiveLatencyMs] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('krikbuzz_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('krikbuzz_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const lastSeqRef = useRef(0);
  const gapBufferRef = useRef(new Map());
  const gapHealingRef = useRef(false);
  const notifyEnabledRef = useRef(false);
  notifyEnabledRef.current = notificationsEnabled;
  const authTokenRef = useRef(auth?.token || null);
  authTokenRef.current = auth?.token || null;

  useEffect(() => {
    const onPopState = () => setRoute(pathToRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute) => {
    setRoute(nextRoute);
    const targetPath = ROUTE_PATHS[nextRoute] || '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
      const [allMatches, detail, lb, chat] = await Promise.all([
        api.getMatches(),
        api.getMatchDetail(MATCH_ID),
        api.getLeaderboard(MATCH_ID),
        api.getChat(MATCH_ID),
      ]);
      setUpcomingFixtures(
        (allMatches.matches || []).filter((m) => m.matchId !== MATCH_ID)
      );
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

  // Contiguous ball applier: never advances cursor past a sequence gap
  const applyContiguousBall = useCallback((ballEvent) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ballEvent.seq)) return prev;
      const nextCycle = prev.filter((b) => b.cycle === ballEvent.cycle);
      return [...nextCycle, ballEvent].slice(-150);
    });
    if (ballEvent.scorecard) {
      setScorecard(ballEvent.scorecard);
    }
    if (ballEvent.isWicket && notifyEnabledRef.current) {
      void notifyWicket(ballEvent);
    }
  }, []);

  const healSequenceGap = useCallback(async () => {
    if (gapHealingRef.current) return;
    gapHealingRef.current = true;
    try {
      const { balls: missed } = await api.getBallsSince(MATCH_ID, lastSeqRef.current);
      for (const b of missed || []) {
        if (b.seq <= lastSeqRef.current) continue;
        applyContiguousBall(b);
        lastSeqRef.current = b.seq;
      }
      // Drain any buffered out-of-order live balls that are now contiguous
      while (gapBufferRef.current.has(lastSeqRef.current + 1)) {
        const nextBall = gapBufferRef.current.get(lastSeqRef.current + 1);
        gapBufferRef.current.delete(nextBall.seq);
        applyContiguousBall(nextBall);
        lastSeqRef.current = nextBall.seq;
      }
    } catch {
      // Will retry on next reconnect or ball
    } finally {
      gapHealingRef.current = false;
    }
  }, [applyContiguousBall]);

  // WebSocket subscription with gap-free `since=<lastSeq>` replay & contiguous check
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
          if (event.scorecard && event.timestamp) {
            const deltaMs = Date.now() - new Date(event.timestamp).getTime();
            if (Number.isFinite(deltaMs) && deltaMs >= 0 && deltaMs < 15000) {
              setLiveLatencyMs(deltaMs);
            }
          }
          if (event.seq <= lastSeqRef.current) return;

          if (lastSeqRef.current > 0 && event.seq > lastSeqRef.current + 1) {
            // Sequence gap detected: buffer future delivery and recover missing seqs first
            gapBufferRef.current.set(event.seq, event);
            void healSequenceGap();
            return;
          }

          lastSeqRef.current = event.seq;
          applyContiguousBall(event);

          while (gapBufferRef.current.has(lastSeqRef.current + 1)) {
            const nextBall = gapBufferRef.current.get(lastSeqRef.current + 1);
            gapBufferRef.current.delete(nextBall.seq);
            lastSeqRef.current = nextBall.seq;
            applyContiguousBall(nextBall);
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
        } else if (event.type === 'chat_delete') {
          setChatMessages((prev) => prev.filter((m) => m.id !== event.messageId));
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
          gapBufferRef.current.clear();
          if (event.scorecard) setScorecard(event.scorecard);
        }
      },
    });

    return () => socket.close();
  }, [loading, applyContiguousBall, healSequenceGap]);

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
    if (data?.user?.role === 'admin') {
      navigate('admin');
    }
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
    <div>
      <Navbar
        route={route}
        onNavigate={navigate}
        wsStatus={wsStatus}
        liveLatencyMs={liveLatencyMs}
        theme={theme}
        onToggleTheme={toggleTheme}
        isOffline={isOffline}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={handleToggleNotifications}
        user={auth?.user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        scorecard={scorecard}
      />

      <main className="app-container">
        {isOffline && (
          <div className="banner offline" role="status">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <WifiOff size={16} aria-hidden="true" />
              Offline mode — showing cached scorecard. Live updates will replay automatically when online.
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

        {route === 'home' && (
          <HomePage
            match={match}
            scorecard={scorecard}
            inningsSummaries={inningsSummaries}
            upcomingFixtures={upcomingFixtures}
            leaderboard={leaderboard}
            onNavigate={navigate}
          />
        )}

        {route === 'live' && (
          <div>
            <Scoreboard
              match={match}
              scorecard={scorecard}
              inningsSummaries={inningsSummaries}
            />

            {auth?.user?.role === 'admin' && (
              <div style={{ marginBottom: 16 }}>
                <AdminControls onSimulate={handleSimulate} isOffline={isOffline} />
              </div>
            )}

            {/* 65% / 35% Desktop Live Match Dashboard */}
            <div className="dashboard-top-grid">
              <div className="col-stack">
                <MomentumMeter momentum={scorecard?.momentum} />
                <BallFeed balls={balls} loading={loading} />
              </div>

              <div className="col-stack">
                <AskMatchPanel onAsk={handleAsk} isOffline={isOffline} />
                <PredictionsPanel
                  scorecard={scorecard}
                  user={auth?.user}
                  myPredictions={myPredictions}
                  onPredict={handlePredict}
                  onOpenAuth={() => setAuthOpen(true)}
                  isOffline={isOffline}
                />
              </div>
            </div>

            {/* Below main section: Fan Arena & Leaderboard */}
            <div className="dashboard-bottom-grid">
              <ChatPanel
                messages={chatMessages}
                user={auth?.user}
                onSendChat={handleSendChat}
                onOpenAuth={() => setAuthOpen(true)}
                isOffline={isOffline}
              />
              <LeaderboardPanel
                leaderboard={leaderboard}
                currentUserId={auth?.user?.id}
              />
            </div>
          </div>
        )}

        {route === 'predict' && (
          <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
            <PredictionsPanel
              scorecard={scorecard}
              user={auth?.user}
              myPredictions={myPredictions}
              onPredict={handlePredict}
              onOpenAuth={() => setAuthOpen(true)}
              isOffline={isOffline}
            />
            <LeaderboardPanel
              leaderboard={leaderboard}
              currentUserId={auth?.user?.id}
            />
          </div>
        )}

        {route === 'chat' && (
          <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
            <ChatPanel
              messages={chatMessages}
              user={auth?.user}
              onSendChat={handleSendChat}
              onOpenAuth={() => setAuthOpen(true)}
              isOffline={isOffline}
            />
            <BallFeed balls={balls} loading={loading} />
          </div>
        )}

        {route === 'ai' && (
          <div className="dashboard-bottom-grid" style={{ marginTop: 0 }}>
            <AskMatchPanel onAsk={handleAsk} isOffline={isOffline} />
            <MomentumMeter momentum={scorecard?.momentum} />
          </div>
        )}

        {route === 'leaderboard' && (
          <LeaderboardPanel
            leaderboard={leaderboard}
            currentUserId={auth?.user?.id}
          />
        )}

        {route === 'profile' && (
          <ProfilePage
            user={auth?.user}
            myPredictions={myPredictions}
            leaderboard={leaderboard}
            onOpenAuth={() => setAuthOpen(true)}
            onLogout={handleLogout}
            onSimulate={handleSimulate}
            isOffline={isOffline}
          />
        )}

        {route === 'admin' && (
          <AdminDashboard
            user={auth?.user}
            token={auth?.token}
            onSimulate={handleSimulate}
            isOffline={isOffline}
            liveLatencyMs={liveLatencyMs}
          />
        )}

        <footer className="site-footer">
          <span>
            <strong>Krikbuzz Live — The Green Pavilion</strong> · Every ball. Every fan. Every moment.
          </span>
          <span>React · Node.js &amp; Express · MongoDB · WebSockets · AI Grounding</span>
        </footer>
      </main>

      {/* Mobile Bottom Navigation: Home, Live, Predict, Chat, Profile */}
      <nav className="mobile-tabs" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-tab-btn ${route === 'home' ? 'active' : ''}`}
          onClick={() => navigate('home')}
        >
          <Home size={18} aria-hidden="true" />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${route === 'live' ? 'active' : ''}`}
          onClick={() => navigate('live')}
        >
          <Activity size={18} aria-hidden="true" />
          <span>Live</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${route === 'predict' ? 'active' : ''}`}
          onClick={() => navigate('predict')}
        >
          <Target size={18} aria-hidden="true" />
          <span>Predict</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${route === 'chat' ? 'active' : ''}`}
          onClick={() => navigate('chat')}
        >
          <MessageSquare size={18} aria-hidden="true" />
          <span>Chat</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${route === 'profile' ? 'active' : ''}`}
          onClick={() => navigate('profile')}
        >
          <User size={18} aria-hidden="true" />
          <span>Profile</span>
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
