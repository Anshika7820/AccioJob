import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import {
  placePrediction,
  getMatchLeaderboard,
  PredictionError,
} from '../services/prediction.js';

export function createPredictionsRouter() {
  const router = Router({ mergeParams: true });

  router.post('/:id/predictions', requireAuth, async (req, res, next) => {
    try {
      const { innings, over, bucket } = req.body || {};
      const prediction = await placePrediction({
        matchId: req.params.id,
        user: req.user,
        innings,
        over,
        bucket,
      });
      return res.status(201).json({ prediction });
    } catch (err) {
      if (err instanceof PredictionError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.get('/:id/predictions/me', requireAuth, async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const predictions = await Prediction.find({
        matchId: req.params.id,
        cycle: match.cycle || 1,
        userId: req.user.id,
      })
        .sort({ innings: 1, over: 1 })
        .lean();
      return res.json({ predictions });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id/leaderboard', async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const leaderboard = await getMatchLeaderboard(req.params.id);
      return res.json({ leaderboard });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
