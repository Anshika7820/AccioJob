import crypto from 'crypto';

/**
 * Concurrency-safe sliding-window rate limiter for fan chat:
 * max 5 messages per 10 seconds per user.
 *
 * Atomically reserves a capacity slot BEFORE async AI moderation runs so
 * parallel requests cannot bypass the 5-message cap together. Uses Redis
 * sorted sets across instances when Redis is configured, or an atomic
 * in-memory Map fallback for single-node setups.
 */
const DEFAULT_WINDOW_MS = 10_000;
const DEFAULT_MAX_REQUESTS = 5;

const userSlots = new Map();

const REDIS_RESERVE_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local maxReqs = tonumber(ARGV[3])
local member = ARGV[4]

redis.call("zremrangebyscore", key, 0, now - window)
local count = redis.call("zcard", key)
if count >= maxReqs then
  local oldest = redis.call("zrange", key, 0, 0, "WITHSCORES")
  return {0, oldest[2] or now}
end
redis.call("zadd", key, now, member)
redis.call("pexpire", key, window)
return {1, now}
`;

export function createChatRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
  pubsub = null,
} = {}) {
  return async function chatRateLimiter(req, res, next) {
    const key = req.user?.id || req.ip || 'anonymous';
    const memberId = `${Date.now()}-${crypto.randomUUID()}`;
    const redis = pubsub?.getRedisClient?.() || null;

    if (redis) {
      try {
        const redisKey = `ratelimit:chat:${key}`;
        const now = Date.now();
        const [allowed, refTs] = await redis.eval(
          REDIS_RESERVE_LUA,
          1,
          redisKey,
          now,
          windowMs,
          maxRequests,
          memberId
        );

        if (allowed === 0) {
          const retryAfterMs = Math.max(100, Number(refTs) + windowMs - now);
          res.setHeader('Retry-After', Math.ceil(retryAfterMs / 1000));
          return res.status(429).json({
            error: `Rate limit exceeded: maximum ${maxRequests} messages per ${windowMs / 1000} seconds.`,
            retryAfterMs,
          });
        }

        req.releaseChatRateLimit = () => {
          void redis.zrem(redisKey, memberId).catch(() => {});
        };
        return next();
      } catch {
        // Fall through to in-memory limiter if Redis errors transiently
      }
    }

    const now = Date.now();
    const cutoff = now - windowMs;
    const existing = (userSlots.get(key) || []).filter((entry) => entry.ts > cutoff);

    if (existing.length >= maxRequests) {
      const oldest = existing[0].ts;
      const retryAfterMs = Math.max(100, oldest + windowMs - now);
      res.setHeader('Retry-After', Math.ceil(retryAfterMs / 1000));
      return res.status(429).json({
        error: `Rate limit exceeded: maximum ${maxRequests} messages per ${windowMs / 1000} seconds.`,
        retryAfterMs,
      });
    }

    // Reserve atomically BEFORE async moderation awaits
    existing.push({ id: memberId, ts: now });
    userSlots.set(key, existing);

    req.releaseChatRateLimit = () => {
      const current = userSlots.get(key);
      if (!current) return;
      const filtered = current.filter((entry) => entry.id !== memberId);
      if (filtered.length === 0) userSlots.delete(key);
      else userSlots.set(key, filtered);
    };

    return next();
  };
}

export function resetChatRateLimits() {
  userSlots.clear();
}
