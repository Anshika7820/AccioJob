import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'krikbuzz-dev-secret-change-in-production',
  corsOrigin: (process.env.CORS_ORIGIN || '*').trim(),
  mongoUri: (process.env.MONGO_URI || '').trim(),
  redisUrl: (process.env.REDIS_URL || '').trim(),
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123',
  adminName: process.env.ADMIN_NAME || 'Match Admin',
  fanEmail: (process.env.FAN_EMAIL || 'fan@krikbuzz.live').toLowerCase(),
  fanPassword: process.env.FAN_PASSWORD || 'Fan@123',
  fanName: process.env.FAN_NAME || 'Demo Fan',
  recruiterAdminEmail: (process.env.RECRUITER_ADMIN_EMAIL || 'admin-demo@krikbuzz.live').toLowerCase(),
  recruiterAdminPassword: process.env.RECRUITER_ADMIN_PASSWORD || 'RecruiterAdmin@2026',
  recruiterAdminName: process.env.RECRUITER_ADMIN_NAME || 'Recruiter Demo Admin',
  recruiterFanEmail: (process.env.RECRUITER_FAN_EMAIL || 'fan-demo@krikbuzz.live').toLowerCase(),
  recruiterFanPassword: process.env.RECRUITER_FAN_PASSWORD || 'RecruiterFan@2026',
  recruiterFanName: process.env.RECRUITER_FAN_NAME || 'Recruiter Demo Fan',
  simulatorIntervalMs: Math.min(Number(process.env.SIMULATOR_INTERVAL_MS || 2500), 2900),
  llmProvider: (process.env.LLM_PROVIDER || '').toLowerCase(),
  llmModel: (process.env.LLM_MODEL || '').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
  openrouterApiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
};

export function assertProductionSecurity() {
  if (env.nodeEnv !== 'production') return;
  if (!env.jwtSecret || env.jwtSecret === 'krikbuzz-dev-secret-change-in-production') {
    throw new Error(
      'SECURITY ERROR: JWT_SECRET must be set to a unique secret in production.'
    );
  }
  if (!env.adminPassword || env.adminPassword === 'Admin@123') {
    throw new Error(
      'SECURITY ERROR: ADMIN_PASSWORD must be set to a unique password in production.'
    );
  }
}
