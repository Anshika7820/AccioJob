import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOvers,
  computeRunRate,
  computeMomentum,
  computeScorecard,
  buildMatchFactSheet,
} from '../../src/services/scorecard.js';

const mockMatch = {
  matchId: 'demo',
  title: 'IND vs AUS',
  venue: 'Mumbai',
  format: 'T10',
  oversLimit: 10,
  status: 'live',
  currentInnings: 1,
  cycle: 1,
  lastSeq: 4,
  teams: [
    { code: 'IND', name: 'India' },
    { code: 'AUS', name: 'Australia' },
  ],
};

test('formatOvers and computeRunRate handle legal balls accurately', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(14), '2.2');
  assert.equal(computeRunRate(0, 0), 0);
  assert.equal(computeRunRate(18, 12), 9);
  assert.equal(computeRunRate(10, 4), 15);
});

test('computeScorecard excludes wides/noballs from legal overs and counts all runs', () => {
  const balls = [
    {
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      displayOver: '0.1',
      batsman: 'R. Sharma',
      nonStriker: 'Y. Jaiswal',
      bowler: 'M. Starc',
      runs: 4,
      extras: 0,
      totalRuns: 4,
      extraType: 'none',
      isLegal: true,
      isWicket: false,
      wicketType: 'none',
    },
    {
      seq: 2,
      innings: 1,
      over: 1,
      ballInOver: 2,
      displayOver: '0.2',
      batsman: 'R. Sharma',
      nonStriker: 'Y. Jaiswal',
      bowler: 'M. Starc',
      runs: 0,
      extras: 1,
      totalRuns: 1,
      extraType: 'wide',
      isLegal: false,
      isWicket: false,
      wicketType: 'none',
    },
    {
      seq: 3,
      innings: 1,
      over: 1,
      ballInOver: 2,
      displayOver: '0.2',
      batsman: 'R. Sharma',
      nonStriker: 'Y. Jaiswal',
      bowler: 'M. Starc',
      runs: 6,
      extras: 0,
      totalRuns: 6,
      extraType: 'none',
      isLegal: true,
      isWicket: false,
      wicketType: 'none',
    },
    {
      seq: 4,
      innings: 1,
      over: 1,
      ballInOver: 3,
      displayOver: '0.3',
      batsman: 'R. Sharma',
      nonStriker: 'Y. Jaiswal',
      bowler: 'M. Starc',
      runs: 0,
      extras: 0,
      totalRuns: 0,
      extraType: 'none',
      isLegal: true,
      isWicket: true,
      wicketType: 'bowled',
      dismissedPlayer: 'R. Sharma',
    },
  ];

  const sc = computeScorecard(mockMatch, balls);
  assert.equal(sc.runs, 11);
  assert.equal(sc.wickets, 1);
  assert.equal(sc.legalBalls, 3);
  assert.equal(sc.overs, '0.3');
  assert.equal(sc.runRate, 22);
  assert.equal(sc.extras, 1);

  const rohit = sc.innings1.batters.find((b) => b.name === 'R. Sharma');
  assert.equal(rohit.runs, 10);
  assert.equal(rohit.balls, 3); // Wide not counted as ball faced
  assert.equal(rohit.isOut, true);

  const fact = buildMatchFactSheet(mockMatch, balls);
  assert.equal(fact.topScorer.name, 'R. Sharma');
  assert.equal(fact.topScorer.runs, 10);
  assert.equal(fact.leadingWicketTaker.name, 'M. Starc');
  assert.equal(fact.leadingWicketTaker.wickets, 1);
});

test('computeMomentum calculates rolling 6-legal-ball score and band accurately', () => {
  const highMomentumBalls = [
    { seq: 1, displayOver: '0.1', isLegal: true, isWicket: false, runs: 4, extras: 0, extraType: 'none', totalRuns: 4 },
    { seq: 2, displayOver: '0.2', isLegal: true, isWicket: false, runs: 6, extras: 0, extraType: 'none', totalRuns: 6 },
    { seq: 3, displayOver: '0.3', isLegal: true, isWicket: false, runs: 1, extras: 0, extraType: 'none', totalRuns: 1 },
  ];
  const high = computeMomentum(highMomentumBalls);
  assert.equal(high.delta, 11);
  assert.equal(high.score, 26);
  assert.equal(high.label, 'High momentum');

  const lowMomentumBalls = [
    { seq: 1, displayOver: '0.1', isLegal: true, isWicket: true, runs: 0, extras: 0, extraType: 'none', totalRuns: 0 },
    { seq: 2, displayOver: '0.2', isLegal: true, isWicket: true, runs: 0, extras: 0, extraType: 'none', totalRuns: 0 },
    { seq: 3, displayOver: '0.3', isLegal: true, isWicket: false, runs: 0, extras: 0, extraType: 'none', totalRuns: 0 },
  ];
  const low = computeMomentum(lowMomentumBalls);
  assert.equal(low.delta, -11);
  assert.equal(low.score, 4);
  assert.equal(low.label, 'Low momentum');
});
