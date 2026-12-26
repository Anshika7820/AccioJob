import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { computeScorecard } from '../services/scorecard.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

export function createMatchesRouter({ matchEngine, simulator }) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const matches = await Match.find().sort({ createdAt: 1 }).lean();
      const enriched = await Promise.all(
        matches.map(async (m) => {
          // Use persisted scorecard snapshot on Match to avoid fetching all balls on listing
          let scorecard = m.scorecard && m.scorecard.matchId ? m.scorecard : null;
          if (!scorecard && !m.isDemoFixture) {
            const cycleBalls = await Ball.find({
              matchId: m.matchId,
              cycle: m.cycle || 1,
            })
              .sort({ seq: 1 })
              .lean();
            scorecard = computeScorecard(m, cycleBalls);
          }
          return {
            matchId: m.matchId,
            id: m.matchId,
            title: m.title,
            venue: m.venue,
            format: m.format,
            oversLimit: m.oversLimit,
            teams: m.teams,
            status: m.status,
            isDemoFixture: Boolean(m.isDemoFixture),
            scheduledTime: m.scheduledTime || '',
            currentInnings: m.currentInnings,
            lastSeq: m.lastSeq,
            cycle: m.cycle,
            inningsSummaries: (m.inningsSummaries || []).filter(
              (s) => s.cycle === (m.cycle || 1)
            ),
            scorecard: scorecard || {},
          };
        })
      );
      return res.json({ matches: enriched });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const cycleBalls = await Ball.find({
        matchId: match.matchId,
        cycle: match.cycle || 1,
      })
        .sort({ seq: 1 })
        .lean();
      const scorecard = computeScorecard(match, cycleBalls);
      return res.json({
        match: {
          matchId: match.matchId,
          id: match.matchId,
          title: match.title,
          venue: match.venue,
          format: match.format,
          oversLimit: match.oversLimit,
          teams: match.teams,
          status: match.status,
          currentInnings: match.currentInnings,
          lastSeq: match.lastSeq,
          cycle: match.cycle,
          simulatorRunning: simulator ? simulator.isRunning() : false,
        },
        scorecard,
        balls: cycleBalls,
        inningsSummaries: (match.inningsSummaries || []).filter(
          (s) => s.cycle === (match.cycle || 1)
        ),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id/balls', async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const sinceRaw = req.query.since;
      const since =
        sinceRaw !== undefined && sinceRaw !== '' && Number.isFinite(Number(sinceRaw))
          ? Math.floor(Number(sinceRaw))
          : 0;

      const balls = await Ball.find({
        matchId: req.params.id,
        seq: { $gt: since },
      })
        .sort({ seq: 1 })
        .lean();

      return res.json({ balls });
    } catch (err) {
      return next(err);
    }
  });

  // Admin-only simulation endpoint
  router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const match = await Match.findOne({ matchId });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const { action = 'step', count = 1, ...overrides } = req.body || {};

      if (action === 'start') {
        if (simulator) simulator.start();
        return res.json({ status: 'started', running: true });
      }
      if (action === 'stop') {
        if (simulator) simulator.stop();
        return res.json({ status: 'stopped', running: false });
      }
      if (action === 'reset') {
        const result = await matchEngine.resetMatchCycle(matchId);
        return res.json({ status: 'reset', ...result });
      }

      const steps = Math.min(Math.max(1, Number(count) || 1), 60);
      let lastResult = null;
      const balls = [];
      for (let i = 0; i < steps; i++) {
        lastResult = await matchEngine.recordBall(matchId, overrides);
        if (lastResult.ball) {
          balls.push(lastResult.ball);
        }
        if (lastResult.completed) break;
      }

      return res.json({
        status: 'simulated',
        ball: lastResult?.ball || null,
        balls,
        scorecard: lastResult?.scorecard || match.scorecard,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
