import { afterAll, afterEach, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { resetEnvCache } from '../src/config/env.js';
import { testOutbox } from '../src/lib/mailer.js';
import { clearLeaderboardCache } from '../src/modules/leaderboards/service.js';

Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGODB_URI: process.env.TEST_MONGO_URI,
  JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-123',
  APP_ORIGIN: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  AUTH_RATE_LIMIT_MAX: '1000',
  LOG_LEVEL: 'silent',
  CRON_SECRET: 'test-cron-secret-test-cron-secret-0',
  API_RATE_LIMIT_MAX: '100000',
  CRON_ENABLED: 'false',
});
resetEnvCache();

beforeAll(async () => {
  const uri = new URL(process.env.TEST_MONGO_URI!);
  uri.pathname = `/t_${randomUUID().slice(0, 8)}`;
  await mongoose.connect(uri.toString());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
});

afterEach(async () => {
  testOutbox.length = 0;
  clearLeaderboardCache();
  const cols = await mongoose.connection.db!.collections();
  await Promise.all(cols.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
