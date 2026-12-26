import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Match } from '../models/Match.js';

const lockSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  owner: { type: String, required: true },
  expiresAt: { type: Date, required: true },
});

const DistributedLock =
  mongoose.models.DistributedLock || mongoose.model('DistributedLock', lockSchema);

/**
 * Acquires or renews a distributed leader lease using Redis (when configured)
 * or MongoDB atomic findOneAndUpdate fallback so only one backend instance
 * drives the 'demo' simulator at a time.
 */
async function tryClaimLeaderLease({ pubsub, key, owner, ttlMs }) {
  if (pubsub && pubsub.getMode() === 'redis') {
    const renewed = await pubsub.renewLock(key, owner, ttlMs);
    if (renewed) return true;
    return pubsub.acquireLock(key, owner, ttlMs, 0);
  }

  const now = new Date();
  const nextExpiry = new Date(now.getTime() + ttlMs);
  try {
    const doc = await DistributedLock.findOneAndUpdate(
      {
        _id: key,
        $or: [{ owner }, { expiresAt: { $lte: now } }],
      },
      { $set: { owner, expiresAt: nextExpiry } },
      { upsert: true, new: true }
    );
    return doc?.owner === owner;
  } catch (err) {
    if (err.code === 11000) return false;
    return false;
  }
}

async function releaseLeaderLease({ pubsub, key, owner }) {
  if (pubsub && pubsub.getMode() === 'redis') {
    await pubsub.releaseLock(key, owner).catch(() => {});
    return;
  }
  await DistributedLock.deleteOne({ _id: key, owner }).catch(() => {});
}

export function createDemoSimulator(matchEngine, { pubsub = null } = {}) {
  let timer = null;
  let running = false;
  let postMatchTicks = 0;
  const instanceId = crypto.randomUUID();
  const LEADER_KEY = 'simulator:leader:demo';

  async function tick() {
    if (!running) return;
    try {
      const leaseTtlMs = Math.max(6000, env.simulatorIntervalMs * 3);
      const isLeader = await tryClaimLeaderLease({
        pubsub,
        key: LEADER_KEY,
        owner: instanceId,
        ttlMs: leaseTtlMs,
      });
      if (!isLeader) return;

      const demo = await Match.findOne({ matchId: 'demo' }).select('status');
      if (!demo) return;

      if (demo.status === 'completed') {
        postMatchTicks += 1;
        if (postMatchTicks >= 2) {
          postMatchTicks = 0;
          await matchEngine.resetMatchCycle('demo');
        }
        return;
      }

      postMatchTicks = 0;
      await matchEngine.recordBall('demo');
    } catch (err) {
      console.error('[simulator] tick error:', err.message);
    }
  }

  function start(intervalMs = env.simulatorIntervalMs) {
    if (running) return false;
    running = true;
    const safeInterval = Math.min(Math.max(500, intervalMs), 2900);
    timer = setInterval(tick, safeInterval);
    timer.unref();
    console.log(
      `[simulator] Demo simulator started (${safeInterval}ms/ball, leader-elected instance ${instanceId.slice(0, 8)})`
    );
    return true;
  }

  function stop() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    void releaseLeaderLease({ pubsub, key: LEADER_KEY, owner: instanceId });
    return true;
  }

  function isRunning() {
    return running;
  }

  return {
    start,
    stop,
    tick,
    isRunning,
    getInstanceId: () => instanceId,
  };
}
