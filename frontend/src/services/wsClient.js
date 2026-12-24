/**
 * Auto-reconnecting WebSocket client that tracks `lastSeq` and replays
 * missed balls cleanly on reconnect via /ws?matchId=<id>&since=<seq>.
 */
export function createMatchSocket({
  matchId,
  getLastSeq,
  onEvent,
  onStatusChange,
}) {
  let ws = null;
  let closedByUser = false;
  let reconnectTimer = null;
  let attempt = 0;

  function getWsBaseUrl() {
    const explicitWs = (import.meta.env.VITE_WS_URL || '').replace(/\/+$/, '');
    if (explicitWs) return explicitWs;

    const apiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
    if (apiUrl) {
      return apiUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }

  function buildUrl() {
    const since = getLastSeq();
    const params = new URLSearchParams({ matchId });
    if (typeof since === 'number' && since >= 0) {
      params.set('since', String(since));
    }
    return `${getWsBaseUrl()}/ws?${params.toString()}`;
  }

  function connect() {
    if (closedByUser) return;
    if (!navigator.onLine) {
      onStatusChange?.('offline');
      return;
    }

    onStatusChange?.(attempt === 0 ? 'connecting' : 'reconnecting');
    ws = new WebSocket(buildUrl());

    ws.onopen = () => {
      attempt = 0;
      onStatusChange?.('live');
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        onEvent?.(msg);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      if (closedByUser) return;
      if (!navigator.onLine) {
        onStatusChange?.('offline');
        return;
      }
      onStatusChange?.('reconnecting');
      const delay = Math.min(8000, 800 * Math.pow(1.6, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  function handleOnline() {
    if (!closedByUser && (!ws || ws.readyState === WebSocket.CLOSED)) {
      attempt = 0;
      connect();
    }
  }

  function handleOffline() {
    onStatusChange?.('offline');
  }

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  connect();

  return {
    reconnectNow() {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      } else {
        connect();
      }
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (ws) ws.close();
    },
  };
}
