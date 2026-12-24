import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { EventEmitter } from 'events';
import WebSocket from 'ws';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { createPubSub } from '../../src/services/pubsub.js';
import { createWsHub } from '../../src/services/wsHub.js';
import { createMatchEngine } from '../../src/services/matchEngine.js';
import { createApp } from '../../src/app.js';
import { seedInitialData } from '../../src/utils/seed.js';
import { env } from '../../src/config/env.js';

let instanceA;
let instanceB;

async function bootInstance(sharedEmitter) {
  const pubsub = createPubSub({ redisUrl: '', emitter: sharedEmitter });
  await pubsub.init();
  const matchEngine = createMatchEngine({ pubsub });
  const app = createApp({ matchEngine, simulator: null, pubsub });
  const server = http.createServer(app);
  const wsHub = createWsHub({ server, pubsub });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  return {
    port,
    pubsub,
    wsHub,
    matchEngine,
    async stop() {
      await wsHub.close();
      await pubsub.close();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  await connectDB({ persistent: false });
  const sharedBus = new EventEmitter();
  instanceA = await bootInstance(sharedBus);
  instanceB = await bootInstance(sharedBus);
  await seedInitialData(instanceA.matchEngine);
});

after(async () => {
  if (instanceA) await instanceA.stop();
  if (instanceB) await instanceB.stop();
  await disconnectDB();
});

test('G1: Two WebSocket hub instances sync ball fan-out via Pub/Sub', async () => {
  // Login via Instance A
  const loginRes = await fetch(`http://127.0.0.1:${instanceA.port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.adminEmail, password: env.adminPassword }),
  });
  const { token } = await loginRes.json();

  // Connect WebSocket client to Instance B
  const wsB = new WebSocket(`ws://127.0.0.1:${instanceB.port}/ws?matchId=demo`);
  await new Promise((resolve, reject) => {
    wsB.once('open', resolve);
    wsB.once('error', reject);
  });

  const received = new Promise((resolve) => {
    wsB.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') resolve(msg);
    });
  });

  // Trigger ball on Instance A
  const simRes = await fetch(`http://127.0.0.1:${instanceA.port}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ runs: 6, extraType: 'none', isWicket: false }),
  });
  assert.equal(simRes.status, 200);
  const simData = await simRes.json();

  const msgOnB = await received;
  wsB.close();

  assert.equal(msgOnB.type, 'ball');
  assert.equal(msgOnB.seq, simData.ball.seq);
  assert.equal(msgOnB.runs, 6);
});
