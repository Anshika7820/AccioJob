import { env } from '../config/env.js';
import { Match } from '../models/Match.js';

export function createDemoSimulator(matchEngine) {
  let timer = null;
  let running = false;
  let postMatchTicks = 0;

  async function tick() {
    if (!running) return;
    try {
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
    console.log(`[simulator] Always-live demo simulator started (${safeInterval}ms/ball)`);
    return true;
  }

  function stop() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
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
  };
}
