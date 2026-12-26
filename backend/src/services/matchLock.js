/**
 * Per-match concurrency lock.
 * Serializes operations within the current Node process and optionally acquires
 * a short-lived Redis mutex when Redis is configured across multiple instances.
 */
const localQueues = new Map();
let distributedLockProvider = null;

export function setDistributedLockProvider(provider) {
  distributedLockProvider = provider;
}

export async function withMatchLock(matchId, fn) {
  const prev = localQueues.get(matchId) || Promise.resolve();

  const run = prev.then(async () => {
    if (!distributedLockProvider) {
      return fn();
    }
    const lockKey = `match-lock:${matchId}`;
    const owner = `${process.pid}-${Date.now()}-${Math.random()}`;
    const acquired = await distributedLockProvider.acquireLock(lockKey, owner, 5000, 3000);
    if (!acquired) {
      throw new Error(`Could not acquire distributed lock for match "${matchId}"`);
    }
    try {
      return await fn();
    } finally {
      await distributedLockProvider.releaseLock(lockKey, owner).catch(() => {});
    }
  });

  localQueues.set(matchId, run.catch(() => {}));
  return run;
}
