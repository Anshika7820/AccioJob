import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';

/**
 * WebSocket Hub mounted at /ws?matchId=<id>&since=<seq>
 *
 * Replay-before-live concurrency guarantee:
 * 1. New clients with `since` start with `ready = false`.
 * 2. Live events arriving while the MongoDB replay query is in-flight are buffered
 *    in `client.pendingQueue`.
 * 3. Missed balls (`seq > since`, sorted ascending) are sent first.
 * 4. Buffered live events are flushed (filtering out any ball with `seq <= lastSentSeq`).
 * 5. `client.ready = true`; subsequent broadcasts serialize once per match event and
 *    fan out directly to every open socket.
 */
export function createWsHub({ server, pubsub }) {
  const wss = new WebSocketServer({ noServer: true });
  // Map<matchId, Set<ClientState>>
  const rooms = new Map();

  function addClientToRoom(matchId, client) {
    if (!rooms.has(matchId)) {
      rooms.set(matchId, new Set());
    }
    rooms.get(matchId).add(client);
  }

  function removeClientFromRoom(matchId, client) {
    const room = rooms.get(matchId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) {
      rooms.delete(matchId);
    }
  }

  function sendJson(ws, payloadStr) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payloadStr);
    }
  }

  function broadcastToLocalRoom(matchId, event) {
    const room = rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payloadStr = JSON.stringify(event);
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (!client.ready) {
        client.pendingQueue.push({ event, payloadStr });
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }
      sendJson(client.ws, payloadStr);
    }
  }

  const unsubscribePubSub = pubsub.subscribe((matchId, event) => {
    broadcastToLocalRoom(matchId, event);
  });

  wss.on('connection', async (ws, request) => {
    const reqUrl = new URL(request.url, 'http://localhost');
    const matchId = reqUrl.searchParams.get('matchId') || 'demo';
    const sinceParam = reqUrl.searchParams.get('since');
    const hasSince = sinceParam !== null && sinceParam !== '';
    const parsedSince = hasSince ? Number(sinceParam) : null;
    const sinceSeq =
      hasSince && Number.isFinite(parsedSince) && parsedSince >= 0
        ? Math.floor(parsedSince)
        : null;

    const matchDoc = await Match.findOne({ matchId }).select('scorecard').lean();
    if (!matchDoc) {
      sendJson(ws, JSON.stringify({ type: 'error', error: `Match "${matchId}" not found` }));
      ws.close(4004, 'Match not found');
      return;
    }

    const client = {
      ws,
      matchId,
      ready: sinceSeq === null,
      pendingQueue: [],
      lastSentSeq: sinceSeq ?? 0,
      isAlive: true,
    };

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      removeClientFromRoom(matchId, client);
    });

    ws.on('error', () => {
      removeClientFromRoom(matchId, client);
    });

    addClientToRoom(matchId, client);

    if (sinceSeq !== null) {
      try {
        const missedBalls = await Ball.find({
          matchId,
          seq: { $gt: sinceSeq },
        })
          .sort({ seq: 1 })
          .lean();

        if (ws.readyState !== WebSocket.OPEN) {
          removeClientFromRoom(matchId, client);
          return;
        }

        for (let i = 0; i < missedBalls.length; i++) {
          const ball = missedBalls[i];
          const isLastReplayed = i === missedBalls.length - 1;
          const msg = formatBallMessage(
            ball,
            isLastReplayed ? matchDoc.scorecard : null
          );
          sendJson(ws, JSON.stringify(msg));
          if (ball.seq > client.lastSentSeq) {
            client.lastSentSeq = ball.seq;
          }
        }

        // Flush live messages buffered while replay was running
        for (const queued of client.pendingQueue) {
          if (queued.event.type === 'ball') {
            if (queued.event.seq <= client.lastSentSeq) continue;
            client.lastSentSeq = queued.event.seq;
          }
          sendJson(ws, queued.payloadStr);
        }
        client.pendingQueue = [];
        client.ready = true;
      } catch (err) {
        console.error('[wsHub] Replay failed:', err);
        client.pendingQueue = [];
        client.ready = true;
      }
    }
  });

  const handleUpgrade = (request, socket, head) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  };

  server.on('upgrade', handleUpgrade);

  const heartbeatInterval = setInterval(() => {
    for (const room of rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          removeClientFromRoom(client.matchId, client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, 25_000);
  heartbeatInterval.unref();

  function getConnectedCount(matchId) {
    if (matchId) return rooms.get(matchId)?.size || 0;
    let total = 0;
    for (const room of rooms.values()) total += room.size;
    return total;
  }

  async function close() {
    clearInterval(heartbeatInterval);
    unsubscribePubSub();
    server.off('upgrade', handleUpgrade);
    for (const ws of wss.clients) {
      ws.terminate();
    }
    await new Promise((resolve) => wss.close(() => resolve()));
    rooms.clear();
  }

  return {
    wss,
    getConnectedCount,
    close,
  };
}

export function formatBallMessage(ball, scorecard = null) {
  const payload = {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    displayOver: ball.displayOver,
    batsman: ball.batsman,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    runs: ball.runs,
    extras: ball.extras,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedPlayer: ball.dismissedPlayer,
    commentary: ball.commentary || '',
    timestamp: ball.timestamp,
  };
  if (scorecard) {
    payload.scorecard = scorecard;
  }
  return payload;
}
