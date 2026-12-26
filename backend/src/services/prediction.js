import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { Prediction, PREDICTION_BUCKETS } from '../models/Prediction.js';
import { withMatchLock } from './matchLock.js';

export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predictedBucket, actualBucket) {
  if (predictedBucket === actualBucket) return 10;
  const predIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predIdx !== -1 && actIdx !== -1 && Math.abs(predIdx - actIdx) === 1) {
    return 3;
  }
  return 0;
}

export class PredictionError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function placePrediction({ matchId, user, innings, over, bucket }) {
  if (!PREDICTION_BUCKETS.includes(bucket)) {
    throw new PredictionError(
      `Invalid bucket "${bucket}". Must be one of: ${PREDICTION_BUCKETS.join(', ')}`,
      400
    );
  }

  return withMatchLock(matchId, async () => {
    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new PredictionError(`Match "${matchId}" not found`, 404);
    }

    const innNum = innings === undefined || innings === null ? match.currentInnings : Number(innings);
    const overNum = Number(over);
    if (![1, 2].includes(innNum)) {
      throw new PredictionError('innings must be 1 or 2', 400);
    }

    if (!Number.isInteger(overNum) || overNum < 1 || overNum > match.oversLimit) {
      throw new PredictionError(
        `over must be an integer between 1 and ${match.oversLimit}`,
        400
      );
    }

    if (match.status === 'completed') {
      throw new PredictionError('Match is completed; predictions are locked', 409);
    }

    if (innNum < match.currentInnings) {
      throw new PredictionError(
        `Innings ${innNum} has already finished; predictions are locked`,
        409
      );
    }

    // Lock atomically inside match lock as soon as the first ball of that over has been bowled
    const overStarted = await Ball.exists({
      matchId,
      cycle: match.cycle,
      innings: innNum,
      over: overNum,
    });

    if (overStarted) {
      throw new PredictionError(
        `Over ${overNum} (innings ${innNum}) has already started; predictions are locked`,
        409
      );
    }

    try {
      const prediction = await Prediction.create({
        matchId,
        cycle: match.cycle,
        userId: user.id,
        userName: user.name,
        innings: innNum,
        over: overNum,
        bucket,
      });
      return prediction.toObject();
    } catch (err) {
      if (err.code === 11000) {
        throw new PredictionError(
          `You already placed a prediction for innings ${innNum}, over ${overNum}`,
          409
        );
      }
      throw err;
    }
  });
}

export async function scoreOverPredictions({ matchId, cycle, innings, over }) {
  const overBalls = await Ball.find({ matchId, cycle, innings, over }).lean();
  if (overBalls.length === 0) return [];

  const actualRuns = overBalls.reduce(
    (sum, b) => sum + (typeof b.totalRuns === 'number' ? b.totalRuns : (b.runs || 0) + (b.extras || 0)),
    0
  );
  const actualBucket = getBucketForRuns(actualRuns);

  const pending = await Prediction.find({
    matchId,
    cycle,
    innings,
    over,
    status: 'pending',
  });

  if (pending.length === 0) return [];

  const bulkOps = pending.map((pred) => {
    const points = calculatePredictionPoints(pred.bucket, actualBucket);
    return {
      updateOne: {
        filter: { _id: pred._id, status: 'pending' },
        update: {
          $set: {
            status: 'scored',
            actualRuns,
            actualBucket,
            pointsAwarded: points,
          },
        },
      },
    };
  });

  await Prediction.bulkWrite(bulkOps);

  return Prediction.find({ matchId, cycle, innings, over }).lean();
}

export function computeFanBadges({ points, exactHits, closeHits, bestStreak, predictionsCount }) {
  const badgeSet = new Set();
  if (exactHits >= 1) badgeSet.add('Prediction Master');
  if (bestStreak >= 2) badgeSet.add('Prediction Streak Champion');
  if (exactHits + closeHits >= 2) badgeSet.add('Match Analyst');
  if (points >= 13) badgeSet.add('Boundary Expert');
  if (badgeSet.size === 0 && predictionsCount >= 1) badgeSet.add('Match Predictor');
  return Array.from(badgeSet);
}

export function computePredictionStreaks(orderedPredictions) {
  let currentStreak = 0;
  let bestStreak = 0;
  for (const p of orderedPredictions) {
    if (p.status !== 'scored') continue;
    if (p.pointsAwarded > 0) {
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }
  return { currentStreak, bestStreak };
}

export async function getMatchLeaderboard(matchId) {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    { $sort: { createdAt: 1 } },
    {
      $group: {
        _id: '$userId',
        name: { $first: '$userName' },
        points: {
          $sum: {
            $cond: [{ $eq: ['$status', 'scored'] }, '$pointsAwarded', 0],
          },
        },
        exactHits: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'scored'] }, { $eq: ['$pointsAwarded', 10] }] },
              1,
              0,
            ],
          },
        },
        closeHits: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'scored'] }, { $eq: ['$pointsAwarded', 3] }] },
              1,
              0,
            ],
          },
        },
        scoredCount: {
          $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
        },
        predictionsCount: { $sum: 1 },
        history: {
          $push: {
            status: '$status',
            pointsAwarded: '$pointsAwarded',
          },
        },
      },
    },
    { $sort: { points: -1, exactHits: -1, closeHits: -1, name: 1 } },
    { $limit: 50 },
  ]);

  return rows.map((row, idx) => {
    const { currentStreak, bestStreak } = computePredictionStreaks(row.history || []);
    const badges = computeFanBadges({
      points: row.points,
      exactHits: row.exactHits,
      closeHits: row.closeHits,
      bestStreak,
      predictionsCount: row.predictionsCount,
    });

    return {
      rank: idx + 1,
      userId: row._id.toString(),
      name: row.name,
      points: row.points,
      exactHits: row.exactHits,
      closeHits: row.closeHits,
      scoredCount: row.scoredCount,
      predictionsCount: row.predictionsCount,
      currentStreak,
      bestStreak,
      badges,
    };
  });
}
