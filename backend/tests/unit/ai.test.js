import test from 'node:test';
import assert from 'node:assert/strict';
import {
  moderateChatText,
  buildDeterministicBallCommentary,
  askMatch,
  generateInningsSummary,
} from '../../src/services/ai.js';

const sampleFactSheet = {
  matchId: 'demo',
  title: 'India vs Australia — Krikbuzz T10 Live',
  venue: 'Wankhede Stadium, Mumbai',
  format: 'T10',
  oversLimit: 10,
  status: 'live',
  currentInnings: 1,
  totalBallsRecorded: 12,
  currentScore: '28/1 in 2.0 overs (CRR 14)',
  target: null,
  requiredRuns: null,
  requiredRunRate: 0,
  resultText: '',
  innings1: {
    team: 'India',
    teamCode: 'IND',
    runs: 28,
    wickets: 1,
    overs: '2.0',
    runRate: 14,
    extras: 1,
    fours: 3,
    sixes: 1,
    batters: [
      { name: 'R. Sharma', runs: 19, balls: 7, fours: 2, sixes: 1, strikeRate: 271.4, isOut: false, dismissal: 'not out' },
      { name: 'Y. Jaiswal', runs: 8, balls: 5, fours: 1, sixes: 0, strikeRate: 160, isOut: true, dismissal: 'caught b P. Cummins' },
    ],
    bowlers: [
      { name: 'P. Cummins', overs: '1.0', runs: 12, wickets: 1, economy: 12 },
      { name: 'M. Starc', overs: '1.0', runs: 15, wickets: 0, economy: 15 },
    ],
  },
  innings2: {
    team: 'Australia',
    teamCode: 'AUS',
    runs: 0,
    wickets: 0,
    overs: '0.0',
    runRate: 0,
    extras: 0,
    fours: 0,
    sixes: 0,
    batters: [],
    bowlers: [],
  },
  topScorer: {
    name: 'R. Sharma',
    team: 'India',
    runs: 19,
    balls: 7,
    fours: 2,
    sixes: 1,
    strikeRate: 271.4,
  },
  leadingWicketTaker: {
    name: 'P. Cummins',
    team: 'Australia',
    wickets: 1,
    runs: 12,
    overs: '1.0',
    economy: 12,
  },
  totalBoundaries: { fours: 3, sixes: 1, total: 4 },
  lastCompletedOver: {
    innings: 1,
    over: 2,
    runs: 12,
    wickets: 1,
    deliveries: ['1', '0', '4', 'W', '1', '6'],
  },
  lastBall: {
    seq: 12,
    displayOver: '1.6',
    batsman: 'R. Sharma',
    bowler: 'P. Cummins',
    runs: 6,
    extras: 0,
    extraType: 'none',
    isWicket: false,
    wicketType: 'none',
  },
};

test('moderateChatText blocks abusive language and allows normal cheering', async () => {
  const ok = await moderateChatText('What a massive six by Rohit!');
  assert.equal(ok.allowed, true);

  const bad = await moderateChatText('You are a fucking idiot');
  assert.equal(bad.allowed, false);

  const linkSpam = await moderateChatText('Win free money at https://spam.example.com');
  assert.equal(linkSpam.allowed, false);
});

test('buildDeterministicBallCommentary uses only ball fields', () => {
  const line = buildDeterministicBallCommentary(
    {
      displayOver: '1.4',
      bowler: 'M. Starc',
      batsman: 'V. Kohli',
      runs: 4,
      extras: 0,
      totalRuns: 4,
      extraType: 'none',
      isWicket: false,
      wicketType: 'none',
    },
    '42/1 (3.4)'
  );
  assert.match(line, /M\. Starc/);
  assert.match(line, /V\. Kohli/);
  assert.match(line, /FOUR/);
});

test('askMatch answers grounded match questions and refuses external/unanswerable ones', async () => {
  const top = await askMatch({
    question: 'Who is the top scorer?',
    factSheet: sampleFactSheet,
  });
  assert.equal(top.refused, false);
  assert.match(top.answer, /R\. Sharma/);
  assert.match(top.answer, /19/);

  const weather = await askMatch({
    question: 'What is the weather forecast in Mumbai today?',
    factSheet: sampleFactSheet,
  });
  assert.equal(weather.refused, true);
  assert.match(weather.answer, /cannot answer/i);

  const career = await askMatch({
    question: 'How many ODI centuries does R. Sharma have in his career?',
    factSheet: sampleFactSheet,
  });
  assert.equal(career.refused, true);

  const sixes = await askMatch({
    question: 'How many sixes have been hit?',
    factSheet: sampleFactSheet,
  });
  assert.equal(sixes.refused, false);
  assert.match(sixes.answer, /1 six/);
  assert.match(sixes.answer, /4 total boundaries/);

  const prevOver = await askMatch({
    question: 'What happened in the previous over?',
    factSheet: sampleFactSheet,
  });
  assert.equal(prevOver.refused, false);
  assert.match(prevOver.answer, /Over 2/);
  assert.match(prevOver.answer, /12 runs/);
});

test('generateInningsSummary returns 3 grounded highlights', async () => {
  const summary = await generateInningsSummary({ matchId: 'demo' }, 1, sampleFactSheet);
  assert.equal(summary.innings, 1);
  assert.equal(summary.highlights.length, 3);
  assert.match(summary.summary, /28\/1/);
});
