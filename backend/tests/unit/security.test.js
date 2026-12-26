import test from 'node:test';
import assert from 'node:assert/strict';
import { env, assertProductionSecurity } from '../../src/config/env.js';

test('assertProductionSecurity rejects default JWT_SECRET and ADMIN_PASSWORD in production', () => {
  const prevEnv = env.nodeEnv;
  const prevJwt = env.jwtSecret;
  const prevAdmin = env.adminPassword;

  try {
    env.nodeEnv = 'production';
    env.jwtSecret = 'krikbuzz-dev-secret-change-in-production';
    env.adminPassword = 'StrongUniquePassword!99';
    assert.throws(() => assertProductionSecurity(), /JWT_SECRET/);

    env.jwtSecret = 'strong-unique-jwt-secret-value-12345';
    env.adminPassword = 'Admin@123';
    assert.throws(() => assertProductionSecurity(), /ADMIN_PASSWORD/);

    env.adminPassword = 'StrongUniquePassword!99';
    assert.doesNotThrow(() => assertProductionSecurity());
  } finally {
    env.nodeEnv = prevEnv;
    env.jwtSecret = prevJwt;
    env.adminPassword = prevAdmin;
  }
});
