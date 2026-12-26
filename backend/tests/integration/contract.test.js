import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../../src/index.js';
import { env } from '../../src/config/env.js';
import { resetChatRateLimits } from '../../src/middleware/rateLimit.js';

let srv;
let baseUrl;
let wsBaseUrl;
let fanToken;
let adminToken;

async function jsonReq(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function openWs(path) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBaseUrl}${path}`);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

before(async () => {
  process.env.NODE_ENV = 'test';
  srv = await startServer({
    port: 0,
    startSimulator: false,
    persistentDb: false,
  });
  baseUrl = `http://127.0.0.1:${srv.port}`;
  wsBaseUrl = `ws://127.0.0.1:${srv.port}`;
});

after(async () => {
  if (srv) await srv.stop();
});

test('GET /api/health returns { status: "ok" }', async () => {
  const { status, data } = await jsonReq('/api/health');
  assert.equal(status, 200);
  assert.deepEqual(data, { status: 'ok' });
});

test('M1: Auth signup, login, and server-side role enforcement', async () => {
  const signup = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: {
      email: 'fan1@example.com',
      password: 'password123',
      name: 'Fan One',
      role: 'admin', // Must be ignored on signup
    },
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.data.token);
  assert.equal(signup.data.user.role, 'fan');
  fanToken = signup.data.token;

  const fanLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'fan1@example.com', password: 'password123' },
  });
  assert.equal(fanLogin.status, 200);
  assert.ok(fanLogin.data.token);

  const adminLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: env.adminEmail, password: env.adminPassword },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'admin');
  adminToken = adminLogin.data.token;

  // Unauthenticated simulate -> 401
  const unauthSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    body: {},
  });
  assert.equal(unauthSim.status, 401);

  // Fan simulate -> 403
  const fanSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    body: {},
    token: fanToken,
  });
  assert.equal(fanSim.status, 403);

  // Admin simulate -> 200
  const adminSim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    body: { runs: 4, extraType: 'none', isWicket: false },
    token: adminToken,
  });
  assert.equal(adminSim.status, 200);
  assert.ok(adminSim.data.ball.seq >= 1);
});

test('M2 & M4: Matches, balls since, over prediction locking, scoring, and leaderboard', async () => {
  const matchesRes = await jsonReq('/api/matches');
  assert.equal(matchesRes.status, 200);
  const demo = matchesRes.data.matches.find((m) => m.matchId === 'demo');
  assert.ok(demo);

  // Over 1 has started (seed + previous test), so Over 2 is upcoming & open
  const predRes = await jsonReq('/api/matches/demo/predictions', {
    method: 'POST',
    token: fanToken,
    body: { innings: 1, over: 2, bucket: '6-10' },
  });
  assert.equal(predRes.status, 201);

  // Duplicate prediction for same over -> 409
  const dupRes = await jsonReq('/api/matches/demo/predictions', {
    method: 'POST',
    token: fanToken,
    body: { innings: 1, over: 2, bucket: '11+' },
  });
  assert.equal(dupRes.status, 409);

  // Sign up a second fan to verify locking once Over 2 starts
  const fan2Signup = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: { email: 'fan2@example.com', password: 'password123', name: 'Fan Two' },
  });
  const fan2Token = fan2Signup.data.token;

  // Complete Over 1 (up to 6 legal balls total)
  let detail = await jsonReq('/api/matches/demo');
  const inn1Legal = detail.data.scorecard.innings1.legalBalls;
  for (let i = inn1Legal; i < 6; i++) {
    await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
      body: { runs: 1, extraType: 'none', isWicket: false },
    });
  }

  // Now bowl 1st ball of Over 2 (2 runs) -> Over 2 is now started & locked
  await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    token: adminToken,
    body: { runs: 2, extraType: 'none', isWicket: false },
  });

  const lockedRes = await jsonReq('/api/matches/demo/predictions', {
    method: 'POST',
    token: fan2Token,
    body: { innings: 1, over: 2, bucket: '6-10' },
  });
  assert.equal(lockedRes.status, 409);

  // Bowl remaining 5 balls of Over 2 with 1 run each (total in Over 2 = 2 + 5 = 7 -> bucket '6-10' => 10 pts!)
  for (let i = 0; i < 5; i++) {
    await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
      body: { runs: 1, extraType: 'none', isWicket: false },
    });
  }

  const lbRes = await jsonReq('/api/matches/demo/leaderboard');
  assert.equal(lbRes.status, 200);
  const fan1Row = lbRes.data.leaderboard.find((r) => r.name === 'Fan One');
  assert.ok(fan1Row);
  assert.equal(fan1Row.points, 10);
  assert.equal(fan1Row.exactHits, 1);

  // GET /api/matches/:id/balls?since=<seq>
  const allBallsRes = await jsonReq('/api/matches/demo/balls?since=0');
  assert.equal(allBallsRes.status, 200);
  const count = allBallsRes.data.balls.length;
  assert.ok(count >= 12);
  const sinceHalf = allBallsRes.data.balls[5].seq;
  const partialRes = await jsonReq(`/api/matches/demo/balls?since=${sinceHalf}`);
  assert.equal(partialRes.status, 200);
  assert.ok(partialRes.data.balls.every((b) => b.seq > sinceHalf));
});

test('M5: Fan chat AI moderation (422) and rate limiting (5 msgs / 10s -> 429)', async () => {
  resetChatRateLimits();

  // Abusive message -> 422
  const abuse = await jsonReq('/api/matches/demo/chat', {
    method: 'POST',
    token: fanToken,
    body: { text: 'You are a fucking idiot' },
  });
  assert.equal(abuse.status, 422);

  // 5 allowed messages
  for (let i = 1; i <= 5; i++) {
    const ok = await jsonReq('/api/matches/demo/chat', {
      method: 'POST',
      token: fanToken,
      body: { text: `Go India! Shot #${i}` },
    });
    assert.equal(ok.status, 201);
  }

  // 6th message within 10s -> 429
  const limited = await jsonReq('/api/matches/demo/chat', {
    method: 'POST',
    token: fanToken,
    body: { text: 'Message 6 too fast' },
  });
  assert.equal(limited.status, 429);
});

test('M6b: Ask the match answers grounded stats and refuses unanswerable questions', async () => {
  const topRes = await jsonReq('/api/matches/demo/ask', {
    method: 'POST',
    body: { question: 'Who is the top scorer?' },
  });
  assert.equal(topRes.status, 200);
  assert.equal(topRes.data.grounded, true);
  assert.equal(topRes.data.refused, false);
  assert.match(topRes.data.answer, /top scorer/i);

  const weatherRes = await jsonReq('/api/matches/demo/ask', {
    method: 'POST',
    body: { question: 'What is the weather forecast for tomorrow?' },
  });
  assert.equal(weatherRes.status, 200);
  assert.equal(weatherRes.data.refused, true);
  assert.match(weatherRes.data.answer, /cannot answer/i);
});

test('M3: 50 concurrent WebSocket clients receive ball within 1s and reconnect replay works in order', async () => {
  const clients = await Promise.all(
    Array.from({ length: 50 }, () => openWs('/ws?matchId=demo'))
  );

  const receivedPromises = clients.map(
    (ws) =>
      new Promise((resolve) => {
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball') {
            resolve({ seq: msg.seq, time: Date.now() });
          }
        });
      })
  );

  const startMs = Date.now();
  const simRes = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    token: adminToken,
    body: { runs: 6, extraType: 'none', isWicket: false },
  });
  assert.equal(simRes.status, 200);
  const targetSeq = simRes.data.ball.seq;

  const results = await Promise.all(receivedPromises);
  const elapsedMs = Math.max(...results.map((r) => r.time)) - startMs;

  assert.ok(elapsedMs < 1000, `Expected <1000ms fan-out, got ${elapsedMs}ms`);
  for (const r of results) {
    assert.equal(r.seq, targetSeq);
  }

  for (const ws of clients) ws.close();

  // Reconnect replay test: missed 3 balls while disconnected, then receives 1 live ball
  const sinceSeq = targetSeq;
  for (let i = 0; i < 3; i++) {
    await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
      body: { runs: 1, extraType: 'none', isWicket: false },
    });
  }

  const reconnectingWs = await openWs(`/ws?matchId=demo&since=${sinceSeq}`);
  const ballSeqs = [];

  const fourReceived = new Promise((resolve) => {
    reconnectingWs.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        ballSeqs.push(msg.seq);
        if (ballSeqs.length === 4) resolve();
      }
    });
  });

  // Trigger 4th live ball right after reconnect
  await new Promise((r) => setTimeout(r, 80));
  await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    token: adminToken,
    body: { runs: 4, extraType: 'none', isWicket: false },
  });

  await fourReceived;
  reconnectingWs.close();

  assert.deepEqual(ballSeqs, [
    sinceSeq + 1,
    sinceSeq + 2,
    sinceSeq + 3,
    sinceSeq + 4,
  ]);
});

test('G2: Innings completion generates AI innings summary with 3 highlights', async () => {
  const ws = await openWs('/ws?matchId=demo');
  const summaryPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for innings_summary')), 5000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'innings_summary' && msg.innings === 1) {
        clearTimeout(timer);
        resolve(msg);
      }
    });
  });

  // Bowl wickets until 10 wickets fall in innings 1 to end innings 1 deterministically
  let detail = await jsonReq('/api/matches/demo');
  while (detail.data.scorecard.currentInnings === 1 && detail.data.scorecard.innings1.wickets < 10) {
    await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
      body: { runs: 0, extraType: 'none', isWicket: true, wicketType: 'bowled' },
    });
    detail = await jsonReq('/api/matches/demo');
  }

  const summaryEvent = await summaryPromise;
  ws.close();

  assert.equal(summaryEvent.innings, 1);
  assert.ok(typeof summaryEvent.summary === 'string' && summaryEvent.summary.length > 10);
  assert.equal(summaryEvent.highlights.length, 3);
});

test('Hardening: WS rejects invalid since, concurrent chat burst is capped at 5/10s, and Recruiter Demo Admin restrictions work', async () => {
  // 1. Invalid `since` WebSocket parameter rejected with 1008
  const badWs = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=-5`);
  const closeCode = await new Promise((resolve) => {
    badWs.on('close', (code) => resolve(code));
  });
  assert.equal(closeCode, 1008);

  // 2. Concurrent chat burst safety (7 parallel requests -> max 5 allowed, rest 429)
  resetChatRateLimits();
  const burstUser = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: { email: 'burst@example.com', password: 'password123', name: 'Burst Fan' },
  });
  const burstToken = burstUser.data.token;
  const burstResults = await Promise.all(
    Array.from({ length: 7 }, (_, idx) =>
      jsonReq('/api/matches/demo/chat', {
        method: 'POST',
        token: burstToken,
        body: { text: `Concurrent cheer #${idx + 1}` },
      })
    )
  );
  const okCount = burstResults.filter((r) => r.status === 201).length;
  const limitedCount = burstResults.filter((r) => r.status === 429).length;
  assert.equal(okCount, 5);
  assert.equal(limitedCount, 2);

  // 3. Recruiter Demo Admin can read /api/admin/overview & simulate, but cannot mutate roles
  const recruiterAdminLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: {
      email: env.recruiterAdminEmail,
      password: env.recruiterAdminPassword,
    },
  });
  assert.equal(recruiterAdminLogin.status, 200);
  assert.equal(recruiterAdminLogin.data.user.role, 'admin');
  assert.equal(recruiterAdminLogin.data.user.isDemoAccount, true);
  const demoAdminToken = recruiterAdminLogin.data.token;

  const overviewRes = await jsonReq('/api/admin/overview?matchId=demo', {
    token: demoAdminToken,
  });
  assert.equal(overviewRes.status, 200);
  assert.equal(overviewRes.data.isDemoAdmin, true);
  assert.ok(overviewRes.data.aiStatus);

  // Recruiter Demo Fan cannot access /api/admin/overview -> 403
  const recruiterFanLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: {
      email: env.recruiterFanEmail,
      password: env.recruiterFanPassword,
    },
  });
  assert.equal(recruiterFanLogin.status, 200);
  const fanOverviewRes = await jsonReq('/api/admin/overview?matchId=demo', {
    token: recruiterFanLogin.data.token,
  });
  assert.equal(fanOverviewRes.status, 403);

  // Recruiter Demo Admin blocked from changing permanent roles -> 403
  const targetUserId = burstUser.data.user.id;
  const roleChangeAttempt = await jsonReq(`/api/admin/users/${targetUserId}/role`, {
    method: 'PATCH',
    token: demoAdminToken,
    body: { role: 'admin' },
  });
  assert.equal(roleChangeAttempt.status, 403);
});
