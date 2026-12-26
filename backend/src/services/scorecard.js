/**
 * Pure cricket rules & scorecard calculation engine.
 * Computes exact runs, wickets, legal-ball overs, run rates, batting/bowling
 * figures, and a verified Match Fact Sheet for grounded AI Q&A.
 */

export function formatOvers(legalBalls) {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrent = legalBalls % 6;
  return `${completedOvers}.${ballsInCurrent}`;
}

export function computeRunRate(runs, legalBalls) {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function formatBallBadge(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.totalRuns > 1 ? `Wd+${ball.totalRuns - 1}` : 'Wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `Nb+${ball.runs}` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.totalRuns}b`;
  if (ball.extraType === 'legbye') return `${ball.totalRuns}lb`;
  return String(ball.runs);
}

function computeInningsStats(inningsNum, balls, team) {
  const battingMap = new Map();
  const bowlingMap = new Map();
  const oversMap = new Map();

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let fours = 0;
  let sixes = 0;

  const ensureBatter = (name) => {
    if (!battingMap.has(name)) {
      battingMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: 'not out',
      });
    }
    return battingMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!bowlingMap.has(name)) {
      bowlingMap.set(name, {
        name,
        legalBalls: 0,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        wides: 0,
        noballs: 0,
        economy: 0,
      });
    }
    return bowlingMap.get(name);
  };

  for (const ball of balls) {
    const ballTotal =
      typeof ball.totalRuns === 'number'
        ? ball.totalRuns
        : (ball.runs || 0) + (ball.extras || 0);
    runs += ballTotal;
    extras += ball.extras || 0;

    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (ball.runs === 4) fours += 1;
    if (ball.runs === 6) sixes += 1;

    const batter = ensureBatter(ball.batsman);
    ensureBatter(ball.nonStriker);

    // Wides do not count as balls faced by the batter; noballs & legal balls do
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += ball.runs || 0;
    if (ball.runs === 4) batter.fours += 1;
    if (ball.runs === 6) batter.sixes += 1;

    const bowler = ensureBowler(ball.bowler);
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    // Byes and legbyes do not count against bowler's runs conceded
    const bowlerConceded =
      ball.extraType === 'bye' || ball.extraType === 'legbye'
        ? 0
        : ballTotal;
    bowler.runs += bowlerConceded;
    if (ball.extraType === 'wide') bowler.wides += 1;
    if (ball.extraType === 'noball') bowler.noballs += 1;

    if (ball.isWicket) {
      wickets += 1;
      const outName = ball.dismissedPlayer || ball.batsman;
      const outBatter = ensureBatter(outName);
      outBatter.isOut = true;
      outBatter.dismissal =
        ball.wicketType && ball.wicketType !== 'none'
          ? `${ball.wicketType} b ${ball.bowler}`
          : `out b ${ball.bowler}`;

      if (ball.wicketType !== 'runout') {
        bowler.wickets += 1;
      }
    }

    if (!oversMap.has(ball.over)) {
      oversMap.set(ball.over, {
        over: ball.over,
        runs: 0,
        legalBalls: 0,
        wickets: 0,
        balls: [],
      });
    }
    const overEntry = oversMap.get(ball.over);
    overEntry.runs += ballTotal;
    if (ball.isLegal) overEntry.legalBalls += 1;
    if (ball.isWicket) overEntry.wickets += 1;
    overEntry.balls.push({
      seq: ball.seq,
      badge: formatBallBadge(ball),
      runs: ballTotal,
      isWicket: ball.isWicket,
      isLegal: ball.isLegal,
    });
  }

  const batters = Array.from(battingMap.values()).map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlingMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: computeRunRate(bw.runs, bw.legalBalls),
  }));

  const overSummaries = Array.from(oversMap.values()).sort((a, b) => a.over - b.over);

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const activeBatters = lastBall
    ? [lastBall.batsman, lastBall.nonStriker].filter((name) => {
        const b = battingMap.get(name);
        return b && !b.isOut;
      })
    : [];

  return {
    innings: inningsNum,
    teamCode: team?.code || `T${inningsNum}`,
    teamName: team?.name || `Team ${inningsNum}`,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    completedOvers: Math.floor(legalBalls / 6),
    runRate: computeRunRate(runs, legalBalls),
    extras,
    fours,
    sixes,
    batters,
    bowlers,
    overSummaries,
    activeBatters,
    currentBowler: lastBall ? lastBall.bowler : null,
  };
}

export function computeMomentum(allCycleBalls) {
  const legalBalls = [...allCycleBalls]
    .filter((b) => b.isLegal)
    .sort((a, b) => a.seq - b.seq);
  const lastSix = legalBalls.slice(-6);

  let rawDelta = 0;
  const recentWeights = lastSix.map((b) => {
    let weight = 0;
    if (b.isWicket) {
      weight = -5;
    } else if (b.runs === 6) {
      weight = 6;
    } else if (b.runs === 4) {
      weight = 4;
    } else if (b.runs === 0 && (b.extras || 0) === 0) {
      weight = -1;
    } else {
      weight = b.runs || b.totalRuns || 0;
    }
    rawDelta += weight;
    return {
      seq: b.seq,
      displayOver: b.displayOver,
      badge: formatBallBadge(b),
      weight,
    };
  });

  // Baseline 15 + rolling delta clamped to [0, 30]
  const score = Math.max(0, Math.min(30, 15 + rawDelta));
  const label =
    score >= 21 ? 'High momentum' : score >= 11 ? 'Building momentum' : 'Low momentum';

  return {
    score,
    max: 30,
    delta: rawDelta,
    label,
    recentWeights,
  };
}

export function computeScorecard(match, allCycleBalls) {
  const balls = [...allCycleBalls].sort((a, b) => a.seq - b.seq);
  const inn1Balls = balls.filter((b) => b.innings === 1);
  const inn2Balls = balls.filter((b) => b.innings === 2);

  const team1 = match.teams?.[0] || { code: 'IND', name: 'India' };
  const team2 = match.teams?.[1] || { code: 'AUS', name: 'Australia' };

  const innings1 = computeInningsStats(1, inn1Balls, team1);
  const innings2 = computeInningsStats(2, inn2Balls, team2);

  const activeInningsNum =
    match.currentInnings === 2 || inn2Balls.length > 0 ? 2 : 1;
  const active = activeInningsNum === 2 ? innings2 : innings1;

  const target = activeInningsNum === 2 ? innings1.runs + 1 : null;
  const maxLegalBalls = (match.oversLimit || 10) * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - active.legalBalls);
  const requiredRuns = target !== null ? Math.max(0, target - innings2.runs) : null;
  const requiredRunRate =
    target !== null && ballsRemaining > 0 && requiredRuns > 0
      ? computeRunRate(requiredRuns, ballsRemaining)
      : 0;

  let resultText = '';
  if (match.status === 'completed') {
    if (innings2.runs >= innings1.runs + 1) {
      const wicketsLeft = Math.max(1, 10 - innings2.wickets);
      resultText = `${team2.name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
    } else if (innings2.runs === innings1.runs) {
      resultText = 'Match Tied';
    } else {
      const margin = innings1.runs - innings2.runs;
      resultText = `${team1.name} won by ${margin} run${margin === 1 ? '' : 's'}`;
    }
  } else if (target !== null) {
    resultText = `${team2.name} need ${requiredRuns} run${requiredRuns === 1 ? '' : 's'} from ${ballsRemaining} ball${ballsRemaining === 1 ? '' : 's'}`;
  }

  // Next predictable over (an over that has not yet started)
  const startedOversInActive = new Set(
    (activeInningsNum === 2 ? inn2Balls : inn1Balls).map((b) => b.over)
  );
  const highestStartedOver =
    startedOversInActive.size > 0 ? Math.max(...startedOversInActive) : 0;
  const nextPredictableOver = highestStartedOver + 1;

  const recentBalls = balls.slice(-12).map((b) => ({
    seq: b.seq,
    displayOver: b.displayOver,
    badge: formatBallBadge(b),
    runs: b.totalRuns,
    isWicket: b.isWicket,
    innings: b.innings,
  }));

  // Calculated Match Insights strictly from stored deliveries
  const allOvers = [
    ...innings1.overSummaries.map((o) => ({ ...o, innings: 1 })),
    ...innings2.overSummaries.map((o) => ({ ...o, innings: 2 })),
  ];
  const bestOverObj =
    allOvers.length > 0
      ? [...allOvers].sort((a, b) => b.runs - a.runs || a.wickets - b.wickets)[0]
      : null;

  const wicketBalls = balls.filter((b) => b.isWicket);
  const lastWicket = wicketBalls.length > 0 ? wicketBalls[wicketBalls.length - 1] : null;

  const allBattersCombined = [...innings1.batters, ...innings2.batters].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls
  );
  const topBatter = allBattersCombined[0] || null;

  const lastTwoOvers = active.overSummaries.slice(-2);
  const recentBallsCount = lastTwoOvers.reduce((s, o) => s + o.legalBalls, 0);
  const recentRunsCount = lastTwoOvers.reduce((s, o) => s + o.runs, 0);
  const recentRpo = recentBallsCount > 0 ? computeRunRate(recentRunsCount, recentBallsCount) : 0;
  const scoringTrend =
    balls.length === 0
      ? 'Awaiting first delivery'
      : recentRpo > active.runRate + 1
      ? `Accelerating (${recentRpo} RPO in last ${lastTwoOvers.length} ov)`
      : recentRpo < Math.max(0, active.runRate - 1)
      ? `Tight spell (${recentRpo} RPO in last ${lastTwoOvers.length} ov)`
      : `Steady (${recentRpo} RPO recently)`;

  const momentum = computeMomentum(balls);

  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    cycle: match.cycle || 1,
    oversLimit: match.oversLimit || 10,
    currentInnings: activeInningsNum,
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    extras: active.extras,
    boundaries: active.fours + active.sixes,
    fours: active.fours,
    sixes: active.sixes,
    momentum,
    insights: {
      scoringTrend,
      bestOver: bestOverObj
        ? {
            innings: bestOverObj.innings,
            over: bestOverObj.over,
            runs: bestOverObj.runs,
            wickets: bestOverObj.wickets,
          }
        : null,
      recentWicket: lastWicket
        ? {
            player: lastWicket.dismissedPlayer || lastWicket.batsman,
            wicketType: lastWicket.wicketType,
            bowler: lastWicket.bowler,
            displayOver: lastWicket.displayOver,
          }
        : null,
      topBatter: topBatter
        ? {
            name: topBatter.name,
            runs: topBatter.runs,
            balls: topBatter.balls,
            fours: topBatter.fours,
            sixes: topBatter.sixes,
          }
        : null,
      inningsSummaryLine: `${active.teamCode} ${active.runs}/${active.wickets} in ${active.overs} overs (CRR ${active.runRate})`,
    },
    target,
    requiredRuns,
    requiredRunRate,
    ballsRemaining,
    resultText,
    nextPredictableOver:
      nextPredictableOver <= (match.oversLimit || 10) ? nextPredictableOver : null,
    startedOvers: {
      1: Array.from(new Set(inn1Balls.map((b) => b.over))),
      2: Array.from(new Set(inn2Balls.map((b) => b.over))),
    },
    recentBalls,
    innings1,
    innings2,
    lastSeq: match.lastSeq || (balls.length > 0 ? balls[balls.length - 1].seq : 0),
  };
}

/**
 * Builds a strict, verified JSON Fact Sheet from stored balls so AI Q&A
 * and Innings Summaries never invent numbers.
 */
export function buildMatchFactSheet(match, allCycleBalls) {
  const sc = computeScorecard(match, allCycleBalls);
  const allBatters = [
    ...sc.innings1.batters.map((b) => ({ ...b, innings: 1, team: sc.innings1.teamName })),
    ...sc.innings2.batters.map((b) => ({ ...b, innings: 2, team: sc.innings2.teamName })),
  ];
  const allBowlers = [
    ...sc.innings1.bowlers.map((b) => ({ ...b, innings: 1, team: sc.innings1.teamName })),
    ...sc.innings2.bowlers.map((b) => ({ ...b, innings: 2, team: sc.innings2.teamName })),
  ];

  const sortedByRuns = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const sortedByWickets = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  );

  const lastBall =
    allCycleBalls.length > 0
      ? [...allCycleBalls].sort((a, b) => a.seq - b.seq)[allCycleBalls.length - 1]
      : null;

  return {
    matchId: match.matchId,
    title: match.title,
    venue: match.venue,
    format: match.format,
    oversLimit: sc.oversLimit,
    status: sc.status,
    currentInnings: sc.currentInnings,
    totalBallsRecorded: allCycleBalls.length,
    currentScore: `${sc.runs}/${sc.wickets} in ${sc.overs} overs (CRR ${sc.runRate})`,
    target: sc.target,
    requiredRuns: sc.requiredRuns,
    requiredRunRate: sc.requiredRunRate,
    resultText: sc.resultText,
    innings1: {
      team: sc.innings1.teamName,
      teamCode: sc.innings1.teamCode,
      runs: sc.innings1.runs,
      wickets: sc.innings1.wickets,
      overs: sc.innings1.overs,
      runRate: sc.innings1.runRate,
      extras: sc.innings1.extras,
      fours: sc.innings1.fours,
      sixes: sc.innings1.sixes,
      batters: sc.innings1.batters,
      bowlers: sc.innings1.bowlers,
    },
    innings2: {
      team: sc.innings2.teamName,
      teamCode: sc.innings2.teamCode,
      runs: sc.innings2.runs,
      wickets: sc.innings2.wickets,
      overs: sc.innings2.overs,
      runRate: sc.innings2.runRate,
      extras: sc.innings2.extras,
      fours: sc.innings2.fours,
      sixes: sc.innings2.sixes,
      batters: sc.innings2.batters,
      bowlers: sc.innings2.bowlers,
    },
    topScorer: sortedByRuns[0] || null,
    leadingWicketTaker:
      sortedByWickets[0] && sortedByWickets[0].wickets > 0 ? sortedByWickets[0] : null,
    totalBoundaries: {
      fours: sc.innings1.fours + sc.innings2.fours,
      sixes: sc.innings1.sixes + sc.innings2.sixes,
      total:
        sc.innings1.fours +
        sc.innings1.sixes +
        sc.innings2.fours +
        sc.innings2.sixes,
    },
    lastCompletedOver: (() => {
      const completed = [
        ...sc.innings1.overSummaries
          .filter((o) => o.legalBalls >= 6)
          .map((o) => ({ ...o, innings: 1 })),
        ...sc.innings2.overSummaries
          .filter((o) => o.legalBalls >= 6)
          .map((o) => ({ ...o, innings: 2 })),
      ];
      if (completed.length === 0) return null;
      const last = completed[completed.length - 1];
      return {
        innings: last.innings,
        over: last.over,
        runs: last.runs,
        wickets: last.wickets,
        deliveries: last.balls.map((b) => b.badge),
      };
    })(),
    lastBall: lastBall
      ? {
          seq: lastBall.seq,
          displayOver: lastBall.displayOver,
          batsman: lastBall.batsman,
          bowler: lastBall.bowler,
          runs: lastBall.runs,
          extras: lastBall.extras,
          extraType: lastBall.extraType,
          isWicket: lastBall.isWicket,
          wicketType: lastBall.wicketType,
        }
      : null,
  };
}
