import { Router } from 'express';
import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { createChatRateLimiter } from '../middleware/rateLimit.js';
import { moderateChatText } from '../services/ai.js';

export function createChatRouter({ pubsub }) {
  const router = Router({ mergeParams: true });
  const chatRateLimiter = createChatRateLimiter({ pubsub });

  router.get('/:id/chat', async (req, res, next) => {
    try {
      const match = await Match.findOne({ matchId: req.params.id }).lean();
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const messages = await ChatMessage.find({ matchId: req.params.id })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      return res.json({ messages: messages.reverse() });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/chat', requireAuth, chatRateLimiter, async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const match = await Match.findOne({ matchId }).lean();
      if (!match) {
        req.releaseChatRateLimit?.();
        return res.status(404).json({ error: 'Match not found' });
      }

      const rawText = req.body?.text;
      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        req.releaseChatRateLimit?.();
        return res.status(400).json({ error: 'Chat message text is required' });
      }

      const cleanText = rawText.trim().slice(0, 500);
      const modResult = await moderateChatText(cleanText);
      if (!modResult.allowed) {
        req.releaseChatRateLimit?.();
        return res.status(422).json({
          error: modResult.reason || 'Message blocked by AI moderation',
        });
      }

      const doc = await ChatMessage.create({
        matchId,
        userId: req.user.id,
        userName: req.user.name,
        userRole: req.user.role,
        text: cleanText,
      });

      const message = {
        id: doc._id.toString(),
        matchId: doc.matchId,
        userId: doc.userId.toString(),
        userName: doc.userName,
        userRole: doc.userRole,
        text: doc.text,
        createdAt: doc.createdAt,
      };

      await pubsub.publish(matchId, {
        type: 'chat',
        matchId,
        message,
      });

      return res.status(201).json({ message });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
