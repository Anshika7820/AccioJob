import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';
import { createAdminRouter } from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ matchEngine, simulator, pubsub, getWsHub = null }) {
  const app = express();

  const allowedOrigins =
    env.corsOrigin === '*'
      ? true
      : env.corsOrigin
          .split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean);

  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(express.json({ limit: '256kb' }));

  app.use('/api/health', createHealthRouter());
  app.use('/api/auth', createAuthRouter());
  app.use('/api/matches', createMatchesRouter({ matchEngine, simulator }));
  app.use('/api/matches', createPredictionsRouter());
  app.use('/api/matches', createChatRouter({ pubsub }));
  app.use('/api/matches', createAskRouter());
  app.use(
    '/api/admin',
    createAdminRouter({
      simulator,
      pubsub,
      wsHub: { getConnectedCount: (m) => getWsHub?.()?.getConnectedCount?.(m) || 0 },
    })
  );

  // Serve built React frontend if present (single-port local production mode)
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      return res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[server] Unhandled error:', err);
    const status = err.statusCode || 500;
    res.status(status).json({
      error: status === 500 ? 'Internal server error' : err.message,
    });
  });

  return app;
}
