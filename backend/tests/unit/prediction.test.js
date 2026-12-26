import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBucketForRuns,
  calculatePredictionPoints,
  computePredictionStreaks,
  computeFanBadges,
} from '../../src/services/prediction.js';

test('getBucketForRuns maps run totals to exact buckets', () => {
  assert.equal(getBucketForRuns(0), '0-5');
  assert.equal(getBucketForRuns(5), '0-5');
  assert.equal(getBucketForRuns(6), '6-10');
  assert.equal(getBucketForRuns(10), '6-10');
  assert.equal(getBucketForRuns(11), '11+');
  assert.equal(getBucketForRuns(26), '11+');
});

test('calculatePredictionPoints awards 10 for exact, 3 for adjacent, 0 otherwise', () => {
  assert.equal(calculatePredictionPoints('0-5', '0-5'), 10);
  assert.equal(calculatePredictionPoints('6-10', '6-10'), 10);
  assert.equal(calculatePredictionPoints('11+', '11+'), 10);

  assert.equal(calculatePredictionPoints('0-5', '6-10'), 3);
  assert.equal(calculatePredictionPoints('6-10', '0-5'), 3);
  assert.equal(calculatePredictionPoints('6-10', '11+'), 3);
  assert.equal(calculatePredictionPoints('11+', '6-10'), 3);

  assert.equal(calculatePredictionPoints('0-5', '11+'), 0);
  assert.equal(calculatePredictionPoints('11+', '0-5'), 0);
});

test('computePredictionStreaks and computeFanBadges deduplicate and award streaks accurately', () => {
  const { currentStreak, bestStreak } = computePredictionStreaks([
    { status: 'scored', pointsAwarded: 10 },
    { status: 'scored', pointsAwarded: 3 },
    { status: 'scored', pointsAwarded: 0 },
    { status: 'scored', pointsAwarded: 10 },
  ]);
  assert.equal(bestStreak, 2);
  assert.equal(currentStreak, 1);

  const badges = computeFanBadges({
    points: 23,
    exactHits: 2,
    closeHits: 1,
    bestStreak,
    predictionsCount: 4,
  });
  assert.deepEqual(badges, [
    'Prediction Master',
    'Prediction Streak Champion',
    'Match Analyst',
    'Boundary Expert',
  ]);
});
