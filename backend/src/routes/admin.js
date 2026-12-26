import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { User } from '../models/User.js';
import { Prediction } from '../models/Prediction.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth, requireAdmin, requireFullAdmin } from '../middleware/auth.js';
import { getMatchLeaderboard } from '../services/prediction.js';
import { getAiServiceStatus } from '../services/ai.js';

export function createAdminRouter({ simulator, wsHub, pubsub }) {
  const router = Router();

  router.use(requireAuth, requireAdmin);

  router.get('/overview', async (req, res, next) => {
    try {
      const matchId = req.query.matchId || 'demo';
      const [
        match,
        users,
        recentBalls,
        predictions,
        recentChat,
        leaderboard,
        counts,
      ] = await Promise.all([
        Match.findOne({ matchId }).lean(),
        User.find()
          .select('email name role isDemoAccount createdAt')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        Ball.find({ matchId }).sort({ seq: -1 }).limit(25).lean(),
        Prediction.find({ matchId }).sort({ createdAt: -1 }).limit(30).lean(),
        ChatMessage.find({ matchId }).sort({ createdAt: -1 }).limit(30).lean(),
        getMatchLeaderboard(matchId),
        Promise.all([
          User.countDocuments(),
          Ball.countDocuments({ matchId }),
          Prediction.countDocuments({ matchId }),
          ChatMessage.countDocuments({ matchId }),
        ]),
      ]);

      return res.json({
        isDemoAdmin: Boolean(req.user.isDemoAccount),
        match: match
          ? {
              matchId: match.matchId,
              title: match.title,
              status: match.status,
              currentInnings: match.currentInnings,
              oversLimit: match.oversLimit,
              lastSeq: match.lastSeq,
              cycle: match.cycle,
              scorecard: match.scorecard,
            }
          : null,
        simulator: {
          running: simulator ? simulator.isRunning() : false,
          instanceId: simulator?.getInstanceId?.() || 'local',
          pubsubMode: pubsub?.getMode?.() || 'memory',
          connectedWsClients: wsHub?.getConnectedCount?.() || 0,
        },
        counts: {
          users: counts[0],
          balls: counts[1],
          predictions: counts[2],
          chatMessages: counts[3],
        },
        users: users.map((u) => ({
          id: u._id.toString(),
          name: u.name,
          email: u.email,
          role: u.role,
          isDemoAccount: Boolean(u.isDemoAccount),
          createdAt: u.createdAt,
        })),
        recentBalls,
        predictions,
        leaderboard,
        recentChat: recentChat.map((m) => ({
          id: m._id.toString(),
          userName: m.userName,
          userRole: m.userRole,
          text: m.text,
          createdAt: m.createdAt,
        })),
        activityFeed: [
          ...recentBalls.slice(0, 8).map((b) => ({
            id: `ball-${b.seq}`,
            kind: 'ball',
            timestamp: b.timestamp,
            summary: `Seq #${b.seq} (${b.displayOver}): ${b.bowler} to ${b.batsman} — ${
              b.isWicket ? `WICKET (${b.wicketType})` : `${b.totalRuns} run(s)`
            }`,
          })),
          ...predictions.slice(0, 6).map((p) => ({
            id: `pred-${p._id}`,
            kind: 'prediction',
            timestamp: p.createdAt,
            summary: `${p.userName} predicted ${p.bucket} for Inn ${p.innings}, Over ${p.over}${
              p.status === 'scored' ? ` (+${p.pointsAwarded} pts)` : ''
            }`,
          })),
          ...recentChat.slice(0, 6).map((c) => ({
            id: `chat-${c._id}`,
            kind: 'chat',
            timestamp: c.createdAt,
            summary: `${c.userName}: "${c.text.slice(0, 80)}"`,
          })),
        ]
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
          .slice(0, 15),
        aiStatus: getAiServiceStatus(),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/chat/:messageId', async (req, res, next) => {
    try {
      const deleted = await ChatMessage.findByIdAndDelete(req.params.messageId);
      if (!deleted) {
        return res.status(404).json({ error: 'Chat message not found' });
      }
      if (pubsub) {
        await pubsub.publish(deleted.matchId, {
          type: 'chat_delete',
          matchId: deleted.matchId,
          messageId: req.params.messageId,
        });
      }
      return res.json({ status: 'deleted', messageId: req.params.messageId });
    } catch (err) {
      return next(err);
    }
  });

  // Destructive/permanent role mutations blocked for Recruiter Demo Admin
  router.patch('/users/:userId/role', requireFullAdmin, async (req, res, next) => {
    try {
      const { role } = req.body || {};
      if (!['fan', 'admin'].includes(role)) {
        return res.status(400).json({ error: 'Role must be fan or admin' });
      }
      const user = await User.findByIdAndUpdate(
        req.params.userId,
        { $set: { role } },
        { new: true }
      ).select('email name role isDemoAccount');
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.json({ user: user.toSafeJSON() });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/users/:userId', requireFullAdmin, async (req, res, next) => {
    try {
      const deleted = await User.findByIdAndDelete(req.params.userId);
      if (!deleted) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.json({ status: 'deleted', userId: req.params.userId });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
