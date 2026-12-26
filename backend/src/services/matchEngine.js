import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { formatBallMessage } from './wsHub.js';
import { computeScorecard, buildMatchFactSheet } from './scorecard.js';
import { scoreOverPredictions, getMatchLeaderboard } from './prediction.js';
import { generateBallCommentary, generateInningsSummary } from './ai.js';
import { withMatchLock } from './matchLock.js';

const OUTCOME_TABLE = [
  { weight: 28, runs: 0, extraType: 'none', extras: 0, isWicket: false },
  { weight: 32, runs: 1, extraType: 'none', extras: 0, isWicket: false },
  { weight: 12, runs: 2, extraType: 'none', extras: 0, isWicket: false },
  { weight: 3, runs: 3, extraType: 'none', extras: 0, isWicket: false },
  { weight: 11, runs: 4, extraType: 'none', extras: 0, isWicket: false },
  { weight: 6, runs: 6, extraType: 'none', extras: 0, isWicket: false },
  { weight: 3, runs: 0, extraType: 'wide', extras: 1, isWicket: false },
  { weight: 1, runs: 1, extraType: 'noball', extras: 1, isWicket: false },
  { weight: 4, runs: 0, extraType: 'none', extras: 0, isWicket: true },
];

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught', 'stumped', 'runout'];

function pickWeightedOutcome() {
  const total = OUTCOME_TABLE.reduce((s, o) => s + o.weight, 0);
  let r = Math.random() * total;
  for (const item of OUTCOME_TABLE) {
    r -= item.weight;
    if (r <= 0) return { ...item };
  }
  return { ...OUTCOME_TABLE[0] };
}

function deriveNextParticipants(match, cycleBalls) {
  const activeInnings = match.currentInnings || 1;
  const innBalls = cycleBalls.filter((b) => b.innings === activeInnings);
  const battingTeam = activeInnings === 1 ? match.teams[0] : match.teams[1];
  const bowlingTeam = activeInnings === 1 ? match.teams[1] : match.teams[0];

  const battersList = battingTeam?.players?.length
    ? battingTeam.players
    : ['Batter 1', 'Batter 2', 'Batter 3', 'Batter 4', 'Batter 5', 'Batter 6', 'Batter 7', 'Batter 8', 'Batter 9', 'Batter 10', 'Batter 11'];
  const bowlersList = bowlingTeam?.players?.length
    ? bowlingTeam.players.slice(-5)
    : ['Bowler 1', 'Bowler 2', 'Bowler 3', 'Bowler 4', 'Bowler 5'];

  let striker = battersList[0];
  let nonStriker = battersList[1];
  let nextBatterIdx = 2;

  for (const b of innBalls) {
    striker = b.batsman;
    nonStriker = b.nonStriker;

    if (b.isWicket) {
      const outPlayer = b.dismissedPlayer || b.batsman;
      const survivor = outPlayer === striker ? nonStriker : striker;
      const incoming = battersList[nextBatterIdx] || `Batter ${nextBatterIdx + 1}`;
      nextBatterIdx += 1;
      striker = incoming;
      nonStriker = survivor;
    } else if (b.runs % 2 === 1) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // End of over strike swap
    if (b.isLegal) {
      const legalSoFar = innBalls.filter((x) => x.seq <= b.seq && x.isLegal).length;
      if (legalSoFar % 6 === 0) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }
  }

  const legalBallsCount = innBalls.filter((b) => b.isLegal).length;
  const currentOverIdx = Math.floor(legalBallsCount / 6); // 0-based
  const over = currentOverIdx + 1; // 1-based
  const ballInOver = (legalBallsCount % 6) + 1;
  const displayOver = `${currentOverIdx}.${ballInOver}`;
  const bowler = bowlersList[currentOverIdx % bowlersList.length];

  return {
    innings: activeInnings,
    over,
    ballInOver,
    displayOver,
    batsman: striker,
    nonStriker,
    bowler,
  };
}

export function createMatchEngine({ pubsub }) {
  async function resetMatchCycle(matchId) {
    return withMatchLock(matchId, async () => {
      const match = await Match.findOneAndUpdate(
        { matchId },
        {
          $inc: { cycle: 1 },
          $set: {
            status: 'live',
            currentInnings: 1,
            inningsSummaries: [],
          },
        },
        { new: true }
      );
      if (!match) return null;
      const scorecard = computeScorecard(match, []);
      match.scorecard = scorecard;
      await match.save();
      await pubsub.publish(matchId, {
        type: 'match_reset',
        matchId,
        cycle: match.cycle,
        scorecard,
      });
      return { match, scorecard };
    });
  }

  async function recordBall(matchId, overrides = {}) {
    return withMatchLock(matchId, async () => {
      let match = await Match.findOne({ matchId });
      if (!match) {
        throw new Error(`Match "${matchId}" not found`);
      }

      if (match.status === 'completed') {
        return { match, ball: null, scorecard: match.scorecard, completed: true };
      }

      const cycleBalls = await Ball.find({ matchId, cycle: match.cycle })
        .sort({ seq: 1 })
        .lean();

      const derived = deriveNextParticipants(match, cycleBalls);
      const picked = pickWeightedOutcome();

      const extraType = overrides.extraType ?? picked.extraType;
      const isLegal =
        typeof overrides.isLegal === 'boolean'
          ? overrides.isLegal
          : extraType !== 'wide' && extraType !== 'noball';
      const runs =
        typeof overrides.runs === 'number' ? overrides.runs : picked.runs;
      const extras =
        typeof overrides.extras === 'number'
          ? overrides.extras
          : extraType === 'none'
          ? 0
          : picked.extras || 1;
      const totalRuns = runs + extras;
      const isWicket =
        typeof overrides.isWicket === 'boolean' ? overrides.isWicket : picked.isWicket;
      const wicketType = isWicket
        ? overrides.wicketType || WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)]
        : 'none';
      const batsman = overrides.batsman || derived.batsman;
      const nonStriker = overrides.nonStriker || derived.nonStriker;
      const bowler = overrides.bowler || derived.bowler;
      const dismissedPlayer = isWicket ? overrides.dismissedPlayer || batsman : null;

      const currentSeq = match.lastSeq || 0;
      const nextSeq = currentSeq + 1;

      const ballDoc = await Ball.create({
        matchId,
        seq: nextSeq,
        cycle: match.cycle,
        innings: overrides.innings || derived.innings,
        over: overrides.over || derived.over,
        ballInOver: overrides.ballInOver || derived.ballInOver,
        displayOver: overrides.displayOver || derived.displayOver,
        batsman,
        nonStriker,
        bowler,
        runs,
        extras,
        totalRuns,
        extraType,
        isLegal,
        isWicket,
        wicketType,
        dismissedPlayer,
        commentary: '',
        timestamp: new Date(),
      });

      const ballObj = ballDoc.toObject();
      const updatedCycleBalls = [...cycleBalls, ballObj];
      const activeInn = ballObj.innings;
      const innBalls = updatedCycleBalls.filter((b) => b.innings === activeInn);
      const innLegalBalls = innBalls.filter((b) => b.isLegal).length;
      const innWickets = innBalls.filter((b) => b.isWicket).length;
      const innRuns = innBalls.reduce((s, b) => s + b.totalRuns, 0);

      const overFinished = isLegal && innLegalBalls % 6 === 0;
      const maxLegal = (match.oversLimit || 10) * 6;

      let inningsJustEnded = false;
      let matchJustCompleted = false;
      let nextInnings = match.currentInnings;
      let nextStatus = match.status;

      if (activeInn === 1) {
        if (innLegalBalls >= maxLegal || innWickets >= 10) {
          inningsJustEnded = true;
          nextInnings = 2;
        }
      } else {
        const inn1Runs = updatedCycleBalls
          .filter((b) => b.innings === 1)
          .reduce((s, b) => s + b.totalRuns, 0);
        const target = inn1Runs + 1;
        if (innRuns >= target || innLegalBalls >= maxLegal || innWickets >= 10) {
          inningsJustEnded = true;
          matchJustCompleted = true;
          nextStatus = 'completed';
        }
      }

      const projectedMatch = {
        ...match.toObject(),
        lastSeq: nextSeq,
        currentInnings: nextInnings,
        status: nextStatus,
      };
      const scorecard = computeScorecard(projectedMatch, updatedCycleBalls);

      const updatedMatch = await Match.findOneAndUpdate(
        { matchId, lastSeq: currentSeq },
        {
          $set: {
            lastSeq: nextSeq,
            currentInnings: nextInnings,
            status: nextStatus,
            scorecard,
          },
        },
        { new: true }
      );

      if (!updatedMatch) {
        await Ball.deleteOne({ _id: ballDoc._id }).catch(() => {});
        throw new Error('Concurrent sequence update conflict while persisting ball');
      }

      match = updatedMatch;

      // Publish live ball ONLY after atomic Ball + Match persistence succeeded
      await pubsub.publish(matchId, formatBallMessage(ballObj, scorecard));

      // Score predictions if over finished
      if (overFinished) {
        const scored = await scoreOverPredictions({
          matchId,
          cycle: match.cycle,
          innings: ballObj.innings,
          over: ballObj.over,
        });
        if (scored.length > 0) {
          const leaderboard = await getMatchLeaderboard(matchId);
          await pubsub.publish(matchId, {
            type: 'leaderboard',
            matchId,
            innings: ballObj.innings,
            over: ballObj.over,
            leaderboard,
          });
        }
      }

      // M6a: Async non-blocking AI commentary
      const teamScoreStr = `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`;
      void generateBallCommentary(ballObj, teamScoreStr)
        .then(async (commentary) => {
          await Ball.updateOne({ _id: ballDoc._id }, { $set: { commentary } });
          await pubsub.publish(matchId, {
            type: 'commentary',
            matchId,
            seq: ballObj.seq,
            commentary,
          });
        })
        .catch((err) => {
          console.error('[ai] commentary failed:', err.message);
        });

      // G2: Async AI Innings Summary with 3 highlights when an innings ends
      if (inningsJustEnded) {
        const factSheet = buildMatchFactSheet(match, updatedCycleBalls);
        const endedInnings = activeInn;
        const currentCycle = match.cycle;
        void generateInningsSummary(match, endedInnings, factSheet)
          .then(async (summaryObj) => {
            await Match.updateOne(
              { matchId },
              {
                $push: {
                  inningsSummaries: {
                    innings: endedInnings,
                    cycle: currentCycle,
                    summary: summaryObj.summary,
                    highlights: summaryObj.highlights,
                    generatedAt: new Date(),
                  },
                },
              }
            );
            await pubsub.publish(matchId, {
              type: 'innings_summary',
              matchId,
              innings: endedInnings,
              cycle: currentCycle,
              ...summaryObj,
            });
          })
          .catch((err) => {
            console.error('[ai] innings summary failed:', err.message);
          });
      }

      return {
        match,
        ball: ballObj,
        scorecard,
        overFinished,
        inningsJustEnded,
        matchJustCompleted,
      };
    });
  }

  return {
    recordBall,
    resetMatchCycle,
  };
}
