import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { env } from '../config/env.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const CHANNEL_PATTERN = `${CHANNEL_PREFIX}*`;

/**
 * Pub/Sub abstraction supporting Redis Pub/Sub across multiple server instances (G1),
 * with automatic fallback to an in-process EventEmitter when REDIS_URL is not set.
 */
export function createPubSub({ redisUrl = env.redisUrl, emitter = null } = {}) {
  const localEmitter = emitter || new EventEmitter();
  localEmitter.setMaxListeners(100);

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

  async function close() {
    handlers.clear();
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
    close,
    getMode: () => mode,
  };
}
