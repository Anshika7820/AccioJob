/**
 * Sliding-window in-memory rate limiter for fan chat:
 * max 5 messages per 10 seconds per user.
 */
const DEFAULT_WINDOW_MS = 10_000;
const DEFAULT_MAX_REQUESTS = 5;

const userTimestamps = new Map();

export function createChatRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
} = {}) {
  return function chatRateLimiter(req, res, next) {
    const key = req.user?.id || req.ip || 'anonymous';
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = userTimestamps.get(key) || [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(100, oldest + windowMs - now);
      res.setHeader('Retry-After', Math.ceil(retryAfterMs / 1000));
      return res.status(429).json({
        error: `Rate limit exceeded: maximum ${maxRequests} messages per ${windowMs / 1000} seconds.`,
        retryAfterMs,
      });
    }

    req.consumeChatRateLimit = () => {
      const hitNow = Date.now();
      const updated = (userTimestamps.get(key) || []).filter((ts) => ts > hitNow - windowMs);
      updated.push(hitNow);
      userTimestamps.set(key, updated);
    };
    return next();
  };
}

export function resetChatRateLimits() {
  userTimestamps.clear();
}
