import { env } from '../config/env.js';

const ABUSIVE_PATTERNS = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|cunt|dick|cock|pussy|whore|slut)\b/i,
  /\b(idiot|moron|stupid|loser|scum|trash|pathetic)\b/i,
  /\b(nigger|nigga|faggot|fag|retard|retarded|chink|spic|kike|paki)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill|bomb\s+the|terrorist)\b/i,
  /\b(madarchod|behenchod|bhenchod|chutiya|bhosdike|randi|harami|gaandu|gandu)\b/i,
];

function getActiveLLMConfig() {
  const provider = env.llmProvider;
  if (provider === 'groq' && env.groqApiKey) {
    return { provider: 'groq', apiKey: env.groqApiKey, model: env.llmModel || 'llama-3.1-8b-instant' };
  }
  if (provider === 'openrouter' && env.openrouterApiKey) {
    return { provider: 'openrouter', apiKey: env.openrouterApiKey, model: env.llmModel || 'meta-llama/llama-3.1-8b-instruct:free' };
  }
  if (provider === 'openai' && env.openaiApiKey) {
    return { provider: 'openai', apiKey: env.openaiApiKey, model: env.llmModel || 'gpt-4o-mini' };
  }
  if (env.geminiApiKey) {
    return { provider: 'gemini', apiKey: env.geminiApiKey, model: env.llmModel || 'gemini-2.0-flash' };
  }
  if (env.groqApiKey) {
    return { provider: 'groq', apiKey: env.groqApiKey, model: env.llmModel || 'llama-3.1-8b-instant' };
  }
  if (env.openrouterApiKey) {
    return { provider: 'openrouter', apiKey: env.openrouterApiKey, model: env.llmModel || 'meta-llama/llama-3.1-8b-instruct:free' };
  }
  if (env.openaiApiKey) {
    return { provider: 'openai', apiKey: env.openaiApiKey, model: env.llmModel || 'gpt-4o-mini' };
  }
  return null;
}

async function callLLM({ systemPrompt, userPrompt, maxTokens = 180, temperature = 0.2 }) {
  const cfg = getActiveLLMConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    if (cfg.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature, maxOutputTokens: maxTokens },
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    const endpointMap = {
      groq: 'https://api.groq.com/openai/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      openai: 'https://api.openai.com/v1/chat/completions',
    };

    const res = await fetch(endpointMap[cfg.provider], {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

const aiStats = {
  commentaryGeneratedCount: 0,
  moderatedAllowedCount: 0,
  moderatedBlockedCount: 0,
  askQueriesCount: 0,
  inningsSummariesCount: 0,
  llmFallbackCount: 0,
};

export function getAiServiceStatus() {
  const cfg = getActiveLLMConfig();
  return {
    provider: cfg ? cfg.provider : 'deterministic-fallback',
    model: cfg ? cfg.model : 'built-in-grounded-engine',
    llmConfigured: Boolean(cfg),
    mode: cfg ? 'live-llm-with-grounded-fallback' : 'grounded-deterministic',
    ...aiStats,
  };
}

async function callLLMWithRetry(params, attempts = 2) {
  for (let i = 0; i < attempts; i++) {
    const out = await callLLM(params);
    if (out) return out;
  }
  return null;
}

/**
 * M5: Chat moderation. Blocks hate speech, profanity, slurs, harassment, or threats (HTTP 422).
 */
export async function moderateChatText(text) {
  const cleaned = (text || '').trim();
  if (!cleaned) {
    aiStats.moderatedBlockedCount += 1;
    return { allowed: false, reason: 'Message cannot be empty' };
  }

  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(cleaned)) {
      aiStats.moderatedBlockedCount += 1;
      return {
        allowed: false,
        reason: 'Message blocked by AI moderation: abusive or disrespectful language is not allowed.',
      };
    }
  }

  // Excessive shouting / spam link check
  if (/(https?:\/\/|bit\.ly|tinyurl\.com)/i.test(cleaned)) {
    aiStats.moderatedBlockedCount += 1;
    return {
      allowed: false,
      reason: 'Message blocked by moderation: external promotional links are not allowed.',
    };
  }

  const llmResp = await callLLMWithRetry({
    systemPrompt:
      'You are a strict live-sports chat moderator. Reply ONLY with valid JSON: {"allowed": true|false, "reason": "..."}. Block harassment, slurs, hate speech, threats, sexual abuse, or severe toxicity. Allow normal cricket banter and cheering.',
    userPrompt: `Message: ${JSON.stringify(cleaned)}`,
    maxTokens: 80,
    temperature: 0,
  });

  if (llmResp) {
    try {
      const jsonMatch = llmResp.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.allowed === false) {
          aiStats.moderatedBlockedCount += 1;
          return {
            allowed: false,
            reason: parsed.reason || 'Message blocked by AI moderation.',
          };
        }
      }
    } catch {
      // Ignore malformed LLM moderation response and continue
    }
  }

  aiStats.moderatedAllowedCount += 1;
  return { allowed: true, reason: null };
}

/**
 * M6a: One line of AI commentary generated strictly from ball data only.
 */
export function buildDeterministicBallCommentary(ball, teamScoreStr = '') {
  const prefix = `${ball.displayOver} ${ball.bowler} to ${ball.batsman}`;
  if (ball.isWicket) {
    const how = ball.wicketType && ball.wicketType !== 'none' ? ball.wicketType : 'out';
    const who = ball.dismissedPlayer || ball.batsman;
    return `${prefix}, OUT! ${who} is ${how}!${teamScoreStr ? ` Score moves to ${teamScoreStr}.` : ''}`;
  }
  if (ball.extraType === 'wide') {
    return `${prefix}, WIDE! ${ball.totalRuns} extra run${ball.totalRuns === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'noball') {
    return `${prefix}, NO BALL! ${ball.totalRuns} total run${ball.totalRuns === 1 ? '' : 's'} on the delivery.`;
  }
  if (ball.runs === 6) {
    return `${prefix}, SIX! ${ball.batsman} launches it cleanly over the ropes for 6!`;
  }
  if (ball.runs === 4) {
    return `${prefix}, FOUR! Cracked away to the boundary for 4 runs.`;
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return `${prefix}, dot ball — tight line and no run taken.`;
  }
  const suffix = ball.extraType !== 'none' ? ` (${ball.extraType})` : '';
  return `${prefix}, ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}${suffix} added to the total.`;
}

export async function generateBallCommentary(ball, teamScoreStr = '') {
  const fallback = buildDeterministicBallCommentary(ball, teamScoreStr);
  const ballFact = {
    over: ball.displayOver,
    bowler: ball.bowler,
    batsman: ball.batsman,
    runsOffBat: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    teamScore: teamScoreStr,
  };

  const llmResp = await callLLMWithRetry({
    systemPrompt:
      'You are a live cricket commentator. Write EXACTLY ONE crisp line (under 24 words) of commentary using ONLY the JSON ball fields provided. Do NOT invent career stats, speeds, shot locations, or historical records not in the JSON.',
    userPrompt: `Ball data: ${JSON.stringify(ballFact)}`,
    maxTokens: 60,
    temperature: 0.4,
  });

  aiStats.commentaryGeneratedCount += 1;
  if (!llmResp) {
    aiStats.llmFallbackCount += 1;
    return fallback;
  }
  const singleLine = llmResp.replace(/\s+/g, ' ').trim();
  if (!singleLine || singleLine.length > 220) {
    aiStats.llmFallbackCount += 1;
    return fallback;
  }
  return singleLine;
}

/**
 * Extracts all numeric tokens from a string for groundedness verification.
 */
function extractNumbers(text) {
  const matches = String(text).match(/\b\d+(?:\.\d+)?\b/g);
  return matches ? matches.map((m) => Number(m)) : [];
}

function collectAllowedNumbers(obj, set = new Set()) {
  if (obj === null || obj === undefined) return set;
  if (typeof obj === 'number' && Number.isFinite(obj)) {
    set.add(obj);
    set.add(Math.floor(obj));
    return set;
  }
  if (typeof obj === 'string') {
    for (const n of extractNumbers(obj)) set.add(n);
    return set;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectAllowedNumbers(item, set);
    return set;
  }
  if (typeof obj === 'object') {
    for (const val of Object.values(obj)) collectAllowedNumbers(val, set);
  }
  return set;
}

function isGroundedInFactSheet(answerText, factSheet) {
  const allowed = collectAllowedNumbers(factSheet);
  // Allow standard cricket ordinal references 1, 2 (innings 1/2) and 0
  allowed.add(0);
  allowed.add(1);
  allowed.add(2);
  const used = extractNumbers(answerText);
  return used.every((n) => allowed.has(n));
}

const OUT_OF_SCOPE_PATTERNS = [
  /\b(weather|rain|temperature|humidity|forecast)\b/i,
  /\b(salary|net\s*worth|auction|price|wife|age|born|birthplace|height|instagram)\b/i,
  /\b(career|odi|test\s*match|world\s*cup\s*20\d\d|all[- ]time|ipl\s*history|head\s*to\s*head)\b/i,
  /\b(umpire|referee|toss|crowd\s*attendance|ticket|schedule|next\s*match|who\s*will\s*win)\b/i,
  /\b(capital\s*of|president|prime\s*minister|recipe|stock\s*price|bitcoin)\b/i,
];

function answerFromFactSheetDeterministically(question, factSheet) {
  const q = (question || '').trim();
  const qLower = q.toLowerCase();

  if (!q) {
    return {
      answer: 'Please enter a question about the current match.',
      grounded: true,
      refused: true,
    };
  }

  for (const pattern of OUT_OF_SCOPE_PATTERNS) {
    if (pattern.test(q)) {
      return {
        answer:
          'I cannot answer that from the recorded match data. I can only answer questions about runs, wickets, overs, batters, bowlers, and ball-by-ball events stored for this match.',
        grounded: true,
        refused: true,
      };
    }
  }

  if (factSheet.totalBallsRecorded === 0) {
    return {
      answer: `No balls have been recorded yet in ${factSheet.title}. Once deliveries are bowled, I can answer questions from the live match data.`,
      grounded: true,
      refused: true,
    };
  }

  const allBatters = [...factSheet.innings1.batters, ...factSheet.innings2.batters];
  const allBowlers = [...factSheet.innings1.bowlers, ...factSheet.innings2.bowlers];

  // Check if question mentions a specific player in the match
  const matchedBatter = allBatters.find((b) =>
    qLower.includes(b.name.toLowerCase()) ||
    qLower.includes(b.name.toLowerCase().split(' ').pop())
  );
  const matchedBowler = allBowlers.find((b) =>
    qLower.includes(b.name.toLowerCase()) ||
    qLower.includes(b.name.toLowerCase().split(' ').pop())
  );

  if (matchedBatter && /(bat|score|run|ball|four|six|strike|out|doing)/i.test(qLower)) {
    return {
      answer: `${matchedBatter.name} has scored ${matchedBatter.runs} run${matchedBatter.runs === 1 ? '' : 's'} off ${matchedBatter.balls} ball${matchedBatter.balls === 1 ? '' : 's'} (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}, ${matchedBatter.dismissal}).`,
      grounded: true,
      refused: false,
    };
  }

  if (matchedBowler && /(bowl|wicket|over|econ|conced)/i.test(qLower)) {
    return {
      answer: `${matchedBowler.name} has bowled ${matchedBowler.overs} overs, conceding ${matchedBowler.runs} run${matchedBowler.runs === 1 ? '' : 's'} and taking ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} (economy ${matchedBowler.economy}).`,
      grounded: true,
      refused: false,
    };
  }

  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run|best\s*batsman|best\s*batter)/i.test(qLower)) {
    const top = factSheet.topScorer;
    if (!top) {
      return {
        answer: 'No batting figures are recorded yet in this match.',
        grounded: true,
        refused: true,
      };
    }
    return {
      answer: `The top scorer so far is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`,
      grounded: true,
      refused: false,
    };
  }

  if (/(most\s*wickets|leading\s*wicket|top\s*bowler|best\s*bowler|highest\s*wicket)/i.test(qLower)) {
    const best = factSheet.leadingWicketTaker;
    if (!best) {
      return {
        answer: 'No bowler has taken a wicket in the recorded deliveries so far.',
        grounded: true,
        refused: false,
      };
    }
    return {
      answer: `The leading wicket-taker is ${best.name} (${best.team}) with ${best.wickets} wicket${best.wickets === 1 ? '' : 's'} for ${best.runs} runs in ${best.overs} overs (economy ${best.economy}).`,
      grounded: true,
      refused: false,
    };
  }

  if (/(last\s*over|previous\s*over|over\s*performance)/i.test(qLower)) {
    const lo = factSheet.lastCompletedOver;
    if (!lo) {
      return {
        answer: 'No full over has been completed yet in this match.',
        grounded: true,
        refused: false,
      };
    }
    return {
      answer: `Innings ${lo.innings}, Over ${lo.over} yielded ${lo.runs} run${lo.runs === 1 ? '' : 's'} and ${lo.wickets} wicket${lo.wickets === 1 ? '' : 's'} (${lo.deliveries.join(' · ')}).`,
      grounded: true,
      refused: false,
    };
  }

  if (/(sixes|six\b|fours|four\b|boundaries|boundary)/i.test(qLower)) {
    const tb = factSheet.totalBoundaries || {
      fours: factSheet.innings1.fours + factSheet.innings2.fours,
      sixes: factSheet.innings1.sixes + factSheet.innings2.sixes,
      total:
        factSheet.innings1.fours +
        factSheet.innings1.sixes +
        factSheet.innings2.fours +
        factSheet.innings2.sixes,
    };
    return {
      answer: `There have been ${tb.total} total boundaries so far: ${tb.fours} four${tb.fours === 1 ? '' : 's'} and ${tb.sixes} six${tb.sixes === 1 ? '' : 'es'}.`,
      grounded: true,
      refused: false,
    };
  }

  if (/(last\s*ball|recent\s*ball|previous\s*ball|what\s*happened)/i.test(qLower)) {
    const lb = factSheet.lastBall;
    if (!lb) {
      return { answer: 'No deliveries recorded yet.', grounded: true, refused: true };
    }
    const outcome = lb.isWicket
      ? `a WICKET (${lb.wicketType})`
      : `${lb.runs + lb.extras} run${lb.runs + lb.extras === 1 ? '' : 's'}${lb.extraType !== 'none' ? ` (${lb.extraType})` : ''}`;
    return {
      answer: `On ball ${lb.displayOver}, ${lb.bowler} bowled to ${lb.batsman}: ${outcome}.`,
      grounded: true,
      refused: false,
    };
  }

  if (/(target|need|require|chase|equation)/i.test(qLower)) {
    if (factSheet.target === null) {
      return {
        answer: `Innings 1 is still underway (${factSheet.innings1.team} are ${factSheet.innings1.runs}/${factSheet.innings1.wickets} in ${factSheet.innings1.overs} overs), so a target has not been set yet.`,
        grounded: true,
        refused: false,
      };
    }
    return {
      answer: `The target is ${factSheet.target}. ${factSheet.resultText || `Required run rate is ${factSheet.requiredRunRate}.`}`,
      grounded: true,
      refused: false,
    };
  }

  if (/(score|runs|wickets|overs|run\s*rate|status|summary|how\s*many)/i.test(qLower)) {
    const parts = [
      `${factSheet.title}: Current score is ${factSheet.currentScore}.`,
      `${factSheet.innings1.team}: ${factSheet.innings1.runs}/${factSheet.innings1.wickets} (${factSheet.innings1.overs} ov, ${factSheet.innings1.sixes} sixes, ${factSheet.innings1.fours} fours).`,
    ];
    if (factSheet.innings2.overs !== '0.0' || factSheet.currentInnings === 2) {
      parts.push(
        `${factSheet.innings2.team}: ${factSheet.innings2.runs}/${factSheet.innings2.wickets} (${factSheet.innings2.overs} ov).`
      );
    }
    if (factSheet.resultText) parts.push(factSheet.resultText + '.');
    return { answer: parts.join(' '), grounded: true, refused: false };
  }

  return null;
}

/**
 * M6b: Grounded "Ask the match" Q&A.
 */
export async function askMatch({ question, factSheet }) {
  aiStats.askQueriesCount += 1;
  const deterministic = answerFromFactSheetDeterministically(question, factSheet);
  if (deterministic && deterministic.refused) {
    return deterministic;
  }

  const llmResp = await callLLM({
    systemPrompt:
      'You are Krikbuzz AI Match Analyst. Answer the user question using ONLY the Match Fact Sheet JSON below. NEVER invent, estimate, or extrapolate any number, player, or event. If the JSON does not contain enough information to answer, reply starting with "I cannot answer that from the recorded match data" and explain what is missing. Keep the answer concise (1-3 sentences).',
    userPrompt: `Match Fact Sheet JSON:\n${JSON.stringify(factSheet)}\n\nQuestion: ${question}`,
    maxTokens: 160,
    temperature: 0,
  });

  if (llmResp && isGroundedInFactSheet(llmResp, factSheet)) {
    const isRefusal = /cannot answer|not available in|no data|not recorded/i.test(llmResp);
    return {
      answer: llmResp,
      grounded: true,
      refused: isRefusal,
    };
  }

  if (deterministic) {
    return deterministic;
  }

  return {
    answer:
      'I cannot answer that from the recorded match data. Try asking about the current score, top scorer, leading wicket-taker, target, run rate, or a player in this match.',
    grounded: true,
    refused: true,
  };
}

/**
 * G2: AI Innings Summary with 3 highlights when an innings ends.
 */
export async function generateInningsSummary(match, inningsNum, factSheet) {
  const inn = inningsNum === 2 ? factSheet.innings2 : factSheet.innings1;
  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

  const fallbackSummary = `${inn.team} finished innings ${inningsNum} on ${inn.runs}/${inn.wickets} in ${inn.overs} overs at a run rate of ${inn.runRate}.`;
  const fallbackHighlights = [
    topBatter
      ? `Top batter: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
      : `Team total reached ${inn.runs} runs in ${inn.overs} overs.`,
    topBowler
      ? `Bowling spearhead: ${topBowler.name} returned ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs.`
      : `Opposition conceded ${inn.extras} extras across the innings.`,
    `Boundary count: ${inn.fours} fours and ${inn.sixes} sixes with ${inn.extras} extras.`,
  ];

  const llmResp = await callLLM({
    systemPrompt:
      'Summarize the completed cricket innings strictly from the JSON provided. Return valid JSON ONLY: {"summary": "1 sentence", "highlights": ["highlight 1", "highlight 2", "highlight 3"]}. Every number must come from the JSON.',
    userPrompt: `Innings ${inningsNum} Fact Sheet:\n${JSON.stringify(inn)}`,
    maxTokens: 220,
    temperature: 0.2,
  });

  if (llmResp) {
    try {
      const matchJson = llmResp.match(/\{[\s\S]*\}/);
      if (matchJson) {
        const parsed = JSON.parse(matchJson[0]);
        if (
          typeof parsed.summary === 'string' &&
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3 &&
          isGroundedInFactSheet(parsed.summary + ' ' + parsed.highlights.join(' '), inn)
        ) {
          return {
            innings: inningsNum,
            summary: parsed.summary.trim(),
            highlights: parsed.highlights.map((h) => String(h).trim()),
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  return {
    innings: inningsNum,
    summary: fallbackSummary,
    highlights: fallbackHighlights,
  };
}
