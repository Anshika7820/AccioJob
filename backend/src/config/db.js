import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let memoryServer = null;

/**
 * Connects Mongoose to the configured MONGO_URI, or falls back to a local
 * mongodb-memory-server instance so the project runs out-of-the-box.
 */
export async function connectDB({ mongoUri = env.mongoUri, persistent = true } = {}) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let uri = mongoUri;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const opts = {
      instance: {
        launchTimeout: 30000,
      },
    };
    if (persistent && env.nodeEnv !== 'test') {
      const dbPath = path.resolve(__dirname, '../../../.data/mongo');
      fs.mkdirSync(dbPath, { recursive: true });
      opts.instance.dbPath = dbPath;
      opts.instance.storageEngine = 'wiredTiger';
    }
    memoryServer = await MongoMemoryServer.create(opts);
    uri = memoryServer.getUri();
  }

  await mongoose.connect(uri, {
    autoIndex: true,
  });

  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
