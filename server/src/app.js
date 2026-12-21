import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ matchEngine, simulator, pubsub }) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  app.use('/api/health', createHealthRouter());
  app.use('/api/auth', createAuthRouter());
  app.use('/api/matches', createMatchesRouter({ matchEngine, simulator }));
  app.use('/api/matches', createPredictionsRouter());
  app.use('/api/matches', createChatRouter({ pubsub }));
  app.use('/api/matches', createAskRouter());

  // Serve built React client in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      return res.sendFile(path.join(clientDist, 'index.html'));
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
