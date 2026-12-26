import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';

const MAX_PENDING_QUEUE = 500;
const MAX_REPLAY_BATCH = 500;
const MAX_WS_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure limit

/**
 * WebSocket Hub mounted at /ws?matchId=<id>&since=<seq>
 *
 * Replay-before-live concurrency guarantee:
 * 1. Validates `since` strictly (rejects negative/non-integer values with 1008).
 * 2. New clients with `since` start with `ready = false`.
 * 3. Live events arriving while MongoDB replay runs are buffered in a bounded
 *    `client.pendingQueue` (disconnecting slow consumers past MAX_PENDING_QUEUE).
 * 4. Missed balls (`seq > since`, sorted ascending) are streamed in bounded batches.
 * 5. Buffered live events are flushed (deduplicating `seq <= lastSentSeq`).
 * 6. `client.ready = true`; broadcasts serialize once per match event and drop
 *    slow sockets exceeding MAX_WS_BUFFERED_BYTES.
 */
export function createWsHub({ server, pubsub }) {
  const wss = new WebSocketServer({ noServer: true });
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

  function sendJson(ws, payloadStr, onBackpressure) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
      onBackpressure?.();
      return;
    }
    ws.send(payloadStr);
  }

  function disconnectSlowClient(client) {
    removeClientFromRoom(client.matchId, client);
    try {
      client.ws.close(1008, 'Slow consumer disconnected');
    } catch {
      client.ws.terminate();
    }
  }

  function broadcastToLocalRoom(matchId, event) {
    const room = rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payloadStr = JSON.stringify(event);
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (!client.ready) {
        if (client.pendingQueue.length >= MAX_PENDING_QUEUE) {
          disconnectSlowClient(client);
          continue;
        }
        client.pendingQueue.push({ event, payloadStr });
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }
      sendJson(client.ws, payloadStr, () => disconnectSlowClient(client));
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

    let sinceSeq = null;
    if (hasSince) {
      if (!/^\d+$/.test(sinceParam)) {
        sendJson(ws, JSON.stringify({ type: 'error', error: 'Invalid since sequence number' }));
        ws.close(1008, 'Invalid since sequence number');
        return;
      }
      const parsed = Number(sinceParam);
      if (!Number.isSafeInteger(parsed) || parsed < 0) {
        sendJson(ws, JSON.stringify({ type: 'error', error: 'Invalid since sequence number' }));
        ws.close(1008, 'Invalid since sequence number');
        return;
      }
      sinceSeq = parsed;
    }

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
        let cursorSeq = sinceSeq;
        let lastBatch = [];

        // Paginated replay loop so large reconnect gaps never overload memory
        while (true) {
          const batch = await Ball.find({
            matchId,
            seq: { $gt: cursorSeq },
          })
            .sort({ seq: 1 })
            .limit(MAX_REPLAY_BATCH)
            .lean();

          if (ws.readyState !== WebSocket.OPEN) {
            removeClientFromRoom(matchId, client);
            return;
          }

          if (batch.length === 0) break;
          lastBatch = batch;

          for (let i = 0; i < batch.length; i++) {
            const ball = batch[i];
            const isPotentiallyFinal = batch.length < MAX_REPLAY_BATCH && i === batch.length - 1;
            const msg = formatBallMessage(
              ball,
              isPotentiallyFinal ? matchDoc.scorecard : null
            );
            sendJson(ws, JSON.stringify(msg), () => disconnectSlowClient(client));
            if (ball.seq > client.lastSentSeq) {
              client.lastSentSeq = ball.seq;
            }
            cursorSeq = ball.seq;
          }

          if (batch.length < MAX_REPLAY_BATCH) break;
        }

        // Flush live messages buffered while paginated replay was running
        for (const queued of client.pendingQueue) {
          if (queued.event.type === 'ball') {
            if (queued.event.seq <= client.lastSentSeq) continue;
            client.lastSentSeq = queued.event.seq;
          }
          sendJson(ws, queued.payloadStr, () => disconnectSlowClient(client));
        }
        client.pendingQueue = [];
        client.ready = true;
        void lastBatch;
      } catch (err) {
        console.error('[wsHub] Replay failed:', err);
        client.pendingQueue = [];
        try {
          ws.close(1011, 'Replay failed');
        } catch {
          ws.terminate();
        }
        removeClientFromRoom(matchId, client);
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
