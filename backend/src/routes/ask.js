import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { optionalAuth } from '../middleware/auth.js';
import { buildMatchFactSheet } from '../services/scorecard.js';
import { askMatch } from '../services/ai.js';

export function createAskRouter() {
  const router = Router({ mergeParams: true });

  router.post('/:id/ask', optionalAuth, async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const question = req.body?.question;
      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Question is required' });
      }

      const cycleBalls = await Ball.find({
        matchId: match.matchId,
        cycle: match.cycle || 1,
      })
        .sort({ seq: 1 })
        .lean();

      const factSheet = buildMatchFactSheet(match, cycleBalls);
      const result = await askMatch({ question: question.trim(), factSheet });

      return res.json({
        answer: result.answer,
        grounded: result.grounded,
        refused: Boolean(result.refused),
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
