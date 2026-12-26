import http from 'http';
import path from 'path';
import { pathToFileURL } from 'url';
import { env, assertProductionSecurity } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createPubSub } from './services/pubsub.js';
import { setDistributedLockProvider } from './services/matchLock.js';
import { createWsHub } from './services/wsHub.js';
import { createMatchEngine } from './services/matchEngine.js';
import { createDemoSimulator } from './services/simulator.js';
import { seedInitialData } from './utils/seed.js';
import { createApp } from './app.js';

export async function startServer({
  port = env.port,
  mongoUri = env.mongoUri,
  redisUrl = env.redisUrl,
  startSimulator = true,
  persistentDb = true,
  pubsubEmitter = null,
} = {}) {
  assertProductionSecurity();
  await connectDB({ mongoUri, persistent: persistentDb });

  const pubsub = createPubSub({ redisUrl, emitter: pubsubEmitter });
  await pubsub.init();
  if (pubsub.getMode() === 'redis') {
    setDistributedLockProvider(pubsub);
  }

  const matchEngine = createMatchEngine({ pubsub });
  const simulator = createDemoSimulator(matchEngine, { pubsub });

  await seedInitialData(matchEngine);

  let wsHub = null;
  const app = createApp({ matchEngine, simulator, pubsub, getWsHub: () => wsHub });
  const server = http.createServer(app);
  wsHub = createWsHub({ server, pubsub });

  await new Promise((resolve) => {
    server.listen(port, resolve);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;

  if (startSimulator) {
    simulator.start();
  }

  console.log(`[krikbuzz] Server listening on http://localhost:${actualPort} (ws: /ws)`);

  async function stop() {
    simulator.stop();
    await wsHub.close();
    await pubsub.close();
    await new Promise((resolve) => server.close(() => resolve()));
    await disconnectDB();
  }

  return {
    app,
    server,
    port: actualPort,
    wsHub,
    pubsub,
    matchEngine,
    simulator,
    stop,
  };
}

// Start automatically when executed directly
const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  startServer()
    .then((srv) => {
      const shutdown = () => {
        void srv.stop().finally(() => process.exit(0));
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('[krikbuzz] Failed to start:', err);
      process.exit(1);
    });
}
