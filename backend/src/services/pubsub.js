import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { env } from '../config/env.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const CHANNEL_PATTERN = `${CHANNEL_PREFIX}*`;

const RENEW_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
else
  return 0
end
`;

const RELEASE_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

/**
 * Pub/Sub + Distributed Lock abstraction.
 * Uses Redis when REDIS_URL is configured (scaling WS hubs, rate limits, and
 * simulator leader election across multiple backend instances) and falls back
 * cleanly to in-process primitives for single-node / test runs.
 */
export function createPubSub({ redisUrl = env.redisUrl, emitter = null } = {}) {
  const localEmitter = emitter || new EventEmitter();
  localEmitter.setMaxListeners(100);

  // In-memory lock map used when Redis is not configured
  const localLocks = new Map();

  let pubClient = null;
  let subClient = null;
  let mode = 'memory';
  const handlers = new Set();

  const dispatch = (matchId, event) => {
    for (const handler of handlers) {
      try {
        handler(matchId, event);
      } catch (err) {
        console.error('[pubsub] handler error:', err);
      }
    }
  };

  const localListener = ({ matchId, event }) => {
    dispatch(matchId, event);
  };

  async function init() {
    if (redisUrl) {
      pubClient = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });
      subClient = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });

      pubClient.on('error', (err) => console.error('[redis-pub]', err.message));
      subClient.on('error', (err) => console.error('[redis-sub]', err.message));

      await Promise.all([pubClient.connect(), subClient.connect()]);
      await subClient.psubscribe(CHANNEL_PATTERN);

      subClient.on('pmessage', (_pattern, channel, message) => {
        try {
          const matchId = channel.slice(CHANNEL_PREFIX.length);
          const event = JSON.parse(message);
          dispatch(matchId, event);
        } catch (err) {
          console.error('[pubsub] parse error:', err.message);
        }
      });

      mode = 'redis';
      console.log('[pubsub] Connected to Redis Pub/Sub');
    } else {
      localEmitter.on('match:event', localListener);
      mode = 'memory';
    }
    return mode;
  }

  async function publish(matchId, event) {
    if (mode === 'redis' && pubClient) {
      const channel = `${CHANNEL_PREFIX}${matchId}`;
      await pubClient.publish(channel, JSON.stringify(event));
      return;
    }
    localEmitter.emit('match:event', { matchId, event });
  }

  function subscribe(handler) {
    handlers.add(handler);
    return () => handlers.delete(handler);
  }

  async function tryAcquireOnce(key, owner, ttlMs) {
    if (mode === 'redis' && pubClient) {
      const res = await pubClient.set(key, owner, 'PX', ttlMs, 'NX');
      return res === 'OK';
    }
    const now = Date.now();
    const current = localLocks.get(key);
    if (!current || current.expiresAt <= now || current.owner === owner) {
      localLocks.set(key, { owner, expiresAt: now + ttlMs });
      return true;
    }
    return false;
  }

  async function acquireLock(key, owner, ttlMs = 5000, waitTimeoutMs = 0) {
    const deadline = Date.now() + waitTimeoutMs;
    while (true) {
      const ok = await tryAcquireOnce(key, owner, ttlMs);
      if (ok) return true;
      if (Date.now() >= deadline) return false;
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  async function renewLock(key, owner, ttlMs = 6000) {
    if (mode === 'redis' && pubClient) {
      const res = await pubClient.eval(RENEW_LUA, 1, key, owner, ttlMs);
      return res === 1;
    }
    const now = Date.now();
    const current = localLocks.get(key);
    if (current && current.owner === owner && current.expiresAt > now) {
      current.expiresAt = now + ttlMs;
      return true;
    }
    return false;
  }

  async function releaseLock(key, owner) {
    if (mode === 'redis' && pubClient) {
      await pubClient.eval(RELEASE_LUA, 1, key, owner);
      return;
    }
    const current = localLocks.get(key);
    if (current && current.owner === owner) {
      localLocks.delete(key);
    }
  }

  async function close() {
    handlers.clear();
    localLocks.clear();
    localEmitter.off('match:event', localListener);
    if (subClient) {
      await subClient.quit().catch(() => {});
      subClient = null;
    }
    if (pubClient) {
      await pubClient.quit().catch(() => {});
      pubClient = null;
    }
  }

  return {
    init,
    publish,
    subscribe,
    acquireLock,
    renewLock,
    releaseLock,
    close,
    getMode: () => mode,
    getRedisClient: () => (mode === 'redis' ? pubClient : null),
  };
}
